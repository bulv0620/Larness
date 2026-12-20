import {
  Button,
  CompactNavigation,
  ConfirmDialog,
  DetailRow,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  ErrorMessage,
  GroupedList,
  Input,
  Kbd,
  ListRow,
  LoadingIndicator,
  PageHeader,
  SectionHeader,
  Switch,
  Toast,
} from "@larness/ui";
import { Bell, ChevronRight, GitBranch, Server, Sun } from "lucide-react";
import { StrictMode } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@/app/ThemeProvider";
import "@/styles/global.css";

function ButtonFixture() {
  const variants = ["primary", "secondary", "ghost", "soft", "danger"] as const;
  return (
    <main className="min-h-screen bg-canvas p-8 text-ink" data-visual-fixture="button">
      <div className="space-y-5">
        {variants.map((variant) => (
          <div key={variant} className="flex items-center gap-3">
            <span className="w-20 text-xs text-ink-2">{variant}</span>
            <Button variant={variant} size="sm">
              小按钮
            </Button>
            <Button variant={variant} size="md">
              默认按钮
            </Button>
            <Button variant={variant} size="md" disabled>
              禁用
            </Button>
          </div>
        ))}
      </div>
    </main>
  );
}

function InputFixture() {
  return (
    <main className="min-h-screen bg-canvas p-8 text-ink" data-visual-fixture="input">
      <div className="w-[420px] space-y-4">
        <Input aria-label="项目名称" placeholder="输入项目名称" defaultValue="larness-web" />
        <Input
          aria-label="搜索项目或会话"
          variant="bare"
          placeholder="搜索项目或会话"
          className="h-8 bg-surface px-2"
        />
        <Input aria-label="禁用输入" placeholder="禁用状态" disabled />
      </div>
    </main>
  );
}

function ToastFixture({ tone }: { tone: "success" | "error" }) {
  return (
    <main className="min-h-screen bg-canvas p-8 text-ink" data-visual-fixture={`toast-${tone}`}>
      <Toast
        message={tone === "error" ? "目录读取失败，请检查权限后重试。" : "搜索 Key 已添加"}
        tone={tone}
        durationMs={600_000}
        retry={tone === "error" ? { label: "重试", run: () => undefined } : undefined}
        onDismiss={() => undefined}
      />
    </main>
  );
}

function ErrorMessageFixture() {
  return (
    <main className="min-h-screen bg-canvas p-8 text-ink" data-visual-fixture="error-message">
      <ErrorMessage message="保存失败，请重试。" onDismiss={() => undefined} />
    </main>
  );
}

