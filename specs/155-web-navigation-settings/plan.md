# 155 技术方案 · 导航、管理空间与设置模块

[规格](spec.md) · [任务卡](tasks.md) · [功能审计](feature-inventory.md) · [导航映射](navigation-mapping.md) · [视觉验收](visual-acceptance.md)

## 1. 现有架构约束

- 路由：`main.tsx` 使用 `BrowserRouter`；`App.tsx` 在 Mock/真实模式共用根路径 `/`；`HomeRoute` 统一处理 bootstrap/认证/访问提示，认证成功后才挂载 `WorkspaceHome`。
- 生命周期：`WorkspaceHome → AppShell → WorkspaceRuntime` 已持有 `useSnapshot`、`useSessionEvents`、`TerminalScreenProvider`、`FileLifecycle`。展示层 `WorkspacePresentation` 持有工作区布局、`Windows`、`ConversationWorkspace` 与侧栏。
- 可复用组件：`@larness/ui` 已提供阶段 1 `PageHeader`（primary/responsive/detail）、`CompactNavigation`、`SectionHeader`、`GroupedList`、`ListRow`、`DetailRow`、`IconContainer`、`StatusIndicator`、`EmptyState`、`ErrorState`、`Button`、`IconButton`、`Input`、`Textarea`、`Field`、`FormSelect`、`Switch`、`Checkbox`、`Radio`、`Dialog`/`ConfirmDialog`/`BottomSheet`、`Toast`、`DropdownMenu`、`Hint`。
- 现有设置入口（审计见 `feature-inventory.md`）：`ProjectSidebar` 底部五按钮 + 模型弹窗 / 联网弹窗 / 记忆弹窗；`TopBar` 主题菜单与版本徽标、主机指标；右键菜单“项目记忆…”。自动化与运维弹窗 `JobsDialog` / `ServiceOpsDialog` 保持原样。

## 2. 文件与模块拆分（计划）

```text
apps/web/src/
  navigation/
    appRoute.ts             # 白名单解析/规范化/URL 构建（纯函数）
    useAppNavigation.ts     # push/replace/返回/来源/参数规范化 + 权限外导航守卫
    AppLink.tsx             # 在 Router 内用 Link，测试无 Router 时退化为 <a>
    historyState.ts         # 受限 history.state 类型与校验
    guard.ts                # 未保存编辑离开确认（UI 级，业务无状态）
  features/management/
    ManagementPage.tsx      # 路由分发 + ManagementShell + 兼容 Jobs/ServiceOps 弹窗
    ManagementShell.tsx     # 桌面侧栏 + 唯一滚动区 + 容器宽度测量
    ManagementSidebar.tsx   # 232px 持久侧栏、返回工作空间、分组导航、退出登录
    useContainerWidth.ts    # ResizeObserver 容器宽度
    ResponsiveOverlay.tsx   # ≥900px Dialog / <900px BottomSheet 统一轻量表单容器
    ManagementUi.tsx        # 复用 @larness/ui 的列表分组/开关行/退出确认等组合（不新建样式系统）
    LeaveGuardDialog.tsx
  features/settings/
    SettingsRoot.tsx
    appearance/AppearancePage.tsx / AppearanceOptions.tsx
    models/ModelsPage.tsx / ModelsList.tsx / ConnectionDetail.tsx / AddConnectionPage.tsx
            CredentialSheets.tsx / ModelRow.tsx / ModelCapabilitySheet.tsx
            modelQueries.ts / modelHelpers.ts
    webSearch/WebSearchPage.tsx / WebSearchSheets.tsx
    memory/MemoryPage.tsx / MemoryDetail.tsx / MemorySheets.tsx
    account/LoginPage.tsx / AboutPage.tsx
    settingsHooks.ts        # bootstrap/session/host metrics 读取与版本格式化
  app/WorkspacePresentation restructure (AppShell.tsx)
  components/layout/TopBar.tsx / ProjectSidebar.tsx (入口改写与清理)
```

