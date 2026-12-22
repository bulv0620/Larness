import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../apps/server/src/bootstrap/start.js";
import { connectIpc } from "../apps/server/src/ipc/client.js";
import type { ProviderResolver } from "../apps/server/src/modules/agent/turnRunner.js";
import { refreshModelCatalog } from "../apps/server/src/modules/models/catalog.js";
import { createCredential } from "../apps/server/src/modules/models/service.js";
import { getProjectById } from "../apps/server/src/modules/projects/repository.js";
import { WebSearchService } from "../apps/server/src/modules/web-search/service.js";
import { RateLimiter } from "../apps/server/src/security/rate-limit.js";
import { SecretStore } from "../apps/server/src/security/secretStore.js";
import { startManagedVite } from "../apps/web/scripts/vite-runtime.js";
import {
  createFakeProvider,
  type ProviderAdapter,
  type ProviderChunk,
  ProviderError,
} from "../packages/agent/src/index.js";
import { DEFAULT_APP_CONFIG } from "../packages/shared/src/index.js";

const dataDir = mkdtempSync(path.join(tmpdir(), "larness-e2e-"));
const previewPort = Number(process.env.LARNESS_E2E_PREVIEW_PORT ?? 3211);
writeFileSync(
  path.join(dataDir, "config.json"),
  `${JSON.stringify({ ...DEFAULT_APP_CONFIG, preview: { port: previewPort } }, null, 2)}\n`,
  { mode: 0o600 },
);
const port = Number(process.env.LARNESS_E2E_PORT ?? 3210);
// Same-origin topology: the API server always owns the browser origin. Auth
// E2E proxies the internal Vite dev server; prod E2E serves the built web dist.
const origin = `http://localhost:${port}`;
const generation = randomUUID();
const devWeb = process.env.LARNESS_E2E_DEV_WEB === "1";
const vite = devWeb ? await startManagedVite(origin, undefined, generation) : undefined;

const root = fileURLToPath(new URL("..", import.meta.url));
const resultsDir = path.join(root, "test-results");
mkdirSync(resultsDir, { recursive: true });
writeFileSync(path.join(resultsDir, "e2e-data-dir"), dataDir);

function textStep(text: string): { chunks: ProviderChunk[] } {
  return {
    chunks: [
      { type: "text-delta", text },
      {
        type: "finish",
        finishReason: "stop",
        usage: { inputTokens: 12_000, outputTokens: 800, totalTokens: 12_800 },
      },
    ],
  };
}

function toolStep(toolCall: { id: string; name: string; args: unknown }): {
  chunks: ProviderChunk[];
} {
  return {
    chunks: [
      { type: "tool-call", toolCall },
      { type: "finish", finishReason: "tool-calls" },
    ],
  };
}

let running: Awaited<ReturnType<typeof startServer>>;
let closed = false;
const failedOnce = new Set<string>();

