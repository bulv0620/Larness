# 156 验收记录 · Web 重构阶段 3（对话工作区）

> 状态：**`done`**。2026-12-22 人类负责人确认阶段 3 收口，见[最终验收](#14-最终验收)。§2–§13 及 Review A–J 保留各轮当时的结果。
> 分支 `refactor/web-ui`，基线 `7aa15527`。记录任务进度、验证命令/结果、视觉 Review 修正、前序回归、回退演练、未验证项与验收材料索引。

## 1. 进度

- CONV-1：`done`（2026-12-21，功能审计/规格/计划/任务/视觉验收方案建立；最近变更 `review-a.md`–`review-e.md` 索引）。
- CONV-2：`done`（2026-12-21，外壳/侧栏/轨道/移动抽屉/待处理导航；Review A 实拍修正；Web 123 文件 815 项通过）。
- CONV-3：`done`（2026-12-21，新会话/项目选择/Composer 几何/模型策略菜单/附件与拖放；Review B 实拍修正；Web 123 文件 818 项通过）。
- CONV-4：`done`（2026-12-21，时间线/计划/过程/成果/结算/用量/导航 ds 视觉；Review C 实拍修正；chat 208 项通过）。
- CONV-5：`done`（2026-12-21，待处理审批/问答卡片、真实状态、断线重连 banner/重试；Review D 实拍；Web 124 文件 822 项通过）。
- CONV-6：`done`（2026-12-21，旧入口/选择器清理、TopBar 删除、Toast 安全区偏移、新增真实 Server 阶段 3 闭环；`pnpm check`、`pnpm build`、Mock 28/28、Auth 38/38、Prod 38/38 通过）。
- CONV-7：`done`（2026-12-21 完成工程自检，2026-12-22 独立复验通过并获人类确认）。
- CONV-R1～R14：`done`（五轮纠偏记录见 §9–§13 和 [Review F](review-f.md)、[G](review-g.md)、[H](review-h.md)、[I](review-i.md)、[J](review-j.md)）。

## 2. 环境与门禁

- 日期：2026-12-21；分支 `refactor/web-ui`；基线 `7aa15527`；本机 macOS arm64，Node v24.22.2，pnpm 10.34.9，Playwright 1.65.0（Chromium，locale zh-CN，timezone Asia/Shanghai，DPR 1，视觉固定时间 `2026-12-21T10:24:29.000Z`、阶段 2 回归固定时间 `2026-12-20T10:00:00.000Z`）。
- 最近工程门禁（最终候选工作树）：
  - `pnpm check`: 通过（check:artifacts + biome + typecheck + 全量测试；Web 124 文件 822 项、Agent 8 文件 80+1 跳过、Server 229 文件 1383+15 跳过）。首跑发生 1 次 `FileTreePanel.test.tsx` happy-dom worker OOM（该文件独立 1 文件/21 项通过，整仓复跑退出码 0，属既有测试环境内存偶发）。
  - `pnpm build`: 通过（server 四入口 + web production）。
  - `pnpm test:e2e`（Mock Chromium）：28/28 通过（15.2s）。
  - `pnpm test:e2e:auth`（真实 Server + Vite dev）：38/38 通过（6.4m）。
  - `pnpm test:e2e:prod`（真实 Server + production build）：首跑 37/38（`m1.spec.ts:198` 发送 `list` 后第二段答复未到达的既有间歇竞态；该用例单跑 1/1 通过），复跑 37/38（既有 `files.spec.ts:115` 目录滚动时序偶发；`files.spec.ts:17` 与 `m1.spec.ts:198` 独立复跑 2/2 通过）。同一 prod 套件在 CONV-6 阶段已全量 38/38 通过，本次两处失败均为既有已知偶发、未修改测试断言或降低标准。
  - 视觉：`node scripts/visual-stage3.mjs` → 117 状态全部两次 SHA-256 一致（117/117 stable）、0 几何失败、84/84 对比度通过、6 组原型并排、8/8 阶段 2 回归零像素差、秘密扫描 0 命中。

## 3. 视觉验收（Review E）

证据与逐项结果见 [review-e.md](review-e.md)，本地 `.artifacts/visual/156/`（不提交）：

- `manifest.json`：117 状态清单、双哈希、环境、视口/主题/状态矩阵；`geometry-contrast-report.json`：117/117 pass、84/84 contrast、2 个 accepted exemption 类；`secret-scan.json`：文本 4 + PNG 127 张元数据 0 命中；`regression.json`：8/8 零像素差；`prototype-comparison.json` + `prototype-side-by-side/` 6 组并排；`screens/` 117 张；`contact-sheets/` 4 张汇总图。
- 矩阵覆盖：9 正式视口 × 浅/深 × 新会话/对话；审批、问答、停止、失败重试、长文本、展开过程、断线重连（1440/390 × 浅/深）；移动抽屉、模型/策略/项目菜单、拖放遮罩、系统主题、横屏 844×390、短视口 390×420/320×320、200% 缩放等效 720×450、安全区 47/34/24/24、64px 图标轨；以及阶段 2 回归样本。
- Review E 发现并修正：新会话垂直位置（桌面/移动原型对齐 1–3px）、抽屉关闭按钮 36→44px、reduced-motion 过程 shimmer 黑条（补齐 background-clip/降级为纯色）、320px Composer 工具栏重叠（模型按钮收缩省略/窄屏隐藏策略文字与箭头，并加入重叠几何断言）、侧栏拖拽宽度过渡拖慢（移除 transition）、视觉采集资源图标异步与失败夹具消息稳定性。
- 等价替换记录：见各阶段 `review-a..d.md`、`tasks.md` 执行记录与 `feature-inventory.md` 审计表；互斥视觉断言变更保留语义/可访问名称/失败路径断言（侧栏 `.ws321-session-dot`、Composer ds token、用户气泡无 surface 卡片/助手无边框、Toast 安全区偏移、入口设置页/主导航、资源窗口保持原侧栏坐标体系、`WorkspaceShell.test` 居中布局资源开关可达）。
- 接受差异：阶段 4 资源面板/窗口、`ResourceDock` 新会话浮栏、移动顶栏无工作区按钮；移动模型/策略/项目菜单仍为 ds 浮层/下拉（保留两级/键盘/焦点/可访问名）；视觉夹具为合成数据。详见 review-e §4。

## 4. 真实 Server 业务闭环（CONV-6 新增）

`e2e-auth/conversation-workspace.spec.ts`（真实 Server + 真实 HTTP/WS + 虚拟认证器）：

1. 侧栏 272↔64px 图标轨/展开、无旧 TopBar、无 banner；新会话居中“今天想做什么？”/项目选择切换、Composer 几何、目标项目菜单；发送 `question` → `ask_user` 待处理问答回答后完成“已按选择继续。”、状态“已完成”；切严格审批 → `approve` 待处理审批 → 批准后真实补丁写入与 `查看文件 · note.txt` 成果；`cancel` 停止并显示已停止；`retry once` 失败结算（`PROVIDER_UNAVAILABLE`）→ 重试成功后完成。
2. 移动抽屉导航/新建会话/设置往返保留草稿/运维兼容弹窗真实打开/退出登录卸载私有工作区并重新 Passkey 登录；全流程秘密扫描（页面文本/localStorage/URL 无 `sk-e2e`）。
3. `scripts/e2e-server.ts` 增加 `question`、`retry once` fixture（仅测试夹具，无服务端产品逻辑改动）。

## 5. 阶段 1/2 回归与未迁移范围

- 阶段 2 视觉样本（155 archive）8 项逐像素 0 差异；设置/认证路径由 `e2e-auth` 全量 38/38 覆盖。
- 未迁移资源面板、窗口层、文件/Git/终端/预览、自动化/运维兼容弹窗、设置页保持功能；CONV-6 修复并回归：居中布局下资源折叠开关可达（浮动 `折叠/展开项目资源`）、`WindowLayer` 保持根级恢复既有无迁移窗口与资源树坐标/适配；真实 E2E 中资源/窗口/设置/认证连续路径通过。

## 6. 回退演练

在隔离 worktree 从最终提交逆序 `git revert --no-commit` CONV-7→CONV-2（6 个提交）：

- 每一步工作树精确等于对应的父提交，无未跟踪文件；最终工作树等于 CONV-1 提交 `938012be`（阶段 2 基线 `7aa15527` + 阶段 3 规格文档）；主工作区未受影响。
- 回退不触碰服务端产品逻辑、数据库/用户数据、契约、依赖或冻结原型；`apps/server`/`packages/shared`/`docs/prototypes/ui-redesign/v3.2.1` 无差异。回退后保留 `CONV-1` 文档无需清理偏好（草稿/侧栏宽度/主题键保持原样）。

## 7. 未验证项（按 Q13，留发布前补验）

- 真实 iOS Safari / Android Chrome、动态地址栏/dvh 真机、真实软键盘与输入法候选窗、系统返回手势、真实非零安全区、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台。
- 真实 Provider 流式长任务/重连与真实 PM2 服务不在此阶段范围；阶段 4/5/6 资源与完整页面迁移不在本切片。
- Chromium 视口/主题/安全区/缩放等效模拟通过不冒充真机验证。

## 8. 验收材料路径

- 规格：[spec.md](spec.md) · 计划：[plan.md](plan.md) · 任务：[tasks.md](tasks.md) · 功能审计：[feature-inventory.md](feature-inventory.md) · 视觉方案：[visual-acceptance.md](visual-acceptance.md)
- Review 记录：[review-a.md](review-a.md) · [review-b.md](review-b.md) · [review-c.md](review-c.md) · [review-d.md](review-d.md) · [review-e.md](review-e.md) · [review-f.md](review-f.md) · [review-g.md](review-g.md) · [review-h.md](review-h.md) · [review-i.md](review-i.md)
- 视觉脚本：[scripts/visual-stage3.mjs](../../scripts/visual-stage3.mjs)；本地证据：`.artifacts/visual/156/`（不提交）
- 真实业务流程：[e2e-auth/conversation-workspace.spec.ts](../../e2e-auth/conversation-workspace.spec.ts) · [e2e-auth/phase3-corrective.spec.ts](../../e2e-auth/phase3-corrective.spec.ts)；E2E 夹具：[scripts/e2e-server.ts](../../scripts/e2e-server.ts)
- 纠偏视觉门禁：[scripts/visual-stage3-gate.mjs](../../scripts/visual-stage3-gate.mjs) · [stage3-expected-states.json](baselines/stage3-expected-states.json) · [stage2-155 基线](baselines/stage2-155/README.md)


## 9. 独立验收纠偏验收（2026-12-21）

首次独立验收（`.artifacts/reports/156/independent-1797851327/review.md`，本地证据不改动）结论不通过，无 P0，列出 P1-01～03、P2-01～09（含 P2-04A-D/P2-05/P2-06）与 P3 两项。已按 [Review F](review-f.md) 全部修正并补回归，CONV-7 与阶段 3 保持 `review`，等待人类/独立复验。

### 9.1 纠偏任务与提交

- CONV-R1：P1/P2/P3 行为、布局、状态与单元回归修复（P1-01～03、P2-01～03/05/06、P3-01/02；P2-04D 文档口径见 R3）。
- CONV-R2：完整视觉门禁、143 状态矩阵、7 组原型/8 项阶段 2 基线哈希、决策感知审批与 `question multi` 夹具、真实纠偏 E2E（P2-04A-D）。
- CONV-R3：Review F、spec/plan/tasks/feature-inventory/visual-acceptance/acceptance/状态同步；保持阶段 3 `review`。

### 9.2 最终门禁（纠偏后候选）

- `pnpm check`：退出 0（check:artifacts + biome ci 无 error + typecheck；Web 128 文件/854 项、Agent 8 文件/80 项+1 跳过、Server 229 文件/1383 项+15 跳过）。
- `pnpm build`：退出 0（server 四入口 + web production；保留包体积提示）。
- `pnpm test:e2e`（Mock Chromium）：28/28 通过（16.2s）。
- `pnpm test:e2e:auth`（真实 Server + Vite dev，含新增 `phase3-corrective.spec.ts` 9 项）：47/47 通过（约 8m，隔离端口 3500/3501）。
- `pnpm test:e2e:prod`（真实 Server + production build，含新增 9 项）：47/47 通过（隔离端口 3640，4.3m）。首次全量曾复现既有偶发 `files.spec.ts:17`（line 115 目录滚动 `scrollTop` 时序），该用例单跑 1/1 通过；随后干净全量重跑 47/47 通过（与 §2 已登记的既有间歇项一致）。
- `node scripts/visual-stage3.mjs`（完整模式，默认端口 3220，production build）：143 状态、两次 SHA-256 全部一致（143/143 stable）、0 几何失败、84/84 对比度、7/7 冻结原型并排（含 64px 轨道同态）、8/8 阶段 2 回归零像素差、秘密扫描 0 命中，结论 `passed`；预期状态集合 `baselines/stage3-expected-states.json`（count=143）与 `baselines/stage2-155/` 哈希清单均匹配。
- `node --test scripts/visual-stage3-gate.test.mjs`：4/4 通过（缺失/重复/非法/多余状态、预期 manifest、基线缺失/哈希变化、partial 结论）。
- `node scripts/visual-stage3.mjs --scan-only`：文本 6 个文件 + PNG 159 张元数据，0 命中。
- 局部模式（`--only long-project-768x1024-light`）：写入 `.artifacts/visual/156/partial/`，结论 `partial-pass`，明确不是完整验收；产物与完整证据分离。
- `pnpm check:artifacts`、`git diff --check`：通过；暂存后核对 `git diff --cached` 无产物/秘密/无关文件。
- 真实纠偏 E2E 覆盖：P1-01 长项目/长模型/真实发送；P1-02 320×320/390×420/844×390 待处理/停止/历史；P1-03 卡订阅/已连接未订阅 socket/补拉失败/另一客户端推进/重试恢复且事件恰好一次；P2-01 加载失败脱敏/重试保留输入；P2-02 抽屉历史/焦点/设置返回/响应式释放；P2-03 触控 44px 与 47/34/24/24 安全区；P2-04C 拒绝审批文件未改/诚实回复/可继续；R1 移动草稿隐藏空菜单与中文状态。
- 原始门禁日志保存在本地 `.artifacts/reports/156/corrective/`（不提交）。

### 9.3 未验证项

与 §7 一致：真实 iOS Safari / Android Chrome、真实软键盘/输入法候选窗、系统返回手势、真实非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实 Provider 流式长任务与生产 PM2 运维/公网预览留发布前补验；Chromium 等效模拟不冒充真机。未 push/merge/release/version bump/进入阶段 4。

### 9.4 纠偏回退演练与范围核查

- 在隔离本地克隆（`/tmp/larness-rollback-corr`，不改主工作树）从纠偏 HEAD 逆序 `git revert --no-commit` CONV-R2 → CONV-R1，`git write-tree` 与 `e0f33226^{tree}` 精确一致；随后继续逆序 revert CONV-7 → CONV-2，工作树与 `938012be^{tree}` 精确一致。CONV-R3 仅文档/状态，纳入同一逆序序列后回到 `e0f33226` 再回退到 CONV-1 的路径不变。
- 纠偏未修改服务端产品逻辑、REST/WS/IPC/DB/配置/认证/审批边界、依赖、版本号或冻结原型；`scripts/e2e-server.ts` 仅测试夹具（审批决策感知回复、`question multi`）。仅新增 `baselines/` 中经精选的 8 张阶段 2 回归基线及哈希清单/预期状态集合，其余截图/日志留在 `.artifacts/`（已忽略）。


## 10. 第二轮独立验收纠偏验收（2026-12-22）

第二轮独立验收（`.artifacts/reports/156/review2/review.md`，基准 `184e9881`）不通过：4 项 P1（S1 预览模态焦点/历史/背景、S2 工作区列表失败归属与禁写、S3 短视口多行输入待处理/停止、S4 未同步过期审批/问答提交）、3 项 P2（Q1 `turn.failed` 原文透传、Q2 触控重试/预览/桌面断点粗指针、Q3 视觉业务状态误判与局部扫描污染）、1 项 P3（矩阵清单更新与基线只读冲突）。已按 [Review G](review-g.md) 全部修正并补回归；阶段 3 / CONV-7 保持 `review`，等待第三轮独立验收。

### 10.1 纠偏任务与提交

- CONV-R4（`0b79c789`）：P1 S1–S4、P2 Q1–Q2 行为/布局/触控/脱敏修复与单元/真实 E2E 回归（新增 `AttachmentPreview` 模态/历史、`useSnapshot` 状态、`Composer`/`ProjectControl`/`ProjectSidebar`/`ConversationWorkspace` 归属保护、`timelineStore` 写保护与 409 校准、`eventReducer` `turn.failed` 安全映射、`SettleNotice`/预览/粗指针触控、短视口 CSS 分配）。
- CONV-R5（`aaee59e6`）：Q3/P3 视觉门禁按状态断言真实业务目标/会话标题/状态/菜单/资源与错误态；局部证据与扫描隔离到 `.artifacts/visual/156-partial/`；新增 9 状态共 152 矩阵；新增不可变版本化清单 `baselines/stage3-expected-states.v2.json` 并修正恢复提示；gate 单测 6/6；旧基线与旧清单保持只读。
- CONV-R6（文档/状态提交）：更新 `spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`、新增 `review-g.md`、同步 `STATUS.md`/`specs/ROADMAP.md`/`specs/README.md`。

### 10.2 最终门禁（纠偏后候选）

- `pnpm check`：退出 0（`check:artifacts`、`check-artifacts.test.mjs` 1/1、`biome ci .`、typecheck；Web 133 文件 875 项、Agent 8 文件 80 项 + 1 跳过、Server 229 文件 1383 项 + 15 跳过）。
- `pnpm build`：退出 0（server 四入口 + web production；保留包体积提示）。
- `pnpm test:e2e`（Mock Chromium）：28/28 通过（15.4s）。
- `pnpm test:e2e:auth`（真实 Server + Vite dev）：55/55 通过（9.0m），含 S1/S2/S3/S4/Q1/Q2 新增真实回归与 P1-03 修正。
- `pnpm test:e2e:prod`（真实 Server + production build）：首跑 53/55（`files.spec.ts:115` 既有目录滚动时序偶发、`R1` 偶发缺最终答复；两者独立单跑均 1/1 通过）；完整复跑 54/55，仅 `files.spec.ts:115` 同一既有偶发（单独复跑 1/1 通过）；其余 54 项通过；未放宽断言/未以固定等待掩盖。
- `node scripts/visual-stage3.mjs`（完整模式，production build，默认端口 3220）：152/152 状态两次 SHA-256 一致、0 几何失败、84/84 对比度、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描 4 文本/159 PNG 0 命中，结论 `passed`；版本化清单 `baselines/stage3-expected-states.v2.json`（count=152）与 `baselines/stage2-155/` 哈希匹配。
- `node --test scripts/visual-stage3-gate.test.mjs`：6/6 通过（原 4 项 + 版本化清单/只读基线恢复指引 + 局部扫描隔离）。
- `node scripts/visual-stage3.mjs --scan-only`：4 文本/159 PNG，0 命中。
- 局部模式（`--only long-input-question`）写入 `.artifacts/visual/156-partial/`，结论 `partial-pass`，明确非完整验收；运行前后完整 `.artifacts/visual/156/` 2206 文件 SHA-256 清单一致。
- 负例（隔离副本 negative.patch 注入 `GET /api/sessions?limit=100` 500）：单跑 `mx-conversation-768x1024-light` 结论 `partial-failed`、退出 1，不再把错误业务状态当稳定样本。
- 原始门禁/视觉/负例日志存本地 `.artifacts/reports/156/review2/` 与 `/tmp` 临时记录（不提交）；提交清单与环境见 Review G §4。

### 10.3 回退演练与范围核查（纠偏提交）

- 在隔离本地克隆/工作树从最终纠偏 HEAD 逆序 `git revert --no-commit` CONV-R6 → CONV-R5 → CONV-R4，结果树精确等于 `184e9881`；未触碰主工作区、真实数据、服务端产品逻辑、共享协议、数据库、契约、依赖、版本号、冻结原型或既有基线/清单。
- 纠偏只改 `apps/web`、`e2e-auth/phase3-corrective.spec.ts`、`scripts/visual-stage3*.mjs`、新增 `specs/156-web-conversation-workspace/baselines/stage3-expected-states.v2.json` 与规格/验收/状态文档；`scripts/check-artifacts.mjs` 与旧 `stage3-expected-states.json`/`stage2-155/` 无差异；`git diff --check` 通过；暂存后 `pnpm check:artifacts` 通过。

### 10.4 未验证项

- 与 §7/§9.3 一致：真实 iOS Safari / Android Chrome、真实软键盘/输入法候选窗、系统返回手势、真实非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务与正式 PM2 运维/公网预览留发布前补验；Chromium 等效模拟不冒充真机通过。
- 未 push / 合并 / 发布 / 版本 bump / 进入阶段 4 或 5；阶段 3 与 CONV-7 保持 `review`。


## 11. 第三轮独立验收纠偏验收（2026-12-22）

第三轮独立验收（`.artifacts/reports/156/review3/review.md`，基准 `bbd1eaa0`）不通过：1 项 P1（审批 409 后补拉失败旧批准按钮重新开放并可重复 POST，问答同类）与 4 项 P2（短视口重连横幅遮挡导航/会话菜单、工作区失败附件入口静默丢弃、未知大写错误码进入失败卡片、多题断言/同名会话定位/零创建计数与 files/m1 偶发测试可靠性）。已按 [Review H](review-h.md) 全部修正并补回归；阶段 3 / CONV-7 保持 `review`，等待第四轮独立验收。

### 11.1 纠偏任务与提交

- CONV-R7（`67cd3865`）：审批/问答 409 与提交失败立即校准锁 + 新代次权威补拉、排队/重试/旧代次不得提前开放；补拉与 delta 竞争的消息顺序修复（m1 偶发根因）；短视口 320×320/390×420/844×390 重连横幅避让与恢复后完整多题提交；附件选择/拖放/粘贴统一就绪与归属反馈并保留空托盘；`turn.failed` 错误码白名单（未知大写/非字符串归 `INTERNAL`）；多题精确断言、失败发送尝试计数、项目+会话 ID 定位与 files 粘性工具栏滚动测试根因；视觉门禁对故意禁用附件控件的几何适配。
- CONV-R8（文档/状态提交）：更新 `spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`，新增 `review-h.md`，同步 `STATUS.md`、`specs/ROADMAP.md`（本提交）。

### 11.2 关键失败与根因复核

- **m1:261 最终答复缺失**：Prod 100 轮循环在第 5 轮复现并抓包（服务端 seq11/12 已持久化，UI 只有第一段答复且已完成）。根因是补拉未完成时最终步骤 `assistant.delta` 先创建占位消息，后续权威补拉把更早消息追加到占位之后，`assistant.message` 又原地替换占位，导致最终答复在数组顺序上早于第一段答复被归为过程内容；修复后 100/100 轮通过，事件顺序单测与 m1 全量通过。
- **files:115 滚动为 0**：Prod 重复 10 次出现 3 次失败并记录滚动日志：资源侧栏展开 200ms 宽度过渡未完成时 Playwright 点击的 `scrollIntoViewIfNeeded` 将已滚 180px 的粘性工具栏按布局盒滚回顶部，pointerdown 读到 0；测试等待展开过渡完成并以真实中心点击（轮询命中验证）后 10/10 通过，原断言未放宽。
- **S3 短屏重连**：红前日志显示 320×320 横幅与 composer 几何交叠来自新会话停靠 290ms 动效未完成时的临时 transform；测试等待动效完成（非固定等待）后四个 viewport/真实点击/多题提交与停止均通过。最终 Auth 首跑 49/58 的失败已定位为测试自身断言（多题实选 `npm`、Q1 卡片分隔符、S3 动效时序导致等待 input 问答占用 TurnQueue 槽位并级联后续测试）；修正测试后完整重跑 58/58，无产品功能回归。

### 11.3 最终门禁（纠偏后候选 `67cd3865`）

- `pnpm check`：通过（`check:artifacts`、`check-artifacts.test.mjs`、biome、typecheck；Web 135 文件 883 项、Agent 8 文件 80 项 + 1 跳过、Server 229 文件 1383 项 + 15 跳过）。
- `pnpm build`：通过（server 四入口 + web production）。
- `pnpm test:e2e`（Mock Chromium）：28/28 通过。
- `pnpm test:e2e:auth`（真实 Server + Vite dev，隔离端口 3760/3761）：完整重跑 58/58 通过。
- `pnpm test:e2e:prod`（真实 Server + production build，隔离端口 3770/3771）：首跑 58/58 通过（含 files/m1 修复与新增回归）。
- 视觉：完整 `node scripts/visual-stage3.mjs` 152/152 状态双哈希一致、0 几何失败、84/84 对比度、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描 4 文本 + 159 PNG 0 命中，结论 `passed`；`--scan-only` 0 命中；`node --test scripts/visual-stage3-gate.test.mjs` 6/6；局部 `--only long-input-question-320x320-light` 写独立 `.artifacts/visual/156-partial/`，结论 `partial-pass`，完整目录前后 SHA-256 一致；隔离副本 `negative.patch` 注入列表 500 跑 `mx-conversation-768x1024-light` 得 `partial-failed` 退出 1，完整目录哈希不变。新证据归档 `.artifacts/visual/156/review3-corrective/{full,partial,negative}/`，原 `.artifacts/visual/156/` 保持。
- 阶段 1 视觉：`--review-final --round original-ports` 重拍 508 张，与第三轮 508/508 逐字节一致；对阶段 1 归档 22 张 `auth-l3` 顶部差异（y≤172）与第二轮一致。
- 回退：隔离克隆逆序 revert CONV-R8 → CONV-R7 后 `git write-tree` 精确等于基准 `bbd1eaa0` 树；未改服务端产品逻辑、契约/数据库/配置/依赖/冻结原型/历史基线/版本号。

### 11.4 未验证项

- 与 §7/§9.3/§10.4 一致：真实 iOS Safari / Android Chrome、真实软键盘与输入法候选窗、真实系统返回手势、真实非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务与正式 PM2 运维/公网预览留发布前补验；Chromium 等效模拟不冒充真机通过。
- 未 push / 合并 / 发布 / 版本 bump / 进入阶段 4 或 5；阶段 3 与 CONV-7 保持 `review`。


## 12. 第四轮独立验收纠偏验收（2026-12-22）

第四轮独立验收（`.artifacts/reports/156/review4/review.md`，基准 `afef26fa`）不通过：1 项 P1（换 WS 后同序号订阅确认绕过 409/提交失败校准锁并存在重复 POST 风险）与 2 项 P2（延迟 409 污染新草稿/会话并触发错误目标补拉；视觉门禁对所有 disabled 工具栏控件统一豁免中心命中）。已按 [Review I](review-i.md) 全部修正并补回归；阶段 3 / CONV-7 保持 `review`，等待第五轮独立验收。

### 12.1 纠偏任务与提交

- CONV-R9（`2846edaf`）：`subscribed` 恢复路径与 `syncEvents` 共用会话/代次判断，未满足校准锁时同序号或前进重连都进入 `subscribed_syncing` 并等待新的权威补拉；`load`/`disconnect` 清理代次；定时器/失败错误写入限定原会话。新增 3 项校准单测与 1 项真实 E2E（换 WS 同序号）。
- CONV-R10（`e4094f3f`）：审批/问答提交前捕获原 `sessionId` + `loadToken`，失败回调仅在原会话/原加载代次仍当前时锁定并补拉，成功迟到结果同样丢弃；`syncEvents` 与 `lockForAuthoritativeSync` 校验加载代次并排除 `draft_`。新增 `timelineSwitchIsolation.test.ts` 4 项与 2 项真实延迟 409 切草稿 E2E。
- CONV-R11（`98ed3d6d`）：`scripts/visual-stage3-gate.mjs` 新增 `composerToolbarIssues`，仅豁免列表失败 `new-chat` 的“添加附件”，其余居中新会话正向断言附件存在/启用/中心命中并保留列表失败禁用断言；gate 单测 +1（共 7 项）覆盖禁用变异，隔离脚本变异负例 `partial-failed` 退出 1。
- 辅助格式整理：`074cc4d3`（仅 Biome 格式化 R9/R10 测试文件）；测试收尾 `95c8c6ac`（R9 新增 E2E 用真实拒绝结束原 Turn，避免共享 auth Server 调度槽被挂起审批占用；无产品逻辑改动）。
- CONV-R12（文档/状态提交）：更新 `spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`，新增 `review-i.md`；同步 `STATUS.md`、`specs/ROADMAP.md`。

### 12.2 关键失败与根因复核

- **P1 同序号重连**：`connectSocket` 的 `subscribed` 分支只用 `currentSequence > lastSeq` 判断是否补拉；409/提交失败校准锁产生后若补拉失败进入 `sync_failed`，换 WS 重连同序号（`lastSeq` 已包含该序号）直接 `connected`，按钮重新开放并可再次 POST。修复后把 `requiredSyncGeneration > completedSyncGeneration` 并入订阅确认条件；同序号重连也必须走新权威补拉，失败保持 `sync_failed`，成功后才解锁并应用有效 pending ID 状态。
- **P2 延迟 409**：失败 catch 无条件 `lockForAuthoritativeSync(sessionId)` 递增全局代次并调用 `get().syncEvents()`，后者读取当前会话；切到新草稿后对 `draft_…/events` 请求 404 ×3，并因 `sync_failed` 显示重连 banner/错误项而重试仍作用于草稿。修复后失败处理先比对原会话与加载代次，不匹配时仅抛出错误不作副作用；`syncEvents` 入口与后续周期全面校验加载代次并排除草稿；成功路径也拒绝旧代次结果。
- **P2 视觉豁免**：工具栏命中循环以 `item.disabled !== true` 跳过所有禁用控件，导致正常状态在采集前临时 `disabled=true` 也能通过。修复后由共享纯函数判定：仅列表失败 `new-chat` 的“添加附件”可禁用且不要求命中，其余正常状态必须存在、启用且中心命中；该变异纳入 gate 单测与隔离实跑负例。

### 12.3 最终门禁（纠偏后候选）

- 红前证据：`.artifacts/reports/156/review4-corrective/` 保存 `unit-calibration-p1-red.log`、`unit-switch-isolation-red.log`、`unit-visual-gate-red.log`。
- `pnpm check`：通过（`check:artifacts`、`check-artifacts.test.mjs`、biome ci 0 error、typecheck；Web 136 文件 890 项、Agent 8 文件 80 项 + 1 跳过、Server 229 文件 1383 项 + 15 跳过）。
- `pnpm build`：通过（server 四入口 + web production；保留包体积提示）。
- `pnpm test:e2e`（Mock Chromium，5179）：28/28 通过。
- `pnpm test:e2e:auth`（真实 Server + Vite dev，3760/3761）：首跑 53/61（新增 R9 E2E 遗留等待审批 Turn 占用共享 Server 调度槽级联后续 8 项超时，属测试夹具收尾问题；修正测试收尾后定向 4/4 通过），完整重跑 61/61 通过（10.2m；含 3 项新增回归）
- `pnpm test:e2e:prod`（真实 Server + production build，3770/3771）：61/61 通过（5.5m；含 3 项新增回归）
- 视觉：完整 `node scripts/visual-stage3.mjs`（默认端口 3220，production build，提交 `95c8c6ac`）152/152 状态双哈希稳定、0 几何失败、84/84 对比度通过、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描 4 文本 + 159 PNG 0 命中、结论 `passed`；版本化清单 `stage3-expected-states.v2.json`（152）与 `stage2-155` 基线匹配；新证据归档 `.artifacts/visual/156/review4-corrective/full/`，原完整目录历史证据备份恢复保持。
- 门禁负例与证据保护：正常局部（`--only mx-new-chat-390x844-light`）`partial-pass`；隔离脚本在正常就绪后确认“添加附件”可用再置 `disabled=true`，同状态运行得 `partial-failed` 退出 1，报告 `attachment control unexpectedly disabled` 与 `attachment control center not hit-testable`；均写独立 `.artifacts/visual/156-partial/` 并归档于 `.artifacts/visual/156/review4-corrective/{partial-normal,partial-disabled-negative}/`，未改正式完整证据与历史基线。
- `node scripts/visual-stage3.mjs --scan-only`：文本 4、PNG 159 元数据，0 命中。
- `node --test scripts/visual-stage3-gate.test.mjs`：7/7 通过。
- 回退演练：隔离本地克隆逆序 `git revert --no-commit` `95c8c6ac` → `074cc4d3` → `98ed3d6d` → `e4094f3f` → `2846edaf` 后 `git write-tree` 为 `62b72f2c…`，与基准 `afef26fa` 树精确一致；R12 文档提交仅改规格/状态文档。
- 原始红/绿/门禁/视觉/负例日志保存在本地 `.artifacts/reports/156/review4-corrective/` 与 `.artifacts/visual/156/review4-corrective/`（不提交）。

### 12.4 回退演练与范围核查

- 提交范围 7 个代码/测试/脚本文件（`timelineStore.ts`、`timelineCalibration.test.ts`、`timelineSwitchIsolation.test.ts`、`phase3-corrective.spec.ts`、`visual-stage3-gate.mjs`、`visual-stage3-gate.test.mjs`、`visual-stage3.mjs`）+ R12 文档；`apps/server`/`packages/shared`/`docs/contracts`/`docs/adr`/`docs/prototypes`/依赖/版本号/数据库/历史基线/清单零差异；`check:artifacts` 与 `git diff --cached --check` 通过，确认阶段 3 / CONV-7 保持 `review`，无 push/merge/release/version bump/阶段 4/5。

### 12.5 未验证项

- 与 §7/§9.3/§10.4/§11.4 一致：真实 iOS Safari / Android Chrome、真实软键盘与输入法候选窗、真实系统返回手势、真实非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务与正式 PM2 运维/公网预览留发布前补验；Chromium 等效模拟不冒充真机通过。
- 未 push / 合并 / 发布 / 版本 bump / 进入阶段 4 或 5；阶段 3 与 CONV-7 保持 `review`。


## 13. 第五轮独立验收纠偏验收（2026-12-22）

第五轮独立验收（`.artifacts/reports/156/review5/review.md`，基准 `47fe0f6f`）不通过：1 项 P1（页面禁止发送时历史失败卡片重试与失败快照“重试上一条”仍能创建 Turn，共 6 个反例），2 项 P2（附件托盘重试在会话加载失败时仍上传；审批/问答到期后、倒计时刷新前仍可提交），以及既有 1 项 P1（终端新建后迟到的输入权确认抢走改名框焦点，R-16 连续性复验）。已按 [Review J](review-j.md) 全部修正并补回归；阶段 3 / CONV-7 保持 `review`，等待第六轮独立验收。

### 13.1 纠偏任务与提交

- CONV-R13（`87e932af`）：新增共享 `sendTargetIssue`/工作区可信缓存判定，普通发送、快捷键、历史失败重试、失败快照重试与 store 统一目标校验，禁止时明确原因并保留草稿/失败快照/附件/幂等键，恢复后仅向原目标提交一次；附件失败托盘按钮与回调复核可用性/归属并保留失败文件；审批/问答点击与 store 前置到期检查、后台恢复/重连与无到期字段兼容；终端迟到输入权保护改名/编辑/隐藏工作区焦点并保留正常自动聚焦。新增 5 个单测文件、扩展 8 个既有单测（含既有目标缓存夹具种子）与 6 项真实 E2E。
- CONV-R14（文档/状态提交）：更新 `spec.md`、`plan.md`、`tasks.md`、`feature-inventory.md`、`visual-acceptance.md`、`acceptance.md`，新增 `review-j.md`；同步 `STATUS.md`、`specs/ROADMAP.md`。

### 13.2 关键失败与根因复核

- **P1 禁止发送时重试**：`Timeline.tsx` 历史失败重试直接调用 `send(input)`，`Composer.retryFailed` 绕过 `canSend`，`timelineStore.send` 未检查工作区/项目/会话加载，导致缺失项目、列表 500、事件加载失败时仍可 POST 同会话 Turn。修复后统一校验目标并阻止在修改草稿/快照/附件/幂等键之前执行；恢复只向原会话成功提交一次，保持已确认 Query 缓存的信任语义。
- **P2 附件托盘重试**：`Composer.retryItem` 与 `AttachmentTray` 重试按钮未接入可用性判断；修复后在按钮与回调双重复核并保留失败文件，恢复后手动重试一次上传。
- **P2 到期边界**：审批/问答仅依赖每秒 `now`，点击到下一次刷新之间仍可提交；修复后点击与 store 都按当前时间拦截，过期立即刷新，后台恢复/重连后仍保持禁用，无到期字段审批兼容。
- **既有 P1 终端焦点**：`LiveTerminalView.applyLease` 无条件 `term.focus()` 抢占改名框；修复后只对可见容器、非编辑焦点、非外部模态允许自动聚焦，正常创建/手动接管仍自动聚焦。

### 13.3 最终门禁（纠偏后候选 `87e932af`）

- `pnpm check`：通过（`check:artifacts`、`check-artifacts.test.mjs`、biome ci、typecheck；Web 141 文件 915 项、Agent 8 文件 80 项 + 1 跳过、Server 229 文件 1383 项 + 15 跳过）。
- `pnpm build`：通过（server 四入口 + web production）。
- `pnpm test:e2e`（Mock Chromium）：28/28 通过。
- `pnpm test:e2e:auth`（真实 Server + Vite dev，隔离端口 3780/3781）：67/67 通过（11.3m；含 6 项新增 S5 真实回归与既有终端/连续性回归）。
- `pnpm test:e2e:prod`（真实 Server + production build，隔离端口 3790/3791）：67/67 通过（6.0m；含 6 项新增 S5 回归）。
- 视觉：完整 `node scripts/visual-stage3.mjs`（提交 `87e932af`，production build，默认端口 3220）152/152 状态双哈希稳定、0 几何失败、84/84 对比度通过、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描 4 文本 + 159 PNG 0 命中，结论 `passed`；版本化清单 `stage3-expected-states.v2.json`（152）与 `stage2-155` 基线匹配；新证据归档 `.artifacts/visual/156/review5-corrective/full/`，原完整目录历史证据备份恢复保持（`screens/` 152 文件与顶层 5 份 JSON SHA-256 一致）；`node scripts/visual-stage3.mjs --scan-only` 文本 4 / PNG 159 0 命中；`node --test scripts/visual-stage3-gate.test.mjs` 7/7 通过。
- 原始日志保存在本地 `.artifacts/reports/156/review5-corrective/`（不提交）；未修改视觉脚本、152 状态清单、阶段 2 基线或冻结原型。

### 13.4 回退演练与范围核查

- 在隔离本地克隆（本地 `.artifacts/reports/156/review5-corrective/` 临时目录，不改主工作树）从最终 HEAD 逆序 `git revert --no-commit` CONV-R14 → CONV-R13（`87e932af`）后 `git write-tree` 为 `93bc6092…`，与基准 `47fe0f6f` 树精确一致；`git diff --name-only 47fe0f6f..HEAD` 仅 34 个 Web 代码/测试/规格与状态文档文件，`apps/server`/`packages`/`docs/contracts`/`docs/adr`/`docs/prototypes`/根与 Web `package.json`/`pnpm-lock.yaml` 零差异。
- `check:artifacts`、暂存 `git diff --cached --check` 通过；确认阶段 3 / CONV-7 保持 `review`，无 push/merge/release/version bump/阶段 4/5。

### 13.5 未验证项

- 与 §7/§9.3/§10.4/§11.4/§12.5 一致：真实 iOS Safari / Android Chrome、真实软键盘与输入法候选窗、真实系统返回手势、真实非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务与正式 PM2 运维/公网预览留发布前补验；Chromium 等效模拟不冒充真机通过。
- 未 push / 合并 / 发布 / 版本 bump / 进入阶段 4 或 5；当时阶段 3 与 CONV-7 保持 `review`，后续决定见 §14。

## 14. 最终验收

2026-12-22，第五轮修复独立复验通过，人类负责人确认阶段 3 正式收口。工作区导航、新会话与 Composer、时间线、成果、审批与问答、断线恢复和前序连续性通过本阶段验收。CONV-1～CONV-7、CONV-R1～CONV-R14 全部为 `done`。

### 复验范围与结果

在 macOS arm64、Node 24.22.2、pnpm 10.34.9、Playwright 1.65.0 Chromium 上复验 `df092ae8`。该提交相对 `87e932af` 仅更新文档。独立复验使用隔离 Server、虚拟 Passkey、合成 Provider 与临时项目。本地报告在 `.artifacts/reports/156/review6/review.md`，截图与清单在 `.artifacts/visual/156/review6/`。

| 范围 | 结果 |
|---|---|
| 第五轮反例与对照 | 7/7 反例、5/5 正常对照通过。项目缺失、列表或会话加载失败时重试未产生新写入，恢复后只向原目标提交一次。到期后点击审批或问答未发出请求。终端输入权晚到时改名框保留焦点。 |
| 业务与连续性 | 独立复跑 Prod 的 S5 6/6、既有桌面与移动对话及终端 3/3，完整 Mock 28/28。完整 Auth 和 Prod 各 67/67 来自 §13 的修复门禁，独立复验未重复运行这两套全量。 |
| 工程与回退 | 构建通过。整仓检查首次在 FileTreePanel 测试中堆耗尽，第二次在 Server 原生文件监听测试中超时。两处单独复跑通过，最终原参数 `pnpm check` 通过（Web 915、Agent 80、Server 1383，另跳过 16 项）。在独立克隆逆序撤销 R14、R13，每步文件树与父提交一致，最终回到 `47fe0f6f`。 |
| 视觉与证据 | 152/152 状态双次稳定，几何失败 0，对比度 84/84，原型并排 7/7，阶段 2 八图零像素差。复算两轮清单哈希，120 张相同，32 张仅答复时间不同。人工查看关键反例和全部差异区域。4 份文本及 159 张 PNG 元数据扫描零命中，未做像素 OCR。 |

### 发布前补验与阶段边界

- 沿用 Q13，发布前补验真实 iOS Safari、Android Chrome、软键盘与输入法候选窗、系统返回手势、非零安全区设备、读屏和真实 200% 浏览器缩放。其他平台、真实外部 Provider 长任务、正式 PM2 运维及公网预览不在本次验证范围。
- 会话加载失败时，输入框上方和“重试上一条”旁可能重复显示同一原因。禁用与保稿行为正确，作为非阻塞文案观察保留。
- 本次收口仅更新文档。未启动阶段 4，未推送、合并或发布。
