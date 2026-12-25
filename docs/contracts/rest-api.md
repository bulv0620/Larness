# REST API 契约

> 151 已按[新访问契约](management-access.md)实施：ACC-7～ACC-16 取消临时访问并只保留注册用配对与 Passkey 会话，接入逐来源域名集合、注册验证启用与停用即时失效、按实例与 RP 登录名、统一登录/注册界面及本机 Passkey / 登录会话管理；旧 `once`、`allow_once` / `trust` 输入拒绝。
>
> 152 已按[反代入口契约](reverse-proxy.md)取消同机回环必要条件：同机、跨主机与容器 HTTPS 反代共用入口判定，外部非 IP 非 localhost 域名在真实 socket 与一致转发头下进入候选 / 启用 / 停用来源流程；转发头与代理地址不授予身份或回环权限，异机转发按实际 socket 对端共享按地址限流。

> 现行 REST 契约覆盖 M0–M5 与 M6 之后的发布后切片。按阶段追加的条款与兼容入口在对应章节注明。
> Base URL：默认监听 `127.0.0.1:3210`；浏览器来源由[管理面访问契约](management-access.md)与[反代入口契约](reverse-proxy.md)统一判定（localhost / 回环 IP、私网 HTTP、同机 / 跨主机 / 容器 HTTPS 反代及本机确认的外部 HTTPS 域名）。Vite 是 dev 的内部受管前端，不改变 API 来源；见 [入口契约](runtime-entry.md)。所有业务接口前缀 `/api`。

## 1. 通用约定

| 项 | 约定 |
|---|---|
| 编码 | UTF-8；请求 / 响应 `application/json`（文件下载除外） |
| 认证 | `larness_session` HttpOnly Cookie；公开接口仅健康、bootstrap、配对、Passkey options / verify |
| CSRF | 已认证的变更请求带 `x-csrf-token`；公开配对 / Passkey 接口校验 Origin |
| 请求 ID | 客户端可传 `x-request-id`，否则服务端生成；响应回显 |
| 幂等 | 变更接口支持 `Idempotency-Key`；Turn、服务动作、部署必须支持 |
| 时间 | 所有时间戳为 Unix 毫秒整数（UTC） |
| 分页 | `?limit=&cursor=`；返回 `{ items, nextCursor }`；默认 50，最大 200 |
| 错误 | `{ "error": { "code", "message", "details"?, "requestId" } }` |
| 缓存 | 业务 JSON `Cache-Control: no-store`；静态资源带 hash 长缓存 |

成功响应直接返回资源对象或 `{ items, nextCursor }`，不再外包 `data`。

### 入口与请求来源

- 所有 `/api/*`、页面与静态资源、`/ws` 与开发 HMR 使用同一入口判定：本机 localhost HTTP（端口与监听匹配）、回环 IP / 私网 RFC 1918 HTTP（仅公开提示，不提供配对、登录或业务访问）、HTTPS 反代（同机、跨主机或容器；保留外部 Host、单值 `X-Forwarded-Proto: https` 与可选转发头一致，代理位置 / 网段不受限）以及本机确认的外部 HTTPS 域名（未确认候选仅开放公开壳、bootstrap 与注册申请）。裸 IP、localhost 转发 Host、非法 socket、缺失 / 重复 / 矛盾 / 链式转发头拒绝；转发头不授予身份或回环能力。
- 写请求及 WS/HMR 升级必须带有与入口精确一致的 `Origin`；合法 GET 无 `Origin` 按目标、会话与原路由权限处理，禁止通配 CORS 或反射来源。远程公网 HTTP、伪造/矛盾转发头、非私网目标、Host/Origin/端口不符在授权前拒绝（`HTTPS_REQUIRED` / `ORIGIN_INVALID`）。`GET /api/fs/directories` 按 [ADR-086](../adr/ADR-086-authenticated-directory-browsing.md) 使用工作空间授权，允许本机和已启用 HTTPS 来源的有效 Passkey 会话。
- 异机反代的按地址限流以实际 socket 对端（代理地址）为键，同一代理后的访问者共享额度，客户端自报地址不能刷新额度；应用 / 会话 / 配对 Token 等维度保持不变。
- 会话、注册申请、enrollment 与 WebAuthn challenge/credential 绑定来源与 RP；临时 `once` 会话已移除，旧 `once` 记录在 REST、WS 与 HMR 一律无效。候选 HTTPS 域名在本机批准并兑换前只开放页面壳、最小 bootstrap 与注册申请，批准与兑换都不签发会话，完成 Passkey 注册验证后才创建工作区会话。旧来源换绑后会话与未完成材料失效，凭据按 RP 保留。

## 2. 错误码

| code | HTTP | 含义 |
|---|---|---|
| `VALIDATION_ERROR` | 400 | 参数 / 查询 / 请求体不合法 |
| `UNAUTHENTICATED` | 401 | 无有效会话 |
| `FORBIDDEN` | 403 | 已认证但无权访问 |
| `ORIGIN_INVALID` | 403 | Origin / Host / 端口 / 转发头或来源不合法（含未通过入口判定） |
| `HTTPS_REQUIRED` | 403 | 真正缺少 HTTPS 声明的远程访问（公网明文、代理未声明或声明 `X-Forwarded-Proto: http`；含 WebSocket） |
| `CSRF_INVALID` | 403 | CSRF Token 缺失或不匹配 |
| `NOT_FOUND` | 404 | 资源不存在（不泄漏他人资源是否存在） |
| `NOT_INITIALIZED` | 409 | 尚未完成本机初始化 |
| `CONFLICT` | 409 | 状态冲突（重复创建、版本不匹配等） |
| `TURN_IN_PROGRESS` | 409 | 同一会话已有活跃 Turn |
| `RESOURCE_LOCKED` | 409 | 项目 / 服务 / 文件锁被占用 |
| `VERSION_CONFLICT` | 409 | 文件版本已变化 |
| `PAIRING_DENIED` | 403 | 本机拒绝配对 |
| `PAIRING_EXPIRED` | 410 | 配对申请或配对码过期 |
| `CODE_INVALID` | 400 | 配对码错误 |
| `ENROLLMENT_EXPIRED` | 410 | Passkey 注册 enrollment 缺失 / 过期 |
| `CHALLENGE_EXPIRED` | 410 | WebAuthn challenge 过期 / 已使用 |
| `PASSKEY_REGISTRATION_FAILED` | 400 | 注册验证失败（签名 / UV / 重复凭据等） |
| `PASSKEY_AUTH_FAILED` | 401 | 认证失败（统一错误，不泄漏原因） |
| `WEBAUTHN_NOT_CONFIGURED` | 409 | 当前入口不可用 Passkey（如 RP ID 为 IP、未确认域名或非安全入口） |
| `RATE_LIMITED` | 429 | 触发限流 |
| `PATH_OUTSIDE_PROJECT` | 403 | 路径越界 |
| `COMMAND_NOT_FOUND` | 404 | 可执行文件不存在 |
| `INVALID_CWD` | 400 | 命令工作目录不是目录或不在允许范围 |
| `SHELL_UNAVAILABLE` | 503 | 平台 shell 不可用 |
| `INTERACTIVE_COMMAND` | 400 | 交互式 TUI 命令被拒绝；需改用非交互参数 |
| `APPROVAL_INVALID` | 409 | 审批过期 / 被撤销 / 参数不一致 |
| `INPUT_REQUEST_INVALID` | 409 | 问答已被回答 / 取消，或提交内容与当前状态冲突 |
| `INPUT_REQUEST_EXPIRED` | 410 | 问答已过期 |
| `PREVIEW_TARGET_INVALID` | 403 | 代理目标未登记或被禁止 |
| `PREVIEW_DISABLED` | 503 | 预览网关未启用 |
| `PREVIEW_UNAVAILABLE` | 503 | 服务或预览来源当前不可用 |
| `DEPLOY_TARGET_INVALID` | 400 | 正式目标格式错误、项目不匹配或由开发资源冒充 |
| `DEPLOY_SPEC_INVALID` | 400 | 部署输入 schema、路径、端口或限额不合法 |
| `DEPLOY_BUILD_FAILED` | 422 | 真实构建失败、超时或输出无效；不产生产物 |
| `DEPLOY_ARTIFACT_INVALID` | 409 | 产物缺失、越界、哈希不符或不可信 |
| `DEPLOY_PLAN_INVALID` | 409 | 计划内容、哈希或绑定不一致 |
| `DEPLOY_PLAN_EXPIRED` | 410 | 计划超出有效期 |
| `DEPLOY_AUTH_REQUIRED` | 409 | 尚无可用授权或仍在等待人工审批 |
| `DEPLOY_AUTH_INVALID` | 409 | 运维领域 / 作用域 / actor / 策略快照 / 哈希 / 状态不匹配，或已撤销、过期、消费 |
| `DEPLOY_APPROVAL_INVALID` | 409 | 部署人工审批不存在、非 PENDING、绑定不匹配或跨域 ID |
| `DEPLOY_APPROVAL_EXPIRED` | 410 | 部署人工审批过期 |
| `DEPLOY_CONFLICT` | 409 | 版本、目标、请求键冲突或构建并发 |
| `DEPLOY_UNAVAILABLE` | 503 | 部署数据目录 / 产物根不可用 |
| `PROVIDER_UNAVAILABLE` | 503 | 模型 Provider 不可用 |
| `DEV_WEB_UNAVAILABLE` | 503 | 受管开发前端暂不可用；仅用于 ADR-028 开发页面转发 |
| `PROVIDER_AUTH_FAILED` | 502 | 模型 Provider 拒绝凭据 / 未配置 Key |
| `PROVIDER_RATE_LIMITED` | 429 | 模型 Provider 限流 |
| `PROVIDER_QUOTA_EXHAUSTED` | 402 | 模型 Provider 账户余额 / 资源包 / 配额不足 |
| `PROVIDER_CONTEXT_LIMIT` | 413 | 上下文超出模型上限 |
| `PROVIDER_CONTENT_FILTERED` | 422 | 模型 Provider 内容过滤 |
| `PROVIDER_UNKNOWN` | 502 | Provider 未分类错误 |
| `MODEL_CREDENTIAL_MISSING` | 409 | 尚无可用模型凭据，无法同步官方目录 |
| `MODEL_CATALOG_INVALID` | 502 | 官方目录响应不合规，未写入缓存 |
| `MODEL_UNSUPPORTED` | 400 | 模型不在目录内，或档位不属于该模型 |
| `MEMORY_NOT_FOUND` | 404 | 记忆不存在或不属于当前项目 |
| `MEMORY_BUDGET_FULL` | 409 | 固定项已占满记忆预算，拒绝新写入 |
| `MEMORY_KEY_TAKEN` | 409 | 用户创建时该 key 已有 active 记忆 |
| `MEMORY_SECRET_REJECTED` | 422 | 记忆内容命中秘密、绝对路径或安全指令策略 |
| `MEMORY_SUPPRESSED` | 409 | 该 key 或正文在抑制期内，拒绝重新学习 |
| `MEMORY_RATE_LIMITED` | 429 | 单 Turn 记忆写入超过 3 条项目 / 1 条全局 |
| `MEMORY_INVALID_EVIDENCE` | 422 | 证据不足、Turn/事件不存在或类型不匹配 |
| `MEMORY_INVALID_STATE` | 409 | 记忆状态不允许当前操作 |
| `MEMORY_SCOPE_FORBIDDEN` | 403 | 默认工作区无项目记忆，或全局记忆不是偏好 |
| `MEMORY_DISABLED` | 409 | 全局或项目记忆已关闭 |
| `INTERNAL` | 500 | 未预期错误（不返回堆栈） |

