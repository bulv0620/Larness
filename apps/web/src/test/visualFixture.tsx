import {
  BottomSheet,
  Button,
  Checkbox,
  CompactNavigation,
  ConfirmDialog,
  DetailRow,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorMessage,
  ErrorState,
  Field,
  FormSelect,
  GroupedList,
  IconButton,
  IconContainer,
  Input,
  Kbd,
  ListRow,
  LoadingIndicator,
  PageHeader,
  Radio,
  RadioGroup,
  SectionHeader,
  StatusIndicator,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Toast,
} from "@larness/ui";
import {
  Bell,
  ChevronRight,
  CircleAlert,
  FolderOpen,
  GitBranch,
  Globe2,
  KeyRound,
  Server,
  Sun,
  WifiOff,
  Workflow,
} from "lucide-react";
import { type ReactNode, StrictMode } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@/app/ThemeProvider";
import { AuthShell } from "@/features/auth/AuthShell";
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
  const shell = (children: ReactNode) => (
    <main
      data-visual-fixture="v321"
      className="min-h-screen bg-ds-page p-4 font-ds text-ds-ink md:p-8"
    >
      <div className="mx-auto max-w-[800px] space-y-6">{children}</div>
    </main>
  );

  if (section === "structure") {
    return shell(
      <>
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
              leading={
                <IconContainer tone="amber">
                  <Sun />
                </IconContainer>
              }
              title="外观"
              subtitle="跟随系统，当前为浅色"
              trailing={<ChevronRight size={16} aria-hidden="true" className="text-ds-ink-3" />}
              selected
            />
            <ListRow
              leading={
                <IconContainer tone="blue">
                  <Bell />
                </IconContainer>
              }
              title="通知"
              subtitle="待处理审批与回答会在会话内提醒"
              trailing={<Switch checked aria-label="启用通知" />}
            />
            <ListRow
              leading={
                <IconContainer tone="teal">
                  <GitBranch />
                </IconContainer>
              }
              title="这是一个较长的设置项标题，用于确认主标题可以自然换行而不是被省略号截断"
              subtitle="较长的说明文字会自然换行，保持可读性"
              meta="已开启"
            />
            <ListRow
              leading={
                <IconContainer tone="gray">
                  <Server />
                </IconContainer>
              }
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
      </>,
    );
  }

  if (section === "actions") {
    return shell(
      <>
        <SectionHeader title="基础按钮" description="默认 / 悬停 / 禁用 / 加载状态" />
        <GroupedList className="space-y-4 p-4">
          {(["primary", "secondary", "ghost", "soft", "text", "danger"] as const).map((variant) => (
            <div key={variant} className="flex flex-wrap items-center gap-3">
              <span className="w-20 ds-type-caption text-ds-ink-2">{variant}</span>
              <Button appearance="v321" variant={variant} size="sm">
                小按钮
              </Button>
              <Button appearance="v321" variant={variant} size="md">
                默认按钮
              </Button>
              <Button appearance="v321" variant={variant} disabled>
                禁用
              </Button>
              <Button appearance="v321" variant={variant} loading loadingLabel="处理中…">
                加载
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <span className="w-20 ds-type-caption text-ds-ink-2">auth</span>
            <div className="w-[320px] max-w-full space-y-2">
              <Button appearance="v321" variant="primary" size="auth-primary">
                使用 Passkey 登录
              </Button>
              <Button appearance="v321" variant="text" size="auth-secondary">
                注册 Passkey
              </Button>
            </div>
          </div>
        </GroupedList>
        <SectionHeader title="图标按钮 / Kbd / 加载" />
        <div className="flex flex-wrap items-center gap-4 rounded-ds-group bg-ds-content p-4">
          <IconButton appearance="v321" size="sm" label="刷新">
            <Sun size={16} aria-hidden="true" />
          </IconButton>
          <IconButton appearance="v321" size="md" label="通知" active>
            <Bell size={18} aria-hidden="true" />
          </IconButton>
          <IconButton appearance="v321" size="lg" label="删除" tone="danger">
            <Server size={20} aria-hidden="true" />
          </IconButton>
          <IconButton appearance="v321" size="md" label="禁用" disabled>
            <GitBranch size={18} aria-hidden="true" />
          </IconButton>
          <Kbd appearance="v321">⌘K</Kbd>
          <LoadingIndicator size="sm" label="小加载" />
          <LoadingIndicator size="md" label="默认加载" />
          <LoadingIndicator size="lg" label="大加载" />
        </div>
      </>,
    );
  }

  if (section === "inputs") {
    return shell(
      <>
        <SectionHeader title="输入与字段" description="默认 / 错误 / 帮助 / 禁用 / 长文案" />
        <GroupedList className="space-y-5 p-4">
          <Field label="项目名称" description="用于在侧栏和会话中识别项目">
            <Input appearance="v321" placeholder="输入项目名称" defaultValue="larness-web" />
          </Field>
          <Field label="配对码" error="配对码不正确，剩余 4 次尝试">
            <Input appearance="v321" invalid defaultValue="ABCDE-1234" />
          </Field>
          <Field
            label="说明"
            description="说明文字会自然换行，帮助用户理解当前字段的用途"
            error={"这是一段很长的错误说明，用于验证错误文本换行时不会撑破容器。".repeat(4)}
          >
            <Textarea appearance="v321" defaultValue="多行输入内容" />
          </Field>
          <Field label="已禁用">
            <Input appearance="v321" disabled placeholder="不可编辑" />
          </Field>
          <Field label="只读">
            <Input appearance="v321" readOnly value="只读值" />
          </Field>
          <div className="w-full max-w-[320px]">
            <Textarea
              appearance="v321"
              aria-label="长文本"
              defaultValue={"长文本内容 ".repeat(30)}
              className="min-h-[120px]"
            />
          </div>
        </GroupedList>
      </>,
    );
  }

  if (section === "selection") {
    return shell(
      <>
        <SectionHeader title="开关 / 复选 / 单选" />
        <GroupedList className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-6">
            <Switch checked aria-label="已开启开关" />
            <Switch checked={false} aria-label="未开启开关" />
            <Switch checked={false} disabled aria-label="禁用开关" />
            <Switch checked label="带文字标签" />
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Checkbox appearance="v321" label="未选中" />
            <Checkbox appearance="v321" label="已选中" defaultChecked />
            <Checkbox appearance="v321" label="部分选中" indeterminate />
            <Checkbox appearance="v321" label="禁用" disabled />
          </div>
          <RadioGroup name="showcase-theme" value="light" aria-label="主题">
            <Radio value="light" label="浅色" description="始终使用浅色外观" />
            <Radio value="dark" label="深色" />
            <Radio value="system" label="跟随系统" disabled />
          </RadioGroup>
          <div className="max-w-[360px] space-y-3">
            <FormSelect
              appearance="v321"
              label="模型"
              showLabel
              value="deepseek"
              options={[
                { value: "deepseek", label: "DeepSeek V3.2 · 128K 上下文" },
                { value: "reasoner", label: "DeepSeek R1 · 推理模式" },
                { value: "glm", label: "GLM-4.6 · 200K 上下文" },
              ]}
              onValueChange={() => undefined}
            />
            <FormSelect
              appearance="v321"
              label="失效选择器"
              showLabel
              invalid
              value=""
              placeholder="请选择"
              options={[{ value: "a", label: "选项 A" }]}
              onValueChange={() => undefined}
            />
          </div>
          <Tabs defaultValue="files" appearance="v321" size="md">
            <TabsList aria-label="分区">
              <TabsTrigger value="files">文件</TabsTrigger>
              <TabsTrigger value="changes">更改</TabsTrigger>
              <TabsTrigger value="history">历史</TabsTrigger>
            </TabsList>
            <TabsContent value="files" className="pt-3 ds-type-body">
              文件面板内容
            </TabsContent>
            <TabsContent value="changes" className="pt-3 ds-type-body">
              更改面板内容
            </TabsContent>
            <TabsContent value="history" className="pt-3 ds-type-body">
              历史面板内容
            </TabsContent>
          </Tabs>
        </GroupedList>
        <SectionHeader title="下拉菜单" />
        <div className="rounded-ds-group bg-ds-content p-4">
          <DropdownMenu open>
            <DropdownMenuTrigger asChild>
              <Button appearance="v321" variant="secondary">
                打开菜单
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent appearance="v321" align="start" sideOffset={6}>
              <DropdownMenuLabel>分组</DropdownMenuLabel>
              <DropdownMenuItem>菜单项 A</DropdownMenuItem>
              <DropdownMenuItem danger>删除</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem>较长的菜单项文案用于检查换行和宽度约束</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </>,
    );
  }

  if (section === "feedback") {
    return shell(
      <>
        <Toast
          appearance="v321"
          tone="error"
          message="目录读取失败，请检查权限后重试。这是一条较长文案，用于确认在窄屏下可以自然换行。"
          retry={{ label: "重试", run: () => undefined }}
          onDismiss={() => undefined}
        />
        <SectionHeader title="区域状态" description="错误 / 警告横幅与块" />
        <div className="space-y-4">
          <ErrorState
            tone="danger"
            banner
            title="目录读取失败"
            description="请检查目录权限后重试。"
            action={
              <Button appearance="v321" variant="secondary" size="sm">
                重试
              </Button>
            }
          />
          <ErrorState
            tone="warning"
            banner
            title="部分模型额度受限"
            description="当前连接的额度和限流说明会在这里展示。"
          />
          <ErrorState
            tone="danger"
            title="无法连接本机服务"
            description="请确认 Larness 正在运行后重试。"
            action={
              <Button appearance="v321" variant="primary" size="sm">
                重试
              </Button>
            }
          />
        </div>
      </>,
    );
  }

  if (section === "status") {
    return shell(
      <>
        <SectionHeader title="图标容器" />
        <div className="flex flex-wrap items-center gap-4 rounded-ds-group bg-ds-content p-4">
          <IconContainer tone="amber">
            <Bell />
          </IconContainer>
          <IconContainer tone="blue">
            <Globe2 />
          </IconContainer>
          <IconContainer tone="teal">
            <Server />
          </IconContainer>
          <IconContainer tone="violet">
            <Workflow />
          </IconContainer>
          <IconContainer tone="slate">
            <KeyRound />
          </IconContainer>
          <IconContainer tone="gray">
            <Sun />
          </IconContainer>
          <IconContainer size="md" tone="blue">
            <Bell />
          </IconContainer>
          <IconContainer size="lg" tone="amber">
            <Workflow />
          </IconContainer>
        </div>
        <SectionHeader title="状态指示" description="文字 + 可选圆点或图标，不重复叠加" />
        <div className="flex flex-wrap items-center gap-5 rounded-ds-group bg-ds-content p-4">
          <StatusIndicator tone="ok" label="运行中" dot />
          <StatusIndicator tone="idle" label="已停止" />
          <StatusIndicator tone="warn" label="额度受限" icon={<CircleAlert />} />
          <StatusIndicator tone="danger" label="连接失败 · 凭据无效" icon={<WifiOff />} />
          <StatusIndicator tone="info" label="新消息" dot />
        </div>
        <SectionHeader title="空状态" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-ds-group bg-ds-content">
            <EmptyState
              icon={<FolderOpen />}
              title="暂无自动化任务"
              description="创建任务后可按计划运行并保留最近执行记录。"
              action={
                <Button appearance="v321" variant="primary" size="sm">
                  新建任务
                </Button>
              }
            />
          </div>
          <div className="rounded-ds-group bg-ds-content">
            <EmptyState
              size="compact"
              icon={<Server />}
              title="暂无日志"
              description="服务运行后日志会显示在这里。"
            />
          </div>
        </div>
      </>,
    );
  }

  if (section === "overlay-dialog") {
    return shell(
      <>
        <Dialog open>
          <DialogContent appearance="v321" onOpenAutoFocus={(event) => event.preventDefault()}>
            <DialogTitle>重命名项目</DialogTitle>
            <DialogDescription>更新项目显示名称，不会修改项目目录。</DialogDescription>
            <div className="mt-4">
              <Input appearance="v321" aria-label="项目名称" defaultValue="larness-web" />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button appearance="v321" variant="secondary">
                取消
              </Button>
              <Button appearance="v321" variant="primary">
                保存
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </>,
    );
  }

  if (section === "overlay-confirm") {
    return shell(
      <>
        <ConfirmDialog
          appearance="v321"
          open
          title="删除项目？"
          description="删除后将从工作区解除关联，不会删除磁盘上的项目文件。"
          confirmLabel="删除"
          danger
          onCancel={() => undefined}
          onConfirm={() => undefined}
        />
      </>,
    );
  }

  if (section === "overlay-sheet") {
    return shell(
      <>
        <BottomSheet
          open
          title="选择主题"
          description="选择外观模式，设置会立即生效。"
          footer={
            <Button appearance="v321" variant="primary" className="w-full">
              完成
            </Button>
          }
        >
          <div className="space-y-1">
            <RadioGroup name="sheet-theme" value="light" aria-label="主题">
              <Radio value="light" label="浅色" description="始终使用浅色外观" />
              <Radio value="dark" label="深色" description="始终使用深色外观" />
              <Radio value="system" label="跟随系统" description="随系统外观自动切换" />
            </RadioGroup>
            <p className="ds-wrap-pretty pt-3 ds-type-caption text-ds-ink-2">
              这是一段说明文字，用于确认底部面板在长内容时能够滚动并且不会遮挡关闭按钮。
              {"更多内容 ".repeat(40)}
            </p>
          </div>
        </BottomSheet>
      </>,
    );
  }

  if (section === "auth-m3") {
    return (
      <div data-visual-fixture="v321" className="min-h-dvh">
        <AuthShell
          title="连接详情"
          subtitle="通过较长说明与带端口的 IPv6 地址，确认域名、说明文字与主操作在窄屏下可以安全换行。"
          domain="[2001:db8:85a3:0:0:8a2e:370:7334]:8443"
          actions={
            <Button appearance="v321" variant="primary" size="auth-primary">
              重试
            </Button>
          }
          help={<p>帮助面板中的较长说明文字也会换行，不会撑破内容块或产生横向滚动。</p>}
        >
          <div className="mt-8 space-y-2">
            <p className="font-ds text-[13.5px] leading-[21px] text-ds-ink-2 ds-wrap-pretty">
              请确认 Larness 正在运行后重试；长文本在 320px 宽度下也应完整显示。
            </p>
          </div>
        </AuthShell>
      </div>
    );
  }

  return shell(<div className="ds-type-body">未实现的展示分区：{section}</div>);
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
