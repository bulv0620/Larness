# 151 管理面访问契约

[ADR-082](../adr/ADR-082-management-access.md) 已批准。本页描述 [151](../../specs/151-access-config/spec.md) 的目标行为，随各任务落地，尚未发布。与 017 的单来源约定有差异处按本页验收。保留业务 WS 帧和设备授权要求。Web、TUI、IPC、Server 同步切换，不为旧客户端保留分支。

## 配置输入与展示

| 输入 | 行为 |
|---|---|
| 未提供文件或省略可默认字段 | 默认 127.0.0.1 和 3210。version 缺省为 1，其余分区使用原默认。允许只有 server.host、server.port 的完整文件 |
| 新初始化 | 新文件只写两项访问配置，不生成 publicUrl、trustedProxies、auth、webauthn。其他功能配置按原约定保留。会话默认绝对期限 720 分钟、空闲 30 分钟，RP 名称 Larness |
| 显式值 | 端口为 1–65535 整数；向导提供 127.0.0.1 和 0.0.0.0，其他地址沿用监听层合法性校验。未知键、错误类型、无效值、未知版本不得被默认值吞掉 |
| 旧文件 | 移除 server.publicUrl、server.trustedProxies、auth、webauthn。出现任一旧键时拒绝启动，一次报告移除项路径和两项配置示例。不得打印值或自动覆盖文件。非访问项契约不变 |
| 环境 | 仅 LARNESS_HOST、LARNESS_PORT 覆盖访问配置，不落盘。移除 LARNESS_PUBLIC_URL，设置该变量也不能指定或改变可信来源 |
| 传输 | 公网 HTTP 一律拒绝。私网明文只支持本机明确确认风险的临时配对，无配置开关 |

启动输出、TUI、status 和 doctor 区分监听地址、可用浏览器地址和已确认反代域名。默认向导不问 RP ID、外部地址或代理。无已确认反代时不虚构域名。新格式初始化保留本机确认、原子写入、init_pending 崩溃恢复和环境覆盖隔离。旧版未完成的初始化提示用原版本完成恢复，不做跨版本重放。

## 浏览器入口

来源是标准化的协议、主机和有效端口组合。直连根据实际套接字和 Host 判断，写请求及 WS/HMR 升级必须有与该入口精确一致的 Origin。无 Origin 的正常导航、静态读取和合法 GET 按有效目标、会话及原路由权限处理。禁止通配 CORS、任意反射来源或从首个请求自动建立信任。

| 入口 | 准入与认证 |
|---|---|
| 本机 HTTP | 实际回环直连，Host 为 localhost 或回环 IP，端口匹配。localhost 支持 Passkey，127.0.0.1 和可达的 [::1] 仅允许本次 |
| 私网 HTTP | 非回环监听，实际直连对端与本机目标均为 RFC 1918 IPv4，Host 为该本机目标 IP，端口匹配，无代理转发。仅允许本次。私网地址本身不证明设备可信 |
| HTTPS 反代 | 仅同机回环代理。代理须保留外部 Host，覆盖客户端转发头并指明外部 HTTPS。以原始 socket 对端认定代理。可信代理须覆盖 X-Forwarded-Proto 为 https，仅可信代理可提供客户端地址。矛盾、歧义或来源不明拒绝。外部端口可不同于监听端口。其他远程来源不能借头部开通代理 |
| 新 HTTPS 域名 | 仅开放已有公开页面壳、最小 bootstrap 与限流配对流程。确认前不得用旧会话、读取业务数据、登录、注册或开通 WS/HMR。未知 HTTP 域名不触发候选流程 |
| 已确认 HTTPS 域名 | 精确来源匹配，支持临时配对和 Passkey。RP ID 取确认的 hostname，凭据不能跨 RP 使用。IP 不能注册 Passkey。单实例同时保留本机入口和一个外部 HTTPS 来源 |

无候选来源的普通本机配对不写外部绑定。

