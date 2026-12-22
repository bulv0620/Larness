# 156 Review H · 第三轮独立验收纠偏与复验记录

[规格](spec.md) · [计划](plan.md) · [任务](tasks.md) · [验收](acceptance.md) · [视觉验收](visual-acceptance.md)

> 日期：2026-12-22 · 分支 `refactor/web-ui` · 阶段 3 状态保持 **`review`**（第三轮独立验收纠偏完成，等待第四轮独立验收；不自行收口）。
> 触发：第三轮独立验收（`.artifacts/reports/156/review3/review.md`，基准 `bbd1eaa0`）结论不通过：P1 审批 409 后补拉失败旧批准按钮重新开放并可重复 POST（问答同类）；P2 短视口重连横幅遮挡导航/会话菜单、工作区失败时附件入口静默丢弃、未知大写错误码原样展示、多题断言/同名会话定位/零创建计数与 files/m1 偶发测试可靠性。

## 1. 结论

全部 P1/P2 已逐项复现、先红后绿修复并补回归；未修改服务端产品逻辑、REST/WS/IPC/数据库/配置/依赖/契约、冻结 V3.2.1 原型、历史视觉基线/清单或既有有效断言。阶段 3 / CONV-7 保持 `review`，未 push、未合并、未发布、未 bump 版本、未进入阶段 4/5。

## 2. 缺陷逐项修正与回归

