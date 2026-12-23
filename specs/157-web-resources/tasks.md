# 任务卡 · Web 重构阶段 4（资源工作区）

[规格](spec.md) · [计划](plan.md) · [功能审计](feature-inventory.md) · [视觉验收](visual-acceptance.md) · [验收](acceptance.md) · [路线图](../ROADMAP.md)

> 状态：`review`（工程实现、内部审查与全量验证完成，等待独立验收与人类确认；不自行正式收口）。2026-12-22 正式授权启动并连续执行；每个任务独立测试先行、验证并提交，不推送/合并/发布/进入阶段 6。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| RES-1 | 功能审计、规格、计划与视觉验收方案 | 156 done | `done` |
| RES-2 | 资源工作区外壳、布局偏好、响应式分栏与移动端全屏（Review A） | RES-1 | `done` |
| RES-3 | 文件面板、文件树/编辑器/冲突关闭与传输（Review B） | RES-2 | `done` |
| RES-4 | Git 工作区：更改/历史、Diff Tabs 与响应式（Review C） | RES-3 | `done` |
| RES-5 | 终端工作区：Tab/租约/隐藏恢复与移动修饰键（Review D） | RES-4 | `done` |
| RES-6 | 服务与预览工作区：真实进程、可预览列表、隔离预览（Review E） | RES-5 | `done` |
| RES-7 | 旧入口清理、选择器等价迁移与真实业务 E2E（Review F） | RES-6 | `done` |
| RES-8 | 视觉全矩阵、前序回归、全量门禁、回退演练与验收材料（Review G） | RES-7 | `review` |

## 任务卡

### RES-1 功能审计、规格、计划与视觉验收方案

- 状态：`done`（2026-12-22）
- 依赖：阶段 3 正式收口
- 目标：独立审计仓库状态、冻结原型 V3.2.1、阶段 0–3 规范、现有资源入口/组件/API/测试与旧浮窗行为，明确阶段 4 范围、非目标、任务拆分、持久化与视觉验收方案；不改业务代码。
- 交付物：`spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md` 初稿；更新 `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`。
- 验收：规格状态/依赖/门禁/非目标/失败路径齐全；任务拆分为可独立提交粒度；冻结原型/阶段 5 模块未改；端口/数据目录隔离与回滚方案明确。
- 测试：文档审阅；`git diff --check`；`pnpm check:artifacts`（无产物）。
- 提交边界：`docs(web): establish phase 4 resources workspace specification (RES-1)`。

### RES-2 资源工作区外壳、布局偏好、响应式分栏与移动端全屏（Review A）

- 状态：`done`（2026-12-22 工程完成；视觉 Review A 在 RES-8 全矩阵中实看并记录）
- 依赖：RES-1
- 目标：按 V3.2.1 替换旧资源栏/浮窗/Dock 为统一资源工作区：`windowStore` 唯一 Tab 记录、主 Tab（文件/Git/终端/预览/服务，非 Git 隐藏 Git）、独立布局偏好 `larness.resource-layout.v1`（校验/旧键只读兼容/不回写旧键）、桌面 `split/compact/narrow` 响应式（分隔条、全宽/返回分栏、折叠/展开、文件树开关、隐藏保活）、移动端顶栏 `工作空间` 入口与全屏资源页（返回对话、标题/会话名、已打开视图 BottomSheet、底部浮动 Tab 栏、安全区、浮层/系统返回）、对话头集成与移除 `ResourceDock`/`WindowLayer` 渲染；保持阶段 3 侧栏/Composer/抽屉/快捷键/隐藏连续性。
- 交付物：`resourceLayoutStore.ts`、`resourceWorkspaceStore.ts`、`components/resource/ResourceWorkspace.tsx`、`ResourceWorkspaceTabs.tsx`、`ResourceHeader.tsx`、`ResourceMobileBar.tsx`、`ResourceSplitter.tsx`、`styles/resource-v321.css`、`AppShell.tsx`/`ConversationWorkspace.tsx` 接线、相关测试与 Review A 记录；面板占位/空态初版（后续任务填充）。
- 验收：桌面 1440/1280/1024/768/移动 390/320 分栏/单页/全屏模式正确；分隔条鼠标/键盘/双击与 aria 属性；折叠/全宽/返回/文件树偏好在刷新恢复；旧 `larness.nav.v1`/`larness.windows.v2` 未被新交互改写；旧键兼容读取仅初始化；移动入口/返回/系统返回/已打开视图/安全区/44px 无横向溢出；隐藏面板不接收指针/快捷键，切换不卸载；无旧浮窗/Dock/旧三栏残留；组件测试先红后绿；Review A 实拍并修正。
- 测试：新增 layout/workspace/移动组件测试 + 更新 `WorkspaceShell`/`AppShell.baseline`/`WorkspaceContinuity` 互斥断言；Mock E2E 资源布局/移动入口/panel-resize 初版；`pnpm --filter @larness/web test`/typecheck/biome 定向 + `pnpm check`；Review A 截图。
- 回滚：单提交 revert 恢复阶段 3 外壳与旧资源栏/浮窗接线；不清理新旧偏好。
- 提交边界：`feat(web): rebuild resource workspace shell with responsive split and mobile page (RES-2)`。

