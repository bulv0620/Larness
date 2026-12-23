# 实施计划 · Web 重构阶段 5：自动化与运维

[规格](spec.md) · [任务卡](tasks.md) · [功能审计](feature-inventory.md) · [视觉验收](visual-acceptance.md)

## 1. 现有架构约束

- `main.tsx` 使用 `BrowserRouter`；`App.tsx` 在 Mock/正式模式共用 `/`；`HomeRoute` 完成 bootstrap/会话确认后挂载 `WorkspaceHome → AppShell → WorkspaceRuntime → WorkspacePresentation`。
- `WorkspacePresentation`（`AppShell.tsx`）目前只在 `route.view === "settings"` 时隐藏工作区（`hidden` + `inert` + `aria-hidden`）并挂载 `ManagementPage`；需要扩展为 `settings | automation | ops`，保持工作区 DOM / `WorkspaceRuntime` / 订阅 / 草稿 / 文件 / 终端 / 窗口不卸载。
- `ManagementShell` 提供 232px 持久侧栏、唯一滚动区 `#manage-scroll` 与容器宽度上下文 `useManagementLayout()`（`containerWidth`/`isSplit: >=900`/`isDesktop: viewport>=900`）。`ManagementPage` 当前包含旧 `JobsDialog`/`ServiceOpsDialog` 宿主与设置分区路由。
- 阶段 1 公共组件与 `--ds-*` token 已覆盖 `PageHeader`、`CompactNavigation`、`Dialog`、`ResponsiveOverlay`、`ConfirmDialog`、`BottomSheet`、`Toast`、`GroupedList`、`DetailRow`、`SectionHeader`、`ListRow`、`Switch`、`Button`、`Field`、`ErrorState`、`EmptyState`、`StatusIndicator`、`IconContainer` 等；工作区样式作用域在 `workspace-v321.css`，管理页面用 `--ds-*` Tailwind 类。无需第二套 UI/状态库或新依赖。
- 旧业务组件：`features/jobs/{JobsDialog,api}.tsx/ts`、`features/serviceOps/{ServiceOpsDialog,api}.tsx/ts`；测试 `JobsDialog.test.tsx`/`ServiceOpsDialog.test.tsx`；E2E `jobs.spec.ts`/`service-ops.spec.ts` 与 `conversation-workspace.spec.ts`/`settings-navigation.spec.ts` 中旧弹窗步骤。服务端 API 已支持全部所需能力（含 jobs runs `limit`/`cursor`、service-ops control/logs/deployments）。

## 2. 技术方案

### 2.1 路由（`navigation/appRoute.ts`、`useAppNavigation.ts`）

- 扩展 `AppRoute` 联合：
  - `AutomationRoute = { view: "automation"; task: string | null; run: string | null; mode: "create" | "edit" | null }`
  - `OpsRoute = { view: "ops"; app: string | null; mode: "logs" | null }`
- 白名单与规范化：
  - `view=automation`：`task`、`run` 只接受实体 ID（现有 `ID_PATTERN`）；`mode` 仅 `create | edit`。`mode=create` 时丢弃 `task`/`run`；`run` 仅在无 `mode` 且存在 `task` 时保留；`mode=edit` 无 `task` 保留为错误路由（页面展示缺失 ID 错误，不丢弃为列表）。规范顺序：`view=automation[&task][&run][&mode]`，URL 构建按语义生成。
  - `view=ops`：`app` 仅实体 ID；`mode` 仅 `logs`；`mode=logs` 缺 `app` 时丢弃 mode（回列表）；规范顺序：`view=ops[&app][&mode=logs]`。
  - 未知参数、越界参数、重复/非法值安全丢弃并通过 `needsNormalize` replace；未知实体保留 ID 到页面显示错误，不静默替换实体。
