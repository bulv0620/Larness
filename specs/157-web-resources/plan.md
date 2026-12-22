# 实施计划 · Web 重构阶段 4：资源工作区

[规格](spec.md) · [任务卡](tasks.md) · [功能审计](feature-inventory.md) · [视觉验收](visual-acceptance.md)

## 1. 现有架构约束

- `main.tsx` 使用 `BrowserRouter`；`HomeRoute → WorkspaceHome → AppShell → WorkspaceRuntime → WorkspacePresentation`。`WorkspaceRuntime` 拥有 `useSnapshot`、`useSessionEvents`、`TerminalScreenProvider`、`FileLifecycle` 与 reconcile；本阶段不改变订阅/生命周期。
- `WorkspacePresentation` 隐藏工作区时使用 `hidden + inert + aria-hidden` 保留 DOM；`ws321-root` → `ProjectSidebar` + `ws321-main` → `ws321-panel` 目前为 `ConversationWorkspace` + `ProjectResourceSidebar` + `WindowLayer`。本阶段在圆角主面板内改为对话与资源工作区分栏。
- 打开记录：`windowStore`（`larness.windows.v2` version 5）持有 `windows/tabs`、`viewKey`、Git 目标、文件目标、浏览器目标；`windowScopeKey` 基于首 Tab 的 `projectId/sourceSessionId`。`activeWindowScope(projectId, sessionId, sessions)` 用于当前作用域；`activeWorkspaceScope` 用于文件树 scope。`windowStore.open` 是所有入口（文件结果卡、QuickOpen、Git 面板、终端 API、预览结果卡、服务预览）的唯一打开动作，本阶段不改其去重/身份/持久化格式。
- 资源组件：
  - 文件：`ProjectResourceSidebar` 承载 `FileTreePanel`（树/工具栏/拖放/菜单/监听/定位/上下文）、`FileWindow`（Monaco/草稿/冲突/保存/定位/刷新）、`QuickOpenFiles`、`FileLifecycle`、`TransferWindow`/`TransferStatusBar`/transfer store。
  - Git：`GitChangesPanel`（提交/暂存/放弃/分支/推拉/刷新/`GitChangeTree`）、`GitHistoryPanel`/`GitHistoryList`（分页/展开/提交文件/refs/合并标记）、`DiffView`（工作区/提交差异）。
  - 终端：`TerminalsPanel`/`TerminalPicker`（恢复/新建确认）、`WindowTabs`（Tab/重命名/关闭终止/溢出/键盘）、`LiveTerminalView`（PTY WS/租约/队列/补拉/重放/租约操作菜单/隐藏释放）、`TerminalScreens`（xterm 屏幕缓存）。
  - 服务/预览：`ServiceWindow`（进程列表/详情/日志/停止/预览；Mock 列表）、`BrowserView`（`resolvePreview` POST bootstrap iframe/外部打开/刷新/错误）、`PreviewResultCard`。
  - 旧浮窗：`WindowLayer`/`WindowFrame`（Rnd 拖动/缩放/最小化/最大化/置顶/关闭确认）与 `ResourceDock`（终端/服务/传输浮栏）；展示规则由 ADR-085 D2 替换。
- 阶段 1/2 公共组件与 `--ds-*` token 已覆盖 Button/IconButton/Input/Field/Dialog/ConfirmDialog/BottomSheet/Toast/DropdownMenu/Tabs/Tooltip 等；不新增第二套 UI/状态库或依赖。阶段 3 `workspace-v321.css` 的作用域为 `.ws321-*`，阶段 4 新增样式建议独立 `resource-v321.css` 并限定 `.res321-*`，避免污染阶段 1/2/3 认证、管理空间与对话样式。

## 2. 技术方案

