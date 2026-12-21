# 155 任务卡 · Web 重构阶段 2（导航、管理空间与设置）

[规格](spec.md) · [计划](plan.md) · [功能审计](feature-inventory.md) · [导航映射](navigation-mapping.md) · [视觉验收](visual-acceptance.md) · [验收](acceptance.md) · [路线图](../ROADMAP.md)

> 状态：**`review`**（2026-12-21 人类负责人授权完整阶段连续执行；NAV-1～NAV-9 已 `done`，NAV-10 工程验收与 Review D 执行者自检完成，保持 `review` 等待人类负责人最终签核）。每个任务独立验证/提交；Review A–C 为执行者自检并实际查看截图，Review D 汇总最终人工验收材料。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| NAV-1 | 功能审计、规格与视觉基线建立 | 154 done | `done` |
| NAV-2 | 应用导航与历史基础设施 | NAV-1 | `done` |
| NAV-3 | 管理空间骨架与响应式导航（Review A） | NAV-2 | `done` |
| NAV-4 | 设置首页与外观 | NAV-3 | `done` |
| NAV-5 | 当前登录、实例/主机与关于（Review B） | NAV-4 | `done` |
| NAV-6a | 模型与凭据列表、连接详情与响应式主从 | NAV-5 | `done` |
| NAV-6b | 模型连接新建、编辑与凭据管理 | NAV-6a | `done` |
| NAV-6c | 模型完整能力迁移与菜单联动 | NAV-6b | `done` |
| NAV-7 | 联网搜索设置 | NAV-6c | `done` |
| NAV-8 | 记忆与偏好及未保存保护（Review C） | NAV-7 | `done` |
| NAV-9 | 旧入口接管、清理与生命周期回归 | NAV-8 | `done` |
| NAV-10 | 全量工程/真实业务/视觉验收与最终材料（Review D） | NAV-9 | `review` |

## 任务卡

### NAV-1 功能审计、规格与视觉基线建立

- **状态**：`done`（2026-12-21）
- **目标**：完成仓库真实代码审计、功能迁移对照、导航映射、冻结原型/正式规范核对、阶段 2 规格/计划/任务与视觉验收方案；确认 154 阶段 1 收口并更新 STATUS/ROADMAP/索引；记录阶段 2 前旧页面/未迁移区域视觉基线与确定性测试数据方案。
- **交付物**：`specs/155-web-navigation-settings/{spec,plan,tasks,feature-inventory,navigation-mapping,visual-acceptance,acceptance}.md`；STATUS/ROADMAP/specs README 注册 155；阶段 1 收口提交 `32e0701` 记录；复用/记录 154 的 production build 旧基线 58 项与 C1/Auth 证据作为阶段 2 未迁移区域基线，声明阶段 2 允许变化区（顶栏/侧栏/设置入口/新页面）。
- **验收**：spec 含目标/非目标/Given-When-Then/接口与安全/失败路径/测试计划/授权记录；任务依赖无环；功能表覆盖现有模型/联网/记忆/外观/登录/主机/版本/Jobs/ServiceOps 全部真实操作；无新增 API/数据/依赖；冻结原型无改动。
- **测试计划**：文档链接/状态一致性检查；`git diff` 范围核查；阶段 1 收口文档核对。不包含业务实现。
- **提交边界**：`docs(web): establish phase 2 navigation and settings specification (NAV-1)`，不夹带 NAV-2+ 代码。

**NAV-1 执行记录（2026-12-21）**：阶段 1 以 `32e0701` 正式收口（154 status `done`/DS-8 `done`/人类确认记录/ROADMAP/STATUS 同步）。本任务新增 `specs/155-web-navigation-settings/{spec,plan,tasks,feature-inventory,navigation-mapping,visual-acceptance,acceptance}.md` 并注册 ROADMAP/README/STATUS；按真实源码审计 20+ 入口/组件与 4 个设置弹窗、TopBar/主题/主机/版本/Jobs/ServiceOps/侧栏/认证连续性，形成 25+ 功能迁移矩阵。视觉基线沿用 154 正式 production build 证据（baseline 106 张、最终 508 认证状态、旧页面/旧组件 58 项 0 像素、C1 54 状态）并明确阶段 2 允许变化区与未迁移区域；测试数据与自动化边界写入 visual-acceptance/spec。无业务代码、依赖、服务端、数据或冻结原型修改；仅文档提交。

### NAV-2 应用导航与历史基础设施

- **状态**：`done`（2026-12-21）
- **目标**：实现纯函数白名单路由解析/规范化/URL 构建、受限 history.state、push/replace/返回/来源辅助、未保存导航守卫基础、测试与现有入口兼容。
- **交付物**：`apps/web/src/navigation/{appRoute,historyState,useAppNavigation,AppLink,unsavedGuard}.ts(x)` 及测试；白名单 `view/section/connection/scope/project/memory`；规范化 replace；父级/来源/depth 返回规则；无 Router 测试环境安全退化 `AppLink`；不新增持久键；不改变认证/Query 层。
- **验收/测试**：合法/非法参数、未知参数、参数顺序、编码、ID 校验、实体无参数；`history.state` 无敏感字段；push/replace/depth/delta 计算；直接访问回退父级；不循环/不产生重复 push；AppLink 在 Router/无 Router 下渲染正确；`pnpm check` 相关测试通过。
- **失败路径**：非法参数不得抛错/打开其他实体；未知 `connection` 保留给页面显示错误；敏感/非法字段丢弃；导航辅助不得依赖裸 `history.back()` 作为唯一直达路径。
- **回滚**：纯前端新增模块/测试，单提交 revert 无数据影响。
- **提交边界**：`feat(web): add phase 2 route parsing and navigation history infrastructure (NAV-2)`。

