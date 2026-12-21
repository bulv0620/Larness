# 155 验收记录 · Web 重构阶段 2

> 历史记录中的提交号和证据路径对应验收当时的版本。批量截图与 JSON 已改为本地生成，见 [验收产物](../README.md#验收产物)。本阶段的新输出位于 `.artifacts/visual/155/`。

- 日期：2026-12-21（已验收）
- 分支：`refactor/web-ui`
- 前置：`32e0701` 阶段 1 正式收口；ADR-085 D1–D4；V3.2.1 冻结原型未修改。
- 规格：[spec.md](spec.md) · 计划：[plan.md](plan.md) · 任务：[tasks.md](tasks.md) · 审计：[feature-inventory.md](feature-inventory.md) · 导航：[navigation-mapping.md](navigation-mapping.md) · 视觉：[visual-acceptance.md](visual-acceptance.md)

## 进度

- NAV-1：`done`（2026-12-21，规格/审计/导航映射/视觉方案建立；提交 `docs(web): establish phase 2 navigation and settings specification (NAV-1)`）。
- NAV-2：`done`（2026-12-21，路由解析/历史/返回/覆盖层/守卫基础；测试 23/23；提交 `feat(web): add phase 2 route parsing and navigation history infrastructure (NAV-2)`）。
- NAV-3：`done`（2026-12-21，管理外壳/持久侧栏/工作区隐藏保活/响应式/兼容入口；57 项相关测试通过；Review A 截图 10 张已实看并修复激活图标白块，记录 `evidence/review-a.md`；提交 `feat(web): add management space shell and unified navigation (NAV-3)`）。
- NAV-4：`done`（2026-12-21，设置首页真实摘要/外观桌面页与移动 BottomSheet/TopBar 主题迁移；10 项组件测试 + 28 项 Mock E2E 通过；5 张外观截图实看；提交 `feat(web): migrate settings home and appearance with desktop/mobile themes (NAV-4)`）。
- NAV-5：`done`（2026-12-21，当前登录/关于真实数据、TopBar 版本/指标/主题迁移、HostMetricsIndicator 测试等价迁移、移动返回截断修复；Review B 截图 9 张实看；提交 `feat(web): add current login, instance and about settings pages (NAV-5)`）。
- NAV-6a：`done`（2026-12-21，模型 Query/按 Key 列表/只读连接详情/899↔900 主从/无效实体/目录失败降级；14 项测试；提交 `feat(web): add key-grouped model settings list and connection detail (NAV-6a)`）。
- NAV-6b：`done`（2026-12-21，添加连接独立页/ResponsiveOverlay/改名/替换凭据/兼容端点/删除/刷新/测试连接/A→B 隔离；新增 11 项测试；提交 `feat(web): migrate model connection create, edit and credential management (NAV-6b)`）。
- NAV-6c：`done`（2026-12-21，模型默认/显隐/能力覆盖/登记/移除/逐模型测试/搜索、Composer 模型菜单共享目录与直达链接、旧侧栏模型入口导航、删除旧 `ModelSettingsDialog`/`ModelSettingsRow`/`settingsStore`、更新 `e2e-auth/m1.spec.ts`；`pnpm check` 全通过（Web 122 文件/779 项）、模型测试 28 项、`m1.spec.ts` 5/5；修复断点切换重挂载弹层状态丢失、overlay opening 关闭残留历史、StrictMode mountedRef；提交 `feat(web): complete model capabilities migration and remove legacy model dialog (NAV-6c)`）。
- NAV-7：`done`（2026-12-21，联网搜索页面接入管理空间/启用停用/活动连接/增改删确认/测试/配额校验/脱敏与共享缓存/加载错误空态/响应式弹层；删除旧 `WebSearchSettingsDialog` 及测试并记录等价覆盖；侧栏入口改导航；新增真实 server `e2e-auth/web-search.spec.ts`；WebSearchPage 8 项与相关 39 项测试、真实 E2E 通过；`pnpm check` 通过（Web 122 文件/784 项）；提交 `feat(web): migrate web search settings into management space (NAV-7)`）。
- NAV-8：`done`（2026-12-21，记忆与偏好作用域/项目绑定/预算与状态筛选/项目开关/列表详情新建/固定审核恢复忘记/未保存保护与 `beforeunload`/响应式断点保留草稿/异步隔离；删除旧 `MemoryDialog` 及测试并记录等价覆盖；Review C 23 张截图实看并修正两处视觉问题；新增真实 `e2e-auth/memory.spec.ts`；`pnpm check` 通过（Web 122 文件/797 项），MemoryPage 13 项与真实 E2E 通过；提交 `feat(web): migrate memory and preferences with unsaved-change protection (NAV-8)`）。
- NAV-9：`done`（2026-12-21，清理占位/旧入口残留并核对兼容弹窗；更新真实 `conversation.spec` 主题路径；新增 4 项真实 `settings-navigation.spec` 连续性与认证失效闭环；修复 overlay 系统返回竞态；`ed`/`ead`/`e2e:prod` 28/28、34/34、34/34 通过；`pnpm check` 通过（Web 798 项）/`pnpm build` 通过；未迁移区域 58 状态遮罩外 0 像素差异，证据 `evidence/unmigrated-regression.*` 与 `evidence/nav9-regression.md`；提交 `refactor(web): retire legacy settings entry points and verify workspace continuity (NAV-9)`）。
- NAV-10：`done`（2026-12-21，工程验收与 Review D 自检完成，人类负责人确认验收通过；视觉矩阵 313/313 状态双哈希稳定、0 几何失败、80/80 对比度通过、秘密扫描 0 命中；`pnpm check`/`pnpm build`/Mock/Auth/Prod E2E 通过；Prod E2E 首两跑仅既有 `files.spec.ts` 滚动时序偶发失败，整包复跑 34/34 通过；不合并 `main`、不 push、不发布）。


## 阶段 2 最终收尾修复（2026-12-21）

- 问题与根因：阶段 2 独立验收发现浏览器历史前进/后退会绕过未保存保护。原 `unsavedGuard` 仅拦截应用内导航与 `beforeunload`；BrowserRouter 处理原生 `popstate` 时直接更新路由，`MemoryPage` 随路由重置 dirty，导致记忆详情（及新建记忆）未保存标题/正文在浏览器后退后直接丢失，前进也无法保障。新建连接页同样没有页面级 dirty 登记。
- 修复方案：在 `navigation/unsavedGuard.ts` 增加统一浏览器历史保护机制。监听 `popstate` 并在 Router 处理前决定放行/拦截，使用 Router 写入的 `history.state.idx` 计算原始遍历偏移；取消时立即以反向 `history.go` 恢复当前历史位置并保留当前页面/草稿，确认时按原偏移执行一次遍历并消费一次性遍历令牌；相同 URL 的弹层守卫条目直接放行，保留 `useOverlayHistory` 临时弹层优先关闭行为；对应用内 `navigate(-1)`/工作区返回等历史遍历也使用同一令牌避免二次弹窗或死循环。`beforeunload` 统一由守卫模块按 dirty 状态处理。抽取共享 `features/management/LeaveGuardDialog.tsx` 复用原“放弃未保存的更改？”确认弹窗；`AddConnectionPage` 接入同一 dirty 登记/弹窗，保存成功与显式取消不误弹。认证失效（session 401/显式失效事件）与退出登录在安全清理前调用 `clearLeaveGuardForAuthLoss()`，清除待处理确认/活动守卫并抑制 `beforeunload`，确保安全清理不被未保存保护阻止。编辑正文仅保留在组件内存，未写入 URL、history state 或持久化存储。
- 组件/单元测试：`MemoryPage.test.tsx` 新增 BrowserRouter 回归（后退取消恢复历史与草稿、后退确认单次执行且历史不重复、前进保护、连续多次返回、保存后正常离开、应用内返回、新建记忆、忘记弹层与未保存交互）；`ModelConnectionActions.test.tsx` 新增 AddConnection 浏览器后退/页头返回保护及显式取消（断言密钥不入 URL/history）；`navigation.test.tsx` 新增统一 `beforeunload` 与认证失效清理；`auth-continuity.test.tsx` 新增 session refetch 401 时清除未保存保护并保持安全清理。
- 真实浏览器 E2E：`e2e-auth/memory.spec.ts` 新增 2 项真实 Server 回归，实际调用 Playwright `page.goBack()` 与 `page.goForward()`，覆盖后退取消/确认、连续返回单弹窗、保存后离开、弹层优先、应用内返回、新建记忆、前进取消/确认，以及会话失效/显式退出时不阻塞安全清理且不触发 `beforeunload`。
- 验证结果：`pnpm check` 退出码 0（biome + typecheck；Web 122 文件/810 项通过；Agent 8 文件/80 通过+1 跳过；Server 229 文件/1383 通过+15 跳过）；`pnpm build` 退出码 0；`pnpm test:e2e` 28/28 通过（15.5s）；`pnpm test:e2e:auth` 36/36 通过（6.2m）；`pnpm test:e2e:prod` 36/36 通过（3.6m）。
- 范围：仅修改前端导航守卫、记忆/新建连接页与认证清理调用、相关测试和本验收记录；未调整其他视觉细节、未改服务端/契约/依赖/冻结原型；未合并 `main`、未推送、未发布；修复提交时 NAV-10 保持 `review`，后续签核见下文。

## 最终验收材料（NAV-10 / Review D，2026-12-21）

- 人类负责人于 2026-12-21 确认阶段 1、阶段 2 均已完成并通过验收。NAV-1～NAV-10 已全部 `done`。
- 结论：public production build 全矩阵视觉与原型对照、真实 Server 业务闭环、工程门禁、回退演练与秘密扫描均已完成；Review A–D 为执行者自检通过。真实设备/真机软键盘/系统手势等 Q13 项保留发布前补验。

### 1. 证据索引

| 证据 | 路径 | 结果 |
|---|---|---|
| Review D 自检记录 | [evidence/review-d.md](evidence/review-d.md) | 已实际查看关键截图、并排图与修正复验；记录全部发现与修复 |
| 视觉 manifest | `evidence/review-d/manifest.json` | 313 状态，313/313 两次 SHA-256 一致，0 失败 |
| 几何/对比度报告 | `evidence/review-d/geometry-contrast-report.json` | 313 状态几何 0 失败；80 项对比度 0 失败；溢出 0 |
| 视觉截图 | `evidence/review-d/screens/*.png` | 313 张 production build 截图（正式 9 视口×深浅+系统主题+断点+状态） |
| 原型并排对照 | `evidence/review-d/prototype-comparison.json`、`evidence/review-d/prototype-side-by-side/*.png` | 7 组并排图，已实看；冻结原型未修改 |
| 秘密扫描 | `evidence/review-d/secret-scan.json` | 全量 evidence 10 个文本文件 + 365 张 PNG 元数据 0 命中 |
| Review A/B/C | [review-a.md](evidence/review-a.md)、[review-b.md](evidence/review-b.md)、[review-c.md](evidence/review-c.md) 及对应目录 | 各阶段截图实看、发现修正与复验已记录 |
| 未迁移区域回归 | [unmigrated-regression.md](evidence/unmigrated-regression.md)、[nav9-regression.md](evidence/nav9-regression.md) | 58 状态遮罩外 0 像素差异；清理/连续性/秘密扫描记录 |
| 功能/导航审计 | [feature-inventory.md](feature-inventory.md)、[navigation-mapping.md](navigation-mapping.md) | 真实入口与迁移矩阵（规格任务 NAV-1） |

### 2. 最终门禁（本轮实际运行）

| 命令 | 结果 |
|---|---|
| `pnpm check` | 退出码 0：biome + typecheck；Web 122 文件 / 798 项通过；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1383 通过 + 15 跳过（5 文件跳过） |
| `pnpm build` | 退出码 0（typecheck + server 四入口 + production web；保留既有 chunk 体积提示） |
| `pnpm test:e2e` | 28/28 通过（17.0s） |
| `pnpm test:e2e:auth` | 34/34 通过（5.9m） |
| `pnpm test:e2e:prod` | 首跑 33/34、复跑 33/34：既有 `e2e-auth/files.spec.ts:115` 目录滚动 `scrollTop` 等待偶发超时（test:e2e:auth 同用例通过，非本轮设置/页面路径）；随后整包复跑 **34/34 通过（3.4m）** |
| `node scripts/visual-stage2.mjs` | production build 采集 313 状态：313/313 双哈希稳定；0 几何失败；80/80 对比度通过；全量 evidence 10 文本 + 365 PNG 元数据 0 秘密命中；7 组原型并排 |
| 覆盖范围 | 视口：320×568/375×812/390×844/430×932/768×1024/1024×768/1280×800/1440×900/1920×1080；外层 899↔900；内容容器 899↔900（1131↔1132）；横屏 844×390；短视口/软键盘 390×420、320×320；安全区注入；light/dark/system-light/system-dark |

- 视觉状态分布：`viewport-theme` 180、`overlay-action` 43、`data-state` 40、`workspace` 18、`responsive-extra` 16、`system-theme` 8、`breakpoint` 8。
- 几何规则：无横向溢出；主题/存储键/color-scheme 匹配；工作区隐藏 `hidden+inert+aria-hidden`；桌面侧栏 232±1、主区=视口−232；移动无管理侧栏；标题层级与 320 无截断；行高≥54、分组圆角 18、图标 30×30、开关 46×28；弹层 22px / BottomSheet 26px 顶部圆角 + 底部贴合 + grabber + 溢出可滚动；安全区底部 padding。
- 对比度：沿用阶段 1 的 WCAG alpha 合成公式与分类阈值，覆盖文本、交互边界、动作/危险/警告/成功 token、图标 tone，全部通过。

### 3. 验收场景覆盖（spec §4 A1–D1）

| 场景 | 本轮/累计证据 |
|---|---|
| A1 工作区→设置→返回连续性 | `e2e-auth/settings-navigation.spec.ts`（草稿/附件/未保存文件草稿/标签/运行任务跨设置与侧栏 DOM 保持）；`draft-continuity`/`send-continuity`/`policy-continuity`/`files`/`terminals` 等既有真实 E2E |
| A2 直达与刷新 | `settings-navigation.spec.ts` 直达/历史/网络失败重试；`m1`/`web-search`/`memory` 刷新与直接 URL；NAV-10 视觉全矩阵直达 |
| A3 前进/后退与 replace | `navigation.test.tsx`、`settings-navigation.spec.ts`、断点 899↔900 与 1131↔1132 不改历史；保存 replace 由模型/记忆单测与真实 E2E |
| A4 无效参数降级 | `appRoute.test.ts`、`navigation.test.tsx`；`settings-navigation` 缺失连接/未知 section 规范化；视觉缺失连接/记忆、无效项目回退、目录错误 |
| A5 弹层返回优先 | `useOverlayHistory` popstate 修复 + `navigation.test.tsx`；`settings-navigation` 外观 BottomSheet 与凭据面板系统返回；视觉各弹层 22/26px 几何与焦点 |
| B1 桌面持久侧栏 | `ManagementPage.test`、真实 E2E 侧栏 DOM 保持；视觉 1440/1280/1920/1024 侧栏 232px 与标题/主从 |
| B2 移动逐级导航 | `PageHeader`/`CompactNavigation` 测试与 320 无截断修正；视觉 320/375/390/430/768 + 横屏/短视口/BottomSheet |
| B3 焦点/快捷键隔离 | `WorkspaceContinuity.test`、`AppShell.baseline.test`、导航测试；视觉工作区隐藏 `inert` 检查、弹层焦点/关闭复验 |
| C1 设置首页真实摘要 | 真实 Server 视觉设置首页（2 连接/已配置/Passkey/0.9.0）与 `SettingsRoot` 单测、加载/错误降级测试 |
| C2 外观 | `AppearancePage.test`、Mock E2E 主题路径、真实 `settings-navigation` 外观切换刷新持久化；视觉 9 视口×深浅/系统与移动 sheet |
| C3 当前登录/实例/关于 | `LoginPage.test`/`AboutPage.test`；真实 Server 视觉登录/关于（真实版本，危险/未知回退、指标错误 `—`/不可用、无敏感字段） |
| C4 模型列表与详情 | `ModelsPage.test`/`ModelConnectionActions.test`；真实 `m1.spec` 与 NAV-10 全矩阵列表/详情/长名称/缺失/加载/错误/空/目录错误 |
| C5 模型凭据写入与异步安全 | `ModelConnectionActions.test`/`ModelCapabilityActions.test`；真实 `m1` 添加/替换/删除/无密钥泄漏；视觉改名/替换凭据/删除确认/校验与危险边框修正 |
| C6 模型完整能力 | `ModelCapabilityActions.test`、`m1` 默认/显隐/菜单联动；NAV-10 视觉能力弹层/登记模型/连接测试中 |
| C7 联网搜索 | `WebSearchPage.test`、真实 `web-search.spec`；NAV-10 视觉列表/空/错/加载/新增/编辑/配额/删除确认/测试成功 Toast/测试中/校验 |
| C8 记忆与偏好 | `MemoryPage.test`、真实 `memory.spec`；视觉项目/全局/长文本/停用/无效项目/缺失/错误/加载/未保存/忘记/新建校验 |
| C9 认证失效与清理 | `auth-continuity.test`、`settings-navigation` 服务端注销后受保护设置 401 卸载管理回登录；普通网络失败保留壳 |
| D1 旧入口接管 | NAV-9 清理核对、`ProjectSidebar.test`、真实 `m1`/`web-search`/`memory`；视觉兼容自动化/服务运维弹窗、新旧入口无并存 |
| 未迁移区域与基线 | `unmigrated-regression` 58 状态遮罩外 0 像素；新页面 313 状态矩阵 |

### 4. 功能矩阵、原型与修正确认

- 功能矩阵：以 [feature-inventory.md](feature-inventory.md) 为准，模型/联网/记忆/外观/登录/关于/Jobs/ServiceOps 真实操作均保持；没有新增产品能力、服务端 API、数据库结构、持久化键或依赖。
- 冻结原型：`docs/prototypes/ui-redesign/v3.2.1/` 未修改；7 组并排图见 `evidence/review-d/prototype-side-by-side/`。对照差异为真实夹具数据与按统一文案原则去掉的原型说明性副标题，布局层级/几何一致。
- Review D 必要修正（均补测试并复验）：① BottomSheet 断点由默认 `md:` 改为 `min-[900px]:`，修复 768–899px 变成居中弹窗；② PageHeader/CompactNavigation 320px 紧凑标题网格改为自适应居中且不截断；③ AddConnectionPage 全部字段接入 `invalid`；④ 无效字段 hover 保持 danger 红边（Input/Textarea/FormSelect）。相关测试已更新；原有安全/业务断言未删除或放宽。
- Review A/B/C 既有修正与等价覆盖记录保留于各自 `review-*.md` 与本文件进度条目。

### 5. 回退演练

- 计划：基于最终提交在隔离临时 worktree 逆序回退 NAV-10/NAV-9/…/NAV-2 提交，验证树逐级等于父提交、无未跟踪文件、工作区原地不动；并核对 stage 2 范围不触碰 `apps/server`、`packages/shared`、数据库迁移、契约、依赖/锁文件与冻结原型；回退不清理用户偏好/草稿/主题/窗口状态或重放写操作。
- 实际演练（2026-12-21）：基于 NAV-10 验收提交创建隔离临时 detached worktree，逆序 `git revert --no-edit` 12 个阶段提交（NAV-10 → NAV-9 → NAV-8 → NAV-7 → NAV-6c → NAV-6b → NAV-6a → NAV-5 → NAV-4 → NAV-3 → NAV-2 → NAV-1）；每一步工作树与该提交父树完全一致、无未跟踪/脏文件；12 步后最终树与阶段 1 收口 `32e0701` 树完全一致。范围核查 `git diff --name-only 32e0701..工作提交 -- apps/server packages/shared docs/contracts docs/prototypes/ui-redesign/v3.2.1 package.json pnpm-lock.yaml apps/web/package.json` 为 0 文件；主工作区 HEAD 保持验收提交未动、临时 worktree 已删除。回退仅涉及客户端呈现/测试/文档，不清理用户偏好、主题、草稿、窗口或数据，不重放写操作。

### 6. 范围、未验证与阶段 3 条件

- 范围：仅前端呈现/公共组件/测试、测试夹具 `scripts/e2e-server.ts`（提高会话请求限额以支持 313 状态采集）、验收脚本/证据与文档；`apps/server`、`packages/shared`、数据库迁移、`docs/contracts/*`、`package.json`/lockfile、冻结原型未改。未合并 `main`、未 push、未改版本、未打 tag、未发布。
- 未验证（Q13，发布前补验）：真实 iOS Safari / Android Chrome、真实软键盘与输入法、系统级返回手势、真实非零安全区、硬件 Passkey/真实多设备；本轮为 Chromium 桌面/移动模拟与隔离真实 Server/合成 Provider/Search fixture，未调用真实付费模型，不宣称真机或真实 Provider 体验验收。
- 已知偶发：`e2e-auth/files.spec.ts` 目录滚动 `scrollTop` 等待在生产构建 E2E 偶发超时（本轮首两跑 33/34，整包复跑 34/34；auth dev 34/34 通过）；按既有脆用例如实记录，不改断言掩盖。
- 阶段 2 验收前置条件已满足。阶段 3 尚未启动，未验证项仍须发布前补验。

### 7. 验收产物迁移复核（REPO-1，2026-12-21）

- 在 macOS arm64、Node 24.22.2、pnpm 10.34.9、Chromium 158、Pillow 11.1.0 上核对 `89782af0` → `d93d1ec1`。795 个提交的父子关系、元数据与非产物文件一致。移出 1,159 张 PNG 和 14 份 JSON。历史记录中的阶段 1 收口 `32e0701` 对应 `c1e7034`，阶段 2 工程验收 `3f4c49e` 对应 `5718cbf`。
- `pnpm check` 通过，含防误提交正反例。此前 macOS watcher 超时，单文件及全量复跑均通过，未调整断言或超时。运行 [视觉复现命令](../README.md#验收产物) 中的阶段 2 未迁移区域对比，58 项遮罩外零差异。`node scripts/visual-auth.mjs --self-test` 核对 106 张基线，双来源脚本通过 15 项，使用已有 508 状态 manifest 重建几何报告，62 项对比度检查通过。
- `node scripts/visual-stage2.mjs --only mx-settings-home-320x568-light --skip-composite` 验证新目录实际写入与双哈希。旧扫描报告的方法说明触发规则名匹配，单独归档该报告后 `--scan-only` 扫描 8 个文本和 366 张 PNG 元数据，零命中。未重跑完整视觉矩阵、三套 E2E、历史 Demo 或真实付费模型 PoC。
