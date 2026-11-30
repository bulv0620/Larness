---
id: 121-agent-user-input
title: Agent 询问用户与结构化回答
milestone: 发布后
status: done
depends_on: [051-agent-tool-contract, 095-single-agent-mode]
owners: [human]
created: 2026-11-29
updated: 2026-11-30
---

# 121 Agent 询问用户与结构化回答

> 状态：`done`（2026-11-30 人类验收通过）。方案与第 13 节推荐默认已由用户确认（「按照你推荐的来」），按 ADR-078 实施；实现与验证记录见 [tasks](tasks.md)。

## 1. 背景与问题

Larness 目前只有「审批」这一种人机交互：L2 工具进入 `WAITING_APPROVAL`，用户在输入框上方选择「批准本次 / 拒绝」。这解决的是**授权**，不是**信息缺口**。

当 Agent 缺少产品决策、命名偏好、范围选择或环境事实时，现在只有两条路：

1. 猜一个默认值继续，可能做错方向；
2. 在最终答复里用自然语言提问并结束 Turn，用户必须重新组织一句话发新 Turn，模型也拿不到结构化答案。

两条路都不理想：前者把不确定性留到后面，后者丢失了「问题—选项—回答」的结构，也无法在长任务中间暂停。

市面 Harness 的做法已经比较一致：

- **Claude Code** 的 `AskUserQuestion`：问题 + 短标题 + 若干带说明的选项 + 「Other」自由输入，多问题用标签页，回答作为工具结果返回（公开行为，具体上限以官方文档为准）。
- **OpenCode v2.4.2**（本机 `/Applications/OpenCode.app/Contents/Resources/opencode-cli` 可直接核对）把两类交互彻底分开：
  - `permission.asked` / `permission.replied`：`once | always | reject`，只处理授权；
  - `form.created` / `form.replied` / `form.cancelled`：通用表单，字段支持 `string / number / integer / boolean / multiselect`，`custom: true` 自动追加「Type your own answer」；
  - 内置 `question` 工具建在 form 之上：输入 `questions[{ question, header, options[{label,description}], multiple? }]`，输出 `answers: string[][]`；用户关闭时抛 `QuestionTool.CancelledError`（“The user dismissed this question”）；客户端无法展示时以取消消息让模型“做出合理假设并说明”。
- OpenCode 的 `question` 工具描述还固定了两条产品规则：**不要自己加 “Other” 选项**（UI 自动加），**推荐项放第一个并在 label 末尾加 “(Recommended)”**。

Larness 已经有 `approvals` 表、审批事件、轮询等待和审批 UI，具备实现「阻塞式提问」的全部基础设施。缺的是一个**与审批分离**的输入请求实体、一个 `ask_user` 工具和对应的浮层 UI。

## 2. 目标

- G-1：新增 `ask_user` 工具，允许模型在一次调用中问 1–4 个问题；每个问题可带 2–5 个选项，也可只留自由输入。
- G-2：回答以结构化工具结果返回给模型，Turn 在原地继续，不结束、不丢上下文。
- G-3：问题与审批完全分离：问答不授予任何工具权限，`autonomous` / `readonly` 下仍然可以提问。
- G-4：Web 端出现明确的询问浮层，支持单选、多选、自由输入、跳过、超时；键盘可完成全流程。
- G-5：刷新、重连、切换会话后，待回答问题从持久化事件恢复；多客户端只有一个回答生效。
- G-6：服务重启、Turn 取消、会话删除时，不留下永久等待的 Turn 或幽灵卡片。
- G-7：问答内容有边界、可审计但不泄露秘密；问题不能用来索取密码 / Token / API Key。
- G-8：模型实际收到的工具描述、schema、system prompt 与执行层一致，并纳入工具契约矩阵。

## 3. 非目标

- NG-1：不把审批改成问答，也不允许问答结果替代 `approvals` / `policySnapshotId` / 项目锁。
- NG-2：不做通用表单引擎（number / boolean / date / 文件选择 / 外部跳转）。v1 只有「单选 / 多选 + 自由文本」。
- NG-3：不接 MCP elicitation、ACP form、外部 Webhook 或系统通知。
- NG-4：不做「永久允许提问」「静默模式」或按会话关闭提问；需要停止时用现有 Stop。
- NG-5：不把回答写成一条 `user.message`；回答是工具结果，避免下一 Turn 重复注入。
- NG-6：不改审批 UI 的批准 / 拒绝语义，也不在本切片给审批增加「拒绝原因」。
- NG-7：不支持多个用户协同回答；同一请求第一个有效提交生效。
- NG-8：不新增原生依赖、不引入 Markdown / HTML 渲染问题正文。