1. **状态与偏好**
   - 新增 `apps/web/src/stores/resourceLayoutStore.ts`：Zustand + persist，键 `larness.resource-layout.v1`（version 1），状态 `{ workspaceCollapsed: boolean, workspaceExpanded: boolean, conversationWidth: number | null, treeVisible: boolean }`；`onRehydrateStorage`/`migrate` 或安全读取函数校验类型/范围，损坏回落默认；首次无新键时只读旧 `larness.nav.v1` 的 `resourceCollapsed` 作为初始折叠；旧 `resourceWidth` 是旧侧栏宽度，不直接映射为新分栏比例（新布局使用默认比例），不写回旧键。新交互严禁写回 `larness.nav.v1`/窗口几何。另提供纯函数 `clampConversationWidth({panelWidth, requested})` 与布局模式 `resourceLayoutMode(panelWidth)`：`narrow < 760`，`compact < 960`，`split >= 960`（具体值可按实现微调但同一测试/视觉脚本内固定，文档记录）。
   - 新增内存态 `apps/web/src/stores/resourceWorkspaceStore.ts`（不持久化业务/草稿/路径）：`activeTab`（`files|git|terminal|preview|services`）、`mobileWorkspaceOpen`、`narrowView`（`conversation|workspace`）、`fileView`（`tree|editor|transfers`）、`transfersOpen`、`gitView`（`list|diff`）、`previewView`（`list|browser`）等 UI 选择状态；跨路由隐藏保持（store 在运行时内存）。首次挂载 `deriveInitialTab(windowStore)`：取 `focusedId` 对应窗口首 Tab 的 kind 映射，否则当前作用域第一个有 Tab 的窗口，否则 `files`；`git-diff→git`、`browser→preview`、`terminal→terminal`、`files→files`、`services→services`；`git` 在非仓库时回落 `files`。`windowStore.focusedId` 变化（新的 activate 打开/恢复）时同步 activeTab 并在窄/移动视图切到工作空间；面板用户点击主 Tab 时调用 `windowStore.focus` 对应窗口（如存在）保持单焦点语义。
   - 传输视图：`features/transfers/open.ts` 改为打开资源工作区文件面板的传输子视图（切到 `files`、`fileView="transfers"`/`transfersOpen`），不创建 `WindowTab`；旧 `windowStore` 中 `transfers` 窗口只保兼容（迁移丢弃/持久化排除不变）。若保留 `openTransferWindow` 导出以兼容调用方/测试，行为更新为新入口并记录等价覆盖。
2. **ResourceWorkspace 组件与布局**
   - 新目录 `apps/web/src/components/resource/`：
     - `ResourceWorkspace.tsx`：当前作用域资源工作区根 `<aside aria-label="项目资源" data-project-resources>`（桌面分栏/窄单页）或移动全屏页（同组件按 CSS/媒体属性切换），头部主 Tab 条 + actions + 各面板容器；面板全部保持挂载，用 `hidden`/`inert` 切换；当前主 Tab 对应的 `windowStore` 窗口 `focusedId` 同步。
     - `ResourceWorkspaceTabs.tsx`：主 Tab（`文件/Git/终端/预览/服务`），role tablist/tab/tabpanel，键盘方向键，移动底部浮动 Tab 栏复用同一数据源与图标；活动状态 `aria-selected`；不创建后端资源。
     - 桌面头部 actions 与移动顶栏在 `ResourceWorkspace.tsx` 内联实现（**实现偏差**：未拆出 `ResourceHeader.tsx` / `ResourceMobileBar.tsx`）：桌面提供文件树显隐、关闭当前文件（脏稿走既有保存/放弃/取消确认，保存失败保留 Tab 与草稿）、返回对话、全宽/返回分栏；移动顶栏提供返回对话/标题+会话名/已打开视图（BottomSheet + `useOverlayHistory`）。**实现偏差**：未实现“更多/关闭全部”入口；`WindowCloseDialog` 与 store 批量关闭语义保留并单测覆盖，但阶段 4 资源工作区没有批量关闭 UI 入口。桌面对话头 actions 保留 `折叠/展开项目资源`，并增加 `工作空间全宽/返回分栏`（非窄屏）与已有会话操作。
     - `ResourceFilesPanel.tsx`：工具栏/文件树/编辑器/传输子视图；`ResourceGitPanel.tsx`：更改/历史分段 + 差异区域；`ResourceTerminalPanel.tsx`：终端窗口 Tab/内容 + 移动修饰键；`ResourcePreviewPanel.tsx`：可预览服务列表 + 浏览器 Tab/内容；`ResourceServicesPanel.tsx`：进程列表/详情。
     - `ResourceSplitter.tsx`：role separator `aria-label="调整对话与工作空间宽度"`、`aria-orientation="vertical"`、`aria-valuemin/max/now`、pointer drag、ArrowLeft/Right 16px（Shift 64）、Home/End/双击复位；拖动只更新新布局 store；reduced-motion 无动画。
   - `AppShell.tsx`：移除 `ProjectResourceSidebar`、`CollapsibleSidebar` 旧资源栏、`WindowLayer`/`ResourceDock` 渲染；在 `ws321-panel` 内渲染 `ConversationWorkspace`（按模式 hidden/侧 pane）+ `ResourceSplitter` + `ResourceWorkspace`；保留 `QuickOpenFiles`、`FileLinkProvider`、移动抽屉、`FileLifecycle`（在 `WorkspaceRuntime`）、`WindowCloseDialog`（组件保留挂载但无批量关闭入口）。进入设置页隐藏根时资源工作区及其终端/服务/预览面板必须传 `visible=false/active=false`，停止轮询、断开终端 WS/释放租约并清空隐藏预览 ticket 输入；移动端 Escape 通过 AppShell 持有的 `useOverlayHistory` dismiss 关闭工作空间并清理 history guard。根据面板宽度（ResizeObserver）和 `matchMedia("(max-width:767px)")` 计算模式；桌面窄单页/移动全屏时对话与资源面板用 hidden/inert 保活；移动全屏打开通过 `useOverlayHistory` 推送保护返回；隐藏时键盘/指针由现有 `canHandleInteractionTarget`/`inert` 隔离；`⌘P`、`⌘K`、`⌘B`、Escape 逻辑保持，Escape 在资源面板不再隐藏浮窗（可关闭当前浮层/返回单页，具体按现有 overlay 优先）。
   - `ConversationWorkspace.tsx`：去掉 `ResourceDock` 渲染；桌面头/居中浮动操作按钮按新布局 store 显示 `折叠项目资源/展开项目资源` 与窄/全宽动作；移动顶栏右侧胶囊新增 `工作空间` IconButton（44px，aria-label="工作空间"）打开移动资源页；文件链接/结果卡仍通过既有 `openFile`/`windowStore.open` 打开并自动切到对应主 Tab/工作空间；保持 Composer/时间线/抽屉所有阶段 3 行为。
   - 样式：新增 `apps/web/src/styles/resource-v321.css`，所有规则限定 `.res321-*`（Workspace may add `.ws321-panel[data-resource-layout=...]` scoped layout adjustments in workspace-v321.css 或 resource-v321.css）。使用 `--ds-*` token；色/圆角/字号/间距/触控/安全区遵循 V3.2.1；移动媒体/粗指针 44px；终端深色 token 用限定变量（`--res-terminal-*`）避免污染其他页面；`prefers-reduced-motion` 降级。JSDOM/happy-dom 测试不依赖真实 CSS 的布局时以 DOM/属性/行为断言，几何由 E2E/视觉脚本覆盖。