不建立通用页面布局 JSON 框架；只做组件组合与少量业务容器。模块样式全部使用既有 `--ds-*` token/Tailwind 映射与公共组件，不复制原型 CSS 类体系，不引入 `!important` 覆盖或第二套图标/Toast/主题。

## 3. 路由与历史实现

### 3.1 纯函数解析

`parseAppRoute(search)` 返回 `{ route, canonicalSearch }`。严格白名单：

- `view`: 缺省/`workspace`/`settings`；其他值按工作区处理且规范化。
- `section`: `appearance | models | web-search | memory | login | about`；无效回设置首页。
- `connection`: 仅 `models`；`new` 或实体 ID 正则；无效丢弃。
- `scope/project/memory`: 仅 `memory`；`scope` 默认由页面结合当前项目决定（URL 未显式写入时不伪造）；`project` 仅在 `scope=project` 保留；`memory` 为 `new` 或实体 ID。
- URL 生成固定参数顺序 `view, section, connection, scope, project, memory`，`URLSearchParams` 编码。
- `useAppRoute()` 在 `WorkspacePresentation` 调用一次；`canonicalSearch !== location.search` 时 `navigate(pathname+canonical, { replace: true, state })`，保留 history 导航元数据；不会循环。

### 3.2 导航元数据

`history.state.__larnessNav`（Zod/类型校验）：

```ts
interface NavMeta {
  origin: "workspace" | null;     // 是否由已认证工作区进入管理空间
  depth: number;                  // 自管理空间入口起的 push 深度（replace 不变）
  parent?: { to: string; label: string }; // 仅安全内部路径与固定标签
}
```

- 进入管理工作区：`origin="workspace", depth=0`；直达 `origin=null, depth=0`。
- 管理空间内 push：`depth+1`，`parent={to: 当前规范化路径, label: 页面短标签}`，继承 `origin`。
- 同级/实体切换 replace：保留 `origin/depth`；规则明确写入 `useAppNavigation`。
- 返回：有 `parent` 且由本应用 push → `navigate(-1)`；否则 `replace` 父级路径。桌面侧栏“返回工作空间”：`origin==="workspace"` 且 `depth+1` 可回退到进入前条目 → `navigate(-(depth+1))`，否则 `replace("/")`；提供纯函数可单测 `workspaceReturnDelta(meta)`。
- 页面返回按钮按上下文：详情→父列表；分区→`parent` 或设置首页；设置首页→`parent` 或工作区。不直接调用裸 `history.back()` 作为唯一实现（Router 的 `navigate(-1)` 仅在明确有应用内父级时使用）。
- 弹层/底部面板的“系统返回优先”：`ResponsiveOverlay` 可选 `historyGuard`：打开时在同一路径 push 一条带 `__larnessOverlay` 的 history 条目（React Router 同路由导航不重挂载），浏览器/系统返回消费该条目时回调关闭而不改变页面路由；程序化取消/保存时若处于守卫条目则 `navigate(-1)` 或替换为目标路由。实现后用 MemoryRouter/BrowserRouter 用例验证不产生循环、不留下多余守卫条目。

### 3.3 工作区与管理工作区组合

- `AppShell` 拆为 `WorkspacePresentation` 内的两个同级区域：
  - 工作区 wrapper（保留 `data-testid="workspace-home"` 与 `rootRef`）：当管理视图激活时设置 `hidden`、`inert`、`aria-hidden="true"`（不用透明/覆盖）。工作区内部所有组件保持挂载，不重建；快捷键监听 `canHandleInteractionTarget(rootRef.current)` 自动返回 false。
  - `ManagementPage`：仅在 `route.view==="settings"` 挂载；内部不变的 `ManagementShell` 包含侧栏与内容区；路由分区变化仅替换内容子节点。
- 根容器不再由 `workspace-home` 充当外层；需要保留 `h-screen` 外层作为管理页高度来源。`WorkspaceRuntime` 位于 `AppShell` 外层不变（`AppShell` 结构保持 `WorkspaceRuntime > WorkspacePresentation`）。
- 认证失效由 `HomeRoute` 卸载整个 `WorkspaceHome`，自动卸载管理与工作区；无需管理页自行处理登录跳转。

