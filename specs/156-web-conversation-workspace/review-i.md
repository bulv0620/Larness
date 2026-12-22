# 156 Review I · 第四轮独立验收纠偏与复验记录

[规格](spec.md) · [计划](plan.md) · [任务](tasks.md) · [验收](acceptance.md) · [视觉验收](visual-acceptance.md)

> 日期：2026-12-22 · 分支 `refactor/web-ui` · 阶段 3 状态保持 **`review`**（第四轮独立验收纠偏完成，等待第五轮独立验收；不自行收口）。
> 触发：第四轮独立验收（`.artifacts/reports/156/review4/review.md`，基准 `afef26fa`）结论不通过：1 项 P1（换 WS 后同序号订阅确认绕过失败校准锁并存在重复 POST 风险）与 2 项 P2（延迟 409 污染新草稿/会话并触发错误目标补拉；视觉门禁对所有 disabled 控件统一豁免中心命中）。

## 1. 结论

全部 1 项 P1 与 2 项 P2 已逐项复现、先红后绿修复并补回归；未修改服务端产品逻辑、REST/WS/IPC/数据库/配置/依赖/契约、冻结 V3.2.1 原型、历史视觉基线/清单或既有有效断言。阶段 3 / CONV-7 保持 `review`，未 push、未合并、未发布、未 bump 版本、未进入阶段 4/5。

## 2. 缺陷逐项修正与回归

| 验收项 | 根因与修正 | 回归/证据 |
|---|---|---|
| P1 换 WS 同序号订阅确认绕过校准锁 | `subscribed` 处理仅在 `currentSequence > lastSeq` 时进入补拉，否则直接 `connected`，绕过了 409/提交失败产生的代次锁定。修复后订阅确认同时检查 `requiredSyncGeneration > completedSyncGeneration`：有未完成校准时即使序号相同也进入 `subscribed_syncing` 并启动新的权威补拉；所有恢复 `connected` 的路径共用会话/代次判断；`load`/`disconnect` 重置代次避免跨会话污染；`syncEvents` 失败错误项只写入原会话 | `timelineCalibration.test.ts` 新增 3 项：审批同序号重连经重试耗尽后仍锁定、问答前进序号重连仍锁定、校准锁期间停止可用且 1008 认证失效不重连/不误解锁；`phase3-corrective.spec.ts` 新增真实 Server 换 WS 同序号回归（禁用、零第二笔 POST、恢复后手动重试解锁）；红前 `unit-calibration-p1-red.log` 断言 `connected` 复现 |
| P2 延迟 409 污染新草稿，重试无效 | 失败回调无条件递增全局需求代次并对 `get()` 当前会话补拉，切至草稿后 `syncEvents` 未排除草稿，且错误被加入新时间线；成功回调也只比较 `sessionId`。修复后审批/问答捕获原 `sessionId` 与 `loadToken`，失败与成功回调均校验原会话与加载代次，离开/切换/A→B→A/认证清理后直接丢弃迟到结果；`lockForAuthoritativeSync` 同样校验加载代次；`syncEvents` 入口排除 `draft_`，并排队、重试定时器与收尾分支统一校验加载代次 | 新增 `timelineSwitchIsolation.test.ts` 4 项（延迟审批 409→新草稿且零 draft 事件请求、延迟问答 409→其他会话、延迟审批 409 经 A→B→A 丢弃、认证清理后丢弃），并验证 draft 上 `syncEvents`/`retryConnection` 均零请求；`phase3-corrective.spec.ts` 新增真实延迟 409 审批/问答切新草稿回归（零 draft 事件请求、无 banner/错误、草稿居中保留）；红前 4/4 失败于 draft fetch 与连接被锁 |
| P2 视觉门禁对正常状态也豁免禁用控件 | 工具栏命中检查使用 `item.disabled !== true` 对所有禁用控件跳过，超出仅列表失败状态明确禁用附件的例外。修复后共享判定 `composerToolbarIssues` 只对 `new-chat` + `expectedWorkspaceStatus === "error"` 的“添加附件”允许禁用并豁免命中；其余居中 `new-chat` 状态正向检查附件存在、启用且中心命中；列表失败仍断言附件禁用；其他工具栏项仍检查命中/重叠 | `visual-stage3-gate.test.mjs` 新增 1 项（共 7 项）覆盖正常启用命中、就绪态置 `disabled=true` 变异必须失败、列表失败禁用豁免、失败态误启用与缺失；隔离脚本副本先确认附件可用再设置 `disabled=true` 跑 `mx-new-chat-390x844-light` 得 `partial-failed` 退出 1 并报告 `attachment control unexpectedly disabled` + `attachment control center not hit-testable`；正常局部运行为 `partial-pass`；红前 `unit-visual-gate-red.log` 导入缺失/规则未实现 |

