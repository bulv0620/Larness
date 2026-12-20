import { Button, cn } from "@larness/ui";
import type { ReactNode, Ref } from "react";

export const LOGIN_HELP_TEXT =
  "换一台设备：在新设备打开同一地址并注册 Passkey，再在运行 Larness 的主机上通过 TUI 批准申请，并输入一次性配对码完成注册。如果系统密码管理器支持同步，也可以在已同步的设备上使用已保存的 Passkey。";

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
      <p>请更换支持 Passkey 的浏览器或系统密码管理器后再访问本机工作空间。</p>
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

export function AuthPanel({
  children,
  className,
  tone = "default",
}: {
  children: ReactNode;
  className?: string;
  tone?: "default" | "danger";
}) {
  return (
    <div
      className={cn(
        "rounded-ds-auth-panel bg-ds-content px-4 pt-[14px] pb-[15px] text-left shadow-ds-soft",
        tone === "danger" && "text-ds-danger",
        className,
      )}
    >
      {children}
    </div>
  );
}
