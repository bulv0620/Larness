# 156 Review G · 第二轮独立验收纠偏与复验记录

[规格](spec.md) · [计划](plan.md) · [任务](tasks.md) · [验收](acceptance.md) · [视觉验收](visual-acceptance.md)

> 日期：2026-12-22 · 分支 `refactor/web-ui` · 阶段 3 状态保持 **`review`**（第二轮独立验收纠偏完成，等待第三轮独立验收；不自行收口）。
> 触发：第二轮独立验收（`.artifacts/reports/156/review2/review.md`，基准 `184e9881`）结论不通过：4 项 P1（S1–S4）、3 项 P2（Q1–Q3）、1 项 P3。

## 1. 结论

全部 P1/P2/P3 已逐项复现、补回归并修复，未修改服务端产品逻辑、REST/WS/IPC/数据库/配置/依赖/契约/冻结 V3.2.1 原型，未写草稿到持久存储，未放宽断言或覆盖历史基线。阶段 3 / CONV-7 保持 `review`，等待第三轮独立验收；未 push、未合并、未发布、未进入阶段 4/5。

## 2. 缺陷逐项修正与回归

| 验收项 | 修正 | 回归/证据 |
|---|---|---|
| P1 S1 附件预览焦点穿透、误发、返回丢稿 | `AttachmentPreview` 改用 `@larness/ui` Radix `Dialog` + `useOverlayHistory`：正反向焦点陷阱、Esc/遮罩受控、打开时对 `#root`/workspace-home 加 `inert`/`aria-hidden`、关闭恢复原焦点/原稿/附件；保持本地文本/图片/service 预览、图片 object URL 释放与禁用提示；内容层级在遮罩之上（`z-[341]`） | `AttachmentPreview.test.tsx`（10 项：焦点循环、焦点归还、浏览器返回、inert 隔离、本地文本/图片回收、服务端预览）；真实 E2E S1（Tab/Shift+Tab、Enter 不误发、后退关闭保留草稿/附件、服务端预览零额外写） |
| P1 S2 工作区列表失败目标归属错误、仍可发送 | `useSnapshot` 暴露 `loading/error/ready`、可信缓存与 `isRefetchError`；侧栏区分加载/失败/空/刷新失败并提供中文重试；`ProjectControl` 未知项目显示加载失败/不可用而非“独立会话”；`ConversationWorkspace` 既有会话保留真实标题/失败态而非“新会话”；`Composer` 在归属未确认时禁用写动作并保留草稿 | `snapshotQuery.test.tsx`（三路失败/延迟/成功为空/可信缓存刷新失败）、`WorkspaceSnapshotUi.test.tsx`（加载/错误/重试/精确 projectId+策略/既有会话标题）、真实 E2E S2（列表 500、目标非独立会话、零创建、恢复后草稿保留、精确 projectId+strict、既有会话真实标题不可发送） |
| P1 S3 短视口多行输入压塌待处理/停止 | `workspace-v321.css` 调整底部 dock 最大高度并按剩余高度分配资源条/待处理区/Composer；短视口 compact Composer padding/gap 与 cap 输入高度（≤520px:52px，≤390px:26px）内滚；`pending-zone` 最小可见/可滚动；`ResourceDock` 可让位；短视口重连横幅收缩到顶栏/头部区域不遮挡 dock；`Composer` resize/orientation 重新计算输入高度 | 真实 E2E S3（320×320/390×420/844×390 + 47/34/24/24 安全区 + 8 行输入 + 多问题 + 断线横幅 + 附件托盘；全部裁剪祖先/可见面积/中心命中校验；真实指针推进/停止）；视觉 `long-input-question-320x320-light` 几何断言 pending zone≥40、输入 cap、主按钮/停止命中 |
| P1 S4 未同步期间提交过期审批/回答 | UI 在 `connection !== "connected"` 时禁用审批批准/拒绝、问答提交/跳过并保留输入/阅读/停止/重连；`timelineStore.resolveApproval`/`answerInput` 同层守卫抛安全中文；409/失败主动 `syncEvents` 校准，仅有效 pending 项可再提交 | `stalePending.test.ts`（全部非 connected 状态零 POST、恢复后提交、409 主动校准）、`PendingSyncUi.test.tsx`、真实 E2E S4 双页断线拒绝 + 409 竞态 + 修正后 P1-03 第二页推进/旧页零过期 POST |
| P2 Q1 `turn.failed` 原文透传 | `eventReducer` 以稳定错误码映射固定中文，未知/非法码归 `INTERNAL`，不再拼接服务端/异常 `message`；保留失败语义、重试、代码、正常消息、结构化 `fileResults` 与工具/命令详情 | `failureBackfill.test.ts`（REST 回放/WS 直接/补拉同步、合法消息与 fileResults 保留）、`SettleNotice` 渲染；真实 E2E Q1（真实 `retry once` Provider 脱敏 + REST 合成 `INTERNAL` 标记回归；body/Toast/storage/URL/history 均无标记） |
| P2 Q2 触控补齐遗漏 | `SettleNotice` 重试 44×44；附件预览关闭/标签/下载 44×44；粗指针覆盖桌面断点下 Composer 操作/附件/模型/策略按钮（844×390 停止 44×44）；预览内容层级修复确保中心命中 | E2E Q2（390×844 预览关闭/失败重试、844×390 粗指针停止，实测尺寸/中心命中）；视觉新增 `touch-844x390-error-light` 并扩展 `touchTargets` 覆盖结算重试/预览控件 |
| P2 Q3 视觉门禁误判业务状态、局部证据污染 | `visual-stage3.mjs` 业务断言：`data-workspace-status`、可见项目目标精确匹配、会话标题/侧栏 active 行/状态文本/会话菜单/资源树 note.txt 与错误状态显式断言；禁止固定等待掩盖；局部运行写独立 `.artifacts/visual/156-partial/`（完整目录哈希不变），秘密扫描仅扫正式输出（4 文本 + screens/side-by-side PNG）；新增会话错误/空模型目录/过期审批问答/提交失败/脱敏失败/粗指针/短视口长输入 9 状态共 152 状态 | 完整视觉 152/152 双哈希稳定、0 几何失败、84/84 对比度、7/7 原型、8/8 阶段 2 回归零像素差、秘密扫描 0 命中；negative.patch 列表 500 注入在隔离副本跑 `mx-conversation-768x1024-light` 得 `partial-failed` 退出 1；局部运行前后完整目录哈希一致 |
| P3 视觉矩阵更新说明与基线只读冲突 | 不改 `scripts/check-artifacts.mjs` 与既有 `stage3-expected-states.json` / `stage2-155/`；新增不可变版本化清单 `baselines/stage3-expected-states.v2.json` (152 ids)；脚本引用 v2，恢复提示改为新建版本化清单并说明 `check:artifacts` 拒绝修改既有基线；gate 单测覆盖新指引与局部扫描隔离 | `node --test scripts/visual-stage3-gate.test.mjs` 6/6；`check:artifacts` 与 `check-artifacts.test.mjs` 通过；`check:artifacts` 对修改既有基线负例保持拒绝 |