## 3. 关键实现说明

- **校准代次**：`lockForAuthoritativeSync` 锁定前校验 `loadToken` 与当前 `sessionId`；`requiredSyncGeneration`/`completedSyncGeneration` 在 `load`/`disconnect` 重置。`subscribed` 确认与 `syncEvents` 成功恢复 `connected` 共用代次条件，确保任何恢复路径都不能绕过未完成的权威校准。
- **迟到响应隔离**：审批/问答回调在提交前记录 `loadToken`；失败回调仅在原会话、原加载代次仍当前时锁定并补拉；成功回调也丢弃旧加载代次的迟到结果。`syncEvents` 在入口、in-flight 守卫、重试定时器、失败写入与排队收尾均检查会话/连接 epoch/加载代次，并排除 `draft_`。
- **视觉门禁**：`scripts/visual-stage3-gate.mjs` 导出纯函数 `composerToolbarIssues` 供脚本与 gate 单测共用，保持 152 状态矩阵、阶段 2 基线与既有失败归因不变，仅收紧禁用控件豁免范围并补正向附件断言。

## 4. 验证结果（2026-12-22）

### 4.1 提交

- CONV-R9：`2846edaf` — `fix(web): keep calibration lock across same-sequence socket reconnect (CONV-R9)`
- CONV-R10：`e4094f3f` — `fix(web): isolate late decision failures from switched sessions and drafts (CONV-R10)`
- CONV-R11：`98ed3d6d` — `fix(web): scope visual gate disabled exemption with mutation regression (CONV-R11)`
- 辅助提交：`074cc4d3` — `chore(web): format round-4 regression tests`（仅 Biome 格式化 R9/R10 测试文件）；`95c8c6ac` — `test(web): resolve approval turn in round-4 socket regression (CONV-R9)`（测试收尾用真实拒绝结束原 Turn，避免共享 auth Server 调度槽被挂起审批占用；无产品逻辑改动）。
- CONV-R12：文档/状态提交（本文件与验收/状态同步）。

### 4.2 红前证据（本地 `.artifacts/reports/156/review4-corrective/`）

- `unit-calibration-p1-red.log`：修复前同序号重连断言失败（实际 `connected`，期望 `subscribed_syncing`）。
- `unit-switch-isolation-red.log`：修复前 4/4 失败（草稿补拉请求、其他会话/A→B→A/认证清理后连接被锁定）。
- `unit-visual-gate-red.log`：修复前 gate 测试因缺少规则导出失败。
- 辅助提交：`074cc4d3`（仅 Biome 格式化 R9/R10 测试文件）、`95c8c6ac`（R9 新增 E2E 收尾拒绝原挂起审批释放共享 Server 调度槽，测试夹具修正，无产品改动）。
- 定向真实 E2E 首轮调试记录保留于同目录 `e2e-p1p2-targeted*.log`（首版 P2 夹具未先由第二页制造真实 409，修正夹具后 4/4 通过；未修改服务端或断言标准）。
- 完整 Auth E2E 首跑 `auth-first-fail.log` 为 53/61：新增 R9 E2E 结束时遗留等待审批 Turn 占用共享 auth Server 调度槽（`LARNESS_SCHEDULER_MAX_CONCURRENT=2`），导致后续 8 项排队超时；修正测试收尾（真实拒绝并等待回复/卡片移除）后定向 4/4 通过，完整重跑见 4.3，未改动产品逻辑或放宽断言。

