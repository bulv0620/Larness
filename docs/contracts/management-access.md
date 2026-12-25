# 151 管理面访问契约

> 151 本页契约在 0.8.0 落地；[152 反代入口契约](reverse-proxy.md)已实现并替换本页同机限定与受影响的地址处理（只配 `server.host` / `server.port`，同机 / 跨主机 / 容器共享入口与来源规则，异机转发按实际 socket 对端共享限流），未提及的权限与错误路径继续沿用本页。原同机规则保留在本页末尾历史说明与 ADR-082 / ADR-083。

[151](../../specs/151-access-config/spec.md) 的实现契约（ACC-1～ACC-16 已落地）。配置按 [ADR-082](../adr/ADR-082-management-access.md)，认证与域名按 [ADR-083](../adr/ADR-083-domain-passkeys.md)。首轮候选及旧版分项契约中的临时访问、单外部来源、兑换即绑定均由本页替代。工作 Agent 随实现更新各分项契约，不保留旧客户端路径。

## 配置输入与展示

| 输入 | 行为 |
|---|---|
| 未提供文件或省略可默认字段 | 默认 127.0.0.1 和 3210。version 缺省为 1，其余分区使用原默认。允许只有 server.host、server.port 的完整文件 |
| 新初始化 | 新文件只写两项访问配置，不生成 publicUrl、trustedProxies、auth、webauthn。其他功能配置按原约定保留。会话默认绝对期限 720 分钟、空闲 30 分钟，RP 名称 Larness |
| 显式值 | 端口为 1–65535 整数；向导提供 127.0.0.1 和 0.0.0.0，其他地址沿用监听层合法性校验。未知键、错误类型、无效值、未知版本不得被默认值吞掉 |
| 旧文件 | 移除 server.publicUrl、server.trustedProxies、auth、webauthn。出现任一旧键时拒绝启动，一次报告移除项路径和两项配置示例。不得打印值或自动覆盖文件。非访问项契约不变 |
| 环境 | 仅 LARNESS_HOST、LARNESS_PORT 覆盖访问配置，不落盘。移除 LARNESS_PUBLIC_URL，设置该变量也不能指定或改变可信来源 |
| 传输 | 公网 HTTP 拒绝，私网 HTTP 和回环 IP 均不能登录。无降低要求的配置开关 |

向导不问域名。启动输出、TUI、status 和 doctor 区分监听地址、localhost 地址以及已登记来源的启用状态，未登记时不虚构域名。新格式初始化保留本机确认、原子写入、init_pending 崩溃恢复和环境隔离。旧版未完成的初始化提示用原版本完成恢复。

## 浏览器入口

以标准 URL 规范化协议、主机与有效端口。默认端口省略，非默认端口保留。Host 与实际入口匹配，写操作及 WS/HMR 必须有一致的 Origin。正常导航与无 Origin 的合法 GET 仍检查目标与原路由授权。不反射来源，不开放通配 CORS。入口授权和业务授权分别校验。

| 入口 | 准入与认证 |
|---|---|
| 本机 localhost | 真实回环直连且监听端口匹配。独立支持注册与登录。端口变化后按新来源验证，RP 仍为 localhost |
| 回环 IP | 仅提供公开提示，指向当前监听端口的 localhost，不携带授权材料 |
| 私网 HTTP | 非回环监听、直连对端和本机目标均为 RFC 1918 IPv4、目标与 Host 及端口匹配且无转发时仅展示 HTTPS 提示。其他远程 HTTP 拒绝 |
| HTTPS 反代 | 同机、跨主机与容器反代共用入口规则（152）：真实 socket 信息有效，保留外部非 IP、非 localhost 域名 Host，单值 `X-Forwarded-Proto: https`，Host 推导的规范来源与可选 `X-Forwarded-Host` / `X-Forwarded-Port` / `Forwarded` 一致；缺失、重复、链式、矛盾或畸形头拒绝。代理 IP / 网段 / 转发头不产生身份或回环权限；异机按实际 socket 对端共享按地址限流，同机回环代理可使用受控代理的客户端地址。外部端口可不同于监听端口。IP 不进入注册流程。本机专用权限仅对 `localhost` 直连开放 |
| 未登记 HTTPS 域名 | 仅公开页面壳、最小 bootstrap 和限流注册流程。明确批准并完成注册前，无登录、业务、会话、WS 或 HMR 权限 |
| 已启用 HTTPS 来源 | 可与 localhost 和其他已启用来源并存。每次校验完整来源。项目目录浏览按 [ADR-086](../adr/ADR-086-authenticated-directory-browsing.md) 在有效 Passkey 会话内开放。同名不同端口共享 RP 范围，但新端口必须单独经本机批准，不能凭相同 RP 自动信任 |
| 已停用或待本机恢复 | 不发申请、挑战或会话，不能按新域名重新注册绕过停用。只提示联系本机操作者，不公开状态细节 |