**NAV-2 执行记录（2026-12-21）**：新增 `apps/web/src/navigation/{appRoute,historyState,useAppNavigation,AppLink,useOverlayHistory,unsavedGuard}.ts(x)` 与 3 个测试文件 23 项。实现白名单 `view/section/connection/scope/project/memory` 解析与规范化（未知/非法/越界参数安全丢弃/回退）、固定参数顺序 URL 构建、受限可校验 `__larnessNav`（origin/depth/parent 仅内部路径+短标签）与 `__larnessOverlay`、push/replace/depth/父级返回/工作区 `navigate(-(depth+1))` 返回、直达 fallback replace、不依赖裸 `history.back()`、`useNormalizedAppRoute` 规范化 replace、`AppLink` Router/无 Router 双形态与自动状态、覆盖层 system back 关闭且不改变页面 URL、未保存守卫登记/确认/旁路。测试：`pnpm --filter @larness/web test:file src/navigation` 23/23；`pnpm --filter @larness/web typecheck` 通过；`pnpm exec biome check apps/web/src/navigation` 通过（无逻辑/服务端/契约/依赖/原型变更）。首跑发现并修复测试角色选择器与 `replace` 可选布尔类型；无安全/行为断言删减。

### NAV-3 管理空间骨架与响应式导航（Review A）

- **状态**：`done`（2026-12-21，Review A 自检通过）
- **目标**：以独立管理外壳接管设置路由（占位根内容仅用于骨架验收，不提前实现设置业务）；桌面 232px 持久侧栏 + 唯一滚动区 + 移动无侧栏/内容页头；工作区隐藏保活（`hidden` + `inert` + `aria-hidden`）、焦点/快捷键隔离；管理快捷入口（外观/模型/联网/记忆/登录/关于/自动化兼容/运维兼容/退出确认）；容器宽度 899↔900 切换机制；兼容自动化和运维旧弹窗入口。
- **交付物**：`features/management/{ManagementPage,ManagementShell,ManagementSidebar,useContainerWidth,ManagementUi}.tsx`；`AppShell.tsx` 重组保持 `WorkspaceRuntime`/工作区 DOM 挂载；`ProjectSidebar` 增加设置入口/管理快捷去新路由（保留五入口名称与旧 Jobs/ServiceOps 弹窗）；`TopBar` 增加设置入口（主题/指标/版本迁移可在 NAV-4/5 完成，但不得隐藏仍必要的旧入口）；基础管理导航测试与 Review A 截图。
- **验收**：桌面侧栏同 DOM 跨路由切换、`aria-current="page"`、232px、标题 26/600 vs 移动 32/600/紧凑 17/22/600；工作区隐藏不可 Tab/快捷键/命中；返回工作区后原 DOM/订阅/终端/文件/输入不重建；管理内多层返回/直达/前进后退不循环；Jobs/ServiceOps 仍可打开真实旧弹窗；900px 断点 resize 不改历史；Review A 实际截图检查并记录。
- **测试计划**：导航渲染/侧栏持久性/aria-current/响应式断点/隐藏 inert+键盘/焦点归还/兼容弹窗触发/WorkspaceRuntime 不重挂载单测；Mock 或隔离浏览器截图 Review A（1440/1024/390/320 浅深，与原型设置外壳对照）。
- **回滚**：管理页独立模块与 Presentation 开关，单提交 revert 恢复旧布局；不清理用户偏好/不清空工作区。
- **提交边界**：`feat(web): add management space shell and unified navigation (NAV-3)`（含 Review A 证据）。

**NAV-3 执行记录（2026-12-21）**：新增 `features/management/{ManagementPage,ManagementShell,ManagementSidebar,ManagementUi}.tsx`、`useContainerWidth.ts`、`features/settings/SettingsRoot.tsx`（基础真实分组导航与外观当前值/退出确认；摘要/外观完整页在 NAV-4 补齐）；`AppShell.tsx` 保持 `WorkspaceRuntime` 不变，在 `WorkspacePresentation` 内并列工作区隐藏 wrapper（`hidden` + `inert` + `aria-hidden`、保留既有 `data-testid`/快捷键根）与管理页；`useNormalizedAppRoute` 接管参数规范化；`TopBar` 新增“设置”入口；`ProjectSidebar` 底部新增“设置”行（保留五入口与旧弹窗行为，旧设置入口迁移留至对应模块任务）。管理侧栏 232px、桌面持久 DOM/`aria-current="page"`、移动隐藏侧栏、`PageHeader` primary/responsive 标题规范、容器宽度 `ResizeObserver`（899↔900 切换 `isSplit` 且不写历史）、JobsDialog/ServiceOpsDialog 兼容弹窗入口、退出登录确认复用真实 `useLogout`。`PageHeader` 响应式页面与分节业务内容将在 NAV-4～NAV-8 替换占位。验证：`pnpm --filter @larness/web test:file src/features/management src/navigation src/components/layout/ProjectSidebar.test.tsx src/app/AppShell.baseline.test.tsx src/app/WorkspaceRuntime.test.tsx` 8 文件/57 项通过；typecheck/biome 通过；production mock build 截图 10 张（390/320/1024/1440 浅深，`overflow=0`、`errors=[]`），执行者实际查看并对照原型记录 `evidence/review-a.md`（发现激活侧栏图标白块并修复重拍）；隐藏工作区快捷键/焦点测试、容器断点测试、兼容入口/登出确认测试通过。未修改服务端/契约/依赖/冻结原型；真实设备未验证项保留发布前补验。

### NAV-4 设置首页与外观

- **状态**：`done`（2026-12-21）
- **目标**：正式设置首页分组（个性化/AI 与工具/实例/移动管理/退出）、真实摘要；外观桌面一级页面（三选项 radiogroup + 持久化）与移动 BottomSheet（焦点归还/Esc/关闭/返回）；TopBar 移除外观主题下拉并接入设置入口（旧 E2E 主题步骤更新并记录）；清理旧 `useSettingsStore` 使用范围评估。
- **交付物**：`features/settings/SettingsRoot.tsx`、`features/settings/appearance/AppearancePage.tsx`（或等价组件）、`ManagementSidebar` 接入真实分区路由、`TopBar` 迁移、测试与 Review A 复验截图。
- **验收/测试**：三主题切换仅写 `larness.theme`、`html[data-theme]`/Portal/Toast 继承；键盘可操作 radiogroup；移动 BottomSheet 初始焦点/焦点陷阱/Esc/遮罩关闭/焦点归还、返回关闭且无重复历史；设置首页真实外观摘要与模型/联网摘要加载态/错误态不伪造；退出确认调用真实 logout；旧主题菜单断言记录替换（主题/持久化断言保留）；无自定义主题能力。Review A 复验外观桌面/移动截图。
- **回滚**：删除/回退设置根/外观实现；`ThemeProvider` 未改，用户主题键保留。
- **提交边界**：`feat(web): migrate settings home and appearance with desktop/mobile themes (NAV-4)`。

