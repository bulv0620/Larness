import type { BootstrapData } from "@/lib/api";
import { AuthShell } from "./AuthShell";
import { AuthParagraph } from "./AuthViews";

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
          : ["工作空间尚未初始化"];

  return (
    <AuthShell title={title}>
      <div className="mt-8 w-full space-y-2">
        {kind === "uninitialized" ? (
          <AuthParagraph>
            请先在本机运行{" "}
            <code className="rounded bg-ds-secondary px-1.5 py-0.5 font-ds-mono text-[12.5px] text-ds-ink ds-wrap-anywhere">
              pnpm run tui
            </code>{" "}
            完成初始化。
          </AuthParagraph>
        ) : (
          lines.map((line) => <AuthParagraph key={line}>{line}</AuthParagraph>)
        )}
        {localhostUrl !== null ? (
          <p className="pt-2">
            <a
              className="inline-block rounded-sm font-ds text-[13.5px] leading-[21px] text-ds-brand underline underline-offset-2 ds-focus-ring ds-wrap-anywhere"
              href={localhostUrl}
            >
              {localhostUrl}
            </a>
          </p>
        ) : null}
      </div>
    </AuthShell>
  );
}
