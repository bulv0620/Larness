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
import { createProject } from "../apps/server/src/modules/projects/service.js";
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

interface FakePm2Process {
  id: number;
  status: string;
  name: string;
  namespace: string;
  entry: string;
  cwd: string;
  args: string[];
  log: string;
  interpreter: string;
  pid?: number;
}

const fakePm2Apps = new Map<string, FakePm2Process>();
let fakePm2NextPid = 6000;

/** Deterministic PM2 fixture for service-ops UI/E2E verification (no real daemon). */
const fakePm2 = {
  async list(): Promise<FakePm2Process[]> {
    return [...fakePm2Apps.values()].map((app) => ({ ...app }));
  },
  async find(name: string): Promise<FakePm2Process | "missing" | "unknown"> {
    const app = fakePm2Apps.get(name);
    return app ? { ...app } : "missing";
  },
  async start(_configPath: string, name: string): Promise<boolean> {
    const app = fakePm2Apps.get(name);
    if (!app) return false;
    app.status = "online";
    app.pid = ++fakePm2NextPid;
    return true;
  },
  async stop(name: string): Promise<boolean> {
    const app = fakePm2Apps.get(name);
    if (!app) return false;
    if (name.endsWith(":fragile")) return false;
    app.status = "stopped";
    app.pid = undefined;
    return true;
  },
  async restart(name: string): Promise<boolean> {
    const app = fakePm2Apps.get(name);
    if (!app) return false;
    if (name.endsWith(":fragile")) return false;
    app.status = "online";
    app.pid = ++fakePm2NextPid;
    return true;
  },
  async logPath(): Promise<string | null> {
    return null;
  },
  async close(): Promise<void> {},
};

let opsProjectDir: string | null = null;