**RES-2 执行记录（2026-12-22）**：新增 `resourceLayoutStore`（`larness.resource-layout.v1` v1，校验/默认/旧 `resourceCollapsed` 只读兼容且不回写旧键）、`resourceWorkspaceStore`（主 Tab/窄单页/移动全屏/文件/传输/Git/预览 UI 状态，内存态）与 `components/resource` 外壳（ResourceWorkspace/ResourceWorkspaceTabs/ResourceSplitter/占位面板）；AppShell 改为 `.ws321-panel` 内对话+可调分栏+资源工作区（阈值 760/960、分隔条/全宽/折叠/隐藏 inert 保活、移动 768 以下 absolute 全屏页与安全区、返回/已打开视图 BottomSheet/overlay history），移除旧资源栏/WindowLayer/ResourceDock 生产渲染；ConversationWorkspace 移除 ResourceDock、桌面新增折叠/全宽动作、移动顶栏胶囊新增“工作空间”按钮；新增 `resource-v321.css` 限定 `.res321-*`。验证：新增 4 个测试文件 23 项先失败后通过；全量 Web 145 文件 938 项通过；typecheck 通过；未改服务端/契约/依赖/冻结原型。**偏差（2026-12-22 独立验收后校正）**：未拆出计划中的 `ResourceHeader.tsx` / `ResourceMobileBar.tsx`（头部/移动栏内联于 `ResourceWorkspace.tsx`）；未实现“更多/关闭全部”批量关闭入口，`WindowCloseDialog` 仅保留组件与 store 测试（资源工作区没有触发入口）；独立验收发现头部“关闭当前文件”曾直接 `closeTab`，已改为脏稿走 `FileLifecycle` 保存/放弃/取消确认并在保存失败时保留 Tab 与草稿。

### RES-3 文件面板、文件树/编辑器/冲突关闭与传输（Review B）

