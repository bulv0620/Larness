# 159 任务卡 · Web 重构阶段 6

[规格](spec.md) · [计划与命令](plan.md) · [验收](acceptance.md)

规格与任务拆分已经人类确认，从 WCL-1 开始，先记录实施基线 SHA。按表串行，每项预计 0.5–2 天，一个任务一个提交。实施前登记分支、开始时间与范围，完成后同步本表、路线图和状态。卡片中的场景编号对应规格 §2。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| WCL-1 | 偏好升级与恢复 | 157、158 done | `done` |
| WCL-2 | 旧组件与窗口逻辑清理 | WCL-1 | `done` |
| WCL-3 | 旧布局样式与共享控件兼容 | WCL-2 | `done` |
| WCL-4 | 无引用依赖清理 | WCL-3 | `done` |
| WCL-5 | 跨模块连续性回归 | WCL-4 | `done` |
| WCL-6 | 集成验收与兼容性检查 | WCL-5 | `review` |

## WCL-1 偏好升级与恢复

- 状态：`done`（2026-12-23，提交 `fix(web): harden preference migration and restore (WCL-1)`）。
- 在 `apps/web/src/stores/` 的 resourceLayoutStore、navigationStore、windowLayout 测试中核对迁移和坏值，补齐缺失的跨键与刷新场景。仅修复现行契约内已复现的偏差。
- 测试与验收覆盖 A1–A3。运行计划中的存储测试和 `e2e-auth/phase4-resources.spec.ts` 相关流程。合法目标可恢复、无串读、布局写入不污染旧键。
- 结果：补齐越界宽度/clamp、旧键首升级、刷新 rehydrate、损坏 nav 字段、window 损坏记录与跨项目同路径/修订恢复用例；修复 nav 持久化坏值回落与 window 迁移对非数组/损坏窗口记录崩溃。存储测试 3 文件 30 项通过；受影响组件/文件测试 5 文件 28 项通过；Auth E2E phase4 桌面布局与项目隔离 2/2 通过。

## WCL-2 旧组件与窗口逻辑清理

- 状态：`done`（2026-12-23，提交 `refactor(web): remove unused legacy UI and window logic (WCL-2)`）。
- 核对 `apps/web/src/components/`、`lib/`、`stores/windowStore.ts` 的调用链。在验收摘要记录删除项和保留依据，先迁移仍有效的交互断言，再移除确无消费者的旧实现。
- 测试与验收覆盖 A3、A5、A7。运行 ResourceWorkspace、ResourceTerminalPanel、ResourcePreviewPanel、windowLayout 和受影响的侧栏测试。验证折叠、焦点、租约、终端关闭和隔离预览。
- 结果：删除无消费者组件 `common/EmptyState`、`common/InlineCode`、`layout/CollapsibleSidebar`（含测试）、`sections/TerminalsPanel`、`ResizableSection`、`SectionSplitter`、`useSectionResizer` 与 `lib/minimizeWindow`（含动画测试）；清理 `windowStore` 无调用动作及 `windowFilters`/`windowGeometry` 死亡工具。迁移终端生命周期/屏幕/入口与窗口恢复测试到现役入口。保留 `windowStore` 持久化字段、几何默认、Tab 关闭/租约/批量关闭语义与 `WindowTabs`。相关 9 文件 86 项通过；详见验收记录。

## WCL-3 旧布局样式与共享控件兼容

- 状态：`done`（2026-12-23，提交 `refactor(web): prune unreferenced styles and keep shared control compatibility (WCL-3)`）。
- 核查 `apps/web/src/styles/`、`packages/ui/src/` 与页面调用方。清理无引用规则和 token，保留有消费者的默认分支。对共享样式先补受影响控件的行为测试。
- 测试与验收覆盖 A4、A7。运行受影响的主题、弹层、工作区组件测试与 Mock 主题 E2E，检查明暗切换、焦点、断点和触控。可见变化在最终抽查统一取证。
- 结果：删除无引用 `.glass`/`.pop-shadow`/旧时间线动画/死 `.conversation-surface` 规则、无消费者 `.ds-type-*` utility、旧 `tokens.css` 死变量与 `@theme` 死映射、资源/Git 与工作区死规则，以及 `Switch` 无效果的 `appearance` 变体；保留旧颜色/圆角/阴影映射与共享控件 legacy 默认（仍有多处省略 appearance 的旧调用）。新增 CSS 清理与暗色 Portal/默认分支测试；15 文件 73 项通过，Mock 主题 E2E 5/5 通过。