## 4. 管理空间布局

- `ManagementShell`：`h-full min-h-0 flex bg-ds-page text-ds-ink font-ds`。
- 桌面 ≥900px：左侧 `<aside data-testid="manage-side">` 宽 232px、`bg-ds-content`、右 1px `border-ds-divider`；头部“‹ 返回工作空间”+“Larness”；分组导航；底部退出登录。内容区 `min-w-0 flex-1` 内唯一滚动容器，顶部 padding 28px、左右 32px、底部 56px；页面容器 `max-w-[800px]`（普通设置）或测量容器宽度使用 `max-w-[1120px]`（模型/记忆宽内容）。一级标题使用 `PageHeader`/等价稳定结构实现 26/32/600 左对齐；移动一级 32/38/600；二级 `PageHeader variant="responsive"` 移动紧凑居中 17/22/600、桌面回到 26/600 左对齐；详情 `PageHeader variant="detail"` 移动 17/22 紧凑返回、桌面 22/28/600 + 返回。
- `<900px`：无侧栏；`ManagementShell` 内容区占满；根页面 `PageHeader variant="primary"` 返回 + 32px 标题；分区/详情使用紧凑导航。移动抽屉指工作空间主导航抽屉（`ProjectSidebar mobile`）新增“设置 / 自动化 / 运维”真实入口，管理空间内二级导航使用 `PageHeader` 返回；不将桌面侧栏缩小呈现。
- 内容容器测宽：`useContainerWidth(ref)` 使用 `ResizeObserver`（测试环境降级 `getBoundingClientRect`/window resize），返回管理内容区域宽度；`isSplit = width >= 900`。窗口/容器跨 899↔900px 时仅切换布局 class/结构，不修改 URL/history，不重建侧栏；主要状态由 URL 与 Query 保持。
- 兼容动作：侧栏与设置首页“管理”组的自动化/运维触发现有 `JobsDialog` / `ServiceOpsDialog`（在 `ManagementPage` 内独立状态宿主）；不实现阶段 5 新业务页面，保留全部真实功能与无障碍名称；工作区侧栏底部原入口继续可用。

## 5. 设置页面设计

### 5.1 设置首页与共享 UI

- `SettingsRoot`：主标题“设置”；分组顺序：个性化（外观）、AI 与工具（模型与凭据、联网搜索、记忆与偏好）、实例（当前登录、关于 Larness）；移动端追加“管理”（自动化、运维，桌面隐藏）与“退出登录”按钮（桌面隐藏，侧栏底部负责）。按钮行统一使用 `GroupedList` + `ListRow`（leading 30px `IconContainer` + title + 真实 `meta` + chevron）。桌面 root 点击分区 push 进入子页；侧栏点击同类页面使用 replace 且只切换内容。
- 真实摘要：外观=`useTheme().theme` 映射；模型=credentials 数量 + 目录错误项（加载/错误安全显示）；联网=活动连接是否存在；当前登录=`已登录`；关于=真实版本（未知显示“版本未知”/不伪造）。不将统计数据持久化。
- 退出登录：`ConfirmDialog` 说明“退出当前设备上的登录。主机上运行的服务、自动化和任务不会停止。”确认调用 `useLogout()`（原清理/跳转流程）；旧侧栏退出按钮保留原真实流程或同样确认，不改变认证协议。

### 5.2 外观

- 桌面：一级页面标题“外观”，`RadioGroup` 语义 + 三行分组列表（浅色/深色/跟随系统），图标容器 tone 对应 amber/slate/blue，选中行 `bg-ds-selected` + 右侧 check，`role=radio`/`aria-checked` 或原语义，键盘上下/左右/空格选择；调用 `setTheme` 即生效并持久化 `larness.theme`。
- 移动 `<900px`：访问 `section=appearance` 时在 `SettingsRoot` 上打开 `BottomSheet` 标题“外观”（保留关闭 X、Esc、遮罩关闭、焦点陷阱），选择即时生效并关闭并归还焦点到设置首页“外观”行；关闭/返回后 `replace/navigate(-1)` 回设置首页，不留 `section=appearance` 在移动历史中形成死循环。桌面↔移动 resize 仅切换呈现不写历史。
- 不新增自定义主题/字体/密度。