- 构建/父级辅助：
  - `AUTOMATION_ROOT_URL = "/?view=automation"`、`OPS_ROOT_URL = "/?view=ops"`；`buildAutomationUrl(target)`、`buildOpsUrl(target)`。
  - `routeParentLabel(route)`：Automation detail → `自动化`（或编辑父 `任务详情` 由调用处显式传），Ops logs → `详情`；列表父标签由 meta/来源决定；`routeParentFallback(route)`：automation detail/edit→详情/列表、create→列表、ops logs→detail(app)、detail→ops 列表、一级页→workspace。`useAppNavigation.goBack(fallback?)` 在无 meta 时使用 `routeParentFallback`。
  - 新 helpers：`navigateAutomation(target, options?)`、`navigateJob(id, run?, options?)`、`navigateJobCreate()`、`navigateJobEdit(id)`、`navigateOps(target, options?)`、`navigateOpsLogs(appId)`；使用与 settings 相同的 meta/来源/guard 语义。
  - `nextPushState`/`nextReplaceState` 支持三种管理路由：管理空间内 push 保留既存 origin/depth 并父级=currentUrl/label；同级 replace 保留 meta；从工作区进入（含移动）沿用现有约定，移动导航后返回工作区。
- 页面数据只从 Query/API 读取；URL 仅参数与 ID，无正文。

### 2.2 管理空间与入口

- `AppShell.tsx`：`inManagement = route.view !== "workspace"`，管理页统一替代工作区呈现，工作区 wrapper 保持 `hidden` + `inert` + `aria-hidden`；不改变 `WorkspaceRuntime`。
- `ManagementPage.tsx`：按 `route.view` 渲染设置子树或 `AutomationPage` / `OpsPage`；移除 `jobsOpen`/`serviceOpsOpen` 与旧弹窗宿主。`ManagementShell` 移除 `onOpenJobs`/`onOpenServiceOps` 属性；`ManagementSidebar` 直接使用 `nav.navigateAutomation({}, { mode: "replace" })` / `nav.navigateOps({}, { mode: "replace" })`，active 状态由 route.view 决定。
- `SettingsRoot.tsx`：移除 `onOpenJobs`/`onOpenServiceOps`，移动“管理”分组行使用 `navigateAutomation` / `navigateOps`（push，来源保留）。
- `ProjectSidebar.tsx`：去除 `JobsDialog`/`ServiceOpsDialog` 本地状态与挂载；展开/图标轨“自动化/运维”按钮调用统一导航 helpers（移动抽屉关闭、桌面进入管理空间；mock 模式保持原禁用/可用性语义，见 feature-inventory）；`jobsBadge` 仍由真实 `/api/jobs/summary` 计算，进入 automation 路由或已读 summary 时更新 seenFailures；保留 `aria-label`（含 `X 个失败任务`）与所有项目/会话功能。
- 管理内容滚动容器 `#manage-scroll` 在同一 DOM 保存滚动；`ManagementPage` 随 route 渲染不同模块，侧栏 DOM 不重建。

### 2.3 自动化页面（`features/jobs/`）

- 文件拆分（避免巨型单文件、便于测试）：
  - `AutomationPage.tsx`：读取路由/容器布局，渲染列表+详情主从或表单页；管理 Toast 与共享 Query；处理滚动/焦点恢复。
  - `AutomationList.tsx`：列表（loading/error/empty/真实行/开关/新建按钮/占位与错误）；独立 `Switch` 互不冒泡；selected aria-current；分割线在 selected 与下一行隐藏。
  - `AutomationDetail.tsx`：详情头/编辑入口/信息分组/计划/最近运行/运行详情/任务管理（启用暂停、删除）；keyed by job id；查询详情+运行 infinite query；轮询仅详情时；所有 mutation 绑定 job id；delete confirm；session/open workspace；失败重跑/取消/分页；Toast。
  - `AutomationForm.tsx`：新建/编辑独立页；读取最新任务（`isFetchedAfterMount` 保证最新）；局部表单状态/dirty；所有字段；字段与提交校验；`registerLeaveGuard`；保存/取消/返回导航；保存成功清理 dirty；异步与 A→B 隔离。
  - `automationHelpers.ts`：状态标签/样式、计划标签、时间与耗时格式、错误映射、列表摘要、类型标签、验证（名称/五字段 Cron 基础/间隔 60–604800/超时 60–3600/时区非空/脚本/提示词/自主确认）、字段错误状态。
  - `api.ts`：保留既有 queries/mutations，新增 `getJobRun(id)`（已有服务端接口）用于 `run` 参数 deep-link；`listJobRuns(id, cursor)` 已支持 cursor。