3. **文件与传输迁移**
   - `ResourceFilesPanel` 桌面布局：header/context（主 Tab 区附近或文件面板内）含 `WindowTabs`（files window tabs，复用其关闭/预览/键盘/溢出逻辑）+ 树与编辑器并排；树默认 236px（或基于面板宽度自适应），`compact`/窄容器树为可切换浮动层（`role`/scrim/关闭焦点），移动为文件列表/编辑器/传输子页（子页有返回“文件”按钮）。当无文件 Tab 时编辑区空态（单一提示，不新增解释文案）；有 Tab 时渲染 `FileWindow`（仅活动 Tab；未挂载 Tab 保留 store/模型）；`FileWindow` 的 `tabActive` 与可见性判断在新布局下继续正确（通过 `windowStore.focus` 同步 + hidden/inert 根），隐藏时 Monaco 不抢焦点，保存快捷键仅活动可见编辑器生效。
   - `FileTreePanel`/`DemoFileTreePanel` 迁移到语义 token/新视觉但保留全部 DOM 语义/选择器（按钮 aria、`data-file-path`、`data-file-tree-scroll`、`data-testid=file-tree-header/scope`、右键菜单项、对话框名称、拖放 data 属性、键盘导航）；工具栏保留 `文件操作` toolbar、sticky、scope/选中路径、新建文件/目录、快速打开、忽略项、全部折叠；移动/粗指针行高/按钮 44px，桌面保持紧凑列表密度。补充文件面板工具栏传输按钮/状态区（`TransferStatusBar` 或新紧凑按钮，aria 含计数/进行中），保留 `TransferStatusBar` 的既有测试契约或等价更新。
   - `FileWindow` 视觉迁移到 ds token/新工具栏布局但保留标题/路径、`在文件树中定位`、`刷新`、`保存文件`、冲突 UI（“磁盘文件已变化，草稿已保留。”/“查看差异”/“重新加载磁盘”/“手工合并”/“磁盘版本 → 本地草稿”）、footer 监听/编码/同步信息、按钮禁用条件/错误 Toast；关闭文件 Tab 仍通过 `WindowTabs` 检查草稿设置 closeRequest，由 `FileLifecycle` 弹“未保存的文件”对话框（保存并关闭/放弃改动/取消），保存失败保留。`FileWindow`/`DiffView`/`BrowserView` 等处不新增任何密钥/票据输出。
   - 传输面板：`TransferWindow` 视觉迁移为 V3.2.1 列表行/进度条/操作，保留 `TransferStatusBar` 测试 ID/aria 计数/进度环/问题数（测试按需更新表现类但保留语义）；在 Files 面板内以子视图/区域展示，不依赖 `WindowLayer`；`openTransferWindow` 改为打开文件面板传输子视图；无传输记录时保持空态；切换主 Tab/折叠/路由不取消 store 中传输；`TransferStatusBar` 与工具栏入口移动端 44px。