| 验收项 | 根因与修正 | 回归/证据 |
|---|---|---|
| P1 审批/问答 409 后补拉失败重新开放并可重复 POST | 409/提交失败只调用 `syncEvents`，失败重试窗口内连接仍为 `connected`，排队/旧代次响应也可能提前解锁。`timelineStore` 新增 `requiredSyncGeneration`/`completedSyncGeneration`：审批与问答失败立即 `lockForAuthoritativeSync` 将会话置为校准锁定并递增代次；`syncEvents` 记录每次 fetch 开始时的代次，仅当最新代次成功应用且 socket 仍订阅时才恢复 `connected`；排队 pass、补拉拒绝与重试期间、旧代次响应均不得解锁，store 守卫同时拒绝锁定期间二次提交 | `timelineCalibration.test.ts`（审批排队新 pass、问答拒绝+延迟重试、补拉耗尽+手动重试 3 项）；`stalePending.test.ts`、`timelineApproval.test.ts` 保留；真实 E2E S4 审批 409 与问答 409 注入补拉失败，验证第二次点击零第二笔 POST、拒绝文件保持 `seed\n`、恢复后仅有效事件生效 |
| P1 同类事件顺序（m1 偶发缺最终答复） | 复现 100 轮/5 次失败并抓包：初始 `load`/订阅补拉尚未落地时，最终步骤 `assistant.delta` 先创建占位消息（排在已有消息之后、但在更早的落库消息之前）；随后权威补拉按序应用，`upsert` 又原地替换该占位，导致最终答复排到第一段答复之前，`Timeline` 把较早答复当作最终答案、真实最终答复被折叠进过程。`eventReducer` 在补拉期间不新建占位（未连接时忽略新 delta；已落库消息忽略迟到 delta），权威 `assistant.message` 替换流式占位时移动到其持久化位置（先移除占位再追加）；`timelineStore` 同步限制推理/文本新占位不在非 connected 状态创建 | `eventReducer.test.ts`（占位顺序+迟到 delta）；`timelineSequenceGap.test.ts`（补拉期间 delta 不得领先，权威顺序应用）；Prod 100 轮连续 `list` 复核 100/100 通过；m1 全量 58/58 |
| P1 同类滚动偶发（files:115） | 复现抓日志：资源侧栏展开 200ms 宽过渡尚未完成时，Playwright `newFolderButton.click()` 的 `scrollIntoViewIfNeeded` 把已滚动 180px 的粘性工具栏按布局盒滚回顶部，pointerdown 记为 0，导致恢复为 0；并非产品回滚逻辑错误。测试先等待侧栏外层宽过渡动画完成，再以真实中心坐标点击前轮询验证 `elementFromPoint` 命中工具按钮，保留 180px 与创建后 `scrollTop>100` 原断言，未加固定等待或放宽阈值 | `files.spec.ts` 保留全部断言；Prod 10/10 连续运行通过；红证据/定位日志见本地 `.artifacts/reports/156/review3-corrective/` |
| P2 短屏断线横幅遮挡导航/会话菜单 | 短视口把横幅 `top` 改为 `safe-top + 56px`（顶栏下方），移动端短屏重连时按横幅安全区预留 dock 最大高度并隐藏非必要 Composer 提示；桌面短屏同样为横幅预留 dock 高度，避免与导航/菜单/待处理/停止/Composer 相交 | E2E S3 在 320×320、390×420、844×390 + 47/34/24/24 安全区 + 8 行输入 + 断线组合下校验无相交、中心命中、真实点击导航/会话菜单/重试，并在恢复后完整提交两题问答与停止；等待 Composer 停靠 290ms 动效结束后再测几何；Auth 单人重复 4/4 通过，完整 58/58 |
| P2 工作区失败附件选择无反馈 | Composer 在就绪/归属/会话加载失败/执行或发送中统一下发 `attachmentUnavailableMessage`，附件按钮禁用并带原因 title；`addFiles`（文件选择、拖放队列、粘贴共用）在不可用时用 Toast 明确提示、不新增/不上传且不改动既有托盘和草稿；恢复后只进当前归属桶 | `AttachmentAvailability.test.tsx`（错误/加载/归属缺失/会话加载失败/恢复、文件选择+拖放+粘贴与既有附件保留）；E2E S2-附件（列表 500 禁用+Toast 零上传、恢复后上传到既有会话、跨项目草稿/附件隔离） |
| P2 未知大写错误码原样进入卡片 | `safeTurnFailureMessage` 改为仅允许 `@larness/shared` 的 `ERROR_CODES` 白名单码进入卡片显示，未知大写、非字符串、非法形状统一归 `INTERNAL` 安全中文；正常消息与结构化 `fileResults` 保持原样 | `failureBackfill.test.ts`（未知大写/非字符串/REST/WS/补拉/正常消息/fileResults）；E2E Q1 仍覆盖真实 Provider 脱敏并改为合成未知大写码验证卡片仅显示 `INTERNAL`、body/Toast/storage 无泄漏 |
| P2 多题断言、零创建计数、同名定位与隔离 | P1-02 多题断言改为逐题精确 `questionIndex` + `selected` 数组（实选 `npm`/`api`）；S2 失败态先注册请求计数再真实 Enter 发送尝试+文件选择，断言创建/上传/Turn 均 0；P2-01 增建同名会话干扰项目并按 `data-project-id` + `data-session-id` 精确选择（`ProjectSidebar` 会话行补充 `data-session-id`），保留重复名称夹具 | 相关 E2E 全量 Auth/Prod 58/58；S3 恢复后再次提交完整多题并精确校验事件 payload；S2 零创建/上传/Turn 断言通过 |

## 3. 关键实现说明

- **校准锁定**：`lockForAuthoritativeSync` 在 409/提交失败 catch 中同步设置锁定并递增需求代次；`syncEvents` 每轮 fetch 捕获开始时代次，只有成功完成且代次不低于当前需求的 pass 才能恢复连接；重试计时与排队循环沿用既有界，旧连接/旧代次结果被 epoch/session/token 守卫丢弃。UI 的 `busy` 与 `connection !== connected` 继续共同禁用按钮，store 层再次拒绝。
- **事件顺序**：临时 delta 只作为流式提示，不能在权威补拉未完成时创建新占位；权威消息应用时若替换的是流式占位则移动到持久化顺序位置；迟到 delta 不追加到已落库消息。
- **短屏布局**：仅在 `max-height: 520px` 且 `max-width: 767px` 使用横幅新位置与 dock 预留；桌面短屏预留横幅空间；不改变常规视口、冻结原型或 152 状态业务断言。
- **附件反馈**：所有入口共用 `addFiles` 与同一个不可用原因，按钮禁用 + Toast 错误提示，保留本地状态；`ConversationWorkspace` 拖放仍进入统一队列。
- **错误码白名单**：复用共享 `ERROR_CODES`，不新增契约或错误码。