## 4. 用户故事

- 作为正在描述需求的用户，我希望 Agent 在方向不明确时直接给我几个可选项，而不是猜错后返工。
- 作为离开工位几分钟的用户，我希望回来后还能看到待回答的问题；如果超时，Agent 应说明假设继续，而不是永久卡住。
- 作为同时开两个窗口的用户，我希望在一个窗口回答后，另一个窗口的卡片自动收起。
- 作为安全敏感的用户，我希望 Agent 永远不会用这个功能向我索取密钥，也不会因为我点了「是」就绕过命令审批。
- 作为键盘用户，我希望 `1`–`5` 选项、方向键、Enter、Cmd/Ctrl+Enter 就能完成回答，不需要鼠标。

## 5. 验收场景

### A1 单选与 Turn 继续

```gherkin
Given 一个 RUNNING 的 Turn，模型调用 ask_user，提出 1 个问题、3 个选项
When 用户选择第 2 个选项并提交
Then 服务端写入 input.resolved（status=answered）
And ask_user 返回 ok=true，answers[0].selected 只含第 2 个选项的 label
And Turn 从 WAITING_INPUT 回到 RUNNING，模型在同一 Turn 内继续
And 时间线出现一个可展开的「已回答」问题卡片
```

### A2 多问题、多选与自由输入

```gherkin
Given 一次 ask_user 带 2 个问题，第 1 题 multiple=true，第 2 题没有 options
When 用户在第 1 题勾选 2 项并在第 2 题输入自由文本
Then 两个问题都出现在同一次提交中
And 答案按 questionIndex 对齐，多选值保持用户选择顺序
And 自由文本放在 other，且不重复出现在 selected
```

### A3 跳过

```gherkin
Given 待回答问题
When 用户点击「跳过」并确认
Then 服务端把请求置为 cancelled，写入 input.resolved
And ask_user 返回 ok=true、data.status=cancelled（不是工具失败，不计入错误预算）
And 模型收到「用户跳过了问题，请说明假设或改用自然语言提问」的 modelText
And 工具行摘要显示「用户跳过」而不是失败红行，Turn 继续
```

### A4 超时

```gherkin
Given 问题在 expiresAt 前没有得到回答
When TurnRunner 的等待到达截止时间
Then 请求置为 expired，写入 input.resolved（status=expired）
And ask_user 返回 ok=true、data.status=expired（不是工具失败）
And 卡片显示「已超时，Agent 将继续」后收起
And 问题本身不获取项目锁；Turn 继续并按原逻辑释放此前已持有的锁
```

### A5 刷新与重连

```gherkin
Given 问题处于 pending，用户刷新页面
When 客户端重放 GET /api/sessions/:id/events
Then 从 input.requested 恢复问题内容和 expiresAt
And 卡片继续可回答；提交后与未刷新客户端一致
```

### A6 多客户端与幂等

```gherkin
Given 两个已认证客户端同时看到同一问题
When 客户端 A 提交答案，客户端 B 随后提交不同答案
Then 第一次提交生效
And B 收到 409 INPUT_REQUEST_INVALID，并通过 input.resolved / GET 得到已生效答案
And 相同答案重试按幂等成功处理，不产生第二次事件
```

### A7 Turn 取消 / 服务关闭

```gherkin
Given 问题处于 pending
When 用户停止 Turn，或服务优雅关闭
Then 请求置为 cancelled（reason=cancel / shutdown）
And 等待立即返回，不等到 expiresAt
And 重启后恢复流程把残留 pending 置为 expired，并把 Turn 标为 INTERRUPTED
```

### A8 与审批分离

```gherkin
Given 会话策略为 autonomous
When 模型调用 ask_user
Then 仍然出现询问卡片（autonomous 只免工具审批，不免信息询问）
And 用户回答「可以执行」不会创建 approval，也不会加入 approvedApprovalKeys
And 随后调用 L2 命令仍按当前策略决定（standard 仍弹出审批）
```

### A9 定时任务 / 无交互上下文

```gherkin
Given 一个 origin=scheduled 的 Agent Turn
When 组装模型上下文
Then 工具列表中没有 ask_user
And 直接调用返回 USER_INPUT_UNAVAILABLE，不创建 pending 记录
```

