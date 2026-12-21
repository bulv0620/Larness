# 阶段 2 功能审计与迁移对照表（NAV-1）

> 审计基线：2026-12-21，分支 `refactor/web-ui`，HEAD `32e0701`（阶段 1 正式收口后）。按真实仓库代码/测试核对，不按原型臆测。路径除注明外相对 `apps/web/src`。新入口路径统一为根路径查询参数；`section` 取值见 [spec.md §5.1](spec.md#51-url-白名单)。

## 1. 入口与调用关系审计

| 现有组件/文件 | 当前职责 | 发现的问题/风险 | 阶段 2 处理 |
|---|---|---|---|
| `main.tsx` | `ThemeProvider → QueryClientProvider → TooltipProvider → BrowserRouter → App` | 无；Router 已就绪 | 复用，不新增 Router/状态库 |
| `app/App.tsx` | Mock 路由 `/`→`AppShell`；正式 `/`→`HomeRoute`，`/login`/`/pair`/`*` 回 `/` | 保持认证链 | 不改认证路径 |
| `features/auth/HomeRoute.tsx` | bootstrap/session 查询、访问提示、明确失效与临时失败区分、挂载 `WorkspaceHome`/`AuthScreen` | 必须继续在认证成功后才挂工作区 | 不改；设置页随 `WorkspaceHome` 卸载 |
| `app/AppShell.tsx` | `WorkspaceRuntime → WorkspacePresentation`；TopBar + 左侧项目栏 + Conversation + 资源栏 + WindowLayer + QuickOpen + 移动侧栏抽屉 | 无管理空间；顶层 `data-testid="workspace-home"` 与快捷键根耦合 | 保持 `WorkspaceRuntime` 不动；Presentation 内并列工作区隐藏 wrapper 与管理页；工作区用 `hidden/inert` 保留生命周期 |
| `app/WorkspaceRuntime.tsx` | 持有 `useSnapshot`、`useSessionEvents`、`TerminalScreenProvider`、`FileLifecycle`、工作区 reconcile | 管理页不得绕过/重建 | 原样保留，设置页位于其 children 内，切换不卸载 |
| `features/workspace/WorkspaceHome.tsx` | `useSessionMonitor()` + `AppShell` | 保持 | 不改 |
| `components/layout/TopBar.tsx` | 品牌/版本徽标、侧栏按钮、项目/状态、`HostMetricsIndicator`、外观主题下拉、通知菜单 | 顶栏职责过载；ADR-085 D4 要求外观/版本/指标迁出；无设置入口 | 移除版本徽标/主题下拉/主机指标；新增设置入口；保留会话标题/项目/状态/通知（通知列表现有待处理入口供阶段 3 重构） |
| `components/layout/HostMetricsIndicator.tsx`、`lib/useHostMetrics.ts` | 顶栏 CPU/RAM 指示；`GET /api/system/metrics` 4s 轮询 | 移至关于/实例信息 | 在关于页展示真实 CPU/内存/磁盘/采样时间；旧组件无引用后清理（测试迁移） |
| `components/layout/ProjectSidebar.tsx` | 项目/会话树、搜索/分页/拖拽排序/右键菜单；底部五 admin 按钮、宿主机身份、退出；承载 `ModelSettingsDialog`/`WebSearchSettingsDialog`/`MemoryDialog`/`JobsDialog`/`ServiceOpsDialog` 与 `ProjectDialog` 等 | 设置分散在多个弹窗与局部 state；`useSettingsStore` 仅承载联网弹窗 open；右键项目记忆直接弹窗 | 五按钮保留可访问名称：服务运维/自动化任务继续旧弹窗；记忆/联网/模型改为导航到新设置页；新增“设置”行；右键“项目记忆…”带 scope/project 导航；移除旧设置弹窗与 `settingsStore` |
| `stores/settingsStore.ts` | 仅 `webSearchOpen` 供侧栏开联网弹窗 | 迁移后无引用 | 删除（阶段 2 记录） |
| `app/ThemeProvider.tsx` | 唯一主题：`larness.theme`（light/dark/system）、系统监听、`html[data-theme]`/`colorScheme`、Portal 继承 | 桌面设置首页没有外观页；移动无 BottomSheet 外观 | 原样复用；新增桌面外观页/移动 BottomSheet 调用现有 `useTheme` |
| `stores/navigationStore.ts` | 持久 `larness.nav.v1`：项目/会话/草稿/尺寸/折叠/忽略文件等；移动侧栏开关 | 不得用设置路由/section 当工作区 key；不可把这些状态复制到新 store | 原样保留；设置路由不修改其 key，返回恢复现有选择 |
| `features/chat/ConversationWorkspace.tsx`、`Composer.tsx`、`useSessionEvents.ts`、`stores/composerStore.ts`、`stores/timelineStore.ts` | 对话、草稿、附件、时间线、WS 订阅、待审批/问答展示 | 隐藏工作区时快捷键/焦点不得生效；不得卸载 | 隐藏 wrapper `hidden+inert`；保留全部 DOM/状态；`canHandleInteractionTarget` 沿用 |
| `features/chat/ModelControl.tsx` | 会话模型两级菜单、思考选择；无 Key/目录失败文案 | 仅文案提示设置，缺少直达模型设置入口 | 保留全部选择/两级菜单/思考行为；在模型列表空/错误区提供“打开模型与凭据”应用内链接（新标签页安全属性不需要，SPA Link） |
| `features/files/*`、`windows/*`、`terminals/*`、`services/*`、`git/*`、`transfers/*` | 文件编辑/草稿/标签/终端预览/服务/Git | 阶段 2 不迁移；隐藏后须保持资源与状态 | 不修改业务/生命周期；仅保证隐藏容器不卸载，返回后现有 resize/订阅恢复 |
| `features/jobs/JobsDialog.tsx`、`features/serviceOps/ServiceOpsDialog.tsx` | 自动化/运维完整业务弹窗（列表/详情/表单/控制/日志/确认） | 属阶段 5 迁移，阶段 2 禁止提前完整重写 | 保留原实现与真实功能；工作区侧栏/设置首页管理组/管理侧栏均可打开，作为兼容入口；不新增假页面 |
| `components/common/AdminDialogShell.tsx` | 旧四个管理弹窗统一壳 | 旧模型/联网/记忆弹窗移除后可能仅剩兼容弹窗使用（Jobs/ServiceOps 仍用） | 保留（仍被 Jobs/ServiceOps 使用） |
| `features/models/ModelSettingsDialog.tsx`（1031 行）+ `ModelSettingsRow.tsx` + `ModelCapabilities.tsx` + `catalogView.ts` | 模型/凭据完整设置：Key 列表、目录、模型行操作、能力覆盖、添加/管理/删除 Key、目录刷新、默认/显隐/测试 | 与冻结列表/详情/移动底部面板不符；UI 旧样式 | 新 `ModelsPage` 等接管全部能力；`ModelSettingsRow`/`ModelCapabilities` 重做 ds 样式语义；旧 dialog 移除；`catalogView.ts` 复用 |
| `features/webSearch/WebSearchSettingsDialog.tsx`（560 行） | 搜索 Key 增改删/测试/活动设置/配额 | 同上 | 新 `WebSearchPage` 完整接管并支持启用/停用；旧 dialog 移除 |
| `features/memory/MemoryDialog.tsx`（595 行） | 全局/项目记忆：开关、预算、筛选、新增、编辑、保存、固定、审核、恢复、忘记 | 旧弹窗空间小；未保存切实体无保护；全局/项目作用域只在传入 projectId | 新 `MemoryPage` 完整接管，增加 scope/project/实体 URL 绑定与未保存保护；旧 dialog 移除 |
| `features/auth/useAuth.ts`、`useSessionMonitor.ts`、`AuthScreen.tsx`、`AuthViews.tsx` 等 | 认证/注册/配对/会话清理 | 阶段 1 已验收 | 不修改；退出登录仅在 UI 增加确认，复用 `useLogout` 原清理/跳转（不改存储/协议） |
| `lib/queries.ts`、`lib/workspaceApi.ts`、`lib/systemApi.ts`、`lib/useServerHost.ts`、`lib/useHostMetrics.ts`、`features/*/api.ts` | Query 与 API 契约层 | 新页面若各自建本地快照会重复；须复用 query key | 新增最小 Query hooks 复用现有 API/键：`model-credentials`/`model-presets` 与现有 `model-catalog`，`web-search-settings` 已有，memory/project keys 已有；写入后 invalidate/setQueryData |
| `packages/ui` 阶段 1 组件 | 公共视觉/交互 | 无管理页专用结构；`RadioGroup` 是原生控件样式，列表 radio 行需组合 | 优先复用 PageHeader/GroupedList/ListRow/Field/Input/Switch/Dialog/ConfirmDialog/BottomSheet/Toast/ErrorState/EmptyState/DropdownMenu/Hint；不新增第二套组件；必要组合放 `features/management` 复用 |

## 2. 正式功能迁移对照表

| 现有功能 | 旧入口 | 实际业务能力（代码/契约） | 新入口 | 新页面 | 依赖接口 | 权限/安全 | 自动化验证（计划/现有） | 迁移状态 |
|---|---|---|---|---|---|---|---|---|
| 设置首页/外观摘要 | 无（只有 TopBar 主题菜单） | 设置入口分散；主题实际值 `useTheme()` | 工作区 TopBar/侧栏设置按钮 → `/?view=settings`；侧栏各快捷入口直达分区 | 设置首页 | 无（本地/Query 摘要） | 登录后渲染 | `SettingsRoot.test` + E2E 导航 | 阶段 2 实施 |
| 外观偏好 | TopBar“外观与主题”下拉 | `ThemeProvider`：`larness.theme` = light/dark/system；监听系统、`data-theme`/`colorScheme`、Portal 继承 | 设置首页→外观（桌面 `section=appearance`；移动 BottomSheet）；桌面侧栏外观 | 外观页/移动 BottomSheet | 本地 `localStorage` 键 `larness.theme` | 无秘密；唯一主题机制 | `AppearancePage.test`、`ThemeProvider.test` 保留、Mock E2E 主题更新（记录替换） | 阶段 2 实施 |
| 当前登录/会话信息/退出 | 侧栏右下角登出图标（直接退出） | `GET /api/auth/session`：`kind=passkey`、`createdAt`、`expiresAt`、`passkey.backupEligible/backupState`；`POST /api/auth/logout` 清 Cookie/撤销会话 | 设置首页/侧栏“当前登录” | 当前登录页 | `/api/auth/session`（已有缓存数据）、`/api/auth/logout` | 只显示非敏感字段；不显示 CSRF/Token/Cookie；退出走 `useLogout` | `LoginPage.test`、`AppShell.baseline.test` 退出保留、E2E auth | 阶段 2 实施 |
| 实例/主机/服务状态/指标/版本 | TopBar 版本徽标 + `HostMetricsIndicator`；侧栏 host 身份 | `GET /api/system/host`（hostname/platform/arch）；`GET /api/system/metrics`（CPU/内存/磁盘/sampledAt，4s 刷新）；bootstrap `app.version`/`initialized`/`features`；当前 `window.location` 来源；`/api/system/storage` 存在但非必须 | 设置首页/侧栏“关于 Larness” | 关于 Larness 页 | `/api/system/host`、`/api/system/metrics`、bootstrap | 已认证后读取；主机名不进入日志/URL；缺失显示未知/— | `AboutPage.test`、`HostMetricsIndicator` 相关迁移、E2E 版本直查 | 阶段 2 实施（旧顶栏项移除） |
| 模型 Key 列表/分组/计数/目录状态 | 侧栏“模型与凭据”→`ModelSettingsDialog` 左列 | `GET /api/credentials`；`GET /api/models/catalog`（groups 含 syncedAt/stale/lastRefreshError/directoryStatus）；Key 失败仍可选择 | `/?view=settings&section=models`（含侧栏/TopBar设置后进入） | 模型与凭据列表 | `/api/credentials`、`/api/models/catalog` | 已认证；不显示 secretRef/明文，仅 masked | `ModelsPage.test`、E2E m1 更新 | 阶段 2 实施 |
| 模型连接详情/主从 | `ModelSettingsDialog` 右侧面板 | 选中 Key 的模型分组、目录同步、计数、默认、模型行、搜索、测试结果 | `section=models&connection=<id>`（宽屏主从，窄屏独立页） | 连接详情 | 同上 + `/api/models/catalog/visibility`、`/default`、`/overrides`、`/refresh`、`/credentials/:id/test` | 同上 | `ConnectionDetail.test`、E2E 模型流 | 阶段 2 实施 |
| 添加连接（Provider/预设/百炼 workspace/兼容端点+窗口/名称/API Key） | 弹窗“添加 Key” | `GET /api/models/presets`（含 fields）、`POST /api/credentials`（按 preset/provider/endpoint/contextWindow/workspaceId/apiKey）；保存后 `refreshModelCatalog`（公共目录参数保持 opencode-go/kimi/bailian） | `section=models&connection=new`（宽屏右侧/窄屏独立页） | 添加连接 | `/api/models/presets`、`POST /api/credentials`、`POST /api/models/catalog/refresh` | 写请求认证+CSRF+Origin；API Key 密码输入、仅内存、离开清空；提交防重复 | `AddConnection.test`、E2E m1 添加/目录失败 | 阶段 2 实施 |
| 编辑连接名称/替换凭据/兼容端点与窗口 | 弹窗“管理 Key” | `PATCH /api/credentials/:id`：`label`、`apiKey`、`endpoint`、`contextWindow`、`revision`；替换 Key 成功后刷新目录 | 连接详情“连接管理”操作→移动 BottomSheet/桌面弹窗 | 连接详情内弹层 | `PATCH /api/credentials/:id`、`POST /catalog/refresh` | CSRF；输入密码类型、关闭/取消清空、不回填；revision 冲突错误保留 | `ConnectionDetail.test`、E2E m1 管理 Key/脱敏 | 阶段 2 实施 |
| 删除连接 | “管理 Key/删除 Key”+确认 | `DELETE /api/credentials/:id`；确认说明不可撤销与模型消失 | 连接详情“删除连接” | 确认弹窗 | `DELETE /api/credentials/:id` | 危险确认；失败保留并 Toast | 组件测试 + E2E | 阶段 2 实施 |
| 模型目录刷新 | Key 详情“刷新目录” | `POST /api/models/catalog/refresh`（可选 credentialProfileId/includePublicDirectory）；失败保留缓存与错误状态 | 连接详情刷新按钮 | 连接详情 | 同上 | CSRF；错误码→稳定文案 | 组件测试 + E2E | 阶段 2 实施 |
| 模型能力展示 | 模型行 `ModelCapabilities` + tooltip | 输入模态（截图）、工具、思考档位、上下文窗口短值；来源未知/用户覆盖区分 | 模型行（ds 样式） | 连接详情模型区 | 目录数据 | 无秘密 | 组件测试 | 阶段 2 实施（样式重做） |
| 模型显隐 | 模型行眼睛图标（`aria-pressed`）或“在会话中显示”按钮 | `PATCH /api/models/catalog/visibility`；隐藏默认模型清除默认；隐藏模型不可设默认但仍可详情 | 模型行独立可见性开关 | 连接详情模型区 | `/api/models/catalog/visibility` | CSRF；目标绑定 credentialProfileId+modelId | 组件测试、E2E 更新 switch 断言 | 阶段 2 实施 |
| 设为默认 | 展开模型行“设为默认” | `PUT /api/models/default`（不传 thinking 时默认）；隐藏/未声明窗口模型禁用 | 模型行展开操作 | 连接详情模型区 | `/api/models/default` | CSRF | 组件测试、E2E | 阶段 2 实施 |
| 测试调用/连通性 | 展开模型行“测试调用”+ 进行中/成功 | `POST /api/credentials/:id/test` body `{model}`；进行中 `aria-busy`，失败可重试；仅可选模型 | 模型行展开“测试调用”+连接详情“测试连接”（首/默认模型） | 连接详情模型区 | `/api/credentials/:id/test` | CSRF；测试使用隔离合成响应，不调用真实付费模型 | 组件测试、E2E（隔离 server/fake provider） | 阶段 2 实施 |
| 模型能力覆盖/登记模型/移除覆盖 | 展开模型行“详情”→模型能力弹窗/“登记模型” | `PUT/DELETE /api/models/catalog/overrides`：modelId、contextWindow、tools、inputModalities、thinking（含 sources 合并原覆盖） | 模型行“详情”/“登记模型”→弹层 | 连接详情内响应式弹层 | `/api/models/catalog/overrides` | CSRF；字段校验/最小字段禁用保存 | 组件测试 | 阶段 2 实施 |
| 目录下模型搜索 | Key 详情搜索框 | 客户端按 label/id 过滤当前 Key 模型（`query`）；空结果提示 | 模型区搜索输入 | 连接详情模型区 | 无 | 无 | 组件测试 | 阶段 2 实施 |
| 会话模型菜单联动 | Composer `ModelControl` 两级模型/思考菜单 | 菜单数据来自 `useModelCatalog` 共享 Query key；选模型/思考保存会话或草稿；空/错状态提示 | 保留菜单+新增“打开模型与凭据”直达链接 | 工作区 Composer（不改整体） | 既有 `/api/models/catalog`、`PATCH /api/sessions/:id` | 既有会话权限/草稿隔离 | `Composer.test`/`SessionModel.test` 保留+新链接测试 | 阶段 2 实施（入口关联） |
| 联网搜索启用/停用/活动 Key | 侧栏“联网搜索”→`WebSearchSettingsDialog` 列表按钮“设为当前” | `GET/PUT /api/web-search/settings`；`activeConnectionId` 可空；会话内 `webSearchEnabled` 仅当活动连接存在；Composer 地球按钮 `useWebSearchSettings` | `section=web-search` 顶部开关+连接列表 | 联网搜索页 | `/api/web-search/settings` | CSRF；不混用模型 Key/会话开关 | `WebSearchPage.test`、E2E web-search 扩展 | 阶段 2 实施 |
| 搜索 Key 增改删/测试/凭证脱敏 | 联网弹窗添加/编辑/核对/删除/测试按钮 | `POST/PATCH/DELETE /api/web-search/connections`、`POST /.../:id/test`；`maskedKey`；provider deepseek/glm；region cn/global（GLM）；更新时 key 可选；测试返回 `{ok,latencyMs,resultCount}`；删除影响说明 | 联网页操作菜单→添加/编辑弹层、测试 loading/Toast、删除确认 | 联网搜索页内弹层 | 上述接口 | 密码输入/仅在内存；测试错误统一脱敏；危险确认 | `WebSearchPage.test` | 阶段 2 实施 |
| 联网配额 | 联网弹窗“每轮配额” | `GET/PUT /api/web-search/settings`：maxResults 1–10（选项 3/5/8/10）、maxSearchesPerTurn 0–50、maxFetchesPerTurn 0–50 | 联网页配额行→配置弹层 | 联网搜索页内弹层 | 同上 | CSRF；数值范围就地校验 | `WebSearchPage.test` | 阶段 2 实施 |
| 记忆全局/项目作用域与开关 | 侧栏“记忆与偏好”/项目右键“项目记忆…”→`MemoryDialog` | `GET /api/projects/:id` settings.memory（enabled/globalEnabled）、`PATCH /api/projects/:id`；项目记忆 `/api/projects/:id/memories*`；全局 `/api/memories/global*` | `section=memory&scope=...&project=...`（右键入口带项目） | 记忆与偏好 | 现有 memory/project API | 认证；作用域/项目 ID 绑定；默认工作区无项目记忆（MEMORY_SCOPE_FORBIDDEN） | `MemoryPage.test` | 阶段 2 实施 |
| 记忆列表/预算/筛选 | 弹窗左列/顶部预算 | 列表 `list*Memories({status,limit:200})`、budget（active/total bytes/counts/limits）；状态 active/review/evicted；条目 title/pinned/status/kind/key/stale | 记忆页列表+预算 | 记忆与偏好 | 上述列表 API | 认证 | 组件测试 | 阶段 2 实施 |
| 记忆创建/编辑/保存/固定/审核/恢复/忘记 | 弹窗右列表单及按钮 | `create*Memory`、`update*Memory`（expectedUpdatedAt/revision 乐观校验）、`restore*Memory`、`forget*Memory(expectedUpdatedAt)`、review accept/reject；保存/失败原地保留与错误 Toast | 记忆详情/新建（窄屏独立页、桌面双栏） | 记忆详情/新建 | 上述 API | 绑定 memory.id 与 scope/project；正文不进 URL；忘记确认；未保存保护 | `MemoryPage.test`、guard 测试 | 阶段 2 实施 |
| 自动化任务（完整功能） | 侧栏“自动化任务”/设置首页管理组/新侧栏 | `JobsDialog` 现有完整业务：列表/详情/新建/编辑/暂停/运行/取消/删除/运行历史/项目与模型/策略/时区/校验/分页 | 保留旧入口；设置首页“自动化”与桌面侧栏触发兼容弹窗 | 阶段 5 页面（本阶段不改） | `/api/jobs*` 既有 | 既有认证/确认/校验/审计 | 既有 `JobsDialog.test` + `e2e-auth/jobs.spec` 保留 | 阶段 2 仅加兼容入口；阶段 5 迁移 |
| 运维（PM2 正式服务） | 侧栏“服务运维”/设置首页管理组/新侧栏 | `ServiceOpsDialog`：正式服务列表/详情/部署记录/登记日志/手动启停重启/确认/回到项目会话/PM2 命令；`GET /api/service-ops/services`、`.../deployments`、`.../logs`、`POST .../control` | 同上兼容入口 | 阶段 5 页面（本阶段不改） | 上述 API | 既有认证+CSRF+领域/确认/审计限制 | 既有 `ServiceOpsDialog.test` + `e2e-auth/service-ops.spec` 保留 | 阶段 2 仅加兼容入口；阶段 5 迁移 |
| 项目/会话管理 | 侧栏/右键/`ProjectDialog`/`Rename*Dialog` | 新增项目（本机目录选择）、重命名、归档会话、移除项目、排序、搜索/分页、草稿会话 | 保持原入口与行为 | 工作区侧栏/既有弹窗 | `/api/projects*`、`/api/sessions*`、`/api/fs/directories` | 既有本地目录限制/确认/认证 | 既有 `ProjectSidebar.test`/E2E 保留（测试包裹 Router 后） | 保留，入口本地化调整 |
| 待处理通知/审批/问答 | TopBar 铃铛下拉 | 时间线待审批/待回答计数与列表展示 | 保留在 TopBar（阶段 3 再迁移至导航） | 阶段 3 页面 | 既有 timeline/WS | 既有 | 既有测试/E2E | 保留 |
| 认证/注册/配对/访问提示 | `/` 未登录 `AuthScreen`/`AccessNotice` | 阶段 1 完整流程 | 不改 | 认证页 | 既有认证 API | 阶段 1 已验收安全边界 | 154 全量证据、现有 E2E | 保留不变 |

## 3. 容易遗漏的真实行为核对

1. **目录失败仍可用**：Key 列表可读、选中 Key 可显示“目录不可用”、刷新按钮可重试；保存 Key 成功但目录同步失败不丢 Key；添加 Key 失败不触发目录刷新。
2. **默认/显隐耦合**：隐藏默认模型清除默认标记；隐藏模型展开后“设为默认”禁用；“测试调用/详情”可用；重新显示需手动设默认（保留原行为）。
3. **能力覆盖 sources 合并**：编辑已有模型仅以用户覆盖字段为原始值；保存保留原有用户覆盖字段并叠加新字段；移除覆盖调用 DELETE。
4. **联网作用域**：模型 Key 与搜索 Key 完全独立；会话级 `webSearchEnabled` 只影响该会话下一轮，且要求活动搜索连接存在；不在设置页另建全局启用字段。
5. **记忆乐观并发**：更新/固定/审核/忘记都带 `expectedUpdatedAt`；409/错误保留当前输入并反馈；恢复 evicted 条目；review 接受/拒绝；忘记后 90 天抑制说明。
6. **退出清理**：`useLogout` 调 `/api/auth/logout` 后清 CSRF/Query 缓存并 `window.location.replace("/")`；确认弹窗不得跳过清理或吞错误（现有实现 finally 清理）。
7. **认证失效优先**：设置页请求若收到明确 `UNAUTHENTICATED`/来源失效，`apiFetch` 事件→`useAuth`/`useSessionMonitor` 清理→`HomeRoute` 卸载 `WorkspaceHome`，管理页不能自行保留缓存/继续展示。
8. **无右键等价入口**：模型操作全部可见/键盘可达，无右键菜单；侧栏右键功能保留，移动同功能经可点击操作/菜单提供。
9. **旧入口权限**：五个底部按钮 aria-label 与短标签保持原测试可读；服务运维/自动化仍真实打开；不提前更改其业务弹窗或服务端调用语义。
10. **回归边界**：`AdminDialogShell` 仍被 Jobs/ServiceOps 使用，不删除；`ThemeProvider`/`useAuth`/`api.ts`/`queries.ts` 既有行为保持；不因 UI 迁移关闭 `useSessionMonitor` 或 WS。

## 4. 审计结论

- 所有设置类真实能力均有明确新页面/弹层承接；无必须删除的业务能力；自动化/运维保留旧功能并加兼容入口，明确排除在阶段 2 完整迁移之外。
- 主要风险：模型与记忆数据/异步实体隔离、隐藏工作区保活与焦点隔离、移动端长表单/底部面板、旧测试断言替换、认证失效后卸载顺序、真实设备未验证项。
- 数据/契约：不需要新增服务端接口或数据结构；所有页面调用既有 API/Query key。