**NAV-4 执行记录（2026-12-21）**：`SettingsRoot.tsx` 完成真实摘要：外观=`useTheme().theme`、模型=真实 credentials 数量与目录错误项（`model-credentials`/`model-catalog` 共享 Query，加载省略/失败“不可用”）、联网=真实活动连接与连接存在性（`useWebSearchSettings`，未配置/不可用/已配置）、当前登录=真实 session kind（Passkey/已登录，缺失不伪造）、关于=真实 bootstrap 版本（格式校验/未知）；`settingsHooks.ts` 提供版本/缓存读取；`modelQueries.ts` 建立后续复用 Query hooks（Mock 模式不请求）。新增 `appearance/AppearancePage.tsx`：桌面 `AppearancePage` 复用 `PageHeader responsive`/`SectionHeader`/`GroupedList`/`IconContainer` 与三主题原生 radio 语义（`role=radiogroup`、`aria-checked`、无障碍名称、键盘方向/Home/End 键、44px+ 行触控、focus-within 环，新增 `.ds-focus-ring-within` 最小工具类），只调用现有 `ThemeProvider`/`larness.theme`；移动 `<900px` 在设置首页上打开 `BottomSheet`（保留触发行、关闭/遮罩/Esc 归还焦点到“外观”行，浏览器/系统返回关闭 sheet 且不写额外历史，resize 仅切换呈现）。TopBar 移除外观主题下拉（保留设置入口、通知、会话状态；版本/指标留 NAV-5），旧 Mock E2E 主题步骤全部改为真实路径 设置→外观→选择→返回（`e2e/theme.ts`），保留原主题/持久化/布局断言；`e2e/demo.spec.ts` 点击外部的窗口最小化改点输入框（记录替换）。验证：`pnpm --filter @larness/web test:file src/features/settings/appearance src/features/management` 10 项通过；`typecheck`/biome 通过；`pnpm test:e2e -- conversation-theme.spec.ts demo.spec.ts new-chat.spec.ts` 28/28 通过；production mock build 截图 `evidence/review-b/{1440-appearance-light,dark,390-appearance-sheet-light,dark,320-appearance-sheet-light}.png`，实看：侧栏/标题/分组/行高 54/选中态/三主题与原型一致、无说明冗余、无溢出（320/390/1440 overflow=0）。初跑 Playwright 点击 `sr-only` radio 被覆盖层拦截，已将 radio 改为覆盖整行的透明命中输入（保留可见行内容/焦点环/原生可访问名称），重跑通过。

### NAV-5 当前登录、实例/主机与关于（Review B）

- **状态**：`done`（2026-12-21，Review B 自检通过）
- **目标**：当前登录页真实会话信息与退出；关于 Larness 页真实版本、主机/平台/架构、当前来源、服务状态、CPU/内存/磁盘/采样；迁移 TopBar 版本/主机指标/主机身份展示职责；移除旧 `HostMetricsIndicator` 在顶栏使用并保持/迁移其测试；Review B 截图自检。
- **交付物**：`features/settings/account/{LoginPage,AboutPage}.tsx` 与 hook/格式化工具；`TopBar.tsx` 清理版本/指标；相关测试更新（HostMetricsIndicator 测试迁移或保留于关于页组件）与 Review B 证据。
- **验收/测试**：会话字段仅展示非敏感值（无 csrfToken/clientSessionId 原始泄漏）；版本真实/未知状态；host 缺失安全回退；metrics 缺失显示—不显示 0 假值；服务状态准确；退出确认与真实清理流程（含失败 finally 清理）；设置首页“当前登录/关于”摘要真实；TopBar 不再有主题菜单/版本/指标，仍有设置/会话/通知入口；现有 `AppShell.baseline` 退出测试保留；Review B 实际查看设置首页/外观/登录/关于桌面+移动+深浅截图。
- **回滚**：页面层与 TopBar 展示替换可单提交回退；不触碰认证协议/接口。
- **提交边界**：`feat(web): add current login, instance and about settings pages (NAV-5)`（含 Review B 证据）。

**NAV-5 执行记录（2026-12-21）**：新增 `features/settings/account/{LoginPage,AboutPage}.tsx` 与测试。LoginPage 使用缓存 `session`（kind/createdAt/expiresAt/passkey backupEligible/backupState）、`useServerHost` 与 `window.location.host` 展示当前来源/登录方式/实例/签发/到期/备份状态，无数据时显示“—”，不渲染 csrfToken/clientSessionId/deviceId，退出经统一确认调用真实 `useLogout`；说明其他设备由本机 TUI 管理。AboutPage 展示真实版本（缓存 bootstrap 优先，测试可传 version；`0.0.0`/非法 → “版本未知”；均缺失 → “—”）、主机/系统（`formatServerHost`，缺失“—”）、当前来源、初始化、服务状态（metrics 成功/错误/连接中）与真实 CPU/内存/磁盘/采样；指标缺失显示“—”而非 0，>90% 用 danger token。TopBar 移除版本徽标、主机指标、外观按钮，仅保留品牌/会话状态/通知/设置入口；移除 `HostMetricsIndicator`、`useHostMetrics` 及旧测试并将其格式化/空样本/高占用断言迁移至 `AboutPage.test.tsx`；`ManagementPage` 接受 `version` 并接入 login/about。修正 Review B 发现：移动紧凑导航返回“设置”被截成“设…”（实测 clientWidth 25 vs scrollWidth 31）→ `PageHeader`/`CompactNavigation` 返回操作改为 `shrink-0`+原型 padding+`whitespace-nowrap`，补组件断言，实拍恢复完整文案。更新 `e2e-auth/m1.spec.ts` 版本测试从旧顶栏迁移至“设置→关于 Larness”（真实版本 + 缺版本“版本未知”断言保留）。验证：组件测试（login/about/management/appearance/PageHeader/CompactNavigation）通过；typecheck/`biome` 通过；Mock 主题 E2E 28/28；production mock build 截图 `evidence/review-b/` 9 张实看，320/390/1440 overflow=0、无 console/page errors；Review B 记录 `evidence/review-b.md`。真机未验证项保留发布前补验；未修改冻结原型/服务端/契约/依赖。

