# WebSocket 与事件契约

> 151 按[新访问契约](management-access.md)实施：握手不接受临时授权；已停用来源与候选未确认入口不能开通连接；停用来源在事务提交后以 1008（`origin_disabled`）关闭该来源全部会话的业务 WS 与开发 HMR，其他来源和 localhost 连接不受影响。
>
> 152 按[反代入口契约](reverse-proxy.md)取消同机回环必要条件：同机、跨主机与容器反代使用相同握手判定；异机来源限流以实际 socket 对端共享额度。

> 状态：M0 已冻结（握手 / 订阅 / 序号）；M1 起补充主题事件。  
> 权威状态在 SQLite；WebSocket 只负责通知与增量推送。

## 1. 连接与握手

- 端点：`GET /ws`（HTTP Upgrade）。
- 与 REST 复用同一管理面入口判定：校验原始 socket 对端/本机目标、Host、端口、传输与转发头一致性（同机、跨主机与容器反代均适用，正常异机转发不因网络位置拒绝，转发头与代理地址不授予身份或回环权限）；候选 HTTPS 域名、已停用来源、未确认来源、裸 IP / localhost 伪造 Host、公网明文与缺失 / 重复 / 矛盾 / 链式转发头在授权前拒绝（`403 ORIGIN_INVALID` / `HTTPS_REQUIRED`）。
- 必须携带与该入口精确一致的 `Origin`（缺失或不匹配 `403 ORIGIN_INVALID`）及绑定该入口来源的有效 `larness_session` Cookie（缺失或过期 `401 UNAUTHENTICATED`）。
- 登出、过期、设备撤销或来源停用会作废对应会话并在事务提交后通过 `1008` 关闭关联连接；停用来源同时使该来源会话、在途申请、enrollment 与挑战失效，其他已启用来源不受影响。确认前候选域名不能开通 WS。
- 不接受 URL 查询参数中的 Token。
- 握手成功后服务端发送 `hello`：

```json
{
  "kind": "hello",
  "protocolVersion": 1,
  "clientSessionId": "bs_…",
  "serverTime": 1761900000000,
  "heartbeatMs": 25000,
  "topics": []
}
```

- 客户端 30 秒内未发送 `subscribe` 视为空闲，服务端可关闭。
- 心跳：服务端每 25 秒发 `ping`，客户端回 `pong`；60 秒无响应关闭。

## 2. 客户端消息

```ts
type ClientMessage =
  | { type: 'subscribe'; subscriptions: Subscription[] }
  | { type: 'unsubscribe'; topics: string[] }  // 形如 "agent:ses_…"
  | { type: 'pong'; at: number };
```

订阅前服务端再次校验该资源的访问权限；越权返回：

```json
{ "kind": "error", "code": "FORBIDDEN", "message": "subscription denied", "requestId": "…" }
```

订阅成功：

```json
{
  "kind": "subscribed",
  "subscription": { "topic": "agent", "resourceId": "ses_…", "after": 142 },
  "currentSequence": 142
}
```

`after` 只用于告知客户端应补拉的起点；**实时推送从订阅后的新事件开始**，缺口通过 REST 补齐。

## 3. 服务端事件包络

```ts
interface ServerEvent<T = unknown> {
  kind: 'event';
  eventId: string;            // evt_…
  protocolVersion: 1;
  topic: 'agent' | 'terminal' | 'service' | 'git' | 'file' | 'system';
  streamId: string;           // 序列所属资源：sessionId / terminalId / serviceId / "system"
  projectId?: string;
  sessionId?: string;
  resourceId?: string;
  sequence: number;           // 每个 streamId 内严格递增
  timestamp: number;          // Unix ms
  type: string;               // 如 turn.completed
  payload: T;
}
```

规则：

- 同一 `streamId` 的 `sequence` 由服务端在事务中分配，不允许回退或重复。
- 关键事件（Turn 状态、工具调用、审批、问答、服务状态、文件变更）必须先落库再广播。
- 客户端检测到 `sequence` 跳号时，暂停该 stream 的渲染并通过 REST 补拉；补拉失败则全量重同步。
- 事件 `payload` 不得包含秘密、Cookie、完整命令环境或未脱敏路径。