- 路由语义：
  - 列表：无 `task` 且无 `mode`；宽容器双栏左侧列表，右侧占位“选择一个自动化任务”；窄容器列表。
  - 详情：`task=<id>`（无 mode）；`run=<id>` 可选。宽容器双栏两侧；窄容器仅详情 + `CompactNavigation` 返回“自动化”、标题“任务详情”、右侧“编辑”；宽容器隐藏紧凑导航，详情标题行 h1 + “编辑”。
  - 新建：`mode=create`；独立表单页（外层宽容器 1120 内 `mx-auto max-w-[760px]`），`PageHeader variant="detail"` back=自动化、title=新建任务。
  - 编辑：`task=<id>&mode=edit`；按实体重新读取；缺失 task/实体不存在/绑定失败 → 错误占位页 + 返回任务列表，不渲染表单；`PageHeader` back=任务详情、title=编辑任务。
  - 行点击：当前已是详情（task 存在）→ replace 更新 task/run 清除；从列表进入 → push；`run` 选择/切换 → replace 保留 detail。
  - 保存：创建成功 replace 到新详情；编辑成功：来自详情历史（meta.parent === 详情 URL）则历史后退回原详情（forward 再入编辑重新读取），直达/无来源则 replace 详情；保存/取消后 dirty false 再导航，避免自拦截。
  - 删除成功：replace 到任务列表；若失败保持详情+确认框错误。
  - 打开任务会话/运行会话：使用 `useNavigationStore.openPinnedSession(sessionId, projectId)` 并 `nav.goBackToWorkspace()` 返回工作区。
- 草稿与未保存保护：
  - 表单只在 `mode===create` 或 `mode===edit` 且实体有效时渲染；新建默认值：名称空、项目默认工作区、类型脚本、触发 Cron、Cron `0 9 * * *`? 原型新建空白字段但不允许保存空名称；既有默认 cron `0 9 * * *`、间隔 300、时区浏览器时区、超时 600、skip、脚本源码 `console.log("hello")`（保持旧默认，避免行为退化）。
  - dirty 比较初始快照；`registerLeaveGuard(() => dirtyRef.current)`；使用 `LeaveGuardDialog`（页面/管理空间挂载一次，可在 `AutomationPage` 挂载，与 Memory 一致）；取消按钮经 guard；保存成功清除 dirty 再导航；离开路由卸载清理 guard；浏览器后退/前进由 `unsavedGuard` 统一拦截。
  - 编辑表单以 `detailQuery.isFetchedAfterMount` 后初始化，避免旧缓存覆盖最新；随后 polling 停止；如果同任务被其他客户端修改不自动覆盖正在编辑的草稿（用户离开再进读取最新）。A→B 切换：表单组件 key 绑定 `mode:taskId`，状态不串用；保存前校验当前 route.mode/task 与表单 props/目标存在，避免 A 保存到 B 或写 URL 已切走后的实体；迟到响应仅更新 Toast/不覆盖其他表单。
- 表单 UI 细节：
  - 宽容器 ≥900px 两列部分字段（名称/项目/类型/触发方式/计划/时区/超时/错过策略），脚本源码/提示词全宽；移动单列；卡片 18px 圆角白底，字段 46px 高；主操作“创建任务/保存更改” 44px 石墨，取消文字按钮。
  - 权限/安全提示：脚本以本机账户权限运行可访问项目外文件与网络；完全自主确认复述无人值守/工具/本机权限；与既有文案保持。
  - 启用开关行（`Switch` + 标题“启用任务” + 影响说明“关闭后保留配置与历史记录，不再按计划运行。”）。
  - 模型下拉来自共享 `useModelCatalogQuery`/`listModelCatalog`；无模型/目录失败仍可“继承会话默认”，不阻塞脚本表单；Agent 表单保留 thinking 延续编辑（不可见沿用既有字段）。编辑时若原模型/凭据不在目录，显示为当前值选项防止丢失。
  - 服务端 VALIDATION_ERROR：检查 `ApiError.details`（数组 path/message，若为 `{details:[...]}` 形态或字段名）映射到名称/Cron/间隔/时区/超时等就地错误；无法映射时表单底部 `role=alert` 稳定文案“输入无效，请核对后重试。”；不展示服务端原文。
