# 159 验收记录

**已通过最终联合验收，2026-12-24 经人类负责人确认收口。** [规格](spec.md) · [任务卡](tasks.md) · [精简标准](../../docs/architecture/web-ui-migration.md#阶段-6-精简验收)

阶段 4、5 的[集成记录](../157-web-resources/acceptance.md#9-阶段-4-与-5-集成验收)仅作对照，代码基线 `f34a1b9d`。本阶段实施基线 `ac7c2dd0`（分支 `task/159-web-ui-closure`），实现提交 `1e3e5316`（WCL-1）、`08b9200f`（WCL-2）、`fef9b38f`（WCL-3）、`dee4a980`（WCL-4）、`4b2bd099`（WCL-5）；WCL-6 文档提交见本记录所在提交（实现代码自 `4b2bd099` 后无变更）。

### 最终联合验收（2026-12-24）

阶段 6 与阶段 7 在同一最终代码（`ac7c2dd0` 起，阶段 7 代码至 `73cec84e`，VA-12 测试修复 `45130f3c`）上联合验收，经人类负责人确认一起收口；最终门禁、截图、秘密扫描与 Git 预检与阶段 7 共享，详见 [160 VA-12](../160-web-visual-alignment/acceptance.md#va-12-双端集成与独立复核2026-12-24)。

- 最终验证（macOS arm64，Node 24.22.2，pnpm 10.34.9，Playwright 1.65.0 Chromium）：`pnpm check` 退出码 0（Web 155 文件 / 1096 项；Agent 80 通过 + 1 跳过；Server 229 文件 / 1384 通过 / 15 跳过）；`pnpm build` 通过；Mock E2E 33/33、Auth E2E 87/87、Prod E2E 87/87。
- 159 A1–A8 联合复核通过：WCL-1 旧偏好、坏值回落、跨项目/修订隔离测试随最终 `pnpm check` 通过；WCL-5 跨模块连续性 E2E 在同步 VA-5 手机已打开文件 chip / 未保存徽标，并断言活跃 WebSocket 计数恒定（断点切换重建文件树 watcher 不增加活跃订阅）后随 Auth/Prod 通过；鉴权失效卸载、审批 409/过期、终端租约/隐藏/显式关闭、预览一次性票据等反例全通过；4 张最终生产构建截图（共享 `.artifacts/visual/160/va12/`）实看无缺样式、遮挡或溢出，秘密扫描 0 命中；Git 基线祖先与实现差异反向应用只读预检通过；旧偏好兼容测试随 `pnpm check` 通过。
- 首轮失败与未测项：首轮 Auth 失败由 VA-3/VA-5 后的集成测试漂移，以及失败测试遗留待处理问题占满默认 TurnQueue 并发位导致后续新 Turn 排队超时引起；修复断言并在干净独立 E2E Server 全量复跑通过，证据见 160 VA-12 失败与复跑记录。真机、软键盘、读屏、Windows/Ubuntu 等未测项保留。
- 未推送、未合并 `main`、未发布、未改版本号或打 Tag。

## 最终验收汇总

| 场景/范围 | 对应任务 | 结果与证据 |
|---|---|---|
| A1–A3 偏好、恢复与隔离 | WCL-1、2 | 通过：旧导航仅继承 `resourceCollapsed`、不套用旧宽度；新键优先且坏值/越界安全回落；刷新恢复与跨项目窗口/同路径不同修订/Tab 去重测试通过；Auth/Prod 全量 E2E 中 `phase4-resources.spec.ts` 全通过。见 [WCL-1](#wcl-1-偏好升级与恢复2026-12-23) |
| A4–A6 跨模块、生命周期与权限 | WCL-5 | 通过：真实服务“未发送草稿 + 未保存文件 → 自动化 → 运维 → 返回 → 桌面/手机 → 保存/返回”E2E 通过；复用认证失效、审批竞态、终端隐藏续读/租约/显式终止、预览一次性票据与隐藏清理反例；Auth/Prod 全量通过。见 [WCL-5](#wcl-5-跨模块连续性回归2026-12-23) |
| A7 移除项、保留理由及样式兼容 | WCL-2～4 | 通过：组件/窗口逻辑/样式/token/依赖删除清单与保留依据见 WCL-2～4 记录；`designTokens.test`、`ThemeProvider.test`（含暗色 Portal/legacy 默认）、组件测试与 Mock 主题 E2E 通过；3 张最终生产构建截图实看无缺样式/遮挡/溢出。见 [WCL-2](#wcl-2-旧组件与窗口逻辑清理2026-12-23)、[WCL-3](#wcl-3-旧布局样式与共享控件兼容2026-12-23)、[WCL-4](#wcl-4-无引用依赖清理2026-12-23) |
| A8 Git 可回退性、旧偏好兼容与最终集成 | WCL-6 | 通过：BASE `ac7c2dd0` 为 HEAD 祖先；实现差异反向应用只读预检通过；旧偏好测试复用 WCL-1 并随最终 `pnpm check` 通过；门禁/构建/三套 E2E/秘密扫描通过；未做完整回退演练（按批准的精简标准）。见 [WCL-6](#wcl-6-集成验收与兼容性检查2026-12-23) |

### 最终工程验证（2026-12-23，macOS arm64，Node 24.22.2，pnpm 10.34.9，Chromium）

- `pnpm check`：通过（`check-artifacts` 1；Biome/typecheck 通过；Web 149 文件 1020 项通过；Agent 80 通过 + 1 跳过；Server 1384 通过 + 15 跳过）。
- `pnpm build`：通过（Vite production build；仅既有 >500 kB chunk 体积提示）。
- `pnpm test:e2e --workers=1`：Mock 27/27 通过（32.6s；Vite 5173）。
- `LARNESS_E2E_PORT=3760 LARNESS_E2E_PREVIEW_PORT=3761 pnpm test:e2e:auth`：77/77 通过（13.2m；含 `phase3-corrective` 5.1m；真实 server + 虚拟认证器 + `e2e-server` 独立 mkdtemp 数据目录）。
- `LARNESS_E2E_PORT=3770 LARNESS_E2E_PREVIEW_PORT=3771 pnpm test:e2e:prod`：77/77 通过（7.3m；production web build；独立临时数据目录，与 Auth 串行、端口隔离）。
- 最终日志见 `.artifacts/reports/159/{build,e2e-mock,e2e-auth,e2e-prod}.log`（未提交）。

### 视觉抽查（精简标准，生产构建，隔离临时项目）

- 实际查看 3 张代表截图（均来自最终 `pnpm build` + 隔离 `e2e-server`；夹具主机名通过路由脱敏为 `larness-demo`；未覆盖历史基线）：
  - `.artifacts/visual/159/desktop-1440x900-light-file-split.png`：桌面 1440×900 浅色文件分栏。左侧未发送草稿清晰；文件树 `note.txt`、编辑器内容与未保存脏标记 ● 可见；保存/在文件树定位/刷新按钮无截断或遮挡；分栏布局与 V3.2.1 视觉一致。
  - `.artifacts/visual/159/mobile-390x844-dark-ops.png`：手机 390×844 深色运维列表。标题、正式应用列表、`worker` 已停止、`legacy` 命名空间提示、`broken` 失败提示、未关联 PM2 服务均清晰可读；无横向溢出/遮挡。
  - `.artifacts/visual/159/mobile-390x844-dark-file-return.png`：手机 390×844 深色返回工作空间后的文件。仍显示 `note.txt ●` 脏标记与“未保存内容保留在编辑器中”；返回对话/保存按钮可达，底部资源 Tab 栏与安全区正常，无截断或横向溢出。
- 未重跑阶段 1–5 视觉矩阵；无可见样式变化，截图仅作精简抽查。秘密扫描：`node .artifacts/reports/159/scan-secrets.mjs` 扫描 3 张 PNG 元数据（及目录内容）命中 0，报告在 `.artifacts/visual/159/secret-scan.json`；正式 E2E 继续覆盖页面文本/localStorage/URL 凭据泄露检查。

### Git 可回退性与旧偏好兼容（精简标准）

- 实施基线：`ac7c2dd082388a5bffb10f54e33f698e96257d94`；实现校验目标：`4b2bd0998ace386d70cc502a9862f8c636ffa41f`（WCL-5 最终代码提交）。
- `git merge-base --is-ancestor "$BASE" "$HEAD"` → 通过（退出码 0）。
- `git diff --binary "$BASE" "$HEAD" | git apply --reverse --check --cached` → 通过（无输出/退出码 0；37 个文件、1074 insertions / 1066 deletions，范围仅前端/测试/依赖/文档，无 `apps/server`、`packages/shared`、冻结 ADR/原型、版本号或构建产物变更）。
- 旧偏好兼容性复用 WCL-1 的 `resourceLayoutStore.test.ts`、`navigationStore.test.ts`、`windowLayout.test.ts`（A1–A2 覆盖旧键仅继承折叠位、坏值/越界回落、刷新 rehydrate、跨键写入隔离），并随最终 `pnpm check` 再次通过；WCL-6 仅改文档，无代码/偏好逻辑变更。
- 按人类批准的精简标准未创建回退工作树、未实际撤销提交、未启动旧版本、未重演阶段 4/5 回退演练。

### 首轮失败、复跑与未验证项

- 首次失败与修复均已保留在各任务记录：WCL-1 新测试复现 2 处坏值迁移失败后修复并重跑通过；WCL-3 新增清理静态断言首轮按预期失败后完成清理通过；WCL-5 新 E2E 首轮因测试误判隐藏面板应卸载失败，原样复跑通过（产品行为符合规格）。最终三套 E2E 与 `pnpm build` 本轮无失败、无跳过（除仓库既有跳过项）；未修改断言或超时掩盖失败。
- 未验证范围：真实 iOS Safari / Android Chrome、真实软键盘与输入法、硬件安全区、读屏、真实 200% 浏览器缩放按发布前补验清单保留；真实 Provider 长任务、外部网络、真实 PM2 生产服务不在本阶段重验；未重跑阶段 1–5 全量视觉矩阵与历史基线。
- 人类结论：**2026-12-24 人类负责人确认阶段 6 与阶段 7 联合验收收口**。阶段 6 正式 `done`，未合入 `main`、未推送、未发布、未改版本号或打 Tag。

## 执行记录

### WCL-5 跨模块连续性回归（2026-12-23）

- 现状核对：`WorkspaceContinuity.test.tsx` 已覆盖设置/自动化/运维路由切换时工作区挂载、快捷键阻断、终端面板隐藏与预览票据清空且不重复 resolve，但缺少真实服务下“对话未发送草稿 + 未保存文件”跨自动化/运维/手机工作空间往返的完整路径。既有 E2E/单测已覆盖 A5/A6 反例：终端双观察者隐藏续读/显式终止（`terminals.spec.ts`）、隐藏/恢复不重复建资源、预览一次性票据隐藏清空与不重复签票及设置隐藏（`phase4-resources.spec.ts`）、认证失效卸载私有视图（`settings-navigation`/`service-ops`/`conversation-workspace` E2E 与 `auth-continuity.test` 迟到旧会话结果隔离）、审批过期/未同步阻断/409 竞态（`phase3-corrective.spec.ts` 的 S4 系列、`stalePending`/`timelineApproval`）。
- 新增自动化真实服务用例：`e2e-auth/settings-navigation.spec.ts` 新增 `keeps unsent draft and unsaved file across automation, ops and mobile workspace`。步骤与断言：临时项目会话填写未发送草稿并编辑 `note.txt` 不保存（脏标记 ●、内容保留）→ 进入自动化 → 切运维 → 返回工作空间 → 切 390×844 打开手机“工作空间”→ 返回对话 → 再进工作空间并保存 → 再次返回对话。全程断言草稿与文件内容/脏标记保留、WebSocket 连接数不增加（不重复订阅）、桌面与手机均无横向溢出、返回与保存按钮可达、保存后磁盘内容更新且脏标记消失。复用该文件已有 `api`/`replaceEditor` 辅助与清理流程。
- 验证：
  - 新增用例首轮：因测试误断言隐藏的 `[data-conversation-pane]` 应卸载而失败（实际按规格保持挂载并隐藏）；改为 `toBeHidden` 后原样复跑 1/1 通过，未修改产品代码。
  - `LARNESS_E2E_PORT=3760 LARNESS_E2E_PREVIEW_PORT=3761 pnpm exec playwright test -c playwright.auth.config.ts e2e-auth/settings-navigation.spec.ts` → 5/5 通过（含新增用例与认证失效卸载用例）。
  - `pnpm --filter @larness/web test:file src/features/management/WorkspaceContinuity.test.tsx src/features/auth/auth-continuity.test.tsx src/features/chat/DraftRecovery.test.tsx src/stores/stalePending.test.ts src/stores/timelineApproval.test.ts` → 5 文件 41 项通过。
  - 未发现需要修复的规格范围内产品缺陷。

### WCL-4 无引用依赖清理（2026-12-23）

- 审计范围：`apps/web/package.json`、`packages/ui/package.json` 全部直接依赖；全仓 `rg`（源码、Mock、测试、构建配置、E2E、脚本）、`pnpm --filter @larness/web why` 与锁文件 importer/snapshot。
- 删除：`apps/web` 中 7 项无直接导入的依赖：`react-rnd`、`@radix-ui/react-dialog`、`@radix-ui/react-dropdown-menu`、`@radix-ui/react-tabs`、`@radix-ui/react-tooltip`、`clsx`、`tailwind-merge`。后四类 Radix 与 `clsx`/`tailwind-merge` 仅由 `packages/ui` 源码消费并在该包声明，移除 Web 重复声明后由 workspace 包正常解析。
- 保留：`packages/ui` 的 4 个 Radix 包、`clsx`、`lucide-react`、`tailwind-merge` 及 React peer/dev 依赖均有直接消费者；`apps/web` 其余依赖（Monaco、xterm、图标主题、React、Router、Query、Zustand 等）均核对到导入或构建配置。`react-rnd` 无任何运行时、构建、测试或 Mock 引用，`why` 仅列出直连 `apps/web`。
- 锁文件：仅删除 Web importer 的 7 条声明与 8 个失去唯一消费者的包（`react-rnd`、`re-resizable`、`react-draggable`、`prop-types`、`loose-envify`、`object-assign`、`react-is@16.13.1`、`tslib@2.6.2`），无新增行、无版本升级。
- 验证（隔离临时副本 `/private/var/folders/.../opencode/wcl4-install-*`，验证后已删除）：`pnpm install --frozen-lockfile --offline --ignore-scripts`（lockfile up to date）、`pnpm --filter @larness/web typecheck`、`pnpm --filter @larness/web build`（Vite production build，4802 modules，仅有既有 chunk 体积提示）均通过；当前工作区 `pnpm install --frozen-lockfile --offline --ignore-scripts` 同样通过。依赖删除后 `pnpm check` 全量通过。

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

### WCL-6 集成验收与兼容性检查（2026-12-23）

- 当日状态：`review`（2026-12-24 联合验收后已转为 `done`）。完成 A1–A8 汇总、最终工程门禁、构建、三套 E2E、3 张代表截图实看、秘密扫描、Git 可回退性只读预检与文档同步；实现提交见上方汇总，文档提交见本记录所在提交。未修改服务端/共享包/冻结 ADR/原型/版本号，未推送/合并/发布。

真实 iOS Safari、Android Chrome、软键盘、系统返回、安全区、读屏和真实缩放留发布前补验。