## 4. 主题与事件类型

### 4.1 `agent`（streamId = sessionId）

| type | 关键 payload | 持久化 |
|---|---|---|
| `user.message` | `turnId, text` | 是 |
| `turn.created` | `turnId, status` | 是 |
| `turn.status` | `turnId, status, reason?` | 是 |
| `plan.updated` | `turnId, plan:{id,kind:"plan",title,steps[],createdAt,turnId}` | 是（M2-14） |
| `assistant.delta` | `turnId, messageId, text` | 否（仅广播，完成时落最终消息） |
| `assistant.reasoning.delta` | `turnId, messageId, text`（M5-1e 思考过程） | 否（仅广播，不落库、不重放） |
| `assistant.message` | `turnId, messageId, text` | 是 |
| `tool.requested` | `toolCallId, name, argsSummary` | 是 |
| `tool.approval.required` | `toolCallId, approvalId, summary, scope, expiresAt` | 是 |
| `tool.approval.resolved` | `approvalId, decision` | 是 |
| `input.requested` | `turnId, inputRequestId, toolCallId, kind:"question", questions:[{index,header,question,options?,multiple?}], expiresAt`（121：问答与审批分离；正文不含秘密，但仍按会话内容处理） | 是 |
| `input.resolved` | `turnId, inputRequestId, status:"answered"\|"cancelled"\|"expired", answers?, resolvedAt`（121；`answers` 只在 `answered` 时出现） | 是 |
| `tool.started` | `toolCallId, name` | 是 |
| `tool.completed` | `toolCallId, resultSummary, truncated, resourceTarget?, closedTerminalTarget?, originClientSessionId?, supersedes?, fileRead?`（M2-2 成功文件修改附授权 scope / path / version，074 起 `write_file` 同样生成；`supersedes` 为同一 `(tool, 规范化参数)` 之前失败、本次成功的 callId 列表；M6-13 起 `read_file` 附 `fileRead: {path, version}`，只含相对路径与版本哈希，供检查点与接续记录「已查看」事实） | 是 |
| `tool.failed` | `toolCallId, errorCode, message, issues?, repeatCount?`（M6-10：同一 `(tool, 规范化参数)` 连续失败次数；`issues` 为最多 5 条 `{path,message}` 的参数校验原因） | 是 |
| `file.changed` | `path, changeType, version`（`changeType`: `modified`（`apply_patch`）/ `created`（`write_file`）） | 是 |
| `artifact.created` | `artifactId, kind, title, url?` | 是 |
| `turn.completed` | `turnId, usage, durationMs, terminalReason, budgetExhausted?, budgetCause?, fileResults?, fileResultsOmitted?`（`usage` 与 `model.usage` 同口径，含 `cacheReadTokens?` / `noCacheTokens?`；`fileResults` 见 074） | 是 |
| `model.usage` | `turnId, model, inputTokens, outputTokens?, totalTokens?, cacheReadTokens?, noCacheTokens?, durationMs, usageSource, contextWindow, promptVersion?, systemHash?, instructionsHash?, toolsetHash?, prefixBreak?, prefixBreakAt?, prefixKeptTokens?, firstHistorySeq?`（M5-1 单次请求；M6-1 增缓存细分；084 增步骤墙钟；089 增前缀归因） | 是 |
| `context.compressed` | `turnId, summaryId, coveredUpToSeq, tokensBefore, tokensAfter, degraded`（M5-1d 压缩） | 是 |
| `context.checkpoint` | `turnId, summaryId, scope, reason, coveredUpToSeq, tokensBefore, tokensAfter, files, reads, failures, openSteps, retainedToolBatch, pinnedRequestChars`（M6-7 Turn 内检查点；`reads` / `retainedToolBatch` / `pinnedRequestChars` 为 M6-13 增补） | 是 |
| `turn.failed` | `turnId, errorCode, message, terminalReason, fileResults?, fileResultsOmitted?` | 是 |
| `turn.cancelled` | `turnId, reason, terminalReason, fileResults?, fileResultsOmitted?` | 是 |
| `turn.interrupted` | `turnId, reason, terminalReason, fileResults?, fileResultsOmitted?` | 是 |
| `turn.resumed` | `turnId, fromTurnId`（M6 TR-2：新 Turn 接手被中断的 Turn） | 是 |
| `turn.continued` | `turnId, fromTurnId, depth, reason?`（ADR-071：上下文换页或显式预算分片结束后自动接续的新 Turn；`reason` 为 `context_rollover` 或预算原因） | 是 |