### A10 秘密与注入边界

```gherkin
Given 模型生成的问题 / 标题 / 选项命中秘密索取模式（password、api key、secret、private key 等）
When 执行层校验
Then 返回 FORBIDDEN，不创建请求、不展示卡片
And 问题正文始终按纯文本渲染，不解析 HTML / Markdown 链接
And 审计与日志不记录问题正文或回答正文
```

### A11 参数边界

```gherkin
Given questions 数量为 0 或 5、单个问题 options 为 1 或 6、label 重复、文本超长
When 调用 ask_user
Then 返回 VALIDATION_ERROR，指出首个非法字段，不创建请求
```

### A12 旧客户端兼容

```gherkin
Given 一个不认识 input.* 事件的旧客户端
When 服务端广播 input.requested / input.resolved
Then 旧客户端忽略未知事件，Turn 与工具事件仍按原顺序处理
And 会话 sequence 不出现回退或重复
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 新增 `ask_user` 工具，L0、`requiresProjectLock:false`、`prefetchable:false`、不获取项目写锁。 |
| R-2 | MUST | 输入 1–4 个问题；每题 `header`（≤30 字符）、`question`（≤500 字符）、可选 `options`（2–5 个，label 唯一、≤60 字符，description ≤200 字符）、可选 `multiple`。 |
| R-3 | MUST | 没有 options 时 UI 只显示自由输入；有 options 时 UI 自动追加「其他」，模型不得自己添加 Other 选项。 |
| R-4 | MUST | 输出按 `questionIndex` 对齐的 `answers[{ selected: string[], other?: string }]`；未回答的问题返回空数组。 |
| R-5 | MUST | 回答是工具结果，不是新的 user message；Turn 在同一轮继续。 |
| R-6 | MUST | 新增 Turn 状态 `WAITING_INPUT`，与 `WAITING_APPROVAL` 并列；进入 / 离开时写 `turn.status`。 |
| R-7 | MUST | 同一 Turn 同时最多 1 个 pending 输入请求；每 Turn 最多 3 次 `ask_user`，超出返回 `USER_INPUT_BUDGET_EXHAUSTED`。 |
| R-8 | MUST | 默认 TTL 5 分钟、上限 15 分钟，且不超过 Turn 的剩余时长；超时返回 `ok=true, status=expired`，让模型带假设继续。 |
| R-9 | MUST | 用户可显式「跳过」；跳过返回 `ok=true, status=cancelled`，不计入工具失败 / 错误预算。 |
| R-10 | MUST | 请求、问题、答案、状态持久化；刷新 / 重连从事件或 `GET /api/input-requests/:id` 恢复。 |
| R-11 | MUST | 第一次有效提交生效；相同答案重试幂等，不同答案返回 409；多客户端通过事件同步。 |
| R-12 | MUST | `autonomous` / `readonly` / `strict` / `standard` 都可提问；问答不改变任何策略、审批或锁。 |
| R-13 | MUST | `origin=scheduled` 不提供 `ask_user`；执行层也拒绝。 |
| R-14 | MUST | 问题 / 标题 / 选项命中秘密索取模式时拒绝；回答正文不写日志、不写审计、不进错误消息。 |
| R-15 | MUST | UI 是输入框上方的浮动卡片（窄屏为底部 sheet），支持多问题标签、单选、多选、其他、跳过、提交、计时。 |
| R-16 | MUST | 键盘：`1`–`9` 选项、`↑/↓` 移动、`Enter` 确认、Space 切换多选、`Tab` 切换问题、`Cmd/Ctrl+Enter` 执行主操作（`下一个` 或最后一步 `提交`）、`Esc` 不静默取消。 |
| R-17 | MUST | 已回答 / 跳过 / 超时在时间线留下与计划同款的 `问答` 填充卡片，Q/A 始终可见；pending 不在时间线重复渲染。 |
| R-18 | MUST | 旧客户端忽略 `input.*`；新增事件和状态不破坏现有事件顺序、重放与补拉。 |
| R-19 | SHOULD | 模型推荐项放第一个并在 label 末尾写 `(Recommended)`；问题按用户语言生成。 |
| R-20 | SHOULD | 回答进入跨 Turn 工具回放（有界），让下一 Turn 仍知道用户的选择；超过回放预算时按既有规则折叠。 |

### 6.1 工具 schema（模型面）

```ts
const Option = z.object({
  label: z.string().trim().min(1).max(60),
  description: z.string().trim().max(200).optional(),
}).strict();