## 4. 验证结果（2026-12-22）

- 红前证据：`.artifacts/reports/156/review3-corrective/` 保存 `unit-failureBackfill-red.log`、`unit-calibration-red.log`、`unit-attachment-red.log`、`unit-event-order-red.log`、`e2e-red.log`、`flake-m1-loop-prod`（debug 复现 1 轮失败）、`files-repeat-prod.log`（3/10 失败）、`files-debug`（滚动日志）及 `red-evidence` 相关日志。
- `pnpm check`：通过（首轮 `check.log`；最终 `check-final.log` 仍 0：Web 135 文件 883 项、Agent 8 文件 80 项 + 1 跳过、Server 229 文件 1383 项 + 15 跳过；含 `check:artifacts`、biome、typecheck）。
- `pnpm build`：通过（server 四入口 + web production，`build-final.log`）。
- `pnpm test:e2e`（Mock Chromium，5179）：28/28 通过（`mock.log`）。
- `pnpm test:e2e:auth`（真实 Server + Vite dev，3760/3761）：首次完整跑 49/58，发现本测试实现三处问题（P1-02 实选应为 `npm` 而非 `pnpm`、Q1 卡片分隔符断言、S3 在 Composer 290ms 停靠动效未结束时测几何导致失败泄漏排队槽并级联后续超时）；修正测试自身并保留产品修复后重跑 **58/58** 通过（`auth2.log`）。
- `pnpm test:e2e:prod`（真实 Server + production build，3770/3771）：**58/58** 通过（`prod.log`，含 files/m1 修复与全部新增回归）。
- 视觉：完整 `node scripts/visual-stage3.mjs`（最终 `visual-full-r7.log`）152/152 状态双哈希稳定、0 几何失败、84/84 对比度、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描 4 文本 + 159 PNG 0 命中、结论 `passed`，提交 `67cd3865`；`--scan-only` 0 命中；gate 单测 6/6（`gate-r7.log`）；局部 `long-input-question-320x320-light` 写独立 `.artifacts/visual/156-partial/` 得 `partial-pass`，完整目录前后 SHA-256 一致；注入列表 500 的隔离负例跑 `mx-conversation-768x1024-light` 得 `partial-failed` 退出 1，完整目录哈希不变。新证据另存 `.artifacts/visual/156/review3-corrective/{full,partial,negative}/`，旧目录与历史基线未改。
- 阶段 1 视觉：隔离适配脚本重拍 508 图，与第三轮 508 张逐字节一致（0 差异/0 缺失/0 额外），对阶段 1 归档的 22 张顶部差异（y≤172）与第二轮一致（`authvisual.log`、`auth-compare.json`）。
- 回退：隔离本地克隆逆序 `git revert --no-commit` CONV-R8 → CONV-R7 后 `write-tree` 精确等于 `bbd1eaa0` 树；主工作区未受影响。

## 5. 未验证与后续

- 与 Q13 一致：真实 iOS Safari / Android Chrome、真实软键盘/输入法候选窗、真实系统返回手势、非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务、正式 PM2 服务与阶段 4/5/6 页面不在本轮验证范围；Chromium 模拟不冒充真机通过。
- 阶段 3 与 CONV-7 保持 `review`，等待第四轮独立验收与人类决定；未 push/merge/release/version bump/阶段 4 或 5。
