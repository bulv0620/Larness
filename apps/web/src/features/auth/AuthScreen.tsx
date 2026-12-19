import { Input, Toast, type ToastTone } from "@larness/ui";
import {
  browserSupportsWebAuthn,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  apiFetch,
  type BootstrapData,
  operationError,
  type PairingCreated,
  type PairingStatus,
  type RedeemEnrollmentResponse,
} from "@/lib/api";

interface AuthenticationOptions {
  challengeId: string;
  options: PublicKeyCredentialRequestOptionsJSON;
}

interface RegistrationOptions {
  challengeId: string;
  options: PublicKeyCredentialCreationOptionsJSON;
}

type Stage = "idle" | "creating" | "waiting" | "code" | "enrollment" | "error";

interface Notice {
  message: string;
  tone: ToastTone;
  retry?: { label: string; run: () => void };
}

const PAIRING_STORAGE_KEY = "larness.pairing.request";

function clearStoredRequest(): void {
  try {
    window.sessionStorage.removeItem(PAIRING_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in hardened/private browser contexts.
  }
}

function readStoredRequest(): PairingCreated | null {
  try {
    const raw = window.sessionStorage.getItem(PAIRING_STORAGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Partial<PairingCreated>;
    const valid =
      typeof parsed.requestId === "string" &&
      typeof parsed.shortCode === "string" &&
      typeof parsed.pollToken === "string" &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > Date.now() + 1_000;
    if (!valid) {
      clearStoredRequest();
      return null;
    }
    return parsed as PairingCreated;
  } catch {
    clearStoredRequest();
    return null;
  }
}

function storeRequest(request: PairingCreated): void {
  try {
    window.sessionStorage.setItem(PAIRING_STORAGE_KEY, JSON.stringify(request));
  } catch {
    // Registration still works without refresh reuse.
  }
}

function registrationError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "CODE_INVALID": {
        const attemptsLeft = (error.details as { attemptsLeft?: number } | undefined)?.attemptsLeft;
        return attemptsLeft === undefined
          ? "配对码不正确"
          : `配对码不正确，剩余 ${attemptsLeft} 次尝试`;
      }
      case "PAIRING_DENIED":
        return "本机已拒绝该注册申请，可重新申请。";
      case "PAIRING_EXPIRED":
        return "注册申请或配对码已过期，请重新申请。";
      case "RATE_LIMITED":
        return "尝试过于频繁，请稍后再试";
      case "ENROLLMENT_EXPIRED":
        return "注册窗口已过期或来源已变化，请重新申请。";
      case "HTTPS_REQUIRED":
        return "当前连接不是 HTTPS；请通过已部署的 HTTPS 域名访问，本机请使用 localhost";
      case "ORIGIN_INVALID":
      case "WEBAUTHN_NOT_CONFIGURED":
        return "当前来源不能完成 Passkey 注册，请核对访问域名或联系本机操作者";
      case "PASSKEY_REGISTRATION_FAILED":
        return "Passkey 注册失败，请重试或重新申请";
      case "NOT_FOUND":
        return "注册申请已失效，请重新申请。";
      case "NOT_INITIALIZED":
        return "工作空间尚未初始化。请先在本机运行 pnpm run tui。";
      default:
        return "注册操作失败，请重试。";
    }
  }
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "已取消创建 Passkey，可重试。";
  }
  return "注册操作失败，请重试。";
}

function loginError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "CHALLENGE_EXPIRED") return "登录挑战已过期，请再次点击登录";
    if (error.code === "PASSKEY_AUTH_FAILED") {
      return "登录失败：没有找到可用 Passkey。可在密码管理器中选用已有凭据，或在系统支持时选择「使用其他设备」；也可以重试，或使用「注册 Passkey」主动申请。";
    }
    if (error.code === "WEBAUTHN_NOT_CONFIGURED" || error.code === "ORIGIN_INVALID") {
      return "当前来源不能使用 Passkey，请检查访问域名或本机域名启用状态";
    }
    return operationError(error, "登录失败，请重试。");
  }
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "已取消 Passkey 登录，可重试或使用「注册 Passkey」主动申请。";
  }
  return "登录失败，请重试。";
}