## 3. 公开接口（M0）

### GET `/api/health`

```json
{ "status": "ok", "uptimeMs": 12345 }
```

不返回版本、路径、初始化状态等可用于指纹识别的信息（版本在 bootstrap 中）。

### GET `/api/bootstrap`

未认证可访问；返回进入配对页所需的最小信息。

```json
{
  "app": { "name": "Larness", "version": "0.1.0" },
  "initialized": true,
  "auth": {
    "authenticated": false,
    "pairingEnabled": true,
    "passkeyEnabled": true,
    "passkeyOrigin": "http://localhost:3210",
    "passkeyRegistered": true
  },
  "features": { "preview": false },
  "serverTime": 1761900000000
}
```

规则：

- 未初始化、回环 IP、私网 HTTP 或已停用入口时 `auth.pairingEnabled`、`auth.passkeyEnabled`、`auth.passkeyRegistered` 均为 `false`，不返回数据目录、主机名、设备数量或其他已登记来源；`passkeyOrigin` 只返回当前入口规范来源或空字符串。
- `passkeyEnabled`、`passkeyRegistered` 按当前入口和其 RP 计算：只有 localhost 或已启用且非 IP 的外部 HTTPS 入口可用；多个已启用 HTTPS 来源并存、各自独立版本。回环 IP / 私网 HTTP 仅提示改用 localhost 或 HTTPS 域名，不返回可信凭据状态，也不可创建注册申请。已停用来源仅公开壳与最小 bootstrap（三项 false），不发申请、挑战或会话，不能按新域名重新注册绕过停用。
- 未确认候选 HTTPS 域名的 `/api/bootstrap` 为最小公开信息：`authenticated=false`、`passkeyEnabled=false`、`passkeyRegistered=false`、`pairingEnabled=true`，不披露其他域名、已有会话或凭据状态。
- `passkeyRegistered` 只表示当前入口 RP “是否已存在有效可信凭据”，不返回数量与标签。
- 已认证时 `authenticated=true`，但不在此返回会话详情。

## 4. 配对（M0）

### POST `/api/pairing/requests`

请求：

```json
{ "clientLabel": "MacBook Chrome" }
```

响应 `201`：

```json
{
  "requestId": "pair_…",
  "shortCode": "428193",
  "pollToken": "…",
  "expiresAt": 1761900600000
}
```

- `shortCode` 仅用于与 TUI 核对，不是凭据；`pollToken` 只存于浏览器内存，兑换时通过 `x-pairing-token` 回传。
- 仅 localhost、已启用 HTTPS 与非 IP 候选 HTTPS 可创建注册申请；回环 IP、私网 HTTP、已停用来源与 IP 来源返回 `ORIGIN_INVALID`。服务端按实际入口记录请求 `Origin`、`accessKind` 与该来源当前独立 `bindingRevision`（未登记为 0，不信任 body）。
- 速率：每 IP 10 次 / 分钟。

### GET `/api/pairing/requests/:requestId`

请求头：`x-pairing-token: <pollToken>`

```json
{ "status": "pending", "expiresAt": 1761900600000 }
```

状态：`pending | approved | enrollment_pending | denied | expired | redeemed`。不再返回批准模式或配对码。轮询绑定请求来源：携带不匹配的 `Origin` 或不匹配的 `x-pairing-token` 返回 `NOT_FOUND`。

### POST `/api/pairing/redeem`

```json
{ "requestId": "pair_…", "code": "7K3M-9Q2X" }
```

请求头：`x-pairing-token: <pollToken>`、精确 `Origin`（缺失或不匹配返回 `ORIGIN_INVALID`，轮询凭据缺失或错误返回 `NOT_FOUND`）。配对码原子消费；同一码不可再次使用。批准与兑换均不签发会话，也不改变来源启用状态或其他来源的会话 / 材料；候选 HTTPS 在本机批准并兑换后只进入 enrollment，注册验证成功才在同一事务中启用来源、登记凭据并创建首个会话。已停用来源的请求已被过期，兑换返回 `CONFLICT` / `PAIRING_EXPIRED`。

成功 `200`，`Set-Cookie: larness_enrollment`（HttpOnly、Path=/api/webauthn/registration、5 分钟）：

```json
{
  "status": "passkey_required",
  "requestId": "pair_…",
  "enrollmentExpiresAt": 1761900300000
}
```

申请进入 `enrollment_pending`；完成 Passkey 注册验证后才创建设备、签发会话并标记 `redeemed`。首次注册候选来源在验证成功事务内启用（候选期间 `/api/webauthn/registration/*` 仅允许持有效 enrollment 的注册，其他 Passkey 接口与业务访问关闭）；已有启用来源的再次注册只新增凭据与设备，不改变来源版本。注册失败 / 超时可重试，直到 enrollment 过期；来源被停用或版本变化使 enrollment 失效。HTTPS 来源的 enrollment Cookie 必须带 `Secure`；来源隔离、不跨域共享。

失败：`CODE_INVALID`（剩余尝试次数在 `details.attemptsLeft`）、`PAIRING_DENIED`、`PAIRING_EXPIRED`、`RATE_LIMITED`、`ORIGIN_INVALID`、`NOT_FOUND`、`CONFLICT`；WebAuthn 配置无效时批准返回 `ORIGIN_INVALID` / `WEBAUTHN_NOT_CONFIGURED`。旧的 `decision: allow_once | trust` 请求体被参数校验拒绝。

## 5. 认证会话与 Passkey（M0）

### GET `/api/auth/session`

已认证返回：

```json
{
  "clientSessionId": "bs_…",
  "deviceId": "dev_…",
  "kind": "passkey",
  "createdAt": 1761900000000,
  "expiresAt": 1761943200000,
  "csrfToken": "…",
  "capabilities": ["workspace.read", "workspace.write"],
  "passkey": { "backupEligible": true, "backupState": true }
}
```

- `kind` 恒为 `passkey`；会话绑定签发来源，只能在该入口通过校验，换绑后旧来源会话失效。曾用于临时配对的 `once` 会话类型已移除，旧 `once` 行在 REST、WS 与 HMR 均不可认证。
- 退出、过期或设备撤销后受保护访问立即失效，HTTPS 入口 Cookie 带 `Secure` 并按当前入口清除。
- 未认证返回 `401 UNAUTHENTICATED`。`capabilities` 为粗粒度提示，最终授权仍在每个接口。
- **不存在 `/api/auth/refresh`**；会话过期后重新走 Passkey 认证。

### POST `/api/webauthn/registration/options`

- 需要 `larness_enrollment` Cookie（配对码兑换后签发，5 分钟），不接受普通会话代替；enrollment 绑定签发来源、申请与来源版本，跨来源、来源停用或版本变化拒绝（`ENROLLMENT_EXPIRED` / `ORIGIN_INVALID`）。
- 校验 Origin 与当前入口；生成绑定来源的一次性 challenge（5 分钟），RP ID 为 localhost 或当前 HTTPS 域名 hostname（候选来源仅可完成本次注册，IP / 已停用来源不可用）；`excludeCredentials` 只包含本实例当前 RP 的有效凭据。返回：

```json
{
  "challengeId": "chl_…",
  "options": {
    "rp": { "id": "localhost", "name": "Larness" },
    "user": { "id": "…", "name": "agent.example.test · mac-mini · 3f9c", "displayName": "Larness · agent.example.test · Mac-mini · 3f9c" },
    "challenge": "…",
    "pubKeyCredParams": [{ "type": "public-key", "alg": -7 }, { "type": "public-key", "alg": -257 }],
    "timeout": 60000,
    "attestation": "none",
    "authenticatorSelection": {
      "residentKey": "required",
      "userVerification": "required"
    },
    "excludeCredentials": [{ "id": "…", "type": "public-key" }]
  }
}
```

- `options` 为 SimpleWebAuthn 的 `PublicKeyCredentialCreationOptionsJSON` 子集；完整字段以库输出为准。
- `user.id` 固定为 `sha256(instance_id)`；`user.name`（`<域名> · <机器slug> · <短码>`）与 `user.displayName`（`Larness · <域名> · <机器名> · <短码>`）由当前规范 RP 域名（小写 ASCII，国际化域名转 punycode）、机器名 slug/显示名与实例短码（`sha256(instance_id)` 前 4 位十六进制）派生，只用于在系统密码管理器中区分不同来源与机器。两个字段各不超过 64 个 UTF-8 字节：优先按完整字符缩短机器名，保留短码；超长域名中间省略并带完整域名的稳定 4 位十六进制摘要短标记。旧凭据不改名。认证仍按 credential ID 与所属 RP 校验；`passkeyRegistered` / 登录只认未撤销凭据及其未撤销设备/注册记录。
- 失败：`ENROLLMENT_EXPIRED`、`WEBAUTHN_NOT_CONFIGURED`、`ORIGIN_INVALID`、`RATE_LIMITED`。

### POST `/api/webauthn/registration/verify`

```json
{ "challengeId": "chl_…", "response": { /* RegistrationResponseJSON */ } }
```

