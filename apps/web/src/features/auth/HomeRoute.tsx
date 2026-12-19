import { WorkspaceHome } from "@/features/workspace/WorkspaceHome";
import { AccessNotice, accessNoticeFor } from "./AccessNotice";
import { AuthErrorState } from "./AuthFrame";
import { AuthScreen } from "./AuthScreen";
import { useBootstrap, useSession } from "./useAuth";

export function HomeRoute() {
  const bootstrap = useBootstrap();
  const notice = accessNoticeFor(bootstrap.data);
  const session = useSession(bootstrap.data !== undefined && notice === null);

  if (bootstrap.isPending) return null;

  if (bootstrap.isError || !bootstrap.data) {
    return (
      <AuthErrorState
        message={bootstrap.error instanceof Error ? bootstrap.error.message : "本机服务未启动"}
        onRetry={() => void bootstrap.refetch()}
      />
    );
  }

  if (notice !== null) return <AccessNotice kind={notice} />;

  if (session.isPending) return null;
  if (session.data) return <WorkspaceHome version={bootstrap.data.app?.version} />;

  return <AuthScreen bootstrap={bootstrap.data} />;
}