4. **Git 迁移**
   - `ResourceGitPanel`：主 Tab `Git` 仅在 `useGitPresence(projectId).repository` 时提供；内部 `更改/历史` 分段使用公共 `Tabs appearance="v321"` 或同语义 tablist（保留 `GitChangesPanel`/`GitHistoryPanel` 挂载与 `active` 轮询优化，切到其他主 Tab 时 `active=false` 停止 Git 轮询；切到 Git 默认显示 `更改`，若最近打开过 diff 可选 `gitView`）。`GitChangesPanel`、`GitChangeTree`、`GitHistoryPanel`、`GitHistoryList`、`DiffView` 样式迁移到 ds token/间距/按钮/触控（保留所有 `aria-label`/role/testid/文案/确认/错误/键盘/折叠行为；不改变 API/锁/错误映射）。
   - Diff 区域：`git-diff` 窗口 Tab 使用 `WindowTabs`（新样式，关闭按钮/溢出/键盘/同路径多版本）；宽资源面板（容器宽度 ≥640px）左侧 Git 列表（约 280px）+ 右侧 Diff（活动 Diff Tab 或空态占位）；窄/移动单栏：默认列表，点击文件/切换 Diff Tab 显示差异页 + `返回更改`/`返回历史`（根据来源/最近分段，通用 `返回 Git` 文案需测试/原型一致）；DiffView “打开工作区文件” 通过 `openFile` 打开并聚焦文件主 Tab；非仓库保持仅文件主 Tab，不发起 Git 请求（`useGitStatus` enabled false）。
   - `GitChangesPanel` 内提交输入框/按钮/工具栏在桌面/移动布局内保持可达；保留 `git-panel` testid 与 `Git 操作` toolbar。历史 Diff 打开/隐藏窗口旧 E2E 改为新 Tab/Diff 区域断言。
5. **终端迁移**
   - `ResourceTerminalPanel`：切到终端主 Tab 时若当前作用域没有 terminal 窗口，则打开占位 `terminal:empty`（不创建 PTY，`TerminalPicker` 恢复/空态/新建确认）；有终端窗口时渲染 `WindowTabs`（终端 tab，保留 rename/close termination/overflow/add button/controls portal）与活动 `TerminalWindow`（LiveTerminalView 或 Picker）。`WindowTabs` 支持 variant/skin（`data-resource-tabs="terminal"` 或已有可样式化的父级）以在深色终端区可读；组件逻辑/语义/关闭终止/改名保持，测试将 `visible` 设为当前面板显示且主 Tab 活动；隐藏（折叠、窄对话、移动返回对话、切其他主 Tab、进入设置 hidden 根）传 `visible=false` 使 LiveTerminalView 断开 WS/释放租约但保留屏幕 DOM（组件不卸载）；恢复传 true 从原游标补读并 fit。注意现有 `LiveTerminalView` 的 visible prop 控制连接但根节点仍需保持挂载；主面板容器使用 `hidden`/`inert` 隐藏但保留 DOM，或仅 active 内容保留在 DOM 隐藏。其他 Tab 的终端窗口在切换时是否保持挂载：保留 terminal 窗口内容挂载（依赖 active tab），切换项目时按作用域卸载/重载符合既有行为（屏幕缓存由 TerminalScreenProvider 按 tabId 保留）。
   - `LiveTerminalView` 视觉/移动：使用深色终端变量/主题与 V3.2.1 字号/间距；保留 `data-testid=live-terminal`、`data-terminal-id`、`data-input-state`、状态/原因/退出码/缺口/错误/重放/角色 `log`/`application`、菜单 `终端操作` 与输入租约动作、初始自动 acquire 与焦点保护 `shouldFocusTerminalOnLease`。新增移动/粗指针快捷栏（可在 `LiveTerminalView` 内渲染，CSS `@media (max-width:767px), (pointer:coarse)` 显示），按钮 `Esc`/`Tab`/`Ctrl+C`/`Ctrl+D`/`↑`/`↓`/`←`/`→`/`复制`/`粘贴` 44px，通过 xterm `input/paste` 走现有 `onData`→`canInput()` 租约队列；非持有输入权/断开/退出时禁用并说明原因；复制用 `term.getSelection()` + clipboard（失败提示），粘贴用 `navigator.clipboard.readText()`（失败提示/无权限不发送）；不绕过租约/不重放隐藏期间输入。
   - `TerminalWindow`/`TerminalPicker` 视觉迁移；保留新建确认（终端风险说明/确认创建/幂等 key/失败重试不重复）、恢复查询与错误重试；不新增后端重启能力（现有“新建终端”即新资源）；旧“重新启动终端”原型按钮不迁移为假能力。