- 需要同一个 enrollment Cookie；校验 challenge、Origin、RP ID、UV，attestation `none`，并在事务内复核申请状态、来源版本（候选须仍未登记；已启用来源须仍启用且版本一致）与单次消费。
- 成功（同一事务）：创建 `trusted_devices` + `webauthn_credentials`，配对申请标记 `redeemed`，候选来源按需启用（独立版本 1）并使同来源其他在途申请过期，清 enrollment Cookie，签发 `larness_session`，返回与 `GET /api/auth/session` 相同结构（`201`）。任一步失败整体回滚，不启用来源、不产生部分凭据/会话。
- 重复 credential / 验证失败：`PASSKEY_REGISTRATION_FAILED`；challenge 过期：`CHALLENGE_EXPIRED`；enrollment 过期、来源停用或版本变化：`ENROLLMENT_EXPIRED`（停用入口由入口层返回 `ORIGIN_INVALID`）。浏览器不支持 WebAuthn 时由 Web 端阻止并提示，不发起验证。

### POST `/api/webauthn/authentication/options`

公开接口（无需会话），但校验 Origin 与限流：

```json
{ "challengeId": "chl_…", "options": { "challenge": "…", "rpId": "localhost", "allowCredentials": [], "userVerification": "required", "timeout": 60000 } }
```

- `allowCredentials` 为空，使用 discoverable credential；不暴露账号是否存在。
- 仅在已启用 HTTPS 来源或 localhost 上可发起认证；候选、已停用、回环 IP、私网 HTTP 与来源不符返回 `ORIGIN_INVALID`；当前入口不提供 Passkey 或 RP ID 为 IP：`WEBAUTHN_NOT_CONFIGURED`。

### POST `/api/webauthn/authentication/verify`

```json
{ "challengeId": "chl_…", "response": { /* AuthenticationResponseJSON */ } }
```

- 校验 challenge、Origin、RP ID、UV、签名、credential 与设备状态；更新计数器与最后使用时间。
- 成功：签发新的 `larness_session`，返回与 `GET /api/auth/session` 相同结构（`200`）。
- 失败统一返回 `401 PASSKEY_AUTH_FAILED`，不区分“credential 不存在 / 已撤销 / 签名错误”；challenge 过期返回 `CHALLENGE_EXPIRED`。

### POST `/api/auth/logout`

撤销当前会话，清 Cookie，返回 `204`。需 CSRF。Passkey credential 与设备保留；撤销设备只能通过 TUI。

### GET `/api/system/info`（已认证）

```json
{
  "version": "0.1.0",
  "node": "v22.0.0",
  "platform": "darwin",
  "arch": "arm64",
  "dataDir": "/Users/…/Larness",
  "initializedAt": 1761900000000,
  "uptimeMs": 12345
}
```

`dataDir` 仅返回给已认证客户端；日志中脱敏。

### GET `/api/system/storage`（已认证，只读）

数据体积报告与保留期 dry-run（M6 TR-1）。**不删除、不修改任何数据**；`policy` 恒为 `dry_run`。

```json
{
  "generatedAt": 1800000000000,
  "database": { "file": "/…/larness.db", "bytes": 10485760, "walBytes": 262144 },
  "retentionDays": { "events": 90, "turns": 180, "summaries": 90 },
  "tables": [
    { "table": "agent_events", "rows": 1200, "oldestAt": 1790000000000, "newestAt": 1800000000000, "retentionDays": 90, "candidates": 30 }
  ],
  "candidates": { "total": 42 },
  "activeSessions": 1,
  "policy": "dry_run"
}
```

`candidates` 只统计**超出保留期且不属于活跃 Turn 会话**的行；清理本身由后续任务（TR-4）实现，默认关闭。

### GET `/api/system/metrics`（已认证）

返回运行 Server 的机器的实时资源占用，用于 Header 展示；不是浏览器所在设备的数据。

```json
{
  "cpuPercent": 23.4,
  "memoryUsedBytes": 10307921510,
  "memoryTotalBytes": 17179869184,
  "diskUsedBytes": 304942678016,
  "diskTotalBytes": 493921239040,
  "sampledAt": 1761900000000
}
```

- `cpuPercent`：所有核心自上次采样以来的使用率，范围 `0–100`；进程刚启动时首次采样可能为 `0`。
- `memoryUsedBytes` / `memoryTotalBytes`：`totalmem - freemem`。
- `diskUsedBytes` / `diskTotalBytes`：Server 数据目录所在卷的 `statfs` 结果；读取失败时两者为 `0`，客户端显示 `—`。
- 响应带 `cache-control: no-store`；服务端缓存采样至少 1 秒，避免多客户端轮询造成抖动。
- 不返回主机名、路径、进程列表或任何凭据；主机身份见 `/api/system/host`，仍要求已认证会话。

### GET `/api/system/host`（已认证）

运行 Server 的机器的身份，用于侧栏底部；不是浏览器所在设备的数据。

```json
{ "hostname": "bulvs-MacBook-Pro.local", "platform": "macos", "arch": "arm64" }
```

- `hostname`：`os.hostname()` 清洗后的值 —— 去掉控制字符、压缩空白、trim、最长 64 字符；读不到或清洗后为空时回退 `Larness`。
- `platform`：`os.platform()` 归一为 `macos` / `windows` / `linux` / `other`。
- `arch`：`os.arch()` 原值（如 `arm64` / `x64`）；读不到时为 `unknown`。
- 主机名常含人名，只对已认证会话返回；不进 `/api/bootstrap`、日志、审计详情或 Agent 上下文。
- 响应带 `cache-control: no-store`；主机名在进程生命周期内稳定，Web 端只请求一次。


## 6. WebSocket

`GET /ws`（Upgrade）。握手校验见 [ws-events.md](ws-events.md)。

