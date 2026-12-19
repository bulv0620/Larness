# HTTPS 反向代理（同机、跨主机与容器）

Larness 不内置 TLS，也不配置或自动信任反向代理。管理面只配置 `server.host` 与 `server.port`；同机、跨主机和容器部署共用同一套外部来源、注册与登录规则。反向代理终止 TLS，并转达浏览器访问的外部来源；是否允许浏览器直接到达后端端口由部署者在网络层决定，**Larness 不验证防火墙、安全组或网络隔离**。

## 先限制后端端口，再开放监听

默认监听 `127.0.0.1:3210`。只有在确认部署隔离后，才把监听地址改为非回环：

1. **同机部署**：保持 `server.host` 为 `127.0.0.1`，反代只连接本机回环端口。
2. **跨主机或容器部署**：先用主机防火墙、安全组或隔离网络把后端端口限制为只允许预定反代与本机访问，再开放非回环监听。不要把后端端口直接暴露到公网，也不要让共享网络中的其他客户端直连。0.0.0.0 会监听所有 IPv4 网卡，不能代替防火墙；需要时同时覆盖 IPv6。
3. **链路保护**：跨主机的后端明文链路只用于受控、隔离的网络（例如示例中两台机器之间的隔离网络）；其他网络必须使用受保护的隧道或等效加密。容器部署可让反代与后端共享一个专用内部网络，不把后端端口发布到宿主或公网。
4. **职责边界**：Larness 无法仅凭转发头区分合法反代和能直接访问后端、发送同样请求的客户端；部署者必须先完成端口隔离。`larness status`、`larness doctor` 和 TUI 不把单纯跨主机部署判为异常，也不宣称已检查防火墙。

## 访问配置

完整的最小配置只有两项：

```json
{
  "server": {
    "host": "0.0.0.0",
    "port": 3210
  }
}
```

- 只在本机使用时保持 `127.0.0.1:3210`，用 `http://localhost:3210` 访问。
- 跨主机反代的后端示例为 `0.0.0.0:3210`；同机反代保持 `127.0.0.1:3210` 即可。端口可用任意合法值。
- 无需在 Larness 填写外部域名、代理地址、代理网段或密钥，也没有代理审批或自动信任首个请求。旧版 `server.publicUrl`、`server.trustedProxies`、`auth`、`webauthn` 与 `LARNESS_PUBLIC_URL` 不恢复。

## 代理要求

1. **终止 TLS**：面向浏览器提供 HTTPS / WSS；同机时明文只留在回环链路，跨主机时后端明文链路按上一节限制在受控隔离网络或隧道内。
2. **保留外部 Host**：原样转发浏览器访问的 `Host`（含非默认端口），不要改写成后端地址或监听端口。
3. **明确外部协议**：向后端发送单值 `X-Forwarded-Proto: https`，不要发送逗号链、重复值或 `http`。
4. **覆盖或清除客户端转发头**：清除浏览器可能自带的 `Forwarded`、`X-Forwarded-For`、`X-Forwarded-Host`、`X-Forwarded-Port`、`X-Real-IP` 等；需要时写入一致的值，不要保留矛盾声明。多级代理必须在进入后端前归一化为单值。
5. **保留 Origin 并转发 WebSocket**：写请求和握手会校验精确 `Origin`；转发 `/ws`、开发 HMR 路径与 `Upgrade` / `Connection`。
6. **不是身份授权**：Larness 按真实 socket 信息、外部域名、Host、Origin 与一致的转发头判定入口；代理 IP、网段和转发头都不授予身份、回环能力或域名权限。来源不匹配、头矛盾或缺少 HTTPS 声明仍会被拒绝。

## Caddy 最小示例

示例中 Caddy 在机器 A，Larness 在机器 B（`192.168.10.20`）。浏览器只访问 `https://agent.example.test`；把域名和上游地址换成自己的即可。