087 的 `web_search` / `fetch_url` 沿用 `tool.completed` / `tool.failed`，`argsSummary` 为查询或主机名、`resultSummary` 为结果数/页面标题；不新增事件类型，不写入 query 正文、页面正文或搜索 Key。
091 起服务端会写内部事件 `tool.replay`（只读工具结果的有界回放材料）；094 起写 `tool.operation`（L1+ 命令/文件/失败的有界操作摘要）。两者只落库供下一 Turn 的上下文装配读取，**不广播**、不出现在 `GET /api/sessions/:id/events`；不是客户端可见契约，客户端无需处理。内部事件仍占用会话内 `sequence`，因此客户端可见事件的 `sequence` 可能**跳号**：补拉返回的事件按 `sequence` 严格递增即可，不得要求与上一事件相差 1；`tool.replay` / `tool.operation` 两侧的缺口通过补拉直接跨过，不作为丢事件处理。

`assistant.reasoning.delta` 使用与 `assistant.delta` 相同的临时信封，不含 `sequence`，不写 `agent_events`，刷新 / 重连后不重放；只发给订阅该会话的已认证客户端。推理正文不得进入日志、审计、其他会话或跨模型上下文。

`assistant.delta` 可使用独立信封 `{ kind: "assistant.delta", topic: "agent", streamId, sessionId, turnId, messageId, text, timestamp }`，不占用持久化 `sequence`，刷新后不重放；最终 `assistant.message` 使用相同 `messageId` 覆盖完整文本。可按 50 ms / 16 KiB 聚合；`turn.*`、审批与工具状态不得仅存在内存。

`issues` 只记录参数校验的字段路径与消息（各截断到 200 / 300 字符），不含参数值，避免把用户输入写进事件。

`repeatCount` 只在同一调用连续失败达到阈值时由后端记录，并同时在 tool result 之后追加一条模型可见的事实说明；它不改变执行策略、授权或审批。

`turn.continued` 由自动接续写入：`depth` 是接续链深度（原始 Turn 为 0），ADR-071 起不再有固定的 3 次上限；`reason=context_rollover` 表示正常上下文换页，其他值表示显式启用的预算分片。`turn.resumed` 由恢复操作写入新 Turn：`fromTurnId` 是被中断的原 Turn，原 Turn 本身不被改写。

121 起 `input.requested` 与 `input.resolved` 也必须先落库再广播；旧客户端按未知事件忽略即可，不得要求事件类型封闭。`input.requested` 与 `turn.status(WAITING_INPUT)` 的先后不作保证，客户端对两者都做幂等更新；Turn 已终态而仍为 pending 的问题由客户端收起，并以后端 `input.resolved` / 重启对账为准。问题与回答正文属于会话记录，不写日志、审计或错误消息。

`budgetCause`（ADR-059，ADR-071 后默认不再出现）说明是哪一项预算结束了本轮：`tokens`（显式花费上限，可自动接续）/ `context`（物理窗口放不下，可自动接续）/ `duration`（紧急兜底，不接续）/ `steps` / `tool_calls`（仅在显式配置上限时出现）。默认任务级 token 上限已关闭，正常长任务通过 85% 输入窗口换页继续；`tokens` 的额度按**整个任务**计算：接续轮累加其前序切片已花的 token，共用同一份上限，不会每片重新领满额。若某片以 `tokens` 结束但自身花费为 0（额度此前已被前序切片用尽），不再接续，避免链尾堆出空轮。历史事件缺少 `budgetCause` 时，客户端按 `terminalReason=budget` 回落到笼统的「预算停止」文案。