### NAV-6a 模型与凭据列表、连接详情与响应式主从

- **状态**：`done`（2026-12-21，只读列表/详情/主从骨架；写入能力在 NAV-6b/6c 接管）
- **目标**：模型/凭据 Query 数据层；列表（按 Key 分组、真实计数/同步/错误、空/加载/错、添加行）；详情路由渲染（`connection=<id>`/`new` 路由占位与无效实体错误）；宽容器 ≥900 主从/窄单列与返回；替换旧 `ModelSettingsDialog` 只有壳/列表/详情真实只读能力部分不提前做其余（新页面为完整交付分阶段提交，本任务先列表/详情骨架+数据读取与读取状态，实际编辑操作在 6b/6c 完成，但页面最终不得保留假按钮；若为提交边界需要可先实现真实只读详情与刷新/测试入口的基础）。
- **交付物**：`features/settings/models/modelQueries.ts`、`ModelsPage.tsx`、`ModelsList.tsx`、`ConnectionDetail.tsx` 基础、`ModelCapabilities` ds 样式重做、`ModelSettingsRow` ds 风格列表只读/展开框架；测试与 Review 截图（列表/详情/空/错误/加载）。
- **验收/测试**：真实 `listCredentials`/`listModelCatalog` 数据与错误（目录失败 Key 仍可读）；选中/路由/主从/窄返回/无效 id 错误；容器 899↔900 不丢失实体/不写历史；凭据仅掩码；搜索/模型空态；列表真实计数；无假数据/无旧弹窗并存。
- **回滚**：新增页面与新路由默认未挂载/或从管理页切换回到旧入口（若已切换则单提交回退恢复旧弹窗；需在本任务结束前不删除旧弹窗直到 6c 完整接管）。
- **提交边界**：`feat(web): add key-grouped model settings list and connection detail (NAV-6a)`。

**NAV-6a 执行记录（2026-12-21）**：`modelQueries.ts`（credentials/catalog/presets 复用 Query，catalog key 与 Composer 共享，Mock 模式不请求）、`modelHelpers.ts`、`ModelsPage.tsx`、`ModelsList.tsx`、`ConnectionDetail.tsx` 接管 `section=models`：按 Key 分组列表（真实模型计数/启用数/默认标记/同步失败/待刷新/目录不可用提示；空、加载、失败+重试、目录失败 Key 仍可选）；响应式容器：管理内容容器 ≥900px 列表与详情双栏、首次列表→详情 push、详情中切换 replace、列表选中 `aria-current` + `bg-ds-selected`，<900px 单列（列表→详情 `PageHeader detail` 22/28，返回父级；直达/失效实体返回列表）；`connection=<id>` 真实详情（掩码凭据、Provider、目录同步状态、问题 ErrorState、模型能力 `ModelCapabilities` ds token + Hint v321、默认/隐藏状态）；无效/不存在连接显示“找不到该连接”并可返回列表，不静默选择其他实体；`useAppNavigation` 路径规范化/父级返回。保持旧 `ModelSettingsDialog` 未删除至 6c；本任务未包含添加/编辑/测试/刷新/默认/显隐/覆盖写操作（下一任务起接管）。验证：`pnpm --filter @larness/web test:file src/features/settings/models src/features/management` 14 项通过（含 899↔900 容器断点、无效实体、目录失败、加载/重试/空、replace 选中）；typecheck/biome 通过；未修改服务端/契约/依赖/原型。

### NAV-6b 模型连接新建、编辑与凭据管理

- **状态**：`done`（2026-12-21）
- **目标**：添加连接独立页面（预设/平台/百炼 workspace/端点/窗口/名称/API Key/校验/防重复/保存后 replace+目录刷新与失败恢复）；详情内连接名称编辑、替换凭据、兼容端点/窗口、删除确认、目录刷新、测试连接/逐模型测试（真实 loading/失败/重试）；异步实体绑定与密钥清理；移动 BottomSheet/桌面弹窗与焦点归还。
- **交付物**：`AddConnectionPage.tsx`、`CredentialSheets.tsx`、完整 `ConnectionDetail.tsx` 操作与 mutation 状态；`ResponsiveOverlay`（或复用公共 Dialog/BottomSheet 组合）；测试与手机键盘/长表单验证。
- **验收/测试**：上述所有真实 API 调用参数、错误/冲突恢复、无明文/URL/storage、取消/关闭清空、A→B 迟到结果不覆盖、防重复提交、校验就地错误+聚焦、保存替换历史、删除回列表、失败保留；响应式弹层焦点陷阱/Esc/焦点归还；E2E/组件测试。
- **回滚**：单提交可回退到 6a 只读骨架；无后端变更。
- **提交边界**：`feat(web): migrate model connection create, edit and credential management (NAV-6b)`。