function DialogFixture() {
  return (
    <main className="min-h-screen bg-canvas p-8 text-ink" data-visual-fixture="dialog">
      <Dialog open onOpenChange={() => undefined}>
        <DialogContent onOpenAutoFocus={(event) => event.preventDefault()}>
          <DialogTitle>重命名项目</DialogTitle>
          <DialogDescription>更新项目显示名称，不会修改项目目录。</DialogDescription>
          <div className="mt-4">
            <Input aria-label="项目名称" defaultValue="larness-web" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary">取消</Button>
            <Button variant="primary">保存</Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function ConfirmFixture({ danger }: { danger?: boolean }) {
  return (
    <main className="min-h-screen bg-canvas p-8 text-ink" data-visual-fixture="confirm-dialog">
      <ConfirmDialog
        open
        title={danger ? "删除项目？" : "归档会话？"}
        description={
          danger
            ? "删除后将从工作区解除关联，不会删除磁盘上的项目文件。"
            : "归档后会话将从列表移除，稍后仍可从归档恢复。"
        }
        confirmLabel={danger ? "删除" : "归档"}
        danger={danger}
        onCancel={() => undefined}
        onConfirm={() => undefined}
      />
    </main>
  );
}

function V321Showcase() {
  const params = new URLSearchParams(window.location.search);
  const section = params.get("section") ?? "structure";
  if (section === "structure") {
    return (
      <main
        data-visual-fixture="v321"
        className="min-h-screen bg-ds-page p-6 font-ds text-ds-ink md:p-8"
      >
        <div className="mx-auto max-w-[800px] space-y-8">
          <div className="rounded-ds-group bg-ds-content p-4">
            <PageHeader
              variant="primary"
              title="设置"
              description="管理当前工作区的显示与连接偏好"
              back={{ label: "返回工作空间", onClick: () => undefined }}
              actions={
                <Button appearance="v321" variant="primary" size="sm">
                  新建任务
                </Button>
              }
            />
          </div>
          <div className="rounded-ds-group bg-ds-content p-4">
            <PageHeader
              variant="detail"
              title="连接详情"
              description="模型连接、凭据与能力范围"
              back={{ label: "模型与凭据", href: "#models" }}
              actions={
                <Button appearance="v321" variant="text" size="sm">
                  编辑
                </Button>
              }
            />
          </div>
          <div className="rounded-ds-group bg-ds-content p-2">
            <CompactNavigation
              title="任务详情"
              back={{ label: "自动化", onClick: () => undefined }}
              actions={
                <Button appearance="v321" variant="text" size="sm">
                  编辑
                </Button>
              }
            />
          </div>
          <div>
            <SectionHeader
              title="外观"
              description="主题与显示方式"
              action={
                <Button appearance="v321" variant="text" size="sm">
                  管理
                </Button>
              }
            />
            <GroupedList aria-label="外观设置">
              <ListRow
                as="button"
                leading={<Sun size={17} aria-hidden="true" />}
                title="外观"
                subtitle="跟随系统，当前为浅色"
                trailing={<ChevronRight size={16} aria-hidden="true" className="text-ds-ink-3" />}
                current
              />
              <ListRow
                leading={<Bell size={17} aria-hidden="true" />}
                title="通知"
                subtitle="待处理审批与回答会在会话内提醒"
                trailing={<Switch checked aria-label="启用通知" />}
              />
              <ListRow
                leading={<GitBranch size={17} aria-hidden="true" />}
                title="这是一个较长的设置项标题，用于确认主标题可以自然换行而不是被省略号截断"
                subtitle="较长的说明文字会自然换行，保持可读性"
                meta="已开启"
              />
              <ListRow
                leading={<Server size={17} aria-hidden="true" />}
                title="禁用状态"
                subtitle="不可操作"
                disabled
              />
            </GroupedList>
          </div>
          <div>
            <SectionHeader title="当前登录" as="h3" />
            <GroupedList>
              <DetailRow label="实例" value="larness-demo.local" />
              <DetailRow label="访问来源" value="http://localhost:3210" />
              <DetailRow label="启动命令" value="pnpm --filter @larness/web dev --host 127.0.0.1" />
            </GroupedList>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-ds-ink-2">
            <Kbd appearance="v321">⌘K</Kbd>
            <LoadingIndicator label="正在加载" />
            <span className="ds-type-caption">长文本与加载状态检查</span>
          </div>
        </div>
      </main>
    );
  }
  return (
    <main data-visual-fixture="v321" className="min-h-screen bg-ds-page p-8 font-ds text-ds-ink">
      未实现的展示分区：{section}
    </main>
  );
}

function TokenProbe() {
  return (
    <main className="min-h-screen bg-ds-page p-8 font-ds text-ds-ink" data-visual-fixture="tokens">
      <div
        data-token-probe="true"
        className="rounded-ds-group bg-ds-content p-4 text-ds-ink shadow-ds-soft"
      >
        <div data-safe-probe="true" style={{ paddingTop: "calc(var(--ds-safe-top) + 28px)" }}>
          V3.2.1 token probe
        </div>
        <div
          data-portal-probe="true"
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            width: 8,
            height: 8,
            background: "var(--ds-bg-secondary)",
            color: "var(--ds-text-primary)",
          }}
        />
      </div>
      <Dialog open onOpenChange={() => undefined}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Theme inheritance probe</DialogTitle>
          <div
            data-dialog-token-probe="true"
            style={{
              background: "var(--ds-bg-content)",
              color: "var(--ds-text-primary)",
              borderColor: "var(--ds-border-interactive)",
            }}
          >
            dialog portal
          </div>
        </DialogContent>
      </Dialog>
      <Toast message="token probe" tone="info" durationMs={600_000} />
      <PortalProbe />
    </main>
  );
}

function PortalProbe() {
  return createPortal(
    <div
      data-body-portal-probe="true"
      style={{
        position: "fixed",
        right: 0,
        bottom: 0,
        width: 8,
        height: 8,
        background: "var(--ds-bg-selected)",
        color: "var(--ds-text-primary)",
      }}
    />,
    document.body,
  );
}

function App() {
  const params = new URLSearchParams(window.location.search);
  const suite = params.get("suite") ?? "legacy";
  const item = params.get("item") ?? "button";
  if (suite === "tokens") {
    return <TokenProbe />;
  }
  if (suite === "v321") {
    return <V321Showcase />;
  }
  if (suite !== "legacy") {
    return (
      <main className="min-h-screen bg-canvas p-8 text-ink" data-visual-fixture="unknown">
        Unknown fixture suite: {suite}
      </main>
    );
  }
  switch (item) {
    case "button":
      return <ButtonFixture />;
    case "input":
      return <InputFixture />;
    case "toast":
      return <ToastFixture tone="error" />;
    case "toast-success":
      return <ToastFixture tone="success" />;
    case "error-message":
      return <ErrorMessageFixture />;
    case "dialog":
      return <DialogFixture />;
    case "confirm-dialog":
      return <ConfirmFixture />;
    case "confirm-dialog-danger":
      return <ConfirmFixture danger />;
    default:
      return (
        <main className="min-h-screen bg-canvas p-8 text-ink" data-visual-fixture="unknown">
          Unknown fixture item: {item}
        </main>
      );
  }
}

const container = document.getElementById("root");
if (!container) throw new Error("Root element not found");
createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
);
