# 本机 IPC 契约（TUI ↔ Server）

> 151 正在按[新访问契约](management-access.md)分项实施：ACC-11 已移除批准模式与临时会话；ACC-13 已接入逐来源域名列表与启停；ACC-15a 已拆分 Passkey 管理与登录会话管理。

> 状态：M0 基线。本机受 OS 权限保护的通道，不监听 TCP、不经公网、不经过 Fastify。
> 客户端：`node app.js tui`、`node app.js status`、测试用 IPC 客户端。

## 1. 传输与权限

| 平台 | 地址 | 权限 |
|---|---|---|
| macOS / Linux | `<dataDir>/ipc/larness.sock` | socket `0600`；数据目录 `0700` |
| 路径过长 | `<tmpdir>/larness-<sha256(dataDir).slice(0,16)>/larness.sock` | 目录 `0700`，socket `0600` |
| Windows | `\\.\pipe\larness-<sha256(dataDir).slice(0,16)>` | 依赖用户 ACL + Token |

- 启动时生成 32 字节随机 IPC Token，写入 `<dataDir>/ipc/token`（`0600`）。
- 客户端首帧必须是 `hello`，携带 Token；错误 / 缺失立即断开。
- 可用平台可追加 peer uid 校验，但不作为唯一安全边界。
- 单连接空闲 30 分钟断开；单帧 ≤ 1 MiB；同时连接数 ≤ 8。

## 2. 分帧

换行分隔 JSON（NDJSON），UTF-8。一行一个对象，不允许裸字符串。

### 请求

```json
{ "id": "1", "method": "system.status", "params": {} }
```

### 成功响应

```json
{ "id": "1", "ok": true, "result": { } }
```

### 错误响应

```json
{ "id": "1", "ok": false, "error": { "code": "FORBIDDEN", "message": "…" } }
```

### 事件（服务端主动）

```json
{ "event": "pairing.requested", "data": { "requestId": "pair_…", "shortCode": "428193" } }
```

## 3. 握手

```json
{ "id": "1", "method": "hello", "params": { "token": "…", "client": "tui", "pid": 12345 } }
```

成功：

```json
{ "id": "1", "ok": true, "result": { "protocolVersion": 1, "serverVersion": "0.1.0" } }
```

失败码：`INVALID_TOKEN`、`TOO_MANY_CONNECTIONS`、`PROTOCOL_MISMATCH`。

## 4. 方法