**NAV-6b 执行记录（2026-12-21）**：新增 `ResponsiveOverlay.tsx`（桌面 v321 Dialog/移动 BottomSheet 统一容器，使用 `useOverlayHistory` 让系统/浏览器先关闭弹层，Esc/关闭/取消归还焦点，卸载清理）与 `AddConnectionPage.tsx`：添加连接独立页面（窄屏 `PageHeader detail` / 宽容器右侧面板），读取真实 presets 平台（官方在前、兼容末尾）、同平台多预设下拉、百炼 workspaceId、兼容端点/上下文窗口、名称默认 `${provider} Key`、API Key 密码输入仅内存；字段级就地错误+聚焦、防重复提交、保存后清空密钥、乐观更新 creds cache 并 replace 到详情、随后真实目录刷新（含 opencode-go/kimi/bailian 公共目录参数）与失败 Toast/重试；保存失败保留输入供重试。`ConnectionDetail.tsx` 新增连接管理分组与操作：编辑连接名称（ResponsiveOverlay + revision + 真实 reload）、更换凭据（密码输入/掩码提示/取消或保存清空/不回填/revision/成功后刷新目录）、兼容端点与窗口（校验+保存后刷新）、删除连接（v321 危险确认、真实影响说明、失败保留实体+Toast、成功回列表）、刷新目录（loading/成功/失败/重试与缓存保留）、连接测试（默认/首个可选模型，绑定 credential+model，待机/测试中/成功/失败与失败恢复）；`useOverlayHistory` 用于删除确认；连接详情按 connection key 重挂载，A 迟到测试结果不覆盖 B（测试覆盖）。`ModelsPage` 接入 Toast 与 AddConnectionPage，空状态提供真实“添加连接”与目录失败重试。验证：`pnpm --filter @larness/web test:file src/features/settings/models src/features/management` 4 文件 25 项通过（新增 11 项覆盖添加/预设/兼容字段/workspace/重复提交/失败保留/目录保存失败重试/桌面弹窗与移动底部面板/改名/替换凭据脱敏与 URL/删除成功失败/刷新与测试 loading/失败/A→B 迟到隔离）；typecheck/biome 通过。未改服务端/契约/依赖/原型。

### NAV-6c 模型完整能力迁移与菜单联动

- **状态**：`done`（2026-12-21）
- **目标**：模型默认/显隐/能力覆盖/登记模型/移除覆盖/模型目录刷新全量能力；`ModelControl` 增加设置直达链接；Composer 共享 catalog 联动；旧 `ModelSettingsDialog` 及其独占测试/样式依赖移除（记录断言等价替换）；旧侧栏“模型与凭据”改导航新页；`settingsStore` 去引用/删除。
- **交付物**：`ModelCapabilitySheet`/`ModelRow` 完整操作、`ModelControl` 链接、ProjectSidebar 入口改导航、旧 dialog/测试清理、`settingsStore` 删除；完整测试与 E2E m1 更新。
- **验收/测试**：默认/显隐耦合、覆盖合并/移除、隐藏默认限制、测试进行中状态、搜索过滤、目录刷新后 Composer 菜单一致、无右键设备操作可达；旧 `ModelSettingsDialog` 无引用；旧测试等价覆盖记录；`pnpm check` 与相关 E2E 通过。
- **回滚**：单提交 revert 恢复旧弹窗/入口；用户数据/偏好不变。
- **提交边界**：`feat(web): complete model capabilities migration and remove legacy model dialog (NAV-6c)`。

**NAV-6c 执行记录（2026-12-21）**：`ConnectionDetail.tsx` 模型区接入 `ModelRow.tsx` 与 `CapabilityForm.tsx`：搜索过滤（label/ID，空结果反馈）、登记模型、详情打开能力覆盖（预填用户覆盖原值/合并保留 maxInputTokens、maxOutputTokens、outputModalities、streaming 等原字段；保存/移除覆盖/字段校验+聚焦/失败保留草稿）、设为默认（隐藏/不可选/非默认约束）、会话显示开关（真实 `setModelVisibility` 后重读目录；隐藏默认清除默认标记且禁止设为默认；重新显示后恢复可选）、逐模型测试调用（进行中/通过/失败恢复，绑定连接+模型）；连接间切换按 `key` 重挂载，同名模型 ID 绑定当前连接；目录刷新带 `includePublicDirectory: true` 并保留公共目录不可用提示。修复响应式切换导致详情重挂载/关闭弹层：`ModelsPage` 保持带 key 的列表/详情槽位，仅断点隐藏列表；`useOverlayHistory` 在 opening 阶段关闭也回收 guard 历史；`mountedRef`/`alive` 在 StrictMode effect 重跑时重置为 true。`ModelControl.tsx` 在空/错误列表提供“打开模型与凭据”SPA `AppLink`（关闭菜单并直达 `/?view=settings&section=models`）；共享 `model-catalog` Query 使刷新/显隐更新后 Composer 菜单一致（测试覆盖）。`ProjectSidebar.tsx` 旧“模型与凭据”入口改为导航新页面（移除 `ModelSettingsDialog` 挂载），联网/记忆弹窗暂以本地 state 保留至 NAV-7/8；删除 `stores/settingsStore.ts`。删除旧 `ModelSettingsDialog.tsx`、`ModelSettingsRow.tsx` 与 `ModelSettingsDialog.test.tsx`（等效覆盖：预设/兼容字段/密钥脱敏→`ModelConnectionActions.test.tsx`；默认/显隐/隐藏默认限制/能力覆盖/逐模型测试/搜索/目录刷新与 Composer 一致→`ModelCapabilityActions.test.tsx`；同名模型跨 Key 绑定、目录不可用仍显示 Key→`ModelsPage.test.tsx` 与 `ModelCapabilityActions.test.tsx`；旧嵌套弹窗 z-index 断言由单层 `ResponsiveOverlay` 桌面 Dialog/移动 BottomSheet 焦点/Esc/历史测试替代）。更新 `e2e-auth/m1.spec.ts` 模型设置流程到新页面（添加/目录同步/替换凭据移动 BottomSheet/删除确认/默认与显隐/Composer 模型菜单/密钥不泄漏），保留真实业务断言；已知 `e2e-auth/conversation.spec.ts` 仍用已迁移的旧“外观与主题”顶栏选择器，留 NAV-9 更新 E2E 选择器。验证：`pnpm check` 通过（Web 122 文件/779 项，Agent 8 文件/80+1 跳过，Server 229 通过/5 跳过文件、1383+15 跳过）；`pnpm --filter @larness/web test:file src/features/settings/models` 28 项通过（新增 NAV-6c 9 项）；`m1.spec.ts` 5/5 重跑通过；typecheck/biome 通过。未改服务端/契约/依赖/冻结原型。

### NAV-7 联网搜索设置