6. **服务与预览迁移**
   - `ResourceServicesPanel`：复用/重构 `ServiceWindow` 为 `ProcessServicePanel`（保留导出 `ServiceWindow` 兼容既有测试/调用，若不再被旧窗口使用可保留 wrapper）；真实模式使用 `listProcesses/readProcess/readProcessOutput/stopProcess` 与 Query 缓存、2s/1.5s 轮询、最多 600 条输出、停止确认 dialog 与错误处理；mock 模式使用 snapshot.services 过滤当前项目（保留开发服务列表/详情展示）。视觉迁移为 V3.2.1 列表行（图标/名称/状态点/端口/命令）、详情信息行、日志代码区、主/危险操作、空/错态、移动 44px；不新增 start/register/registration 入口；不显示运维弹窗入口/不修改服务运维模块（阶段 5）；保留 `ServiceWindow.test` 语义并更新渲染入口/视觉断言。
   - `ResourcePreviewPanel`：列表视图（无/未选浏览器 Tab 或点击返回列表）查询可预览服务：真实模式 `listProcesses(projectId)` 过滤 `previewEligible`（同时保留非 eligible 服务显示状态? 列表显示可预览且状态为 RUNNING/STARTING/STOPPED 并禁用不可用按钮，空/错态稳定；**不在预览列表伪造地址/端口链接**，只显示名称/状态/说明），点击可用项调用 `windowStore.open({kind:"browser", resourceId:`browser:${process.id}:${path}`, browser:{serviceId: process.id,path,targetKind:"process"}, ...})`；mock 模式用 snapshot.services（development/running 等）打开 MockBrowser；`PreviewResultCard` 仍直接打开/聚焦 browser Tab 并自动切到预览主 Tab。浏览器视图：有 browser 窗口时显示其 `WindowTabs` + 活动 `BrowserView`，并提供 `返回预览列表`/`预览列表`（桌面可分栏列表+预览或仅 Tab 下返回；实现按布局选择简单可靠方式）；`BrowserView` 视觉迁移但保留 `resolvePreview` 调用参数/模式/进程目标、effect 只在 tab.browser/nonce/projectId 变化时请求、POST bootstrap 表单提交到 iframe、sandbox/referrerPolicy、地址栏仅显示 `session.origin + path`、`在独立来源打开` 使用一次性 POST 弹窗并清理 opener/form、refresh、错误 `无法访问`+刷新且不展示底层原文/配置、footer `独立来源`/`演示预览`、mock 模式保留演示站点但视觉 ds 化；隐藏（Tab 非活动/面板折叠/移动返回）保持已挂载但不再 resolve/提交/抢焦点，ticket 不进入页面文本/URL/日志/截图；关闭 Browser Tab 不停止源服务。需要为隐藏/重复签票/键盘焦点添加组件测试。
7. **旧浮窗退出与清理**
   - `AppShell` 不再渲染 `WindowLayer`/`ResourceDock`/`ProjectResourceSidebar`；`ConversationWorkspace` 去掉 `ResourceDock`；旧 `WindowLayer.tsx`/`WindowFrame.tsx`/`ResourceDock.tsx`/`ProjectResourceSidebar.tsx` 如无引用删除（或仅保留纯 store/logic 兼容且不渲染）；`WindowTabs`/`WindowContent`/`WindowCloseDialog`/`FileWindow`/`DiffView`/`TerminalWindow`/`ServiceWindow`/`BrowserView`/`TransferWindow` 被新面板复用/重构。旧 `ResizableSection`/`SectionSplitter`/`useSectionResizer`/`TerminalsPanel` 如确认无引用可记录待阶段 6；不删除可能被测试/其他切片引用的文件，除非替换覆盖并记录。
   - 旧测试处理：`ProjectResourceSidebar.test.tsx`、`WindowLayer.test.tsx`、`WindowClose.test.tsx` 等按新组件/等价能力迁移（保持文件关闭批量/草稿/终端终止、隐藏 inert 不响应点击等断言）；E2E 互斥选择器替换记录到 `feature-inventory.md`/`acceptance.md`；阶段 1–3 视觉脚本不修改历史基线，阶段 4 新视觉脚本覆盖新 UI；若运行阶段 3 脚本仅记录为历史互斥，不作为阶段 4 通过依据。