export function AuthScreen({ bootstrap }: { bootstrap: BootstrapData }) {
  const queryClient = useQueryClient();
  const initialized = useRef(false);
  const storedInitial = useRef<PairingCreated | null>(null);
  if (!initialized.current) {
    initialized.current = true;
    storedInitial.current = readStoredRequest();
  }
  const [stage, setStage] = useState<Stage>(storedInitial.current ? "waiting" : "idle");
  const [request, setRequest] = useState<PairingCreated | null>(storedInitial.current);
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<RedeemEnrollmentResponse | null>(null);
  const [registration, setRegistration] = useState<RegistrationOptions | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const optionsInFlight = useRef(false);

  const support = browserSupportsWebAuthn();
  const originMatches = window.location.origin === bootstrap.auth.passkeyOrigin;
  const hasCredentials =
    bootstrap.auth.passkeyEnabled && originMatches && bootstrap.auth.passkeyRegistered;
  const candidate = bootstrap.auth.pairingEnabled && !bootstrap.auth.passkeyEnabled;
  const pairingEnabled = bootstrap.auth.pairingEnabled;

  const refreshSession = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["session"] });
    await queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
    await queryClient.refetchQueries({ queryKey: ["session"] });
    await queryClient.refetchQueries({ queryKey: ["bootstrap"] });
  }, [queryClient]);

  const loadRegistrationOptions = useCallback(async (): Promise<void> => {
    if (optionsInFlight.current) return;
    optionsInFlight.current = true;
    setRegistration(null);
    try {
      const result = await apiFetch<RegistrationOptions>("/api/webauthn/registration/options", {
        method: "POST",
      });
      setRegistration(result);
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === "ENROLLMENT_EXPIRED" || error.code === "ORIGIN_INVALID")
      ) {
        clearStoredRequest();
        setRequest(null);
        setErrorText(registrationError(error));
        setStage("error");
      } else {
        setNotice({
          message: registrationError(error),
          tone: "error",
          retry: { label: "重试", run: () => void loadRegistrationOptions() },
        });
      }
    } finally {
      optionsInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    if (stage !== "waiting" || request === null) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const handleStatus = (status: PairingStatus) => {
      if (cancelled) return;
      if (status.status === "approved") {
        setStage("code");
      } else if (status.status === "enrollment_pending") {
        setStage("enrollment");
      } else if (status.status === "denied") {
        clearStoredRequest();
        setRequest(null);
        setErrorText("本机已拒绝该注册申请，可重新申请。");
        setStage("error");
      } else if (status.status === "expired") {
        clearStoredRequest();
        setRequest(null);
        setErrorText("注册申请已过期，请重新申请。");
        setStage("error");
      } else if (status.status === "redeemed") {
        clearStoredRequest();
        setRequest(null);
        setErrorText("该申请已完成 Passkey 注册。");
        setStage("error");
        void refreshSession();
      }
    };

    const poll = async () => {
      if (request === null) return;
      try {
        const status = await apiFetch<PairingStatus>(`/api/pairing/requests/${request.requestId}`, {
          headers: { "x-pairing-token": request.pollToken },
        });
        handleStatus(status);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.code === "NOT_FOUND") {
          clearStoredRequest();
          setRequest(null);
          setErrorText("注册申请已失效，请重新申请。");
          setStage("error");
          return;
        }
        if (error instanceof ApiError && error.code === "RATE_LIMITED") {
          setNotice({ message: "尝试过于频繁，请稍后再试", tone: "error" });
        }
      }
    };

    void poll();
    timer = setInterval(() => void poll(), 2_000);
    return () => {
      cancelled = true;
      if (timer !== null) clearInterval(timer);
    };
  }, [stage, request, refreshSession]);

  useEffect(() => {
    if (stage === "enrollment" && support && registration === null) {
      void loadRegistrationOptions();
    }
  }, [stage, support, registration, loadRegistrationOptions]);

  const returnToLogin = (): void => {
    if (actionLock.current) return;
    clearStoredRequest();
    setRequest(null);
    setCode("");
    setEnrollment(null);
    setRegistration(null);
    setErrorText(null);
    setNotice(null);
    setStage("idle");
  };

  const requestRegistration = async (): Promise<void> => {
    if (actionLock.current) return;
    if (!support) {
      setNotice({ message: "当前浏览器不支持 WebAuthn / Passkey。", tone: "error" });
      return;
    }
    actionLock.current = true;
    setBusy(true);
    setNotice(null);
    clearStoredRequest();
    setRequest(null);
    setEnrollment(null);
    setRegistration(null);
    setErrorText(null);
    setCode("");
    setStage("creating");
    try {
      const created = await apiFetch<PairingCreated>("/api/pairing/requests", {
        method: "POST",
        body: { clientLabel: navigator.userAgent.slice(0, 100) },
      });
      storeRequest(created);
      setRequest(created);
      setStage("waiting");
    } catch (error) {
      setNotice({ message: registrationError(error), tone: "error" });
      setStage("idle");
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  const redeem = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    if (request === null || actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await apiFetch<RedeemEnrollmentResponse>("/api/pairing/redeem", {
        method: "POST",
        headers: { "x-pairing-token": request.pollToken },
        body: { requestId: request.requestId, code: code.trim() },
      });
      setEnrollment(result);
      setRegistration(null);
      setStage("enrollment");
    } catch (error) {
      if (error instanceof ApiError && error.code === "CODE_INVALID") {
        setNotice({ message: registrationError(error), tone: "error" });
      } else if (error instanceof ApiError && error.code === "RATE_LIMITED") {
        setNotice({ message: registrationError(error), tone: "error" });
      } else if (
        error instanceof ApiError &&
        (error.code === "PAIRING_DENIED" ||
          error.code === "PAIRING_EXPIRED" ||
          error.code === "NOT_FOUND" ||
          error.code === "ENROLLMENT_EXPIRED")
      ) {
        clearStoredRequest();
        setRequest(null);
        setErrorText(registrationError(error));
        setStage("error");
      } else {
        setNotice({ message: registrationError(error), tone: "error" });
      }
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  const createPasskey = async (): Promise<void> => {
    if (registration === null || actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const response: RegistrationResponseJSON = await startRegistration({
        optionsJSON: registration.options,
      });
      await apiFetch("/api/webauthn/registration/verify", {
        method: "POST",
        body: { challengeId: registration.challengeId, response },
      });
      clearStoredRequest();
      setRequest(null);
      setEnrollment(null);
      setRegistration(null);
      setStage("idle");
      await refreshSession();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === "ENROLLMENT_EXPIRED" || error.code === "ORIGIN_INVALID")
      ) {
        clearStoredRequest();
        setRequest(null);
        setErrorText(registrationError(error));
        setStage("error");
      } else if (
        error instanceof ApiError &&
        (error.code === "CHALLENGE_EXPIRED" || error.code === "PASSKEY_REGISTRATION_FAILED")
      ) {
        setNotice({
          message: registrationError(error),
          tone: "error",
          retry: { label: "重试", run: () => void loadRegistrationOptions() },
        });
        setRegistration(null);
      } else {
        setNotice({ message: registrationError(error), tone: "error" });
      }
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  const login = async (): Promise<void> => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const current = await apiFetch<AuthenticationOptions>(
        "/api/webauthn/authentication/options",
        { method: "POST" },
      );
      const response = await startAuthentication({ optionsJSON: current.options });
      await apiFetch("/api/webauthn/authentication/verify", {
        method: "POST",
        body: { challengeId: current.challengeId, response },
      });
      await refreshSession();
    } catch (error) {
      setNotice({
        message: loginError(error),
        tone: "error",
        retry: { label: "重试", run: () => void login() },
      });
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  const showRegisterEntry = hasCredentials && stage === "idle" && support;
  const showReturnLogin = hasCredentials && stage !== "idle";

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-8 text-ink sm:px-6 sm:py-10">
      <section
        className="w-full max-w-[420px] rounded-[18px] border border-line bg-surface p-5 shadow-card sm:p-7"
        data-auth-stage={stage}
        data-stage={stage}
        data-request-id={request?.requestId}
      >
        <div className="mb-5 flex min-h-8 items-center gap-2">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-[13px] font-semibold text-accent-ink">
            L
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Larness</span>
          <span className="ml-auto flex items-center gap-1">
            {showRegisterEntry ? (
              <button
                type="button"
                className="h-8 rounded-md px-2 text-xs font-medium text-accent transition hover:bg-accent/10 disabled:opacity-50"
                disabled={busy}
                onClick={() => void requestRegistration()}
              >
                注册 Passkey
              </button>
            ) : null}
            {showReturnLogin ? (
              <button
                type="button"
                className="h-8 rounded-md px-2 text-xs font-medium text-ink-2 transition hover:bg-surface-2 disabled:opacity-50"
                disabled={busy}
                onClick={returnToLogin}
              >
                返回登录
              </button>
            ) : null}
          </span>
        </div>

        {stage === "idle" ? (
          !support ? (
            <div>
              <h1 className="text-lg font-semibold">无法使用 Passkey</h1>
              <p className="mt-2 text-sm text-ink-2">
                当前浏览器不支持 WebAuthn / Passkey，无法登录或注册。
              </p>
              <p className="mt-2 text-sm text-ink-2">
                请更换支持 Passkey 的浏览器或系统密码管理器后再访问本机工作空间。
              </p>
            </div>
          ) : hasCredentials ? (
            <div>
              <h1 className="text-lg font-semibold">使用 Passkey 登录</h1>
              <p className="mt-1 text-sm text-ink-2">
                使用 Face ID、指纹或系统 PIN 解锁当前工作空间。
              </p>
              <p className="mt-2 text-xs text-ink-3">
                换浏览器时可在密码管理器中选择已有凭据；系统支持时也可选择「使用其他设备」。找不到凭据时可重试或主动注册。
              </p>
              <button
                type="button"
                className="mt-5 flex h-11 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy}
                onClick={() => void login()}
              >
                {busy ? "正在验证…" : "使用 Passkey 登录"}
              </button>
            </div>
          ) : pairingEnabled ? (
            <div>
              <h1 className="text-lg font-semibold">注册 Passkey</h1>
              <p className="mt-1 text-sm text-ink-2">
                {candidate
                  ? "该域名尚未在本机确认。点击下方按钮发起注册申请，由本机 TUI 批准后手输配对码并完成注册。"
                  : "当前域名尚未登记 Passkey。点击下方按钮发起注册申请，由本机 TUI 批准后手输配对码并完成注册。"}
              </p>
              <button
                type="button"
                className="mt-5 flex h-11 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy}
                onClick={() => void requestRegistration()}
              >
                {busy ? "正在创建申请…" : "注册 Passkey"}
              </button>
            </div>
          ) : (
            <div>
              <h1 className="text-lg font-semibold">当前来源不可用</h1>
              <p className="mt-2 text-sm text-ink-2">请在本机 TUI 中核对访问来源。</p>
            </div>
          )
        ) : null}

        {stage === "creating" ? <p className="text-sm text-ink-2">正在创建注册申请…</p> : null}

        {stage === "waiting" && request !== null ? (
          <div>
            <h1 className="text-lg font-semibold">等待本机批准注册</h1>
            <p className="mt-4 text-xs uppercase tracking-wide text-ink-3">短编号</p>
            <p className="mt-1 font-mono text-3xl font-semibold tracking-[0.18em] text-ink">
              {request.shortCode}
            </p>
            <p className="mt-3 text-sm text-ink-2">
              等待本机 TUI 批准注册。批准后在此输入本机显示的一次性配对码。
            </p>
            <p className="mt-4 text-xs text-ink-3">
              申请有效期至 {new Date(request.expiresAt).toLocaleTimeString()}
            </p>
          </div>
        ) : null}

        {stage === "code" && request !== null ? (
          <form onSubmit={(event) => void redeem(event)}>
            <h1 className="text-lg font-semibold">输入配对码</h1>
            <p className="mt-1 text-sm text-ink-2">
              本机已允许注册。请输入 TUI 显示的配对码，兑换后仍需创建 Passkey 才能进入工作台。
            </p>
            <label className="mt-4 block text-xs font-medium text-ink-2" htmlFor="pair-code">
              配对码
            </label>
            <Input
              id="pair-code"
              className="mt-1 h-11 px-3 font-mono text-lg tracking-[0.14em]"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="XXXXX-XXXXX"
              autoComplete="one-time-code"
            />
            <button
              type="submit"
              className="mt-4 flex h-11 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink transition hover:opacity-90 disabled:opacity-50"
              disabled={busy || code.trim().length === 0}
            >
              {busy ? "正在兑换…" : "兑换配对码"}
            </button>
          </form>
        ) : null}

        {stage === "enrollment" ? (
          <div>
            <h1 className="text-lg font-semibold">创建 Passkey</h1>
            <p className="mt-1 text-sm text-ink-2">
              配对码已兑换。必须在窗口过期前创建 Passkey，之后才能进入工作台。
            </p>
            {enrollment === null ? (
              <p className="mt-2 text-xs text-ink-3">已恢复同一注册申请的注册窗口。</p>
            ) : null}
            <button
              type="button"
              className="mt-4 flex h-11 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink transition hover:opacity-90 disabled:opacity-50"
              disabled={busy || registration === null}
              onClick={() => void createPasskey()}
            >
              {busy ? "正在创建…" : registration === null ? "正在准备…" : "创建 Passkey"}
            </button>
          </div>
        ) : null}

        {stage === "error" ? (
          <div>
            <h1 className="text-lg font-semibold">注册未完成</h1>
            <p role="status" className="mt-2 text-sm text-ink-2">
              {errorText ?? "请重新申请。"}
            </p>
            <button
              type="button"
              className="mt-4 flex h-11 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-accent-ink transition hover:opacity-90 disabled:opacity-50"
              disabled={busy}
              onClick={() => void requestRegistration()}
            >
              重新申请
            </button>
          </div>
        ) : null}

        <Toast
          message={notice?.message ?? null}
          tone={notice?.tone ?? "error"}
          retry={notice?.retry}
          onDismiss={() => setNotice(null)}
        />
      </section>
    </main>
  );
}