| method | 参数 | 返回 | 说明 |
|---|---|---|---|
| `hello` | `token, client, pid` | `protocolVersion, serverVersion` | 必须先调用 |
| `system.status` | — | 见下 | 状态快照 |
| `system.doctor` | — | `checks[]` | 自检 |
| `init.status` | — | `initialized, requiredFields` | 初始化状态 |
| `init.apply` | `host?, port?, channel?` | `ok, origin, rpId, restartRequired` | 仅未初始化；访问配置仅 host / port，空参数沿用配置；不接收密码或 publicUrl；返回本机 origin / RP ID |
| `pairing.list` | `status?` | `requests[]` | 默认 pending；含 shortCode / Origin / accessKind / bindingRevision / UA / 时间；不返回 decision / trustAvailable / currentExternalOrigin |
| `pairing.approve` | `requestId, accessConfirmation: {origin, accessKind, bindingRevision}` | `code, expiresAt` | 生成一次性配对码供浏览器注册 Passkey；accessConfirmation 必填并与申请及当前绑定一致；仅 localhost、已确认 HTTPS 与非 IP 候选可批准 |
| `pairing.deny` | `requestId` | `ok` | 拒绝 |
| `access.list` | `{}` | `origins: [{origin, enabled, bindingRevision}]` | 列出本机登记的外部 HTTPS 来源及独立版本；不包含 localhost；损坏状态失败关闭 |
| `access.setEnabled` | `origin, enabled, bindingRevision` | `{origin, enabled, bindingRevision}` | CAS 更新单个来源启停并递增版本；停用事务内吊销该来源会话、过期在途注册申请 / enrollment 并消费挑战，提交后关闭对应 WS/HMR；冲突返回 CONFLICT |
| `devices.list` | — | `devices[]` | Passkey 管理数据：每项含注册记录 `id / label / createdAt / lastSeenAt / revokedAt / credentials[]`；每条 credential 含内部记录 `id`、服务端短标记 `marker`（按全部内部凭据记录集合做冲突扩展，包含已撤销项；两页同一凭据一致）、`rpId`、backup 标志、注册 / 最近使用 / 撤销时间与 `activeSessionCount`（有效登录会话数）；不返回原始 WebAuthn credential ID 或公钥 |
| `devices.revoke` | `deviceId, credentialId` | `{ ok: true, revokedCredentials, revokedSessions }` | `credentialId` 为 `devices.list` credentials[].id（内部记录 ID，非 WebAuthn credential ID）。事务校验记录存在、唯一 1:1 关联且未撤销；缺失 `NOT_FOUND`，不匹配 / 多凭据歧义 / 已撤销 `CONFLICT`。只撤销选中凭据、其注册记录与全部关联会话（含空闲 / 绝对过期 / 已撤销历史行的失效处理，覆盖确认期间新增会话）；`revokedSessions` 仅统计事务提交时仍有效的 passkey 会话数，不把过期或旧 `once` 行计入；提交后发 `device.revoked` 关闭对应 WS/HMR；成功审计 `device.revoked`，拒绝审计 `device.revoke_denied`（均脱敏） |
| `sessions.list` | — | `sessions[]` | 只返回当前有效 passkey 会话（与概览一致：`kind=passkey`、未撤销、未绝对过期、30 分钟空闲期内；旧 `once` / 过期 / 撤销行不返回）。每项含 `id, deviceId, kind, origin, browser, system, credentialId, credentialMarker, status:"active", createdAt, lastSeenAt, expiresAt, revokedAt:null`。`browser / system` 是实际签发会话登录请求 UA 的解析摘要（过滤控制字符，未知为 null），`credentialId` 仅在注册记录唯一关联一枚凭据时给出（内部记录 ID，否则 null，不猜测）；`credentialMarker` 与 `devices.list` 的 `marker` 使用同一全量凭据集合计算（已撤销凭据也参与冲突扩展，不按当前有效会话子集重新缩短），`credentialId` 为 null 时为 null；历史缺失 `origin` 等字段为 null |
| `sessions.revoke` | `sessionId` | `{ ok: true }` | 仅接受浏览器会话行 ID（附 deviceId / credentialId 等其他参数返回 `VALIDATION_ERROR`）。事务复核目标当前有效（未撤销、未过期、未超空闲期且非 `once`），只撤销该会话行并写 `session.revoked` 审计；已撤销 / 过期 / 空闲超时 / 不存在返回 `NOT_FOUND`；提交后 1 秒内关闭该会话的全部 WS/HMR 连接 |
| `logs.tail` | `lines ≤ 500` | `lines[]` | 脱敏后的最近日志 |
| `audit.tail` | `limit ≤ 200` | `items[]` | 最近审计 |
| `server.shutdown` | `confirm: true` | `ok` | 优雅关闭 |

`system.status` 示例：

```json
{
  "version": "0.1.0",
  "initialized": true,
  "uptimeMs": 12345,
  "listen": { "host": "127.0.0.1", "port": 3210 },
  "browserUrl": "http://localhost:3210",
  "accessOrigins": [
    { "origin": "https://larness.example.com", "enabled": true, "bindingRevision": 1 }
  ],
  "db": { "ok": true, "schemaVersion": 40 },
  "ipc": { "ok": true, "clients": 1 },
  "sessions": { "online": 2, "pendingPairings": 1 },
  "webauthn": { "enabled": true, "rpId": "localhost", "origin": "http://localhost:3210" },
  "warnings": []
}
```