## 7. 工作区与模型

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/fs/directories?path=` | 已认证工作空间接口（localhost / 已启用 HTTPS 来源）；返回 `{ path, parent, home, entries, truncated, roots }`。最多 500 条目录，跳过目录列表中的符号链接及文件 |
| GET | `/api/projects` | `{ projects: Project[] }`，默认工作区固定首位，其余按 `sortOrder` 升序 |
| POST | `/api/projects` | `{ name?, rootPath }`；校验目录存在、可读、realpath；201；新项目追加到 `sortOrder` 末尾 |
| PUT | `/api/projects/order` | `{ projectIds: string[] }`；原子调整登记项目顺序；需 CSRF；返回 200 |
| GET | `/api/projects/:id` | 详情 |
| PATCH | `/api/projects/:id` | `{ name?, settings? }`；settings 局部合并 |
| DELETE | `/api/projects/:id` | `{ ok: true }`；仅删数据库行，不删目录 |
| GET | `/api/sessions?projectId=&limit=` | 会话列表 / 最近会话；`limit` 1–100（默认 50），默认不含已归档；列表项包含 `hasActiveTurn` |
| POST | `/api/sessions` | `{ projectId?, title? }`；省略项目或选择内建默认项目时使用共享默认工作区；新会话的 `approvalPolicyId` 取目标项目（或默认工作区）最近一次用户选择的默认值，缺省 `standard`；201 |
| GET | `/api/sessions/:id` | 会话详情 + 活跃 Turn |
| PATCH | `/api/sessions/:id` | `{ title?, model?, thinking?, credentialProfileId?, modelProfileId?, agentProfile?, approvalPolicyId?, webSearchEnabled? }`；模型 / 档位 / 凭据 / 策略 / 联网开关只影响下一 Turn；输入框改选策略后保存到当前会话，刷新后恢复；`approvalPolicyId` 变化时同时记为所属项目（默认工作区记实例级）的新会话默认，已有会话不被改写；`agentProfile` 仅 `coding` / `plan`；`webSearchEnabled=true` 需要已配置活动搜索连接，否则 400 |
| DELETE | `/api/sessions/:id` | 归档会话（`status=archived`，不删 workspace / 源码）；活跃 Turn 返回 409 |
| POST | `/api/sessions/:id/turns` | `{ input, model?, thinking?, credentialProfileId?, modelProfileId? }` + `Idempotency-Key`（可选）；409 `TURN_IN_PROGRESS` |
| POST | `/api/turns/:id/cancel` | 活跃 Turn 置 `CANCELLING`；无活跃 Turn 返回 409 |
| POST | `/api/turns/:id/resume` | 仅 `INTERRUPTED` 且已有可接手事实时，新建继承事实的 Turn（`resumedFromTurnId`）；202。非中断 409 `CONFLICT`，无事实 409，模型不可用 409 `RESOURCE_UNAVAILABLE`，Turn 不存在 404 |
| GET | `/api/sessions/:id/events?after=<seq>&limit=` | 增量事件，按 `seq` 升序；`limit` 1–500（默认 100） |
| GET | `/api/sessions/:id/usage` | 会话级只读用量聚合：终态 Turn 的 input/output/total 已知和、cache 已知值（不完整时为 `null`）、`turns`、`missingTurns`、`partial` 与 `updatedAt`；`cache` 另含按 `model.usage` 请求计算的 `hitRate`（未知请求不进分母）、`readTokens`、`missTokens`、`knownRequests`、`unknownRequests`，以及按 `prefixBreak` 分组的 `breaks: [{ reason, requests, readTokens, missTokens }]`（固定枚举顺序、只统计 Provider 回报缓存的请求）；不返回 prompt 或密钥 |
| GET | `/api/approvals/:id` | 审批详情（参数摘要、范围、过期时间） |
| POST | `/api/approvals/:id` | `{ decision: "approve" \| "reject" }`；校验参数哈希与范围 |
| GET | `/api/input-requests/:id` | 121：问答详情；读取时把过期 pending 置为 `expired` 并补写 `input.resolved` |
| POST | `/api/input-requests/:id` | 121：`{ action: "answer", answers: [...] }` 或 `{ action: "cancel" }` |
| GET | `/api/models` | **deprecated（061）**：旧模型 Profile 列表，UI 不再使用；数据保留 |
| POST | `/api/models` | 新建 Profile（`secretRef` 或提交密钥到 SecretStore）；保留兼容 |
| POST | `/api/models/:id/test` | 可选：连通性 / 工具调用冒烟 |
| GET | `/api/models/presets` | 认证后读取接入预设和固定地址，返回 `{ presets }` |
| GET | `/api/models/catalog` | M5-1：当前凭据范围的官方模型目录缓存（不含密钥） |
| POST | `/api/models/catalog/refresh` | M5-1：服务端刷新官方目录；失败保留旧缓存 |
| PATCH | `/api/models/catalog/visibility` | M5-1：`{ credentialProfileId, modelId, visible }`，控制模型是否出现在会话选择器 |
| PUT | `/api/models/default` | M5-1：`{ model, credentialProfileId, thinking? }`，设置全局默认模型；新会话自动继承 |
| GET | `/api/web-search/connections` | 087：独立搜索连接列表；只返回 `maskedKey`，不含明文 |
| POST | `/api/web-search/connections` | 087：`{ provider: "deepseek" \| "glm", label, apiKey, region? }`；GLM `region` 为 `cn` / `global`；201 |
| PATCH | `/api/web-search/connections/:id` | 087：`{ label?, apiKey?, region? }`；Key 留空表示不修改 |
| DELETE | `/api/web-search/connections/:id` | 087：删除连接与未被引用的 secret；不影响模型凭据 |
| POST | `/api/web-search/connections/:id/test` | 087：发起一次最小真实搜索，返回 `{ ok, latencyMs, resultCount }` |
| GET | `/api/web-search/settings` | 087：活动连接、结果上限、每 Turn 配额与连接列表；不含 Key |
| PUT | `/api/web-search/settings` | 087：`{ activeConnectionId, maxResults, maxSearchesPerTurn, maxFetchesPerTurn }`；活动连接必须存在 |
| GET | `/api/credentials` | 凭据元数据（掩码，不含明文） |
| POST | `/api/credentials` | 按 `presetId` 或旧 `provider` 新建凭据，密钥只写；兼容 Provider 配置 `endpoint` 与可选 `contextWindow` |
| PATCH | `/api/credentials/:id` | 支持改名与换 Key，兼容旧端点和窗口字段；线路或 Key 变化后需刷新目录 |
| DELETE | `/api/credentials/:id` | 删除未被模型引用的凭据 |
| GET | `/api/projects/:id/files` | M2-1：目录懒加载，`path / limit / cursor`；分页快照失效返回 CONFLICT。140 起可选 `showIgnored=true` 仅让 Web 文件树枚举默认忽略项 |
| GET | `/api/sessions/:id/files` | M2-1：仅真实独立会话 workspace；参数同项目目录 |
| GET | `/api/files?projectId=&path=&version=` | M2-1：projectId / sessionId 二选一；完整 UTF-8 / 原字节 SHA-256 |
| PUT | `/api/files` | M2-1：`{ scope, path, content, expectedVersion }`，scope 为 `{ projectId }` 或 `{ sessionId }`；可选 Idempotency-Key |
| GET | `/api/files/raw?projectId=&path=` | 129：原字节下载；`projectId` / `sessionId` / `workspace=default` 三选一；上限 64 MiB |
| PUT | `/api/files/raw?projectId=&path=` | 129：`application/octet-stream` 原字节上传；必带 `Idempotency-Key`，覆盖需 `If-Match`；上限 25 MiB |

`GET /api/fs/directories` 省略 `path` 时读取服务端主目录。`entries` 与 `roots` 均为 `{ name, path }[]`，路径为服务端绝对路径。`roots` 在 Windows 返回可检测的盘符，在 macOS 返回文件系统根及 `/Volumes` 下的目录，其他平台返回文件系统根。目录和磁盘入口均不返回文件内容。浏览范围受 Larness 运行账户的文件系统权限约束，可包含尚未关联的项目目录。

`Project` 响应字段：

```json
{
  "id": "prj_…",
  "name": "demo",
  "rootPath": "/Users/me/demo",
  "realPath": "/Users/me/demo",
  "settings": {
    "defaultModelProfileId": null,
    "defaultApprovalPolicyId": "standard",
    "instructions": "",
    "ignore": []
  },
  "gitDetected": true,
  "runningTerminals": 1,
  "sortOrder": 0,
  "createdAt": 1790000000000,
  "updatedAt": 1790000000000
}
```

`sortOrder` 为项目列表顺序，值越小越靠前；同一顺序值时按 `updatedAt` 倒序、`id` 倒序稳定排列。默认工作区固定返回在首位且 `sortOrder` 恒为 0，不参与 `PUT /api/projects/order`。

`runningTerminals` 为当前项目作用域内状态为 `RUNNING` 的终端数量，由终端表实时统计而非持久化；默认工作区统计 `project_id IS NULL` 的终端。列表、详情、创建、更新与排序响应均返回该字段。

`Session` 响应字段（详情额外带 `activeTurn`）：

```json
{
  "id": "ses_…",
  "projectId": "prj_…",
  "workspacePath": "/Users/me/demo",
  "title": "New session",
  "status": "active",
  "modelProfileId": null,
  "approvalPolicyId": "standard",
  "webSearchEnabled": false,
  "createdAt": 1790000000000,
  "updatedAt": 1790000000000,
  "lastActivityAt": 1790000000000,
  "activeTurn": {
    "id": "trn_…",
    "sessionId": "ses_…",
    "status": "QUEUED",
    "modelProfileId": null,
    "provider": null,
    "model": null,
    "input": { "text": "…" },
    "usage": null,
    "error": null,
    "terminalReason": null,
    "resumedFromTurnId": null,
    "createdAt": 1790000000000,
    "startedAt": null,
    "endedAt": null
  }
}
```

独立会话的 `workspacePath` 是 `dataDir/sessions/<sessionId>/workspace`，创建时为空目录；项目会话使用项目 `realPath`。列表只返回 `active` 会话。

`activeTurn.terminalReason`（M6-3）在终态给出结束原因（`normal / continued / budget / output_truncated / provider_error / error / cancelled / interrupted`）；进行中的 Turn 与迁移前的旧 Turn 为 `null`，读取方按 `normal` 处理。`continued` 表示上下文换页或显式预算分片结束，任务仍会继续。

`GET /api/sessions` 的每个列表项另含布尔值 `hasActiveTurn`。当该会话有 `QUEUED`、`PREPARING`、`RUNNING`、`WAITING_APPROVAL` 或 `CANCELLING` 的持久化 Turn 时为 `true`。

Turn 创建成功返回 `202`：

```json
{ "turnId": "trn_…", "status": "QUEUED", "sessionId": "ses_…" }
```

重复 `Idempotency-Key` 返回首次 Turn 的当前状态（不重复写事件）；同一会话已有活跃 Turn 时返回 `409 TURN_IN_PROGRESS`。

`GET /api/sessions/:id/events` 的响应为：

```json
{ "items": [ /* ServerEvent */ ], "nextSeq": 142, "hasMore": false }
```

`after` 缺省为 0；`nextSeq` 为本批最后一条事件的 `seq`，无事件时等于 `after`。内部事件 `tool.replay`（091）不出现在 `items`，但仍占用会话内 `seq`，因此相邻 `items` 的 `seq` 可能跳号；客户端按严格递增处理，不要求与上一条相差 1。

`GET /api/approvals/:id` 返回审批详情（不包含完整工具参数，只包含摘要与参数哈希）：

```json
{
  "id": "apv_…",
  "turnId": "trn_…",
  "toolCallId": "call_…",
  "toolName": "apply_patch",
  "risk": "L1",
  "status": "pending",
  "scope": { "summary": "patch README.md", "risk": "L1", "toolName": "apply_patch" },
  "paramsHash": "…64 hex…",
  "expiresAt": 1790000300000,
  "decidedAt": null,
  "decidedBy": null,
  "createdAt": 1790000000000
}
```

`POST /api/approvals/:id` 接受 `{ "decision": "approve" | "reject" }`；仅 `pending` 可决策，重复决策 / 超时返回 `409 APPROVAL_INVALID`。过期审批在读取或清理时置为 `expired`，默认拒绝。执行前必须用同一参数重新计算哈希并与 `paramsHash` 比较，不一致拒绝并审计。

`GET /api/input-requests/:id` 返回问答详情（121；问答与审批分离）：

```json
{
  "id": "inp_…",
  "sessionId": "ses_…",
  "turnId": "trn_…",
  "toolCallId": "call_…",
  "kind": "question",
  "status": "pending",
  "questions": [
    { "index": 0, "header": "包管理器", "question": "用哪个包管理器？", "options": [{ "label": "pnpm" }], "multiple": false }
  ],
  "answers": null,
  "expiresAt": 1790000300000,
  "resolvedAt": null,
  "resolvedBy": null,
  "createdAt": 1790000000000
}
```

`POST /api/input-requests/:id` 接受 `{ "action": "answer", "answers": [{ "questionIndex": 0, "selected": ["pnpm"], "other": "…" }] }` 或 `{ "action": "cancel" }`。`selected` 必须是该题 label 的子集；`multiple:false` 最多 1 项且不能与 `other` 同时出现；单题自由输入 trim 后 ≤ 2000 字符；缺失的题由服务端补 `{ questionIndex, selected: [] }`，答案总 JSON ≤ 32 KiB。第一次提交生效，相同答案重试幂等，不同答案返回 `409 INPUT_REQUEST_INVALID`，已过期返回 `410 INPUT_REQUEST_EXPIRED`；跨会话 / 不存在按 404，不泄露存在性。认证、Origin 与 CSRF 沿用现有守卫，`resolvedBy=clientSession.id`；读取时把过期 pending 置为 `expired` 并补写 `input.resolved`。

`GET /api/models` 返回不含密钥的模型 Profile：

```json
{
  "models": [
    {
      "id": "deepseek-default",
      "label": "DeepSeek Chat",
      "provider": "deepseek",
      "model": "deepseek-chat",
      "credentialProfileId": null,
      "credentialLabel": null,
      "endpoint": null,
      "capabilities": { "streaming": true, "toolCalls": true, "vision": false, "reasoning": false, "maxContextTokens": 128000 },
      "createdAt": 1790000000000
    }
  ]
}
```

凭据接口只返回元数据与掩码，`apiKey` 只写不读：

```json
{ "credentials": [{ "id": "cred_…", "provider": "deepseek", "label": "DeepSeek", "secretRef": "sec_…", "masked": "••••••", "createdAt": 1790000000000 }] }
```

凭据读取和写入响应增加 `presetId`、`revision`、`billing`。预设的 `billing` 表示用途（`usage` / `subscription` / `unknown`），实际扣费由平台决定。POST 接受 `{ presetId?, provider?, label, apiKey, endpoint?, contextWindow? }`，须指定预设或旧版的 provider。预设提供 GLM 的固定端点，请求中若同时提供端点或 provider，值必须与预设一致。兼容连接需提供经 HTTPS 公网校验的端点。

PATCH 接受 `{ revision?, label?, apiKey?, endpoint?, contextWindow? }`。换 Key 需要提交当前 revision，且不能同时改地址；版本冲突返回 `409 CONFLICT`。保留既有 `endpoint`、`contextWindow` 调用，已创建的 Turn 继续使用快照。删除仍保护旧模型档案引用。Key 明文只写，使用本地 Secret Store 加密。

百炼支持标准地域、业务空间、Coding Plan 和 Token Plan 预设。业务空间预设提交 `workspaceId`，地址由固定地域后缀构造。原生目录分页读取能力。候选目录连接返回 `candidatesOnly: true`，目录仅用于模型发现，实际调用由连接 Key 验证。交互套餐禁止从调度会话发送。

Kimi 开放平台与 Kimi Code 分别提供国内／国际预设，独立绑定 Key、目录与地址。Kimi Code 使用专属候选目录与交互式限制，发送真实 Larness 客户端标识。

MiniMax 标准与 M Plan 分别绑定预设，即使同地域使用相同地址。M Plan 的候选目录独立且只允许交互调用。流式业务错误映射为稳定错误。

OpenCode Go 使用 `opencode-go` 预设，目录走固定 Go 路径，由 Go 模型列表决定套餐候选。能力解析 Go 的 `limit`、`modalities` 和工具声明；推理地址与 `x-opencode-session` 由服务端生成。

连接测试使用 `POST /api/credentials/:id/test` 和 `{ model }`，需认证与 CSRF。向该连接发送有界的合成文本请求，成功返回 `{ ok: true }`，独立于目录同步结果。测试使用真实线路额度，失败只返回稳定错误。

### 会话截图

- `POST /api/sessions/:id/attachments` 接收 `{ mime, data }`，其中 data 为规范 Base64，返回 `201 { id }`。只接受 PNG/JPEG，每张最多 4 MiB、边长最多 8192、最多 2000 万像素，每会话最多 64 张。相同会话按内容去重。要求认证与 CSRF。
- `GET /api/sessions/:id/attachments/:attachmentId` 要求认证，按会话与附件 ID 精确查找并返回原始字节。响应禁用缓存和 MIME 嗅探。
- Turn 创建可带 `attachmentIds`（最多 8 个）。文本与附件至少有一项。后端检查当前连接的图片输入能力与会话归属。历史事件只保存附件 ID。普通后续 Turn 以文本标记此前附件，已发图片仍可在会话显示；同一 Turn 内的工具续步保留图片。

### 附件解析（088）

- `POST /api/sessions/:id/attachments` 扩展为 `{ filename, mime?, data }`，`data` 为规范 Base64；按魔数嗅探类型，返回 `201 { attachment }`。同会话同 SHA-256 去重。
- `GET /api/sessions/:id/attachments/:attachmentId` 返回原始字节，带 `Content-Disposition`、真实 MIME；禁用缓存与 MIME 嗅探。
- `GET /api/sessions/:id/attachments/:attachmentId/artifact` 返回有界 artifact 元数据与 markdown 预览；仅 `status=ready`。
- `GET /api/sessions/:id/attachments/:attachmentId/source` 返回原始 UTF-8 文本切片（`?line=` 1 起、`?maxChars=` ≤60000），响应 `{ attachment, view:"source", content, lineStart, lineEnd, totalLines, nextLine, truncated, warnings }`；仅文本类附件，二进制文档返回 `422 ATTACHMENT_VIEW_UNSUPPORTED`。
- `POST /api/sessions/:id/attachments/:attachmentId/transcribe` 对图片按 `ocr.mode` 执行本地 OCR 或显式视觉转写；成功返回 `{ attachment }`，能力不可用返回 `409 ATTACHMENT_VISION_UNAVAILABLE`。UI 在纯文本模型下发送图片前调用。
- `DELETE /api/sessions/:id/attachments/:attachmentId` 删除未被 Turn 引用的附件；已引用返回 `409 ATTACHMENT_IN_USE`。
- Turn 创建 `attachmentIds` 上限 8；文档不要求模型 `acceptsImages`；图片要求视觉透传或 ready 的 OCR/视觉 artifact。
- 新增 `attachment.status` WS 事件；`user.message` payload 增加 `attachments` 元数据并保留 `attachmentIds`。
- 错误码：`ATTACHMENT_TOO_LARGE`、`ATTACHMENT_UNSUPPORTED`、`ATTACHMENT_LIMIT`、`ATTACHMENT_SECRET_FILE`、`ATTACHMENT_VIEW_UNSUPPORTED`、`ATTACHMENT_PARSE_FAILED`、`ATTACHMENT_PARSE_TIMEOUT`、`ATTACHMENT_ENCRYPTED`、`ATTACHMENT_PDF_NO_TEXT`、`ATTACHMENT_VISION_UNAVAILABLE`、`ATTACHMENT_NOT_READY`、`ATTACHMENT_NOT_FOUND`、`ATTACHMENT_IN_USE`、`ATTACHMENT_STORAGE_FAILED`。
- 类型白名单（文档/图片/代码/配置/无扩展名 basename）与凭据拒绝由 `packages/shared/src/attachments.ts` 单一提供；SVG 只作 `text/plain`，凭据文件返回 `415 ATTACHMENT_SECRET_FILE`。

附件 DTO 与限额见 [088 spec §7](../../specs/088-document-attachments/spec.md#7-接口与契约变更)。

### 7.1 官方模型目录（M5-1，061 / ADR-053）

`GET /api/models/catalog` 返回所有可目录化凭据的分组缓存；`POST /api/models/catalog/refresh` 逐组刷新，失败只更新该组的 `stale` / `lastRefreshError`，不覆盖旧模型列表。两者都要求已认证会话，刷新还校验 CSRF；未认证不调用上游。

```json
{
  "provider": "glm",
  "credentialProfileId": "cred_…",
  "credentialLabel": "GLM Key",
  "syncedAt": 1790000000000,
  "stale": false,
  "lastRefreshError": null,
  "groups": [
    {
      "provider": "glm",
      "credentialProfileId": "cred_…",
      "credentialLabel": "GLM Key",
      "syncedAt": 1790000000000,
      "stale": false,
      "lastRefreshError": null,
      "models": [
        {
          "id": "glm-5.3",
          "label": "GLM-5.3",
          "contextWindow": 1000000,
          "thinking": {
            "supported": true,
            "mode": "mandatory-levels",
            "levels": [{ "id": "low", "label": "低" }, { "id": "medium", "label": "中" }, { "id": "high", "label": "高" }]
          },
          "default": false,
          "visible": true
        }
      ]
    }
  ]
}
```

`thinking.mode` 为 `levels`（关/低/中/高）、`toggle`（关/开）、`mandatory-levels`（只允许公布的档位）或 `variants`（直接使用 `levels`，关闭仅在明确列出时可用）；`contextWindow` 表示已知总窗口；未知时为 `null`。有独立最大输入值时可按保守预算运行。以 `agentSelectable` 判断 Agent 可选性。`thinking.reasoning` 表示平台是否明确支持推理，`thinking.supported` 表示是否有可选设置。可选的 `defaultLevel` 指向 `levels` 中的首选项。新目录的 `effort:*` ID 表示经校验的精确档位，随现有 Turn 配置保存，`effort:none` 表示明确关闭，`effort:default` 交由该线路使用默认设置。

- 从未成功同步时 `syncedAt: null`、`models: []`、`stale: true`；无凭据返回 `409 MODEL_CREDENTIAL_MISSING`。
- 模型可带 `capabilities`（`maxInputTokens`、`maxOutputTokens`、`inputModalities`、`outputModalities`、`tools`、`streaming`）和逐字段 `sources`（`upstream`、`directory`、`bundled`、`user`、`legacy`）。未提供的能力为未知；保留前版兼容连接的历史行为。
- 刷新可提交 `{ credentialProfileId?, includePublicDirectory? }`。显式请求公共目录时，无凭据读取固定的 Models.dev，仅按已登记预设和确切模型 ID 补充该连接已发现的模型字段。返回本次公共目录状态 `directoryStatus: synced | unavailable`；目录不可用保留上次已取得的数据。无账户目录的官方文档候选使用 `candidatesOnly` 标记。官方来源与逐线路边界见 [077 官方目录校准](../../specs/077-model-connections/official-catalog.md)。
- `PUT /api/models/catalog/overrides` 接收 `{ credentialProfileId, modelId, override }`，替换该模型的手动配置，并允许登记未发现的 ID。覆盖接受能力字段、`contextWindow` 和 `thinking: off | toggle | levels | mandatory-levels`。DELETE 接收同一标识对并移除覆盖。二者返回 `{ ok: true }`，经认证、CSRF 和审计。
- 每个模型带 `visible`（默认 `true`）；`PATCH /api/models/catalog/visibility` 保存用户筛选。隐藏全局默认模型会在同一事务清除默认设置，重新显示后需手动设为默认；已保存的会话选择仍可使用。
- 响应顶层 `defaultSelection` 为全局默认模型（`model / thinking / credentialProfileId`，未设置或已失效为 `null`）；隐藏的历史默认按未设置处理。将隐藏模型设为默认返回 `MODEL_UNSUPPORTED`。设置页只管理 Key、显示与默认。
- 目录响应不合规返回 `502 MODEL_CATALOG_INVALID`，不写入缓存；缓存按 `credential_profile_id` 隔离。
- 不返回密钥、上游原始错误正文或请求头。

Session / Turn 的模型选择：

- `model` 为目录中的模型 id；`thinking` 为 `off` / `low` / `medium` / `high`（旧 `default` 读取归一为 `medium`）。Provider 侧按 `low`→`low`、`medium`→`high`、`high`→`max` 发送。`PATCH /api/sessions/:id` 保存选择，`POST /api/sessions/:id/turns` 可覆盖本轮选择。
- `agentProfile` 为 `coding` / `plan`；`POST /api/sessions` 可显式指定，缺省 `coding`；`PATCH /api/sessions/:id` 可切换。会话级字段持久化，Turn 开始时按当前会话 Profile 装配工具集；旧客户端不传时使用默认。原 `service-ops` 会话由迁移 `0034` 归一为 `coding`，Service Ops 人类弹窗与 REST 保持不变。
- Turn 创建时快照 `provider`、`model`、`thinking`、预算（总窗口或保守窗口、最大输入／输出）与连接版本；运行中改选只影响下一 Turn。
- 模型不在目录内或档位不属于该模型时返回 `400 MODEL_UNSUPPORTED`，不创建 Turn，也不调用上游。
- 旧客户端传 `modelProfileId` 仍按快照兼容解析；档案已忽略或凭据缺失时失败关闭。`GET /api/models` 保留兼容但不再被 UI 使用。

每次模型请求的用量通过 `model.usage` 事件提供（见 [WS 事件](ws-events.md)）；`turn.completed.usage` 仍为整轮累计。

## 8. 资源接口（M2–M5 摘要）

| 方法 | 路径 | 里程碑 |
|---|---|---|
| GET / POST | `/api/terminals` | M2 |
| POST | `/api/terminals/:id/terminate` | M2 |
| POST | `/api/terminals/:id/resize` | M2 |
| POST | `/api/terminals/:id/lease` | M2 |
| GET | `/api/projects/:id/git/status` | M2 |
| GET | `/api/projects/:id/git/presence` | 115 只读仓库探测 `{ available, repository }`，供资源区决定是否显示分段 |
| GET | `/api/projects/:id/git/log` | 113 历史列表（含 `parents` / `refs`） |
| GET | `/api/projects/:id/git/commits/:hash` | 113 提交详情与项目内文件列表 |
| GET | `/api/projects/:id/git/commits/:hash/diff?path=&origPath=` | 113 单文件修订 patch |
| POST | `/api/projects/:id/git/actions` | M2 |
| GET | `/api/services` | M3 历史开发服务查询；083 起 `POST` 登记入口已移除 |
| GET | `/api/services/:id/logs?cursor=` | M3 引用终端日志 |
| POST | `/api/previews/resolve` | M3 为已授权的开发服务签发短期票据，见 [M3 技术契约](m3-preview.md) |
| GET | `/api/service-ops/status` | M4-3 正式运维可用性 |
| GET | `/api/service-ops/services` | 当前 PM2 服务观察列表和未关联服务，返回前对账 |
| GET | `/api/service-ops/services/:id` | M4-3 正式服务详情 |
| GET | `/api/service-ops/services/:id/deployments` | M4-3 发布历史 |
| GET | `/api/service-ops/services/:id/logs` | M4-3 受控 PM2 日志（≤1 MiB） |
| POST | `/api/service-ops/plans` | M4-3 从已验证产物生成计划 |
| POST | `/api/service-ops/authorizations` | M4-3 按会话策略申请运维授权（缺省 standard） |
| POST | `/api/service-ops/approvals/:id` | M4-3 人工审批 standard/strict 授权 |
| POST | `/api/service-ops/apply` | M4-3 消费授权并执行首次/替换发布 |
| POST | `/api/service-ops/services/:id/actions` | M4-3b 申请日常 start/stop/restart/recover 授权 |
| GET | `/api/service-ops/service-actions/:id` | M4-3b 日常动作授权状态 |
| POST | `/api/service-ops/service-actions/:id/decision` | M4-3b 人工批/拒日常动作 |
| POST | `/api/service-ops/service-actions/:id/execute` | M4-3b 消费授权并执行日常动作 |
| GET | `/api/resource-events?streamId=ops:<targetId>` | M4-3 正式服务事件重放 |
| WS `service-ops` | `{topic:"service-ops",resourceId:targetId,after}` | M4-3 实时正式服务状态/部署事件 |
| GET / POST | `/api/jobs` | M5 |

定时任务详见后文 M5-2。更新检查由 TUI 查询 npm registry，安装由用户运行 npm 命令。新增 REST 接口须同步本文件、Zod schema 与测试。

M4-1（2026-11-06）交付部署目标、构建、产物与计划的内部 manager/repository。M4-2 交付运维授权/审批 service 与独立表。M4-3（2026-11-06）交付上表 `/api/service-ops/` 路由与 `service-ops` 事件/WS；全部沿用现有 Cookie/Origin/CSRF 守卫，人工策略从 body `sessionId` 的 Session `approvalPolicyId` 读取，缺省 standard，客户端不能自报 autonomous；`dauth_`/`dapv_` 不能与开发工具 `apv_` 互认。未交付的服务动作（同版本 start/stop/restart）属 M4-3b，不能通过 apply/restart 绕过计划。

## 9. 速率与大小限制

| 项 | 限制 |
|---|---|
| JSON 请求体 | 1 MiB（文件上传单独限制） |
| M2 可编辑文件 | 完整 UTF-8 ≤ 512 KiB；超限 413，无分块编辑；M1 工具按原工具上限执行 |
| 命令输出 | 单次 ≤ 1 MiB，超出截断并附 `truncated: true` |
| 事件拉取 | `limit` ≤ 500 |
| WS 消息 | 单条 ≤ 512 KiB |

## 10. 兼容性

- `/api` 内的破坏性变更（字段删除 / 语义变化）必须写 ADR，并保留至少一个小版本的兼容期。
- 错误码是契约的一部分，不得复用为不同语义。
- 新增响应字段默认允许；客户端必须忽略未知字段。

## M2 资源实施契约入口

文件 / 命令 / PTY / Git 的接口、资源事件与回放、数据迁移、锁与错误码见 [m2-resources.md](m2-resources.md) 的实施章节，配套 [030 spec](../../specs/030-dev-resources/spec.md)。

## ADR-030 服务与资源生命周期补充（2026-11-02）

[资源视图契约](resource-views.md) 已按人类确认修订：关闭 / 最小化窗口只隐藏，主动关闭终端 Tab 经 terminate 结束资源；服务无资源 Tab。临时服务仅登记 Terminal 源执行并在退出时自动退登，持久服务由 PM2 管理，详情、预览 / 结果卡片与接口 / 事件 / 数据见 [services-preview.md](services-preview.md)。M2/M3 已交付，当前证据见 [M2 收尾](../../specs/030-dev-resources/closure.md) 与 [M3 收尾](../../specs/040-services-preview/closure.md)。

M2-1（2026-11-03）：文件与目录接口已落地；精确 scope、幂等、错误、锁与恢复语义见 [m2-resources §11](m2-resources.md#11-m2-1-实施契约2026-11-03)。本文件早期 M2 草案描述不代表后续 PTY / Git 接口已实现。


M2-1b（2026-11-03）：GET `/api/resource-events?streamId=&after=&limit=` 已落地，仅接受授权文件流，limit 默认 100 / 最大 500。返回 `{ items, currentSequence, resyncRequired }`；after 超前为 400，保留 30 天且不重置序号，缺口重取快照。文件 / 目录 GET 兼作手动刷新。完整恢复 / 背压语义见 [m2-resources §12](m2-resources.md#12-m2-1b-文件监听与事件恢复2026-11-03)。

M2-3（2026-11-03）：GET `/api/commands/:id`、GET `/api/commands/:id/output?after=&limit=`、POST `/api/commands/:id/cancel` 已接现有认证守卫及资源授权；没有通用 POST `/api/commands`。资源事件补拉现也接受 commandId。参数、幂等、停止确认、输出缺口与保留见 [m2-resources §14](m2-resources.md#14-m2-3-命令执行后端2026-11-03)；Agent 创建与 UI 留在 M2-3b。

M2-3b（2026-11-03）：run_command 仅由已授权的 Agent Turn 创建；未增加 POST `/api/commands`。真实命令卡片复用既有状态 / 输出 GET 与空对象 cancel（Cookie / Origin / CSRF）；取消单个命令与取消整个 Turn 分开。刷新 / 重连读状态和输出游标，不重复创建资源；截断 / 过期 / 缺口与停止未确认均显示当前真实状态。见 [资源契约 §15](m2-resources.md#15-m2-3b-agent-命令与执行卡片2026-11-03)。

M2-4（2026-11-03）：已实现 `/api/terminals` 列表 / 人工创建及 `/:id` 状态、output、lease、resize、terminate，全部沿既有 Cookie / Origin / CSRF 守卫；创建要求风险确认与 Idempotency-Key，输入连接 ID 由真实 WS 产生。新增 TERMINAL_LEASE_REQUIRED(409)，后端校验 generation / 连接 / scope，不以输入前端状态授权。终端进程与浏览器布局 / 输入租约独立；完整参数与失败 / 保留边界见 [资源契约 §16](m2-resources.md#16-m2-4-terminalmanager-与输入租约后端2026-11-03)。

### M2-9 终端改名（2026-11-04）

`POST /api/terminals/:id/rename`：已认证 + Origin / CSRF，body `{ title: string }`，返回新增 nullable title 的 Terminal DTO；1–80 字符、非空、无控制字符 / 已知秘密。失败使用 VALIDATION_ERROR / UNAUTHENTICATED / FORBIDDEN / RESOURCE_UNAVAILABLE，审计不记录标题正文。详见 m2-resources §23。

### M2-10 默认工作区（2026-11-04）

- GET `/api/workspaces/default/files`：同项目文件树的查询参数 / 响应；其他 workspace ID 返回 VALIDATION_ERROR。
- GET `/api/files?workspace=default&path=...`、PUT `/api/files` 的 scope `{ workspace: "default" }`：仅固定默认目录，不开放任意 dataDir 路径；鉴权、Origin / CSRF、相对路径 / 符号链接、秘密扫描、版本 / 幂等与审计沿用现有文件接口。
- POST `/api/sessions` 不提供 projectId 时，新会话共用默认目录；Session DTO 增加 workspaceKind（project/default/session），旧独立会话仍返回原 workspacePath。
- POST `/api/terminals` 支持默认 scope；默认会话别名归并为共享终端，workspaceSessionId=null。cwd 响应为实际绝对目录，执行入参仍相对授权根。详见 m2-resources §24。

## UI-F15 项目排序（2026-11-12）

`PUT /api/projects/order`，body `{ projectIds: string[] }`（1–1000 个唯一 ID，`prj_default` 禁止出现）。必须恰好覆盖当前全部登记项目（不含默认工作区），否则返回 `CONFLICT`（项目列表已被其他客户端改变，客户端应刷新后重试）。请求需已认证、Origin / CSRF 校验；成功在一个事务内把数组下标写入 `projects.sort_order` 并审计 `project.reordered`，返回 `{ projects: Project[] }`（登记项目，已按新顺序）。重复 ID 返回 `VALIDATION_ERROR`，包含默认工作区返回 `FORBIDDEN`，未认证返回 `UNAUTHENTICATED`。相同顺序为幂等无操作，不新增审计。

## M2-13 默认系统项目
GET /api/projects 在列表首位返回固定系统项目 `{ id: "prj_default", kind: "default", name: "默认工作区", rootPath, realPath, ... }`；kind 为可选新增字段，普通登记项目沿用原结构。GET /api/projects/prj_default 可读固定描述；系统元数据时间 createdAt / updatedAt 为 0，表示内建资源而非用户登记时间。PATCH 合法名称 / settings 或 DELETE 该 ID 返回 FORBIDDEN（403）并审计；无认证仍 401，非法请求仍按 schema 拒绝。目录和内容不删除、不只读；不能将默认目录重复登记为普通项目（409）。
POST /api/sessions 的 projectId=prj_default 归一为现有默认会话域（DTO projectId=null、workspaceKind=default）。文件 projectId=prj_default 是 workspace:default 的 HTTP scope 别名；终端 create scope 及 list projectId 同样归一为默认域，返回原 null 归属 / ID。文件事件 / WS 订阅仍使用 workspace:default，不创建新的事件流、窗口分组或租约。历史独立会话不归入默认项目，无数据库迁移。

## M2-25 完全自主策略（ADR-040）
现有 Session PATCH approvalPolicyId 与 Turn executionContext.policy 枚举增加 autonomous；新 Turn 持久化选择时的快照，运行中更改只影响下一轮。明确选择该策略时已登记 Agent 工具 L0–L3 均无需人工逐次审批，执行仍校验参数、客户端/资源范围、锁/fencing/幂等/预算/取消/租约/秘密保护，仍有审计与持久事件。其他策略与人工 Git 资源审批保持。客户端选择前风险弹窗确认，取消不更改，危险色盾牌持续可见；这不是沙箱，不扩大工具能力或授权管理接口。未鉴权/非法枚举拒绝，无 DB列/迁移/新 REST路径。

## M2-27 Git 单文件恢复与取消暂存（ADR-041）
现有 Git resource-action 接口新增 `{ action: "unstage", paths: string[] }`（1–200条精确路径）及 `{ action: "discard", path: string, confirmed: true }`（单文件）。动作仍按 L1 复用已鉴权/CSRF 的创建和执行、项目锁、快照重验、过期、审计与幂等，无新增路径/DB列/依赖，不注册新 Agent 工具。
unstage仅恢复选定index到HEAD；无HEAD使用仅index移除，工作区不变；重命名同时恢复原路径index。discard仅处理未暂存变更，tracked从index恢复工作区，已暂存内容保留；untracked经确认后仅删除指定普通文件，不递归、不含忽略文件、不清理全仓。冲突、目录、symlink/非普通文件及越界拒绝。Git以字面pathspec执行，通配符不扩张。
discard动作创建时和执行锁前/锁后读取目标内容哈希，发现后续内容或状态变化拒绝覆盖；外部进程仍不受项目锁隔离，不宣称OS原子性。untracked枚举使用--untracked-files=all，文件逐条呈现而非目录清理。UI放弃按钮先显示路径与丢失/删除后果，取消不创建写动作，确认后才调用；取消暂存无丢弃确认，因为它保留磁盘内容。编辑器内存草稿不自动删除，监听/版本冲突继续保护。

## ADR-042：M3/M4与自主部署（2026-11-05，草案阶段划分）
M3 开发登记、查询、终端日志和隔离预览沿用 [开发契约](services-preview.md)。M4 正式运维和部署按 [ADR-048](../adr/ADR-048-service-domain-separation.md) 使用独立命名空间、ID、动作和授权，详细后缀和 schema 由对应任务冻结。autonomous 对已授权的运维 Agent 动作免人工停等，后端继续验证计划、产物、目标、策略快照与授权。标准/严格按风险询问，只读拒绝写入。见 [部署契约](deployment.md)。

## M3 早期技术候选（历史）
服务登记由后端产生执行身份，人工沿resource-actions准备/决策/execute、Agent沿Turn策略调用共同核心；当前Git路由不代表已通用。预览解析候选改POST，不交凭据给模型/事件/URL；新字段/错误码与失败边界见[m3-preview](m3-preview.md)。

## ADR-050 命令行部署接入（2026-11-07）

Agent 经普通会话 Turn 调用通用命令工具。服务专用 agent-turns 路由已撤回，返回 404。GET 服务列表返回 `{items,unassociated}`，服务 DTO 增加 pm2Name/projectName/source，详情和日志使用原 targetId。旧发布/授权/apply 路由保留兼容；当前执行与关联约定见 [部署契约](deployment.md)。

### M4-R1 人工服务控制

`POST /api/service-ops/services/:id/control`，严格 body `{action: "start" | "stop" | "restart", expectedPm2Name: string(1..256), requestKey: string(1..256), confirmed: true}`，返回实际观察的 `ServiceOpsServiceDto`。认证 Cookie、同源与 CSRF 必需。此为人类显式操作，独立于当前聊天策略，无新 Agent 工具。

服务须属于已登记项目、精确匹配 expectedPm2Name 与 namespace=larness。项目→服务锁含心跳/fencing，操作前复核活动客户端，拒绝并发写。仅恢复/停止/重启 PM2 中已有应用，保留配置与环境，不重建已删除服务。操作后验证实际状态和配置身份，启动仅表示进程 online，健康标为未核验。持久 intent 后执行，成功结果与事件/审计事务提交；相同客户端和 requestKey 幂等，不重复重启，同键异参/未确认结果返回 DEPLOY_CONFLICT。超时或失败返回 DEPLOY_UNAVAILABLE，刷新核验后人工决定，不自动重试。NOT_FOUND、RESOURCE_LOCKED、UNAUTHENTICATED 等沿用稳定码。

### M4-R2 实例与日志纠错

GET `/api/service-ops/services` 增加 `pm2Home: string`（schema 可选以兼容旧响应），供终端查询相同实例。人工 control 前端通过现有 apiFetch `{method:"POST",csrf:true,body:对象}` 传输，禁止预先序列化 body。

GET `/:id/logs` 继续不接受客户端文件路径。按 ADR-052，精确 PM2 登记日志可位于所属登记项目，前提是唯一应用/完整名称/namespace/项目身份和 canonical 边界一致，普通文件、O_NOFOLLOW 与文件身份复核，原限额/脱敏不变。未知身份/其他项目/越界/symlink 拒绝；历史项目路径不能授予权限。

### M4-R4 当前服务列表

`GET /api/service-ops/services` 的 `items` 排除可靠 PM2 对账确认已不存在的应用。已停止但仍登记在 PM2 的应用保留。失联或身份冲突不推断删除，沿用上次确认存在性。原目标 ID 的详情/历史仍可查询，重新部署同名应用恢复原关联；响应 schema 不变。

## M5-2 定时任务（2026-11-07）

已认证 + CSRF 的 `/api/jobs` 接口；时间均为 Unix 毫秒。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/jobs` | 任务列表（不含脚本源码） |
| GET | `/api/jobs/summary` | `{total, enabled, running, failedLast24h}` |
| POST | `/api/jobs` | 创建任务 |
| GET | `/api/jobs/:id` | 详情（脚本任务含源码） |
| PATCH | `/api/jobs/:id` | 修改名称、计划、启停、超时、策略等 |
| DELETE | `/api/jobs/:id` | 归档并取消运行中的运行；历史保留 |
| POST | `/api/jobs/:id/run` | 立即执行；运行中返回 `CONFLICT` |
| GET | `/api/jobs/:id/runs` | 运行历史（`limit` / `cursor`） |
| GET | `/api/job-runs/:id` | 运行详情（脱敏输出 / 会话链接） |
| POST | `/api/job-runs/:id/cancel` | 取消运行中的运行 |