- 状态：`done`（2026-12-22 工程完成；视觉 Review B 并入 RES-8 实看）
- 依赖：RES-2
- 目标：实现 `ResourceFilesPanel`：文件树与编辑器桌面并排、文件树可折叠/compact 浮层/移动列表-编辑子页、文件 Tab 条与窗口状态保持；完整保留文件树全部操作/上下文/拖放移动/粘贴/上传下载/监听/忽略项/快速打开/定位/分页/删除确认/发送聊天；保留 FileWindow 保存/冲突/重载/合并/关闭确认/失败/快捷键/隐藏；传输入口进文件页工具栏/状态区并实现传输子视图（列表/进度/覆盖/重试/取消/移除/清除完成），不持久化视图，切换/离开不取消传输；文件/传输视觉迁移到 V3.2.1 ds token 与 44px 移动触控，文案统一精简但不删必要状态/错误/安全提示。
- 交付物：`ResourceFilesPanel.tsx`、`FileTreePanel.tsx`/`DemoFileTreePanel.tsx`/`FileWindow.tsx`/`FileLifecycle.tsx`/`QuickOpenFiles.tsx`/`TransferWindow.tsx`/`open.ts` 视觉与入口改造、样式/测试、Review B 记录。
- 验收：文件树/编辑器/传输全部既有行为与失败路径测试/E2E 通过；移动文件列表→编辑/传输返回、脏稿关闭、冲突比较、保存失败保留、大文件不可编辑、BOM/CRLF、外部修改刷新、多客户端移动/重命名/删除/粘贴/拖放/上传下载；传输状态计数/进行中指示/冲突/重试/取消/移除/清除完成；隐藏/折叠/切 Tab 不丢草稿/不卸载树与监听/不取消传输；Monaco 隐藏后恢复尺寸；无旧浮窗关闭按钮依赖；Review B 实拍修正。
- 测试：先红后绿组件/单测（文件面板/传输/文件树视觉互斥更新）；`e2e-auth/files.spec.ts` 等入口更新；`e2e` demo 文件树/传输；定向 Web 测试 + typecheck/biome；Review B 截图。
- 回滚：单提交 revert 恢复旧资源栏文件树/浮窗文件与传输窗口接线；不清理草稿/传输 store。
- 提交边界：`feat(web): migrate files and transfers into resource workspace (RES-3)`。

**RES-3 执行记录（2026-12-22）**：实现 `ResourceFilesPanel`（桌面树/编辑器并排、treeVisible 隐藏保活、移动 tree/editor/transfers 子页、返回文件、传输状态卡与传输子视图）；`FileTreePanel`/`DemoFileTreePanel` 迁移 `.res321-tree-*` 视觉/数据属性、工具栏新增传输按钮与进行中徽标、打开文件回调；`FileWindow` 支持显式 active 可见性并迁移 ds token 工具条/冲突/底栏；`WindowTabs` 迁移为 `res321-window-*`（保留 Tab 语义/关闭终止/改名/溢出/预览/控制区）；`TransferWindow`/`TransferStatusBar` 迁移 ds token 新视觉并保留 testid/aria/计数/操作；`openTransferWindow` 打开文件页传输子视图不创建持久 Tab；`ResourceWorkspace` 文件激活同步 editor 子视图。等价更新 `FileTreePanel.test` 行/拖拽视觉断言为 `.res321-tree-row`/data 属性并新增传输按钮测试。验证：新增 ResourceFilesPanel 4 项；文件/传输/FileWindow/Diff/Workspace 测试 16 文件 129 项通过；全量 Web 938+ 项通过；typecheck/biome 通过。

### RES-4 Git 工作区：更改/历史、Diff Tabs 与响应式（Review C）

- 状态：`done`（2026-12-22 工程完成；视觉 Review C 并入 RES-8 实看）
- 依赖：RES-3
- 目标：实现 `ResourceGitPanel`：Git 主 Tab（非仓库隐藏/不轮询）、更改/历史分段保留挂载与 active 轮询优化、提交/暂存/取消暂存/放弃确认/分支切换与创建/刷新/推拉/错误映射；差异区域复用 git-diff Tab（同路径多版本、去重、消息/键盘/关闭）并提供宽列表+差异并排与窄/移动差异返回列表；`GitChangesPanel`/`GitChangeTree`/`GitHistoryPanel`/`GitHistoryList`/`DiffView` 视觉迁移到 ds token/触控/文案原则，保留全部业务语义与既有测试等价覆盖。
- 交付物：`ResourceGitPanel.tsx`、Git 组件/样式/测试、Review C 记录。
- 验收：Git 全部动作/审批锁冲突/错误/历史分页/合并标记/ref/文件展开/提交 Diff/工作区 Diff/分支/推拉保持；同路径两个提交/工作区并存且去重；宽并排/窄返回/移动无横向溢出；非仓库不请求 Git 且回落文件；切项目不串 Git 输入/错误/历史；提交输入框背景/按钮几何按新视觉调整并验证；Review C 实拍修正。
- 测试：先红后绿 `ResourceGitPanel`/Git 组件/历史/差异测试与互斥视觉断言更新；`e2e-auth/git.spec.ts` 更新并新增真实工作区 Tab/Diff 断言；定向 Web + typecheck/biome；Review C 截图。
- 回滚：单提交 revert 恢复旧资源栏 Git 分段/浮窗 Diff；不清理 Git 输入/仓库。
- 提交边界：`feat(web): migrate git workspace with diff tabs and responsive panes (RES-4)`。

