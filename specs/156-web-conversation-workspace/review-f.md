# 156 Review F · 独立验收纠偏与复验记录

[规格](spec.md) · [计划](plan.md) · [任务](tasks.md) · [验收](acceptance.md) · [视觉验收](visual-acceptance.md)

> 日期：2026-12-21 · 分支 `refactor/web-ui` · 阶段 3 状态保持 **`review`**（纠偏工程完成，等待独立/人类复验，不自行收口）。
> 触发：首次独立验收（`.artifacts/reports/156/independent-1797851327/review.md`，本地证据不改动）结论不通过；无 P0，修正全部 P1/P2/P3。

## 1. 结论

全部 P1（发送/停止可达、真实连接恢复）、P2（错误脱敏与重试、抽屉历史/焦点、触控与安全区、视觉门禁完整性、真实审批拒绝、问答键盘、本地附件预览）与 P2-04D 文档口径、P3（移动草稿菜单、中文过程状态）已修正并补回归。未修改服务端产品逻辑/契约/数据库/依赖/冻结原型；未 push/merge/release/version bump，未进入阶段 4。阶段 3 与 CONV-7 保持 `review`。

## 2. 缺陷逐项修正与回归

| 独立验收项 | 修正 | 回归/证据 |
|---|---|---|
| P1-01 长项目名挤走发送/策略/模型 | Composer 作为容器查询：窄容器项目控件独占一行、长项目名/长模型名省略且控件保持可点；工具栏/策略/发送不越出 Composer 边界 | `e2e-auth/phase3-corrective.spec.ts` P1-01（768 侧栏 360、1280 侧栏 360+资源 460、长模型、真实鼠标发送）；视觉 `long-project-768x1024-light`/`long-project-1280x800-light`/`sidebar-narrow` |
| P1-02 横屏等待回答无法点停止 | 短视口下时间线/待处理/Composer 按剩余高度收缩并可滚动，停止/输入框/历史与待处理操作在 320×320、844×390 可达 | 真实 E2E P1-02（320×320/390×420/844×390，真实键盘/回答/停止）；视觉短视口问答/审批/停止状态 |
| P1-03 未确认订阅就清除断线提示 | `TimelineConnection` 区分 `connected/connecting/awaiting_subscribe/subscribed_syncing/sync_failed/reconnecting`；只有确认 `subscribed` 且补拉完成且 socket 仍为当前代次才置 `connected`；订阅/补拉超时、失败重试、旧代次帧丢弃、手动重试替换未订阅/半开 socket；保留 1008 清理 | 单元 `timelineConnection.test.ts`（代次/超时/重试/延迟补拉）；真实 E2E P1-03 故障矩阵（卡订阅、手动重试、另一客户端推进、已订阅补拉失败、恢复后恰好一次）；视觉 `reconnect-question-390x844-light` |
| P2-01 加载失败透传原文/误报空闲/无重试 | `lib/api.ts` 增加稳定错误映射（`SafeMessageError`/`stableErrorText`/`sessionLoadErrorText`），会话加载失败显示“服务暂时不可用，请稍后重试。”与“重试加载”，会话头/移动顶栏标“加载失败”，保留草稿与附件并禁用发送/设置直到重试；项目/目录错误夹具有视觉覆盖 | `stableErrors.test.ts`、`SessionLoadError.test.tsx`、`SendLifecycle.test.tsx`；真实 E2E P2-01；视觉 `load-error-390x844-light`/`load-error-1440x900-light`、`no-model-*` |
| P2-02 抽屉历史堆积/模态残留/焦点被抢 | 统一 overlay history 栈与 `useOverlayHistory` 消费语义（预期程序化 pop 不重复入栈、导航关闭不归还隐藏焦点、设置 replace guard 消费）；切桌面释放 modal/焦点陷阱/快捷键并关闭 guard | `WorkspaceShell.test.tsx`（抽屉/历史/焦点/响应式/设置返回）、`navigation.test.tsx`（StrictMode 下 overlay guard 仍生效）；真实 E2E P2-02 与 `settings-navigation.spec.ts` 系统返回回归 |
| P2-03 44px 触控与安全区 | 移动/粗指针下模型、成果、过程行、抽屉添加项目/新建/退出等命中区 ≥44px；Composer/顶栏/时间线/抽屉/横幅应用左右上下安全区 inset；胶囊占位保持 44 | 视觉 143 状态几何断言（触控/安全区/抽屉 rect/row/touchTargets）；真实 E2E P2-03（注入 47/34/24/24 后逐个控件尺寸/边界/命中） |
| P2-04A 视觉门禁可漏测 | `scripts/visual-stage3-gate.mjs` + 测试；完整模式比对提交的 `baselines/stage3-expected-states.json`（143 ids，缺/多/重/非法名失败）；验证 7 组原型与 8 项回归完整、8 张阶段 2 基线 manifest SHA-256/字节数、输出被 Git 忽略；缺失给出重建说明；`--only`/`--skip-composite` 写 `.artifacts/visual/156/partial` 并标 `partial-*` | `scripts/visual-stage3-gate.test.mjs` 4/4；完整运行日志；`--only` 部分运行产物；`--scan-only` 0 命中 |
| P2-04B 矩阵/夹具覆盖不足 | 新增 26 个状态到 143：长项目/长模型窄容器、短视口问答/审批/停止、断线等待问答、加载失败、无模型/目录失败、767/768/1279 断点、侧栏 220/资源收起、1024 轨道对话、附件托盘/本地预览、问答其他/跳过确认；真实互动 E2E 覆盖拒绝审批/停止/重试/断网/焦点/输入；阶段 2 回归 8 张精选基线与 manifest/README 入库且记录来源与更新条件 | `node scripts/visual-stage3.mjs` 完整 143/143 双哈希稳定、0 几何失败、84/84 对比度、7/7 原型、8/8 回归；`baselines/stage2-155/` |
| P2-04C 拒绝审批仍称成功 | `scripts/e2e-server.ts` 审批夹具改为决策感知 `ProviderAdapter`：批准才写补丁并回复“补丁已应用。”；拒绝/错误返回“审批已拒绝，note.txt 未修改。”；新增 `question multi` 夹具（不改产品逻辑） | 真实 E2E P2-04C：严格审批拒绝后真实文件仍为 seed、无成果、诚实回复、可继续追问；视觉/单测审批与问答语义保持 |
| P2-04D 刷新/保活口径混写 | `spec.md` A6 与 §7 明确：同页隐藏/尺寸/路由保留内存草稿与附件；硬刷新只从 Server 重放资源/事件，未发送草稿/附件按 153 §第三轮/R-17 只驻内存，硬刷新丢失，不写入 localStorage/sessionStorage；无新增存储键 | 文档审阅；既有 DraftRecovery/E2E 草稿跨设置/移动通过；无新增存储键/秘密泄漏 |
| P2-05 键盘下移后 Enter 选择原项 | `PendingQuestion` 方向键移动真实 DOM 焦点并同步高亮/选中语义（含滚动可见），Enter/Space 走原生激活，保留 Tab/数字键/多选/其他/跳过确认/IME 保护 | `PendingQuestion.test.tsx`；真实 E2E/单测真实按键提交；视觉问答其他/跳过确认 |
| P2-06 本地附件按钮无响应 | 本地草稿文本/图片可直接预览（`File` 本地读取、object URL 回收）；不支持的二进制本地项禁用并提示“发送后可预览解析结果”；服务端已发送继续原预览；不提前建会话/上传 | `AttachmentPreview.test.tsx`、`AttachmentTray.test.tsx`；视觉 `attachments-draft`/`attachment-preview`；真实 E2E 附件/消息路径保持 |
| P3-01 手机草稿会话操作空菜单 | 移动顶栏草稿（无真实会话）隐藏会话操作触发器并保持居中占位胶囊；真实会话保留菜单 | 真实 E2E R1；视觉新会话/草稿/移动安全区状态几何与胶囊断言 |
| P3-02 过程状态英文与中文标题混排 | 面向用户状态统一中文（等待回答/等待批准/执行中/生成中/思考中/启动中/继续执行/已中断/已停止/执行失败/已完成），事件语义与无障碍名称不变 | `Timeline`/`Conversation`/`TimelineContinuation` 更新；真实 E2E R1；视觉状态文案断言 |