不因监听 0.0.0.0 放宽身份、预览、项目权限或静态文件边界。反代部署文档须说明 TLS 终止、覆盖转发头、保留 Host、转发 WS 和限制后端直连。禁止依赖反代自行声明可信。

## 配对与协议

- [IPC](ipc.md) 继续使用 init.apply、pairing.list、pairing.approve、pairing.deny。初始化访问参数仅 host、port，删除 publicUrl 请求和设置字段。配对列表保留 clientOrigin、trustAvailable，并提供 accessKind（localhost / loopback-ip / lan-http / https / https-candidate）、currentExternalOrigin（可空）和 bindingRevision（非负整数）。只有本机受保护 IPC 能批准。
- [TUI](tui.md) 在原确认页显示完整规范来源。私网 HTTP 提示「明文连接，配对码、会话和终端内容可能被截获或篡改。仅在可信网络使用」，隐藏始终允许。首次绑定或换绑显示新旧来源和旧连接失效影响，默认取消。候选域名的设备确认与域名确认合为一次明确动作。
- pairing.approve 对私网或新域名要求附加确认对象 accessConfirmation，包含 origin、accessKind、bindingRevision，必须与服务端记录一致。缺确认时禁止批准。后端独立重验来源、决策、期限和版本。
- [REST](rest-api.md) 不增加公开路径。/api/bootstrap 中 passkeyEnabled、passkeyRegistered 按当前入口和 RP 计算，passkeyOrigin 指向当前可用的规范来源；不可用时保持字符串类型、禁用登录，不向候选域名披露其他域名或凭据状态。候选页可申请配对，确认兑换后按新入口刷新状态并继续现有注册流程。
- 配对申请、轮询、一次性兑换、enrollment、挑战和会话必须绑定到各自入口。候选域名只有本机明确批准且对应配对码成功兑换后才生效，允许本次仍只发临时会话，始终允许需完成 Passkey 注册才发会话。域名确认不授予其他设备访问权。取消、过期、配对码错误、拒绝、写入失败均不改变绑定。
- [业务 WS](ws-events.md) 与[开发 HMR](runtime-entry.md) 复用同一入口判断、会话有效性和撤销逻辑。换绑时关闭旧外部连接并作废旧来源的会话和未完成凭据材料；重新确认原域名不复活旧会话。退出、过期及设备撤销同样生效。
- HTTPS 的 session 和 enrollment Cookie 必须 Secure；按当前入口设置与清除，继续 HttpOnly、SameSite、原 Path 和有效期，不跨域共享。保留 CSRF、限流、配对码单次原子消费、设备撤销与独立预览来源。
- 使用现有错误码 HTTPS_REQUIRED、ORIGIN_INVALID、UNAUTHENTICATED、CSRF_INVALID、FORBIDDEN、WEBAUTHN_NOT_CONFIGURED、PAIRING_EXPIRED、CONFLICT。拒绝与绑定变更按现行安全审计记录请求关联、决策和原因，不记录 Token、Cookie、配对码、挑战或转发头原文。

## 数据与升级

[数据模型](data-model.md) 增量扩展。实例保存外部来源和单调变更版本，首次使用或升级时没有绑定则走相同的本机确认流程，重启沿用已确认域名。保存申请的入口类别及确认版本、会话和挑战的来源、凭据的 RP 归属。数据库写入经 repository，新增列或元数据键随实现回填数据模型。绑定替换、版本比较、配对码消费、旧授权失效与审计在同一事务内完成。并发冲突返回 CONFLICT，不允许部分成功。

无需迁移旧配置、旧会话或历史代理信任。原域名重新确认时无需重新注册已有有效凭据，凭据归属以原注册申请来源等可验证证据确定，不确定时保留记录并提示本机恢复，不能批量归到新域名。无可靠来源的旧临时会话、挑战与未完成配对失效，提示重新登录或配对。不得删除设备、项目或凭据。迁移前按现有机制备份，无法备份或状态损坏时失败关闭。