### 5.3 模型与凭据

数据层：`modelQueries.ts` 复用 `workspaceApi`（`listCredentials`/`listModelCatalog`/`listModelPresets`/各类 mutation）。Query key 沿用 `["model-catalog"]`（与 Composer `useModelCatalog` 共享），新增 `["model-credentials"]`、`["model-presets"]`；`USE_MOCKS` 时返回空安全数据、不请求。所有写入成功后 `setQueryData`/`invalidate` 更新真实缓存；不用本地 state 保存服务器快照。

结构：

- `ModelsPage` 统一持有页面级 error/notice/toast（Notice 绑定目标 ID/动作类型，渲染前校验当前实体匹配）。查询加载/失败有 `LoadingIndicator`/`ErrorState`+重试；Key 列表目录失败仍可选择并可刷新。
- 列表（`/?view=settings&section=models`）：
  - 移动：响应式页头 + 分组“模型连接”：每行 Key 名、`N 个模型 · M 个已启用 · 默认(若真实默认匹配)`、目录错误/待刷新简短状态、chevron；点击 push 至 `connection=<id>`；下方“添加连接”行 push `connection=new`。
  - 桌面单页同样内容（表单校验/标题规则一致）；当内容容器 ≥900 且已选连接时列表 350px + 右侧详情/添加面板；点击列表项从列表→详情 push，已有连接打开时切换另一连接 replace；保留列表滚动/当前项 `aria-current="true"`/选中背景 `bg-ds-selected` 仅在双栏可见时显示选中。
  - 空状态：无凭据显示 `EmptyState` + “添加连接”主操作（真实空数据）；目录不可用显示 `ErrorState`/行内提示，不伪造模型。
- 详情（`connection=<id>`，窄屏独立页；宽屏右侧面板）：
  - 窄屏页头 `variant="detail"` 标题“连接详情”返回“模型与凭据”；宽屏显示连接标题区（IconContainer blue KeyRound + Key 名/Provider + 掩码凭据 + 真实目录同步状态）。
  - 错误/警告：目录同步失败显示 `ErrorState banner danger` 可重试刷新；缓存不可用显示对应安全提示；不暴露服务端异常原文。
  - 目录状态行：`syncLabel`（尚未同步/同步于…/候选目录·调用待验证）+ 待刷新/错误状态 + “刷新目录”按钮（调用 `refreshModelCatalog({credentialProfileId})`，返回 `directoryStatus`/错误校验显示 Toast/行内错误，成功/失败均保留 Key）。
  - “测试连接”：若当前组有可测试模型，使用真实 `testModelConnection(id, 目标模型)`（默认模型优先，否则首个可选可见模型；无则禁用并说明），状态含进行中 aria-busy、成功/失败 Toast/行内反馈绑定 model+credential；逐模型测试保留在模型行操作。
  - 模型区：标题“模型”+真实计数；搜索当前 Key 模型（保留原 `ModelSettingsRow` 交互，重做为 ds token 行）：名称、聚合能力 `ModelCapabilities`（使用 ds token + Hint v321）、窗口短值、默认星标、显隐开关（`Switch`，`aria-label="${label} 在会话中显示"`，独立热区，不触发展开，调用 `setModelVisibility` 绑定 group+model）；点击模型行或 Enter 展开操作组（`设为默认/详情/测试调用`，不可用状态同原逻辑）；保留测试进行中/通过反馈；隐藏行样式弱化但不靠 hover/opacity 隐藏文字；“登记模型”按钮打开能力面板用于手动覆盖（复用原 override 逻辑：模型 ID、上下文窗口、工具调用、截图输入、思考模式；保存后合并原覆盖、移除覆盖；绑定 connection+modelId）。
  - “连接管理”分组：编辑连接名称（弹层，保存 `updateCredentialSettings(id,{label,revision})`）；更换凭据（弹层，密码输入，保存 `updateCredentialSettings(id,{apiKey,revision})`，成功后清空并刷新目录；空提交禁用；输入关闭/离开清理）；兼容端点（仅 `openai-compatible`：弹层字段端点 URL + 上下文窗口 K，保存 `updateCredentialSettings(id,{endpoint,contextWindow})` 后刷新目录）；删除连接（`ConfirmDialog danger`，真实影响说明与不可撤销，确认后 `deleteCredential(id)`，清空本地连接状态，回到列表，错误 Toast 可重试）。
  - 同步更新：任一操作完成后列表/详情/Composer `model-catalog` 保持一致。
