# 155 验收记录 · Web 重构阶段 2

- 日期：2026-12-21（进行中）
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
- 后续 NAV-10：待执行；本文件在实施过程中追加 Review D、最终证据索引与人工验收材料。