创建 / 修改 body 使用严格 Zod schema：

```ts
type JobInput = {
  name: string;                    // 1–80，非空
  projectId: string | null;        // null = 默认工作区
  kind: "script" | "agent";
  schedule:
    | { type: "cron"; expression: string; timezone: string }   // 5 字段，最短 1 分钟
    | { type: "interval"; seconds: number; timezone: string };  // 60–604800
  enabled: boolean;
  timeoutSeconds: number;          // 60–3600，默认 600
  missedPolicy: "skip" | "run_once";
  script?: { source: string };     // kind=script；≤64 KiB
  agent?: {                         // kind=agent
    prompt: string;                 // ≤10 KiB
    model?: string | null;
    credentialProfileId?: string | null;
    thinking?: string | null;
    approvalPolicy: "readonly" | "autonomous";
  };
};
```

- 任务 DTO 的 `projectId=null` 表示默认工作区；列表返回 `nextRunAt` / `lastRunAt` / `lastStatus`，不返回 `script.source` 或 `agent.prompt`。
- 运行 DTO：`{id, jobId, trigger, status, scheduledFor, startedAt, endedAt, durationMs, exitCode, sessionId, turnId, output, errorCode, errorMessage}`；`output` 已限长 / 脱敏。
- 限额：最多 100 个任务；手动触发 10 秒限流，超出 `RATE_LIMITED`。运行中的手动触发返回 `CONFLICT`。
- 错误沿用稳定码：`VALIDATION_ERROR` / `UNAUTHENTICATED` / `FORBIDDEN` / `CSRF_INVALID` / `NOT_FOUND` / `CONFLICT` / `RATE_LIMITED`。运行内部 `errorCode` 可为 `JOB_SCRIPT_FAILED` / `JOB_TIMEOUT` / `JOB_RUN_CANCELLED` / `JOB_AGENT_FAILED` / `JOB_INTERRUPTED` / `JOB_OVERLAP`，不作为 REST 错误码。
- 任务定义不接受秘密；Agent 只存 `credentialProfileId`。增删改、立即执行、取消、启停写审计，审计不含提示词 / 脚本 / 输出正文。