- 添加连接（`connection=new`）：
  - 窄屏详情页标题“添加连接”返回模型与凭据；宽屏右侧面板（列表可选保持可见）。
  - 表单字段保留全部现有能力：平台选择（来自 `listModelPresets`，官方平台在前、兼容平台在后）、同平台多预设选择（Key 来源）、百炼 workspaceId（当预设 fields 含 workspaceId）、OpenAI 兼容/预设含 endpoint 的端点 URL 与上下文窗口 K、名称（切换平台默认 `${providerLabel} Key`，可编辑）、API Key（password、autoComplete off、不可回显）。字段校验就地 `Field`/`FieldError` 并聚焦首个错误；提交中禁用防重复。
  - 保存：`createCredential` 传入与现实现完全一致的字段；成功后清空密钥、`replace` 为 `connection=<saved.id>` 详情、更新缓存，随后调用 `refreshModelCatalog({credentialProfileId: saved.id, includePublicDirectory: true})` 仅对 `opencode-go/kimi/bailian`（与原逻辑一致）；目录同步失败显示“Key 已保存，目录同步失败”错误并提供刷新，不丢 Key。取消/返回清空并回列表。
- 错误/失败恢复保留原 `operationError` 映射；不把异常原文给客户端。
- 清理：`ModelSettingsDialog.tsx` 在完整接管后删除；`ModelSettingsRow.tsx` 可迭代重做；对应旧测试替换为页面组件测试与 E2E 等价断言并在验收记录列明替换。

### 5.4 联网搜索

- 数据：复用 `useWebSearchSettings`（Query key `["web-search-settings"]`）与 `workspaceApi` 写入函数，写入后 invalidate/更新查询；`USE_MOCKS` 安全空数据。
- 页面：`PageHeader variant="responsive"` 标题“联网搜索”返回设置；内容最大宽 800。
  - 状态分组：“联网搜索”开关（`Switch` `aria-label="启用联网搜索"`），`checked = activeConnectionId 指向真实存在的连接`；开启时选当前活动连接或第一个连接，若没有连接则禁用并提供添加 Key 入口；关闭调用 `saveWebSearchSettings({activeConnectionId:null, ...当前配额})`；切换活动连接调用相同 API；Composer 地球按钮由共享 Query 自动联动。失败恢复原活动状态并显示错误 Toast。
  - 搜索连接分组：连接行（名称、Provider/区域/掩码 Key、当前标记）；更多菜单（v321）提供编辑、测试连接、设为当前（禁用/隐藏当当前）、删除；菜单可键盘操作，桌面/移动等效。空状态提供“添加搜索 Key”。`添加搜索 Key` 行。
  - 每轮配额分组：显示真实结果数/搜索次数/抓取次数，点击打开配额面板（结果数选择 3/5/8/10，搜索/抓取次数数值 0–50 校验就地报错并聚焦，保存调用 `saveWebSearchSettings` 保留 activeConnectionId）。
  - 弹层（`ResponsiveOverlay`）：添加/编辑搜索 Key（服务商选择：编辑时禁用更改；区域仅 GLM：国内·open.bigmodel.cn / 国际·api.z.ai；名称必填；API Key 密码输入，新增必填、编辑留空不修改；关闭/离开清理密钥；成功后刷新列表与活动状态）。
  - 测试连接：调用 `testWebSearchConnection(id)`，loading 绑定该连接（`aria-busy`），成功 Toast 显示“「名称」连接可用：N 条结果 · X ms”，失败 Toast 可关闭/重试，不泄露 key/异常原文。
  - 删除确认：保留“删除搜索 Key？”影响说明（加密 Key 删除、已开启联网的会话下一轮失败关闭直到重新配置），确认调用 `deleteWebSearchConnection`，若为活动连接则设置/后端状态刷新（后端删除是否自动处理 active? 现有代码刷新；需测试实际返回）。