`fileResults`（074）是 Turn 终态的文件处置：仅在本轮确有文件写入时出现，`{ path, changeType: "created"|"modified", version, existed, category: "deliverable"|"process" }[]`，按首次改动顺序、同路径去重。`existed=false` 表示 Turn 结束时文件已不存在；`category=process` 表示临时 / 生成 / 项目忽略 / 已删除文件。字段只含项目内相对路径与版本哈希，不含正文、绝对路径或命令。单 Turn 上限 200 条，超出部分只给 `fileResultsOmitted` 计数，不渲染条目。历史事件与旧客户端忽略这两个字段，继续按 `file.changed` / `resourceTarget` 渲染。

`terminalReason`（M6-3，[ADR-057](../adr/ADR-057-runtime-efficiency.md)；ADR-071 增补 `continued`）在每个 `turn.*` 终态事件中给出结束原因：`normal / continued / budget / output_truncated / provider_error / error / cancelled / interrupted`。它和事件类型正交——`turn.completed` 也可能是 `budget`、`output_truncated` 或 `continued`，客户端必须按 `terminalReason` 而不是仅按事件类型判断「任务是否真的做完」。`continued` 表示当前片段结束、任务仍将继续，不能显示为“完成”。

082 K-6/K-7（2026-11-18）：后台进程与命名服务使用 Agent 会话事件 `process.started` / `process.exited` / `process.stopped` 与 `service.started` / `service.stopped`，topic 为 `agent`，写入 `agent_events` 后广播。payload 只含 process/service ID、名称、状态、端口、exitCode 与 reasonCode，不含命令参数、环境、日志正文或秘密。进程/服务 REST 使用独立路径，不改变 `terminal` 事件的所有权语义；进程与服务状态当前为进程内存 + 事件，不跨 Larness 重启恢复。

`context.checkpoint` 在 Turn 内发生上下文压力时写入：替换的是**当前 Turn 的消息历史**，事实来自已持久化事件（文件与版本、只读查看过的文件与版本、命令摘要、失败诊断、未完成计划步骤、资源 ID），不含模型摘要、prompt 或工具输出正文；`tokensBefore` / `tokensAfter` 为同一启发式口径下的整包体积，便于直接比较。ADR-071 后压缩阈值约为输入窗口 80%，输入窗口达到 85% 时以 `reason=context_rollover` 结束当前片段并创建接续 Turn。替换后的历史固定为：system 前缀、当前需求的原文（超长按头尾裁剪并标注省略字符数）、一条检查点消息，以及最近一个完整工具批次（每条结果先折叠为标识，调用与结果成对保留；放不下时整批丢弃）。检查点正文按字段裁剪，始终是合法 JSON，被省略的条目按分组计入 `omitted` 计数，不会因截断而丢掉末尾分组。`reads` 为只读查看过的文件数，`retainedToolBatch` 为保留的工具结果条数（0 表示未保留），`pinnedRequestChars` 为需求原文长度（0 表示本轮输入没有文本）。检查点只存 `session_context_summaries` 的 `scope='turn'` 行，跨轮压缩（`scope='session'`）不会读到它们。

`context.compressed` 在压缩成功后先持久化再广播；`degraded: true` 表示摘要失败，Turn 继续使用截断历史。摘要正文只存 `session_context_summaries`，不进入事件、日志或审计。

`model.usage`（M5-1，061 / ADR-053）在每个模型请求完成且上游返回用量时写入一条，只含模型标识、单次输入 / 输出 / 总量、缓存命中 / 未命中与同次窗口，不含 prompt、推理正文或密钥。缓存细分为 M6-1（[ADR-057](../adr/ADR-057-runtime-efficiency.md)）：`usageSource=provider` 表示上游确实回报了缓存字段（`cacheReadTokens=0` 是已知未命中），`usageSource=unknown` 表示上游未回报，此时 `cacheReadTokens` / `noCacheTokens` 必须缺省而不是填 0；命中率只能对 `usageSource=provider` 的请求求分母，并单独报告未知占比。上下文圆环取当前时间线中「最近一条 model 等于所选模型」的 `model.usage` 计算单次占比；无匹配时显示「暂无统计」。084 起 `model.usage` 附 `durationMs`（该模型步骤的墙钟耗时），前端仅在 Turn 进行中用 `outputTokens / durationMs` 显示最后一步实测速度；Provider 未回报 usage 时不显示速度，也不做逐字估算。整轮累计仍由 `turn.completed.usage` 提供，两者口径独立。