```caddyfile
agent.example.test {
    reverse_proxy 192.168.10.20:3210 {
        header_up -Forwarded
        header_up -X-Real-IP
        header_up -X-Forwarded-Port
    }
}
```

Caddy 默认终止 TLS、保留外部 Host（含非默认端口）、设置 `X-Forwarded-Proto` / `X-Forwarded-For` / `X-Forwarded-Host` 并转发 WebSocket。上面的 `header_up` 清除多余的客户端声明；如果前面还有受信任的 CDN / 多级代理，只在受控入口配置 `trusted_proxies` 并在到达后端前归一化。容器场景将上游地址换成隔离网络内的服务名，例如 `reverse_proxy backend:3210`。

**同机对照**：保持下述前端配置（`server.host` 仍为 `127.0.0.1`），其余规则相同：

```caddyfile
agent.example.test {
    reverse_proxy 127.0.0.1:3210 {
        header_up -Forwarded
        header_up -X-Real-IP
        header_up -X-Forwarded-Port
    }
}
```

## nginx 示例

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 443 ssl;
    server_name agent.example.test;

    ssl_certificate     /etc/ssl/certs/agent.example.test.crt;
    ssl_certificate_key /etc/ssl/private/agent.example.test.key;

    location / {
        proxy_pass http://192.168.10.20:3210; # 同机改为 127.0.0.1:3210
        proxy_http_version 1.1;

        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header Forwarded "";
        proxy_set_header X-Forwarded-Host "";
        proxy_set_header X-Forwarded-Port "";

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
    }
}
```

`$http_host` 保留浏览器访问时的外部域名与端口，不要改用 `$host`（会丢掉非标准端口）。如果 nginx 前还有其他代理，必须只信任受控来源并把客户端地址与转发头归一化为单值。

## 首次访问与域名登记

1. 启动 Larness（默认 `127.0.0.1:3210`），先按上文限制后端端口，再配置同机或跨主机反代；用浏览器访问 `https://agent.example.test`。
2. 新域名尚未登记时只开放公开页面壳、最小 bootstrap 与注册申请入口：不提供登录、业务 API、旧会话、Passkey、WebSocket 或 HMR。刷新页面不会产生申请；只有用户主动点击「注册 Passkey」才创建一条待审申请。
3. 在本机 `larness tui` 的「注册申请」核对完整规范来源并选择「允许注册」，手输 TUI 显示的一次性配对码，再在浏览器完成创建 Passkey。批准与兑换本身都不签发会话、不启用来源；仅当 Passkey 注册验证成功时，才在同一事务内启用该来源（`enabled=1, revision=1`）、登记凭据与设备并签发当前浏览器会话。
4. 其他外部 HTTPS 域名按同一流程独立登记并各自持有正整数版本；同一域名的不同端口视为不同来源，须分别经本机批准。登记后多个域名和 `localhost` 可同时使用，凭据与挑战不跨 RP。
5. 更换反代 IP、重建容器或更换代理机器时，只要外部来源（协议、域名与外部端口）不变，现有会话与凭据继续有效，无需重新申请；来源版本不变。换域名或外部端口按新来源处理。
6. 重启后沿用已登记来源。`larness tui` 概览、`larness status` 与 `larness doctor` 列出 `accessOrigins`（来源、启用状态与版本）；未登记时不虚构域名，来源元数据损坏时失败关闭并报告。

## 停用、启用与凭据

- 在 `larness tui` 的「访问域名」页可以按完整来源停用或重新启用已登记 HTTPS 域名。停用在事务内吊销该来源的全部浏览器会话、过期在途申请与 enrollment、消费 WebAuthn 挑战，提交后立即以 `1008` 关闭该来源的业务 WS 与开发 HMR；其他已启用来源和 `localhost` 不受影响。主动停用后更换代理不会重新激活。
- 重新启用递增该来源版本，保留原有 Passkey 凭据但不会复活旧会话，必须在浏览器重新用原 Passkey 登录。Web 登录界面不能启用或停用来源，也不提供临时授权或自动信任。
- 「Passkey 管理」与「登录会话管理」分别管理凭据与浏览器登录：撤销一枚 Passkey 只终止该凭据及其关联会话，踢出会话只结束选中的浏览器会话行（共享该会话的标签页连接一并断开）；都不会停止项目中的 Agent 会话、终端进程或 PM2 服务。