- 清理：`WebSearchSettingsDialog.tsx` 完整接管后删除；旧测试替换为 `WebSearchPage.test.tsx` 等价覆盖并记录。

### 5.5 记忆与偏好

- 数据：沿用 `features/memory/api.ts` 与 `getProject`/`updateProject`；Query key 现有 `memoryKeys` + `["project", projectId]`。`scope` 默认：`route.scope` 或当前项目（非默认项目）→`project`，否则 `global`；`project` 参数优先于当前项目；`scope=project` 需有效项目 ID，否则回退全局并显示无项目作用域状态（不写入错误项目）。
- URL：`/?view=settings&section=memory&scope=global|project&project=<id>&memory=<id|new>`；写入只存 ID，不含标题/正文。列表在窄屏为根页，点击记忆 push `memory=<id>` 为详情页（`PageHeader detail` 标题“记忆详情”返回“记忆与偏好”）；桌面容器 ≥900 时列表/详情双栏，列表选择在已有详情时 replace，从列表首次打开 push；`memory=new` 为创建表单（窄屏独立页标题“新建记忆”，桌面右侧面板）。直接访问无效 `memory` 显示错误+返回列表；无效 `project` 不读取/写入其他项目记忆。
- 列表：作用域切换（项目记忆/跨项目偏好，项目作用域在默认工作区无项目时禁用说明）；项目作用域项目选择（真实项目列表）；状态筛选 active/review/evicted；预算条/计数（真实 budget）；列表行（标题、固定标记、状态、kind/key、stale）；空/加载/错误状态；`新建记忆`。
- 项目开关：当项目作用域且已选项目：显示“启用项目记忆”“允许跨项目偏好”两个 `Switch`（绑定项目 settings.memory.enabled/globalEnabled），保存 `updateProject(projectId,{settings:{memory:...}})` 并刷新 workspace；失败恢复并 Toast。
- 详情：保留状态/kind/key/来源 Turn/使用次数/修订/置信度；固定/取消固定（update memory `pinned` + expectedUpdatedAt）；审核 review 状态“接受/拒绝”；evicted “恢复”；忘记 `ConfirmDialog`（原 90 天抑制说明）调用 forget API；标题/内容可编辑（`Field`+`Input`/`Textarea`，内容 mono 大文本框），保存 `update*Memory` 绑定 memory.id + expectedUpdatedAt；保存/失败/成功 Toast；更新/过期时间显示。
- 创建：保留项目 kind 选择 fact/command/gotcha/decision（全局固定 preference）、key/标题/内容字段；提交 `create*Memory` 绑定当前 scope/project；成功 replace 到新记忆详情并刷新；失败保留字段/就地提示。
- 未保存保护：详情/创建表单与初始化快照比较 dirty；在应用内离开（返回、切分区、切作用域/项目/记忆、侧栏、退出）前弹出 `ConfirmDialog`“放弃未保存的更改？”（确认丢弃后才导航，否则留在表单）；`beforeunload` 在 dirty 时提示；保存/取消后清 dirty；异步结果按 memory.id 与 scope/project 校验，A 的迟到响应不能写入 B。
- 清理：`MemoryDialog.tsx` 完整接管后删除；旧测试替换为 `MemoryPage.test.tsx` 等。

### 5.6 当前登录与关于 Larness