- 运行历史：
  - `useInfiniteQuery` per job，limit 50，`nextCursor` 加载更多；轮询 2s 仅详情视图（或运行 active 时无论？保持简洁：详情视图轮询）。
  - 运行行：状态图标容器（成功 gray/check，失败 danger/alert，其他 idle），标题 `formatDateTime(startedAt ?? createdAt) · 状态标签`，副标题 `触发标签 · 耗时`（或失败摘要）；右侧耗时（若有）与箭头；活动运行右侧“取消”按钮（独立命中区）或行内看 separately；点击行选择运行。
  - 运行详情：标题“运行详情”+状态；DetailRows 开始时间/结束时间/耗时/触发方式/退出码（若）/任务会话（可选按钮）；失败显示错误消息/错误码映射；输出 `<pre aria-label="运行日志">` 深色主题 token（使用现有深色日志样式类：`rounded-ds-button bg-ds-log...`？阶段 1 design tokens 是否有 log 背景 token？检查 tokens；原型 `--terminal-bg`；在 Tailwind 可用 `bg-[#0f1115] text-[#c7ccd4]` 旧 ServiceOps 用了这些硬编码。应按 token；检查 design-tokens dark 表单 maybe --ds-code-bg? 若没有可加管理页本地 `bg-ds-action`? 深色日志在浅/深主题都应深色；原型用 `var(--terminal-bg)` 旧 token 存在 tokens.css 中；Tailwind 4 @theme maybe `--color-terminal-bg` not. 检查 global.css @theme 映射；如果没有，使用 `var(--terminal-bg)`/`var(--terminal-ink)` from legacy tokens? Guidelines say only --ds-* semantic tokens. Could add `--ds-log-bg`/`--ds-log-ink` to design-tokens for both themes? That modifies shared design tokens (stage1 frozen variable file) maybe allowed? Better inspect existing `v32` values and stage 1 mapping; maybe token already exists e.g. `bg-ink`? We'll inspect later. For now plan: use a small `management-pages` CSS or Tailwind arbitrary using CSS vars defined in `.mg-page`? We can add `--ds-log-bg: #0f1115; --ds-log-ink:#c7ccd4`? That's adding near color token not in design system; check design-system.md for log/terminal colors: `mg-log` uses `--terminal-bg`/`--terminal-ink`, those existing legacy tokens are semantically terminal colors. Could use inline `style` referencing `var(--terminal-bg)`? But stage1 scoped only --ds-* for new surfaces. Let's inspect tokens.css values and existing new code usage of terminal bg in terminal windows; maybe `.ds-*` variable exists `--ds-code-bg` not in design tokens. We'll check during implementation; plan to use existing semantic terminal tokens if available and document. Most likely can add `.ds-log-surface` utility using `--ds-...` new variables? Hmm not overthink now.)

### 2.4 运维页面（`features/serviceOps/`）

- 文件拆分：
  - `OpsPage.tsx`：路由解析、布局、Toast、列表/详情/日志页切换、保留 follow 状态与选中实体、滚动/焦点恢复。
  - `OpsList.tsx`：正式服务列表（加载/错误/空/重试/异常行/未关联服务/PM2_HOME 命令折叠在列表底部或页面底部，保留既有 aria/testid 语义）；行点击 push/replace；导航；`StateBadge` 改为 `StatusIndicator` 文本 + 圆点/图标；namespace mismatch 告警图标/文案不重复。
  - `OpsDetail.tsx`：详情头（服务名 + 状态 + 项目）、应用信息/资源（仅真实可得字段）分组；命名空间不一致/原因告警；部署历史分组；日志预览；应用管理（重启/停止 或 启动，保留“在项目会话中处理”入口）；控制 confirmation（提升到 OpsPage 或 Detail）与 mutation。
  - `OpsLogs.tsx`：独立日志页（PageHeader detail? 原型为紧凑导航/桌面? 日志页是真正下一级：`PageHeader variant="detail"` back=详情 title=日志；桌面左返回+22/600；内部工具条应用名 + Switch 跟随；日志 `<pre tabIndex=0 aria-label="应用日志">`；foot 自动跟随/已暂停+回到最新；自动滚底逻辑每次日志文本/跟随变化；暂停不轮询；返回详情保留跟随状态）。
  - `opsHelpers.ts`：状态标签/tone、原因码映射、部署状态标签、格式时间、错误映射、控制确认文案。