**RES-4 执行记录（2026-12-22）**：新增 `ResourceGitPanel`（Git 视图 `更改/历史` segmented tabs 保持两面板挂载与 active 轮询、桌面列表+Diff 并排、移动列表↔差异返回更改/历史、无活动 Diff 回落列表）；`ResourceWorkspace` 在激活 git-diff 窗口时切到 `gitView="diff"`；`GitChangesPanel`/`GitChangeTree`/`GitHistoryPanel`/`GitHistoryList`/`DiffView` 迁移 ds token 与 `.res321-git-*`/`.res321-diff-*` 样式，保留全部 API/锁/错误/确认/分支/历史/多版本 Diff/键盘与 aria。等价更新 `GitHistoryList.test` 历史行视觉断言并新增 ResourceGitPanel 4 项；Git/Diff/Workspace 9 文件 59 项通过；typecheck/biome 通过。

### RES-5 终端工作区：Tab/租约/隐藏恢复与移动修饰键（Review D）

- 状态：`done`（2026-12-22 工程完成；视觉 Review D 并入 RES-8 实看）
- 依赖：RES-4
- 目标：实现 `ResourceTerminalPanel`：终端主 Tab 恢复/新建确认/重命名/关闭终止确认/终态核对/输入租约与菜单/队列/断线重连/输出缺口/退出状态；隐藏/折叠/窄对话/移动返回/路由/尺寸变化不终止 PTY，隐藏释放连接/租约保留 DOM，恢复补读并 fit；`WindowTabs`/`LiveTerminalView`/`TerminalPicker`/`TerminalWindow` 视觉与深色终端区迁移；移动/粗指针可点按修饰键/Ctrl 组合/方向键/复制/粘贴（经同一租约队列与禁用状态），保留焦点保护 `shouldFocusTerminalOnLease`。
- 交付物：`ResourceTerminalPanel.tsx`、终端相关组件/样式/测试、Review D 记录。
- 验收：多客户端观察/独占输入/交接/续期失败/过期/终止失败保留/另一客户端 ended/不重建资源/恢复最新运行终端/显式创建不重复；隐藏与返回 xterm DOM 保留、从游标补读、断开续租；移动快捷栏只在可输入态可用且不绕过租约；无终止请求来自隐藏/尺寸/Tab 切换/路由；Review D 实拍修正。
- 测试：先红后绿 `ResourceTerminalPanel`/隐藏可见性/移动键/焦点/关闭终止组件测试与旧 `Terminal*` 测试互斥断言更新；`e2e-auth/terminals.spec.ts`/`default-workspace`/`phase3-corrective` 终端部分更新并跑真实终端；定向 Web + typecheck/biome；Review D 截图。
- 回滚：单提交 revert 恢复旧浮窗终端与 `ResourceDock` 终端入口；不关闭/终止任何 PTY。
- 提交边界：`feat(web): migrate terminal workspace with hidden replay and mobile keys (RES-5)`。

**RES-5 执行记录（2026-12-22）**：新增 `ResourceTerminalPanel`（无终端视图时仅打开 `terminal:empty` 占位走恢复/新建确认不启动 PTY；有终端视图渲染 WindowTabs+TerminalWindow 并在隐藏时保持挂载、传递 visible=false 断开/恢复）；`LiveTerminalView` 增加深色 V3.2.1 样式、状态/错误横幅、移动/粗指针快捷栏 `TerminalQuickKeys`（Esc/Tab/Ctrl+C/D/L/方向键/复制/粘贴）经现有 onData 租约队列与 canInput 守卫；新增 `TerminalQuickKeys` 组件与测试，`TerminalPicker`/`DemoTerminalWindow` 迁移 ds token/深色样式；ResourcePanel 隐藏面板增加 inert/aria-hidden。保留输入租约/焦点保护/关闭终止/多客户端/回放逻辑与测试。验证：新增/更新 3 测试文件（TerminalQuickKeys、ResourceTerminalPanel、ResourceMobileTabs），终端相关 5 文件 27 项及 Workspace 测试通过；typecheck/biome 通过。