- `LoginPage`：`PageHeader variant="responsive"` 标题“当前登录”返回设置；读取当前 Query 缓存 `["session"]`（只取非敏感字段），显示登录方式（`kind` → Passkey）、当前访问来源 `window.location.host`、会话签发/到期时间、Passkey 备份状态（`passkey.backupState` 已启用/未启用/未知）。说明本机 TUI 负责设备批准/撤销（真实边界）；提供“退出登录”按钮（确认→`useLogout`）。不渲染 `csrfToken/clientSessionId` 等敏感字段；不在页面发起额外 session 请求。
- `AboutPage`：标题“关于 Larness”；读取 bootstrap app.version（真实，未知显示“版本未知”）、`useServerHost()`（主机名、平台/架构格式化，完整主机名仅 title/单行截断安全）、`useHostMetrics(snapshot.host)`（CPU%、内存已用/总、磁盘已用/总、采样时间；未拿到样本显示“—”而不是 0 假数据）、当前访问来源 `window.location.host`、服务状态（已连接/不可用基于真实 query 状态）、实例已初始化状态（bootstrap.initialized）。错误/加载状态真实呈现；不写死版本/主机/统计。
- 顶栏迁移：`TopBar` 移除外观下拉、版本徽标、主机指标（改放外观/关于）；新增“设置”IconButton（aria-label 设置）导航至设置首页并带来源；保留会话/项目状态与“通知”待处理入口（阶段 3 再整体重构）；`HostMetricsIndicator` 停止在 TopBar 使用；无引用则清理并同步测试（或保留为关于页内部组件复用）。

### 5.7 旧入口迁移与清理

- `ProjectSidebar`：
  - 底部 5 个紧凑入口保持可访问名称/结构（测试与用户可达）：服务运维/自动化任务仍打开 `ServiceOpsDialog`/`JobsDialog`；记忆与偏好→`settings&section=memory`（带当前项目作用域当项目存在）；联网搜索→`settings&section=web-search`；模型与凭据→`settings&section=models`。
  - 新增明确“设置”入口（aria-label 设置）在侧栏底部/移动抽屉；`ProjectDialog` 等项目弹窗不变。
  - 右键“项目记忆…”→设置记忆页并绑定项目 ID/scope project；不丢失现有菜单项。
  - 移除 `useSettingsStore` 使用与旧设置弹窗挂载；`settingsStore.ts` 若无引用删除。
- `TopBar` 主题菜单删除、版本/指标移除；旧 mock E2E 主题步骤更新为工作区→设置→外观切换，保留主题/布局断言（记录替换）。
- `docs/architecture/ui-feedback.md` 不变（继续唯一 Toast）；统一文案原则继续执行：不增加默认描述小字，无必要信息不创造文字。

## 6. 测试策略

- 单元/组件（Vitest + Testing Library）：
  - `navigation/appRoute.test.ts`：所有合法/非法参数、规范化、URL 生成、敏感参数不保留、history state 校验。
  - `useAppNavigation`/`AppLink`/历史测试（MemoryRouter 或测试路由壳）：push/replace/返回/前进/直达/无效实体/来源/depth 返回工作区 delta/弹层 history guard/不循环。
  - `ManagementPage.test.tsx`：桌面侧栏持久 DOM、aria-current、移动无侧栏/紧凑导航、容器断点 899/900 主从切换、工作区隐藏 `hidden`/`inert`/快捷键隔离、兼容 Jobs/ServiceOps 触发。
  - `AppearancePage.test.tsx`：主题三态、持久化、radiogroup 键盘、移动 BottomSheet 焦点归还、Portal 继承。
  - `SettingsRoot.test.tsx` / `LoginPage.test.tsx` / `AboutPage.test.tsx`：真实摘要、版本未知、指标缺失、敏感字段不出现、退出确认/清理调用。
  - `ModelsPage`/`ConnectionDetail`/`AddConnection` 测试：加载/空/错、列表→详情、无效连接、宽主从、添加预设/兼容字段/校验/保存替换/目录刷新失败、替换凭据/编辑名称/端点/删除确认/revision、默认/显隐/能力覆盖/测试进行中与失败恢复、A→B 迟到响应隔离、密钥不落 URL/DOM/storage、防重复提交。
  - `WebSearchPage.test.tsx`：启用/停用/活动切换、添加/编辑/删除、配额校验、测试 loading/成功/失败、脱敏、无密钥回显。
  - `MemoryPage.test.tsx`：全局/项目作用域、项目 ID 绑定、开关、列表筛选、创建/编辑/固定/审核/恢复/忘记、未保存离开确认、dirty/beforeunload、异步隔离、URL 不含正文。
  - 更新 `ProjectSidebar.test.tsx`、`TopBar`/`HostMetricsIndicator` 相关测试、`ThemeProvider.test.tsx`；保留安全/请求次数断言；旧 `ModelSettingsDialog.test`/`WebSearchSettingsDialog.test`/`MemoryDialog.test` 迁移为等价页面测试并在 tasks/acceptance 记录。