const Question = z.object({
  header: z.string().trim().min(1).max(30),
  question: z.string().trim().min(1).max(500),
  options: z.array(Option).min(2).max(5).optional(),
  multiple: z.boolean().optional(),
}).strict();

const AskUserInput = z.object({
  questions: z.array(Question).min(1).max(4),
}).strict();
```

`repairArgs` 只归一已知模型别名，不放松任何校验：

- `multi_select` / `multiSelect` → `multiple`；
- `choices` → `options`，字符串项 → `{ label }`；
- `options: []` → 省略（纯自由输入）；
- 缺失 `header` 时取 `question` 前 30 个字符；
- 其余未知字段、缺失问题、非法类型仍返回 `VALIDATION_ERROR`。

### 6.2 工具描述（模型面，摘要）

- 只在「答案会实质改变实现方向、且无法从仓库 / 文档 / 工具结果中得到」时使用；
- 一次最多 4 个问题，能合并的决策合并；
- 有选项时给 2–5 个短选项，每个选项用 description 说明取舍；推荐项放第一个并加 `(Recommended)`；
- **不要**自己加「其他 / Other」，客户端会自动加；
- 需要多选时设 `multiple:true`；
- 不要用它请求权限、确认常规操作、让用户执行你能执行的命令，或索取密码 / Token / API Key；
- 用户跳过后，说明假设继续，或改用自然语言在最终答复中提问。

system prompt 同步加一段短策略：提问不是审批，回答不授予任何工具权限；能自己查的不要问；相关决策合并成一次；默认使用用户当前语言。`summarize` 只显示「询问用户（N 个问题）」或首个 header，不在 `tool.requested.argsSummary` 重复全文。描述控制在约 250 词内；新增工具会改变 `toolsetHash`，升级后一次性前缀断裂，之后稳定。

### 6.3 工具结果（模型可见文本）

`data` 固定包含 `status`：

```ts
interface AskUserOutput {
  status: "answered" | "cancelled" | "expired";
  answers: Array<{ questionIndex: number; selected: string[]; other?: string }>;
}
```

- `answered`：`ok=true`，`answers` 按索引对齐；未回答的题 `selected=[]`、无 `other`。
- `cancelled` / `expired`：`ok=true`（用户选择或等待超时不是工具故障），`answers=[]`；`modelText` 明确告诉模型如何继续。
- `USER_INPUT_UNAVAILABLE`（定时任务 / 无交互上下文）、`USER_INPUT_BUDGET_EXHAUSTED`、参数非法：`ok=false`，按普通工具失败处理。

回答：

```text
User answered your questions:
1. "Which package manager?" = "pnpm"
2. "Which tests?" = (unanswered)
Continue with these answers in mind.
```

跳过 / 超时：

```text
The user skipped the question. Continue with your best assumption and state it,
or ask again in your final reply.
```

`data` 保留结构化答案；`modelText` 用纯文本，避免模型解析 JSON。跳过 / 超时不计入 `tool.failed`、错误预算或同参数重试统计。

## 7. 接口与契约变更

### 7.1 数据

新增迁移 `0039_user_input_requests.sql`（当前 schemaVersion 38）：

| 列 | 类型 | 说明 |
|---|---|---|
| `id` | text PK | `inp_` + UUID |
| `turn_id` | text NOT NULL | FK `turns(id)`，删除级联 |
| `session_id` | text NOT NULL | FK `sessions(id)`，删除级联；用于权限与查询 |
| `tool_call_id` | text NOT NULL | 与 `tool.requested` 对齐 |
| `kind` | text NOT NULL | v1 固定 `question`，为后续 form 预留 |
| `status` | text NOT NULL | `pending / answered / cancelled / expired` |
| `questions_json` | text NOT NULL | 上限 32 KiB |
| `answers_json` | text | 上限 32 KiB；只含用户答案 |
| `expires_at` | integer NOT NULL | Unix ms |
| `resolved_at` | integer | |
| `resolved_by` | text | clientSessionId |
| `created_at` | integer NOT NULL | |

索引：`(turn_id, status)`、`(session_id, status)`、`(expires_at)`。不新增列到 `approvals`，不复用 `apv_`。保留随 `turns` / `sessions` 级联删除，不单独配置保留期；备份包含问答正文，按用户消息同等对待。回滚只需删表，旧代码不读取该表。

### 7.2 事件（topic `agent`，持久化、先落库再广播）

```json
{
  "type": "input.requested",
  "payload": {
    "turnId": "trn_...",
    "inputRequestId": "inp_...",
    "toolCallId": "call_...",
    "kind": "question",
    "questions": [
      {
        "index": 0,
        "header": "包管理器",
        "question": "用哪个包管理器？",
        "options": [
          { "label": "pnpm", "description": "仓库已有 pnpm-lock.yaml" },
          { "label": "npm", "description": "改用 package-lock.json" }
        ],
        "multiple": false
      }
    ],
    "expiresAt": 1790000000000
  }
}
```

```json
{
  "type": "input.resolved",
  "payload": {
    "turnId": "trn_...",
    "inputRequestId": "inp_...",
    "status": "answered",
    "answers": [{ "questionIndex": 0, "selected": ["pnpm"] }],
    "resolvedAt": 1790000000000
  }
}
```

- `status`：`answered / cancelled / expired`；`answers` 只在 `answered` 时出现。
- 只追加新事件类型，不改既有事件字段；旧客户端忽略未知类型。
- `input.requested` 与 `input.resolved` 都出现在 `GET /api/sessions/:id/events` 的重放中；内部事件规则不变。
- 客户端不得依赖 `input.requested` 与 `turn.status(WAITING_INPUT)` 的先后；两者到达后都只是幂等更新卡片状态。
- `packages/shared/src/events.ts` 增加 `QuestionItem`（`kind:"question"`）并加入 `TimelineItem` / `TurnEvent`，由 `input.*` 驱动；它只服务 UI 重放，不是新的服务端持久化实体。

### 7.3 REST

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/input-requests/:id` | 返回 DTO（问题、状态、答案、过期时间）；读取时把过期 pending 置为 expired |
| POST | `/api/input-requests/:id` | `{ action: "answer", answers: [...] }` 或 `{ action: "cancel" }` |

