# ADR-078：问答与审批分离

- 状态：**accepted（2026-11-29）**
- 批准记录：2026-11-29 用户要求参考 opencode 等 harness 的询问弹窗并给出建议方案，随后明确「按照你推荐的来」；本 ADR 记录 spec [121](../../specs/121-agent-user-input/spec.md) 第 13 节的推荐默认。
- 关联：[121 spec](../../specs/121-agent-user-input/spec.md)、[051 Agent 工具契约](../../specs/051-agent-tool-contract/spec.md)、[ADR-040](ADR-040-autonomous-mode.md)、[ADR-042](ADR-042-phase-boundaries.md)、[ADR-076](ADR-076-command-allowlist-and-turn-approvals.md)。

## 背景

Larness 原有 `approvals` 只表达「授权」：L2 工具进入 `WAITING_APPROVAL`，用户批准或拒绝，批准结果按参数哈希复用。Agent 缺少产品方向、命名偏好、范围选择或无法读取的环境事实时，只能猜测，或在最终答复里用自然语言提问并结束 Turn。

OpenCode v2.4.2 把两类交互彻底分开：`permission.asked/replied` 只处理授权，`form.created/replied/cancelled` 处理信息收集；内置 `question` 工具建在 form 之上。Claude Code 的 `AskUserQuestion` 也是「问题 + 选项 + Other，回答作为工具结果」。

把提问塞进 `approvals` 有三个问题：`autonomous` 会免掉审批从而吞掉提问；回答只有 approve/reject，无法表达选项与自由文本；审计语义会把「补信息」误记为「授权」。

## 决策

1. **独立实体与事件**：新增 `input_requests` 表（`inp_`）、`input.requested` / `input.resolved` 事件与 `GET/POST /api/input-requests/:id`；不复用 `approvals` / `apv_`，不新增审批列。
2. **新增 `ask_user` 工具**：L0、不取项目锁、不进入 `approvedApprovalKeys`、不创建 approval；一次 1–4 个问题，每题 0 或 2–5 个选项，`multiple` 控制单选/多选。客户端自动追加「其他」自由输入，模型不得自己添加。
3. **回答是工具结果**：`{ status: answered | cancelled | expired, answers[{ questionIndex, selected, other? }] }`；Turn 在原地从 `WAITING_INPUT` 回到 `RUNNING`。跳过与超时返回 `ok=true + status`，不计工具失败或错误预算。
4. **策略不变**：`standard` / `strict` / `readonly` / `autonomous` 都可提问；问答不授予任何工具权限、不改 policy snapshot、不取锁。后续工具仍按原策略审批。
5. **定时任务不提问**：`origin=scheduled` 的工具面不注入 `ask_user`，执行层返回 `USER_INPUT_UNAVAILABLE`，避免无人应答的等待。
6. **生命周期**：默认 TTL 5 分钟、上限 15 分钟且不超过 Turn 剩余时长；同一 Turn 同时最多 1 个 pending，每 Turn 最多 3 次；用户跳过、Turn 停止、服务关闭都取消 pending；重启对账把残留 pending 置 `expired` 并把 Turn 标 `INTERRUPTED`。
7. **多客户端**：第一次有效提交生效；相同答案重试幂等，不同答案 409；刷新从事件重放恢复。
8. **秘密边界**：问题 / 标题 / 选项命中 password、api key、secret、credential、密码、密钥等模式时拒绝；日志与审计只记 ID、数量、状态，不记问答正文。自由输入旁提示回答会进入会话记录与模型上下文。
9. **UI**：输入框上方的浮动卡片（窄屏底部 sheet），多问题标签页，单选/多选/其他/跳过/计时，键盘 `1`–`9`、方向键、Enter、Space、Cmd/Ctrl+Enter；已回答 / 跳过 / 超时在时间线保留紧凑可展开卡片，pending 不在时间线重复渲染。
10. **模型面同步**：工具描述、schema、system prompt 与执行层一致；新增 `interaction` pack 加入 coding/plan；`PROMPT_VERSION` 递增，工具契约矩阵覆盖正反例。

## 备选方案

- **复用 `approvals`**：代码最少，但 `autonomous` 会吞掉提问、答案形态不匹配、审计语义混乱，否决。
- **纯文本提问后结束 Turn**：实现最简单，但丢失结构化答案，用户要重发一轮；只作为无 UI 场景的兜底文案。
- **全屏模态**：更像传统弹窗，但回答时常要回看代码 / diff；选择浮动卡片，窄屏再降级为 sheet。
- **通用 form 引擎 / MCP elicitation**：本期不做；实体保留 `kind` 扩展位。

## 影响

- **产品/UI**：多了一种打断方式；同一 Turn 不会永久等待，超时后 Agent 说明假设继续。
- **安全**：问答不是授权，不能绕过审批、锁或策略；秘密模式是保守防线，不是完整 DLP；不新增未鉴权接口，跨会话 ID 按 404。
- **数据/契约**：新增一张表、两个事件、两个 REST 路由与两个稳定错误码；旧客户端忽略 `input.*`；删除随 `turns` / `sessions` 级联。
- **回滚**：删除 `input_requests` 表、`ask_user` 注册与事件处理即可；旧代码不读取该表。

## 验证

- 单元：schema 边界、别名修复、答案校验与幂等、秘密模式、Turn 状态映射。
- 集成：创建 → 等待 → 回答 / 跳过 / 取消 / 超时 → 工具结果 → Turn 继续；`autonomous` 仍提问、L2 命令仍审批、`scheduled` 不提供；多客户端与重启对账。
- Web：事件 reducer、待答选择器、问答卡片、键盘与超时；E2E 用 Mock Provider 走完提问 → 回答 → 继续。
- 回归：`pnpm check`、`pnpm build`，涉及 UI 时 `pnpm test:e2e`。