## WCL-4 无引用依赖清理

- 状态：`done`（2026-12-23，提交 `chore(web): remove unused direct dependencies (WCL-4)`）。
- 复核 `apps/web/package.json`、`packages/ui/package.json`、`pnpm-lock.yaml` 和构建入口。对无引用的直接依赖做最小移除，若都需保留则只记录依据。
- 测试与验收覆盖 A7。对照全仓搜索和 `pnpm --filter @larness/web why react-rnd`，在隔离环境验证冻结锁文件安装、类型和构建。不得夹带升级。构建结果可供最终同版本复用。
- 结果：移除 `apps/web` 7 项无直接导入依赖（`react-rnd`、4 个已由 `@larness/ui` 消费的 `@radix-ui/*`、`clsx`、`tailwind-merge`）；`packages/ui` 依赖逐项均有消费者无需删除。锁文件仅删除对应 importer 条目与 8 个孤儿包，无新增/升级。隔离副本 `pnpm install --frozen-lockfile --offline --ignore-scripts`、Web typecheck 与 Vite production build 通过；锁文件无新增行。

## WCL-5 跨模块连续性回归

- 状态：`done`（2026-12-23，提交 `test(web): automate cross-module unsaved continuity (WCL-5)`）。
- 核对 `apps/web/src/features/management/WorkspaceContinuity.test.tsx` 与 `e2e-auth/`。将此前临时验证中缺少的跨页面未保存内容路径纳入已有真实服务测试。复用现有认证、审批、终端和预览反例。
- 测试与验收覆盖 A4–A6。先运行新增或受影响用例。验证自动化→运维→返回后草稿、文件、订阅仍正确，认证失效或迟到响应不会恢复私有内容或重复写入。
- 结果：在 `e2e-auth/settings-navigation.spec.ts` 新增真实服务跨模块用例：未发送对话草稿 + 未保存文件草稿 → 自动化 → 运维 → 返回工作空间 → 切换手机布局→工作空间往返与保存；断言草稿/文件内容/脏标记保留、无新增 WebSocket 连接（不重复订阅）、桌面与手机无横向溢出、返回与保存可达并落盘。复用现有 `WorkspaceContinuity`、认证失效（settings/ops/workspace）、审批失效/409、终端隐藏重放/租约/显式终止和预览一次性票据反例。未发现需改动的产品缺陷；新用例首轮因断言宿主要求卸载（实际按设计隐藏保留）失败，修正断言后通过。相关单元 5 文件 41 项通过；settings-navigation E2E 5/5 通过。

## WCL-6 集成验收与兼容性检查

- 状态：`review`（2026-12-23 完成内部验收，文档提交 `docs(web): complete phase 6 acceptance and compatibility checks (WCL-6)`；2026-12-24 与阶段 7 在同一最终代码上完成联合复核并提交 `review`，等待人类最终确认后正式收口）。
- 按计划完成最终回归和 Git 可回退性预检，在 `acceptance.md` 记录一次结果，同步本切片、`specs/ROADMAP.md`、`STATUS.md`。
- 测试与验收覆盖 A1–A8。核对工程门禁、三套 E2E、视觉抽查或免图理由、秘密扫描、Git 预检与 WCL-1 旧偏好兼容性结果。未测项明确，提交人类评审，通过后正式收口。
- 结果：2026-12-23 内部验收通过 `pnpm check`、`pnpm build`、Mock E2E 27/27、Auth E2E 77/77、Prod E2E 77/77 与 3 张代表截图；2026-12-24 联合复核在最终代码上通过 `pnpm check`、`pnpm build`、Mock 33/33、Auth 87/87、Prod 87/87、4 张生产截图与秘密扫描 0、Git 基线祖先与实现差异反向应用只读预检和旧偏好兼容测试，最终证据与未测项见 [acceptance.md](acceptance.md) 与 [160 VA-12](../160-web-visual-alignment/acceptance.md#va-12-双端集成与独立复核2026-12-24)；保持 `review` 等待人类最终确认。