089 起 `model.usage` 另附前缀归因（[ADR-057 修订](../adr/ADR-057-runtime-efficiency.md)）：`promptVersion` 为稳定 system 版本；`systemHash` / `instructionsHash` / `toolsetHash` 是稳定 system 核心、项目指令与工具 schema 的 12 位十六进制哈希；`prefixBreak` 为枚举 `none` / `cold` / `prompt_version` / `instructions` / `tools` / `history_drop` / `compacted` / `model_switch` / `provider_eviction` / `unknown`；`prefixBreakAt` 为 `system` / `instructions` / `tools` / `history` / `model`，`none` 时缺省；`prefixKeptTokens` 是本次请求中可缓存前缀的估算 token；`firstHistorySeq` 是本次回放的最旧历史事件序号（无历史时缺省）。分类只依赖客户端事实；`provider_eviction` 仅在指纹完全未变且 `cacheReadTokens` 较上一请求下降超过 2,000 且超过 5% 时给出，不改变任何行为。字段缺失时前端与聚合层按旧口径处理；`turn.completed.usage` 不包含这些字段。

### 4.2 `terminal`（streamId = terminalId）

| type | payload |
|---|---|
| `terminal.output` | `data`（base64 或 UTF-8）、`cursor`、`truncated?` |
| `terminal.exit` | `exitCode`, `signal?` |
| `terminal.lease` | `ownerClientSessionId`, `expiresAt` |

PTY 输出不逐字节入库：使用限长环形缓冲 + 可选落盘日志；游标回放走 `GET /api/terminals/:id/output?after=`。

### 4.3 开发 `service`（streamId = serviceId）

| type | payload |
|---|---|
| `service.registered` / `service.status` / `service.unregistered` | 临时服务状态和终端绑定，见 [M3 技术契约](m3-preview.md) |

正式服务状态、日志和部署在独立运维事件流中处理。M4-3 已冻结：订阅 `{topic:"service-ops",resourceId:<tgt_ targetId>,after}`，streamId `ops:<targetId>`；事件类型 `service-ops.status` / `service-ops.deployment`，payload 为 `{observedState,desiredState,version,artifactHash,pid,deploymentId,reasonCode}`，不含日志正文或秘密。订阅、补拉、日志读取均校验域/作用域与 target 存在；`GET /api/resource-events?streamId=ops:<targetId>` 重放。M4-1/M4-2 的构建/产物/计划与授权记录不直接产生事件。

### 4.4 `system`（streamId = `system`）

| type | payload |
|---|---|
| `system.ready` | `version`, `startedAt` |
| `system.update-starting` | `targetVersion`, `estimatedImpact` |
| `system.session.revoked` | `clientSessionId`, `reason` |
| `system.device.revoked` | `deviceId`, `reason` |
| `system.shutdown` | `reason` |

已订阅 `{topic:"system",resourceId:"system"}` 的已认证连接在 Turn 创建（入队）或结束落库后接收 `{kind:"workspace.sessions.changed"}`。该帧仅用于失效会话列表缓存，不含资源标识或内容，不分配序号。订阅成功（含重连）时重新读取会话快照。

### 4.5 `git` / `file`

用于多客户端同步（M2）：`git.status.changed`、`file.changed`、`file.conflict`。Git 状态以查询结果为准，事件只用于失效缓存。

## 5. 重放与恢复

```text
连接 → subscribe(after=lastSeq)
  → 服务端返回 currentSequence
  → 若 currentSequence > after：客户端 GET /api/sessions/:id/events?after=…
  → 应用历史事件到 after=currentSequence
  → 恢复实时事件渲染
```

