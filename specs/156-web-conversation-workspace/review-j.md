# 156 Review J · 第五轮独立验收纠偏与复验记录

[规格](spec.md) · [计划](plan.md) · [任务](tasks.md) · [验收](acceptance.md) · [视觉验收](visual-acceptance.md)

> 日期：2026-12-22 · 分支 `refactor/web-ui` · 阶段 3 状态保持 **`review`**（第五轮独立验收纠偏完成，等待第六轮独立验收；不自行收口）。
> 触发：第五轮独立验收（`.artifacts/reports/156/review5/review.md`，基准 `47fe0f6f`）结论不通过：1 项 P1（页面禁止发送时历史失败卡片重试与失败快照“重试上一条”仍能创建 Turn）、2 项 P2（附件托盘重试在会话加载失败时仍上传；审批/问答到期后、倒计时刷新前仍可提交）与既有 1 项 P1（终端新建后迟到的输入权确认抢走改名框焦点，R-16 连续性复验）。

## 1. 结论

全部 1 项 P1、2 项 P2 与既有终端焦点 P1 已逐项复现、先红后绿修复并补回归；未修改服务端产品逻辑、REST/WS/IPC/数据库/配置/依赖/契约、冻结 V3.2.1 原型、历史视觉基线/清单或既有有效断言。阶段 3 / CONV-7 保持 `review`，未 push、未合并、未发布、未 bump 版本、未进入阶段 4/5。

## 2. 缺陷逐项修正与回归

| 验收项 | 根因与修正 | 回归/证据 |
|---|---|---|
| P1 页面禁止发送时历史失败卡与失败快照重试仍创建 Turn | `Timeline.tsx` 直接 `send(input)`、`Composer.retryFailed` 独立分支、`timelineStore.send` 仅检查阶段/会话/设置写入，未校验工作区、项目与会话加载。新增 `lib/sendTarget.ts`：`sendTargetIssue` 统一检查当前会话、时间线匹配/加载/失败、工作区可信状态与项目归属，`workspaceTrustFromQueryState` 读取已确认 Query 缓存并保留“后台刷新失败仍可信”的缓存语义。`Composer` 普通发送/Enter/失败快照重试、`ConversationWorkspace` 传给 `Timeline` 的历史失败重试、`AttachmentTray`/附件入口与 `timelineStore.send` 全部共用；禁止时在工作区状态、结算卡、失败快照区与按钮 `title` 显示原因；`sendTargetIssue` 在任何草稿/提交状态变更前拒绝，保留新草稿、原失败快照、附件与幂等键；恢复后仅向原目标会话提交一次 | `sendTarget.test.ts` 5、`sendTargetGuard.test.ts` 4、`SendTargetUi.test.tsx` 2、`Timeline.test.tsx` +1；真实 E2E 3 项：缺失项目/列表失败历史失败卡重试禁用且零 POST、工作区恢复后原会话一次 202；事件加载失败“重试上一条”禁用且保留同名会话隔离/草稿/幂等键，恢复后原会话一次 202。红前独立验收证据：`.artifacts/reports/156/review5/timeline.log`、`retry.log`（本机绿后日志见 `.artifacts/reports/156/review5-corrective/`） |
| P2 附件托盘重试在会话加载失败时仍上传 | `Composer.retryItem` 未走可用性判断，`AttachmentTray` 重试按钮未使用 `disabled`。修正：托盘失败项重试按钮接入 `disabled`/`title` 原因；`Composer` 用 `trayRetryDisabledReason` 统一目标/流式/发送中状态并在 `retryItem` 回调复核当前导航会话桶、时间线会话/加载/失败、当前 `["workspace"]` Query 可信状态、草稿会话归属与失败状态，拒绝时先提示且不改变失败项、不调用上传；恢复后手动点击重试一次上传到原会话 | `AttachmentTray.test.tsx` +1、`AttachmentAvailability.test.tsx` +1 覆盖工作区错误/项目缺失/会话加载失败/会话切换加载中、按钮禁用与回调复核、失败文件/草稿保留与恢复后一次上传；真实 E2E 1 项：上传 500 后切草稿再切回且事件 500，托盘重试禁用零新增上传，恢复后原会话一次 201。红前独立验收证据：`.artifacts/reports/156/review5/retry.log` |
| P2 审批/问答到期后、倒计时刷新前仍可提交 | 动作判断依赖每秒 `now`；点击与 store 未复核当前时间且无后台恢复刷新。修正：`PendingApproval`（批准/拒绝）与 `PendingQuestion`（提交/跳过/确认跳过/下一步）在执行前用 `Date.now()` 到期检查并立即刷新过期态；增加 `visibilitychange`/`focus` 同步；store `resolveApproval`/`answerInput` 在任何 POST/校准锁/补拉前拒绝过期决策；无 `expiresAt` 的审批保持兼容 | `PendingDecisionExpiry.test.tsx` 5 覆盖到期前、恰好到期、下次 tick 前、后台恢复/焦点恢复、批准/拒绝/提交/确认跳过、兼容无到期字段；`stalePending.test.ts` +2 覆盖过期零 POST/零锁/零补拉、精确边界、重连后仍拒绝与兼容；真实 E2E 1 项：真实审批/问答事件改期限后 reload，按钮在截止前启用、到期后下一 tick 前点击中心零 POST 并立即显示过期禁用。红前独立验收证据：`.artifacts/reports/156/review5/expiry.log` |
| 既有 P1 终端新建后迟到的输入权确认抢走改名框焦点 | `LiveTerminalView.applyLease` 无条件 `term.focus()`。新增 `shouldFocusTerminalOnLease`：文档/容器不可见、容器连接断开或位于 `hidden`/`inert`/`aria-hidden` 祖先、当前焦点在其他文本/编辑控件、或焦点位于外部模态对话框时跳过聚焦；普通按钮/正文仍允许自动聚焦，保留正常创建后的 xterm 聚焦；不改输入权/租约/PTY 协议 | `terminalFocus.test.ts` 4 覆盖正常自动聚焦、改名/编辑控件、隐藏/inert 工作区、外部模态；真实 E2E 1 项：正常创建后 xterm 自动聚焦，随后三次暂扣输入权恢复分别发生在改名框中、Composer 编辑框中、切到设置隐藏工作区后，均保留原焦点且不聚焦终端、不输入终端；既有 M2-9 继续覆盖正常改名后跨刷新与 Dock 恢复并被完整 Auth/Prod 覆盖。红前独立验收证据：`.artifacts/reports/156/review5/focus.log` |