DTO：

```ts
interface InputRequestDto {
  id: string;
  sessionId: string;
  turnId: string;
  toolCallId: string;
  kind: "question";
  status: "pending" | "answered" | "cancelled" | "expired";
  questions: Question[];
  answers?: Answer[];
  expiresAt: number;
  resolvedAt?: number;
  resolvedBy?: string;
  createdAt: number;
}
```

校验：

- `answers` 的 `questionIndex` 必须唯一且在范围内；
- `selected` 必须是该题 option label 的子集；`multiple:false` 时最多 1 个，且不能同时带 `other`；
- `other` 是自由输入，trim 后 ≤ 2000 字符；`selected` 与 `other` 同时为空表示该题未回答，允许提交；
- 服务端按问题顺序归一化答案，缺失的题补 `{ questionIndex, selected: [] }`，保证长度 = 问题数；
- 总答案 JSON ≤ 32 KiB；
- 请求已 resolved 时：答案 canonical 相同 → 200 幂等；不同 → 409 `INPUT_REQUEST_INVALID`；已过期 → 410 `INPUT_REQUEST_EXPIRED`；
- 认证 / CSRF / Origin 沿用现有守卫；`resolvedBy=clientSession.id`；跨会话 ID 按 404 处理，不泄露存在性。

新增稳定错误码：`INPUT_REQUEST_INVALID`（409）、`INPUT_REQUEST_EXPIRED`（410）；工具结果错误码 `USER_INPUT_UNAVAILABLE`、`USER_INPUT_BUDGET_EXHAUSTED`。用户跳过 / 超时不是错误，用 `data.status=cancelled/expired` 表达。

### 7.4 Turn 状态与执行层

- `TurnStatus` 增加 `WAITING_INPUT`；`ACTIVE_TURN_STATUSES`、锁仓库、资源恢复、Web `TurnPhase` 同步。
- `ToolContext` 增加 `askUser?: (args: unknown) => Promise<ToolResult>`；`ToolExecutor` 按现有模式绑定并包 `assertAuthorized()`。
- `TurnRunner` 负责：创建请求、写 `input.requested`、`WAITING_INPUT`、轮询等待、写 `input.resolved`、恢复 `RUNNING`、返回工具结果。
- 创建请求 + `input.requested` + `WAITING_INPUT` 尽量在同一事务；解决 + `input.resolved` + `RUNNING` 同理。无法合并时，失败必须把请求置为 `expired`，不留下无事件的 pending 行。
- 等待复用审批的 100 ms 轮询和 Turn deadline；`ask_user` 不进入 `approvedApprovalKeys`，不创建 `approvals` 行。
- Profile 新增 `interaction` pack（`ask_user`），`coding` / `plan` 都包含；`origin=scheduled` 的上下文不注入，执行层也拒绝。
- 新增工具与 system prompt 后递增 `PROMPT_VERSION`，并更新前缀归因 / 工具集哈希断言。
- 启动恢复：`pending` 请求置 `expired`；Turn 恢复为 `INTERRUPTED`，不自动重跑。

