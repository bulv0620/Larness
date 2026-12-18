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

## 首次访问与域名确认

1. 启动 Larness（默认 `127.0.0.1:3210`），配置好同机反代。
2. 首次用浏览器访问 `https://agent.example.test`：在域名尚未确认前，只开放公开页面壳、最小 bootstrap 与配对申请，其他业务接口、旧会话、Passkey 与 WebSocket 均不可用。
3. 在本机 TUI 中核对完整外部来源并完成配对确认；只有配对码成功兑换后才绑定该域名并递增绑定版本，之后才能注册 / 使用该域名的 Passkey。
4. 重启后沿用已确认域名。可在 `larness tui` 概览、`larness status` 与 `larness doctor` 中分别查看监听地址、本机浏览器地址和已确认反代域名；未确认时不显示虚构域名。

只有一个已确认外部 HTTPS 来源；换绑到新域名需要再次本机确认，旧来源的连接与会话失效，原域名凭据保留，重新确认原域名后仍可使用原 Passkey。反代不授予其他设备工作区权限，配对与 Passkey 规则不变。

## 局域网明文限制

若把 `server.host` 设为 `0.0.0.0`，同一 RFC 1918 私网内的其他设备可通过本机私网 IP 直连，但只允许本机 TUI 明确确认后的**临时配对**：连接为明文，配对码、会话和终端内容可能被截获或篡改，TUI 会显示警示并隐藏“始终允许”；不支持 Passkey，也不改变已确认反代域名。公网 HTTP 一律拒绝。需要长期或公网访问时，请使用同机 HTTPS 反代。
