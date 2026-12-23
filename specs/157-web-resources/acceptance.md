# 阶段 4 验收记录 · Web 重构阶段 4（资源工作区）

> 状态：**`done`**。2026-12-23 人类负责人确认阶段 4 验收通过，RES-1～RES-8 正式收口。见[最终确认](#10-最终确认)。此前执行记录保留当时状态。
> 分支 `task/157-web-resources`，基线 `e805f28a`（阶段 3 收口）。测试/视觉统一使用隔离端口 3740/3741 与临时数据目录，避开阶段 5 并行 worktree 与真实用户数据。

## 1. 进度

- RES-1：`done`（2026-12-22，功能审计/规格/计划/任务/视觉验收方案建立；文档提交 `6f2d7ba4`）。
- RES-2：`done`（2026-12-22，资源工作区外壳/布局偏好/响应式分栏/移动端全屏；`56ded6bf`；视觉 Review A 并入 RES-8 实看）。
- RES-3：`done`（2026-12-22，文件面板/文件树/编辑器/传输子视图与视觉迁移；`3a526368`；Review B 并入 RES-8）。
- RES-4：`done`（2026-12-22，Git 主 Tab/分段/Diff Tabs/响应式与视觉迁移；`f6587bbf`；Review C 并入 RES-8）。
- RES-5：`done`（2026-12-22，终端主 Tab/隐藏保活/移动快捷栏与视觉迁移；`da60db8f`；Review D 并入 RES-8）。
- RES-6：`done`（2026-12-22，服务与预览工作区/真实进程与隔离预览迁移；`1109ba20`；Review E 并入 RES-8）。
- RES-7：`done`（2026-12-22，旧入口清理、选择器等价迁移、`e2e-auth/phase4-resources.spec.ts` 与三套 E2E 更新；Review F 记录并入本文件与 `tasks.md`/`feature-inventory.md`）。
- RES-8：`review`（2026-12-22，视觉矩阵/gate/清单/精选基线、前序回归、全量门禁、秘密扫描、回退演练与验收材料完成；等待独立验收，不标 `done`）。

## 2. 环境与验证基线

- 日期：2026-12-22；本机 macOS arm64，Node v24.22.2，pnpm 10.34.9，Playwright 1.65.0（bundled Chromium；视觉固定 locale zh-CN / timezone Asia/Shanghai / DPR 1 / reduced-motion / 固定客户端时间 `2026-12-22T10:00:00.000Z`）。
- 隔离与数据安全：Mock E2E web 端口 3740；Auth/Prod E2E server 端口 3741、preview 3740；视觉脚本 server 3741 / preview 3740；`e2e-server.ts` 与视觉夹具分别创建临时数据目录/临时项目仓库，不写入真实用户数据目录；不运行同端口并发套件。
- 最终门禁（候选工作树，最新代码与文档）：
  - `pnpm check`：退出码 0（`check:artifacts`、`check-artifacts.test`、`biome ci .`、typecheck 与全量测试通过；Web 151 文件/966 项、Agent 8 文件/80 项+1 跳过、Server 229 文件/1384 项+15 跳过）
  - `pnpm build`：退出码 0（`pnpm typecheck` + server 四入口 + web production build；保留既有 >500KB chunk 体积提示）
  - `pnpm test:e2e`（Mock Chromium，`LARNESS_E2E_WEB_PORT=3740`）：27/27 通过（15.0s）
  - `pnpm test:e2e:auth`（真实 Server + Vite dev，`LARNESS_E2E_PORT=3741 LARNESS_E2E_PREVIEW_PORT=3740`）：71/71 通过（12.0m；含纠偏后的 phase3-corrective S5、phase4-resources 桌面/服务/移动/跨项目回归）
  - `pnpm test:e2e:prod`（真实 Server + production build，同隔离端口）：71/71 通过（6.5m；纠偏后干净全量）
  - `node scripts/visual-stage4.mjs`（production build，完整模式）：`FULL conclusion=passed`：77/77 状态稳定（两次 SHA-256 一致）、0 状态失败/0 expectedErrors、71/71 对比度检查、冻结原型 9/9、阶段 4 精选 22 基线（`baselines/stage4-v2/`，固定校验 22 个精选 ID 集合、文件哈希、provenance/sourceCommit 祖先关系与本地 clean 证据交叉校验）+ 历史阶段 2 基线哈希完整（regression passed）、秘密扫描 4 文本 + 86 PNG 元数据 0 命中
  - `node --test scripts/visual-stage4-gate.test.mjs`：13/13 通过（状态集合缺失/重复/非法/多余、预期 manifest、基线缺失/哈希变化、partial 不得冒充完整通过、对比度、触控、预览隔离、基线 provenance 正反例、`clean=true` 强制空工作树状态 SHA-256、精确 22 个精选基线 ID 集合与本地证据 commit/worktree 交叉校验正反例等 gate 负例）。
  - `node scripts/visual-stage4.mjs --scan-only`：`text=4 png=86 hits=0`（通过）
  - `pnpm check:artifacts`、`git diff --check`：均通过（暂存后复核无生成产物/秘密/历史基线改动；`git diff --check` 无输出）
- 偶发与复跑记录：
  - 历史记录：Auth 全量首跑因 RES-7 收尾阶段已发现的夹具/真实时序问题失败：`files.spec.ts` 文件树新增 scope 行后原空白点击坐标落在行/分隔条命中带（改为顶部空白 padding x=12,y=4 并验证 sticky 工具栏 y 不跳变）；`conversation.spec.ts` 视口缩窄后立即取 boundingBox 的既有布局竞态（改为 `expect.poll` 保留视口边界断言）；`phase3-corrective.spec.ts` S3 停止竞态（提交中 `turn.id` 尚未返回；最终改为在 `timelineStore` 记录 pending 停止意图并在 `createTurn` 返回后立即取消，Composer 停止按钮恢复可点，见 Review F 修正；首次回退禁用按钮的方案已废弃）；以及终段 `terminals`/`web-search` 的 `registerPasskey` 超时（根因：全量套件累计 Passkey 超过 Chromium `excludeCredentials` 64 条上限，`phase4-resources.spec.ts` 新增测试在 `afterEach` 只回收本测试新建 Passkey，不改产品/服务端；单文件与串行复跑均通过）。最终干净全量结果见上。
  - 历史记录：首轮 Mock E2E 的 `conversation-theme.spec.ts` 停止按钮点击被禁用拦截，已随 Composer 停止逻辑修复并通过；后续隔离端口全量通过。
  - 历史记录：既有阶段 3 记录的 `files.spec.ts` 目录滚动/右键偶然时序与 `m1.spec.ts` 流式到达偶发不在本切片新增，必要时单跑核对，未弱化断言；本轮最终全量结果见上。
  - 独立验收门禁偶发复现与复验（2026-12-22）：
    - Web happy-dom worker OOM：用旧 Web 配置（`maxWorkers: 4`、无显式 `execArgv`）在受限堆 `NODE_OPTIONS=--max-old-space-size=64 pnpm --filter @larness/web exec vitest run --config vitest-old.tmp.config.ts src/components/sections/FileTreePanel.test.tsx` 复现 `Worker exited unexpectedly with signal SIGABRT`（`FileTreePanel.test.tsx` 0 test）；改为显式 `pool: "forks"`、`maxWorkers: 2`、`execArgv: ["--max-old-space-size=4096"]` 后同一命令（同 64MB `NODE_OPTIONS`）`FileTreePanel.test.tsx` 22/22 通过，全量 Web 151 文件/966 项通过。保留全部业务断言，未改测试代码。
    - Server FSEvents/m2-poc：根因是 `waitFor` 先判 wall-clock deadline 再检查条件，worker 被调度饥饿跨过 15s deadline 时即使事件已观察也会抛 `PoC timeout`；改为先检查条件再判 deadline，保留“必须收到事件”的全部业务断言，并新增 `waitFor(() => true, ..., -1)` deadline 回归用例；`m2-poc.test.ts` 5/5 通过，全量 Server 229 文件/1384 项+15 跳过通过。
    - 此前记录：最终提交后原样复跑 `pnpm check` 的一次运行在 Web 测试阶段出现 `Tests 958 passed (959)` / `Errors 1 error`（无断言失败明细，疑似既有 happy-dom 测试环境偶发）；未改测试或代码，立即原样复跑退出码 0（Web 151 文件/966 项、Agent 8 文件/80 项+1 跳过、Server 229 文件/1384 项+15 跳过）。
- 视觉证据（本地，不提交）：`.artifacts/visual/157/` — `manifest.json`（77 状态与双哈希；当前干净完整重跑记录 `worktree.clean=true`、`statusSha256=e3b0c442…` 空工作树，与基线 provenance 交叉校验）、`geometry-contrast-report.json`（77/77 stable、0 状态失败、71 项对比度检查 0 失败）、`prototype-comparison.json` + `prototype-side-by-side/`（9/9 冻结原型并排）、`regression.json`（22 个阶段 4 精选基线哈希 + 8 个历史阶段 2 回归样本哈希完整）、`secret-scan.json`（4 文本 + 86 PNG 元数据 0 命中）、`screens/` 77 张。当前仓库精选基线见 `specs/157-web-resources/baselines/stage4-v2/`（22 PNG + `manifest.json` + `README.md`，provenance 指向 clean commit `7f074824`、`capturedAt=2026-12-23T00:56:00.745Z`、空工作树状态 SHA-256；旧 `baselines/stage4/` 作为 v1 只读保留）。采集期间旧 dirty 证据保留在 `.artifacts/reports/157/pre-rerun-visual-manifest.json`（`e8fa474d`、`clean=false`、`statusSha256=8722c1b7…`），已由上述 clean 重跑取代；22 张精选 PNG 与两次采集逐字节一致。预期状态清单 `baselines/stage4-expected-states.json`（count=77）。

## 3. 验收场景结果（A1–A8）

- **A1 桌面分栏、全宽、折叠与比例**：`resourceLayoutStore.test`、`ResourceSplitter.test`、`ResourceWorkspace.test`、`WorkspaceShell.test`、`resourceGit.integration.test` 与 `e2e-auth/phase4-resources.spec.ts`（桌面布局偏好写入独立 `larness.resource-layout.v1`、不写旧键、比例/全宽/折叠/文件树刷新恢复）通过；视觉 `layout-{320x568..1920x1080}-{light,dark}`、`layout-fullwidth-*`、`layout-collapsed-*`、`layout-tree-hidden-*` 双哈希/几何/触控/对比度通过。
- **A2 窄容器与移动端资源页**：`ResourceWorkspace`/`ResourceResponsive` 相关测试、`phase4-resources.spec.ts` 移动往返/工作区系统返回、`settings-navigation.spec.ts` 移动抽屉/外观返回/overlay 返回通过；视觉覆盖 768×1024（窄面板图标 Tab 不截断）、1024×768、移动 320/375/390/430 浅/深/系统主题、横屏 844×390/700×390、短视口 390×420、安全区 47/34/24/24；实际查看并修正 768 窄面板主 Tab 文案截断（容器查询 ≤620px 图标化）、移动资源页触控热区全部 ≥44px。
- **A3 文件、草稿与传输**：`FileTreePanel.test`、`ResourceFilesPanel.test`、`FileWindow.interaction.test`、`FileLifecycle.test`、`TransferWindow.test`、`store.test` 与 `e2e-auth/files.spec.ts`（真实字节/冲突比较/关闭确认/本地视图/下载上传拖放粘贴/窄容器/QuickOpen/图标/文件树定位与空白取消）、`phase4-resources.spec.ts` 文件编辑与传输子视图通过；视觉 `files-tree`/`files-editor`/`conflict`/`transfers` 双主题通过；实际查看并修正文件树 scope 标签被工具栏挤压截断为“资…”（独立 sticky scope 行 + 工具栏保持 32px 与毛玻璃、移动树布局）。
- **A4 Git 工作区**：`ResourceGitPanel.test`、`resourceGit.integration.test`、`GitChangeTree.test`、`GitHistoryPanel/List.test`、`DiffView.test`、`e2e-auth/git.spec.ts` 与 `phase4-resources.spec.ts` Git 可见性/分段通过；视觉 `git-changes/history/diff` 浅深通过；实际查看并修正桌面 Diff 打开时左侧更改列表因 `active=false` 停在“读取 Git 状态…”（桌面并排时列表保持读取/轮询，移动隐藏 Diff 页时暂停），Harness 等待 Git 列表加载后再截图。
- **A5 终端生命周期与输入控制**：`ResourceTerminalPanel.test`、`TerminalQuickKeys.test`、`LiveTerminalView`/`TerminalLifecycle`/`TerminalEntry`/`Close` 现有测试、`e2e-auth/terminals.spec.ts`（双观察者/独占租约/隐藏恢复/终止失败/终态/重命名）、`phase4-resources.spec.ts` 移动终端快捷栏/隐藏恢复通过；视觉 `terminal-running/ended/unavailable/disconnected` 与 `mobile-terminal` 通过；Review D/F 修正移动 Tab 关闭热区 36→44px、终端 Tab 44px，视觉夹具对终端名做确定性命名并脱敏真实 hostname/用户名。
- **A6 服务与预览隔离**：`ServiceWindow.test`、`ResourcePreviewPanel.test`/`.isolation.test`、`BrowserView.hidden.test`、`PreviewResultCard.test`、`e2e-auth/phase4-resources.spec.ts`（真实 `process serve/hold` 夹具、停止确认、预览一次性票据/POST bootstrap/独立来源/错误刷新/不重复签票）通过；视觉 `services-list/detail`、`preview-list/live/error`、`mobile-*` 通过；Review E 修正预览错误态地址栏停在“解析预览来源…”→“预览不可用”，移动服务刷新/返回/预览按钮 ≥44px；夹具脱敏本机路径/临时夹具路径/服务端口与 PID/时间，显示地址栏掩码随机预览 origin，iframe sandbox/referrerPolicy/ticket 断言通过且秘密扫描 0 命中；独立验收后补服务面板跨项目重置与设置隐藏轮询停止回归。
- **A7 跨作用域、连续性、权限与失败边界**：`phase4-resources.spec.ts` 跨项目隔离/切换设置保持草稿/已打开视图；`default-workspace.spec.ts`、`conversation-workspace.spec.ts`、`settings-navigation.spec.ts`、`m1.spec.ts`、`phase3-corrective.spec.ts` 覆盖设置隐藏、认证失效清理、草稿/终端/预览连续性；`ResourceWorkspace`/`resourceLayoutStore` 覆盖损坏偏好回落、失效目标回落、非仓库隐藏 Git、隐藏面板 inert/aria-hidden；`WorkspaceContinuity` 覆盖设置隐藏时资源工作区/终端/预览 `visible/active=false` 与 ticket 输入清空；`WorkspaceShell` 覆盖移动 Escape 经 overlay history 清理 guard；认证流程与全流程秘密扫描（页面文本/localStorage/URL 无 `sk-e2e`）通过；视觉秘密扫描 0 命中，未改服务端授权/契约/预览隔离策略。
- **A8 视觉、回归、构建与门禁**：完整 `node scripts/visual-stage4.mjs` 77 状态双哈希稳定、0 几何/触控/对比度失败、9/9 冻结原型并排、22 精选基线（`stage4-v2`，含 provenance 校验）+ 8 历史基线哈希完整、秘密扫描 0；`pnpm check`、`pnpm build`、Mock/Auth/Prod 三套 E2E 通过并记录；回退演练通过；无服务端产品/协议契约/依赖/冻结原型/历史基线改动（仅 m2-poc 测试夹具修正 waitFor deadline 竞态）；未 push/merge/release/改版本/进入阶段 5–6（详见 §2、§6）。

## 3.1 独立验收纠偏与真实偏差（2026-12-22，保持 `review`）

独立验收发现的问题已全部修复并补测试；同时校正计划/验收记录中与真实实现不符的描述：

- **偏差记录**：
  - 未拆出计划中的 `components/resource/ResourceHeader.tsx` 与 `ResourceMobileBar.tsx`，桌面资源头部与移动顶栏内联在 `ResourceWorkspace.tsx`（行为由组件/E2E 覆盖）。
  - 未实现“更多/关闭全部”批量关闭 UI 入口；`WindowCloseDialog` 组件与 `windowStore.closeRequest` 批量关闭 store 语义保留并有 `WindowClose.test`，但资源工作区没有触发入口。单 Tab 关闭（`WindowTabs`）与桌面头部“关闭当前文件”均走脏稿确认；不宣称已提供批量关闭入口。
  - 计划中“终端/服务/预览隐藏时停止轮询/释放租约”在设置页隐藏根场景由 AppShell 传 `visible/active=false` 实现（见下）；`LiveTerminalView` 状态/输出轮询随 `visible` 停止，服务列表/详情/输出与预览列表轮询随 `active` 停止。
- **纠偏实现与回归**：
  1. 头部“关闭当前文件”：脏稿设置 `useFileDraftStore.closeRequest` 走 `FileLifecycle` 保存/放弃/取消；保存失败保留 Tab 与草稿；干净文件直接关闭。测试：`ResourceWorkspace.test`（取消/保存失败/放弃/干净关闭）、`phase4-resources.spec.ts`（真实保存失败保留与成功后关闭）。
  2. 设置页隐藏：`AppShell` 以 `resourceActive = resourceVisible && !inManagement` 传入 `ResourceWorkspace`；`ResourcePanel` 的 `active` 受 `visible` 约束；`LiveTerminalView` `refetchInterval` 随 `visible`；服务与预览面板 `active=false`；预览隐藏 ticket 输入清空且不重复 resolve。测试：`WorkspaceContinuity.test`（终端/预览设置隐藏与恢复）、`phase3-corrective.spec.ts` S5（改为隐藏时 `inactive`、服务端租约释放、状态轮询停止、晚到 lease 不抢焦点、返回恢复 `active`）、`phase4-resources.spec.ts`（设置隐藏预览 ticket/服务详情轮询）。
  3. 服务面板跨项目：`ServiceWindow` 以 `key={projectId:resourceId}` 重建进程面板，切换项目重置详情/日志选中；测试：`ServiceWindow.test`、`ResourcePreviewPanel.test`、`phase4-resources.spec.ts`（项目 B 不显示项目 A 进程详情/日志/预览目标）。
  4. 移动端 Escape：AppShell 持有 `useOverlayHistory(mobileWorkspaceOpen, closeMobileWorkspace)`，Escape 调用 dismiss 清理 guard；测试：`WorkspaceShell.test` 与 `phase4-resources.spec.ts` 移动 Escape 后 history overlay 清除并可重新进入。
  5. 视觉基线 provenance：新增版本化只读基线 `baselines/stage4-v2/`（旧 `baselines/stage4/` 不修改），记录真实 clean commit、工作树状态 SHA-256、环境与本地证据路径，移除不存在的 `sourceManifestSha256`；独立验收复验发现原 provenance 引用的 `e8fa474d` 采集实际为 `clean=false`/`statusSha256=8722c1b7…`（本地证据保留于 `.artifacts/reports/157/pre-rerun-visual-manifest.json`），已按当前干净 HEAD `7f074824` 完整重跑（`capturedAt=2026-12-23T00:56:00.745Z`、`clean=true`、`statusSha256=e3b0c442…` 空）并更新 manifest/README 与本地证据说明，22 张精选基线逐字节一致且未覆盖；`visual-stage4-gate.mjs` 在 `clean=true` 时强制 `statusSha256=sha256("")`、完整 gate 固定校验 22 个精选基线 ID 集合、并在本地 `.artifacts/visual/157/manifest.json` 存在时交叉校验其 commit/worktree 与 baseline provenance；`visual-stage4.mjs` 记录 `worktree` 状态并校验 provenance 与 sourceCommit 祖先关系；gate 单测补正反例（13/13）。
  6. 门禁偶发：Web Vitest 显式 `pool: "forks"`、`maxWorkers: 2`、`execArgv: ["--max-old-space-size=4096"]` 控制 happy-dom 峰值内存；`m2-poc` `waitFor` 先检查条件再判断 deadline，避免 worker 被调度饥饿跨过 deadline 时误报已到达事件；保留全部业务断言并新增 deadline 回归用例；复现与复验记录见 §2。
  7. 清理 `resourceWorkspaceStore` 无效 ternary 与未使用 `setMobileWorkspaceOpen`；文档同步上述偏差。

### A1–A8 / R-1–R-14 真实映射

| 场景/需求 | 实际实现与证据 | 偏差/说明 |
|---|---|---|
| A1 / R-2、R-3 | `resourceLayoutStore.test`、`ResourceSplitter.test`、`ResourceWorkspace.test`、`phase4-resources.spec.ts` 桌面偏好/分隔条/全宽/折叠/刷新恢复；视觉 layout/fullwidth/collapsed | 无 |
| A2 / R-4 | `ResourceWorkspace.test`、`ResourceMobileTabs.test`、`WorkspaceShell.test`、`phase4-resources.spec.ts` 移动往返/系统返回/Escape guard；视觉移动矩阵 | 移动顶栏内联在 `ResourceWorkspace`（无 `ResourceMobileBar.tsx`） |
| A3 / R-6、R-7 | `FileTreePanel.test`、`ResourceFilesPanel.test`、`FileWindow.interaction.test`、`FileLifecycle.test`、`ResourceWorkspace.test` 头部关闭、`files.spec.ts`、`phase4-resources.spec.ts` 编辑/保存失败关闭/传输；视觉 files/conflict/transfers | 无 |
| A4 / R-8 | `ResourceGitPanel.test`、`resourceGit.integration.test`、`Git*`/`DiffView.test`、`git.spec.ts`、`phase4-resources.spec.ts`；视觉 git changes/history/diff | 无 |
| A5 / R-9 | `ResourceTerminalPanel.test`、`TerminalQuickKeys.test`、`TerminalLifecycle/Entry/Close`、`terminals.spec.ts`、`phase3-corrective` S5（设置隐藏断开/释放租约/停止轮询/恢复）；视觉 terminal/mobile | 无 |
| A6 / R-10、R-11 | `ServiceWindow.test`（含跨项目重置）、`ResourcePreviewPanel.test`/`.isolation.test`、`BrowserView.hidden.test`、`phase4-resources.spec.ts` 真实进程/预览/设置隐藏/跨项目；视觉 services/preview | 无启动/登记/PM2 能力 |
| A7 / R-1、R-5、R-13 | `resourceWorkspaceStore.test`、`ResourceWorkspace.test`、`WorkspaceContinuity.test`、`phase4-resources.spec.ts` 跨项目/设置连续性/秘密扫描、`default-workspace/settings-navigation/m1/phase3-corrective` | 无批量关闭 UI 入口；单 Tab/头部关闭确认已覆盖 |
| A8 / R-14 | `pnpm check`、`pnpm build`、Mock/Auth/Prod E2E、`node scripts/visual-stage4.mjs`（77 状态、双哈希、原型并排、回归、秘密扫描）、gate 单测、回退演练；文档与契约同步 | 基线版本化更新为 `stage4-v2/`；旧 `stage4/` 只读保留 |
| R-12 | 旧 `ProjectResourceSidebar`/`WindowLayer`/`WindowFrame`/`ResourceDock` 已删除无生产引用；`WindowTabs` 复用；`WindowCloseDialog` 组件/store 测试保留 | **偏差**：无批量关闭 UI 入口；`ResourceHeader.tsx`/`ResourceMobileBar.tsx` 未创建 |

## 4. 视觉 Review 与接受差异

### 4.1 Review A–G 发现与修正（实际逐张查看）

- **Review A（外壳/分栏/移动）**：居中新草稿默认隐藏工作空间、打开任意资源后显示（`centeredWorkspaceOpen` 内存状态）；Composer 在居中/停靠间保持同一 DOM 稳定（`ws321-newchat-head` display:contents 等）；模型弹出菜单不被 dock 裁切（`.ws321-dock-inner overflow:visible`）；叠加浮层返回解析 React Router 包装的 `usr` state（`useOverlayHistory`）；768×1024 窄面板主 Tab 文案被截断/返回按钮挤压 → `.res321-desktop` 容器查询 ≤620px 图标化 Tab 并收紧 header 间距，视觉 gate 增加 header 溢出几何断言。
- **Review B（文件/冲突/传输）**：文件树 scope 文案在 240px 树下被 6 个工具挤压为“资…” → 移入独立 `.res321-tree-head` sticky 行（含 scope 行 + 32px 工具栏），工具栏保持 `role=toolbar`/32px/毛玻璃并保持滚动时 y 不跳变；移动文件树 scope + 工具行对齐；文件树空白点击 E2E 坐标迁移到顶部 padding（避开分隔条 4px 命中带）；冲突 banner/传输子视图实看通过。
- **Review C（Git）**：桌面 Diff 并排时左侧更改列表停在“读取 Git 状态…” → `ResourceGitPanel` 桌面保持更改/历史活动分段读取（移动 Diff 隐藏列表时仍暂停）；单测同步断言；历史 ref/merge 标记与 Diff 着色实看通过。
- **Review D（终端）**：终端深色面板/状态/断线与移动快捷栏实看；移动终端 Tab 关闭热区 36→44px、Tab 高度 44px；视觉夹具为各终端设置确定性标题，并脱敏真实提示符用户名/主机名；剩余深色对比度检查通过。
- **Review E（服务/预览）**：预览 resolve 失败后地址栏仍显示“解析预览来源…” → 错误态显示“预览不可用”（保留“无法访问”+刷新，不泄露底层错误）；移动服务刷新/返回/预览按钮由 32/28px 提升至 44px；服务详情真实本机命令路径/启动时间、侧栏真实主机名在视觉证据中脱敏；预览实时 iframe 与随机 origin 地址栏掩码稳定双哈希。
- **Review F（真实业务 E2E/清理）**：删除旧 `ProjectResourceSidebar`/`WindowLayer`/`WindowFrame`/`WindowContent`/`useWindowTitle`/`ResourceDock` 及无引用测试，新增 `resourceGit.integration.test`；Composer 提交释放 token 修复；真实 E2E 选择器等价迁移；`phase4-resources.spec.ts` 真实进程/预览/移动/跨项目闭环；Auth/Prod 全量失败根因逐一修复：文件树 sticky 行导致 E2E 空白点击/滚动几何变化、视口 resize 布局竞态（poll 保留断言）、Composer 停止竞态（`timelineStore` 保存 pending 停止意图并在 `createTurn` 返回后立即 `cancelTurn`，新增 `SendLifecycle` 单测；停止按钮保持可点）、全量 Passkey 超过 Chromium 64 条 `excludeCredentials` 上限（`phase4-resources` afterEach 仅回收新增测试 Passkey）。
- **Review G（完整矩阵/工具/门禁）**：视觉脚本稳定采集双哈希（允许最多 3 次重试吸收首帧布局/纹理落定，仍要求连续两次一致；默认串行捕获状态并使用 `--deterministic-mode`、`--run-all-compositor-stages-before-draw`、`--disable-partial-raster`、`--force-color-profile=srgb`、`--disable-lcd-text`、`--disable-gpu` 等参数固定 Chromium 的矢量图标/文本抗锯齿与合成时序，压力复跑单状态哈希稳定）；冲突状态串行移出并发阶段并在每次捕获后恢复被修改的 fixture 文件，防止污染 Git 列表截图；移动截图使用固定 Android Chrome UA，避免 macOS+touch 被 Monaco 误判为 iPad 显示键盘覆盖按钮；Git 列表/DOM 等待与随机 origin/本机路径/主机名/时间脱敏；触控几何断言扩展为所有可见 button/tab/link ≥44px；新增 header 溢出断言。

### 4.2 冻结原型并排与接受差异

- 并排图：`.artifacts/visual/157/prototype-side-by-side/` 9 组（collab 1024/1280/1440 浅深/1920 深，mobile files 390 浅深，mobile services 390 浅深），左侧为未修改的 `docs/prototypes/ui-redesign/v3.2.1/` 截图，右侧为 production build；全部实际打开对照，布局层级、主 Tab、圆角面板、分栏边界、文件树/编辑器、Git 分栏、深色终端、移动顶栏/底栏/安全区/服务列表与原型一致。
- 接受差异：侧栏保持阶段 3 的 272/64 语义（不采用原型自动收起）；compact/narrow 阈值按实测主面板宽度（759↔760、959↔960）；原型示例含模拟服务/假重启/演示文件，本实现使用真实隔离夹具（文件树仅含合成文件、真实 PTY/进程）；视觉证据中的 hostname/路径/临时夹具路径/时间/终端标题/服务夹具端口与 PID 做确定性脱敏，不改变生产行为。

## 5. 功能与连续性回归

- 阶段 1–3 代表视觉回归：`reg-login`、`reg-appearance`、`reg-models`、`reg-new-chat`、`reg-mobile-settings` 五状态通过；历史阶段 2 回归基线（`specs/156-web-conversation-workspace/baselines/stage2-155/` 8 样本）哈希完整未改；本次只新增阶段 4 自有的 22 张精选基线，不覆盖任何历史基线。
- 阶段 0–3 单元与 E2E 回归：全仓 `pnpm check` 通过（Web 966 项、Agent 80 项+1 跳过、Server 1384 项+15 跳过）；Mock 27/27；Auth/Prod 全量 71 项通过（见 §2）。旧浮窗/Dock/旧三栏测试按 `feature-inventory.md` §3/§5 等价替换为资源工作区 Shell/主 Tab/常驻隐藏/Vite+真实 Server E2E，保留业务/安全/失败/生命周期断言。
- 范围核查：`apps/server` 产品源码/迁移/契约、`packages/shared`、依赖/lockfile、`docs/prototypes/ui-redesign/v3.2.1/`、历史基线 `specs/156-web-conversation-workspace/baselines/` 与旧 `specs/157-web-resources/baselines/stage4/` 零改动；独立验收第 6 项仅修改测试夹具 `apps/server/scripts/m2-poc/system.ts` 与 `apps/server/test/resources/m2-poc.test.ts`（`waitFor` deadline 竞态与回归用例），不改服务端产品逻辑；`docs/contracts/resource-views.md` 仅更新现行展示规则文档，无 REST/WS/IPC/DB/配置契约变更；阶段 5 模块（`features/jobs`、`features/serviceOps`、`JobsDialog`、`ServiceOpsDialog` 等）未改；秘密扫描（视觉证据 + E2E 页面文本/localStorage/URL）0 命中。

## 6. 回退演练

在隔离临时 worktree（仓库外临时目录，不改主工作树）从 RES-8 提交开始，使用 `git revert --no-commit` 逆序演练：

- RES-8 → RES-7 `6f571a10`：`git write-tree` = `7291c203acdedb28d8887bbd9c4f05c287258eb4`（RES-7 树），无未跟踪/未暂存文件。
- RES-7 `6f571a10` → RES-6 `1109ba20`：树 `a2e3fc2a346ff55df02b614618e704afd1f46106`。
- RES-6 `1109ba20` → RES-5 `da60db8f`：树 `f069115323f88714b288311f2c7336177d28ac11`。
- RES-5 `da60db8f` → RES-4 `f6587bbf`：树 `ca78c02490d8a640b1ee5b73dc725713357927f3`。
- RES-4 `f6587bbf` → RES-3 `3a526368`：树 `c1759ebee622b4673fa26663aca23b3848a5b99e`。
- RES-3 `3a526368` → RES-2 `56ded6bf`：树 `54df74bbea3f920dc828e8da9c5995470e82bec0`。
- RES-2 `56ded6bf` → RES-1 `6f2d7ba4`：树 `820b1721c862849c180e5ffd19e2917619797400`（阶段 4 规格文档树）。
- RES-1 `6f2d7ba4` → 阶段 3 基线 `e805f28a`：树 `bd011fc0c0f4f54775a56a09182967777b962768`，与 `e805f28a^{tree}` 精确一致，无未跟踪/未暂存文件。

回退后 `apps/server`、`packages/shared`、`docs/prototypes/ui-redesign/v3.2.1/`、历史基线 `specs/156-web-conversation-workspace/baselines/` 与基线零差异；逆序 diff 中没有清理 `larness.nav.v1` / `larness.windows.v2` / `larness.resource-layout.v1` 偏好的操作，不重放写操作、不触碰资源/PTY/服务/真实用户数据；隔离 worktree 已移除，主工作区保持干净。

> 2026-12-22 独立验收纠偏提交（`6493e072`、`e8fa474d` 及版本化基线 `stage4-v2/` 提交）位于 RES-8 提交之后；上述逆序回退演练仍针对 RES-1～RES-8 阶段实现树，未重新执行包含纠偏提交的完整回退演练。纠偏为前端修复/测试、视觉脚本与版本化基线新增，不触碰服务端产品逻辑、契约、依赖、冻结原型或历史基线。

## 7. 未验证项（按 Q13/环境边界）

- 真实 iOS Safari / Android Chrome、真机动态视口/dvh、真实软键盘与输入法候选窗、系统返回手势、真实非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台未验证；Chromium 视口/主题/安全区/UA 模拟不冒充真机通过。
- 真实 Provider 流式长任务与外部网络、真实 PM2 服务与公网预览（阶段 5/发布前）不在本切片验证范围；本切片仅用隔离真实 Server + 合成 Provider/进程/预览夹具。
- 真实人类独立视觉验收与签字仍在 `review` 阶段等待；`apps/web/dist` 的构建产物体积提示（chunk >500KB）为既有提示，非本次回归。

## 8. 验收材料路径

- 规格：[spec.md](spec.md) · 计划：[plan.md](plan.md) · 任务：[tasks.md](tasks.md) · 功能审计：[feature-inventory.md](feature-inventory.md) · 视觉方案：[visual-acceptance.md](visual-acceptance.md)
- 视觉脚本：[`scripts/visual-stage4.mjs`](../../scripts/visual-stage4.mjs) · gate：[`scripts/visual-stage4-gate.mjs`](../../scripts/visual-stage4-gate.mjs) · gate 单测：[`scripts/visual-stage4-gate.test.mjs`](../../scripts/visual-stage4-gate.test.mjs)
- 预期状态清单：[`baselines/stage4-expected-states.json`](baselines/stage4-expected-states.json) · 当前精选基线：[`baselines/stage4-v2/README.md`](baselines/stage4-v2/README.md) / [`manifest.json`](baselines/stage4-v2/manifest.json)（旧 [`baselines/stage4/`](baselines/stage4/README.md) 只读保留）
- 本地视觉证据（不提交）：`.artifacts/visual/157/`（最新干净完整重跑的截图、`manifest.json`、几何/对比度、秘密扫描、原型并排、回归报告）；历史 pre-rerun dirty 证据 `.artifacts/reports/157/pre-rerun-visual-manifest.json`（仅留存对照，不作为 provenance 来源）；局部运行只写 `.artifacts/visual/157-partial/`。
- 真实业务 E2E：[`e2e-auth/phase4-resources.spec.ts`](../../e2e-auth/phase4-resources.spec.ts) 及更新后的 `files/git/terminals/default-workspace/settings-navigation/m1/conversation-workspace/phase3-corrective` 等；E2E 夹具：[`scripts/e2e-server.ts`](../../scripts/e2e-server.ts)。
- 资源视图契约：[`docs/contracts/resource-views.md`](../../docs/contracts/resource-views.md)。

## 9. 阶段 4 与 5 集成验收

2026-12-23，macOS arm64，Node 24.22.2，pnpm 10.34.9，Playwright Chromium。由 `e805f28a` 快进至 157 的 `410e033b`，再合入 158 的 `00a0a1f8`，合并提交 `f34a1b9d`。保留两侧连续性测试、E2E 辅助函数与规格索引。原工作树已删除，两分支及本地验收产物保留。

- `pnpm check` 通过，Web 1013、Agent 80、Server 1384 项通过，既有跳过共 16 项。`pnpm build` 通过，Vite 仍提示部分包超过 500 kB。
- Chromium 单 worker，独立端口与临时数据目录。`pnpm test:e2e --workers=1`（5760）27/27。生产套件使用同一暂存树的独立副本与本次构建，避免与 Auth 共用 IPC 路径。`pnpm test:e2e:prod`（3770/3771）首轮 74/76，命令输出等待和初始文件树可见性各超时一次，原样 `--last-failed` 复跑 2/2 通过，根因未确定。两项在 Auth 均首次通过。
- `pnpm test:e2e:auth`（3760/3761）首轮 74/76。S5 到期测试前置检查超出 650ms 窗口 1ms，阶段 4 文件测试等待列出文件 20s 超时（快照显示启动中）。两项在 Prod 首次通过，Auth 原样 `--last-failed` 复跑 2/2 通过。未修改断言或超时，未确认偶发原因。
- 生产构建抽查（3780/3781）在临时项目编辑 note.txt 不保存 → 自动化 → 运维 → 返回 → 手机工作空间，内容与未保存标记保留，页面无横向溢出。首次临时脚本误用桌面展开按钮，改用手机“工作空间”入口后通过。实看桌面 1440×900 和手机 390×844 各两张，见 `.artifacts/visual/157-158/`。日志与临时脚本见 `.artifacts/reports/157-158/`。
- `node --test scripts/visual-stage4-gate.test.mjs` 13/13。核实 `7f074824` 为本地完整采集提交 `410e033b` 的祖先，二者工作树均干净，来源校验通过，22 张 stage4-v2 PNG 与本地归档逐字节相同。未重跑历阶段全量视觉矩阵。
- 回退演练使用临时 Git 索引，从合并提交先逆应用阶段 5 合并差异，再逆应用阶段 4 全部差异，两次 `git write-tree` 分别与 `410e033b` 和 `e805f28a` 的树完全一致。未操作运行中资源。真机、读屏、真实 PM2 和外部模型未验，沿用发布前补验范围。

## 10. 最终确认

2026-12-23 人类负责人明确确认验收通过。阶段 4 与 RES-8 正式收口。以 §9 集成验收和 §3.1 偏差记录为准，保留首次失败、复跑结果和发布前真机补验范围。本次仅同步文档。