## 8. UI / UX

### 8.1 形态

- **默认：输入框上方的浮动卡片**，与现有 `PendingApproval` 同槽位；有阴影、边框、入场动画，视觉上像弹窗，但不遮挡时间线。理由：回答经常需要回看代码 / diff；全屏模态会挡住上下文。
- 窄屏（< 640px）：改为底部 sheet + 半透明遮罩，等效模态；保留「查看对话」收起入口。
- 同会话同时最多 1 个 pending；若审批与问题同时存在（理论上不应发生），按 `createdAt` 排序，显示「1/2」。

### 8.2 内容

- 头部：问号图标、「需要你的选择」、`1/3` 进度、剩余时间；右上角可收起为一条「回答问题」胶囊。
- 多问题：标签页（header 截断 + title 全文），单问题不显示标签。
- 选项：整行可点，radio / checkbox 语义；label 加 description；推荐项保持模型给的 `(Recommended)` 文本，不额外解析。
- 「其他」：最后一行；选中后展开 textarea，单选取代其他选项，多选可与选项并存；空文本不提交。
- 底部：`跳过`（secondary，二次确认）；主按钮随步骤变化——多问题时为 `下一个`，最后一步为 `提交`，`上一个` 在对第二题及之后出现，单问题直接 `提交`；提交中禁用；未回答的题在提交后标为「未回答」。
- 已回答 / 跳过 / 超时：时间线出现与计划同款的 `问答` 填充卡片（`bg-surface-3`、圆角、`sm` 上限宽），头部是「问答」+ `2/2` + 状态（`2 题未回答` / `已跳过` / `已超时`），每题两行：问号图标 + 问题正文，回车箭头 + 答案（多选用 `、` 连接，未回答显示「未回答」）；内容始终可见，不再折叠。（ADR-078 记录的是「紧凑可展开卡片」；2026-11-30 按人类反馈改为本形态。）

### 8.3 焦点与无障碍

- 卡片出现时，仅当 `document.hasFocus()` 且焦点不在其他输入框时自动聚焦第一个选项；否则只显示角标 +「回答问题」，避免打断用户输入。
- `role="dialog"`（sheet）或 `role="group"` + `aria-labelledby`（内联）；选项用 `radiogroup` / `group`；错误用 `aria-live="polite"`。
- 不使用 `aria-modal` 的内联形态不困住焦点；sheet 形态用 focus trap，`Esc` 收起而不是取消。
- 命中 `prefers-reduced-motion` 时去掉入场动画。

### 8.4 与审批 UI 的关系

- 抽取共享的 `PendingInteraction` 外壳（标题、计数、计时、收起、错误位），内部渲染 `ApprovalPanel` 或 `QuestionPanel`；不改审批的批准 / 拒绝逻辑。
- 顶部栏沿用 `pendingApprovals` 的思路，新增 `pendingInputRequests`，按 Turn 终态过滤；两个选择器合并为 `pendingInteractions`。

## 9. 安全、权限与审计