- 增量接口返回 `{ items: ServerEvent[], nextSeq, hasMore }`。
- 事件保留期默认 30 天（可配置）；超期或缺失时客户端全量同步会话状态。
- Turn 执行与 WS 连接解耦：断线不会取消执行。

## 6. 背压与限流

- 服务端为每连接维护发送队列上限（默认 8 MiB）；超限先丢弃可聚合的 `assistant.delta` / `terminal.output`，再关闭连接（`1013` backpressure）；发送本身失败使用 `1011`。`1008` 只表示认证 / 会话失效。
- 关键事件不得丢弃；宁可断开让客户端重放。
- 单连接订阅数上限 64；超出返回 `RATE_LIMITED`。

## 7. 安全

- 握手失败不返回业务信息；日志不记录 Cookie / Token。
- 撤销会话后，服务端在 1 秒内关闭对应连接。
- 订阅校验按资源进行：跨项目会话、未授权终端、未登记服务一律拒绝。
- 预览 iframe 不建立管理端 WebSocket；预览页面不共享管理 Cookie。

## M2 资源实施契约入口

文件 / 命令 / PTY / Git 的接口、资源事件与回放、数据迁移、锁与错误码见 [m2-resources.md](m2-resources.md) 的实施章节，配套 [030 spec](../../specs/030-dev-resources/spec.md)。

## ADR-030 服务与资源生命周期补充（2026-11-02）

[资源视图契约](resource-views.md) 已按人类确认修订：关闭 / 最小化窗口只隐藏，主动关闭终端 Tab 经 terminate 结束资源；服务无资源 Tab。临时服务仅登记 Terminal 源执行并在退出时自动退登，持久服务由 PM2 管理，详情、预览 / 结果卡片与接口 / 事件 / 数据见 [services-preview.md](services-preview.md)。M2/M3 已交付，当前证据见 [M2 收尾](../../specs/030-dev-resources/closure.md) 与 [M3 收尾](../../specs/040-services-preview/closure.md)。


## M2-1b 已实施补充（2026-11-03）

