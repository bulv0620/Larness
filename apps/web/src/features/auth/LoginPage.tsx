import { ErrorMessage } from "@larness/ui";
import {
  browserSupportsWebAuthn,
  type PublicKeyCredentialRequestOptionsJSON,
  startAuthentication,
} from "@simplewebauthn/browser";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { ApiError, apiFetch, operationError } from "@/lib/api";
import { AccessNotice, accessNoticeFor } from "./AccessNotice";
import { useBootstrap, useSession } from "./useAuth";

interface AuthenticationOptions {
  challengeId: string;
  options: PublicKeyCredentialRequestOptionsJSON;
}

function safeReturnTo(value: string | null): string {
  if (value === null || !value.startsWith("/") || value.startsWith("//")) {
    return "/";
  }

  return value === "/login" ? "/" : value;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "CHALLENGE_EXPIRED") {
      return "登录挑战已过期，请再次点击登录";
    }
    if (error.code === "PASSKEY_AUTH_FAILED") {
      return "Passkey 登录失败；如果设备已被撤销，请重新配对";
    }
    if (error.code === "WEBAUTHN_NOT_CONFIGURED" || error.code === "ORIGIN_INVALID") {
      return "当前来源不能使用 Passkey，请改用 localhost / HTTPS 或使用配对码";
    }
  }

  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "已取消 Passkey 登录";
  }

  return operationError(error, "登录失败，请重试。");
}

export function LoginPage() {
  const [params] = useSearchParams();
  const target = safeReturnTo(params.get("returnTo"));
  const bootstrap = useBootstrap();
  const session = useSession();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const support = browserSupportsWebAuthn();
  const originMatches =
    bootstrap.data !== undefined && window.location.origin === bootstrap.data.auth.passkeyOrigin;
  const usable =
    bootstrap.data?.initialized === true &&
    bootstrap.data.auth.passkeyEnabled &&
    originMatches &&
    support;

  const requestChallenge = useCallback(async (): Promise<AuthenticationOptions | null> => {
    try {
      return await apiFetch<AuthenticationOptions>("/api/webauthn/authentication/options", {
        method: "POST",
      });
    } catch (optionsError) {
      setError(messageFor(optionsError));
      return null;
    }
  }, []);

  if (session.data) {
    return <Navigate to={target} replace />;
  }

  const notice = accessNoticeFor(bootstrap.data);
  if (notice !== null) {
    return <AccessNotice kind={notice} />;
  }

  const login = async (): Promise<void> => {
    setBusy(true);
    setError(null);

    try {
      // The server challenge lives for five minutes and is consumed by the
      // first verification. Fetch a fresh one on every attempt so a login
      // page left open never fails with a stale challenge.
      const current = await requestChallenge();

      if (current === null) {
        return;
      }

      const response = await startAuthentication({ optionsJSON: current.options });
      await apiFetch("/api/webauthn/authentication/verify", {
        method: "POST",
        body: { challengeId: current.challengeId, response },
      });
      await queryClient.invalidateQueries({ queryKey: ["session"] });
      await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
    } catch (loginError) {
      setError(messageFor(loginError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-6 py-10 text-ink">
      <section className="w-full max-w-[420px] rounded-[18px] border border-line bg-surface p-7 shadow-card">
        <div className="mb-6 flex items-center gap-2">
          <span className="inline-flex size-7 items-center justify-center rounded-md bg-accent text-[13px] font-semibold text-accent-ink">
            L
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Larness</span>
          <span className="ml-auto text-xs text-ink-3">{bootstrap.data?.app.version}</span>
        </div>

        <h1 className="text-lg font-semibold">使用 Passkey 登录</h1>
        <p className="mt-1 text-sm text-ink-2">使用 Face ID、指纹或系统 PIN 解锁当前工作空间。</p>

        {!bootstrap.data ? (
          <p className="mt-6 text-sm text-ink-2">
            {bootstrap.isError ? "无法连接本机服务" : "正在读取工作空间状态…"}
          </p>
        ) : null}

        {bootstrap.data && !bootstrap.data.initialized ? (
          <p className="mt-6 rounded-md bg-surface-2 p-3 text-sm text-ink-2">
            工作空间尚未初始化。请先在本机运行 <code>pnpm run tui</code> 完成初始化。
          </p>
        ) : null}

        {bootstrap.data?.initialized === true && !originMatches ? (
          <p className="mt-6 rounded-md bg-surface-2 p-3 text-sm text-ink-2">
            当前来源 <code>{window.location.origin}</code> 不能使用 Passkey（仅 localhost 或已确认的
            HTTPS 域名可用）。请使用下方的“使用配对码”入口，或先在本机 TUI 确认该 HTTPS 域名。
          </p>
        ) : null}

        {bootstrap.data?.initialized === true && originMatches && !support ? (
          <p className="mt-6 rounded-md bg-surface-2 p-3 text-sm text-ink-2">
            当前浏览器不支持 WebAuthn / Passkey，请使用配对码入口。
          </p>
        ) : null}

        {bootstrap.data?.initialized === true && !bootstrap.data.auth.passkeyEnabled ? (
          <p className="mt-6 rounded-md bg-surface-2 p-3 text-sm text-ink-2">
            当前来源不支持 Passkey（仅 localhost 与已确认 HTTPS 域名可用）；请使用配对码入口。
          </p>
        ) : null}

        {usable ? (
          <button
            type="button"
            className="mt-6 flex h-10 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}
            onClick={() => void login()}
          >
            {busy ? "正在验证…" : "使用 Passkey 登录"}
          </button>
        ) : null}

        <ErrorMessage message={error} onDismiss={() => setError(null)} />

        <div className="mt-5 text-sm">
          <Link className="text-accent hover:underline" to="/pair">
            使用配对码
          </Link>
        </div>
      </section>
    </main>
  );
}