- **问答不是授权**：`ask_user` 不创建 approval、不消费 approval、不修改 policy snapshot、不获取项目锁；回答文本不能作为 `assertAuthorized` 的依据。
- **autonomous 仍可提问**：ADR-040 的「免人工审批」只针对工具授权；信息询问不是审批，不能被自主模式吞掉。反过来，`readonly` 也可提问。
- **定时任务不提问**：`origin=scheduled` 的工具面不注入 `ask_user`，执行层返回 `USER_INPUT_UNAVAILABLE`；避免无人应答的 5 分钟等待。
- **秘密**：问题 / header / 选项命中 `password|passphrase|secret|api key|private key|credential` 等模式时拒绝；自由输入旁标注「回答会进入会话记录和模型上下文，请勿粘贴密钥」；日志、审计、错误只记 ID / 数量 / 状态，不记正文。模式匹配是保守防线，不是完整 DLP；用户仍需自行判断。
- **锁**：`ask_user` 本身不取项目锁；若同 Turn 此前已因写入持有锁，等待期间锁仍被持有。默认 TTL 5 分钟，system prompt 要求先问再做不可逆写入，避免长时间阻塞同项目其他写任务。
- **注入**：问题正文按纯文本渲染；不自动打开链接、不执行 HTML。回答是认证用户输入，按用户内容对待，不提升任何权限。
- **越权**：POST 必须已认证并具备该会话访问权；跨会话 ID 返回 404；ID 不可猜测但不作为授权依据。
- **频率**：每 Turn 最多 3 次、每次最多 4 问、同时最多 1 个 pending；防止模型用提问代替工作或形成循环。
- **审计**：记录 `input.requested` / `input.resolved` 的 turnId、inputRequestId、状态、问题数、耗时；不记录问答正文。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 用户跳过 | 请求 `cancelled`，工具 `ok=true, status=cancelled`，Turn 继续 | 卡片收起，时间线「已跳过」 |
| 等待超时 | 请求 `expired`，工具 `ok=true, status=expired`，Turn 继续 | 「已超时，Agent 将继续」 |
| Turn 被停止 | 请求 `cancelled`，等待立即返回，不写工具结果 | 原有停止呈现 |
| 服务优雅关闭 | 请求 `cancelled`，Turn `INTERRUPTED` | 重连后显示中断 |
| 异常重启 | 启动对账把残留 `pending` 置 `expired` | 不出现幽灵卡片 / 永久等待 |
| 客户端断线 | 服务端继续等待；重连从事件恢复 | 卡片仍在 |
| 两个客户端同时提交 | 第一次生效；不同答案 409；相同答案幂等 | 另一端卡片自动收起 |
| 会话 / Turn 被删 | 外键级联删除；等待按取消处理 | 不报 500 |
| 定时任务调用 | `USER_INPUT_UNAVAILABLE`，不建请求 | 无卡片 |
| 问题参数非法 | `VALIDATION_ERROR` + 首个字段 | 模型自行修正 |
| 问题索取秘密 | `FORBIDDEN`，不建请求 | 无卡片 |
| 答案超长 / 单选取多项 / 单选取值同时带 other | `VALIDATION_ERROR`，不截断、不静默丢弃 | 输入框计数与错误 |
| 旧客户端 | 忽略 `input.*` | 不影响原时间线 |

## 11. 可观测性

- 日志：`input.requested` / `input.resolved` 只带 `inputRequestId`、`sessionId`、`turnId`、`questionCount`、`status`、`latencyMs`；不记正文。
- 指标（后续可加）：pending 数、回答延迟 P50/P95、跳过率、超时率、每 Turn 提问次数、`ask_user` 失败率。
- 诊断：`GET /api/input-requests/:id` 是唯一按 ID 读取入口；事件重放是主恢复路径。

## 12. 测试计划

- **单元**：
  - schema 边界（1–4 问、0/2–5 选项、label 唯一、长度、`repairArgs` 别名、非法字段）；
  - 答案校验（索引、子集、多选、other、大小、幂等比较）；
  - 秘密模式、纯文本渲染、Turn 状态映射。
- **集成（server）**：
  - 创建 → `input.requested` → 等待 → 回答 → `input.resolved` → 工具结果 → Turn 继续；
  - 跳过 / 超时 / 取消 / 关闭 / 重启对账；
  - 多客户端、重复提交、跨会话 404；
  - `autonomous` 仍提问；L2 命令仍审批；`scheduled` 不提供；
  - `toolContract` 矩阵加入 `ask_user` 正反例；`profiles` 断言 coding/plan 包含、scheduled 排除；`contextAssembler` 断言实际工具描述 / schema / system prompt。
- **Web**：
  - `eventReducer` 创建 / 解决 / 过期；`pendingInputRequests` 过滤终态；
  - 组件：单选、多选、其他、跳过、提交、计时、键盘、焦点、错误；
  - 刷新恢复、两个客户端同步、审批与问题并存；
  - Demo fixture（可选）不破坏现有 E2E。
- **E2E**：Mock Provider 发起 `ask_user` → 卡片出现 → 选择 → 模型继续并完成 Turn；刷新后状态保持；跳过路径。
- **手动 / 视觉**：深浅色、760px 与窄屏、长中文问题、4 个问题标签、超长选项、毛玻璃 / 阴影、动画 reduced-motion。
- **检查**：`pnpm check`、`pnpm build`、定向 `test:file`、涉及 UI 时 `pnpm test:e2e`；未运行项如实记录。