- 数据查询：
  - `services` 查询（3s 轮询）始终在 OpsPage 挂载启用；`selected = items.find(targetId === app)`。
  - 详情不单独 fetch 服务（列表已含全部字段）；缺失实体由 services 响应确认后显示错误。
  - deployments 查询仅在 `selected.source !== "pm2-cli"` 启用（保留旧行为），staleTime 0，失败 ErrorState 重试。
  - logs 查询 key `["service-ops","logs",targetId]`；详情/日志页共用缓存；详情的 refetchInterval 3s；日志页仅在 follow=true 时 3s，暂停时不轮询；加载/错误/重试。
- 控制：
  - mutation 输入 `{service, action, requestKey}`；start 直接 mutate；stop/restart 打开 `ConfirmDialog appearance="v321" danger={stop}` title `停止服务？`/`重启服务？`（保留旧测试/文案语义，或按原型“停止正式应用？”？旧测试期望“停止服务？”，新规范可更新为“停止服务？”；spec 未强制，保留旧文案更稳），description 停止“停止后服务将无法访问，可随时重新启动。”/重启“重启期间服务会短暂中断。”；children 展示服务名/项目/PM2 名称; confirmLabel `确认停止`/`确认重启` 保留旧命名；pending；取消不请求；成功后关闭并 Toast + 失效 `["service-ops"]` 全部；失败关闭确认并 Toast 错误（稳定文案）+ 失效查询；`control.isPending` 或服务状态 `starting|stopping|unknown` 或 services error 时 busy 禁用动作；`PM2_MISSING` 禁用启动（旧行为），stop/restart 禁用条件按 observedState stopped。requestKey 每次确认发起或尝试使用 `randomUuid()`；同一次操作 pending 不重复生成。取消/关闭清除 confirmation。
  - `openProject`: 若 `navigation.projectId !== service.projectId || !navigation.sessionId` 则 `navigation.startDraft(service.projectId)`；若 composer draft 为空则填 `请检查 PM2 服务 ${service.pm2Name} 的状态和日志。`；`navigation.focusComposer()`；`nav.goBackToWorkspace()`（替代旧 onOpenChange(false)）；保持现有测试等价。
- 未关联/PM2 命令：列表下方展示未关联项及 `reason` 稳定说明（保留 pm2Name 原样 mono）；`pm2Home` `<details>` 保留“本机 PM2 查询命令”及安全引号命令；不伪造。
- 错误/空/缺失：services 首次加载/失败 ErrorState + 重试；失败但有缓存 → Toast/内联提示“刷新失败，当前为上次观察结果。”保留旧数据并标注；空列表 EmptyState“暂无正式服务”+ 说明与操作（无创建能力 -> 仅说明）；详情找不到选中 app → EmptyState/错误 + 返回服务列表；日志读取失败重试；部署失败重试。
- 布局与字段：
  - 列表/详情主从同自动化；列表标题“运维”，无右上操作；一级 header 移动返回来源/桌面无返回。
  - 详情应用信息真实字段：项目（`projectName ?? projectId`）、PM2 服务（mono）、版本（`version ?? "—"`）、来源（`pm2-cli`→“PM2 命令行”，`deployment`→“部署”）、命名空间（仅 mismatch 时告警或所有显示）、PID、健康检查（lastHealthAt ? relativeTime : “未核验”）、最近观察（relativeTime）。不展示原型假字段；保留旧 Info 关键值。
  - 部署历史行：版本 `version`，状态文字，原因码映射（unknown fallback），时间 `formatDateTime(createdAt)`，上一版本 `previousVersion` 可选副文字；mono 版本。
  - 日志深色区样式与自动化运行日志共用共享小组件或 class（`LogSurface` in management/ManagementUi? maybe new `features/management/LogSurface.tsx` or local class). Keep minimal.

### 2.5 公共组件/样式