const fakeProviderResolver: ProviderResolver = async (session, turn) => {
  const input = (() => {
    try {
      return String((JSON.parse(turn.inputJson) as { text?: unknown }).text ?? "");
    } catch {
      return "";
    }
  })();

  if (input === "conversation plan" || input === "conversation plan cancel") {
    const step = (done: number) =>
      toolStep({
        id: `plan_${done}`,
        name: "update_plan",
        args: {
          title: "检查项目",
          steps: [
            { id: "inspect", title: "检查文件", status: done > 0 ? "done" : "running" },
            {
              id: "verify",
              title: "验证结果",
              status: done === 2 ? "done" : done === 1 ? "running" : "pending",
            },
          ],
        },
      });
    if (input === "conversation plan cancel") {
      return {
        adapter: createFakeProvider([step(0), { ...step(2), delayMs: 15_000 }]),
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    }
    return {
      adapter: createFakeProvider([
        step(0),
        { ...toolStep({ id: "inspect", name: "list_files", args: { path: "." } }), delayMs: 1500 },
        step(1),
        // Keep the active plan visible long enough for slower hosts to observe
        // the running state before the final text arrives.
        { ...step(2), delayMs: 8_000 },
        textStep(
          `${Array.from(
            { length: 60 },
            (_, index) =>
              `历史段落 ${index + 1}：已读取工作区文件，这是用于验证长对话阅读位置的测试记录。`,
          ).join("\n\n")}\n\n计划验证结束。`,
        ),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input.startsWith("process serve ") || input.startsWith("process hold ")) {
    const hold = input.startsWith("process hold ");
    const portText = input.split(" ").at(-1) ?? "";
    const port = Number(portText);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      return {
        adapter: createFakeProvider([textStep("invalid process port")]),
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    const code = hold
      ? "process.stdout.write('WORKER_READY\\n');setInterval(()=>{},1000);"
      : `const http=require("node:http");const server=http.createServer((request,response)=>{response.setHeader("content-type","text/html; charset=utf-8");response.end("<!doctype html><html><body><h1>Preview Fixture</h1><p>isolated preview ready</p></body></html>");});server.listen(${port},"127.0.0.1",()=>process.stdout.write("SERVICE_READY\\n"));`;
    return {
      adapter: createFakeProvider([
        {
          chunks: [
            {
              type: "tool-call",
              toolCall: {
                id: `process-${hold ? "hold" : "serve"}`,
                name: "start_process",
                args: {
                  executable: process.execPath,
                  args: ["-e", code],
                  name: hold ? "worker-fixture" : "web-fixture",
                  port,
                  healthPath: "/",
                },
              },
            },
            { type: "finish", finishReason: "tool-calls" },
          ],
        },
        textStep("后台进程已启动。"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input.startsWith("dev ")) {
    return {
      adapter: createFakeProvider([
        {
          chunks: [
            {
              type: "tool-call",
              toolCall: {
                id: "dev-frontend",
                name: "start_project_terminal",
                args: {
                  role: "frontend",
                  executable: process.execPath,
                  args: ["-e", "process.stdout.write('FRONT_READY\\n');setInterval(()=>{},1000)"],
                },
              },
            },
            {
              type: "tool-call",
              toolCall: {
                id: "dev-backend",
                name: "start_project_terminal",
                args: {
                  role: "backend",
                  executable: process.execPath,
                  args: ["-e", "process.stdout.write('BACK_READY\\n');setInterval(()=>{},1000)"],
                },
              },
            },
            { type: "finish", finishReason: "tool-calls" },
          ],
        },
        textStep("开发终端已启动。"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input.startsWith("vite start ")) {
    const port = Number(input.split(" ").at(-1));
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      return {
        adapter: createFakeProvider([textStep("invalid vite port")]),
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    const viteBin = path.join(root, "apps/web/node_modules/vite/bin/vite.js");
    return {
      adapter: createFakeProvider([
        {
          chunks: [
            {
              type: "tool-call",
              toolCall: {
                id: "vite-frontend",
                name: "start_project_terminal",
                args: {
                  role: "frontend",
                  executable: process.execPath,
                  args: [viteBin, "--port", String(port), "--strictPort", "--host", "127.0.0.1"],
                },
              },
            },
            { type: "finish", finishReason: "tool-calls" },
          ],
        },
        textStep("开发终端已启动。"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input.startsWith("service start ")) {
    const port = Number(input.split(" ").at(-1));
    if (!Number.isInteger(port) || port < 1 || port > 65535)
      return {
        adapter: createFakeProvider([textStep("invalid service port")]),
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    return {
      adapter: createFakeProvider([
        {
          chunks: [
            {
              type: "tool-call",
              toolCall: {
                id: "service-frontend",
                name: "start_project_terminal",
                args: {
                  role: "backend",
                  executable: process.execPath,
                  args: [
                    "-e",
                    `require("node:http").createServer((request, response) => response.end("ok")).listen(${port}, "127.0.0.1", () => console.log("\\u001b[32mSERVICE_READY \\u670d\\u52a1\\u5df2\\u542f\\u52a8\\u001b[0m"));`,
                  ],
                },
              },
            },
            { type: "finish", finishReason: "tool-calls" },
          ],
        },
        textStep("开发终端已启动。"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input === "preview service") {
    const projectId = session.projectId;
    const service =
      projectId === null
        ? undefined
        : (running.sqlite
            .prepare(
              "SELECT id FROM services WHERE project_id = ? AND status = 'RUNNING' ORDER BY created_at DESC LIMIT 1",
            )
            .get(projectId) as { id: string } | undefined);
    if (!service)
      return {
        adapter: createFakeProvider([textStep("暂无可预览服务。")]),
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    return {
      adapter: createFakeProvider([
        toolStep({
          id: "preview-service",
          name: "resolve_service_preview",
          args: { serviceId: service.id, path: "/" },
        }),
        textStep("预览已就绪。"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input === "ai control") {
    const projectId = session.projectId;
    const terminal =
      projectId === null
        ? undefined
        : (running.sqlite
            .prepare(
              "SELECT id FROM terminals WHERE project_id = ? AND role = 'frontend' AND status = 'RUNNING' ORDER BY created_at DESC LIMIT 1",
            )
            .get(projectId) as { id: string } | undefined);
    if (!terminal)
      return {
        adapter: createFakeProvider([textStep("no terminal")]),
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    const lease = running.sqlite
      .prepare("SELECT generation FROM terminal_leases WHERE terminal_id = ?")
      .get(terminal.id) as { generation: number } | undefined;
    const nextGeneration = (lease?.generation ?? 0) + 1;
    return {
      adapter: createFakeProvider([
        toolStep({
          id: "acquire-control",
          name: "acquire_terminal_control",
          args: { terminalId: terminal.id },
        }),
        {
          delayMs: 10_000,
          chunks: [
            {
              type: "tool-call",
              toolCall: {
                id: "stale-input",
                name: "send_terminal_input",
                args: {
                  terminalId: terminal.id,
                  leaseGeneration: nextGeneration,
                  inputSequence: 1,
                  data: "printf 'STALE\\n'\n",
                },
              },
            },
            { type: "finish", finishReason: "tool-calls" },
          ],
        },
        textStep("done"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input.startsWith("command ")) {
    const code = input.includes("cancel")
      ? "const fs=require('node:fs');let n=0;console.log('running '+'.'.repeat(300));setInterval(()=>fs.writeFileSync('ticks',String(++n)),100)"
      : "require('node:fs').appendFileSync('command-effect','once');process.stdout.write('public start '+'.'.repeat(300)+'\\n');process.stderr.write('token=fixture-command-secret\\n');setTimeout(()=>{console.log('public finish');process.exitCode=7},6000)";
    return {
      adapter: createFakeProvider([
        toolStep({
          id: "call_command",
          name: "run_command",
          args: { executable: process.execPath, args: ["-e", code], timeoutMs: 10000 },
        }),
        textStep("命令结果已读取。"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input.includes("cancel")) {
    return {
      adapter: createFakeProvider([
        { delayMs: 8_000, chunks: [{ type: "text-delta", text: "late" }] },
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input.includes("approve")) {
    const project =
      session.projectId === null ? null : getProjectById(running.db, session.projectId);
    const root = project?.realPath ?? session.workspacePath;

    try {
      const version = createHash("sha256")
        .update(readFileSync(path.join(root, "note.txt")))
        .digest("hex");
      // The follow-up reply must reflect the real tool result: a rejected
      // approval returns APPROVAL_DENIED to the model, so the synthetic
      // provider must not claim the patch was applied in that branch.
      let step = 0;
      const adapter: ProviderAdapter = {
        id: "fake",
        capabilities: {
          streaming: true,
          toolCalls: true,
          vision: false,
          reasoning: false,
          maxContextTokens: 128_000,
        },
        async *streamStep(stepInput) {
          step += 1;
          if (step === 1) {
            yield {
              type: "tool-call",
              toolCall: {
                id: "call_patch",
                name: "apply_patch",
                args: {
                  path: "note.txt",
                  expectedVersion: version,
                  patch: "--- a/note.txt\n+++ b/note.txt\n@@ -1 +1,2 @@\n seed\n+approved\n",
                },
              },
            };
            yield { type: "finish", finishReason: "tool-calls" };
            return;
          }
          const lastTool = [...stepInput.messages]
            .reverse()
            .find((message) => message.role === "tool" && message.toolName === "apply_patch");
          let errorCode: string | undefined;
          if (lastTool !== undefined && lastTool.role === "tool") {
            try {
              const parsed = JSON.parse(lastTool.content) as { errorCode?: unknown };
              if (typeof parsed.errorCode === "string") errorCode = parsed.errorCode;
            } catch {
              // Non-JSON tool output is treated as an unknown result below.
            }
          }
          const denied =
            lastTool?.role === "tool" && (lastTool.isError === true || errorCode !== undefined);
          const text = denied
            ? "审批已拒绝，note.txt 未修改。"
            : lastTool?.role === "tool"
              ? "补丁已应用。"
              : "补丁结果不可用。";
          yield { type: "text-delta", text };
          yield {
            type: "finish",
            finishReason: "stop",
            usage: { inputTokens: 12_000, outputTokens: 800, totalTokens: 12_800 },
          };
        },
      };
      return {
        adapter,
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    } catch {
      return {
        adapter: createFakeProvider([textStep("找不到 note.txt。")]),
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    }
  }

  if (input === "question" || input === "question multi") {
    return {
      adapter: createFakeProvider([
        toolStep({
          id: "call_ask",
          name: "ask_user",
          args: {
            questions:
              input === "question multi"
                ? [
                    {
                      header: "包管理器",
                      question: "用哪个包管理器？",
                      options: [
                        { label: "pnpm", description: "沿用现有锁文件" },
                        { label: "npm", description: "改用 package-lock" },
                      ],
                    },
                    {
                      header: "范围",
                      question: "还要改哪些？",
                      multiple: true,
                      options: [{ label: "api" }, { label: "web" }],
                    },
                  ]
                : [
                    {
                      header: "包管理器",
                      question: "用哪个包管理器？",
                      options: [
                        { label: "pnpm", description: "沿用现有锁文件" },
                        { label: "npm", description: "改用 package-lock" },
                      ],
                    },
                  ],
          },
        }),
        textStep("已按选择继续。"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input === "retry once") {
    const key = `${session.id}:${turn.turnId}`;
    // The retry starts a new turn for the same session and input; fail the
    // first one, then complete the second so the real SettleNotice retry can
    // be exercised end to end.
    const priorKey = [...failedOnce].find((entry) => entry.startsWith(`${session.id}:`));
    if (priorKey === undefined) {
      failedOnce.add(key);
      const failure = {
        chunks: [
          {
            type: "error" as const,
            error: new ProviderError("PROVIDER_UNAVAILABLE", "fixture temporary failure"),
          },
        ],
      };
      return {
        adapter: createFakeProvider([failure, failure, failure]),
        model: turn.model ?? "deepseek-flash",
        contextWindow: 1_048_576,
      };
    }
    return {
      adapter: createFakeProvider([textStep("重试成功。")]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input === "file link") {
    return {
      adapter: createFakeProvider([
        textStep("文件链接：[linked.txt](linked.txt)、[missing.txt](missing.txt)"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  if (input.includes("list")) {
    return {
      adapter: createFakeProvider([
        {
          chunks: [
            { type: "text-delta", text: "我先看一下。" },
            {
              type: "tool-call",
              toolCall: { id: "call_list", name: "list_files", args: { path: "." } },
            },
            { type: "finish", finishReason: "tool-calls" },
          ],
        },
        textStep("项目文件已列出。"),
      ]),
      model: turn.model ?? "deepseek-flash",
      contextWindow: 1_048_576,
    };
  }

  return {
    adapter: createFakeProvider([textStep("收到。")]),
    model: turn.model ?? "deepseek-flash",
    contextWindow: 1_048_576,
  };
};

const catalogFetcher = async () => ({
  data: [
    { id: "deepseek-flash", input_modalities: ["text", "image"] },
    { id: "deepseek-chat", input_modalities: ["text"] },
  ],
});

/** Each Playwright test pairs a fresh browser; keep pairing limits out of the fixture. */
class E2eRateLimiter extends RateLimiter {
  override consume(key: string, limit: number, windowMs: number, now = Date.now()) {
    return super.consume(key, Math.max(limit, 100_000), windowMs, now);
  }
}

try {
  running = await startServer({
    rateLimiter: new E2eRateLimiter(),
    ...(vite === undefined ? {} : { devWeb: { generation, host: "127.0.0.1", port: vite.port } }),
    env: {
      LARNESS_DATA_DIR: dataDir,
      LARNESS_PORT: String(port),
      LARNESS_LOG_LEVEL: "warn",
    },
    logDestination: process.stderr,
    providerResolver: fakeProviderResolver,
    catalogFetcher,
    webSearchService: new WebSearchService({
      providerFactory: () => ({
        search: async () => [
          {
            title: "E2E search result",
            url: "https://example.com/result",
            snippet: "synthetic snippet",
            summary: "synthetic summary",
          },
        ],
        fetch: async () => ({ title: "E2E page", content: "synthetic content" }),
      }),
      now: () => 1_000,
    }),
    // The title summary races the turn and shares its resolved provider, so it
    // would consume the first scripted step of every session's opening turn.
    titleSummarizer: false,
  });
} catch (error) {
  await vite?.server.close();
  rmSync(dataDir, { recursive: true, force: true });
  throw error;
}

const e2eSecretStore = await SecretStore.open(dataDir);
createCredential(
  { db: running.db, secretStore: e2eSecretStore },
  { provider: "deepseek", label: "E2E Key", apiKey: "sk-e2e" },
);
await refreshModelCatalog(
  {
    db: running.db,
    secretStore: e2eSecretStore,
    fetcher: catalogFetcher,
  },
  { clientSessionId: "bs_e2e" },
);

running.sqlite
  .prepare(
    "INSERT OR IGNORE INTO model_profiles (id, label, provider, model, credential_profile_id, endpoint, capabilities_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
  .run(
    "deepseek-alt",
    "DeepSeek Alt",
    "deepseek",
    "deepseek-chat",
    null,
    null,
    JSON.stringify({
      streaming: true,
      toolCalls: true,
      vision: false,
      reasoning: false,
      maxContextTokens: 128_000,
    }),
    Date.now(),
  );

const client = await connectIpc({ dataDir, client: "e2e-setup" });

try {
  await client.request("init.apply", {
    host: "127.0.0.1",
    port,
    channel: "stable",
  });
} finally {
  client.close();
}

console.log(`[e2e] server ready on ${origin}; data dir ${dataDir}`);

const shutdown = async (): Promise<void> => {
  if (closed) return;
  closed = true;
  try {
    await running.shutdown("e2e");
  } finally {
    try {
      await vite?.server.close();
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
      process.exit(0);
    }
  }
};

process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());

setInterval(() => undefined, 1 << 30);