### RES-6 服务与预览工作区：真实进程、可预览列表、隔离预览（Review E）

- 状态：`done`（2026-12-22 工程完成；视觉 Review E 并入 RES-8 实看）
- 依赖：RES-5
- 目标：实现 `ResourceServicesPanel`（真实 `/api/processes` 列表/详情/日志/停止确认/失败刷新/预览/空错无项目；mock 快照服务；不新增启动/登记/PM2）与 `ResourcePreviewPanel`（可预览服务列表、浏览器 Tab 条、点击才 resolve 一次性 ticket、POST bootstrap 独立 iframe/sandbox/referrerPolicy、外部打开/刷新/错误映射、返回列表；隐藏不重复签票/不抢焦点/不泄露票据/授权；不任意 URL/同源降级）；`ServiceWindow`/`BrowserView`/`PreviewResultCard` 视觉迁移 ds token/移动 44px；保留 `ServiceWindow`/`BrowserView` 既有测试语义。
- 交付物：`ResourceServicesPanel.tsx`、`ResourcePreviewPanel.tsx`、`ServiceWindow.tsx`/`BrowserView.tsx`/`PreviewResultCard.tsx`/样式/测试、Review E 记录。
- 验收：服务列表/详情/PID/端口/命令/输出轮询/停止确认/失败提示/空错态/无项目状态正确且不伪造端口/地址；预览列表仅真实可预览目标、点击前不签票、隐藏/切 Tab 不重复请求、错误不泄露底层原文、iframe 独立来源与 ticket 仅在 POST 表单内、外部打开关闭 opener/清理、预览不可用/禁用稳定错误、不降级同源、不拼任意地址；关闭不停止源服务；Review E 实拍修正。
- 测试：先红后绿 `ResourceServicesPanel`/`ResourcePreviewPanel`/`BrowserView` 隐藏不重复签票/隔离测试；更新 `ServiceWindow.test`/`BrowserView.test`/`PreviewResultCard.test` 互斥断言；Mock E2E 服务/预览；真实 Server 服务/预览错误 E2E（含进程夹具）；定向 Web + typecheck/biome；Review E 截图。
- 回滚：单提交 revert 恢复旧 ServiceWindow/BrowserView 浮窗入口；不停止源服务、不清理服务/预览数据。
- 提交边界：`feat(web): migrate services and isolated preview into resource workspace (RES-6)`。

**RES-6 执行记录（2026-12-22）**：实现 `ResourceServicesPanel`（真实 `/api/processes` 列表/详情/日志轮询/停止确认/预览/空错无项目；inactive 停止轮询并保持详情状态）与 `ServiceWindow` 视觉迁移（停止失败保留详情、稳定中文错误并失效刷新进程与列表）；实现 `ResourcePreviewPanel`（可预览列表仅点击才开浏览器 Tab、已开浏览器 Tab/返回列表/隐藏保活、加载失败重试、无任意地址输入、不伪造地址/状态）、`BrowserView` 迁移（首次可见才 resolve 一次性 ticket，隐藏/切 Tab 不重复签票且清空隐藏 ticket 输入，POST bootstrap、独立来源 iframe/sandbox/referrerPolicy、外部打开关闭 opener/清理、稳定错误不回显底层原文、无同源降级）；`PreviewResultCard` 沿用 V3.2.1 ResultCard 语义并补互斥视觉断言；新增/更新 `ResourcePreviewPanel`、隔离测试、`BrowserView.hidden`、`ServiceWindow`、`BrowserView` 测试。验证：7 文件 28 项通过，typecheck/biome 通过。

### RES-7 旧入口清理、选择器等价迁移与真实业务 E2E（Review F）