`sessions.online` 是“仍能通过认证校验的浏览器会话数”：未撤销、未绝对过期，且 `last_seen_at` 在固定空闲期限 30 分钟内；一个有效会话行算一个；TUI 显示为“活跃会话”。它不是实时 WebSocket 连接数，关闭浏览器后会在空闲窗口结束后退出计数。`browserUrl` 是本机可用浏览器地址；`accessOrigins` 列出已登记外部 HTTPS 来源的启用状态与独立版本（空数组表示未登记，不虚构域名）；来源元数据损坏时 `accessOrigins` 为空并在 `warnings` 报告，`system.doctor` 的 `proxy`（显示为“访问域名”）检查为 fail。

## 5. 事件

| event | data | 触发 |
|---|---|---|
| `pairing.requested` | `requestId, shortCode, createdAt, clientLabel, origin, ip, userAgent` | 新申请 |
| `pairing.decided` | `requestId, status, codeExpiresAt?` | 批准 / 拒绝 |
| `pairing.redeemed` | `requestId, expiresAt` | 配对码兑换进入 enrollment；不签发会话 |
| `pairing.enrollment` | `requestId, expiresAt` | 进入 Passkey 注册窗口（历史契约；以 pairing.redeemed 为准） |
| `pairing.enrolled` | `requestId, deviceId, credentialId` | Passkey 注册完成 |
| `device.revoked` | `deviceId` | 设备撤销 |
| `session.revoked` | `sessionId, reason` | 会话撤销 |
| `server.status` | 状态摘要 | 连接数 / 待审批变化 |
| `server.shutting-down` | `reason` | 关闭前 |

事件只是通知；TUI 以方法返回 / 重新查询为准，不依赖事件补全状态。

## 6. 错误码

| code | 含义 |
|---|---|
| `INVALID_TOKEN` | 缺失 / 错误 IPC Token |
| `PROTOCOL_MISMATCH` | 版本不兼容 |
| `METHOD_NOT_FOUND` | 未知方法 |
| `VALIDATION_ERROR` | 参数不合法 |
| `NOT_INITIALIZED` | 未初始化，方法不可用 |
| `ALREADY_INITIALIZED` | 重复初始化 |
| `FORBIDDEN` | 当前状态不允许（如未批准就取码） |
| `NOT_FOUND` | 申请 / 设备 / 会话不存在 |
| `CONFLICT` | 并发状态冲突（已被处理） |
| `RATE_LIMITED` | 操作过于频繁 |
| `INTERNAL` | 未预期错误 |

## 7. 兼容性

- `protocolVersion` 主版本不一致时拒绝连接；新增方法 / 字段视为兼容。
- 开发未发布阶段（ADR-026）允许经人类批准直接修改契约，代码、文档、测试一并更新并重新构建，不因单次字段变化自动升主版本；正式发布后，删除 / 改语义提升主版本。
- 所有方法在服务端重新校验初始化、状态与参数；不信任客户端传入的 ID 归属。

## 8. M0 实现校准（2026-11-01）