## 3. 关键实现说明

- **共享目标校验**：`sendTargetIssue` 保持纯函数并覆盖 mock 兼容；`workspaceTrustFromSnapshot` 映射 `useSnapshot`，`workspaceTrustFromQueryState` 映射 `timelineStore` 读取的真实 Query 缓存，已确认数据在后台刷新错误时仍保持可信。`Composer` 与 `ConversationWorkspace` 只用此校验驱动禁用/原因；`timelineStore.send` 在创建乐观消息、草稿提交或请求前再次校验，避免绕过 UI。
- **不丢用户输入**：所有禁止路径都在修改 `composerStore` 的草稿、托盘项、失败快照、提交/重试状态之前返回；`retryItem` 在回调内复核且保持失败文件状态；`retryFailed`/历史重试保留原 `idempotencyKey` 与目标会话；恢复只产生一个 POST。
- **到期边界**：组件在点击事件内同步检查 `Date.now()` 并更新 `now`，因此过期发生在下一次 interval 之前也能立即禁用并显示状态；store 防御性拒绝为 `SafeMessageError`，不触发 409 校准锁或权威补拉。
- **终端焦点**：仅收紧“迟到自动聚焦”，未改变租约响应、`disableStdin`、输入队列或终端操作菜单；正常新建/手动接管仍可自动聚焦，禁用输入权或输入失败语义不变。

## 4. 验证结果（2026-12-22）

### 4.1 提交

- CONV-R13：`87e932af` — `fix(web): resolve round-5 acceptance findings and add regressions (CONV-R13)`
- CONV-R14：文档/状态提交（本文件与验收/状态同步）。

### 4.2 最终门禁（候选 `87e932af` + 文档提交前工作树）

- `pnpm check`：通过（`check:artifacts`、`check-artifacts.test.mjs`、`biome ci`、typecheck；Web 141 文件 915 项、Agent 8 文件 80 项 + 1 跳过、Server 229 文件 1383 项 + 15 跳过）。
- `pnpm build`：通过（server 四入口 + web production；保留包体积提示）。
- `pnpm test:e2e`（Mock Chromium）：28/28 通过。
- `pnpm test:e2e:auth`（真实 Server + Vite dev，隔离端口 3780/3781）：67/67 通过（11.3m；含 6 项新增 S5 真实回归与既有终端/连续性回归）。
- `pnpm test:e2e:prod`（真实 Server + production build，隔离端口 3790/3791）：67/67 通过（6.0m；含 6 项新增 S5 回归）。
- 视觉：完整 `node scripts/visual-stage3.mjs`（提交 `87e932af`，production build，默认端口 3220）152/152 状态双哈希稳定、0 几何失败、84/84 对比度通过、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描 4 文本 + 159 PNG 0 命中，结论 `passed`；版本化清单 `stage3-expected-states.v2.json`（152）与 `stage2-155` 基线匹配；新证据归档 `.artifacts/visual/156/review5-corrective/full/`，原完整目录历史证据备份恢复保持（`screens/` 152 文件与顶层 5 份 JSON SHA-256 一致）；`node scripts/visual-stage3.mjs --scan-only` 文本 4 / PNG 159 0 命中；`node --test scripts/visual-stage3-gate.test.mjs` 7/7 通过。
- 原始日志保存在本地 `.artifacts/reports/156/review5-corrective/`（不提交）。

### 4.3 未验证项

- 与 §7/§9.3/§10.4/§11.4/§12.5 一致：真实 iOS Safari / Android Chrome、真实软键盘与输入法候选窗、真实系统返回手势、真实非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务与正式 PM2 运维/公网预览留发布前补验；Chromium 等效模拟不冒充真机通过。
- 未 push / 合并 / 发布 / 版本 bump / 进入阶段 4 或 5；阶段 3 与 CONV-7 保持 `review`。