8. **测试与视觉**
   - 先写失败测试再实现；每个任务独立提交。新增/扩展 Vitest 文件建议：`resourceLayoutStore.test.ts`、`resourceWorkspaceScope.test.ts`、`ResourceWorkspace.test.tsx`、`ResourceResponsive.test.tsx`、`ResourceFilePanel.test.tsx`、`transferPanel.test.tsx`、`ResourceGitPanel.test.tsx`、`ResourceTerminalPanel.test.tsx`、`terminalMobileKeys.test.tsx`、`liveTerminalVisibility.test.tsx`、`ResourceServicesPanel.test.tsx`、`ResourcePreviewPanel.test.tsx`、`BrowserView.hidden.test.tsx`；更新既有 `FileTreePanel.test`、`FileWindow.interaction.test`、`FileLifecycle.test`、`files.test`、`gitChangesPanel.test`、`gitHistoryPanel.test`、`GitHistoryList.test`、`GitChangeTree.test`、`terminal*test`、`ServiceWindow.test`、`DiffView.test`、`BrowserView.test`、`AppShell.baseline/WorkspaceShell/WorkspaceContinuity` 等互斥断言并记录等价。
   - 真实 Server E2E：新增 `e2e-auth/website?` 不，命名 `e2e-auth/resources-workspace.spec.ts`（或 `phase4-resources.spec.ts`）覆盖 §12；更新现有 files/git/terminals/file-links/m1/default/settings-navigation/phase3-corrective 入口。Mock E2E 更新 demo/panel-resize 等。所有命令运行使用 `LARNESS_E2E_WEB_PORT=3740`、`LARNESS_E2E_PORT=3741`、`LARNESS_E2E_PREVIEW_PORT=3740`（auth/prod server 使用 3741，preview 3740；mock web 3740 单独运行）与临时数据目录（`e2e-server.ts` 自身创建隔离 temp dir；测试项目目录各自 mkdtemp；不触碰真实用户数据目录）。
   - 视觉：`scripts/visual-stage4.mjs` + `scripts/visual-stage4-gate.mjs` + `scripts/visual-stage4-gate.test.mjs`，production build + 隔离真实 `e2e-server.ts`（`LARNESS_STAGE4_PORT=3741`、`LARNESS_STAGE4_PREVIEW_PORT=3740`，临时 data dir），固定 locale/timezone/DPR/时间、禁用动画、双 SHA-256、DOM 几何/对比度/秘密扫描、冻结原型并排（复用 `docs/prototypes/.../screenshots` 已有主稿/验证图对照同场景）、阶段 1–3 代表回归（选认证/设置/对话关键截图 hash 或引用阶段 3 基线只读样本，注意阶段 3 资源面板变化属于允许互斥，不对旧资源截图做零差异断言）。完整模式与 `--only` 局部目录隔离 `.artifacts/visual/157/` 与 `.artifacts/visual/157-partial/`；版本化预期状态清单 `specs/157-web-resources/baselines/stage4-expected-states.json`；实际查看每张关键截图并记录 Review A–F/修正；证据留本地不提交。脚本自身验证 `.artifacts` 被 git ignore。
   - 回退演练：隔离临时 worktree 逆序 revert 阶段 4 提交到基线 `e805f28a`（或阶段 4 起点 HEAD），每步树一致、无未跟踪；不改服务端/历史基线/新旧偏好数据。
9. **文档与收口**
   - 每任务更新 `tasks.md` 执行记录与 `STATUS.md` 当前进行中/最近收口（RES-8 最终保持 review，不标 done）；最终写 `acceptance.md` 汇总环境/命令/结果/视觉 Review/回归/未验证/回退/证据索引，更新 `docs/contracts/resource-views.md` 现行展示规则（资源工作区/Tab/分屏/移动页/无浮窗/生命周期不变，保留历史段注明被取代）与 `specs/README.md`/`specs/ROADMAP.md`/`STATUS.md`；`docs/architecture/ui-feedback.md` 如有 Toast/位置变动同步。不修改冻结原型/历史基线/服务端/依赖；不 push/merge/release/version bump；阶段 4 全部完成进入 `review` 等待独立验收。

## 3. 文件与模块拆分（计划）