- 实现范围：`hello`、`system.status`、`system.doctor`、`init.status`、`init.apply`、`pairing.list/approve/deny`、`devices.list/revoke`、`sessions.list/revoke`、`logs.tail`、`audit.tail`、`server.shutdown`。
- `system.status` 实际返回 `running`、`db {ok, schemaVersion, initialized}`、`ipc {ok, clients}`、`sessions {online, pendingPairings}` 与 `warnings[]`；`system.doctor` 返回 `{version, dataDir, checks[]}`。
- `pairing.list` 返回 `{ requests[] }`，每项含 `requestId / shortCode / status / clientLabel / clientOrigin / accessKind / currentExternalOrigin / bindingRevision / userAgent / createdAt / expiresAt`；不返回 decision 或 trustAvailable。
- `pairing.approve` 返回 `{ code, expiresAt }`（`code` 为未格式化的一次性码，仅此一次返回）；`pairing.deny` 返回 `{ ok: true }`。
- **ACC-13 已实施**　`access.list` / `access.setEnabled` 按来源独立版本管理外部 HTTPS 来源；`pairing.list` 移除 `currentExternalOrigin`、`decision`、`trustAvailable`；`system.status` 增加 `accessOrigins` 列表。
- **ACC-19 已实施**　`devices.list` credentials[] 增加服务端 `marker`，`sessions.list` 增加与 `credentialId` 对应的 `credentialMarker`；两者由同一全量内部凭据记录集合（含已撤销）计算冲突扩展短标记，修复同前缀凭据只含部分有效会话时跨页缩短不一致。`devices.revoke` 的 `revokedSessions` 改为统计事务提交时仍有效的 passkey 会话（空闲过期、绝对过期、旧 `once`、已撤销行不计入），仍撤销全部未撤销历史行并覆盖确认期间新增会话；`devices.list` 的 `activeSessionCount` 规则不变。
- **ACC-15a 已实施**　按[管理操作契约](management-access.md#本机管理凭据和登录会话)区分 Passkey 与浏览器会话：`devices.list` 的 credentials[] 增加 `rpId` 与 `activeSessionCount` 并以内部记录 `id` 关联；`devices.revoke` 同时要求 `deviceId` 与目标凭据记录 `credentialId`，事务内校验唯一归属（缺失 `NOT_FOUND`，不匹配/歧义/已撤销 `CONFLICT`），只撤销选中凭据、其注册记录及全部关联会话；`sessions.list` 只列当前有效会话并增加规范 `origin`、实际登录 UA 的 `browser / system` 摘要、`status` 及唯一关联凭据记录 ID（历史缺失为 null，不猜测）；`sessions.revoke` 仍只接收 `sessionId`。请求参数使用 Zod strict 校验，TUI 侧响应亦用 Zod 校验；成功与拒绝写脱敏审计，成功提交后关闭对应 WS/HMR，回滚不误发事件。
- `server.shutdown` 需 `confirm: true`；可选 `source: "cli" | "tui"`（缺省按旧客户端视为 `tui`），服务端写 `server.shutdown` 审计并以 `ipc:<source>` 触发关闭；响应返回后延迟触发关闭，以便客户端收到确认。管理面在资源、锁与日志 flush 完成后以退出码 0 结束进程。
- M0 尚未通过 IPC 推送 `pairing.*` / `device.*` 事件，TUI 通过轮询 `pairing.list` / `devices.list` 获取状态；会话与设备撤销会通过 `session.revoked` / `device.revoked` 内部事件关闭 WebSocket。
- M0-9 / ADR-023：TUI 是受管前台入口；由 supervisor 启动 Server（开发时另起 Vite），TUI 仍通过本契约连接。该条的前台单入口与退出停全部语义已由 [ADR-077](../adr/ADR-077-service-lifecycle-commands.md) 替代：`larness tui` 只附加，退出面板不再发送 `server.shutdown`；显式停止由 `larness stop` 或面板“停止服务”发起。
- `system.ping` 为 TUI 保活方法，返回 `{ ok: true, now }`；TUI 每 5 分钟调用一次，避免 30 分钟 IPC 空闲断开。IPC 意外断开时 TUI 最多重连 2 次。
- 配对 / WebAuthn 的业务错误在 IPC 层映射为 `FORBIDDEN`、`VALIDATION_ERROR`、`NOT_FOUND`、`CONFLICT`、`RATE_LIMITED`，不暴露库内部错误文本。

### 生命周期命令（112 / ADR-077）

- `larness stop` 与面板“停止服务”都经 `server.shutdown`，分别使用 `source=cli` / `source=tui`；旧客户端缺省按 `tui` 处理。
- 允许多个 TUI 客户端同时附加；写操作仍由服务端状态和现有授权决定，不引入客户端间锁。
- TUI 附加模式退出只关闭本连接，不发送 `server.shutdown`。服务端关闭时客户端通过 socket close 感知；为实现及时退出，`IpcClient` 提供只读 `onClose` 订阅。
- `logs` 不新增 IPC 方法，直接读取当前数据目录的日志文件；`logs.tail` 保持既有 TUI 语义。

### 初始化发布恢复（I0-2）

`init.apply` 保留已有 config.json 中未明确修改的字段，环境变量覆盖不会作为整份配置写回。配置发布完成前 `init.status` / `system.status` 的 initialized 为 false；发布失败返回 INTERNAL，提示重启恢复，业务接口保持关闭。数据库已提交的初始化不可再次覆盖；重启先恢复发布，再允许业务访问。

### 初始化向导（I0-4 / ADR-025；151 / ADR-082 校准）

- IPC protocolVersion=1（WebSocket 版本不变）。移除 init.apply.adminPassword 与 publicUrl，旧字段返回 VALIDATION_ERROR；开发期按当前源码统一构建，不提供旧参数兼容层。
- init.status.requiredFields=[]；必须经本机用户确认才调用 init.apply，空参数不等于自动初始化。host/port/channel 均可省略，省略保留文件值；host/port 是唯一访问参数。
- 不再要求管理员密码；历史哈希保留、新实例 admin_hash 为空字符串，未增加密码认证。
- 配置文件的访问设置只有 `server.host` 与 `server.port`（默认 127.0.0.1:3210），新初始化不生成 publicUrl、trustedProxies、auth、webauthn；旧文件出现任一已移除键时一次列明移除路径和两项配置示例并拒绝启动，不打印值、不自动改写。`LARNESS_PUBLIC_URL` 被忽略；`LARNESS_HOST` / `LARNESS_PORT` 只覆盖运行值，不落盘。
- 默认向导只询问 host 与 port（高级设置），host 提供 127.0.0.1（仅本机）与 0.0.0.0（允许其他设备连接），摘要显示监听地址和本机浏览器地址，不问域名、代理、会话期限或 Passkey 参数；环境覆盖不无意落盘，修改受环境控制字段须先改环境变量。
- `init_pending` 仅接受新格式版本 2，写入与恢复使用同一序列化规则；旧版版本 1 恢复记录不被跨版本重放，须用原版本完成恢复，配置损坏或写入失败保持关闭并拒绝启动。
- restartRequired 按发布后叠加环境变量的有效配置与当前运行配置比较。受管 TUI 在进入仪表盘前关闭旧 IPC、停止旧运行环境、重新启动并连接；失败退出，保留已保存配置。

### 统一入口校准（U0-2 / ADR-028；151 校准）

- dev 与打包运行都沿用有效 server.host / server.port；初始化不持久化环境覆盖，也不设置外部来源。本机浏览器地址按有效监听地址与端口派生（0.0.0.0 / :: 使用 localhost，绑定具体地址时使用该地址），不虚构反代域名。
- Vite 目标通过 supervisor/子进程私有控制通道传递，不加入本契约的方法，不进入 system.status Web 地址或数据库。
- 初始化需要重启时停止全部旧子进程、连接和开发缓存，再用新一代内部目标启动。既有配置保留与发布恢复规则不变。

### 配对与注册确认（151 ACC-4、ACC-11、ACC-13）

- `pairing.list` 的 `accessKind` 为 `localhost | loopback-ip | lan-http | https | https-candidate | https-disabled`；只有 localhost、已启用 HTTPS 与非 IP 候选 HTTPS 可产生申请；回环 IP、私网 HTTP、IP 来源与已停用来源不会创建/批准/兑换；已停用来源在入口分类为 `https-disabled`（三项能力均假）。`bindingRevision` 为请求所属来源当前的非负整数独立版本（未登记为 0）；来源元数据损坏时 `pairing.list` / `pairing.approve` / `pairing.redeem` 失败关闭。
- `pairing.approve` 必须提供 `accessConfirmation`，其中 `origin / accessKind / bindingRevision` 必须同时匹配申请记录与来源当前版本；缺失或不匹配返回 `FORBIDDEN`（参数缺失为 `VALIDATION_ERROR`），版本过期返回 `CONFLICT`；已移除的 `decision` 参数按 `VALIDATION_ERROR` 拒绝。审批仅记录决定与确认，不改变来源状态；不签发会话。配对码兑换只进入 enrollment、不改变来源状态。
- `pairing.deny` 仅拒绝申请。注册验证成功时新候选来源与凭据/设备/会话在同一事务内启用与创建；失败回滚。所有拒绝写入脱敏审计（原因码与请求关联，不含配对码、轮询 Token、Cookie 或挑战）。