## 13. 开放问题（2026-11-29 已按推荐默认确认）

用户 2026-11-29 明确「按照你推荐的来」，下表全部采用建议默认；实现与验证记录见 [tasks](tasks.md)。

| 问题 | 决定 |
|---|---|
| UI 形态：浮动卡片 vs 全屏模态 | 浮动卡片；窄屏 sheet |
| 工具名 | `ask_user` |
| 每次问题数 / 选项数 | 1–4 问；0 或 2–5 选项 |
| TTL | 5 分钟，上限 15 分钟 |
| 每 Turn 提问上限 | 3 次 |
| 是否在时间线保留已回答卡片 | 是（紧凑可展开） |
| 是否允许回答进入跨 Turn 回放 | 是，按既有 16k / 预算折叠 |
| `autonomous` 下是否允许提问 | 允许：只免工具审批，不免信息询问 |
| 是否新增 ADR-078「问答与审批分离」 | 新增，见 [ADR-078](../../docs/adr/ADR-078-user-input-separation.md) |
| `plan` Profile 是否可用 | 是 |
| 是否本期做通用 form / MCP elicitation | 不做，实体留 `kind` 扩展位 |

## 14. 参考实现对照

| 能力 | OpenCode v2.4.2（本机二进制核对） | Claude Code（公开行为） | 本方案 |
|---|---|---|---|
| 授权 | `permission.asked/replied`；`once/always/reject`；UI「Allow once / Always allow / Reject」 | 权限弹窗 | 保持现有 `approvals`，不改 |
| 提问 | `question` 工具 + `form.created/replied/cancelled` | `AskUserQuestion` | 新增 `ask_user` + `input.requested/resolved` |
| 问题结构 | `question/header/options[{label,description}]/multiple?` | 问题 + 选项 + Other | 同形态，header ≤30，1–4 问 |
| 自由输入 | `custom:true` 自动加「Type your own answer」 | Other | 自动加「其他」，模型不得自己加 |
| 回答 | `answers: string[][]` | 工具结果 | 按索引的 `{selected, other}` |
| 跳过 | `QuestionTool.CancelledError` | 关闭对话框 | `ok=true, status=cancelled` + 模型说明假设；不计错误预算 |
| 无法展示 | 取消消息让模型「做出合理假设并说明」 | — | `USER_INPUT_UNAVAILABLE`，同文案策略 |
| 秘密 | form 字段命中 password/secret/token 等模式时拒绝 | — | 问题文本命中模式时拒绝；不记正文 |
| 恢复 | form 状态持久化 + 事件 | 会话内 | DB 行 + 事件 + 启动对账 |

## 15. 实施顺序（建议）

1. **121-1 数据与协议**：迁移、DTO、`input_requests` 服务、REST、事件、错误码、恢复；单测覆盖状态机与幂等。
2. **121-2 工具与执行层**：`ask_user` schema / 描述 / `repairArgs`、`ToolContext.askUser`、TurnRunner 等待、`WAITING_INPUT`、Profile / scheduled 排除、工具契约矩阵。
3. **121-3 Web UI**：事件 reducer、`QuestionItem`、`QuestionPanel`、`PendingInteraction` 外壳、键盘 / 焦点 / 计时、刷新与多客户端。
4. **121-4 验收**：E2E、契约文档（ws-events / rest-api / data-model / security / overview）、051 补记、视觉验收。

## 16. 完成定义

- [x] 第 5 节的自动化可覆盖场景通过（A1–A4、A8–A11 由 server / web 用例覆盖；A5–A7 由 reducer + 服务层覆盖，E2E 未新增）；
- [x] `pnpm check`、`pnpm build` 通过；`pnpm test:e2e` 26/26，未新增 `ask_user` 专用 E2E（见 [tasks](tasks.md#验证)）；
- [x] 契约 / 数据模型 / 安全文档 / 051 / specs 索引已更新；
- [x] 成功 / 失败 / 状态提示遵循统一消息反馈；问答卡片不是新的行内提示条；
- [x] 问答不改变审批、锁、策略或审计边界，有正反例；
- [ ] 人类确认第 13 节的选择并完成评审（选择已于 2026-11-29 确认，评审待完成）。