### FR-2 文件快速打开

`GET /api/{projects|sessions|workspaces}/:id/files/search?q=`，工作区只接受 `default`。需认证，复用目录列表的授权根、忽略策略、保护目录和凭据检测。q 去首尾空白后长度 1–128，正反斜杠按统一相对路径匹配；未知参数拒绝。

返回 `{ items: [{ path, name }], partial }`，路径均为当前根内相对路径。只扫描常规文件和目录，不追踪软链接，不打开文件正文。每次最多检查 10,000 个目录项、25 层（包括根层）、扫描约 2 秒时停止调度，最多返回 60 项。因预算、不可读后代或结果数量截断时 `partial=true`。根不可用返回原有文件错误。返回前重验认证与范围，结果项执行路径凭据检查。此接口不授予打开文件权限，打开仍调用已有文件读取接口。

### FR-3 单项文件操作

`POST /api/files/actions` 需认证、Origin、CSRF 和 `Idempotency-Key`。请求含 `scope` 及 `action`，`createFile|createDirectory` 携带 `path`，`move` 携带 `path`、`destination`、`expectedVersion`。路径均为同范围内相对路径，结果为 `{ path, realPath, previousPath?, previousRealPath? }`。重名返回 CONFLICT，源版本变化返回 VERSION_CONFLICT。只允许常规可读文本文件移动，现有 512 KiB 上限、路径防护和敏感内容校验适用；同卷硬链接独占目标名后删除来源，平台或文件系统不支持时明确失败。跨卷和当前磁盘视为同名的大小写变化按失败处理。目标必须符合文件树的忽略规则。