- **状态**：`done`（2026-12-21）
- **目标**：联网搜索新页面完整迁移：启用/停用/活动连接、连接新增/编辑/删除确认、测试 loading/成功/失败、配额校验/保存、Provider/区域/masked Key、Composer 联动；旧 `WebSearchSettingsDialog` 与独占测试清理并记录等价覆盖；ProjectSidebar 入口改导航；Loading/空/错误状态与移动弹层。
- **交付物**：`features/settings/webSearch/WebSearchPage.tsx`、sheets/helpers、测试、E2E web-search 扩展（真实 server）+旧 dialog 清理。
- **验收**：真实 API payload、删除 active 后行为、验证配额 0–50/整数/错误就地、测试结果绑定连接 id、密钥仅内存/脱敏、无旧弹窗并存、地球按钮联动；视觉检查与测试。
- **回滚**：单提交回收新页/恢复旧弹窗（若旧已删可 revert 本提交整体）。
- **提交边界**：`feat(web): migrate web search settings into management space (NAV-7)`。

**NAV-7 执行记录（2026-12-21）**：新增 `features/settings/webSearch/{WebSearchPage.tsx,webSearchHelpers.ts}` 并接入 `ManagementPage` 的 `section=web-search`：真实 `useWebSearchSettings`/`web-search-settings` Query 共享缓存；总览启用/停用 `Switch`（无连接禁用；开启写首个连接、关闭写 null，失败保持开关状态并 Toast）、按连接列表（Provider/区域/掩码 Key、当前状态、设为当前替换活动连接、编辑、测试、删除确认）、每轮配额摘要与响应式弹层（结果数 3/5/8/10、搜索/抓取 0–50 整数就地校验+聚焦、保存写回缓存并校验失败恢复）；连接新增/编辑使用 ResponsiveOverlay 桌面 Dialog/移动 BottomSheet（服务商新增可选/编辑锁定、GLM 区域、名称/API Key 校验、编辑留空不改 Key、取消清除密钥、保存清空、失败保留草稿、不泄漏明文/URL/storage）；测试按钮 `aria-busy` + 行内“测试中…” + 成功/失败 Toast（绑定目标连接 ID 与标签）；删除 v321 危险确认（`alertdialog` + 使用说明 + 失败保留实体 + 成功乐观清缓存/active 置空并刷新）；加载/失败重试/空态；`ProjectSidebar` “联网搜索”入口改为导航新页面，移除旧弹窗挂载；删除 `features/webSearch/WebSearchSettingsDialog.tsx`/测试（等效覆盖：旧添加/脱敏→`WebSearchPage.test` “adds a DeepSeek…”，旧操作/loading/删除→“reports its own identity”“shows test loading…”，旧编辑/配额→“creates a GLM…”“validates quota bounds…”；另增启用/停用与共享缓存探测、加载/错误重试、桌面 Dialog/移动 BottomSheet）。`scripts/e2e-server.ts` 测试夹具注入合成 `WebSearchService`；新增 `e2e-auth/web-search.spec.ts` 真实 server 流程（从侧栏进入、添加 Key、脱敏检查、测试连接、配额保存与刷新持久化、改名保留 Key 再测、设置首页摘要与返回、停用/启用、取消/确认删除及最终空态）。验证：`pnpm --filter @larness/web test:file src/features/settings/webSearch src/features/management src/components/layout/ProjectSidebar.test.tsx src/features/chat/Composer.test.tsx` 39 项通过（WebSearchPage 8 项）；`e2e-auth/web-search.spec.ts` 通过；`pnpm check` 通过（Web 122 文件/784 项，Agent 8 文件/80+1 跳过，Server 229 通过/5 跳过文件、1383+15 跳过）。未改服务端产品代码/契约/依赖/冻结原型。

### NAV-8 记忆与偏好及未保存保护（Review C）

- **状态**：`done`（2026-12-21，Review C 自检通过）
- **目标**：记忆与偏好完整页面：全局/项目作用域与项目选择、项目开关、预算、状态筛选、列表/详情/新建响应式路由、创建/编辑/保存/固定/审核/恢复/忘记确认、乐观并发错误、未保存离开确认、beforeunload、异步作用域/实体隔离、正文不进 URL；旧 `MemoryDialog` 与独占测试清理，项目右键“项目记忆…”直达并绑定项目；Review C 实际查看模型/联网/记忆截图。
- **交付物**：`features/settings/memory/{MemoryPage,MemoryDetail,...}.tsx`、`unsavedGuard` 集成/确认弹窗、测试、旧 dialog/测试移除、Review C 证据（桌面/移动/深浅/长文本/空/错误/成功）。
- **验收/测试**：全局/项目数据隔离与项目 ID 绑定；默认工作区项目记忆禁用/空；开关/预算/审核/恢复/忘记 API 参数与 expectedUpdatedAt；dirty 保护（返回/分区/作用域/实体/项目/关闭）+beforeunload；A→B 迟到响应隔离；URL 仅 ID；敏感正文不进 URL/日志；`MemoryPage.test` 等价覆盖原 MemoryDialog 测试。
- **回滚**：单提交 revert 恢复旧弹窗/入口（若旧已删整体回退到 NAV-7）；无数据迁移。
- **提交边界**：`feat(web): migrate memory and preferences with unsaved-change protection (NAV-8)`（含 Review C 证据）。

