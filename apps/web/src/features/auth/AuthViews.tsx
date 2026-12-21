import { Button, cn, Field, Input } from "@larness/ui";
import { CircleAlert } from "lucide-react";
import { type ReactNode, type Ref, useEffect, useRef } from "react";

export function LoginHelp() {
  return (
    <div className="space-y-2">
      <p>使用 Passkey 登录时，由系统通过 Face ID、指纹或设备 PIN 验证身份。</p>
      <p>
        换一台设备：在新设备打开同一地址并注册 Passkey，在运行 Larness 的主机上通过 TUI
        批准申请并输入配对码。系统密码管理器支持同步时，也可直接使用已保存的 Passkey。
      </p>
    </div>
  );
}

export function RegistrationHelp() {
  return (
    <div className="space-y-2">
      <p>注册需要在本机批准：</p>
      <ol className="list-decimal space-y-1 pl-4">
        <li>在运行 Larness 的本机 TUI 中批准申请（候选域名会同时完成确认）。</li>
        <li>输入本机显示的配对码。</li>
        <li>按系统提示创建 Passkey。</li>
      </ol>
      <p>完成后即可使用 Passkey 登录；系统支持同步时，其他设备也可直接使用已保存的 Passkey。</p>
    </div>
  );
}

export interface LoginActionsProps {
  busy: boolean;
  onLogin: () => void;
  onRegister: () => void;
  primaryRef?: Ref<HTMLButtonElement>;
}

/** L1/L2 primary login and explicit secondary registration entry. */
export function LoginActions({ busy, onLogin, onRegister, primaryRef }: LoginActionsProps) {
  return (
    <>
      <Button
        ref={primaryRef}
        appearance="v321"
        variant="primary"
        size="auth-primary"
        loading={busy}
        loadingLabel="正在验证…"
        onClick={onLogin}
      >
        使用 Passkey 登录
      </Button>
      <Button
        appearance="v321"
        variant="text"
        size="auth-secondary"
        disabled={busy}
        onClick={onRegister}
      >
        注册 Passkey
      </Button>
    </>
  );
}

export function UnsupportedPasskeyDescription() {
  return (
    <div className="space-y-2">
      <p>当前浏览器不支持 WebAuthn / Passkey，无法登录或注册。</p>
      <p>请更换支持 Passkey 的浏览器或系统密码管理器。</p>
    </div>
  );
}

export function AuthParagraph({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn("font-ds text-[13.5px] leading-[21px] text-ds-ink-2 ds-wrap-pretty", className)}
    >
      {children}
    </p>
  );
}

export function WaitingCode({ shortCode, expiresAt }: { shortCode: string; expiresAt: number }) {
  return (
    <div className="mt-8 flex flex-col items-center">
      <p className="font-ds text-[13px] leading-[18px] font-medium text-ds-ink-2">短编号</p>
      <p
        data-auth-short-code="true"
        className="mt-2 max-w-full font-ds-mono text-[32px] leading-[40px] font-semibold tracking-[0.18em] text-ds-ink tabular-nums ds-wrap-anywhere"
      >
        {shortCode}
      </p>
      <p className="mt-3 font-ds text-[13px] leading-[19px] text-ds-ink-2">
        有效期至 {new Date(expiresAt).toLocaleTimeString()}
      </p>
    </div>
  );
}

export interface PairCodeFormProps {
  code: string;
  error: string | null;
  busy: boolean;
  onCodeChange: (value: string) => void;
  onSubmit: () => void;
  footer?: ReactNode;
}

export function PairCodeForm({
  code,
  error,
  busy,
  onCodeChange,
  onSubmit,
  footer,
}: PairCodeFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (error) inputRef.current?.focus({ preventScroll: true });
  }, [error]);

  return (
    <form
      className="mt-8 w-full text-left"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Field label="配对码" id="pair-code" error={error}>
        {(control) => (
          <Input
            {...control}
            ref={inputRef}
            appearance="v321"
            invalid={Boolean(error)}
            className="ds-auth-code-input h-[52px] min-h-[52px] rounded-ds-button px-3.5 py-0 tracking-[0.12em]"
            value={code}
            onChange={(event) => onCodeChange(event.target.value.toUpperCase())}
            placeholder="XXXXX-XXXXX"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
          />
        )}
      </Field>
      <Button
        appearance="v321"
        variant="primary"
        size="auth-primary"
        className="mt-4"
        type="submit"
        loading={busy}
        loadingLabel="正在兑换…"
        disabled={busy || code.trim().length === 0}
      >
        兑换配对码
      </Button>
      {footer ? <div className="mt-2">{footer}</div> : null}
    </form>
  );
}

export function RegistrationErrorPanel({ message }: { message: string }) {
  return (
    <div
      data-auth-error-panel="true"
      className="mt-8 flex items-start gap-2.5 rounded-ds-auth-panel bg-ds-content px-4 pt-[14px] pb-[15px] text-left shadow-ds-soft"
    >
      <CircleAlert size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-ds-danger" />
      <p
        role="status"
        className="min-w-0 font-ds text-[13.5px] leading-[21px] text-ds-ink-2 ds-wrap-pretty"
      >
        {message}
      </p>
    </div>
  );
}