```text
新增：
  apps/web/src/stores/resourceLayoutStore.ts
  apps/web/src/stores/resourceWorkspaceStore.ts
  apps/web/src/components/resource/ResourceWorkspace.tsx
  apps/web/src/components/resource/ResourceWorkspaceTabs.tsx
  （偏差：未创建 ResourceHeader.tsx / ResourceMobileBar.tsx，相关头部在 ResourceWorkspace.tsx 内联）
  apps/web/src/components/resource/ResourceSplitter.tsx
  apps/web/src/components/resource/ResourceFilesPanel.tsx
  apps/web/src/components/resource/ResourceGitPanel.tsx
  apps/web/src/components/resource/ResourceTerminalPanel.tsx
  apps/web/src/components/resource/ResourcePreviewPanel.tsx
  apps/web/src/components/resource/ResourceServicesPanel.tsx
  apps/web/src/styles/resource-v321.css
  specs/157-web-resources/{spec,plan,tasks,feature-inventory,visual-acceptance,acceptance}.md
  specs/157-web-resources/baselines/*
  scripts/visual-stage4.mjs / visual-stage4-gate.mjs / visual-stage4-gate.test.mjs
  e2e-auth/phase4-resources.spec.ts（或等价名称）
  apps/web/src/**/resource*.test.ts(x) 等
修改：
  apps/web/src/app/AppShell.tsx
  apps/web/src/features/chat/ConversationWorkspace.tsx
  apps/web/src/components/windows/WindowTabs.tsx / WindowContent.tsx / WindowCloseDialog.tsx
  apps/web/src/features/files/*（actions/api/drafts 不变除非必要；FileTreePanel/FileTreeActions/FileWindow/FileLifecycle/QuickOpenFiles 视觉与测试）
  apps/web/src/components/sections/FileTreePanel.tsx / DemoFileTreePanel.tsx / GitChangesPanel.tsx / GitHistoryPanel.tsx
  apps/web/src/features/git/GitChangeTree.tsx / GitHistoryList.tsx / api/useGit*（仅视觉/入口）
  apps/web/src/features/terminals/LiveTerminalView.tsx / TerminalPicker.tsx / CreateTerminalButton.tsx / TerminalScreens.tsx / api.ts（仅入口/视觉/移动键）
  apps/web/src/features/windows/FileWindow.tsx / DiffView.tsx / TerminalWindow.tsx / ServiceWindow.tsx / BrowserView.tsx / Demo*（视觉/入口）
  apps/web/src/features/transfers/TransferWindow.tsx / open.ts（入口/视觉）
  apps/web/src/features/services/PreviewResultCard.tsx / api.ts（入口/视觉）
  apps/web/src/styles/workspace-v321.css（仅必要的 .ws321-panel 布局/新变体，限定作用域）
  e2e/demo.spec.ts / panel-resize.spec.ts / theme 等
  e2e-auth/files.spec.ts / git.spec.ts / terminals.spec.ts / file-links.spec.ts / default-workspace.spec.ts / m1.spec.ts / settings-navigation.spec.ts / phase3-corrective.spec.ts 等入口选择器
  scripts/e2e-server.ts（仅若测试夹具需要，不改产品逻辑）
  docs/contracts/resource-views.md / specs/ROADMAP.md / specs/README.md / STATUS.md
删除/替换（无生产引用后）：
  components/layout/ProjectResourceSidebar.tsx
  components/windows/ResourceDock.tsx
  components/windows/WindowLayer.tsx / WindowFrame.tsx
  （旧测试等价迁移后；相关旧 CSS/geometry/minimizeWindow 留阶段 6 审计）
```

## 4. 实施步骤

1. **RES-1**：完成功能审计/规格/计划/任务/功能审计/视觉验收/验收初稿，更新 ROADMAP/README/STATUS，提交文档；不写业务代码。
2. **RES-2**：先写布局 store/作用域/Tab 推导/移动/分栏隐藏保活失败测试，再实现 `resourceLayoutStore`/`resourceWorkspaceStore`/`ResourceWorkspace` 外壳/分栏/响应式/移动入口/旧浮窗退出接线；更新 AppShell/ConversationWorkspace/必要样式；Review A 实拍修正。
3. **RES-3**：先写文件面板与传输入口/关闭/隐藏测试，再实现 `ResourceFilesPanel`/文件树与 FileWindow 视觉迁移/传输子视图/Toolbar 状态；保持全部文件与传输能力；Review B。
4. **RES-4**：先写 Git 主 Tab/分段/差异并排与窄返回/多版本测试，再实现 `ResourceGitPanel` + Git 组件视觉迁移；Review C。
5. **RES-5**：先写终端面板/隐藏恢复/移动键/租约/终止/焦点测试，再实现 `ResourceTerminalPanel` + `LiveTerminalView` 视觉/移动快捷栏/可见性；Review D。
6. **RES-6**：先写服务/预览面板/隐藏不重复签票/隔离/错误测试，再实现 `ResourceServicesPanel`/`ResourcePreviewPanel`/`ServiceWindow`/`BrowserView` 迁移；Review E。
7. **RES-7**：旧入口/选择器清理、旧测试等价迁移、Mock E2E 更新、真实 Server 阶段 4 业务 E2E 新增与全套 E2E 更新（隔离端口 3740/3741）；Review F 交互/真实流程。
8. **RES-8**：视觉脚本/门禁/清单/基线、production build 全矩阵采集与实看修正、前序代表回归、全量门禁（check/build/三套 E2E）、秘密扫描、回退演练、验收文档与 Review A–F 汇总；完成后保持 `review` 等待独立验收。

