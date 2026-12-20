// V3 simulated scenario data. All numbers, files, tool records, tests and services are prototype fixtures.
(function () {
  const esc = (s) =>
    String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function tokenize(code, lang) {
    if (lang === "diff") {
      return code
        .split("\n")
        .map((line) => {
          const cls = line.startsWith("+")
            ? "add"
            : line.startsWith("-")
              ? "del"
              : line.startsWith("@@")
                ? "hunk"
                : "";
          return cls ? `<span class="${cls}">${esc(line)}</span>` : esc(line);
        })
        .join("\n");
    }
    if (lang === "bash") {
      return code
        .split("\n")
        .map((line) => {
          if (/^\s*#/.test(line)) return `<span class="tok-c">${esc(line)}</span>`;
          if (/^\s*\$\s/.test(line)) {
            const rest = line.replace(/^\s*\$\s/, "");
            const m = rest.match(/^(\S+)(.*)$/);
            return `<span class="tok-p">$ </span><span class="tok-f">${esc(m ? m[1] : rest)}</span>${m ? `<span class="tok-t">${esc(m[2])}</span>` : ""}`;
          }
          return `<span class="tok-t">${esc(line)}</span>`;
        })
        .join("\n");
    }
    if (lang === "css") return highlightCss(code);
    return highlightTs(code);
  }

  function highlightTs(code) {
    const rule =
      /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b(?:import|from|export|function|const|let|return|if|else|await|async|new|type|interface|extends|for|of|true|false|null|undefined|default|class|as)\b)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_$][\w$]*(?=\())|(\b[A-Z][A-Za-z0-9_]*\b)|(<\/?[A-Za-z][A-Za-z0-9]*|\/?>)/g;
    let out = "";
    let last = 0;
    for (const m of code.matchAll(rule)) {
      out += esc(code.slice(last, m.index));
      if (m[1]) out += `<span class="tok-c">${esc(m[1])}</span>`;
      else if (m[2]) out += `<span class="tok-s">${esc(m[2])}</span>`;
      else if (m[3]) out += `<span class="tok-k">${esc(m[3])}</span>`;
      else if (m[4]) out += `<span class="tok-n">${esc(m[4])}</span>`;
      else if (m[5]) out += `<span class="tok-f">${esc(m[5])}</span>`;
      else if (m[6]) out += `<span class="tok-y">${esc(m[6])}</span>`;
      else if (m[7]) out += `<span class="tok-g">${esc(m[7])}</span>`;
      last = rule.lastIndex;
    }
    out += esc(code.slice(last));
    return out;
  }

  function highlightCss(code) {
    const rule =
      /(\/\*[\s\S]*?\*\/)|([.#][A-Za-z_-][\w-]*)|(--[\w-]+)|([\w-]+)(?=\s*:)|(\b\d+(?:\.\d+)?(?:px|rem|em|ms|s|%)?)|("[^"]*")/g;
    let out = "";
    let last = 0;
    for (const m of code.matchAll(rule)) {
      out += esc(code.slice(last, m.index));
      if (m[1]) out += `<span class="tok-c">${esc(m[1])}</span>`;
      else if (m[2]) out += `<span class="tok-y">${esc(m[2])}</span>`;
      else if (m[3]) out += `<span class="tok-k">${esc(m[3])}</span>`;
      else if (m[4]) out += `<span class="tok-f">${esc(m[4])}</span>`;
      else if (m[5]) out += `<span class="tok-n">${esc(m[5])}</span>`;
      else if (m[6]) out += `<span class="tok-s">${esc(m[6])}</span>`;
      last = rule.lastIndex;
    }
    out += esc(code.slice(last));
    return out;
  }

  function codeBlock(lang, code) {
    return `<div class="code-block"><div class="code-head"><span class="code-lang">${esc(lang)}</span><button type="button" class="code-copy" data-action="copy-code" data-copy-id="cb-${Math.random().toString(36).slice(2, 8)}" aria-label="复制代码">${window.V3Brand.get("copy")}<span>复制</span></button></div><pre><code>${tokenize(code, lang)}</code></pre></div>`;
  }

  const LOGIN_PAGE_CODE = `import { useState } from "react";
import { LoginForm } from "./LoginForm";
import { PasskeyButton } from "./PasskeyButton";
import { AuthError } from "./AuthError";
import { usePasskeyLogin } from "./usePasskeyLogin";
import type { AuthState } from "./authState";
import "./auth.css";

interface LoginPageProps {
  instanceName?: string;
  onSuccess: () => void;
}

export function LoginPage({ instanceName = "larness.local", onSuccess }: LoginPageProps) {
  const [state, setState] = useState<AuthState>({ phase: "idle" });
  const passkey = usePasskeyLogin({ onSuccess, onError: (error) => setState({ phase: "error", error }) });

  return (
    <main className="auth-page" data-state={state.phase}>
      <header className="auth-intro">
        <BrandMark />
        <h1>欢迎使用 Larness</h1>
        {instanceName ? <p className="auth-domain">{instanceName}</p> : null}
      </header>

      <LoginForm
        state={state}
        onChange={setState}
        footer={<PasskeyButton state={state} onClick={passkey.start} />}
      />
      <AuthError message={state.phase === "error" ? state.error : null} />
    </main>
  );
}`;

  const LOGIN_FORM_CODE = `import { useId } from "react";
import { Button } from "../../components/Button";
import { InlineError } from "../../components/InlineError";
import type { AuthState } from "./authState";

interface LoginFormProps {
  state: AuthState;
  onChange: (next: AuthState) => void;
  footer?: React.ReactNode;
}

export function LoginForm({ state, onChange, footer }: LoginFormProps) {
  const errorId = useId();
  const busy = state.phase === "loading";

  return (
    <form className="auth-form" aria-busy={busy} noValidate>
      <label className="auth-field">
        <span>邮箱或用户名</span>
        <input
          name="identifier"
          autoComplete="username"
          aria-describedby={state.phase === "error" ? errorId : undefined}
          disabled={busy}
        />
      </label>
      <Button type="submit" variant="graphite" disabled={busy}>
        {busy ? "正在验证…" : "继续"}
      </Button>
      <InlineError id={errorId} message={state.phase === "error" ? state.error : null} />
      {footer}
    </form>
  );
}`;

  const LOGIN_TEST_CODE = `import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LoginPage } from "./LoginPage";

describe("LoginPage", () => {
  it("keeps the passkey entry visible on mobile", async () => {
    render(<LoginPage onSuccess={() => {}} />);
    expect(screen.getByRole("button", { name: "使用通行密钥登录" })).toBeVisible();
  });

  it("moves focus to the passkey button after the form", async () => {
    const user = userEvent.setup();
    render(<LoginPage onSuccess={() => {}} />);

    await user.click(screen.getByRole("button", { name: "继续" }));
    await user.tab();

    expect(screen.getByRole("button", { name: "使用通行密钥登录" })).toHaveFocus();
  });

  it("links the error message to the identifier field", async () => {
    render(<LoginPage onSuccess={() => {}} />);
    const input = screen.getByLabelText("邮箱或用户名");
    expect(input).toHaveAccessibleDescription(/无法验证/);
  });
});`;

  const AUTH_CSS_CODE = `/* src/features/auth/auth.css */
.auth-page {
  min-height: 100dvh;
  display: grid;
  align-content: center;
  gap: 28px;
  padding: 32px 24px calc(24px + env(safe-area-inset-bottom));
  background: var(--app-bg);
}

.auth-intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
}

.auth-intro h1 {
  font-size: 28px;
  line-height: 36px;
  letter-spacing: -0.02em;
}

.auth-form {
  display: grid;
  gap: 12px;
  width: min(100%, 360px);
  margin: 0 auto;
}

@media (max-width: 360px) {
  .auth-page { padding-inline: 16px; }
  .auth-intro h1 { font-size: 26px; }
}`;

  const REGISTER_CODE = `export function RegisterPage() {
  return (
    <main className="auth-page">
      <h1>注册通行密钥</h1>
      <p>在运行 Larness 的主机上批准这台设备。</p>
    </main>
  );
}`;

  const LOGIN_ROUTE_CODE = `import { Navigate, useNavigate } from "react-router-dom";
import { LoginPage } from "@/features/auth/LoginPage";

export function LoginRoute() {
  const navigate = useNavigate();
  return <LoginPage instanceName="larness.local" onSuccess={() => navigate("/", { replace: true })} />;
}`;

  const read = (path, meta) => ({
    tool: "read_file",
    label: "读取",
    type: "read",
    target: path,
    meta,
    icon: "fileCode",
  });
  const list = (path, meta) => ({
    tool: "list_files",
    label: "列出",
    type: "list",
    target: path,
    meta,
    icon: "folder",
  });
  const search = (query, meta) => ({
    tool: "search_code",
    label: "搜索",
    type: "search",
    target: query,
    meta,
    icon: "search",
  });
  const patch = (path, add, del, created = false) => ({
    tool: "apply_patch",
    label: created ? "新建" : "修改",
    type: "edit",
    target: path,
    meta: `+${add} −${del}`,
    add,
    del,
    icon: "edit",
  });
  const write = (path, add) => ({
    tool: "write_file",
    label: "新建",
    type: "edit",
    target: path,
    meta: `+${add}`,
    add,
    del: 0,
    icon: "edit",
  });
  const run = (cmd, status, meta) => ({
    tool: "run_command",
    label: "运行",
    type: "run",
    target: cmd,
    meta,
    status,
    icon: "terminal",
  });

  const rounds = {
    a: {
      id: "a",
      title: "探索登录与通行密钥代码",
      short: "探索代码",
      summary: "读取 10 个文件 · 列出 2 个目录 · 搜索 2 次引用",
      records: [
        list("src/features/auth", "9 个文件"),
        list("src/styles", "14 个文件"),
        search("passkey", "6 处引用"),
        search("LoginPage", "9 处引用"),
        read("src/features/auth/LoginPage.tsx", "112 行"),
        read("src/features/auth/AuthScreen.tsx", "84 行"),
        read("src/features/auth/PasskeyButton.tsx", "46 行"),
        read("src/features/auth/usePasskeyLogin.ts", "68 行"),
        read("src/features/auth/login.css", "86 行"),
        read("src/features/auth/auth.css", "94 行"),
        read("src/features/auth/constants.ts", "22 行"),
        read("src/features/session/sessionStore.ts", "57 行"),
        read("src/lib/passkey.ts", "73 行"),
        read("src/styles/responsive.css", "41 行"),
      ],
    },
    b: {
      id: "b",
      title: "梳理测试与依赖",
      short: "梳理测试",
      summary: "读取 8 个文件 · 搜索 1 次引用 · 提问 1 次",
      records: [
        read("src/features/auth/LoginPage.test.tsx", "74 行"),
        read("src/features/auth/RegisterPage.test.tsx", "58 行"),
        read("src/features/auth/authState.ts", "31 行"),
        read("src/components/Button.tsx", "52 行"),
        read("src/components/InlineError.tsx", "38 行"),
        read("src/theme/tokens.css", "64 行"),
        read("package.json", "48 行"),
        read("vitest.config.ts", "26 行"),
        search("data-testid", "11 处引用"),
        {
          tool: "ask_user_question",
          label: "提问",
          type: "ask",
          target: "登录页是否保留实例名称",
          meta: "已回答",
          icon: "question",
        },
      ],
    },
    c: {
      id: "c",
      title: "拆分登录组件与样式",
      short: "拆分组件",
      summary: "修改 9 个文件 · 读取 4 个文件 · 搜索 1 次引用",
      records: [
        read("src/features/auth/RegisterPage.tsx", "96 行"),
        read("src/components/FormField.tsx", "38 行"),
        read("src/styles/forms.css", "52 行"),
        read("src/lib/validation.ts", "44 行"),
        search("aria-describedby", "4 处引用"),
        patch("src/features/auth/LoginPage.tsx", 86, 42),
        patch("src/features/auth/PasskeyButton.tsx", 38, 19),
        patch("src/features/auth/usePasskeyLogin.ts", 41, 27),
        patch("src/features/auth/authState.ts", 48, 4),
        patch("src/features/auth/AuthError.tsx", 46, 0, true),
        patch("src/features/auth/auth.css", 63, 31),
        patch("src/theme/tokens.css", 19, 8),
        patch("src/components/Button.tsx", 17, 7),
        write("src/features/auth/LoginForm.tsx", 94),
      ],
    },
    d: {
      id: "d",
      title: "补充测试并首次验证",
      short: "补充测试",
      summary: "修改 5 个文件 · 运行 1 次测试（未通过）",
      records: [
        read("src/features/auth/testUtils.tsx", "29 行"),
        patch("src/features/auth/LoginPage.test.tsx", 78, 14),
        patch("src/features/auth/LoginForm.test.tsx", 67, 0, true),
        patch("src/features/auth/passkey.test.ts", 22, 9),
        patch("src/styles/responsive.css", 24, 11),
        patch("src/components/InlineError.tsx", 32, 11),
        run("pnpm test -- auth", "failed", "2 失败 · 40 通过 · 12.4s"),
      ],
    },
    e: {
      id: "e",
      title: "修复失败并重新验证",
      short: "修复验证",
      summary: "修改 1 个文件 · 测试 42 项通过 · 静态检查通过",
      records: [
        read("src/features/auth/LoginPage.tsx", "120 行"),
        patch("src/features/auth/LoginRoute.tsx", 21, 2),
        run("pnpm test -- auth", "ok", "42 通过 · 4.8s"),
        run("pnpm lint && pnpm typecheck", "ok", "通过 · 5.2s"),
      ],
    },
    f: {
      id: "f",
      title: "正在运行构建与最终检查",
      short: "构建检查",
      summary: "已调用 49 次工具 · 修改 15 个文件",
      records: [run("pnpm build", "running", "运行中 · 8.6s")],
    },
  };
  // Round E read record should point at LoginRoute.tsx to keep read count = 24 unique files.
  rounds.e.records[0] = read("src/features/auth/LoginRoute.tsx", "42 行");

  const changedFiles = [
    { path: "src/features/auth/LoginPage.tsx", status: "M", add: 86, del: 42, group: "components" },
    { path: "src/features/auth/LoginForm.tsx", status: "A", add: 94, del: 0, group: "components" },
    {
      path: "src/features/auth/PasskeyButton.tsx",
      status: "M",
      add: 38,
      del: 19,
      group: "components",
    },
    {
      path: "src/features/auth/usePasskeyLogin.ts",
      status: "M",
      add: 41,
      del: 27,
      group: "components",
    },
    { path: "src/features/auth/authState.ts", status: "M", add: 48, del: 4, group: "components" },
    { path: "src/features/auth/AuthError.tsx", status: "A", add: 46, del: 0, group: "components" },
    { path: "src/features/auth/auth.css", status: "M", add: 63, del: 31, group: "styles" },
    { path: "src/theme/tokens.css", status: "M", add: 19, del: 8, group: "styles" },
    { path: "src/components/Button.tsx", status: "M", add: 17, del: 7, group: "components" },
    { path: "src/features/auth/LoginPage.test.tsx", status: "M", add: 78, del: 14, group: "tests" },
    { path: "src/features/auth/LoginForm.test.tsx", status: "A", add: 67, del: 0, group: "tests" },
    { path: "src/features/auth/passkey.test.ts", status: "M", add: 22, del: 9, group: "tests" },
    { path: "src/styles/responsive.css", status: "M", add: 24, del: 11, group: "styles" },
    { path: "src/components/InlineError.tsx", status: "M", add: 32, del: 11, group: "components" },
    { path: "src/features/auth/LoginRoute.tsx", status: "M", add: 21, del: 2, group: "routes" },
  ];
  const added = changedFiles.reduce((n, f) => n + f.add, 0);
  const deleted = changedFiles.reduce((n, f) => n + f.del, 0);

  const files = {
    "src/features/auth/LoginPage.tsx": { lang: "tsx", code: LOGIN_PAGE_CODE },
    "src/features/auth/LoginForm.tsx": { lang: "tsx", code: LOGIN_FORM_CODE },
    "src/features/auth/LoginPage.test.tsx": { lang: "tsx", code: LOGIN_TEST_CODE },
    "src/features/auth/auth.css": { lang: "css", code: AUTH_CSS_CODE },
    "src/features/auth/RegisterPage.tsx": { lang: "tsx", code: REGISTER_CODE },
    "src/features/auth/LoginRoute.tsx": { lang: "tsx", code: LOGIN_ROUTE_CODE },
  };

  const diffs = {
    "src/features/auth/LoginPage.tsx": `@@ -1,21 +1,34 @@
-import { useState } from "react";
-import { PasskeyButton } from "./PasskeyButton";
-import { usePasskey } from "./usePasskey";
+import { useState } from "react";
+import { LoginForm } from "./LoginForm";
+import { PasskeyButton } from "./PasskeyButton";
+import { AuthError } from "./AuthError";
+import { usePasskeyLogin } from "./usePasskeyLogin";
+import type { AuthState } from "./authState";
 import "./auth.css";
\x20
-export function LoginPage() {
-  const [error, setError] = useState("");
-  const [loading, setLoading] = useState(false);
+interface LoginPageProps {
+  instanceName?: string;
+  onSuccess: () => void;
+}
+
+export function LoginPage({ instanceName = "larness.local", onSuccess }: LoginPageProps) {
+  const [state, setState] = useState<AuthState>({ phase: "idle" });
+  const passkey = usePasskeyLogin({ onSuccess, onError: (error) => setState({ phase: "error", error }) });
+
   return (
-    <div className="login-page">
-      <h1>欢迎使用 Larness</h1>
-      <PasskeyButton onClick={login} disabled={loading} />
-      {error && <p className="login-error">{error}</p>}
-    </div>
+    <main className="auth-page" data-state={state.phase}>
+      <header className="auth-intro">
+        <BrandMark />
+        <h1>欢迎使用 Larness</h1>
+        {instanceName ? <p className="auth-domain">{instanceName}</p> : null}
+      </header>
+      <LoginForm state={state} onChange={setState} footer={<PasskeyButton state={state} onClick={passkey.start} />} />
+      <AuthError message={state.phase === "error" ? state.error : null} />
+    </main>
   );
 }`,
    "src/features/auth/LoginForm.tsx": `@@ -0,0 +1,24 @@
+import { useId } from "react";
+import { Button } from "../../components/Button";
+import { InlineError } from "../../components/InlineError";
+import type { AuthState } from "./authState";
+
+interface LoginFormProps {
+  state: AuthState;
+  onChange: (next: AuthState) => void;
+  footer?: React.ReactNode;
+}
+
+export function LoginForm({ state, onChange, footer }: LoginFormProps) {
+  const errorId = useId();
+  const busy = state.phase === "loading";
+  return (
+    <form className="auth-form" aria-busy={busy} noValidate>
+      <label className="auth-field">
+        <span>邮箱或用户名</span>
+        <input name="identifier" autoComplete="username" aria-describedby={state.phase === "error" ? errorId : undefined} />
+      </label>
+      <Button type="submit" variant="graphite" disabled={busy}>{busy ? "正在验证…" : "继续"}</Button>
+      <InlineError id={errorId} message={state.phase === "error" ? state.error : null} />
+      {footer}
+    </form>
+  );
+}`,
    "src/features/auth/LoginPage.test.tsx": `@@ -8,12 +8,22 @@
 describe("LoginPage", () => {
-  it("renders the passkey button", () => {
+  it("keeps the passkey entry visible on mobile", async () => {
     render(<LoginPage onSuccess={() => {}} />);
-    expect(screen.getByText("使用通行密钥登录")).toBeTruthy();
+    expect(screen.getByRole("button", { name: "使用通行密钥登录" })).toBeVisible();
+  });
+
+  it("moves focus to the passkey button after the form", async () => {
+    const user = userEvent.setup();
+    render(<LoginPage onSuccess={() => {}} />);
+    await user.click(screen.getByRole("button", { name: "继续" }));
+    await user.tab();
+    expect(screen.getByRole("button", { name: "使用通行密钥登录" })).toHaveFocus();
   });
 });`,
  };

  const tree = [
    {
      name: "src",
      type: "folder",
      open: true,
      children: [
        {
          name: "features",
          type: "folder",
          open: true,
          children: [
            {
              name: "auth",
              type: "folder",
              open: true,
              children: [
                { name: "AuthError.tsx", path: "src/features/auth/AuthError.tsx", status: "A" },
                { name: "auth.css", path: "src/features/auth/auth.css", status: "M" },
                { name: "authState.ts", path: "src/features/auth/authState.ts", status: "M" },
                { name: "LoginForm.tsx", path: "src/features/auth/LoginForm.tsx", status: "A" },
                {
                  name: "LoginForm.test.tsx",
                  path: "src/features/auth/LoginForm.test.tsx",
                  status: "A",
                },
                { name: "LoginPage.tsx", path: "src/features/auth/LoginPage.tsx", status: "M" },
                {
                  name: "LoginPage.test.tsx",
                  path: "src/features/auth/LoginPage.test.tsx",
                  status: "M",
                },
                { name: "LoginRoute.tsx", path: "src/features/auth/LoginRoute.tsx", status: "M" },
                {
                  name: "PasskeyButton.tsx",
                  path: "src/features/auth/PasskeyButton.tsx",
                  status: "M",
                },
                {
                  name: "usePasskeyLogin.ts",
                  path: "src/features/auth/usePasskeyLogin.ts",
                  status: "M",
                },
              ],
            },
            {
              name: "session",
              type: "folder",
              open: false,
              children: [{ name: "sessionStore.ts", path: "src/features/session/sessionStore.ts" }],
            },
          ],
        },
        {
          name: "components",
          type: "folder",
          open: true,
          children: [
            { name: "Button.tsx", path: "src/components/Button.tsx", status: "M" },
            { name: "InlineError.tsx", path: "src/components/InlineError.tsx", status: "M" },
          ],
        },
        {
          name: "styles",
          type: "folder",
          open: true,
          children: [{ name: "responsive.css", path: "src/styles/responsive.css", status: "M" }],
        },
        {
          name: "theme",
          type: "folder",
          open: true,
          children: [{ name: "tokens.css", path: "src/theme/tokens.css", status: "M" }],
        },
      ],
    },
  ];

  const plan = {
    title: "登录模块重构",
    steps: [
      {
        id: "explore",
        title: "探索登录流程与通行密钥实现",
        detail: "读取 10 个文件",
        rounds: ["a"],
      },
      {
        id: "confirm",
        title: "梳理测试并确认实例名称",
        detail: "读取 8 个文件 · 提问 1 次",
        rounds: ["b"],
      },
      { id: "split", title: "拆分登录组件与样式", detail: "修改 9 个文件", rounds: ["c"] },
      {
        id: "test",
        title: "补充测试并首次验证",
        detail: "5 个文件 · 首次 2 项失败",
        rounds: ["d"],
      },
      {
        id: "build",
        title: "修复测试并运行最终检查",
        detail: "42 项通过 · 构建与预览",
        rounds: ["e", "f"],
      },
    ],
  };

  const question = {
    id: "q-instance-name",
    kicker: "需要你回答",
    title: "登录页还要保留实例名称吗？",
    reason:
      "登录页顶部目前显示 larness.local；保留它在多实例环境下更容易区分来源，移除后界面会更干净。",
    options: [
      {
        id: "keep",
        label: "保留实例名称",
        hint: "推荐 · 顶部显示 larness.local",
        ack: "好的，保留实例名称，移动端与桌面一致。接下来拆分组件与样式。",
        outcome: "保留实例名称 larness.local，移动端与桌面一致",
        previewDomain: true,
      },
      {
        id: "remove",
        label: "移除实例名称",
        hint: "只保留欢迎标题与登录动作",
        ack: "好的，已移除实例名称，登录页只保留欢迎标题与登录动作。接下来拆分组件与样式。",
        outcome: "已移除实例名称，登录页只保留欢迎标题与登录动作",
        previewDomain: false,
      },
      {
        id: "mobile-hide",
        label: "仅在移动端隐藏",
        hint: "桌面保留、手机简化",
        ack: "好的，桌面保留实例名称并在移动端隐藏。接下来拆分组件与样式。",
        outcome: "移动端隐藏实例名称，桌面保留 larness.local",
        previewDomain: true,
        mobileHidden: true,
      },
    ],
  };

  const approval = {
    kicker: "需要你批准",
    title: "允许运行登录模块测试吗？",
    command: "pnpm test -- auth",
    cwd: "~/Projects/Larness",
    duration: "约 12 秒",
    detail:
      "将在项目目录启动本地 Vitest 进程，读取项目源码与测试文件，并可能写入测试缓存。命令以本机账户权限运行，未经 OS 级沙箱隔离；虽然测试脚本本身通常不访问外部网络，但 Larness 无法保证其依赖不会联网。",
    scope: "工作目录：~/Projects/Larness · 预计约 12 秒 · 审批仅对本次执行生效",
  };

  const findingsAI = `
    <p>我读完了登录与通行密钥相关代码，现状主要有三个问题：</p>
    <ul>
      <li><code>LoginPage.tsx</code> 同时负责表单、通行密钥和错误状态，移动端只能靠样式覆盖；</li>
      <li>失败时焦点顺序会跳回顶部，读屏软件也无法把错误提示关联回输入框；</li>
      <li>登录与注册共用 <code>login.css</code>，修改间距时容易互相影响。</li>
    </ul>
    <blockquote>现有登录页把三类职责放在同一个组件里，测试只能验证文案是否存在，无法验证焦点与错误恢复。</blockquote>
    <p>旧的核心结构如下：</p>
    ${codeBlock(
      "tsx",
      `export function LoginPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  return (
    <div className="login-page">
      <h1>欢迎使用 Larness</h1>
      <PasskeyButton onClick={login} disabled={loading} />
      {error && <p className="login-error">{error}</p>}
    </div>
  );
}`,
    )}
    <p>我会先把表单、通行密钥和错误呈现拆开，再补齐焦点顺序与移动端布局测试。</p>`;

  const fixAI = `
    <p>两个失败都与焦点顺序和错误提示的 <code>aria-live</code> 关联有关：</p>
    <ul>
      <li><code>LoginPage.test.tsx</code> 期望 Tab 后落在通行密钥按钮，但错误提示抢占了焦点；</li>
      <li><code>LoginForm.test.tsx</code> 中错误文本没有通过 <code>aria-describedby</code> 指向输入框。</li>
    </ul>
    <p>我会调整 <code>LoginRoute.tsx</code> 的 DOM 顺序，并让 <code>InlineError</code> 通过描述 ID 关联输入框后重新验证。</p>`;

  const failureDetail = {
    command: "pnpm test -- auth",
    summary: "2 个失败 · 40 个通过 · 12.4s",
    lines: [
      { tone: "fail", text: "FAIL  src/features/auth/LoginPage.test.tsx > 键盘顺序与焦点" },
      { tone: "dim", text: 'expected focus on [data-testid="passkey-button"]' },
      { tone: "dim", text: 'received focus on [data-testid="error-banner"]' },
      { tone: "fail", text: "FAIL  src/features/auth/LoginForm.test.tsx > 错误提示与输入框关联" },
      { tone: "dim", text: "expected input to be described by #auth-error" },
    ],
  };

  const testSuites = [
    { name: "LoginPage.test.tsx", count: 12 },
    { name: "LoginForm.test.tsx", count: 16 },
    { name: "passkey.test.ts", count: 8 },
    { name: "authState.test.ts", count: 6 },
  ];

  const summaryStats = {
    toolCalls: 50,
    filesRead: 24,
    filesChanged: 15,
    added,
    deleted,
    tests: 42,
    suites: 4,
    duration: "20 分 14 秒",
    callsAtRunning: 49,
  };

  function previewCardHTML() {
    return `<div class="outcome-card preview-card">
      <div class="outcome-main">
        <span class="outcome-icon">${window.V3Brand.get("monitor")}</span>
        <div class="outcome-text">
          <span class="outcome-label">预览</span>
          <span class="outcome-title">登录页 · 开发预览</span>
          <span class="outcome-meta"><span class="status-dot is-live" aria-hidden="true"></span>已登记服务 · 运行中 · larness.local:5173/auth</span>
        </div>
      </div>
      <button type="button" class="outcome-btn" data-action="open-preview-sheet">打开预览</button>
    </div>`;
  }

  function gitCardHTML() {
    const top = changedFiles.slice(0, 3);
    return `<div class="outcome-card git-card">
      <div class="outcome-main">
        <span class="outcome-icon">${window.V3Brand.get("gitBranch")}</span>
        <div class="outcome-text">
          <span class="outcome-label">代码变更</span>
          <span class="outcome-title">${summaryStats.filesChanged} 个文件 · <span class="stat-add">+${summaryStats.added}</span> <span class="stat-del">−${summaryStats.deleted}</span></span>
          <span class="outcome-meta">分支 refactor/auth-flow</span>
        </div>
      </div>
      <ul class="git-mini-list">${top
        .map(
          (f) =>
            `<li><span class="gm-path"><strong>${esc(f.path.split("/").pop())}</strong><span class="gm-dir">${esc(f.path.split("/").slice(0, -1).join("/"))}</span></span><span class="gm-stat"><span class="stat-add">+${f.add}</span> <span class="stat-del">−${f.del}</span></span></li>`,
        )
        .join("")}</ul>
      <button type="button" class="outcome-btn is-quiet" data-action="open-changes-sheet">查看全部 ${summaryStats.filesChanged} 个文件</button>
    </div>`;
  }

  function checksHTML() {
    return `<div class="outcome-card checks-card">
      <div class="outcome-head-row">
        <span class="outcome-label">验证结果</span>
        <span class="checks-total">${summaryStats.tests} 项测试通过 · 0 失败</span>
      </div>
      <div class="md-table-wrap"><table class="md-table result-table">
        <thead><tr><th scope="col">检查项</th><th scope="col">结果</th><th scope="col">耗时</th></tr></thead>
        <tbody>
          <tr><td>单元与移动端测试（4 个文件）</td><td><span class="res-ok">${summaryStats.tests} 通过</span></td><td>4.8s</td></tr>
          <tr><td>ESLint</td><td><span class="res-ok">通过</span></td><td>2.1s</td></tr>
          <tr><td>TypeScript 类型检查</td><td><span class="res-ok">通过</span></td><td>3.1s</td></tr>
          <tr><td>生产构建</td><td><span class="res-ok">通过</span></td><td>8.6s</td></tr>
        </tbody>
      </table></div>
    </div>`;
  }

  function finalAI(answerId = "keep") {
    const opt = question.options.find((o) => o.id === answerId) || question.options[0];
    return `
    <h3>登录模块重构完成</h3>
    <p>登录页已拆分为独立的表单、通行密钥、错误提示与状态模块，${esc(opt.outcome)}，并补齐了移动端布局与焦点顺序测试。</p>
    <ul class="final-list">
      <li>新增 <code>LoginForm</code>、<code>AuthError</code> 与 <code>authState</code>，登录与注册不再共享样式；</li>
      <li>错误提示通过 <code>aria-describedby</code> 关联输入框，Tab 顺序按视觉顺序排列；</li>
      <li>移动端在 320–430px 下保持按钮可见与换行稳定，安全区与软键盘不遮挡输入。</li>
    </ul>`;
  }

  const verification = {
    summary: "42 项测试通过 · 类型检查通过 · 构建成功",
    rows: [
      { name: "单元与移动端测试", detail: "4 个文件", result: "42 通过", time: "4.8s" },
      { name: "ESLint", detail: "2.1s", result: "通过", time: "2.1s" },
      { name: "TypeScript 类型检查", detail: "3.1s", result: "通过", time: "3.1s" },
      { name: "生产构建", detail: "8.6s", result: "通过", time: "8.6s" },
    ],
  };

  const extraFiles = {
    "README.md": {
      lang: "md",
      code: `# Larness

本机单实例工作空间。管理面、Agent、终端与预览服务运行在同一台主机。

## 开发

\`\`\`bash
pnpm install
pnpm dev      # Server + Vite + TUI
pnpm check    # biome + typecheck + unit tests
\`\`\`

## 目录

- \`apps/web\` — Web 客户端
- \`apps/server\` — 管理面与执行层
- \`packages/ui\` — 共享界面原语`,
    },
    "package.json": {
      lang: "json",
      code: `{
  "name": "larness",
  "version": "0.9.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "node scripts/dev.mjs",
    "build": "pnpm -r build",
    "check": "biome ci . && pnpm typecheck && pnpm test",
    "test": "vitest run"
  },
  "packageManager": "pnpm@10.34.9"
}`,
    },
    "src/theme/tokens.css": {
      lang: "css",
      code: `:root {
  --app-bg: #f5f6f8;
  --panel: #ffffff;
  --ink: #1d1d1f;
  --ink-2: #686d77;
  --brand: #4769b2;
  --composer-border: #e2e5ea;
  --radius-composer: 28px;
  --shadow-composer:
    0 1px 2px rgba(16, 24, 40, 0.035),
    0 10px 26px rgba(16, 24, 40, 0.056);
}

[data-theme="dark"] {
  --app-bg: #101114;
  --panel: #191b1f;
  --ink: #f5f5f7;
  --brand: #a8c4ff;
}`,
    },
    "src/features/auth/LoginPage.tsx": { lang: "tsx", code: LOGIN_PAGE_CODE },
    "src/features/auth/LoginForm.tsx": { lang: "tsx", code: LOGIN_FORM_CODE },
    "src/features/auth/LoginPage.test.tsx": { lang: "tsx", code: LOGIN_TEST_CODE },
    "src/features/auth/auth.css": { lang: "css", code: AUTH_CSS_CODE },
    "src/features/auth/RegisterPage.tsx": { lang: "tsx", code: REGISTER_CODE },
    "src/features/auth/LoginRoute.tsx": { lang: "tsx", code: LOGIN_ROUTE_CODE },
  };
  const allFiles = { ...files, ...extraFiles };

  const git = {
    branch: "refactor/auth-flow",
    staged: [
      { path: "src/features/auth/LoginForm.tsx", status: "A", add: 94, del: 0 },
      { path: "src/features/auth/LoginPage.tsx", status: "M", add: 86, del: 42 },
      { path: "src/features/auth/PasskeyButton.tsx", status: "M", add: 38, del: 19 },
    ],
    history: [
      {
        hash: "8f3c2a1",
        title: "test(auth): cover focus order and described-by errors",
        author: "你",
        time: "12 分钟前",
        files: 4,
        add: 189,
        del: 23,
        summary: "补齐登录表单焦点顺序、错误提示关联与移动端布局测试。",
      },
      {
        hash: "2c91e04",
        title: "refactor(auth): split login page into focused components",
        author: "Larness Agent",
        time: "18 分钟前",
        files: 9,
        add: 364,
        del: 138,
        summary: "拆分 LoginForm、AuthError 与 authState，登录与注册不再共享样式。",
      },
      {
        hash: "b07d51f",
        title: "chore(auth): baseline before login refactor",
        author: "你",
        time: "昨天",
        files: 3,
        add: 24,
        del: 11,
        summary: "重构前基线：记录现有登录入口与测试覆盖。",
      },
    ],
    stagedCount: 3,
  };

  const workspace = {
    transfers: [
      {
        id: "up-1",
        kind: "upload",
        name: "login-screenshot.png",
        target: "docs/prototypes",
        size: "1.2 MB",
        progress: 62,
        status: "uploading",
      },
      {
        id: "up-2",
        kind: "upload",
        name: "design-tokens.json",
        target: "src/theme",
        size: "18 KB",
        progress: 100,
        status: "done",
      },
      {
        id: "down-1",
        kind: "download",
        name: "api-contract.pdf",
        target: "下载",
        size: "420 KB",
        progress: 38,
        status: "downloading",
      },
    ],
    terminals: [
      {
        id: "t1",
        name: "zsh",
        title: "主终端",
        status: "connected",
        owner: "此设备",
        cwd: "~/Projects/Larness",
        lines: [
          { tone: "cmd", text: "larness % pnpm test -- auth" },
          { tone: "dim", text: " ✓ src/features/auth/LoginPage.test.tsx (12 tests) 412ms" },
          { tone: "dim", text: " ✓ src/features/auth/LoginForm.test.tsx (16 tests) 538ms" },
          { tone: "dim", text: " ✓ src/features/auth/authState.test.ts (6 tests) 88ms" },
          { tone: "dim", text: " ✓ src/features/auth/passkey.test.ts (8 tests) 129ms" },
          { tone: "ok", text: " Test Files  4 passed (4)" },
          { tone: "ok", text: " Tests       42 passed (42)" },
          { tone: "dim", text: " Duration    4.82s" },
          { tone: "cmd", text: "larness % pnpm build" },
          { tone: "dim", text: " ✓ built in 8.61s" },
        ],
      },
      {
        id: "t2",
        name: "dev server",
        title: "Vite 开发服务",
        status: "running",
        owner: "仅查看 · 其他设备",
        readonly: true,
        cwd: "~/Projects/Larness/apps/web",
        lines: [
          { tone: "dim", text: " VITE v6.2.0  ready in 412 ms" },
          { tone: "dim", text: " ➜  Local:   http://localhost:5173/" },
          { tone: "dim", text: " ➜  press h + enter to show help" },
          { tone: "dim", text: " hmr update /src/features/auth/LoginPage.tsx" },
        ],
      },
      {
        id: "t3",
        name: "tests",
        title: "测试运行",
        status: "exited",
        exitCode: 0,
        owner: "此设备",
        cwd: "~/Projects/Larness",
        lines: [
          { tone: "cmd", text: "larness % pnpm test -- auth" },
          { tone: "ok", text: " Tests  42 passed (42)" },
          { tone: "dim", text: "进程已退出 · code 0" },
        ],
      },
    ],
    services: [
      {
        id: "svc-auth",
        name: "登录页 · 开发预览",
        command: "pnpm dev --filter @larness/web",
        port: 5173,
        url: "larness.local:5173/auth",
        status: "running",
        pid: 48213,
        uptime: "20 分钟",
        memory: "184 MB",
        registered: true,
        logs: [
          { tone: "dim", text: "20:01:12  VITE v6.2.0 ready in 412 ms" },
          { tone: "dim", text: "20:01:12  Local: http://localhost:5173/" },
          { tone: "dim", text: "20:11:48  hmr update LoginPage.tsx" },
          { tone: "dim", text: "20:14:02  hmr update LoginForm.tsx" },
        ],
      },
      {
        id: "svc-api",
        name: "管理面 API（开发）",
        command: "pnpm dev --filter @larness/server",
        port: 8787,
        url: "larness.local:8787",
        status: "stopped",
        pid: null,
        uptime: "—",
        memory: "—",
        registered: true,
        logs: [
          { tone: "dim", text: "19:58:41  server listening on 127.0.0.1:8787" },
          { tone: "dim", text: "20:12:10  SIGTERM received, closing connections" },
          { tone: "dim", text: "20:12:10  process exited with code 0" },
        ],
      },
      {
        id: "svc-story",
        name: "组件故事页",
        command: "pnpm storybook",
        port: 6006,
        url: "larness.local:6006",
        status: "unavailable",
        pid: null,
        uptime: "—",
        memory: "—",
        registered: false,
        unavailableReason:
          "该地址尚未在 ServiceRegistry 登记，预览代理已拒绝连接。可使用外部浏览器打开 localhost 端口，或先在设置中登记服务。",
        logs: [{ tone: "dim", text: "服务未运行 · 未登记到预览代理" }],
      },
    ],
  };

  const management = {
    connections: [
      {
        id: "deepseek-personal",
        name: "DeepSeek · 个人",
        provider: "DeepSeek",
        alias: "个人",
        credentialMask: "sk-••••••••7f3a",
        status: "ok",
        default: true,
        lastTest: "2 小时前 · 连接正常",
        models: [
          {
            id: "deepseek-v4.1",
            name: "DeepSeek V4.1",
            enabled: true,
            context: "128K 上下文",
            note: "适合复杂重构与长上下文任务",
            quota: "正常",
          },
          {
            id: "deepseek-v4.1-flash",
            name: "DeepSeek V4.1 Flash",
            enabled: true,
            context: "64K 上下文",
            note: "响应更快，适合小范围修改",
            quota: "正常",
          },
        ],
      },
      {
        id: "deepseek-team",
        name: "DeepSeek · 团队",
        provider: "DeepSeek",
        alias: "团队",
        credentialMask: "sk-••••••••c18d",
        status: "quota",
        warning: "1 个模型额度受限",
        lastTest: "1 小时前 · 额度不足",
        models: [
          {
            id: "deepseek-v4.1",
            name: "DeepSeek V4.1",
            enabled: true,
            context: "128K 上下文",
            note: "适合复杂重构与长上下文任务",
            quota: "额度受限",
            quotaError: "本月额度已用尽，请更换凭据或等待重置",
          },
          {
            id: "deepseek-v4.1-flash",
            name: "DeepSeek V4.1 Flash",
            enabled: true,
            context: "64K 上下文",
            note: "响应更快，适合小范围修改",
            quota: "正常",
          },
        ],
      },
      {
        id: "openai-backup",
        name: "OpenAI · 备用",
        provider: "OpenAI",
        alias: "备用",
        credentialMask: "sk-••••••••90ae",
        status: "error",
        warning: "连接失败 · 凭据无效",
        lastTest: "昨天 · 认证失败",
        lastError: "凭据被提供方拒绝（401）。请更换凭据后重新测试。",
        models: [
          {
            id: "gpt-5.2",
            name: "GPT-5.2",
            enabled: false,
            context: "256K 上下文",
            note: "备用连接，当前已停用",
            quota: "未知",
          },
          {
            id: "gpt-5.2-mini",
            name: "GPT-5.2 mini",
            enabled: false,
            context: "128K 上下文",
            note: "备用连接，当前已停用",
            quota: "未知",
          },
        ],
      },
    ],
    providers: ["DeepSeek", "OpenAI", "Anthropic", "自定义 OpenAI 兼容"],
    automations: [
      {
        id: "dep-health",
        name: "每日依赖健康检查",
        schedule: "每天 09:00",
        command: "pnpm audit --prod && pnpm outdated",
        enabled: true,
        project: "Larness",
        lastResult: { status: "success", label: "成功", time: "今天 09:00", duration: "12 秒" },
        nextRun: "明天 09:00",
        runs: [
          {
            id: "r1",
            status: "success",
            startedAt: "今天 09:00",
            duration: "12 秒",
            trigger: "定时",
            summary: "未发现高危漏洞；3 个依赖有可用更新。",
            logs: [
              "09:00:01 运行 pnpm audit --prod",
              "09:00:07 0 high, 0 critical",
              "09:00:12 完成 · 3 个可更新依赖",
            ],
          },
          {
            id: "r2",
            status: "success",
            startedAt: "昨天 09:00",
            duration: "11 秒",
            trigger: "定时",
            summary: "依赖状态正常。",
            logs: ["09:00:01 运行 pnpm audit --prod", "09:00:11 完成"],
          },
        ],
      },
      {
        id: "nightly-test",
        name: "夜间回归测试",
        schedule: "工作日 23:30",
        command: "pnpm test -- --run",
        enabled: true,
        project: "Larness",
        lastResult: { status: "failed", label: "1 项失败", time: "昨天 23:30", duration: "48 秒" },
        nextRun: "今天 23:30",
        runs: [
          {
            id: "r3",
            status: "failed",
            startedAt: "昨天 23:30",
            duration: "48 秒",
            trigger: "定时",
            summary: "2 个用例失败：文件树拖拽排序与终端重连。",
            error: "2 failed · 118 passed",
            logs: [
              "23:30:01 运行 pnpm test -- --run",
              "23:30:42 FAIL file-tree-drag.test.tsx",
              "23:30:48 FAIL terminal-reconnect.test.ts > 断线后恢复输入",
              "23:30:49 退出码 1",
            ],
          },
          {
            id: "r4",
            status: "success",
            startedAt: "周二 23:30",
            duration: "46 秒",
            trigger: "定时",
            summary: "全部 120 项测试通过。",
            logs: ["23:30:01 运行 pnpm test -- --run", "23:30:47 120 passed"],
          },
        ],
      },
      {
        id: "docs-links",
        name: "文档链接巡检",
        schedule: "每周一 10:00",
        command: "pnpm docs:check-links",
        enabled: false,
        project: "官网改版",
        lastResult: { status: "success", label: "成功", time: "周一 10:00", duration: "6 秒" },
        nextRun: "已暂停",
        runs: [
          {
            id: "r5",
            status: "success",
            startedAt: "周一 10:00",
            duration: "6 秒",
            trigger: "定时",
            summary: "检查 84 个链接，全部有效。",
            logs: ["10:00:01 检查 84 个链接", "10:00:07 0 个失效链接"],
          },
        ],
      },
    ],
    newAutomation: {
      id: "new-task",
      name: "检查文档构建",
      schedule: "每周五 18:00",
      command: "pnpm docs:build",
      enabled: true,
      project: "Larness",
      lastResult: null,
      nextRun: "创建后生效",
      runs: [],
    },
    opsApps: [
      {
        id: "larness-web",
        name: "larness-web",
        project: "Larness",
        status: "online",
        pid: 4120,
        port: 8787,
        uptime: "3 天 4 小时",
        restarts: 0,
        memory: "148 MB",
        cpu: "1.2%",
        command: "node apps/server/dist/index.js",
        description: "正式管理面 Web 服务",
        logs: [
          { tone: "dim", text: "20:10:02  GET /api/health 200 4ms" },
          { tone: "dim", text: "20:11:14  WS connected · clientSession 8f2c" },
          { tone: "dim", text: "20:13:40  POST /api/sessions/refactor-login/turns 202" },
          { tone: "dim", text: "20:14:02  GET /api/projects 200 12ms" },
          { tone: "dim", text: "20:14:18  GET /api/health 200 3ms" },
        ],
      },
      {
        id: "site-docs",
        name: "site-docs",
        project: "官网改版",
        status: "online",
        pid: 5128,
        port: 4321,
        uptime: "1 天 8 小时",
        restarts: 1,
        memory: "96 MB",
        cpu: "0.4%",
        command: "node scripts/serve-docs.mjs",
        description: "产品文档静态站点",
        logs: [
          { tone: "dim", text: "19:40:11  served /docs 200" },
          { tone: "dim", text: "19:42:03  GET /assets/app.css 200" },
        ],
      },
      {
        id: "media-worker",
        name: "media-worker",
        project: "桌面小工具",
        status: "errored",
        pid: null,
        port: 9100,
        uptime: "—",
        restarts: 5,
        memory: "—",
        cpu: "0%",
        command: "node workers/media.js",
        description: "缩略图生成队列",
        lastError: "进程连续异常退出 5 次：worker_threads 初始化失败（ERR_WORKER_INIT_FAILED）。",
        logs: [
          { tone: "fail", text: "18:22:10  Error: ERR_WORKER_INIT_FAILED" },
          { tone: "fail", text: "18:22:12  process exited with code 1" },
          { tone: "warn", text: "18:22:12  PM2 restart limit reached (5)" },
        ],
      },
    ],
    newRunLogs: ["04:00:01 运行 pnpm docs:build", "04:00:04 生成 42 个静态页面", "04:00:05 完成"],
  };

  const densitySpec = [
    ["登录注册", "Apple 式简洁精致", "单列 360px，内容居中，留白充足，主按钮 52px"],
    ["新建对话", "Codex 式专注留白", "一句标题 + 项目 + 输入框，整体中心约 44%"],
    ["AI 消息", "ChatGPT 式自然阅读", "正文 16/27，无卡片，消息间距 18–24px"],
    ["Agent 执行", "轻量摘要、渐进展开", "步骤单行 44px，明细缩进时间线，默认折叠"],
    ["设置中心", "Apple 式分组列表", "行高 54px，分组 18px 圆角，摘要 14px"],
    ["文件与 Git", "紧凑、高效、专业", "列表行 34–40px，代码 13/21 等宽，单列 Diff"],
    ["终端", "最大化有效内容空间", "等宽 12.5/19，工具栏 44px，可全屏与横屏"],
    ["服务运维", "清晰状态和明确操作", "列表优先，详情先状态与日志，再操作"],
  ];

  window.V3Data = {
    esc,
    highlight: tokenize,
    codeBlock,
    scenario: {
      id: "refactor-login",
      title: "重构登录模块",
      project: "Larness",
      branch: "refactor/auth-flow",
      userRequest:
        "重构登录模块：把登录页拆成独立组件，统一通行密钥入口和错误状态，补充移动端布局测试。完成后跑相关测试，并给我一个能打开的预览。",
      attachment: { name: "login-refactor.md", meta: "Markdown · 2.4 KB" },
    },
    projects: [
      {
        id: "larness",
        name: "Larness",
        sessions: [
          { id: "refactor-login", title: "重构登录模块", time: "刚刚", current: true },
          { id: "login-layout", title: "调整登录页布局", time: "2 小时前" },
          { id: "tree-sort", title: "修复文件树拖拽排序", time: "昨天" },
        ],
      },
      {
        id: "site",
        name: "官网改版",
        sessions: [{ id: "site-home", title: "重做产品首页", time: "3 天前" }],
      },
      {
        id: "widget",
        name: "桌面小工具",
        sessions: [{ id: "widget-menu", title: "修复菜单栏图标", time: "上周" }],
      },
    ],
    models: [
      { id: "deepseek", label: "DeepSeek V4.1", meta: "128K 上下文" },
      { id: "deepseek-flash", label: "DeepSeek V4.1 Flash", meta: "64K 上下文" },
    ],
    thinkingLevels: [
      { id: "low", label: "轻量", desc: "更快响应，适合简单修改" },
      { id: "medium", label: "均衡", desc: "平衡速度与深度" },
      { id: "high", label: "深度", desc: "复杂任务与多步骤推理" },
    ],
    policies: [
      { id: "readonly", label: "只读", detail: "禁止修改与执行", icon: "shield" },
      { id: "strict", label: "严格审批", detail: "所有写入都询问", icon: "shieldAlert" },
      { id: "standard", label: "标准审批", detail: "L0/L1 自动，L2 询问", icon: "shieldCheck" },
      { id: "autonomous", label: "完全自主", detail: "所有工具免人工审批", icon: "shieldAlert" },
    ],
    rounds,
    files: allFiles,
    sourceFiles: files,
    tree,
    git,
    workspace,
    management,
    densitySpec,
    plan,
    question,
    findingsAI,
    fixAI,
    failureDetail,
    finalAI,
    approval,
    verification,
    changedFiles,
    diffs,
    testSuites,
    stats: summaryStats,
    previewCardHTML,
    gitCardHTML,
    checksHTML,
    preview: {
      title: "登录页 · 开发预览",
      url: "larness.local:5173/auth",
      fullUrl: "http://larness.local:5173/auth",
    },
    settings: {
      groups: [
        {
          id: "personal",
          title: "个性化",
          rows: [
            { id: "appearance", icon: "sun", title: "外观", summary: "跟随系统", tone: "amber" },
          ],
        },
        {
          id: "ai",
          title: "AI 与工具",
          rows: [
            { id: "models", icon: "key", title: "模型与凭据", summary: "3 个连接", tone: "blue" },
            { id: "web", icon: "globe", title: "联网搜索", summary: "已配置", tone: "teal" },
            { id: "memory", icon: "book", title: "记忆与偏好", summary: "", tone: "violet" },
          ],
        },
        {
          id: "instance",
          title: "实例",
          rows: [
            {
              id: "session",
              icon: "user",
              title: "当前登录",
              summary: "larness.local",
              tone: "slate",
            },
            { id: "about", icon: "info", title: "关于 Larness", summary: "0.9.0", tone: "gray" },
          ],
        },
      ],
      connections: management.connections,
      themeOptions: [
        { id: "light", label: "浅色", icon: "sun" },
        { id: "dark", label: "深色", icon: "moon" },
        { id: "system", label: "跟随系统", icon: "monitor" },
      ],
    },
  };
})();