共同根锁和持久操作意图涵盖磁盘写入。完成事务写入事件、结果及审计，移动发原路径删除和新路径创建。若结果不确定则保留待对账操作与写入屏障。启动仅核对实际状态并补记可验证结果；保留不确定的源与目标，禁止用回滚覆盖用户文件。无数据迁移。

### FR-10 单文件删除

目录列表的常规文件可携带 `entryVersion`，它绑定设备号、inode、大小、mtime 与 ctime，目录保持原形状。删除请求通过既有 `POST /api/files/actions` 提交 `{ scope, path, action: "deleteFile", confirmed: true, expectedVersion }`，其中 `expectedVersion` 来自对应条目。仅允许常规文件，版本不符返回 VERSION_CONFLICT，目录和符号链接拒绝。此操作永久移除该路径的目录项，响应沿用文件动作结果。提交事务清除版本缓存、持久化 `file.changed` 删除事件和审计后广播。重启时，来源不存在则补记删除，原条目未变则标失败，其他情况保留待对账。应用锁仅协调受管写入，外部进程仍可在最后一次检查后改变路径。

### FR-13 目录递归删除

目录列表的目录也携带 `entryVersion`。`POST /api/files/actions` 使用 `action: "deleteDirectory"`、`confirmed: true`、`scope`、`path` 和目录的 `expectedVersion`。版本绑定选中目录条目及其直接目录项的元数据变化。确认覆盖整棵子树的当前内容。拒绝根目录、受保护运行数据及其祖先、路径链接和普通文件。递归包含隐藏和忽略项，子链接仅删链接。共享锁、不确定结果的写屏障、幂等、审计与持久目录删除通知沿用 FR-10。递归写入可能部分完成，失败后从磁盘刷新，存在不确定结果时保留屏障并等待对账，重启不继续递归。