- 状态：`done`（2026-12-22 工程完成；Review F 记录并入 `acceptance.md` 与本执行记录）
- 依赖：RES-6
- 目标：移除旧 `ProjectResourceSidebar`/`ResourceDock`/`WindowLayer`/`WindowFrame` 等无引用生产路径与死样式/死代码（保留 store/关闭确认等复用逻辑；阶段 6 未清扫项登记）；逐项迁移旧组件/E2E 互斥断言并记录等价覆盖；新增真实 Server 阶段 4 业务 E2E 覆盖桌面分栏/全宽/折叠/偏好持久化、文件编辑/冲突/关闭/传输、Git 提交/分支/历史 Diff、终端跨客户端/隐藏恢复/终止、服务/预览、移动全屏/已打开视图/快捷栏、跨项目隔离/设置连续性/认证清理/秘密扫描；使用隔离端口 3740/3741 与临时数据；完整跑三套 E2E 并记录偶发。
- 交付物：旧入口清理补丁、更新后的 `e2e`/`e2e-auth` 测试、新增 `e2e-auth/phase4-resources.spec.ts`、`feature-inventory.md` 等价覆盖更新、Review F 记录。
- 验收：无旧浮窗/Dock/旧资源栏生产引用；Mock E2E 全部通过；真实 Auth/Prod E2E 全部通过（隔离端口/临时目录，偶发复跑记录）；真实业务闭环覆盖成功/失败/权限/生命周期/跨作用域/移动/连续性/秘密扫描 0 命中；`pnpm check`/`pnpm build` 通过；不修改服务端/契约/依赖/冻结原型。
- 测试：三套 E2E（`LARNESS_E2E_WEB_PORT=3740 pnpm test:e2e`、`LARNESS_E2E_PORT=3741 LARNESS_E2E_PREVIEW_PORT=3740 pnpm test:e2e:auth`、同上 `pnpm test:e2e:prod`）、`pnpm check`、`pnpm build`；定向秘密扫描/og 校验。
- 回滚：清理/E2E 更新逐提交可回退；不清理用户数据/偏好；不触碰阶段 5 模块。
- 提交边界：`refactor(web): retire legacy resource windows and verify phase 4 flows (RES-7)`。

**RES-7 执行记录（2026-12-22）**：删除无生产引用的 `ProjectResourceSidebar`（及测试）、`resourceTabs.test`、`WindowLayer`（及测试）、`WindowFrame`、`WindowContent`、`useWindowTitle`、`ResourceDock`；新增 `components/resource/resourceGit.integration.test.tsx`，扩展 `ResourceWorkspace.test`（键盘主 Tab、隐藏面板 inert、持久化 git/preview/居中恢复）与 `mocks/fixtures`/死样式清理；修正居中新草稿工作空间露出、Composer 同 DOM 连续性/模型弹层裁切、提交 token 释放、叠加 overlay 返回、Git presence 待确认、mock 终端夹具等 Review F 发现；同步 `docs/contracts/resource-views.md` 与 `feature-inventory.md` 等价覆盖；更新 `e2e/demo/panel-resize/conversation-theme/new-chat` 与 `e2e-auth/{files,git,terminals,default-workspace,settings-navigation,m1,conversation-workspace,phase3-corrective}`，新增真实业务 `e2e-auth/phase4-resources.spec.ts`（桌面布局持久化/文件编辑/传输、真实进程服务与隔离预览、移动资源页/系统返回/快捷栏、跨项目隔离/设置连续性）；`scripts/e2e-server.ts` 增加 `process serve/hold` 夹具。Review F/G 收尾修正随本切片并入：768 窄面板主 Tab 容器查询图标化、文件树 scope 独立 sticky 行（sticky 工具栏几何保持）、移动 Git/终端/服务/文件 Tab 触控热区 ≥44px、预览错误态地址栏“预览不可用”、桌面 Git Diff 并排时列表保持读取、Composer 停止竞态（`timelineStore` pending 停止意图 + `SendLifecycle` 单测）、全量 Auth/Prod E2E 的 Passkey 夹具 afterEach 回收本测试新增凭据（避开 Chromium 64 条 `excludeCredentials` 上限）及视口 resize/空白点击时序迁移。验证：`pnpm check` 退出码 0（Web 151 文件/959 项、Agent 8/80+1 跳过、Server 229/1383+15 跳过）、`pnpm build` 退出码 0（server 四入口 + web production）、Mock E2E 27/27（16.3s）、Auth E2E 71/71（11.8m）、Prod E2E 71/71（6.3m）；未改服务端/接口契约/依赖/冻结原型/历史基线，未触碰阶段 5 模块；保持 `review` 不推送/合并/发布。

