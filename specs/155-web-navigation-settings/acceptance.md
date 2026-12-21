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
- 后续 NAV-6c～NAV-10：待执行；本文件在实施过程中追加验证、Review C–D、证据索引与最终人工验收材料。
