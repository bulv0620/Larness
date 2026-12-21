# NAV-9 旧入口接管、清理与生命周期回归证据

- 日期：2026-12-21
- 分支：`refactor/web-ui`（未合并 `main`，未 push，未发布）
- 结论：旧设置弹窗/旧 store/旧顶栏职责无活动代码或测试引用；三套 E2E 全量通过；未迁移区域 production build 基线允许变化遮罩外 0 像素差异；秘密扫描命中 0。

## 1. 清理核对

- 活动 `apps/web/src`、`e2e`、`e2e-auth`、`scripts` 已无 `ModelSettingsDialog`、`WebSearchSettingsDialog`、`MemoryDialog`、`settingsStore`、`HostMetricsIndicator`、`useHostMetrics`、旧“外观与主题”顶栏入口或“正在迁移”占位残留。
- `ManagementPage` 已移除 `PendingSection` 占位及无用导入；六个设置分区均有真实页面。
- 保留的兼容职责：`JobsDialog`/`ServiceOpsDialog` 仍由工作区侧栏、设置首页移动管理组与桌面管理侧栏打开；`AdminDialogShell` 仍被这两个旧弹窗使用，未删除。
- `docs/architecture/ui-feedback.md`、契约、冻结原型 `docs/prototypes/ui-redesign/v3.2.1/` 未改动；历史规格/审计文档中对旧组件的引用保留为历史记录。
- 秘密扫描：`specs/155-web-navigation-settings/evidence/` 文本与 JSON、PNG 元数据扫描（API Key、Bearer、CSRF、投票令牌、配对码、秘密引用与本机绝对路径模式）0 命中；测试夹具仅使用合成占位值。

## 2. E2E 更新与新增

- 更新 `e2e-auth/conversation.spec.ts`：旧顶栏“外观与主题”下拉步骤改为真实 `设置 → 外观 → 深色 → 返回工作空间`（复用 `e2e/theme.ts` 的 `setThemeThroughSettings`），保留主题、阅读位置、计划进度与响应式断言。
- 新增 `e2e-auth/settings-navigation.spec.ts` 4 项真实 Server 闭环：
  1. 工作区→设置→跨全部管理分区（侧栏 DOM 保持连接）→返回工作区：草稿、附件 chip、未保存文件草稿/标签（恢复窗口后内容仍在）与运行中任务均保持；再次进入设置并返回后运行中任务仍可停止。
  2. 设置内浏览器后退/前进、直接 URL/非法参数规范化、缺失连接错误、未知 section 回设置首页、临时网络失败保持管理壳并可重试、当前登录/关于真实数据、外观主题刷新持久化。
  3. 390px 移动抽屉入口与“设置”导航、移动外观 BottomSheet 浏览器返回关闭并归还焦点、模型连接“更换凭据”底部面板系统返回只关闭弹层不改页面 URL、详情返回模型列表。
  4. `larness:unauthenticated` 优先：服务端注销后受保护设置请求 401 → 管理空间卸载并回到 Passkey 登录，私有管理/工作区 DOM 不保留。
- 修复真实 E2E 发现的 overlay 快速系统返回竞态：`useOverlayHistory` 增加原生 `popstate` 监听，返回非 overlay 历史条目即关闭前景弹层；`navigation.test.tsx` 增补回归测试。
- 既有新增真实 Server spec 保持通过：`m1.spec.ts`、`web-search.spec.ts`、`memory.spec.ts`。

## 3. 未迁移区域视觉基线回归

- 扩展 `scripts/visual-auth.mjs` 增加 `--stage2-regression` 模式；production build 重新采集 154 基线的 58 个未迁移状态（42 旧工作区页面 + 16 旧共享组件），逐像素对比：
  - 允许变化遮罩：旧工作区页面顶部 48px 全宽（TopBar 迁移）、宽度 ≥768px 时左侧 272px（侧栏入口/设置入口变更）；旧共享组件无遮罩。
  - 结果：58 项全部 **遮罩外 changed_pixels = 0 / max_channel_diff = 0**；16 项旧共享组件整图 0 像素差异。
- 报告与逐状态表：`specs/155-web-navigation-settings/evidence/unmigrated-regression.md` / `.json`。

## 4. 18 项验收场景覆盖映射