### RES-8 视觉全矩阵、前序回归、全量门禁、回退演练与验收材料（Review G）

- 状态：`review`（2026-12-22 工程完成，等待独立验收与人类确认；不自行正式收口）
- 依赖：RES-7
- 目标：建立 `scripts/visual-stage4.mjs` 与 gate/清单并采集 production build 全矩阵（9 视口×浅/深/系统主题、资源状态：分栏/窄/全宽/折叠/文件树/文件编辑/冲突/传输/Git 更改/历史/Diff/终端运行/退出/断线/服务/预览/错误/移动资源页/已打开视图/安全区/横屏/短视口；双哈希稳定、几何/触控/对比度/秘密扫描、冻结原型并排、阶段 1–3 代表回归）；实际查看并修正；全量门禁（含三套 E2E 隔离端口 3740/3741）、秘密扫描、回退演练；补齐 acceptance/契约/ROADMAP/STATUS 文档，记录所有验证结果/偶发/未验证项；完成后保持 `review` 等待独立验收。
- 交付物：视觉脚本/gate/单测/预期状态清单/精选基线、本地 `.artifacts/visual/157/` 证据、Review A–G 记录/acceptance、契约与状态文档、回退演练记录。
- 验收：完整视觉矩阵稳定/几何/触控/对比度/秘密 0 失败；实际逐张查看并记录修正；前序代表回归通过；`pnpm check`、`pnpm build`、三套 E2E 通过；回退演练通过；范围核查无服务端/契约/依赖/冻结原型/历史基线改动；未 push/合并/发布/改版本/进入阶段 6；保持 `review`。
- 测试：`node scripts/visual-stage4.mjs`、gate 单测、全量门禁、回退演练、秘密扫描。
- 提交边界：`test(web): complete phase 4 resources workspace acceptance (RES-8)`（后续独立验收/人类确认单独提交，不自行收口）。

**RES-8 执行记录（2026-12-22，工程完成；2026-12-23 独立验收 provenance 纠偏后状态仍 `review`）**：新增 `scripts/visual-stage4.mjs`、`scripts/visual-stage4-gate.mjs`、`scripts/visual-stage4-gate.test.mjs`（当前 13/13 gate 单测）、预期状态清单 `specs/157-web-resources/baselines/stage4-expected-states.json`（77 状态）与版本化精选基线 `specs/157-web-resources/baselines/stage4-v2/`（22 PNG + `manifest.json` + `README.md`；旧 `specs/157-web-resources/baselines/stage4/` 作为 v1 只读保留）。完整 production-build 视觉矩阵输出 `.artifacts/visual/157/`：77/77 状态双哈希稳定、0 几何/触控/对比度失败（71 项对比度）、9/9 冻结原型并排、阶段 1–3 代表回归通过（历史阶段 2 基线哈希完整 + 阶段 4 精选基线哈希完整）、秘密扫描 4 文本 + 86 PNG 元数据 0 命中；局部 `--only/--skip-composite` 只写 `.artifacts/visual/157-partial/`（不冒充完整通过），gate 单测验证明缺失/变更基线、非法/重复/遗漏状态、低对比度、触控不足、预览隔离问题必须失败。实际查看关键截图与并排图并修正 Review A–G 项（窄面板 Tab 截断、文件树 scope 布局、移动 44px 热区、预览错误地址栏、Git Diff 列表读取、Composer 停止/提交、视觉夹具确定性/隔离/脱敏）；连续两次捕获偶发首帧差异采用最多 3 次重试且仍要求两次连续一致，默认串行捕获并固定 Chromium 确定性绘制参数（`--deterministic-mode` 等）消除 SVG/文本抗锯齿偶发差异。全量门禁：`pnpm check` 退出码 0（末段 229 passed | 5 skipped 文件、1383 passed | 15 skipped 用例）、`pnpm build` 退出码 0（server 四入口 + web production）、Mock 27/27（16.3s）、Auth 71/71（11.8m）、Prod 71/71（6.3m）；`pnpm check:artifacts`/`git diff --check` 通过。回退演练在隔离 worktree 逆序 revert RES-8→RES-1，逐步 `write-tree` 与父提交精确一致，RES-8→RES-2 后等于 RES-1 `6f2d7ba4` 树，继续 revert RES-1 后精确等于阶段 3 基线 `e805f28a` 树；无未跟踪文件，服务端/历史基线/冻结原型零差异，未清理用户偏好/资源。范围核查确认未改服务端/接口契约/依赖/冻结原型/历史基线，未触碰阶段 5 模块；未 push/merge/release/version bump/tag/进入阶段 5–6；保持 `review` 等待独立验收。