## 3. 关键实现说明

- **模态与历史**：预览通过 Radix `Dialog` 获得焦点陷阱/背景 aria-hidden/外部指针隔离，叠加自身 `inert` 根隔离与关闭归还焦点；`useOverlayHistory` 守卫返回先关顶层弹层，不改变 URL；服务端与本地预览共用同一组件，无新增服务端接口/存储。
- **快照状态**：`useSnapshot` 保留 `EMPTY_SNAPSHOT` 兼容读取方，但状态/是否有可信数据显式暴露；写入口（Composer 创建/发送/设置、ProjectControl 选择、侧栏新建）以可信归属为前提；恢复后草稿/附件/策略按原桶保留并只用确认的项目 ID 创建。
- **短视口分配**：底部 dock 使用剩余高度上限（桌面 `100% - 54px - 8px`、移动 `100% - 52px - safeTop - 8px`，≤520px 生效）；资源条 `flex-shrink` 优先让位、待处理区保底 44px 内滚、Composer compact 且输入按剩余高度 cap；重连横幅在短视口置于顶栏/头部范围避免覆盖待处理区。
- **失效动作保护**：连接状态非 `connected` 时 UI 禁用与 store 守卫双重保护；保留本地选择输入与停止/重连；409/失败补拉权威事件后以有效 ID 恢复或移除过期卡片。
- **错误脱敏**：`safeTurnFailureMessage` 只信任稳定错误码并映射安全中文；正常消息、`fileResults` 与已有契约结构不变。

## 4. 验证结果（2026-12-22）

- `pnpm check`：通过（`check:artifacts`、`check-artifacts.test.mjs` 1/1、biome ci、typecheck；Web 133 文件 875 项、Agent 8 文件 80 项 + 1 跳过、Server 229 文件 1383 项 + 15 跳过）。
- `pnpm build`：通过（server 四入口 + web production）。
- `pnpm test:e2e`（Mock Chromium）：28/28 通过（15.4s）。
- `pnpm test:e2e:auth`（真实 Server + Vite dev）：55/55 通过（9.0m），含新增 S1/S2/S3/S4/Q1/Q2 回归。
- `pnpm test:e2e:prod`（真实 Server + production build）：首跑 53/55，`files.spec.ts:115` 既有目录滚动时序偶发与 `R1` 偶发缺最终答复；两者独立单跑均通过（1/1）；完整复跑 54/55 仅 `files.spec.ts:115` 同一既有偶发（该用例独立复跑已通过），其余 54 项通过，未放宽断言/增加等待。
- 视觉：完整 `node scripts/visual-stage3.mjs` 152/152 状态双哈希一致、0 几何失败、84/84 对比度通过、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描（4 文本 + 159 PNG 正式输出）0 命中、结论 `passed`；`node scripts/visual-stage3.mjs --scan-only` 0 命中；局部 `--only long-input-question` 写 `.artifacts/visual/156-partial/`，完整 `.artifacts/visual/156` 2206 文件哈希前后一致；隔离副本 negative.patch 注入列表 500 跑 `mx-conversation-768x1024-light` 得 `partial-failed` 退出 1。
- 门禁单测：`node --test scripts/visual-stage3-gate.test.mjs` 6/6 通过。
- 范围核查：本轮只改 `apps/web`、`e2e-auth/phase3-corrective.spec.ts`、`scripts/visual-stage3*.mjs`、新增版本化清单与文档/状态；未改服务端产品逻辑、共享协议、数据库、依赖、版本号、冻结原型、既有基线文件或 `scripts/check-artifacts.mjs`。

## 5. 未验证与后续

- 与 Q13 一致：真实 iOS Safari / Android Chrome、真实软键盘与输入法候选窗、真实系统返回手势、非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务与正式 PM2 服务不在本轮验证范围；Chromium 等效模拟不冒充真机通过。
- 阶段 4/5/6 资源完整迁移、自动化/运维新页面不在此切片。
- `files.spec.ts:115` 为既有测试时序偶发，已记录首败、独立重跑通过及完整复跑结果，未修改该用例。
- 未 push/合并/发布/版本 bump/进入阶段 4/5；等待第三轮独立验收及人类决定。