- 尽量不修改 `packages/ui` 已有对外行为；如需 `Switch` 尺寸 `sm`（日志跟随 38×23），新增可选 prop 默认不变，并补组件测试/阶段回归。
- 管理页面用 Tailwind `--ds-*` token 类，保持 18px 圆角分组、54/68 行高、30px 图标容器、44px 移动触控、14px 行内边距、32px 内容间距。为通用管理列表/详情/add button 可添加少量共享组件到 `features/management/ManagementUi.tsx` 或新 `management/ManagementPrimitives.tsx`（如 `ManagementListRow`、`ManagementActionRow`、`ManagementInfoGroup`、`ManagementLogSurface`、`ManagementAddButton`），不创建第二套视觉体系。
- 长内容：`ds-wrap-anywhere`/`[overflow-wrap:anywhere]`，mono 代码块自然换行/横向内部滚动；标题 `ds-wrap-balance`；主文字不断言截断主标题。
- Modal/confirm 复用 `ConfirmDialog appearance="v321"`（含 `useOverlayHistory` 系统返回优先）；Toast 用 `<Toast appearance="v321" ... />`，页面只渲染一个；不使用行内成功提示条。
- 安全区与移动底部 padding沿用 `ManagementShell` 现有滚动容器；表单主操作在自然流中可滚达。

### 2.6 测试先行与实现顺序

每个任务严格先写失败测试（组件/路由/E2E）确认失败原因正确，再最小实现，运行目标测试/typecheck/biome，然后提交并更新 tasks.md 执行记录。最终门禁由 AOP-8 统一复跑。

## 3. 目录与文件变更

```text
新增：
  specs/158-web-automation-ops/{spec,plan,tasks,feature-inventory,visual-acceptance,acceptance}.md
  apps/web/src/features/jobs/{AutomationPage,AutomationList,AutomationDetail,AutomationForm,automationHelpers}.tsx/ts + tests
  apps/web/src/features/serviceOps/{OpsPage,OpsList,OpsDetail,OpsLogs,opsHelpers}.tsx/ts + tests
  apps/web/src/features/management/ManagementPrimitives.tsx（或等价最小共享组件）
  scripts/visual-stage5.mjs（若需要 gate helper/expected manifest 一并加入切片 baselines/）
修改：
  apps/web/src/navigation/{appRoute,useAppNavigation}.ts + tests
  apps/web/src/app/AppShell.tsx（inManagement 判定）
  apps/web/src/features/management/{ManagementPage,ManagementShell,ManagementSidebar}.tsx + tests
  apps/web/src/features/settings/SettingsRoot.tsx + tests
  apps/web/src/components/layout/ProjectSidebar.tsx + test
  apps/web/src/features/jobs/api.ts（add getJobRun）
  apps/web/src/features/serviceOps/api.ts（如需 listDeployments/logs key 保持）
  apps/web/src/features/management/*.test.tsx / 其它引用旧 JobsDialog/ServiceOpsDialog mock 的测试清理
  packages/ui/src/switch.tsx（仅必要 sm 尺寸扩展）
  scripts/e2e-server.ts（测试夹具：合成 PM2 服务/部署/任务数据，仅测试）
  e2e-auth/{jobs,service-ops,conversation-workspace,settings-navigation}.spec.ts 及新增业务 spec
  scripts/visual-stage2.mjs（旧兼容弹窗状态改为新页面说明/更新状态或从后续回归说明）
  specs/ROADMAP.md / specs/README.md / STATUS.md
删除：
  apps/web/src/features/jobs/JobsDialog.tsx、JobsDialog.test.tsx
  apps/web/src/features/serviceOps/ServiceOpsDialog.tsx、ServiceOpsDialog.test.tsx
  （以及清理不再引用的旧弹窗样式/测试 mock）
```

## 4. 实施步骤