## 3. 关键实现说明

- **连接状态机**：`timelineStore` 仅对当前 session/epoch 的 socket 与 backfill 生效；订阅超时/重连/手动重试生成新 epoch，旧 epoch 事件、订阅确认与补拉结果被丢弃；补拉使用 after 序号并合并去重，失败进入 `sync_failed` 仍保留重试，不中断已有事件投影；`dispose`/1008 走既有清理。
- **错误脱敏**：不展示 `error.message` 原文；映射网络失败/超时/403/404/500/非 JSON 为稳定中文；失败不伪造空闲/成功；加载失败保留输入/附件并允许安全重载。
- **历史与焦点**：`useOverlayHistory` 记录 overlay 栈与程序化 pop 期望值；抽屉导航关闭不恢复隐藏菜单按钮焦点，待处理卡片保留焦点；切桌面释放 modal/焦点陷阱/键盘监听/历史 guard；设置跳转 replace 消费 guard 不累积历史。
- **视觉门禁**：完整模式要求固定端口默认 3220（阶段 2 回归基线“当前来源”含端口），缺失/变更基线/原型/预期状态集合均失败；局部运行永不输出 complete passed；证据路径由脚本 `git check-ignore` 验证。

## 4. 验证与证据

最终验证记录见 [acceptance §9](acceptance.md#9-独立验收纠偏验收2026-12-21)；证据：本地 `.artifacts/visual/156/`（完整运行 `manifest.json`/`geometry-contrast-report.json`/`regression.json`/`secret-scan.json`/`prototype-comparison.json`/`screens/`）、`.artifacts/visual/156/partial/`（局部运行）、`.artifacts/reports/156/corrective/`（门禁日志，均不提交）。独立验收原证据与冻结原型未修改。

## 5. 未验证与后续

- 未验证真机 iOS Safari / Android Chrome、真实软键盘/输入法候选窗、系统返回手势、非零安全区硬件、VoiceOver/TalkBack/NVDA 读屏、真实 200% 浏览器缩放、其他浏览器/平台、真实外部 Provider 长任务；Chromium 等效模拟不冒充真机。
- 阶段 4/5/6 资源完整迁移、生产 PM2 运维与公网预览不在本切片；真实发布与真机项按 Q13 留发布前补验。
- 未 push/合并/发布/版本 bump/进入阶段 4；等待人类负责人决定是否接受纠偏并收口阶段 3。