### 4.3 最终门禁（候选 `95c8c6ac` + 文档提交前工作树）

- `pnpm check`：通过（`check:artifacts`、`check-artifacts.test.mjs`、`biome ci` 0 error、typecheck；Web 136 文件 890 项、Agent 8 文件 80 项 + 1 跳过、Server 229 文件 1383 项 + 15 跳过）。
- `pnpm build`：通过（server 四入口 + web production；保留包体积提示）。
- `pnpm test:e2e`（Mock Chromium，5179）：28/28 通过。
- `pnpm test:e2e:auth`（真实 Server + Vite dev，3760/3761）：首跑 53/61，定位为新增 R9 E2E 遗留等待审批 Turn 占用共享 Server 调度槽导致后续 8 项排队超时（测试夹具问题，非产品回归）；测试收尾改为真实拒绝并等待完成后定向 4/4 通过，完整重跑 61/61 通过（10.2m；含 3 项新增回归）
- `pnpm test:e2e:prod`（真实 Server + production build，3770/3771）：61/61 通过（5.5m；含 3 项新增回归）
- 视觉：完整 `node scripts/visual-stage3.mjs`（默认端口 3220，production build，提交 `95c8c6ac`）152/152 状态双哈希稳定、0 几何失败、84/84 对比度通过、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描 4 文本 + 159 PNG 0 命中、结论 `passed`；版本化清单 `stage3-expected-states.v2.json`（152）与 `stage2-155` 基线匹配；新证据归档 `.artifacts/visual/156/review4-corrective/full/`，原完整目录历史证据备份恢复保持。
- 门禁负例与证据保护：正常局部（`--only mx-new-chat-390x844-light`）`partial-pass`；隔离脚本在正常就绪后确认“添加附件”可用再置 `disabled=true`，同状态运行得 `partial-failed` 退出 1，报告 `attachment control unexpectedly disabled` 与 `attachment control center not hit-testable`；均写独立 `.artifacts/visual/156-partial/` 并归档于 `.artifacts/visual/156/review4-corrective/{partial-normal,partial-disabled-negative}/`，未改正式完整证据与历史基线。
- `node scripts/visual-stage3.mjs --scan-only`：文本 4、PNG 159 元数据，0 命中。
- `node --test scripts/visual-stage3-gate.test.mjs`：7/7 通过。
- 回退演练：隔离本地克隆逆序 `git revert --no-commit` `95c8c6ac` → `074cc4d3` → `98ed3d6d` → `e4094f3f` → `2846edaf` 后 `git write-tree` 为 `62b72f2c…`，与基准 `afef26fa` 树精确一致；R12 文档提交仅改规格/状态文档。
- 范围核查：提交范围 7 个代码/测试/脚本文件（`timelineStore.ts`、`timelineCalibration.test.ts`、`timelineSwitchIsolation.test.ts`、`phase3-corrective.spec.ts`、`visual-stage3-gate.mjs`、`visual-stage3-gate.test.mjs`、`visual-stage3.mjs`）+ R12 文档；`apps/server`/`packages/shared`/`docs/contracts`/`docs/adr`/`docs/prototypes`/依赖/版本号/数据库/历史基线/清单零差异；`check:artifacts` 与 `git diff --cached --check` 通过，确认阶段 3 / CONV-7 保持 `review`，无 push/merge/release/version bump/阶段 4/5。

### 4.4 未验证项

- 与 §7/§9.3/§10.4/§11.4 一致：真实 iOS Safari / Android Chrome、真实软键盘与输入法候选窗、真实系统返回手势、非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务、正式 PM2 运维与阶段 4/5/6 页面不在本轮验证范围；Chromium 等效模拟不冒充真机通过。
- 未 push / 合并 / 发布 / 版本 bump / 进入阶段 4 或 5；阶段 3 与 CONV-7 保持 `review`，等待第五轮独立验收与人类决定。