文件订阅 resourceId 为 `project:<id>` / `session:<id>`，支持 paths（默认 `["."]`、最多 128）与 after；流键为 `file:` + resourceId。确认携带 currentSequence / resyncRequired=true / partial；确认后刷新当前文件快照，历史走 `/api/resource-events`。file.changed / file.resync.required 均先持久化再通知，路径不包含已知凭据，正文不推送。详见 [m2-resources §12](m2-resources.md#12-m2-1b-文件监听与事件恢复2026-11-03)。

资源流使用 `{ items, currentSequence, resyncRequired }`，与既有 Agent 重放分页形状不同。资源事件固定保留 30 天；清理保留流序号，缺口要求快照刷新。本次实现发送缓冲超过 8 MiB 直接关闭 `1013`（backpressure），通过持久重放恢复；输入上限 1 MiB，控制队列 64 条，订阅 / 取消串行执行。此为当前实现边界，不将此前“先丢可聚合帧”描述为已实现。


M2-2（2026-11-03）：文件结果 target 从真实工具上下文生成，点击重新 GET 授权 / realpath 去重，不重新执行工具。文件视图消费订阅 / 补拉只做 Query 失效，草稿不会被通知覆盖；详见 [资源契约 §13](m2-resources.md#13-m2-2-编辑器与文件结果2026-11-03)。

M2-3（2026-11-03）：新增 command 主题，resourceId / streamId 均为真实 commandId；订阅 after 先鉴权并拒绝未来游标。command.status 为持久 ServerEvent，payload 为 status / exitCode / reasonCode / truncated / startedAt / endedAt；GET `/api/resource-events` 补拉。状态事务提交后才推送，每次推送重查客户端与资源归属；关闭 WS 不取消命令。当前逐块输出走授权游标 GET，command.output 推送与实时界面在 M2-3b；见 [资源契约 §14](m2-resources.md#14-m2-3-命令执行后端2026-11-03)。

M2-3b（2026-11-03）：command 订阅已推送 `command.output`，信封为 `{kind:"command.output", resourceId:commandId, cursor, data, channel:"stdout"|"stderr", timestamp}`。脱敏块写入输出文件后才推送，单块 ≤16 KiB、不占 SQLite 关键 seq；缺口走输出 GET，慢连接沿用 8 MiB 背压断开。Session 流新增持久 `tool.command.created`，绑定真实 `{turnId, toolCallId, commandId}`，关联提交失败不启动命令；刷新重放只恢复卡片。状态与输出消费重查授权，页面卸载不 cancel。详见 [资源契约 §15](m2-resources.md#15-m2-3b-agent-命令与执行卡片2026-11-03)。

M2-4（2026-11-03）：hello 和 terminal 订阅 ACK 新增 connectionId；订阅 `{topic:"terminal",resourceId:terminalId,after}`，状态 / 租约事件持久化后推送，资源 REST 补拉支持 terminalId（含全局）。新增 terminal.output 游标帧与 terminal.input / terminal.input.ack；输入实际绑定当前认证连接 / 租约 generation，8 KiB / 条、64 KiB/s，重复序号不重放，未来跳号拒绝。每次输入 / 推送重查授权，断线 / unsubscribe / 登出 / 撤销释放输入权，保留 PTY。慢消费者沿既有 8 MiB 背压断开。AI 控制与接管尚未接线，详见 [资源契约 §16](m2-resources.md#16-m2-4-terminalmanager-与输入租约后端2026-11-03)。

### M2-10 默认文件流

文件订阅 resourceId 新增精确值 `workspace:default`，对应 streamId `file:workspace:default`；paths / after / seq / resync 与项目流相同。鉴权后仅解析固定默认目录，未知 workspace 拒绝；事件先事务落库再广播。默认共享会话别名和直接 workspace scope 使用相同持久事件流，不对其他运行数据授权。无协议号变化。

## M2-14 真实任务计划
Agent工具 `update_plan({title,steps:[{id,title,status,detail?}]})` 为L0元数据操作，不取得项目写锁；每轮唯一 `plan_<turnId>` 全量替换，1–12步、ID唯一、最多一项running。状态pending/running/done/failed；拒绝非法参数和已知凭据。127 起多个 running 不再整次失败：`repairArgs` 保留第一个、其余降级为 pending。由Runner按现有Turn预算/取消/审计执行，先事务持久化plan.updated再广播；工具结果回显 `已完成 n/N` 与进行中 / 待做 / 失败分组，事件载荷不变。前端Zod校验并按ID覆盖，刷新重放。Turn结束不自动勾完计划；模型报告不是执行授权或验证证据。无DB/协议号变化。

界面仅为活跃 Turn 的 `running` 步骤播放动画。Turn 结束后仍报告为 `running` 的步骤显示「未完成」，实时更新和历史重放采用相同规则。

## M2-15 对话呈现补充
`tool.command.created`新增可选`command`（CommandParamsSchema：executable/args/cwd/timeoutMs），仅在已授权Manager验证参数及凭据后、启动前写入；字段经输出脱敏器处理，敏感选项后的值隐藏，不包含环境。客户端Zod验证后用于折叠详情。命令输出仍经授权游标接口读取，不复制进消息。UI按turnId分轮，工具视图身份为turnId+toolCallId，防止Provider在不同轮复用call ID覆盖历史；历史无turnId按用户消息边界分组。Turn终态及durationMs从既有持久事件恢复。审批只在输入框上方可操作，后端确认前不乐观标成功，失败保留。

## 072 工具失败与重试呈现（2026-11-12）
成功调用可附 `supersedes: string[]`：仅当同一 Turn 内、同一 `(tool, 规范化参数)` 的更早调用失败过且本次成功时出现，列出被取代的 `toolCallId`。规范化使用与 M6-10 `repeatCount` 相同的 `stableArgsKey`，不同参数的成功不算重试。事件仍先持久化再广播；`tool.failed` 本身不改，审计保留每次失败。客户端把被取代的失败条目标记 `retried`，时间线摘要只把未被取代的失败计为「失败 N 项」，并单列「重试成功 M 次」；旧客户端忽略该可选字段，行为与之前一致。

## M2-21 Agent 终端关闭视图同步
成功 `stop_project_terminal` 的 `tool.completed` 可附 `closedTerminalTarget: { kind: "terminal", projectId, terminalId, role }` 和 `originClientSessionId`。字段来自经过授权的真实 stop 结果（EXITED / TERMINATED）与 Turn 快照；失败 / 中断未知结果不附。事件先持久化再广播，兼容旧客户端忽略可选字段。不是打开资源的 resourceTarget，不生成“打开”结果卡或创建终端。
发起客户端实时、补拉或初次历史加载时核对该目标；GET 最新资源确认 ID / 项目和已确认终态后移除对应本地 Tab，最后一个 Tab 移除时收起窗口。其他客户端保持结束视图，读取失败或未确认停止保留 Tab。重复通知 / 重放幂等，不发送第二次 terminate、不清除历史输出。

## ADR-042：服务/部署阶段与自主事件（2026-11-05，draft）
M3 的 `service.*` 及其 streamId 保持开发服务语义。M4 的正式运维和部署使用独立事件类型与流标识，后端按实际领域核验订阅和补拉。共用事件持久化与 seq 事务。自主授权记录真实策略决策、planHash、policySnapshotId 和结果，只有策略要求人工时才发审批事件或记录 approvalId。见 [部署契约](deployment.md) 与 [ADR-048](../adr/ADR-048-service-domain-separation.md)。

## M3 早期事件候选（历史）
registered/status/unregistered拟含kind/status/terminalId/terminalExecutionId/endpointGeneration/reasonCode?，不含票据、Cookie、原始进程身份；详[m3-preview](m3-preview.md)。temporary不发送PM2 desiredState；日志引用已有终端游标、允许缺口，不伪造独立命令完整历史。失效先撤路由，状态与seq提交后广播；DB失败不伪造成功。

## M5-2 任务变更通知（2026-11-07）

调度器不新增带序号的持久事件流。JobRun 状态变化后，通过 `system` 主题发送非持久通知：

```json
{ "kind": "workspace.jobs.changed" }
```

- 客户端收到后重拉 `/api/jobs`、`/api/jobs/summary` 与当前任务详情；失败角标来自 `failedLast24h`。
- 通知不携带脚本、提示词、输出、错误正文或秘密；不是权威状态，丢失时可轮询或重连后重拉。
- 任务运行历史与详情只经认证 REST 读取；任务专用会话的事件仍走既有 `agent` 主题与序号。

### 用户消息的会话截图

`user.message` 的 payload 可含 `attachmentIds: string[]`。客户端使用事件的会话标识与附件 ID，从认证 REST 地址读取图片。回放和广播均只传引用。

### 附件状态（088）

- 新增 `attachment.status`：`{ attachmentId, sessionId, status, kind, method?, pageCount?, tokenCount?, warningCount?, errorCode? }`；`status` 为 `pending | ready | failed | deleted`。事件先写入 `agent_events`（同事务递增 `seq`）再广播。
- `user.message` payload 增加 `attachments: [{ id, kind, filename, mime, sizeBytes, status, method }]`；保留 `attachmentIds` 供旧客户端读取。
- 事件与回放只传引用和元数据，不传正文、原始字节或绝对路径。附件正文通过 `read_attachment` 工具或认证 REST 读取。

## 086 记忆变更通知（2026-11-20）

记忆写入、审核、忘记、淘汰与恢复通过 `system` 主题发送非持久通知，不带序号，也不携带正文：

```json
{
  "kind": "memory.changed",
  "scope": "project",
  "projectId": "prj_...",
  "memoryId": "mem_...",
  "action": "learned",
  "status": "active"
}
```

- `scope` 为 `project` / `global`；`projectId` 仅 project 范围出现。
- `action`：`learned | updated | reviewed | forgotten | evicted | restored | purged`。
- `status`：`active | review | rejected | superseded | expired | evicted`。
- 客户端收到后重拉当前项目的记忆列表与预算；丢失通知可由轮询或重连后重拉补齐。
- 通知不进入 `agent_events`，不改变会话时间线；记忆正文只经认证 REST 读取。
