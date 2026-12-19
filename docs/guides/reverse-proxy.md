# 同机 HTTPS 反向代理

Larness 不内置 TLS，也不配置或自动信任反向代理。公网访问须由**同一台机器上**的 HTTPS 反向代理终止 TLS，再转发到回环端口（默认 `127.0.0.1:3210`）。远程机器或公网直连提供的转发头不会被信任。

访问配置只有两项：

```json
{
  "server": {
    "host": "127.0.0.1",
    "port": 3210
  }
}
```

`server.host` 保持 `127.0.0.1`，仅允许本机反代连接后端；不要在没有防火墙或访问控制的情况下监听 `0.0.0.0` 并把端口暴露到公网。

## 代理必须满足

1. **终止 TLS**：外部站点使用 HTTPS 证书，明文留在本机回环链路。
2. **保留外部 Host**：转发 `Host` 原样传递（含非标准端口），不要改成 `127.0.0.1:3210`。
3. **覆盖客户端转发头**：覆盖 `X-Forwarded-Proto: https` 与 `X-Forwarded-For`（以及 `X-Real-IP`），丢弃客户端自带的 `Forwarded` / `X-Forwarded-*`，不要追加成逗号链或保留矛盾值。
4. **转发 WebSocket**：转发 `Upgrade` / `Connection` 与 `/ws`、开发 HMR 路径，保持同一来源。
5. **限制后端直连**：后端只监听回环地址，由本机防火墙 / 网络安全组阻止外部直接访问监听端口。
6. **不自动信任**：Larness 根据原始 socket 对端（必须是同机回环）和上述头独立判定代理；即使代理声明 `X-Forwarded-Proto: https`，来源、端口或头互相矛盾也会拒绝。

## Caddy 示例

```caddyfile
agent.example.test {
    reverse_proxy 127.0.0.1:3210
}
```

Caddy 默认保留外部 Host、设置 `X-Forwarded-Proto` / `X-Forwarded-For` 并转发 WebSocket。确认 Caddy 的受信任上游不把外部伪造的转发头传入（默认不信任外部 `X-Forwarded-For`）；如需显式控制，可在全局设置 `servers { trusted_proxies static ... }` 仅包含本机链路。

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
        proxy_pass http://127.0.0.1:3210;
        proxy_http_version 1.1;

        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header Forwarded "";
        proxy_set_header X-Forwarded-Host "";

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
    }
}
```

`$http_host` 会保留客户端访问时的外部域名与端口，不要改用 `$host`（会丢掉非标准端口）。

## 首次访问与域名登记

1. 启动 Larness（默认 `127.0.0.1:3210`），配置好同机反代，并用浏览器访问 `https://agent.example.test`。
2. 新域名尚未登记时，只开放公开页面壳、最小 bootstrap 与注册申请入口：不提供登录、业务 API、旧会话、Passkey、WebSocket 或 HMR。页面上的「注册 Passkey」绝不自动发起申请，只有用户点击后才创建一条待审注册申请。
3. 在本机 `larness tui` 的「注册申请」中核对完整规范来源并选择「允许注册」，手输 TUI 显示的一次性配对码，再在浏览器完成创建 Passkey。批准与兑换本身都不签发会话、不启用来源；仅当 Passkey 注册验证成功时，才在同一事务内启用该来源（`enabled=1, revision=1`）、登记凭据与设备并签发当前浏览器会话。失败或过期需重新申请。
4. 其他外部 HTTPS 域名按同一流程独立登记并各自持有正整数版本；同一域名的不同端口视为不同来源，须分别经本机批准。登记后多个域名和 `localhost` 可同时使用，凭据与挑战不跨 RP。
5. 重启后沿用已登记来源。`larness tui` 概览、`larness status` 与 `larness doctor` 列出 `accessOrigins`（来源、启用状态与版本）；未登记时不虚构域名，来源元数据损坏时失败关闭并报告。

## 停用、启用与凭据

- 在 `larness tui` 的「访问域名」页可以按完整来源停用或重新启用已登记 HTTPS 域名。停用在事务内吊销该来源的全部浏览器会话、过期在途注册申请与 enrollment、消费 WebAuthn 挑战，提交后立即以 `1008` 关闭该来源的业务 WS 与开发 HMR；其他已启用来源和 `localhost` 不受影响。
- 重新启用递增该来源版本，保留原有 Passkey 凭据但不会复活旧会话，必须在浏览器重新用原 Passkey 登录。Web 登录界面不能启用或停用来源，也不提供任何临时授权或自动信任。
- 「Passkey 管理」与「登录会话管理」分别管理凭据与浏览器登录：撤销一枚 Passkey 只终止该凭据及其关联会话，踢出会话只结束选中的浏览器会话行（共享该会话的标签页连接一并断开）；都不会停止项目中的 Agent 会话、终端进程或 PM2 服务。

## 局域网明文限制

回环 IP（`127.0.0.1` / `[::1]`）与 RFC 1918 私网明文 HTTP 直连（包括把 `server.host` 设为 `0.0.0.0` 后用私网 IP 访问）只显示改用同端口 `localhost` 或已登记 HTTPS 域名的公开提示，不提供注册申请、登录、工作区、实时连接或终端，不签发临时会话，也不改变任何访问来源状态。公网 HTTP 一律拒绝。需要其他设备访问时，使用同机 HTTPS 反代并完成域名注册流程。