- E2E：
  - `e2e`（Mock）：主题/布局更新，设置导航与外观（现有测试中“外观与主题”步骤改为新路径）；保持旧页面断言除记录替换外不放宽。
  - `e2e-auth`（真实 Server）：更新 `m1.spec.ts` 模型设置选择器与版本断言到新页面；保留凭据列表/添加/管理/默认/显隐/密钥无泄漏与业务断言；新增 `settings-navigation.spec.ts` 覆盖工作区→设置→返回连续性（运行中任务/草稿/附件/审批/文件/终端/预览/阅读位置/认证失效）、直达/刷新/后退/前进、桌面/移动导航、外观/登录/关于、模型添加/测试/编辑/删除/隔离、联网、记忆（可在阶段内拆测试文件）。
  - `e2e-auth/jobs.spec.ts` / `service-ops.spec.ts` 保持原入口可用；`test:e2e:prod` 覆盖 production build 同流程。
  - 真实业务闭环优先使用真实 Server 与隔离临时项目/合成 provider 响应；不调用真实付费模型。
- 视觉：`scripts/visual-stage2.mjs`（或扩展现有 Playwright 脚本，不引入生产依赖）：production build + 固定环境截取阶段 2 视口/主题矩阵、关键状态、原型对照拼图、旧未迁移区域基线比较；执行者实际打开查看并记录 Review A–D，不用 DOM/单元测试替代。

## 7. 视觉基线与未迁移区域

- 允许变化：工作区顶栏（仅设置入口 + 移除迁移职责）、项目侧栏底部入口结构、工作区新增设置入口；设置/管理空间全新页面；原设置弹窗移除后的位置。
- 必须保持：认证页面（154 已验收）；未迁移的对话正文/Composer/审批/资源面板/文件编辑/终端/预览/服务/Git 内容（在遮罩允许范围内）；旧页面舞台与未迁移共享组件视觉除明确导航/顶栏区域外不做样式污染。
- 基线策略：先采阶段 2 前 production build 基线（154 已有 58 项旧组件/页面对照可复用作未迁移区域回归），阶段 2 完成后对未迁移区域在可比环境验证 0 像素差异（允许区域 mask 仅覆盖已批准的顶栏/侧栏/设置入口区域并在 manifest 记录）；不通过扩大遮罩/改历史基线掩盖差异。新增正式页面建立阶段 2 新基线。

## 8. 回退与清理

- 每个任务独立提交，可单提交 revert。涉及前端呈现与前端路由/UI 状态，不改数据库/服务端/资源生命周期；回退后工作区/登录认证按实时状态恢复，不清理用户偏好/不重放写操作。
- 删除旧弹窗/旧 store 前确认全仓无引用；保留自动化/运维旧弹窗到阶段 5。
- 最终范围核查：不修改冻结原型、`main`、服务端/契约/数据库/依赖/`package.json`/lockfile（除非测试脚本依赖已存在，不新增生产依赖）；不 push、不发布。