### FR-14 目录重命名与移动

`POST /api/files/actions` 新增 `moveDirectory`，使用与文件移动相同的字段，其中 `expectedVersion` 为目录条目版本。返回原路径与新路径，记录原路径删除和新路径创建事件。共同根锁内复查源版本、目标缺失、同一 scope、受保护路径及目标祖先，有效时使用原生同卷 rename。外部程序仍可能在最后一次目标检查后竞争路径。重启按源与目标的目录身份对账。

### GX-1 人工 Git 推拉

`POST /api/projects/:id/git/remote-actions` 提交一次人工 `pull` 或 `push`，绑定 Git 状态快照和客户端请求标识。鉴权、幂等、返回状态及兼容规则见 [M2 资源契约](m2-resources.md#gx-1-人工一键-git-推拉adr-066)。

### GX-2 Git 目录批量暂存

现有 `POST /api/projects/:id/git/actions` 增加 `stageFiles`、`unstageFiles`，传精确 `paths` 与 `expectedSnapshot`。见 [M2 Git 批量契约](m2-resources.md#gx-2-目录行-git-批量动作)。

### K-6 后台进程 API

082 K-6 新增 `GET /api/processes?projectId=|sessionId=`、`GET /api/processes/:id`、`GET /api/processes/:id/output?after=&limit=`、`POST /api/processes/:id/stop`。全部经过现有认证守卫；stop 同样受 Origin / CSRF 保护。进程 ID 为 `prc_` 前缀，DTO 含 projectId、sessionId、name、status、executable、cwd、pid、exitCode、reasonCode、startedAt、endedAt、port、healthPath、previewEligible、outputCursor、truncated。输出按游标分页，`resyncRequired` 表示旧块已淘汰；REST 不返回原始环境或秘密。`start_process` 仍只由 Agent Turn 创建，不开放通用 POST 创建入口。

083：项目服务窗口直接使用该 API 作为唯一数据源；列表只返回 `STARTING / RUNNING / STOPPING`，结束或失败的任务不再显示（按 ID 读取详情仍可用）；`previewEligible=true` 仅表示 RUNNING 且声明了 port。`POST /api/previews/resolve` 对进程目标接受 `processId` + `projectId`（两者同时必填），点击预览时才校验进程属于该项目、存活且端口监听；不再需要 `register_temporary_service`。

### K-7 命名服务 API

082 K-7 新增的 `/api/process-services` 已在 083 移除；项目服务改由 `/api/processes?projectId=` 提供，预览按进程 ID 按需生成。


## 086 项目记忆与用户偏好（2026-11-20）

认证、Origin 与 CSRF 规则同现有 API。项目记忆只属于已登记项目；默认工作区 `prj_default` 没有项目记忆，返回 `MEMORY_SCOPE_FORBIDDEN`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/projects/:id/memories` | `status`（默认 `active`）、`kind`、`q`、`limit`、`offset`；返回 `{ items, total, budget }` |
| GET | `/api/projects/:id/memories/budget` | 返回 active/total 字节、active/review/evicted 计数与上限 |
| POST | `/api/projects/:id/memories` | 用户创建，body `{ kind, key, title, body, expiresAt? }`；201；key 已 active 返回 `MEMORY_KEY_TAKEN` |
| PATCH | `/api/projects/:id/memories/:memoryId` | 编辑 `title/body/expiresAt/pinned`；`status` 只允许 review → active/rejected；需 `expectedUpdatedAt` |
| DELETE | `/api/projects/:id/memories/:memoryId` | 忘记并写抑制项；query 需 `expectedUpdatedAt` |
| POST | `/api/projects/:id/memories/:memoryId/restore` | 恢复 7 天内被淘汰的条目 |
| GET | `/api/memories/global` | 全局偏好列表；只返回 `preference` |
| GET | `/api/memories/global/budget` | 全局预算 |
| POST | `/api/memories/global` | 用户创建全局偏好 |
| PATCH | `/api/memories/global/:memoryId` | 编辑/固定/接受 review |
| DELETE | `/api/memories/global/:memoryId` | 忘记并写抑制项 |
| POST | `/api/memories/global/:memoryId/restore` | 恢复淘汰项 |

- 列表项包含 `id, scope, projectId, kind, key, title, body, status, confidence, evidenceKind, sourceTurnId, sourceEventSeq, createdBy, useCount, lastUsedAt, lastConfirmedAt, correctionCount, pinned, bytes, verifiedAt, expiresAt, createdAt, updatedAt, stale, revisionCount`。
- 所有写操作需认证、Origin 与 `x-csrf-token`；PATCH/DELETE 使用 `expectedUpdatedAt`，不匹配返回 `VERSION_CONFLICT`。
- 记忆关闭时读写返回 `MEMORY_DISABLED`；秘密内容返回 `MEMORY_SECRET_REJECTED`，错误详情不回显正文。
- 审计动作：`memory.learned/updated/reviewed/forgotten/evicted/restored/purged`；日志与审计只记录 id、scope、kind、状态与字节数，不记录正文。

## 110 新会话默认审批策略（2026-11-27）

`projects.settings.defaultApprovalPolicyId`（`standard | strict | readonly | autonomous`，缺省 `standard`）记录该作用域最后一次由用户修改的审批策略，仅用于之后的新会话。默认工作区没有项目行，默认值存于实例元数据（键 `default_workspace.approval_policy`），并通过 `GET /api/projects/prj_default` 的 `settings.defaultApprovalPolicyId` 返回。

- `PATCH /api/sessions/:id` 的 `approvalPolicyId` 与当前值不同时，在同一事务更新所属项目/默认工作区的默认值；只改该会话与作用域默认，不批量改写历史会话。
- `POST /api/sessions` 不提供显式策略参数；创建时按目标项目/默认工作区解析默认值。非法或损坏的设置按 `standard` 失败关闭。
- 项目设置 PATCH 仍可局部合并该字段；默认项目不可写，写入返回 `FORBIDDEN`。
- 无新 REST 路径、DB 列或迁移。

## 129 原字节文件传输（2026-12-02）

编辑器协议（`GET|PUT /api/files`）仍然只接受 ≤512 KiB 的 UTF-8 文本；二进制与更大的文件走独立原字节接口。

- `GET /api/files/raw?projectId=&path=`（或 `sessionId` / `workspace=default`）：返回常规文件的原始字节，`Content-Type: application/octet-stream`、`Content-Length`、`Content-Disposition: attachment; filename*=UTF-8''…`、`X-Content-Type-Options: nosniff`、`X-Larness-File-Version`。全局 API 钩子统一加 `Cache-Control: no-store`。目录返回 `VALIDATION_ERROR`，符号链接与保护目录沿用 `PATH_OUTSIDE_PROJECT` / `FORBIDDEN`，超过 64 MiB 返回 `PAYLOAD_TOO_LARGE`。
- `PUT /api/files/raw?…&path=<目标文件>`：请求体为 `application/octet-stream` 原始字节，必须带 `Idempotency-Key`；需认证、Origin 与 CSRF。上限 25 MiB（含 body 解析）。父目录必须已存在且为目录；文件名沿用服务端校验（拒绝 `.`、`..`、分隔符、控制字符与 Windows 保留名）。
- 覆盖默认拒绝：目标存在且没有 `If-Match` 返回 `CONFLICT`，`details.currentVersion`（sha256）与 `details.size` 指向当前内容；`If-Match` 不匹配返回 `VERSION_CONFLICT`。两者都不写盘。
- 成功返回 `{ path, realPath, version, size, created, previousVersion? }`；写入在共同根写锁内完成，持久化 `resource_operations`（kind `file.upload`）、`file.changed` 事件（`created | modified`，只含路径与版本）与审计 `file.uploaded`；失败写 `file.write.failed`，结果不确定时保留 `RECONCILIATION_REQUIRED` 与写屏障。
- 凭据扫描：只对 ≤1 MiB 且为 UTF-8、无 NUL 的正文执行；二进制跳过。路径始终参与扫描。命中返回 `FILE_NOT_EDITABLE` 且不回显正文。
- 客户端：文件行菜单「下载文件」、目录行菜单「上传文件…」、`⌘V` / `Ctrl+V` 与 HTML5 拖拽（目录行 = 该目录，文件行 = 其父目录，空白 = 工作区根目录）。传输记录只存在内存，不写数据库与窗口布局。