| 场景 | 覆盖证据 |
|---|---|
| A1 工作区→设置→返回连续性 | `e2e-auth/settings-navigation.spec.ts` 测试 1；既有 `draft-continuity`/`send-continuity`/`files`/`terminals`/`commands`；`WorkspaceContinuity.test.tsx` |
| A2 直达与刷新 | `settings-navigation.spec.ts` 测试 2；`memory.spec.ts`、`web-search.spec.ts` 刷新/直达；`ModelsPage.test`/`MemoryPage.test` 无效实体 |
| A3 前进/后退与 replace | `settings-navigation.spec.ts` 测试 2/3；`navigation.test.tsx`；`ModelsPage.test`/`MemoryPage.test` 断点保留 |
| A4 无效参数降级 | `settings-navigation.spec.ts` 测试 2（extra 丢弃、unknown section 回首页、缺失连接）；`appRoute.test.ts`；`MemoryPage.test` 缺失记忆 |
| A5 弹层返回优先 | `settings-navigation.spec.ts` 测试 3（外观 sheet、连接凭据面板）；`navigation.test.tsx` overlay 返回/popstate；各模块 ResponsiveOverlay/确认返回测试 |
| B1 桌面持久侧栏 | `ManagementPage.test`；`settings-navigation.spec.ts` 测试 1 侧栏节点连接断言；Review A/C 截图 |
| B2 移动逐级导航 | `settings-navigation.spec.ts` 测试 3；`PageHeader`/`CompactNavigation` 测试；Review A/B/C 截图 |
| B3 焦点/快捷键隔离 | `WorkspaceContinuity.test.tsx`、`auth-continuity.test.tsx`、`AppShell.baseline.test.tsx`、`navigation.test`；移动焦点归还在测试 3 |
| C1 设置首页真实摘要 | `ManagementPage.test`、`SettingsRoot` 真实摘要路径；`web-search.spec.ts` 设置首页摘要；`m1.spec.ts` 关于版本 |
| C2 外观 | `AppearancePage.test`、`e2e/conversation-theme.spec.ts` 等 28 项 Mock E2E；`settings-navigation.spec.ts` 外观持久化与移动返回 |
| C3 当前登录/实例/关于 | `LoginPage.test.tsx`、`AboutPage.test.tsx`、`AppShell.baseline.test.tsx`；`m1.spec.ts` 版本；`settings-navigation.spec.ts` 真实页面 |
| C4 模型列表与详情 | `ModelsPage.test.tsx`；`m1.spec.ts`；Review C 截图 |
| C5 模型凭据写入与异步安全 | `ModelConnectionActions.test.tsx`；`m1.spec.ts` |
| C6 模型完整能力 | `ModelCapabilityActions.test.tsx`；`m1.spec.ts` 默认/显隐/菜单联动 |
| C7 联网搜索 | `WebSearchPage.test.tsx`；`web-search.spec.ts` |
| C8 记忆与偏好 | `MemoryPage.test.tsx`；`memory.spec.ts` |
| C9 认证失效与清理 | `auth-continuity.test.tsx`、`AppShell.baseline.test.tsx`、`settings-navigation.spec.ts` 测试 4 |
| D1 旧入口接管 | 上节清理核对；`ProjectSidebar.test`；jobs/service-ops 既有单测与 E2E；Review A/B/C 截图 |

## 5. 自动化结果

- `pnpm check`：通过（Web 122 文件 / 798 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 通过 / 5 跳过文件，1383 通过 + 15 跳过）。
- `pnpm build`：通过。
- `pnpm test:e2e`：28/28 通过。
- `pnpm test:e2e:auth`：34/34 通过（无最终复跑失败）。
- `pnpm test:e2e:prod`：34/34 通过（production 构建）。
- `node scripts/visual-auth.mjs --stage2-regression`：58 状态，遮罩外差异 0。

## 6. 未验证边界

- 真实 iOS Safari / Android Chrome、真实软键盘、系统级返回手势与安全区按 Q13 保留发布前补验；本证据基于 Chromium 桌面/移动模拟。
- 未迁移区域像素回归依赖 154 基线相同的 production mock/fixture 环境与固定时间；未声称覆盖真实项目任意数据内容。