**NAV-8 执行记录（2026-12-21）**：新增 `features/settings/memory/{MemoryPage,MemoryDetail,MemoryCreate,memoryHelpers}.tsx/.ts` 并接入 `ManagementPage` 的 `section=memory`：URL 白名单作用域/项目/实体（`scope=global|project&project=<id>&memory=<id|new>`）；`listProjects`/`getProject`/`updateProject` + `memoryKeys` 查询；默认作用域优先当前非默认项目、无效 `scope=project`/项目回退全局并提示“未选择有效项目，当前显示跨项目偏好。”且不读写错误项目；真实预算条/计数、状态筛选 active/review/evicted、固定/待复核/状态/kind/key 列表行、空/加载/错/重试与 `MEMORY_DISABLED` 专门“项目记忆已停用”空态（禁用新建，重新启用后失效记忆查询恢复）；项目作用域“启用项目记忆/允许跨项目偏好”`Switch` 绑定 `updateProject` 并刷新 project/workspace/memory，失败保持旧值并 Toast。详情/新建桌面容器 ≥900 主从双栏、窄屏独立页（`PageHeader detail` 返回“记忆与偏好”）；详情元信息/状态/来源 Turn/使用/修订/置信度/更新与过期，标题/内容校验+聚焦、保存绑定 `expectedUpdatedAt`（原快照，冲突保留草稿并映射 `VERSION_CONFLICT` 等稳定错误文案）、取消回退、固定/取消固定、审核接受/拒绝、evicted 恢复、忘记确认（90 天抑制说明、`useOverlayHistory` 优先返回、失败保留实体、成功回列表）；新建保留项目 kind（fact/command/gotcha/decision）与全局固定 preference、key 3–80 小写规则校验、字段级错误+聚焦、失败保留字段、成功 replace 到新详情；异步写入按组件实体 key + mountedRef + 失效校验，A 迟到响应不污染 B（测试覆盖）。未保存保护：`registerLeaveGuard` + pending `ConfirmDialog`“放弃未保存的更改？”覆盖实体/作用域/项目/返回/侧栏/退出前导航，dirty 时 `beforeunload` 阻止；保存/取消/成功/失效清除 dirty；列表/详情带 key 槽位跨 899↔900 保留草稿。`ProjectSidebar` “记忆与偏好”入口与右键“项目记忆…”改为导航新页面（携带当前/目标项目与 scope），移除旧 `MemoryDialog` 挂载；删除 `MemoryDialog.tsx`/测试（等效覆盖记录见 `evidence/review-c.md`）。Review C 以真实 e2e Server 采集并逐张实看 23 张截图（模型/联网/记忆 1440/390、深浅、添加/配额/删除/创建/空/缺失/确认），修复宽屏项目选择器过宽与联网移动副标题悬空分隔符；新增 `e2e-auth/memory.spec.ts` 真实项目/全局记忆、项目开关停用恢复、保存、未保存放弃确认、新建与忘记流程。验证：`pnpm check` 通过（Web 122 文件/797 项，Agent 8 文件/80+1 跳过，Server 229 通过/5 跳过文件、1383+15 跳过）；`MemoryPage.test.tsx` 13 项、`e2e-auth/memory.spec.ts` 与 `e2e-auth/web-search.spec.ts` 通过。未改服务端产品代码/契约/依赖/冻结原型。

### NAV-9 旧入口接管、清理与生命周期回归

- **状态**：`done`（2026-12-21）
- **目标**：核对所有旧入口/旧弹窗/旧 store/旧 TopBar 职责是否清理完毕，无死代码/双实现；完善工作区↔设置连续性回归（运行中任务、草稿/附件、审批/问题、文件编辑/标签、终端/预览/服务、阅读位置、认证失效、临时网络、跨客户端变化）；移动抽屉新入口/系统返回/键盘焦点；响应式与未迁移区域视觉回归；三套 E2E 更新/新增（真实业务闭环 18 项）。
- **交付物**：清理补丁、`e2e-auth/settings.spec.ts`（或多个真实业务流程 spec）覆盖工作区连续性/导航历史/外观/模型/联网/记忆/登录关于；更新 mock/auth E2E 选择器并记录替换；`docs/architecture/ui-feedback.md`/契约如无变化不改；未迁移区域视觉基线回归证据；秘密扫描。
- **验收/测试**：无旧设置弹窗引用；全量 `pnpm check`/`pnpm build`；三套 E2E 通过（偶发失败复跑记录）；18 项真实闭环按可行边界覆盖；隐藏工作区焦点/快捷键；认证失效优先清理；未迁移区域 production build 基线（允许变化 mask 外 0 像素差异）；截图实际查看。
- **回滚**：入口替换/清理逐提交可回退；不清理用户偏好/不重放操作。
- **提交边界**：`refactor(web): retire legacy settings entry points and verify workspace continuity (NAV-9)`。

**NAV-9 执行记录（2026-12-21）**：清理 `ManagementPage` 遗留 `PendingSection` 占位及死导入，活动 `apps/web/src`/`e2e`/`e2e-auth`/`scripts` 无旧 `ModelSettingsDialog`/`WebSearchSettingsDialog`/`MemoryDialog`/`settingsStore`/`HostMetricsIndicator`/`useHostMetrics`/“外观与主题”/“正在迁移”引用；保留 Jobs/ServiceOps 兼容弹窗与 `AdminDialogShell`，未改 `ui-feedback.md`/契约/冻结原型。更新 `e2e-auth/conversation.spec.ts` 旧顶栏主题步骤为真实 `设置→外观→深色→返回`（复用 `e2e/theme.ts`，保留原主题/阅读位置/计划/响应式断言）；新增 `e2e-auth/settings-navigation.spec.ts` 4 项真实 Server 闭环（工作区草稿/附件/未保存文件草稿/标签/运行中任务跨设置保持与侧栏 DOM 持久；历史前进后退、直达与非法参数规范化、临时网络失败重试、当前登录/关于真实数据、外观刷新持久；移动抽屉入口、外观 BottomSheet 返回关闭与焦点归还、连接凭据覆层系统返回只关闭弹层；服务端注销后受保护设置请求 401 触发认证失效卸载私有管理并回 Passkey 登录）；修复 `useOverlayHistory` 在原生 `popstate` 快速返回时未关闭前景弹层的竞态并补 `navigation.test.tsx` 回归；E2E 巡检未发现需复跑的偶发失败。未迁移区域：扩展 `scripts/visual-auth.mjs` 增 `--stage2-regression`，production build 重采 154 基线 58 状态（42 旧工作区页面 +16 旧共享组件），允许变化遮罩（旧页面顶部 48px 全宽 +宽度≥768 时左侧 272px；共享组件无遮罩）外 `changed_pixels=0/max_channel_diff=0`，16 项旧共享组件整图 0 像素差；报告 `evidence/unmigrated-regression.{md,json}`，场景映射与清理/秘密扫描记录 `evidence/nav9-regression.md`。验证：`pnpm check` 通过（Web 122 文件/798 项；Agent 8 文件/80+1 跳过；Server 229 通过/5 跳过文件、1383+15 跳过）；`pnpm build` 通过；`pnpm test:e2e` 28/28、`pnpm test:e2e:auth` 34/34、`pnpm test:e2e:prod` 34/34 通过；秘密扫描 0 命中。未合并 `main`/未 push/未发布；真实设备/软键盘/系统返回手势仍按 Q13 留发布前补验。

