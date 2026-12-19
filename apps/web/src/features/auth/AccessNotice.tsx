import type { BootstrapData } from "@/lib/api";

export type AccessNoticeKind = "uninitialized" | "loopback-ip" | "lan-http" | "https-disabled";

function isLoopbackIpHostname(hostname: string): boolean {
  const value =
    hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value) || value === "::1";
}

export function accessNoticeFor(
  bootstrap: BootstrapData | undefined,
  location: Pick<Location, "protocol" | "hostname"> = window.location,
): AccessNoticeKind | null {
  if (bootstrap === undefined) return null;
  const auth = bootstrap.auth;
  if (auth.passkeyEnabled || auth.pairingEnabled) return null;
  if (!bootstrap.initialized) return "uninitialized";
  if (location.protocol === "http:") {
    return isLoopbackIpHostname(location.hostname) ? "loopback-ip" : "lan-http";
  }
  return "https-disabled";
}

export function AccessNotice({ kind }: { kind: AccessNoticeKind }) {
  const localhostUrl =
    kind === "loopback-ip"
      ? `http://localhost${window.location.port ? `:${window.location.port}` : ""}`
      : null;
  const [title, ...lines] =
    kind === "loopback-ip"
      ? [
          "请使用 localhost 访问",
          "当前回环 IP 地址不提供配对、登录或工作区访问。",
          "请改用同端口的 localhost 地址打开本机管理面。",
        ]
      : kind === "lan-http"
        ? [
            "需要 HTTPS 域名",
            "当前是局域网明文 HTTP 连接，不提供配对、登录或工作区访问。",
            "请通过已部署的 HTTPS 域名访问，并联系本机操作者完成域名登记。",
          ]
        : kind === "https-disabled"
          ? [
              "当前域名不可用",
              "该域名尚未启用或未完成本机确认。",
              "请在本机 Larness TUI 中核对来源状态后再试。",
            ]
          : ["工作空间尚未初始化", "请先在本机运行 pnpm run tui 完成初始化。"];

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-6 py-10 text-ink">
      <section className="w-full max-w-[420px] rounded-[18px] border border-line bg-surface p-7 shadow-card">
        <div className="mb-6 flex items-center gap-2">
          <span className="inline-flex size-7 items-center justify-center rounded-md bg-accent text-[13px] font-semibold text-accent-ink">
            L
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Larness</span>
        </div>
        <h1 className="text-lg font-semibold">{title}</h1>
        {lines.map((line) => (
          <p key={line} className="mt-2 text-sm text-ink-2">
            {line}
          </p>
        ))}
        {localhostUrl !== null ? (
          <p className="mt-4 text-sm">
            <a className="text-accent hover:underline" href={localhostUrl}>
              {localhostUrl}
            </a>
          </p>
        ) : null}
      </section>
    </main>
  );
}
