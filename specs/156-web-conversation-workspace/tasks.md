# 任务卡 · Web 重构阶段 3（对话工作区）

[规格](spec.md) · [计划](plan.md) · [功能审计](feature-inventory.md) · [视觉验收](visual-acceptance.md) · [验收](acceptance.md) · [路线图](../ROADMAP.md)

> 状态：`done`。2026-12-22 人类负责人确认阶段 3 收口，见[最终验收](acceptance.md#14-最终验收)。各轮执行记录保留当时的审查状态。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| CONV-1 | 功能审计、规格与视觉验收方案 | 155 done | `done` |
| CONV-2 | 工作区外壳、持久侧栏与移动抽屉（Review A） | CONV-1 | `done` |
| CONV-3 | 新会话布局与 Composer（Review B） | CONV-2 | `done` |
| CONV-4 | 时间线、执行过程、成果与结算（Review C） | CONV-3 | `done` |
| CONV-5 | 待处理问答/审批、会话状态与断线（Review D） | CONV-4 | `done` |
| CONV-6 | 旧入口/选择器清理、E2E 更新与真实业务闭环 | CONV-5 | `done` |
| CONV-7 | 视觉全矩阵、前序回归、门禁、回退演练与验收材料（Review E） | CONV-6 | `done` |
| CONV-R1 | 独立验收纠偏：P1/P2/P3 行为、布局与回归测试 | CONV-7 | `done` |
| CONV-R2 | 完整视觉门禁、矩阵/夹具/基线与真实验收扩展（P2-04） | CONV-R1 | `done` |
| CONV-R3 | 纠偏验收记录、Review F 与状态同步 | CONV-R2 | `done` |
| CONV-R4 | 第二轮独立验收纠偏：P1 S1–S4、P2 Q1–Q2 行为/布局/触控/脱敏与回归 | CONV-7 | `done` |
| CONV-R5 | 第二轮独立验收纠偏：Q3/P3 视觉业务门禁、局部证据隔离与版本化矩阵清单 | CONV-R4 | `done` |
| CONV-R6 | 第二轮纠偏验收记录、Review G 与状态同步（保持 review） | CONV-R5 | `done` |
| CONV-R7 | 第三轮独立验收纠偏：P1 审批/问答 409 校准锁与事件顺序、P2 短屏重连/附件/错误码/回归与偶发根因 | CONV-7 | `done` |
| CONV-R8 | 第三轮纠偏验收记录、Review H 与状态同步（保持 review） | CONV-R7 | `done` |
| CONV-R9 | 第四轮独立验收纠偏：P1 换 WS 重连校准锁（同序号/前进、重试耗尽、停止、认证失效）与回归 | CONV-7 | `done` |
| CONV-R10 | 第四轮独立验收纠偏：P2 延迟 409 在草稿/会话切换与认证清理后的隔离与回归 | CONV-R9 | `done` |
| CONV-R11 | 第四轮独立验收纠偏：P2 视觉门禁禁用控件豁免收敛、正向附件断言与变异负例 | CONV-R10 | `done` |
| CONV-R12 | 第四轮纠偏验收记录、Review I 与状态同步（保持 review） | CONV-R11 | `done` |
| CONV-R13 | 第五轮独立验收纠偏：P1 全入口发送/重试目标校验与 P2 附件托盘重试、审批/问答到期边界、既有终端迟到输入权焦点保护与回归 | CONV-7 | `done` |
| CONV-R14 | 第五轮纠偏验收记录、Review J 与状态同步（保持 review） | CONV-R13 | `done` |

## 任务卡

### CONV-1 功能审计、规格与视觉验收方案

- 状态：`done`（2026-12-21）
- 依赖：阶段 2 正式收口
- 目标：独立核对仓库状态、冻结原型、阶段 0–2 规范、真实入口/测试/既有能力，明确阶段 3 范围、非目标、任务拆分与视觉验收方案；不改业务代码。
- 交付物：`spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md` 初稿；更新 `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`。
- 验收：规格状态/依赖/门禁/非目标/失败路径齐全；任务拆分为可独立提交粒度；冻结原型未修改；无未授权范围扩张。
- 测试：文档审阅；`git diff --check`；`pnpm check:artifacts`（无产物）。
- 提交边界：`docs(web): establish phase 3 conversation workspace specification (CONV-1)`。

### CONV-2 工作区外壳、持久侧栏与移动抽屉（Review A）

- 状态：`done`（2026-12-21）
- 依赖：CONV-1
- 目标：按 V3.2.1 重写工作区桌面外壳/侧栏与移动顶栏/抽屉；移除工作区常驻 TopBar；把待处理、设置、自动化、运维、宿主身份与退出放入侧栏/抽屉；保留项目/会话管理、搜索/分页/排序/上下文菜单/独立会话/草稿、设置隐藏保活/快捷键/资源面板/窗口；实现 272px/64px 轨道/拖拽宽/768 断点；Review A 实拍修正。
- 交付物：`AppShell`/`ProjectSidebar`/工作区外壳与移动抽屉组件、样式作用域、迁移后的入口、测试更新；review-a 记录。
- 验收：桌面侧栏 272px（220–360 可拖、可收 64px 轨道）、DOM 持久、项目/会话功能齐全；移动 <768 无侧栏、抽屉可访问/焦点/关闭/Esc/返回优先；无旧 TopBar；待处理/设置/自动化/运维/宿主/退出真实可用；隐藏工作区连续性测试通过；旧 Pane 分隔与阶段 0 测试不回归。
- 测试：`ProjectSidebar.test`/`AppShell.baseline.test`/`WorkspaceContinuity.test`/`panel-resize`/`settings-navigation` 等组件 + Mock/Auth E2E 更新；历史互斥断言替换记录。
- 回滚：单提交 revert 恢复旧外壳/侧栏/抽屉；偏好键不变。
- 提交边界：`feat(web): rebuild workspace shell and unified sidebar with mobile drawer (CONV-2)`。

**CONV-2 执行记录（2026-12-21）**：`AppShell` 改为 V3.2.1 工作区外壳（桌面 272px 侧栏/64px 图标轨 + 24px 圆角主面板，移动顶栏 + 40px 安全区抽屉），移除工作区 TopBar；`ProjectSidebar` 保留项目/会话管理/搜索/分页/排序/上下文菜单/独立会话/宿主身份/退出/设置，迁移为新建对话/搜索/待处理/自动化/运维主导航（模型/联网/记忆由阶段 2 设置页承接，自动化/运维沿用兼容弹窗）；新增 `WorkspaceMobileDrawer`（useOverlayHistory 系统返回优先、焦点陷阱/归还）、`WorkspaceShell.test`；移动抽屉/桌面轨道/待处理聚焦测试覆盖。Review A 实拍修正移动侧栏 display 覆盖与桌面待处理聚焦；旧 Composer/时间线/卡片在 CONV-3–5 处理。验证 Web 123 文件 815 项通过、typecheck/biome 通过。未改服务端/契约/依赖/冻结原型。

### CONV-3 新会话布局与 Composer（Review B）

- 状态：`done`（2026-12-21）
- 依赖：CONV-2
- 目标：新会话桌面/移动居中布局、“今天想做什么？”、项目选择（移动 chip/桌面 Composer 入口）真实绑定项目草稿；Composer V3.2.1 几何/圆角/内边距/工具栏/发送停止命中区/自然增高/焦点与错误；保留附件、模型/思考、联网、审批策略、IME/Enter、运行停止、草稿/附件连续性与防重复。
- 交付物：`Composer`、`ModelControl`、新会话/项目控件、附件托盘/卡片/预览/拖放样式与测试；review-b 记录。
- 验收：桌面 Composer 自然单行 104px 级（24px 圆角/16 12 12 16/36 工具栏/34 可见圆）；移动 22px/16px 输入/44 工具栏/44 命中；新会话项目切换草稿隔离；现有 Composer/SessionModel/Attachment/SendLifecycle/DraftRecovery 测试保持（更新互斥视觉断言）；无横向溢出。
- 测试：Composer 组件/几何与现有 continuity/model/attachment tests；Mock/Auth 新会话/附件 E2E；Review B 截图。
- 回滚：单提交 revert 恢复旧 Composer/新会话布局；草稿/偏好不清理。
- 提交边界：`feat(web): restyle new chat and composer for v3.2.1 (CONV-3)`。

**CONV-3 执行记录（2026-12-21）**：新会话桌面/移动改为“今天想做什么？”+ 项目选择（桌面 Composer 控件/移动 chip，`ProjectControl` 复用 `startDraft` 按项目保留草稿）；移除 `Welcome` 背景/建议并删除实现/测试；Composer 改写为 V3.2.1 几何（桌面 24px/单行 104px/工具栏 36/可见圆 34；移动 22px/单行 102px/16px 输入/工具栏 44/命中 44），保留全部模型/思考/策略/联网/附件逻辑与 API、移动 Enter 换行/桌面 Enter 发送与 IME 保护；`ModelControl`/附件标签/预览/拖放使用 ds token（`AttachmentStrip` 互斥类断言更新）。Review B 修正 126/124px 高度与项目控件重复暴露；资源 dock 保留至阶段 4 并记录差异。验证 Web 123 文件 818 项通过、typecheck/biome 通过。未改服务端/契约/依赖/冻结原型。

### CONV-4 时间线、执行过程、成果与结算（Review C）

- 状态：`done`（2026-12-21）
- 依赖：CONV-3
- 目标：TimeLine/TimelineItemView/SettleNotice/MarkdownText/CommandCard/ResultCard/SessionUsageLine/MessageNavigator 迁移到 V3.2.1；保留全部 Turn 分组、计划状态、过程折叠/限高、工具/命令、成果文件/预览/终端、结算与重试、复制/时间、滚动/回到最新/导航条/边缘渐隐。
- 交付物：上述组件/样式/测试；等价覆盖记录；review-c 记录。
- 验收：用户浅灰气泡/助手无边框正文/计划步骤列表/过程折叠与限高/成果卡/结算中性危险；既有 Timeline/Continuation/FileResult/Preview/Terminal/SessionUsage 测试语义保持并通过；实际截图对照原型并修正。
- 测试：Timeline/TimelineContinuation/TimelineItemView/Conversation/FileResult/Preview/Terminal/SessionUsage 组件测试；Mock/Auth conversation/commands 流程。
- 回滚：单提交 revert 恢复旧时间线视觉；事件/投影不变。
- 提交边界：`feat(web): migrate conversation timeline and results to v3.2.1 (CONV-4)`。

**CONV-4 执行记录（2026-12-21）**：Timeline/TimelineItemView/SettleNotice/MarkdownText/CommandCard/SessionUsageLine/MessageNavigator 迁移到 V3.2.1 token（去卡片化助手正文、浅灰用户气泡、计划步骤竖线/状态标记、过程折叠限高、成果/结算/用量/导航），保持全部 Turn 分组/计划/过程/成果/结算/重试/复制/滚动语义与 aria/testid；更新互斥视觉类断言（`.text-danger`→`[data-status="failed"]`、旧 surface/danger 类→ds token、导航条 ds 类）并记录等价替换。Review C 修正 `.ws321-conv [role="log"]` 误伤命令日志 padding。验证 chat/结果/导航相关 21 文件 231 项（chat 208 项）通过。未改事件投影/服务端/契约/依赖/冻结原型。

### CONV-5 待处理问答/审批、会话状态与断线（Review D）

- 状态：`done`（2026-12-21）
- 依赖：CONV-4
- 目标：PendingQuestion/PendingApproval V3.2.1 卡片与交互；会话头/移动顶栏真实状态；待处理定位/计数；timelineStore 客户端连接状态 + 重连 banner/重试；Review D 实拍修正。
- 交付物：`PendingApproval`/`PendingQuestion`/`ConversationHeader`/状态辅助/`timelineStore` 连接状态/顶栏组件/测试；review-d 记录。
- 验收：审批/问答全部失败/过期/多问题/跳过/键盘/焦点语义保持；状态来自真实 turn/pending/connection；WS 普通断开显示重连并可重试、恢复同步不重复；1008 认证失效走既有清理；无假计数/假成功。
- 测试：Conversation/PendingQuestion/WorkspaceRuntime/timeline store/command tests；Mock/Auth commands/m1 流程；Review D 截图。
- 回滚：单提交 revert 恢复旧卡片/状态逻辑；connection 状态不持久化。
- 提交边界：`feat(web): migrate pending interactions and conversation status (CONV-5)`。

**CONV-5 执行记录（2026-12-21）**：`PendingApproval`/`PendingQuestion` 改为 V3.2.1 待处理卡片（kicker/命令块/选项列表/其他输入/主次操作/过期与失败），保持全部可访问名称、键盘、跳过确认、多问题与过期语义；新增 `conversationStatus`（pending 优先、真实 phase/outcome/时长、等待回答/批准/运行中/失败/已停止/已完成/同步中）；`timelineStore` 增加非持久化 `connection` 与 `retryConnection`，ConversationWorkspace 在重连时显示 banner/重试并恢复；Review D 实拍审批/问答并修正 mock 空闲误示；新增状态/重连测试。验证 Web 124 文件 822 项通过、typecheck 通过。未改服务端/契约/依赖/冻结原型。

### CONV-6 旧入口/选择器清理、E2E 更新与真实业务闭环

- 状态：`done`（2026-12-21）
- 依赖：CONV-5
- 目标：核对旧工作区入口/旧测试/旧样式残留；更新所有互斥 E2E/单元选择器并记录等价覆盖；新增真实 Server 阶段 3 业务闭环（新会话→发送→审批/问答→停止/重试→成果→跨设置/移动→认证失效/无秘密）；阶段 1/2 功能回归；审阅未迁移资源和窗口不回归。
- 交付物：选择器/测试/E2E 更新与新增 spec、清理补丁、等价覆盖与秘密扫描记录。
- 验收：`pnpm check`、Mock/Auth/Prod E2E 通过（偶发如实记录复跑）；无旧 TopBar/旧设置快捷入口残留引用；真实流程无秘密/无越权；未迁移资源面板/窗口/认证/设置保持。
- 测试：全量三套 E2E + 真实新增 spec + 秘密扫描 + 连续性。
- 回滚：清理/E2E 更新逐提交可回退（如拆多提交仅任务内收齐）；不清理用户数据。
- 提交边界：`refactor(web): retire legacy workspace entry points and verify phase 3 flows (CONV-6)`。

**CONV-6 执行记录（2026-12-21）**：删除无引用的旧 `TopBar.tsx` 并清理 Mock 文件树样例引用；模型/联网/记忆入口改用侧栏/抽屉“设置”→管理侧栏，自动化/运维改用主导航“自动化/运维”，侧栏活动/运行指示器改用 `.ws321-session-dot`/`.animate-spin`，Toast 顶层偏移改为 `top-[calc(var(--ds-safe-top)+10px)]` 并同步 `ui-feedback.md` 与 files/git/auth 断言。新增 `e2e-auth/conversation-workspace.spec.ts` 真实 Server 闭环（侧栏 272↔64 轨道、新会话居中/项目选择、`ask_user` 问答、严格审批+真实补丁/成果、取消停止、SettleNotice 失败重试、移动抽屉/设置/运维/退出重登、秘密扫描）；`scripts/e2e-server.ts` 增加 `question`/`retry once` fixture。修复新会话居中时资源面板折叠入口不可达（浮动操作保留 `折叠/展开项目资源`，桌面 header 在居中时不重复渲染）；将 `WindowLayer` 保持在工作区根级以恢复既有无迁移资源窗口的视口坐标/文件树旁适配。清理 `.ws321-*` 12 处 `noDescendingSpecificity` 警告（`svg/button` 后代选择器用 `:where()` 保持语义）。验证：`pnpm check`（Web 124 文件 822 项 + 全仓 1383 项）、`pnpm build`、Mock E2E 28/28、Auth E2E 38/38、Prod E2E 38/38、`biome ci` 0 警告通过。未改服务端逻辑/契约/依赖/冻结原型（仅 E2E fixture 扩展）。

### CONV-7 视觉全矩阵、前序回归、门禁、回退演练与验收材料（Review E）

- 状态：`done`（2026-12-21 进入审查，2026-12-22 独立复验通过并获人类确认，见[最终验收](acceptance.md#14-最终验收)）
- 依赖：CONV-6
- 目标：建立 `scripts/visual-stage3.mjs` 并采集生产构建全矩阵（9 视口×主题×状态/抽屉/新会话/对话/审批/提问/过程/成果/停止/断线/错误/长文本/横屏/安全区/系统主题），双哈希稳定、几何/对比度/秘密扫描、冻结原型并排对照；实看并修正；阶段 1/2 代表性回归；全量门禁；回退演练；完成验收记录，提交独立审查并等待人类确认。
- 交付物：视觉脚本、本地 `.artifacts/visual/156/` 证据、验收/审查记录、状态文档、回退演练记录。
- 验收：全矩阵稳定/几何对比度失败 0/秘密 0；实际查看并记录修正；三套 E2E 与 `pnpm check`/`pnpm build` 通过并记录；前序回归无意外差异；回退演练通过；范围核查无服务端/契约/依赖/冻结原型改动；未 push/合并/发布。
- 测试：`node scripts/visual-stage3.mjs`、全部门禁、回归样本、回退演练。
- 提交边界：`test(web): complete phase 3 conversation workspace acceptance (CONV-7)`；人类确认后单独提交收口文档。

**CONV-7 执行记录（2026-12-21，工程完成；状态 `review` 待独立审查）**：新增 `scripts/visual-stage3.mjs`（production build + 隔离真实 `e2e-server`/虚拟认证器、固定环境、双 SHA-256、DOM 几何断言、84 项 alpha 合成对比度、6 组冻结原型并排、8 个阶段 2 像素回归样本、秘密扫描、`--only/--list/--skip-build/--scan-only`）。最终采集 117 状态：9 视口×浅深×新会话/对话 36、对话状态 28（审批/问答/停止/失败/长文本/展开过程/断线）、抽屉 6、菜单 12、拖放 2、系统主题 6、横屏/短视口/200% 等效/安全区/图标轨 23、回归 8；117/117 两次哈希一致、0 几何失败、84/84 对比度、8/8 回归 0 像素差、0 秘密命中。Review E 实看并修正 5 项产品/交互：新会话居中垂直位置对齐原型（桌面 325 vs 324、移动 272 vs 269）、抽屉关闭按钮 44px、reduced-motion 过程 shimmer 黑条（background-clip/降级）、320px Composer 工具栏重叠（模型收缩省略/窄屏隐藏策略文字与箭头 + 几何断言）、侧栏拖拽宽度过渡拖慢（移除 transition）；并稳定采集（资源图标解码/等待、失败夹具 3 步错误）。门禁：`pnpm check`、`pnpm build`、Mock E2E 28/28、Auth E2E 38/38、Prod E2E 38/38（最终重跑记录 37/38 + 两处既有偶发单跑通过，详见 acceptance）；未改服务端逻辑/契约/依赖/冻结原型；未 push/合并/发布。回退演练在隔离 worktree 逆序 revert CONV-7→CONV-2，最终树等于 CONV-1 `938012be`。

## 独立验收后的纠偏任务（2026-12-21）

> 独立验收（`.artifacts/reports/156/independent-1797851327/review.md`，不提交）结论不通过，无 P0，存在 P1-01～03、P2-01～09（含 P2-04A-D/P2-05/P2-06）与 P3 两项。以下纠偏任务将全部发现修正并补回归；CONV-7 本身继续保持 `review`，等待人类/独立复验，不自行收口。

### CONV-R1 独立验收纠偏：P1/P2/P3 行为、布局与回归测试

- 状态：`done`（2026-12-21）
- 依赖：CONV-7 独立验收结论
- 范围：P1-01 Composer 长项目/模型可达；P1-02 短视口待处理/停止可达；P1-03 WS 订阅/补拉/代次恢复；P2-01 安全错误映射与加载失败重试；P2-02 抽屉历史/焦点/响应式释放；P2-03 44px 触控与安全区；P2-05 PendingQuestion 键盘焦点同步；P2-06 本地附件预览/禁用提示；P3-01 移动草稿会话菜单隐藏；P3-02 中文过程状态。
- 交付：`apps/web/src/**` 相关组件/store/样式/API 映射修正；新增/扩展 `stableErrors.test`、`timelineConnection.test`、`SessionLoadError.test`、`AttachmentPreview.test`、`AttachmentTray.test`、`PendingQuestion.test`、`Composer.continuity.test`、`SendLifecycle.test`、`WorkspaceShell.test` 等；更新互斥中文状态选择器。
- 验证：目标单测通过；全量 Web/Agent/Server 由最终 `pnpm check` 记录于 acceptance §9；保持既有有效断言与阈值，不放宽视觉/安全标准。
- 回滚：单提交 revert 恢复阶段 3 独立验收前代码；不改服务端/契约/依赖/冻结原型。

### CONV-R2 完整视觉门禁、矩阵/夹具/基线与真实验收扩展（P2-04A-D）

- 状态：`done`（2026-12-21）
- 依赖：CONV-R1
- 范围：P2-04A 完整模式预期状态集合/原型 7 对/阶段 2 回归 8 项与基线哈希完整性、缺失时失败与重建说明、局部模式明确部分结果、输出忽略检查；P2-04B 扩展矩阵与真实互动（长项目/长模型、短视口、断线问答、加载失败、无模型、断点、附件托盘/预览、问答其他/跳过确认、64px 轨道原型对照）；P2-04C 拒绝审批真实回复与文件未改、question multi 夹具；P2-04D A6 刷新/内存草稿口径澄清（无本地存储）。
- 交付：`scripts/visual-stage3.mjs`、`scripts/visual-stage3-gate.mjs`、`scripts/visual-stage3-gate.test.mjs`、`specs/156-web-conversation-workspace/baselines/stage2-155/`（8 张精选阶段 2 回归 + manifest/README）、`baselines/stage3-expected-states.json`、`scripts/e2e-server.ts`、`e2e-auth/phase3-corrective.spec.ts`。
- 验证：完整视觉 143 状态双哈希稳定、0 几何失败、84/84 对比度、7/7 原型并排、8/8 阶段 2 回归零像素差、0 秘密命中；gate 负例单测；`--only` 部分运行在 `.artifacts/visual/156/partial` 标记 `partial-*`；`--scan-only` 0 命中；正确/拒绝审批真实 E2E。
- 回滚：独立 revert 恢复 117 状态门禁/旧夹具；不改冻结原型/既有历史证据。

### CONV-R3 纠偏验收记录、Review F 与状态同步

- 状态：`done`（2026-12-21）
- 依赖：CONV-R2
- 范围：更新 `spec.md`（A6 硬刷新澄清）、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`、新增 `review-f.md`；同步 `STATUS.md`、`specs/ROADMAP.md`、`specs/README.md`。
- 验证：`git diff --check`、`pnpm check:artifacts`、`git status` 核对；确认 CONV-7 与阶段 3 保持 `review`，无 push/merge/release/version bump/phase 4。
- 提交边界：`docs(web): record phase 3 corrective acceptance and keep review (CONV-R3)`。


## 第二轮独立验收纠偏任务（2026-12-22）

> 第二轮独立验收（`.artifacts/reports/156/review2/review.md`，基准 `184e9881`）不通过：4 项 P1（S1–S4）、3 项 P2（Q1–Q3）、1 项 P3。按仓库规范登记纠偏并保留阶段 3 / CONV-7 为 `review`，不自行收口、不推送、不合并、不发布、不进入阶段 4/5。

### CONV-R4 第二轮纠偏：P1 S1–S4、P2 Q1–Q2 行为、布局、触控与脱敏

- 状态：`done`（2026-12-22，提交 `0b79c789`）
- 依赖：CONV-7 第二轮独立验收结论
- 目标：逐项复现并修复 S1 预览模态/焦点/历史/隔离；S2 快照状态/归属/禁写/恢复；S3 短视口资源条/待处理区/输入内滚/重连/安全区/附件/多题布局与真实指针；S4 未同步审批/问答禁用、恢复、409 校准；Q1 `turn.failed` 安全映射与多路径回归；Q2 结算重试/预览关闭/粗指针桌面 44px 触控。
- 交付：`AttachmentPreview.tsx`、`queries.ts`、`WorkspaceRuntime.tsx`、`AppShell.tsx`、`ProjectSidebar.tsx`、`ProjectControl.tsx`、`ConversationWorkspace.tsx`、`Composer.tsx`、`PendingApproval.tsx`、`PendingQuestion.tsx`、`timelineStore.ts`、`eventReducer.ts`、`SettleNotice.tsx`、`workspace-v321.css`、`ResourceDock.tsx` 与单测/真实 E2E（`phase3-corrective.spec.ts` 新增 S1/S2/S2-existing/S3/S4×2/Q1/Q2 与 P1-03 修正）；测试先红后绿，最小修复，未改服务端/契约/依赖/冻结原型/既有基线。
- 验证：`pnpm check`、`pnpm build`、Mock 28/28、Auth 55/55、Prod 54/55（`files.spec.ts:115` 既有偶发，独立 1/1 通过；首跑 R1 偶发独立 1/1 通过）、视觉完整 152/152 通过（见 CONV-R5）。
- 回滚：单会话独立 revert `0b79c789` 恢复本轮行为前 Web 代码/测试；无数据迁移或持久键变更。

### CONV-R5 第二轮纠偏：Q3/P3 视觉业务门禁、局部证据隔离与版本化矩阵清单

- 状态：`done`（2026-12-22，提交 `aaee59e6`）
- 依赖：CONV-R4
- 目标：按状态断言真实业务目标/会话标题/侧栏选择/状态/菜单/资源/错误态，注入列表 500 的负例必须失败；局部证据/秘密扫描严格写到独立 `.artifacts/visual/156-partial/`，完整目录哈希不变；新增 9 个纠偏状态（会话错误桌面/移动、真实空模型目录、过期审批/问答、提交失败、失败脱敏、桌面断点粗指针、短视口安全区多行输入）共 152；既有基线保持只读，新增版本化清单 `stage3-expected-states.v2.json`，修正恢复提示并补 gate 单测。
- 交付：`scripts/visual-stage3.mjs`、`scripts/visual-stage3-gate.mjs`、`scripts/visual-stage3-gate.test.mjs`、`specs/156-web-conversation-workspace/baselines/stage3-expected-states.v2.json`（旧基线/旧清单未修改；未改 `scripts/check-artifacts.mjs`）。
- 验证：完整视觉 152/152 双哈希稳定、0 几何失败、84/84 对比度、7/7 原型、8/8 阶段 2 回归、秘密扫描 0 命中；negative.patch 注入列表 500 跑 `mx-conversation-768x1024-light` 得 `partial-failed` 退出 1；局部运行前后完整目录 2206 文件哈希一致；gate 单测 6/6；`check:artifacts` 通过。
- 回滚：独立 revert `aaee59e6` 恢复 143 状态门禁与旧清单引用，保留旧基线/旧清单不变。

### CONV-R6 第二轮纠偏验收记录、Review G 与状态同步

- 状态：`done`（2026-12-22，文档/状态提交）
- 依赖：CONV-R5
- 范围：新增 `review-g.md`；更新 `spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`、`STATUS.md`、`specs/ROADMAP.md`、`specs/README.md`。
- 验证：`git diff --check`、暂存后 `pnpm check:artifacts`、完整目录/秘密扫描/回退演练结果记入 Review G/acceptance §10；确认阶段 3 / CONV-7 保持 `review`，无 push/merge/release/version bump/phase 4/5。
- 提交边界：`docs(web): record round-2 corrective acceptance and keep review (CONV-R6)`。


## 第三轮独立验收纠偏任务（2026-12-22）

> 第三轮独立验收（`.artifacts/reports/156/review3/review.md`，基准 `bbd1eaa0`）不通过：1 项 P1（审批 409 后补拉失败重新开放旧批准并重复 POST，问答同类）与 4 项 P2（短视口重连横幅遮挡导航/会话菜单、工作区失败附件入口静默丢弃、未知大写错误码进入失败卡片、多题断言/同名会话定位/零创建计数与 files/m1 偶发测试可靠性）。按仓库规范登记纠偏，保持阶段 3 / CONV-7 为 `review`，不自行收口、不推送、不合并、不发布、不进入阶段 4/5。

### CONV-R7 第三轮独立验收纠偏：P1 校准锁与事件顺序、P2 短屏重连/附件/错误码/回归与偶发根因

- 状态：`done`（2026-12-22，提交 `67cd3865`）
- 依赖：CONV-7 第三轮独立验收结论
- 目标：审批/问答 409 或提交失败立即锁定当前会话并启动新代次权威补拉，排队、失败重试、仍连通 WS、旧代次均不得提前开放，仅最新会话与有效 pending ID 校准后恢复；补拉期间临时增量不得把后发权威消息排到先发消息之前或覆盖落库内容；短视口 320×320/390×420/844×390 重连横幅避开导航/会话菜单/待处理/停止并支持恢复后完整多题提交；附件选择/拖放/粘贴统一就绪与归属判断，禁用或 Toast 提示且保留已接收附件；`turn.failed` 仅合约认可错误码进入卡片，未知大写/非字符串归 `INTERNAL`；修正多题逐题断言、真实失败发送尝试计数、同名会话项目+ID 定位、粘性工具栏点击与 m1 事件顺序偶发根因。
- 交付：`timelineStore.ts`、`eventReducer.ts`、`Composer.tsx`、`ProjectSidebar.tsx`、`workspace-v321.css`、`scripts/visual-stage3.mjs`；新增 `timelineCalibration.test.ts`、`AttachmentAvailability.test.tsx`；扩展 `failureBackfill.test.ts`、`eventReducer.test.ts`、`timelineSequenceGap.test.ts`、`timelineApproval.test.ts`、`e2e-auth/phase3-corrective.spec.ts`、`e2e-auth/files.spec.ts`。
- 验证：红前绿后证据保存于 `.artifacts/reports/156/review3-corrective/`（含 confirm/事件顺序/粘性滚动/附件与校准红日志）；`pnpm check`、`pnpm build`、Mock 28/28、Auth 58/58、Prod 58/58、视觉完整 152/152 双哈希稳定/0 几何/84 对比度/7 原型/8 阶段 2 回归/0 秘密、局部 partial-pass、负例 partial-failed 退出 1、auth 视觉 508/508 与第三轮逐字节一致、gate 6/6、回退演练匹配 `bbd1eaa0`。
- 回滚：单提交独立 revert `67cd3865` 恢复 `bbd1eaa0` 的 Web 行为/测试/视觉门禁；无服务端/契约/依赖/数据/偏好/历史基线改动。

### CONV-R8 第三轮纠偏验收记录、Review H 与状态同步

- 状态：`done`（2026-12-22，文档/状态提交）
- 依赖：CONV-R7
- 范围：更新 `spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`，新增 `review-h.md`；同步 `STATUS.md`、`specs/ROADMAP.md`。
- 验证：`git diff --check`、暂存后 `pnpm check:artifacts`、提交列表与回退树核对；确认阶段 3 / CONV-7 保持 `review`，无 push/merge/release/version bump/阶段 4/5。
- 提交边界：`docs(web): record round-3 corrective acceptance and keep review (CONV-R8)`。


## 第四轮独立验收纠偏任务（2026-12-22）

> 第四轮独立验收（`.artifacts/reports/156/review4/review.md`，基准 `afef26fa`）不通过：1 项 P1（换 WS 后同序号订阅确认绕过失败校准锁与重复 POST 风险）与 2 项 P2（延迟 409 污染新草稿/会话并触发错误目标补拉；视觉门禁对所有 disabled 工具栏控件豁免中心命中）。按仓库规范登记纠偏，保持阶段 3 / CONV-7 为 `review`，不自行收口、不推送、不合并、不发布、不进入阶段 4/5。

### CONV-R9 第四轮 P1：换 WS 重连校准锁（同序号/前进、重试耗尽、停止、认证失效）

- 状态：`done`（2026-12-22，提交 `2846edaf`；测试收尾修正 `95c8c6ac`）
- 依赖：CONV-7 第四轮独立验收结论
- 目标：所有恢复 `connected` 的路径共用会话/代次判断；有未完成 409/提交失败校准锁时，即使重连 `subscribed.currentSequence` 与 `lastSeq` 相同也必须进入 `subscribed_syncing` 等待新的权威补拉成功，不得提前开放旧 pending 操作；前进序号、重试耗尽、停止与 1008 认证失效保持正确语义；load/disconnect 清理代次避免跨会话污染。
- 交付：`apps/web/src/stores/timelineStore.ts`；扩展 `apps/web/src/stores/timelineCalibration.test.ts`（同序号审批重连、前进序号问答重连、补拉耗尽/停止/认证失效）；扩展 `e2e-auth/phase3-corrective.spec.ts`（真实 Server 换 WS 同序号后仍禁用且零第二笔 POST；收尾真实拒绝释放共享 Server 调度槽）。
- 验证：红前 `.artifacts/reports/156/review4-corrective/unit-calibration-p1-red.log`（同序号重连错误恢复 `connected`）；绿后同目录 `unit-calibration-p1-green.log` 6/6、定向真实 E2E 通过；最终串行门禁见 review-i/acceptance §12。
- 回滚：独立 revert `2846edaf` 恢复换 WS 前行为；无服务端/契约/依赖/数据/偏好/历史基线改动。

### CONV-R10 第四轮 P2：延迟 409 与草稿/会话切换隔离

- 状态：`done`（2026-12-22，提交 `e4094f3f`）
- 依赖：CONV-R9
- 目标：审批/问答失败回调先校验原会话与加载代次（`loadToken`），离开到新草稿、B、A→B→A 或认证清理后不得修改当前锁/连接、不得发起或写入错误目标补拉；成功响应同样按加载代次丢弃迟到结果；`syncEvents` 入口排除 `draft_` 且重试/排队/收尾均校验加载代次。
- 交付：`apps/web/src/stores/timelineStore.ts`；新增 `apps/web/src/stores/timelineSwitchIsolation.test.ts`（A→草稿、A→B、A→B→A、认证清理 + 草稿补拉）；扩展 `e2e-auth/phase3-corrective.spec.ts`（真实延迟 409 审批/问答切新草稿后零 draft 事件请求、无 banner/错误、草稿居中保留）。
- 验证：红前 `.artifacts/reports/156/review4-corrective/unit-switch-isolation-red.log` 4/4 失败（draft 补拉/错误目标锁定）；绿后 `unit-switch-isolation-green.log` 4/4、定向真实 E2E 通过；最终串行门禁见 review-i/acceptance §12。
- 回滚：独立 revert `e4094f3f` 恢复切换隔离前行为；无服务端/契约/依赖/数据/偏好/历史基线改动。

### CONV-R11 第四轮 P2：视觉门禁禁用控件豁免收敛与变异回归

- 状态：`done`（2026-12-22，提交 `98ed3d6d`）
- 依赖：CONV-R10
- 目标：仅对明确预期的列表失败 `new-chat` 状态“添加附件”豁免中心命中；其余居中新会话工具栏控件（含附件）必须存在、可用、中心命中；列表失败仍断言附件禁用；把正常状态临时 `disabled=true` 的变异纳入单元回归与隔离实跑负例（必须 `partial-failed` 退出 1）。
- 交付：`scripts/visual-stage3-gate.mjs`（`composerToolbarIssues`）、`scripts/visual-stage3.mjs`（接入共享判定）、`scripts/visual-stage3-gate.test.mjs`（新增禁用变异/失败态豁免/缺失/错态断言）。
- 验证：红前 `.artifacts/reports/156/review4-corrective/unit-visual-gate-red.log`（缺导出/判定未实现）；绿后 `unit-visual-gate-green.log` 7/7；正常局部 `visual-partial-normal.log` 为 `partial-pass`；隔离脚本仅将就绪附件置 `disabled=true` 的负例 `visual-partial-disabled-negative.log` 为 `partial-failed` 退出 1 且报告 `attachment control unexpectedly disabled` / `attachment control center not hit-testable`；完整视觉最终结果见 review-i/acceptance §12。
- 回滚：独立 revert `98ed3d6d` 恢复第三轮视觉豁免规则；152 状态清单、`stage2-155` 基线、冻结原型与历史证据未改。

### CONV-R12 第四轮纠偏验收记录、Review I 与状态同步

- 状态：`done`（2026-12-22，文档/状态提交）
- 依赖：CONV-R11
- 范围：新增 `review-i.md`；更新 `spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`；同步 `STATUS.md`、`specs/ROADMAP.md`。
- 验证：`git diff --check`、暂存后 `pnpm check:artifacts`、提交列表与回退树核对；确认阶段 3 / CONV-7 保持 `review`，无 push/merge/release/version bump/阶段 4/5。
- 提交边界：`docs(web): record round-4 corrective acceptance and keep review (CONV-R12)`。


## 第五轮独立验收纠偏任务（2026-12-22）

> 第五轮独立验收（`.artifacts/reports/156/review5/review.md`，基准 `47fe0f6f`）不通过：1 项 P1（页面禁止发送时历史失败卡片重试与失败快照“重试上一条”仍能创建 Turn，共 6 个反例）与 2 项 P2（附件托盘重试在会话加载失败时仍上传；审批/问答到期后、倒计时刷新前仍可提交），另有 1 项既有 P1（终端新建后迟到输入权确认抢走改名框焦点，属 R-16 连续性复验）。按仓库规范登记纠偏，保持阶段 3 / CONV-7 为 `review`，不自行收口、不推送、不合并、不发布、不进入阶段 4/5。

### CONV-R13 第五轮 P1/P2：统一发送与重试目标校验、失败托盘重试可用性、到期边界与终端焦点保护

- 状态：`done`（2026-12-22，提交 `87e932af`）
- 依赖：CONV-7 第五轮独立验收结论
- 目标：
  - 普通发送、快捷键、历史失败卡片重试与失败快照重试共用目标校验：核对当前导航会话与已加载时间线、工作区可信状态/项目归属、会话加载/失败；确认缓存数据在后台刷新失败时仍可信；禁止时明确原因，保留新草稿、原失败快照、附件与幂等键；恢复后只向原目标会话提交一次，覆盖同名会话与切换。
  - 附件托盘失败重试与选择器/拖放/粘贴共享可用性判断；按钮禁用并显示原因，回调复核当前会话桶、时间线加载、当前工作区查询与会话归属；禁止时保留失败文件与草稿，恢复后手动重试上传一次。
  - 审批/问答在批准、拒绝、提交、跳过二次确认与下一步点击时按当前 `Date.now()` 复核到期边界，后台恢复（visibilitychange/focus）刷新；store 在发起请求前拒绝过期决策且不锁定/补拉；保留无到期字段的审批兼容。
  - 终端迟到输入权响应只对文档/容器可见、焦点不在其他编辑控件或外部模态时自动聚焦 `xterm`；改名框、草稿编辑控件与隐藏后台工作区不被抢焦点，正常创建仍自动聚焦，不给 PTY 发送额外输入。
- 交付：`apps/web/src/lib/sendTarget.ts`、`Composer.tsx`、`ConversationWorkspace.tsx`、`Timeline.tsx`、`TimelineItemView.tsx`、`SettleNotice.tsx`、`AttachmentTray.tsx`、`PendingApproval.tsx`、`PendingQuestion.tsx`、`LiveTerminalView.tsx`、`stores/timelineStore.ts`；新增 `sendTarget.test.ts`、`sendTargetGuard.test.ts`、`SendTargetUi.test.tsx`、`PendingDecisionExpiry.test.tsx`、`terminalFocus.test.ts`；扩展 `Timeline.test.tsx`、`AttachmentAvailability.test.tsx`、`AttachmentTray.test.tsx`、`stalePending.test.ts` 与 `e2e-auth/phase3-corrective.spec.ts`（6 项真实 E2E：缺失项目/列表失败历史重试、加载失败失败快照同名会话、附件托盘重试、审批/问答到期边界、终端迟到输入权焦点）。
- 验证：红前/独立验收证据见 `.artifacts/reports/156/review5/{timeline,retry,expiry,focus}.log` 与 `reproduction.md`；本机绿后日志见 `.artifacts/reports/156/review5-corrective/`；最终门禁见 [Review J](review-j.md) 与 acceptance §13。
- 回滚：独立 revert `87e932af` 恢复基准 `47fe0f6f` 的 Web 行为/测试；无服务端/契约/依赖/数据库/配置/偏好/冻结原型/历史基线改动。

### CONV-R14 第五轮纠偏验收记录、Review J 与状态同步

- 状态：`done`（2026-12-22，文档/状态提交）
- 依赖：CONV-R13
- 范围：新增 `review-j.md`；更新 `spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`；同步 `STATUS.md`、`specs/ROADMAP.md`。
- 验证：`git diff --check`、暂存后 `pnpm check:artifacts`、提交列表与回退树核对；确认阶段 3 / CONV-7 保持 `review`，无 push/merge/release/version bump/阶段 4/5。
- 提交边界：`docs(web): record round-5 corrective acceptance and keep review (CONV-R14)`。