**独立验收纠偏记录（2026-12-22，状态保持 `review`）**：
- 修复头部“关闭当前文件”直接 `closeTab`：改为脏稿设置 `FileLifecycle` `closeRequest`，走保存/放弃/取消，保存失败保留 Tab 与草稿；新增 `ResourceWorkspace.test` 组件用例与 `phase4-resources.spec.ts` 真实保存失败 E2E。
- 修复 AppShell 进入设置页隐藏根时资源面板仍 active：AppShell 传入 `visible = resourceVisible && !inManagement`，ResourceWorkspace 面板 `active` 同步受 `visible` 约束；终端隐藏断开 WS/释放租约并停止状态轮询（`LiveTerminalView` `refetchInterval` 随 `visible`），服务列表/详情/输出与预览列表轮询停用，预览清空隐藏 ticket 输入；修正 `phase3-corrective` S5 与阶段 4 相反的隐藏断言并补租约释放/轮询停止/返回恢复回归断言，新增 `WorkspaceContinuity` 设置隐藏组件回归。
- 修复服务面板切项目保留旧选中详情：`ServiceWindow` 按 `projectId + resourceId` 重建进程面板；新增 `ServiceWindow.test`、`ResourcePreviewPanel.test` 跨项目组件回归与 `phase4-resources.spec.ts` 跨项目服务/预览隔离 E2E。
- 修复移动端 Escape 直接 `closeMobileWorkspace` 遗留 history guard：AppShell 持有 `useOverlayHistory(mobileWorkspaceOpen, closeMobileWorkspace)` 并传给 ResourceWorkspace，Escape 走 dismiss；新增 `WorkspaceShell.test` 与移动 E2E Escape/guard 回归。
- 视觉基线 provenance 与版本化：新增 `baselines/stage4-v2/`（保留旧 `stage4/` 只读）；独立验收复验发现原 `e8fa474d` 采集为 dirty（`clean=false`、`statusSha256=8722c1b7…`，证据留存 `.artifacts/reports/157/pre-rerun-visual-manifest.json`），已于 2026-12-23 在当前干净 HEAD `7f074824` 完整重跑并更新 manifest/README provenance（`capturedAt=2026-12-23T00:56:00.745Z`、`clean=true`、`statusSha256=e3b0c442…` 空，22 张基线逐字节一致未覆盖）；`visual-stage4.mjs` 记录工作树状态并交叉校验本地证据，`visual-stage4-gate.mjs` 强制 `clean=true` 时 `statusSha256=sha256("")`、固定校验 22 个精选基线 ID 集合、校验 provenance 与 sourceCommit 祖先关系；gate 单测补正反例（13/13）。
- 门禁偶发：Web Vitest 显式 `pool: "forks"`、`maxWorkers: 2`、`execArgv: ["--max-old-space-size=4096"]` 控制 happy-dom 峰值内存；`m2-poc` `waitFor` 改为先检查条件再判 deadline，避免 worker 被调度饥饿跨过 deadline 时误报已到达事件，保留全部业务断言并新增 deadline 回归用例。
- 清理 `resourceWorkspaceStore` 无效 ternary 与未使用 `setMobileWorkspaceOpen`；同步记录未实现 `ResourceHeader`/`ResourceMobileBar`/批量关闭入口偏差与 A1–A8/R-1–R-14 真实映射（见 `acceptance.md`）。