async function seedOpsFixture(runningServer: {
  db: Parameters<typeof createProject>[0]["db"];
  dataDir: string;
  sqlite: { prepare(sql: string): { run(...args: unknown[]): unknown } };
}): Promise<void> {
  opsProjectDir = mkdtempSync(path.join(tmpdir(), "larness-e2e-ops-"));
  const opsProject = await createProject(
    { db: runningServer.db, dataDir: runningServer.dataDir },
    { name: "交付服务项目", rootPath: opsProjectDir },
  );
  const logsDir = path.join(runningServer.dataDir, "logs");
  const deployLogsDir = path.join(logsDir, "deploy");
  mkdirSync(deployLogsDir, { recursive: true, mode: 0o700 });
  const apiLog = path.join(logsDir, "ops-api.log");
  const workerLog = path.join(logsDir, "ops-worker.log");
  const fragileLog = path.join(logsDir, "ops-fragile.log");
  writeFileSync(apiLog, "api listening on 127.0.0.1:4100\napi ready\n", { mode: 0o600 });
  writeFileSync(workerLog, "worker stopped log\n", { mode: 0o600 });
  writeFileSync(fragileLog, "fragile service log\n", { mode: 0o600 });

  const base = {
    namespace: "larness",
    cwd: opsProjectDir,
    args: [],
    interpreter: process.execPath,
  };
  fakePm2Apps.set(`larness:${opsProject.id}:api`, {
    ...base,
    id: 1,
    status: "online",
    name: `larness:${opsProject.id}:api`,
    entry: "/fixture/api.mjs",
    log: apiLog,
    pid: 4321,
  });
  fakePm2Apps.set(`larness:${opsProject.id}:worker`, {
    ...base,
    id: 2,
    status: "stopped",
    name: `larness:${opsProject.id}:worker`,
    entry: "/fixture/worker.mjs",
    log: workerLog,
  });
  fakePm2Apps.set(`larness:${opsProject.id}:fragile`, {
    ...base,
    id: 3,
    status: "online",
    name: `larness:${opsProject.id}:fragile`,
    entry: "/fixture/fragile.mjs",
    log: fragileLog,
    pid: 4400,
  });
  fakePm2Apps.set("external-shared", {
    ...base,
    id: 4,
    status: "online",
    namespace: "external",
    name: "external-shared",
    entry: "/fixture/external.mjs",
    cwd: opsProjectDir,
    log: apiLog,
    pid: 4500,
  });

  const now = Date.now();
  const hex = (char: string) => char.repeat(64);
  const targetId = `tgt_${randomUUID()}`;
  const buildId = `bld_${randomUUID()}`;
  const artifactId = `art_${randomUUID()}`;
  const planId = `plan_${randomUUID()}`;
  const authorizationId = `dauth_${randomUUID()}`;
  const deploymentId = `dep_${randomUUID()}`;
  const pm2Name = `larness-${targetId}`;
  const deployLog = path.join(deployLogsDir, `${targetId}.log`);
  writeFileSync(deployLog, "deployment started\ndeployment healthy\n", { mode: 0o600 });
  fakePm2Apps.set(pm2Name, {
    ...base,
    id: 5,
    status: "online",
    name: pm2Name,
    entry: "/fixture/web.mjs",
    log: deployLog,
    pid: 5555,
  });

  const sqlite = runningServer.sqlite;
  sqlite
    .prepare(
      "INSERT INTO deployment_targets (id, project_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    )
    .run(targetId, opsProject.id, "web", now - 200_000, now - 100_000);
  sqlite
    .prepare(
      "INSERT INTO deployment_builds (id, target_id, project_id, request_key, requested_by, status, spec_json, spec_hash, log_ref, started_at, ended_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      buildId,
      targetId,
      opsProject.id,
      `fixture-build-${buildId}`,
      "fixture",
      "SUCCEEDED",
      "{}",
      hex("b"),
      `logs/deploy/${buildId}.log`,
      now - 200_000,
      now - 180_000,
      now - 200_000,
    );
  sqlite
    .prepare(
      "INSERT INTO deployment_artifacts (id, build_id, target_id, project_id, version, artifact_hash, artifact_path, size_bytes, file_count, spec_json, spec_hash, source_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      artifactId,
      buildId,
      targetId,
      opsProject.id,
      "2.1.0",
      hex("a"),
      `bundle/${artifactId}`,
      128,
      2,
      "{}",
      hex("c"),
      "{}",
      now - 180_000,
    );
  sqlite
    .prepare(
      "UPDATE deployment_targets SET current_artifact_id = ?, current_version = ? WHERE id = ?",
    )
    .run(artifactId, "2.1.0", targetId);
  sqlite
    .prepare(
      "INSERT INTO deployment_plans (id, target_id, project_id, artifact_id, version, plan_json, plan_hash, status, expires_at, request_key, requested_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      planId,
      targetId,
      opsProject.id,
      artifactId,
      "2.1.0",
      "{}",
      hex("d"),
      "SUCCEEDED",
      now + 600_000,
      `fixture-plan-${planId}`,
      "fixture",
      now - 190_000,
    );
  sqlite
    .prepare(
      "INSERT INTO deployment_authorizations (id, plan_id, target_id, project_id, action, actor_type, actor_id, policy, policy_snapshot_id, status, plan_hash, artifact_hash, scope_json, scope_hash, request_key, expires_at, created_at) VALUES (?, ?, ?, ?, 'apply', 'human', ?, 'standard', ?, 'CONSUMED', ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      authorizationId,
      planId,
      targetId,
      opsProject.id,
      "fixture",
      "psnap_fixture",
      hex("d"),
      hex("a"),
      "{}",
      hex("e"),
      `fixture-auth-${authorizationId}`,
      now + 600_000,
      now - 185_000,
    );
  sqlite
    .prepare(
      "INSERT INTO service_ops_deployments (id, target_id, project_id, plan_id, authorization_id, artifact_id, version, status, plan_hash, artifact_hash, actor_type, actor_id, policy, policy_snapshot_id, started_at, ended_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'SUCCEEDED', ?, ?, 'human', ?, 'standard', ?, ?, ?, ?)",
    )
    .run(
      deploymentId,
      targetId,
      opsProject.id,
      planId,
      authorizationId,
      artifactId,
      "2.1.0",
      hex("d"),
      hex("a"),
      "fixture",
      "psnap_fixture",
      now - 180_000,
      now - 160_000,
      now - 180_000,
    );
  sqlite
    .prepare(
      "INSERT INTO service_ops_services (target_id, project_id, name, namespace, pm2_name, desired_state, observed_state, current_artifact_id, current_version, config_json, pid, last_health_at, reason_code, created_at, updated_at) VALUES (?, ?, ?, 'larness', ?, 'running', 'running', ?, ?, ?, ?, ?, NULL, ?, ?)",
    )
    .run(
      targetId,
      opsProject.id,
      "web",
      pm2Name,
      artifactId,
      "2.1.0",
      "{}",
      5555,
      now - 30_000,
      now - 200_000,
      now - 10_000,
    );
}

try {
  running = await startServer({
    pm2: fakePm2 as never,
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
await seedOpsFixture(running);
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
      if (opsProjectDir) rmSync(opsProjectDir, { recursive: true, force: true });
      process.exit(0);
    }
  }
};

process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());

setInterval(() => undefined, 1 << 30);