反代示例须先说明端口隔离（默认回环；跨主机 / 容器在开放非回环监听前用防火墙 / 安全组 / 隔离网络限制后端端口仅允许预定代理与本机访问，容器不发布后端端口，Larness 不验证隔离）；再说明 TLS 终止、保留 Host、覆盖或清除转发头、转发 WS 和限制后端直连。禁止从任意 Host、首个请求或转发头自动建立信任。预览、项目权限、静态文件边界保持不变。

## 注册和登录

1. [REST](rest-api.md) 不增加公开路径。已初始化可认证入口的 /api/bootstrap 返回当前规范 passkeyOrigin，passkeyEnabled 和 pairingEnabled 为真。passkeyRegistered 仅表示本实例当前 RP 存在有效凭据及未撤销关联记录，不取决于客户端。候选域名只开启 pairingEnabled。未初始化、IP 或停用入口三项均假。禁用时 passkeyOrigin 不暴露其他来源。公开响应不含数量、其他入口、标签或凭据 ID。
2. 只在点击「注册 Passkey」后 POST /api/pairing/requests。沿用短编号、申请 ID、内存轮询凭据和限流。短编号只供比对。服务端记录规范来源、类别、该来源版本和期限，不信任客户端传入的入口。申请 10 分钟过期。轮询不再返回授权模式或配对码。
3. [IPC](ipc.md) 保留 pairing.list、pairing.approve 和 pairing.deny。移除 trustAvailable、currentExternalOrigin 和 decision 二选一。列表给出申请信息、完整 clientOrigin、accessKind（localhost、https、https-candidate）、bindingRevision。[TUI](tui.md) 核对来源和短编号，仅提供「允许注册」「拒绝」，确认默认取消，首次登记说明将新增来源。approve 传 requestId 与必填 accessConfirmation（origin、accessKind、bindingRevision），服务端核对当前状态并仅向本机返回 code、expiresAt。拒绝、过期或离线不能绕过审批。初始化 init.apply 的访问参数仍只有 host、port。
4. 用户手输配对码。POST /api/pairing/redeem 校验原申请、原浏览器持有的轮询凭据（x-pairing-token）、准确 Origin、版本、次数和期限。配对码只在本机显示，5 分钟有效，最多 5 次尝试，申请到期同样失效。原子消费后只返回 passkey_required 和 5 分钟的 HttpOnly enrollment Cookie。无临时会话，未启用候选域名。旧 allow_once / trust 决策输入拒绝。
5. /api/webauthn/registration/* 按 enrollment 限定来源、版本和申请。候选只可在此范围注册。验证成功后在同一事务内复核权限、单次消费、登记凭据与关联记录、按需启用来源、完成申请、创建 passkey 会话并审计。提交成功才下发会话。失败不改变已有来源；过期后重新申请，重试使用新挑战。
6. /api/webauthn/authentication/* 在有效来源上直接登录，不调用配对或 TUI。只在 WebAuthn 验证成功后签发当前浏览器的独立 passkey 会话。无 once、刷新令牌或持久设备令牌。登录取消、不可用或被撤销不自动转注册。退出只影响当前会话。TUI 撤销凭据关联的设备记录时，所有使用该凭据的浏览器会话与连接失效。

## Passkey 归属和名称

- RP ID 为当前规范 hostname，域名取小写 ASCII 形式，不含协议和端口，不提升到父域。按 [WebAuthn](https://www.w3.org/TR/webauthn-3/) 精确验证预期 Origin、RP ID、挑战、用户验证和凭据状态。保留 residentKey 与 userVerification 必需、attestation 为 none。登录 allowCredentials 为空，注册 excludeCredentials 只取本实例当前 RP 的有效项。不得把设备标签、浏览器、客户端给出的主机名或短码当授权依据。
- 沿用 146 的 user.id 原字节、机器名 slug 回退规则、实例短码和 rp.name=Larness。新 user.name 示例为 `agent.example.test · mac-mini · 3f9c`，user.displayName 为 `Larness · agent.example.test · Mac-mini · 3f9c`。localhost 同样显示。两个字段各不超过 64 个 UTF-8 字节，按完整字符优先缩短机器名，保留实例短码。超长域名中间省略并带完整域名的稳定摘要短标记，避免相同前缀无法辨认。标记只供显示，旧凭据不改名。
- 不要求密码管理器同步，不上传或下发私钥。相同 RP 下不同实例仍按各自登记的凭据验证，跨实例选择错误应可重试。

## 本机管理凭据和登录会话

两个页面只使用本机受保护的 [IPC](ipc.md)，不增加 Web 管理端点。沿用每次注册创建一条内部注册记录的方式，物理机器和浏览器名称都不能作为操作目标。

- **撤销 Passkey**。每枚凭据一行。复用 devices.list / devices.revoke 时，服务端须在事务中确认所选注册记录与目标凭据唯一对应。现有 devices.revoke 按 deviceId 批量处理，只改 UI 名称可能误撤其他凭据。若关联缺失或有歧义，拒绝并给出可诊断提示。确认页列出域名、凭据标识及当前受影响的有效会话数。提交时按实际关联统一撤销，保留所有未撤销历史行（含空闲 / 绝对过期 / 旧 `once`）的撤销失效处理并覆盖确认期间新增的关联会话；结果与成功审计的 `revokedSessions` 只统计事务提交时实际结束的有效 passkey 会话，不把过期、旧 `once` 或已撤销行计入。已撤销记录只读。
- **踢出此会话**。复用 sessions.list / sessions.revoke，按浏览器会话行 ID 操作。列表默认展示当前可通过认证的会话，与概览采用一致的绝对期限、空闲期限、来源及撤销判定。计数按会话行。已过期或已结束的目标不可重复操作。禁止按 deviceId、域名、UA 或列表位置批量踢出。
- 两类操作均需核对目标、事务写入及脱敏审计。成功提交后立即拒绝受影响的 REST 与新握手，1 秒内关闭对应 WS 和 HMR。失败回滚时不误断连接。其他有效会话保持可用。刷新两页和概览时计数一致。分别验证同一会话的多标签页与同一凭据的多浏览器。
- 标识使用本机内部记录的短标记，冲突时扩展，写操作使用完整稳定记录 ID。短标记由 IPC 按全部内部凭据记录集合（包含已撤销凭据）统一计算并返回，Passkey 页与会话页对同一凭据显示相同标识，不按当前有效会话子集重新缩短；同前缀凭据中仅一枚持有有效会话时仍能唯一对应。禁止展示或记录原始 WebAuthn credential ID、令牌、Cookie、密钥和配对材料。浏览器与系统仅作识别提示，来自实际登录记录，过滤控制字符，缺失时显示未知。不得把注册时使用的浏览器当作之后每次登录的浏览器。

## 本机域名管理与失效

[IPC](ipc.md) 新增本机受保护的 access.list 和 access.setEnabled。列表返回外部来源的 origin、enabled、bindingRevision；写入只接受已登记记录的完整 origin、期望 bindingRevision 及 enabled，返回新状态和版本。TUI 在独立域名列表显示完整来源、状态及影响，二次确认默认取消。不提供 Web 管理、通配域或任意文本添加入口。localhost 不参与停用。

- 每个外部来源独立比较并递增版本。未登记时版本为 0，登记后须为正整数。并发首次注册或状态变更只有一次提交成功。冲突返回 CONFLICT。A 的变更不能使 B 或 localhost 正在进行的申请失效。
- 停用在事务内使该来源的会话、在途申请、配对材料、enrollment 和挑战失效。提交后立即关闭对应[业务 WS](ws-events.md) 与[开发 HMR](runtime-entry.md)。长连接继续检查退出、期限和撤销。重新启用保留原凭据，必须重新登录，旧材料不会复活。
- Cookie 仅限签发主机，HTTPS 强制 Secure，保留 HttpOnly、SameSite、Path、服务端来源校验、CSRF 与限流。拒绝沿用 HTTPS_REQUIRED、ORIGIN_INVALID、UNAUTHENTICATED、CSRF_INVALID、FORBIDDEN、WEBAUTHN_NOT_CONFIGURED、PAIRING_EXPIRED、CODE_INVALID、PASSKEY_AUTH_FAILED 等稳定错误码。操作和拒绝记录脱敏审计。禁止记录 Cookie、令牌、配对码、挑战或原始转发头。

## 数据与升级

[数据模型](data-model.md) 从 0040 向前扩展，按规范来源唯一持久化状态与版本。通过 repository 和事务更新。升级前备份，失败关闭。原单绑定合法且有正版本才可继承为启用。缺少版本或损坏时运行时、迁移、status 与 doctor 一致拒绝，不自动修补。空库无绑定合法。

仅有历史凭据时，可从可核实的原注册记录恢复精确 HTTPS 来源为待本机启用状态，由本机核对后使用原凭据。只知道 RP、来源不明或归属不一致时保留记录，不推断来源。不得导入旧配置的代理或信任列表，不删除项目、设备、凭据。升级作废旧会话、未完成申请与挑战，无需清空数据目录。降级须配套还原备份。

## 0.8.0 历史规则（已由 152 取代）

0.8.0 原入口表关于反代的限定原文为：

> 「仅信实际 socket 对端为回环的同机反代。保留外部 Host，代理覆盖转发头并明确指示 HTTPS。客户端地址仅从可信代理读取，歧义、矛盾或来源不明拒绝。外部端口可不同于监听端口。IP 不进入注册流程」

该同机限定已由 [ADR-084](../adr/ADR-084-management-reverse-proxy.md) / [152 规格](../../specs/152-reverse-proxy/spec.md) / [反代入口契约](reverse-proxy.md)取代；其余行为与历史决定原文保留在 [151 规格](../../specs/151-access-config/spec.md)及 ADR-082、ADR-083。