## 限流、客户端地址与本机专用能力

- 来自**异机反代**的请求，按地址限流以实际 socket 对端（代理地址）为准，不信任客户端自报的 `X-Forwarded-For` / `Forwarded`；同一代理后的所有访问者共享该按地址额度，切换自报地址不会刷新限流。应用、会话和配对 Token 等已有维度限制不变。
- 同机回环代理可使用受控代理写入的客户端地址进行按地址限流；跨主机部署不要假设不同用户拥有独立按地址额度。
- 客户端自报的本地地址不能获得回环身份；`/api/fs/directories` 等本机专用能力只对统一入口分类为 `localhost` 的本机直连开放，经同机或异机转发的外部域名会话一律拒绝。

## 排错

- **`HTTPS_REQUIRED`（403）**：远程访问真正缺少 HTTPS 声明。检查代理是否终止 TLS / WSS、是否发送单值 `X-Forwarded-Proto: https`，并确认没有客户端伪造的 `http` 值；本机 `localhost` 直连不受此限制。
- **`ORIGIN_INVALID`（403）**：来源或转发信息不合法。核对 Host 是否包含浏览器访问的非默认端口、`Origin` 是否与 `https://域名[:端口]` 精确一致、是否使用裸 IP 或 `localhost` Host 经转发访问、是否残留重复 / 链式 / 矛盾的 `Forwarded`、`X-Forwarded-Host`、`X-Forwarded-Port`、`X-Forwarded-For`、`X-Real-IP`。多级代理必须归一化。错误响应带 `requestId`；可在审计 `security.access_denied` 中按该 ID 查看脱敏原因（不记录 Cookie、令牌、配对码或完整转发头）。
- **`UNAUTHENTICATED` / `CSRF_INVALID` / `PASSKEY_AUTH_FAILED`**：业务授权与会话校验独立于代理。检查会话是否过期、已退出、被 TUI 踢出或凭据被撤销；来源被停用时 REST、WS 与 HMR 会分别拒绝并以 `1008` 关闭已有连接，重新启用后需重新登录。
- **`RATE_LIMITED`（429）**：按地址额度可能由同一异机代理后的访问者共享；不要通过更换 `X-Forwarded-For` 试图绕过，等待窗口重置或减少并发。页面与配对 / Passkey 请求的具体限制见[安全架构](../architecture/security.md)。
- **代理返回 502 / 503 / 连接被拒绝**：确认 Larness 正在运行（`larness status`）、监听地址与端口正确、防火墙只允许预定代理与本机访问后端端口；不要把端口临时开放给公网来排错。
- **新域名一直停在候选页**：这是未登记来源的预期行为；需要在同一实例本机 TUI 批准并完成 Passkey 注册。已停用来源需要本机重新启用，不能通过新申请或更换代理绕过。

## 升级与回退

- 从 0.8.0 升级到包含 152 的版本无需重新初始化、清库或重新登记：项目、Passkey 凭据、启用 / 停用来源及版本、会话和撤销状态都保留，无数据库迁移或配置格式变更。升级前仍应先核实后端端口隔离；升级后原同机反代无需改配置，跨主机反代使用相同外部来源登录。
- 网络切换或升级不会自动修改防火墙、配置代理或重启 PM2 项目服务。
- 回退时先收紧后端网络，恢复回环监听与同机反代；保持相同外部来源即可用原凭据登录，不要清空数据目录。旧版本只支持同机回环反代，不兼容跨主机拓扑。