## 5. 数据与迁移

- 无服务端/数据库/协议/依赖迁移。本地仅新增 `larness.resource-layout.v1`（version 1）布局偏好，既有 `larness.nav.v1`/`larness.windows.v2`/`larness.theme` 保持原格式且新代码不覆盖旧布局字段；传输视图与 UI 临时状态仅在内存。回滚不清理偏好/不重放写操作。

## 6. 回滚策略

- 每个任务独立提交，可按 RES-8 → RES-2 逆序 revert 到阶段 4 基线（阶段 3 收口提交）；资源工作区相关代码/样式/测试/脚本/文档独立，服务端/契约/依赖/冻结原型/既有历史基线零改动；回退后旧前端按 `larness.windows.v2` 原格式恢复窗口/Tab/几何，资源仍按实时 Query/事件运行，不触发 terminate/stop/写操作。新旧偏好并存，回退忽略 `larness.resource-layout.v1`。

## 7. 验证命令

```bash
pnpm check
pnpm build
LARNESS_E2E_WEB_PORT=3740 pnpm test:e2e
LARNESS_E2E_PORT=3741 LARNESS_E2E_PREVIEW_PORT=3740 pnpm test:e2e:auth
LARNESS_E2E_PORT=3741 LARNESS_E2E_PREVIEW_PORT=3740 pnpm test:e2e:prod
LARNESS_STAGE4_PORT=3741 LARNESS_STAGE4_PREVIEW_PORT=3740 node scripts/visual-stage4.mjs
node --test scripts/visual-stage4-gate.test.mjs
```

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 旧浮窗/资源栏测试与 E2E 大量互斥断言 | 回归失败或误删覆盖 | 逐项等价替换并记录；保留业务/失败/生命周期断言；新增真实流程覆盖；不修改历史视觉基线 |
| 资源面板隐藏/切换导致终端或预览断开/重复签票 | 资源被终止、输出丢失、安全泄漏 | 面板 hidden/inert 保活，visible 控制连接/租约；预览仅在目标/刷新变化请求；组件/真实 E2E 验证 |
| 移动端/短视口布局溢出或遮挡 | 手机不可用 | 采用原型安全区/底部 Tab 公式、44px 触控、CSS 媒体/容器查询、视觉矩阵 320–430 与横屏/短视口几何断言 |
| `windowStore` 旧偏好/布局与 scope 迁移 | 用户丢 Tab、跨项目串读 | 保持存储版本/格式；按 activeWindowScope 过滤；损坏/失效回落；单测迁移/作用域/真实 E2E 跨项目 |
| 共享文件与阶段 5 冲突 | 合并冲突/阻塞 | 尽量新增独立目录/样式/store；共享 AppShell/ConversationWorkspace/ROADMAP/STATUS 等小范围修改并在文档记录；不碰阶段 5 模块 |
| 视觉迁移不彻底/文案冗余 | 原型不一致 | 新样式限定 `.res321-*` + ds token，Review A–F 实际截图对照原型/设计规范，统一文案原则（必要状态/错误/安全文案保留） |
| 旧视图/新视图双实现 | 维护混乱 | 旧浮窗/Dock/旧资源栏退出生产渲染；清理引用并审计；阶段 6 再做旧 CSS 全仓清扫 |
| 真实 Provider/PM2/预览代理环境限制 | 验证边界不清 | 使用真实隔离 Server + 合成 Provider/进程/预览夹具；真实外部 Provider/PM2 运维留阶段 5/发布前；未验证项如实记录 |

## 9. 未决事项

- 无新增阻塞；真实设备/输入法/系统返回/安全区/读屏按 Q13 留发布前补验；阶段 5 并行模块不在本切片；若独立验收发现需调整共享协议/安全边界则停止并升级人类决策。