1. AOP-1：审计 + 本文档 + feature-inventory + visual-acceptance + ROADMAP/README/STATUS 注册；spec 自审后置 active。
2. AOP-2：先写路由/历史失败测试（新 view 解析/规范化/URL 构建/父级/导航 push-replace-返回/direct fallback），扩展 appRoute/useAppNavigation。无 UI 行为切换；保持阶段 2 测试全绿。
3. AOP-3：先写组件测试（列表/详情/主从/历史分页/操作/表单/草稿/离开守卫），实现完整自动化页面、管理空间挂载、入口切换、删除旧 JobsDialog 并等价迁移测试/mocks。
4. AOP-4：先写组件测试（服务列表/详情/字段/部署/控制确认/失败/日志预览/日志页跟随），实现完整运维页面、挂载/入口、删除旧 ServiceOpsDialog 并等价迁移测试/mocks。
5. AOP-5：清理入口/旧引用/样式残留与 E2E 入口更新；补连续性、认证失效、跨模块历史/焦点/滚动测试。
6. AOP-6：扩展 E2E 夹具（合成 PM2 等服务/确定性作业 fixture）与真实 Server E2E（端口 3750/3751、隔离数据目录），覆盖真实业务成功/失败/权限/秘密扫描；更新现有 E2E 旧弹窗步骤。
7. AOP-7：编写 `scripts/visual-stage5.mjs` 与必要 gate/manifest/测试，production build 采集双哈希矩阵/几何/对比度/原型并排/前序回归/秘密扫描；实际逐张查看并修正，记录 Review。
8. AOP-8：全量门禁（check/build/三套 E2E/视觉）、回退演练、范围核查、文档与任务/ROADMAP/STATUS 收尾；工程完成后进入 `review`，独立复验通过并经人类负责人确认后收口；不推送/合并/发布。
9. **最终验收与收口**：2026-12-22 第三轮独立验收复验通过，人类负责人确认阶段 5 收口。证据与验证边界见[最终验收](acceptance.md#9-最终验收)。

## 5. 数据与迁移

- schema：无；API/WS/IPC/配置/依赖：无。
- 兼容：保留 `larness.*` 持久键格式与现有路由；旧深链 `/` 仍工作；阶段 2 路由参数不变；新增查询参数只在本切片白名单内。
- 回滚：逐任务独立 revert；无数据迁移/清理；用户偏好、任务/服务数据不变；旧弹窗恢复时重新读取实时 API。

## 6. 回滚策略

- 每个任务提交保持可逆序 revert 到阶段 3 收口树（e805f28a），不触碰阶段 4 worktree 资源模块；若出现数据/审批绕过/越权/写错目标立即停止本切片、回退对应前端提交并记录；不重放写操作。演练在隔离临时 worktree/clone 执行并记录 `git write-tree` 对比。

## 7. 验证命令

```bash
pnpm check
pnpm build
LARNESS_E2E_PORT=3750 LARNESS_E2E_PREVIEW_PORT=3751 pnpm test:e2e:auth
LARNESS_E2E_PORT=3750 LARNESS_E2E_PREVIEW_PORT=3751 pnpm test:e2e:prod
pnpm test:e2e
node scripts/visual-stage5.mjs            # 默认端口 3750/3751；支持 --skip-build/--only/--scan-only
```

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 共享导航/管理壳改动影响阶段 2/3 | 设置/工作区回归 | 扩展联合类型而非替换；保持原参数/历史 meta 语义；阶段 2 测试与 E2E 全量回归；逐提交隔离 |
| 阶段 4 并行共享文件冲突 | 合并冲突/误改资源 | 不触碰资源布局/窗口/Tab/资源模块；共享文件只做最小必要改动并在任务记录列明；不提交其他 worktree 变更 |
| 草稿/路由竞态导致保存错任务或覆盖 | 写错目标/数据错误 | mode+taskId 绑定、保存前多重身份校验、查询 key 绑定实体、卸载/路由切换忽略迟到结果；A→B 测试与真实 E2E |
| 真实服务字段与原型不同 | 视觉偏差/假数据 | 只用真实 API 字段，记录差异；保留真实能力与错误路径；不搬原型固定数值 |
| 旧测试断言丢失 | 业务回归 | 先审计旧 Jobs/ServiceOps 全部测试与业务；新页面测试等价覆盖 + 新增；删除旧组件前记录对照 |
| 视觉矩阵大/不稳定 | 门禁不可复现 | 固定 locale/timezone/DPR/时间/夹具；等待数据/无动画；双哈希验证；局部运行独立目录 |
| 端口/数据目录冲突 | 并行验收互相影响 | 默认使用 3750/3751 与 mkdtemp 数据目录；脚本/文档写明；避免使用 3210/3220 系列端口 |

## 9. 未决事项

- 无新增阻塞。设计差异仅记录（运维原型资源使用/端口等真实 DTO 无字段；自动化自然语言计划改为真实 Cron/间隔+时区）。真实设备/PM2 真实进程留在发布前/生产验证范围，测试使用隔离合成夹具。