### NAV-10 全量工程/真实业务/视觉验收与最终材料（Review D）

- **状态**：`review`（2026-12-21，工程验收完成，等待人类负责人签核）
- **目标**：完整阶段 2 验收：视口×主题矩阵（320/375/390/430/768/1024/1280/1440/1920，899↔900 外层与容器）、状态矩阵（列表/详情/添加/编辑/替换凭据/删除确认/联网/记忆/登录/关于/空/加载/错误/确认）、深浅/系统主题、横屏短视口/软键盘模拟/安全区模拟；冻结原型并排对照；Review A–D 汇总；全量自动化/构建/E2E 复跑；回退演练；秘密扫描；最终 acceptance 文档与证据索引；任务状态保持 review 等待人工签核。
- **交付物**：`scripts/visual-stage2.mjs`（或等价 Playwright 脚本）与 `specs/155-web-navigation-settings/evidence/` 截图/manifest/geometry/对照；`acceptance.md` 最终验收材料（命令/通过数/证据/原型对照/功能矩阵/连续性/风险/未验证项/阶段 3 条件）；tasks/ROADMAP/STATUS 快照；回退演练记录。
- **验收/测试**：所有阶段任务 done；`pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod` 实际运行并记录（失败/复跑/偶发如实）；视觉脚本两次哈希稳定、几何断言与对比度检查；实际打开查看关键截图；真实业务闭环证据；无越界修改/冻结原型未改/main 未合/push 未做/未发布；人工签核状态保持待确认。
- **提交边界**：`test(web): complete phase 2 visual and business acceptance (NAV-10)`；仅验收材料/证据/必要测试修正/状态文档，不新增功能。


**NAV-10 最终收尾修复记录（2026-12-21，状态保持 `review`）**：独立验收指出浏览器历史导航绕过未保存保护。根因是 `unsavedGuard` 仅覆盖应用内导航/`beforeunload`，BrowserRouter 原生 `popstate` 直接切换路由并清掉 `MemoryPage` dirty；修复为 `unsavedGuard` 统一拦截 `popstate`、按 `history.state.idx` 记录偏移并反向恢复取消/一次性执行确认，保持 same-URL 弹层优先，应用内历史遍历共用令牌；抽取 `LeaveGuardDialog`，`AddConnectionPage` 纳入同一 dirty 保护；认证失效/退出前 `clearLeaveGuardForAuthLoss()` 清除待确认并抑制 `beforeunload`；正文不入 URL/history/存储。新增 BrowserRouter 组件测试（记忆后退/前进/连续返回/保存/应用内/新建/弹层、AddConnection、认证清理）与真实 Playwright `page.goBack()`/`page.goForward()` E2E。验证：`pnpm check` 通过（Web 122 文件/810 项；Agent 8 文件/80+1 跳过；Server 229 文件/1383+15 跳过）、`pnpm build` 通过、`pnpm test:e2e` 28/28、`pnpm test:e2e:auth` 36/36、`pnpm test:e2e:prod` 36/36 通过；验收记录见 `acceptance.md`「阶段 2 最终收尾修复」。未合并 `main`/未推送/未发布。

**NAV-10 执行记录（2026-12-21，工程验收完成；状态 `review`，待人类签核）**：新增 `scripts/visual-stage2.mjs`（production build + 隔离真实 `e2e-server`/虚拟认证器；固定环境、双 SHA-256 采集、DOM 几何断言、alpha 合成对比度检查、并排拼图、秘密扫描；`--skip-build`/`--only`/`--scan-only`），在 `pnpm build` 后采集 313 状态：正式 9 视口×10 关键页面×深浅 180、工作区/抽屉 18、系统主题 8、外层 899↔900 与容器 1131↔1132 断点 8、横屏/短视口/软键盘/安全区 16、空/加载/错误/长文本/停用/缺失等 40、弹层与操作 43；313/313 两次哈希一致，0 几何失败，80/80 对比度检查通过（含安全区、弹层滚动、工作区隐藏属性），全量 evidence 10 文本/365 PNG 秘密扫描 0 命中。实际查看关键截图、7 组冻结原型并排图（`evidence/review-d/prototype-side-by-side/`）与修正复验；Review D 发现并修正 4 项：① `BottomSheet` 默认 `md:`（768px）提前切换居中弹窗 → 统一 `min-[900px]:` 并更新测试（768/844/899 恢复底部 26px 圆角 sheet+grabber）；② `PageHeader`/`CompactNavigation` 320px 固定列导致紧凑标题截断（84–99 > 52）→ 改 `grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)]`+`whitespace-nowrap` 并补断言；③ `AddConnectionPage` 端点/窗口/名称/API Key/工作空间字段补 `invalid` 并在测试断言；④ `Input`/`Textarea`/`FormSelect` 无效态 hover 被蓝色覆盖 → 补 `hover:border-ds-danger` 并更新测试。视觉采集稳定性修正：等待工作区 reconcile 后草稿、增加 loading/testing 延迟、稳定截图禁用动画/过渡、弹层溢出须可滚动、动态实体 ID 脱敏。最终门禁：`pnpm check` 退出码 0（Web 122 文件/798 项；Agent 8 文件/80+1 跳过；Server 229 文件/1383+15 跳过）；`pnpm build` 通过；`pnpm test:e2e` 28/28；`pnpm test:e2e:auth` 34/34；`pnpm test:e2e:prod` 首两跑 33/34（既有 `e2e-auth/files.spec.ts:115` 目录滚动时序偶发，非设置路径；auth dev 同用例通过），整包复跑 34/34。回退演练在隔离 worktree 逆序 revert 12 个阶段提交，逐步树等于父提交、最终等于阶段 1 收口 `32e0701`、无后端/契约/依赖/原型差异、主工作区未动并记录于 `acceptance.md`；`apps/server`/`packages/shared`/数据库/契约/依赖/冻结原型未改；未合并 `main`/未 push/未改版本/未打 tag/未发布；真实设备/软键盘/系统返回手势按 Q13 留发布前补验。证据索引与 18 场景覆盖见 `acceptance.md` 与 `evidence/review-d.md`。
