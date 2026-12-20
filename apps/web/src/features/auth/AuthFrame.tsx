import { Button } from "@larness/ui";
import { AuthShell } from "./AuthShell";

export interface AuthErrorStateProps {
  onRetry?: () => void;
  retrying?: boolean;
}

/**
 * Full-screen safe service error state (S1). Never renders raw exception
 * messages, stacks, URLs or paths from the failed query.
 */
export function AuthErrorState({ onRetry, retrying = false }: AuthErrorStateProps) {
  return (
    <AuthShell
      title="无法连接本机服务"
      subtitle="请确认 Larness 正在运行后重试。"
      actions={
        onRetry ? (
          <Button
            appearance="v321"
            variant="primary"
            size="auth-primary"
            loading={retrying}
            onClick={onRetry}
          >
            重试
          </Button>
        ) : null
      }
    />
  );
}
