# 159 验收记录

**实施中，尚未最终验收。** [规格](spec.md) · [任务卡](tasks.md) · [精简标准](../../docs/architecture/web-ui-migration.md#阶段-6-精简验收)

阶段 4、5 的[集成记录](../157-web-resources/acceptance.md#9-阶段-4-与-5-集成验收)仅作对照，代码基线 `f34a1b9d`。本阶段实施基线 `ac7c2dd0`（分支 `task/159-web-ui-closure`）。本阶段按任务增量填写，最终汇总一次。

| 验收范围 | 对应任务 | 结果与证据 |
|---|---|---|
| A1–A3 偏好、恢复与隔离 | WCL-1、2 | 进行中：WCL-1 通过；WCL-2 组件/生命周期清理通过（见下） |
| A7 移除项、保留理由及样式兼容 | WCL-2～4 | 进行中：WCL-2、WCL-3 清理与保留依据已记录 |
| A4–A6 跨模块、生命周期与权限 | WCL-5 | 未执行 |
| A8 Git 可回退性、旧偏好兼容与最终集成 | WCL-6 | 未执行 |

## 执行记录

### WCL-3 旧布局样式与共享控件兼容（2026-12-23）

- 消费者与主题/Portal 审计：
  - 删除无引用样式：`global.css` 的 `.glass`、`.pop-shadow`、`.streaming-cursor`、`.activity-dot` 及 `blink`/`activity-bounce` 动效、失效的 `.conversation-surface` 触摸规则、无调用 `.ds-type-help(-body)`/`.ds-type-page-title-*`/`.ds-type-detail*`/`.ds-type-nav-title-mobile`/`.ds-type-toolbar`/`.ds-type-code(-emphasis)` utility；`tokens.css` 的 `--glass`、`--shadow-window`、`--shadow-card`、`--topbar-h`、`--left-w`、`--right-w`、`--r-sm`/`--r-md`/`--r-xl` 及 `global.css` 对应 `--shadow-card` 映射；`resource-v321.css` 的 `.res321-git-history-file-status`/`.res321-git-history-loading`；`workspace-v321.css` 的 `.ws321-newchat-resources`。
  - 共享控件：`packages/ui/src/switch.tsx` 移除无调用且无效果的 `appearance` 变体；Button/Dialog/Tabs/Toast/FormSelect/DropdownMenu/Hint/Kbd/ConfirmDialog 的 legacy 默认分支保留，因仍有大量省略 `appearance` 的旧调用（文件树/Git 旧面板、项目/右键/关闭/文件弹窗、旧输入与菜单等），按阶段 1 Q1/Q2 兼容策略不全局替换默认值。
  - 保留：旧颜色/线/阴影/圆角变量与 `@theme` 映射（仍被旧组件与共享 legacy 分支使用，`--shadow-pop` 仍用于 Dialog/DropdownMenu/Toast legacy，`--r-lg` 用于拖入遮罩）；`design-tokens.css` 全套 V3.2.1 token 不变；`.window-tabs-scroll`、`.file-tree-toolbar::before`、`.process-sparkle`/`.process-status-shimmer`、`.toast-slide-in`、`.conversation-scroll-edge*`；动态 `ws321-plan-step.is-${status}` 的 pending/running/failed/interrupted/unmarked 规则保留。
  - 新增回归：`designTokens.test` 静态检查死规则/token 已移除且活跃 utility、动态 plan 类与共享颜色 token 保留；`ThemeProvider.test` 增加暗色下 Radix 菜单/Toast Portal 继承主题及 legacy 默认分支检查。
- 验证：
  - `pnpm --filter @larness/web test:file src/app/designTokens.test.ts src/app/ThemeProvider.test.tsx src/components/ui/Dialog.test.tsx src/components/ui/DropdownMenu.test.tsx src/components/ui/Tabs.test.tsx src/components/ui/ToastV321.test.tsx src/components/common/Toast.test.tsx src/components/ui/Switch.test.tsx src/components/ui/Button.test.tsx src/components/ui/Input.test.tsx src/components/ui/FormSelect.test.tsx src/app/WorkspaceShell.test.tsx src/components/resource/ResourceWorkspace.test.tsx src/components/resource/ResourceTerminalPanel.test.tsx src/components/resource/ResourcePreviewPanel.test.tsx` → 15 文件 73 项通过（清理前新增静态清理断言按预期失败）。
  - `pnpm test:e2e --workers=1 e2e/conversation-theme.spec.ts e2e/new-chat.spec.ts e2e/demo.spec.ts -g "theme|主题切换并持久化|conversation actions|only user messages|keeps the new-chat hero"` → 5/5 通过（Mock，浅/深主题）。
  - `pnpm --filter @larness/web typecheck`、目标文件 biome check 通过。

### WCL-2 旧组件与窗口逻辑清理（2026-12-23）

- 全仓消费者审计（`apps/web/src` 生产导入、测试、Mock、E2E、脚本与动态引用；逐文件复核无导入/无生产引用）：
  - **删除**（确认无消费者）：`components/common/EmptyState.tsx`、`components/common/InlineCode.tsx`、`components/layout/CollapsibleSidebar.tsx` 及其测试、`components/sections/TerminalsPanel.tsx`、`components/sections/ResizableSection.tsx`、`components/sections/SectionSplitter.tsx`、`components/sections/useSectionResizer.ts`、`lib/minimizeWindow.ts` 及其动画测试。
  - **清理窗口逻辑**：从 `windowStore` 移除无调用的 `hide`、`hideScope`、`restore`、`toggleMaximize`、`togglePin`、`setBounds`、`setFilter` 动作；`close` 保留批量关闭请求与终端/服务隐藏语义，改为同步标记 `minimized`，不再依赖已不存在的旧窗口 DOM 最小化动画。移除 `windowFilters` 无用的 `filterValue`/`filterFromValue` 及 `windowGeometry` 无用的 `maximizeRect`/`titleBarReachable`，并移除 `windowStore` 无消费者的 `visibleWindow`/`anyWindow`/过滤再导出。
  - **保留及原因**：`ProjectSidebar`（现役折叠栏）、`SidebarResizeHandle`、`StatusDot`（`GitChangesPanel` 使用）、`GitChangesPanel`/`GitHistoryPanel`/`DemoFileTreePanel`/`FileTreePanel`、`WindowTabs`（文件/Git/终端/预览 Tab 与关闭终止逻辑）、`WindowCloseDialog` 与 `closeRequest`（批量关闭语义与单测保留）；`windowStore` 的 `larness.windows.v2` 版本 5 字段、迁移/恢复与 `windowGeometry` 默认矩形/裁剪继续服务持久化格式和旧版读取；`windowFilters` 的 `activeWindowTab`/`filterTabs`/`insertIntoTabGroup`/`isTabVisible` 仍被现役 Tab 逻辑使用。
- 测试迁移（先迁移有效断言再删除旧动作）：`TerminalScreens.test` 覆盖跨呈现切换保留屏幕与显式关闭释放；`TerminalLifecycle.test` 覆盖切换终端 Tab 不发终止请求、显式关闭仅终止目标；`TerminalEntry.test` 用现役 `focus` 验证后台终端恢复选择；`windowLayout.test` 用迁移验证所有类型最小化窗口保留 Tab，并验证重开终端恢复且不重复建视图。
- 验证：
  - `pnpm --filter @larness/web test:file src/stores/windowLayout.test.ts src/components/resource/ResourceWorkspace.test.tsx src/components/resource/ResourceTerminalPanel.test.tsx src/components/resource/ResourcePreviewPanel.test.tsx src/features/terminals/TerminalEntry.test.tsx src/features/terminals/TerminalLifecycle.test.tsx src/features/terminals/TerminalScreens.test.tsx src/components/layout/ProjectSidebar.test.tsx src/app/WorkspaceShell.test.tsx` → 9 文件 86 项通过。
  - `pnpm --filter @larness/web typecheck` 通过。
  - 删除后全仓复查（含 `WindowClose`/文件/终端/资源面板测试）随 `pnpm check` 全量通过。

### WCL-1 偏好升级与恢复（2026-12-23）

- 测试先行补充并复现两处真实兼容问题：
  1. `navigationStore` 刷新时对 `larness.nav.v1` 中损坏字段（非字符串 sessionId、非法宽度/布尔值、损坏 draftSession/展开目录）原样合并，后续 reconciliation 可能抛错或保留坏值。修复为在 `merge` 中只接受合法字段，坏值回落当前默认，合法旧字段（`resourceCollapsed`、`resourceWidth` 等）保持可读写。
  2. `migrateWindowLayout` 遇到非数组 `windows`、空窗口项或非数组 `tabs` 时抛异常或原样返回坏结构。修复为安全回落空布局，并过滤缺失字段/未知 kind 的 tab，同时校验 `focusedId`、`zCounter` 与 `lastFilters`；有效跨项目拆分、Git 修订身份、Demo/传输/失效目标过滤保持原语义。
- 新增覆盖：resourceLayoutStore 越界宽度与边界、旧侧栏宽度不继承、旧记录损坏回落、刷新 rehydrate、旧键首升级写入隔离与跨断点 clamp；navigationStore 刷新恢复与旧键字段保留、损坏字段回落、坏 JSON 不抛错；windowLayout 跨项目同路径文件/不同 Git 修订隔离与部分失效目标、损坏窗口记录清洗、v5 持久化恢复与重复打开去重。
- 验证：
  - `pnpm --filter @larness/web test:file src/stores/resourceLayoutStore.test.ts src/stores/windowLayout.test.ts src/stores/navigationStore.test.ts` → 3 文件 30 项通过（修复前 2 项失败）。
  - `pnpm --filter @larness/web test:file src/components/resource/ResourceWorkspace.test.tsx src/components/resource/ResourceFilesPanel.test.tsx src/components/resource/ResourceTerminalPanel.test.tsx src/stores/resourceWorkspaceStore.test.ts src/features/files/files.test.ts` → 5 文件 28 项通过。
  - `LARNESS_E2E_PORT=3760 LARNESS_E2E_PREVIEW_PORT=3761 pnpm exec playwright test -c playwright.auth.config.ts e2e-auth/phase4-resources.spec.ts -g "phase 4 desktop workspace persists layout|phase 4 isolates project scopes"` → 2/2 通过。
  - `pnpm --filter @larness/web typecheck` 通过。

收口时补充提交与环境、实际命令和结果、抽查目录或免图理由、敏感信息检查、首轮失败与复跑、未测范围和人类结论。真实 iOS Safari、Android Chrome、软键盘、系统返回、安全区、读屏和真实缩放留发布前补验。
