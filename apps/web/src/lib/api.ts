export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function operationError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  switch (error.code) {
    case "RESOURCE_LOCKED":
      return "项目正在写入，请稍后重试。";
    case "GIT_CONFLICT":
      return "仓库或工作区状态已变化，请刷新后重试。";
    case "GIT_UNAVAILABLE":
      return "Git 暂不可用，请检查主机上的 Git 和当前仓库。";
    case "GIT_AUTH_REQUIRED":
      return "远端认证失败，请检查运行 Larness 的主机上的 Git 凭据。";
    case "APPROVAL_INVALID":
      return "操作已过期或未获批准，请重新发起。";
    case "FORBIDDEN":
    case "UNAUTHORIZED":
      return "当前操作没有权限。";
    case "VALIDATION_ERROR":
      return "输入无效，请核对后重试。";
    default:
      return fallback;
  }
}

/** Errors whose message was authored locally and is safe to show verbatim. */
export class SafeMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeMessageError";
  }
}

/**
 * Maps any thrown value to a stable, user-facing Chinese message. Server
 * `error.message`, stack traces and raw transport errors never reach the DOM,
 * toast, logs, URL or storage.
 */
export function stableErrorText(error: unknown, fallback: string): string {
  if (error instanceof SafeMessageError) return error.message;
  if (error instanceof ApiError) {
    switch (error.code) {
      case "RESOURCE_LOCKED":
      case "GIT_CONFLICT":
      case "GIT_UNAVAILABLE":
      case "GIT_AUTH_REQUIRED":
      case "APPROVAL_INVALID":
      case "FORBIDDEN":
      case "UNAUTHORIZED":
      case "VALIDATION_ERROR":
        return operationError(error, fallback);
      case "UNAUTHENTICATED":
        return "登录状态已失效，请重新登录。";
      case "ORIGIN_INVALID":
      case "HTTPS_REQUIRED":
        return "访问来源校验失败，请重新登录。";
      case "RATE_LIMITED":
        return "操作过于频繁，请稍后重试。";
      default:
        break;
    }
    if (error.status === 401) return "登录状态已失效，请重新登录。";
    if (error.status === 403) return "当前操作没有权限。";
    if (error.status === 404) return "请求的内容不存在或已被移除。";
    if (error.status === 409) return "状态已变化，请刷新后重试。";
    if (error.status === 429) return "操作过于频繁，请稍后重试。";
    if (error.status >= 500) return "服务暂时不可用，请稍后重试。";
    if (error.status === 0) return "无法连接到服务器，请检查网络后重试。";
    return fallback;
  }
  if (
    error instanceof DOMException &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  ) {
    return "请求超时，请检查网络后重试。";
  }
  if (error instanceof TypeError) return "无法连接到服务器，请检查网络后重试。";
  return fallback;
}

export function sessionLoadErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return "没有权限查看该会话。";
    if (error.status === 404) return "会话不存在或已被归档。";
  }
  return stableErrorText(error, "加载会话失败，请重试。");
}

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export interface BootstrapData {
  app: { name: string; version: string };
  initialized: boolean;
  auth: {
    authenticated: boolean;
    pairingEnabled: boolean;
    passkeyEnabled: boolean;
    passkeyOrigin: string;
    passkeyRegistered: boolean;
  };
  features: { preview: boolean };
  serverTime: number;
}

export interface SessionData {
  clientSessionId: string;
  deviceId: string | null;
  kind: "passkey";
  createdAt: number;
  expiresAt: number;
  csrfToken: string;
  capabilities: string[];
  passkey?: { backupEligible: boolean; backupState: boolean };
}

export interface PairingCreated {
  requestId: string;
  shortCode: string;
  pollToken: string;
  expiresAt: number;
}

export interface PairingStatus {
  status: "pending" | "approved" | "enrollment_pending" | "denied" | "expired" | "redeemed";
  expiresAt: number;
}

export interface RedeemEnrollmentResponse {
  status: "passkey_required";
  requestId: string;
  enrollmentExpiresAt: number;
}

interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  csrf?: boolean;
  signal?: AbortSignal;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    accept: "application/json",
    ...options.headers,
  };

  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }

  if (options.csrf) {
    headers["x-csrf-token"] = csrfToken ?? "";
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    credentials: "same-origin",
    signal: options.signal,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  const text = await response.text();
  let payload: unknown;

  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = undefined;
    }
  }

  if (!response.ok) {
    throw responseError(response.status, payload, path);
  }

  return payload as T;
}

function isAuthFlowPath(pathname: string): boolean {
  return (
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/pairing/") ||
    pathname.startsWith("/api/webauthn/")
  );
}

/**
 * Only formal protected-resource authentication/source-access failures invalidate
 * the signed-in workspace. Login challenges, Passkey verification failures,
 * pairing code errors and ordinary 403 permission/CSRF errors are handled by
 * their callers and must never trigger global auth cleanup.
 */
function isExplicitAuthLoss(status: number, code: string, path: string): boolean {
  const pathname = path.split("?")[0] ?? path;
  if (isAuthFlowPath(pathname)) return false;
  if (status === 401 && code === "UNAUTHENTICATED") return true;
  return status === 403 && (code === "ORIGIN_INVALID" || code === "HTTPS_REQUIRED");
}

function responseError(status: number, payload: unknown, path: string): ApiError {
  const error = (payload as { error?: { code?: string; message?: string; details?: unknown } })
    ?.error;
  const code = error?.code ?? "INTERNAL";
  const message = error?.message ?? `Request failed with ${status}`;

  if (isExplicitAuthLoss(status, code, path)) {
    window.dispatchEvent(new Event("larness:unauthenticated"));
  }

  return new ApiError(status, code, message, error?.details);
}

export interface TransferProgress {
  signal?: AbortSignal;
  onProgress?: (loaded: number, total: number | null) => void;
}

/**
 * Streams a raw download so the transfer panel can report progress. The bytes
 * stay a Blob; the caller decides where to save it.
 */
export async function apiDownload(path: string, options: TransferProgress = {}): Promise<Blob> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "same-origin",
    signal: options.signal,
  });
  if (!response.ok) {
    let payload: unknown;
    try {
      payload = JSON.parse(await response.text());
    } catch {
      payload = undefined;
    }
    throw responseError(response.status, payload, path);
  }
  const header = response.headers.get("content-length");
  const total = header === null ? null : Number(header);
  if (!response.body) {
    const blob = await response.blob();
    options.onProgress?.(blob.size, total ?? blob.size);
    return blob;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    chunks.push(value);
    loaded += value.byteLength;
    options.onProgress?.(loaded, total);
  }
  return new Blob(chunks.map((chunk) => new Uint8Array(chunk)));
}

export interface UploadOptions extends TransferProgress {
  body: Blob;
  idempotencyKey: string;
  ifMatch?: string;
}

/**
 * XHR is the only browser API with upload progress. CSRF stays private to this
 * module so callers cannot forget or leak it.
 */
export function apiUpload<T>(path: string, options: UploadOptions): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", `${API_BASE}${path}`);
    request.responseType = "text";
    request.setRequestHeader("accept", "application/json");
    request.setRequestHeader("content-type", "application/octet-stream");
    request.setRequestHeader("x-csrf-token", csrfToken ?? "");
    request.setRequestHeader("idempotency-key", options.idempotencyKey);
    if (options.ifMatch !== undefined) request.setRequestHeader("if-match", options.ifMatch);
    request.upload.onprogress = (event) =>
      options.onProgress?.(event.loaded, event.lengthComputable ? event.total : null);
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        try {
          resolve(JSON.parse(request.responseText) as T);
        } catch {
          reject(new ApiError(request.status, "INTERNAL", "Invalid upload response"));
        }
        return;
      }
      let payload: unknown;
      try {
        payload = JSON.parse(request.responseText);
      } catch {
        payload = undefined;
      }
      reject(responseError(request.status, payload, path));
    };
    request.onerror = () => reject(new ApiError(0, "INTERNAL", "Upload failed"));
    request.onabort = () => reject(new DOMException("Upload aborted", "AbortError"));
    options.signal?.addEventListener("abort", () => request.abort(), { once: true });
    request.send(options.body);
  });
}
