# 152 验收记录

当前仅完成规格。实现、实测及独立验收均待进行。判定依据见[验收场景](spec.md#验收场景)、[入口契约](../../docs/contracts/reverse-proxy.md)和[门禁命令](tasks.md#串行验收命令)。

## 工作 Agent 交接

记录候选提交、环境和版本、各命令退出码、跳过项与失败复跑情况。列出代理与后端网络位置、后端实际看到的对端类别、TLS 终止点、隔离方式与清理结果。每行附可复验的测试名、命令或脱敏证据路径。禁止提交真实域名、密钥、认证材料、原始日志或用户数据。

| 场景 | 最少证据 | 工作 Agent | 独立复验 |
|---|---|---|---|
| A1 | 默认监听和最小配置 | 待测 | 待验 |
| A2 | Linux 后端与异机 Caddy 首次打开、刷新、主动申请 | 待测 | 待验 |
| A3 | 注册失败无授权，批准一次并完成注册 | 待测 | 待验 |
| A4 | 跨浏览器登录、REST、WSS、终端回显、HMR、退出 | 待测 | 待验 |
| A5 | 更换代理地址前后的凭据数、来源版本和会话重连 | 待测 | 待验 |
| A6 | 从 0.8.0 保留数据升级、停用与重新启用 | 待测 | 待验 |
| A7 | 代理与第三方到同一后端端口的连通性对照 | 待测 | 待验 |
| A8 | 本机、裸 IP、明文和本机专用能力的边界 | 待测 | 待验 |
| A9 | 矛盾头、端口和 Origin 的正反例 | 待测 | 待验 |
| A10 | 授权、CSRF、限流与握手拒绝 | 待测 | 待验 |
| A11 | 并发停用、撤销、会话失效与多域名隔离 | 待测 | 待验 |
| A12 | 同机、异机、容器实测及诊断说明 | 待测 | 待验 |

## PRX-3 真实 Caddy 与跨主机验证

- 环境与隔离：macOS arm64 主机，Node v24.22.2 / pnpm 10.34.9；Docker Desktop 28.5.1（Linux 容器），`node:24-bookworm` 与 `caddy:2.11.9` 镜像；Playwright Chromium 与一次性虚拟认证器；全部使用临时数据目录、临时容器 / 网络、一次性测试证书与测试域名 `agent.example.test`，未触碰用户生产代理、防火墙、域名、数据目录或 PM2；脚本退出后清理本次容器、网络、构建镜像与临时目录。
- 真实 Caddy 拓扑（`pnpm test:caddy`）：
  - 后端：由 `pnpm build` 产物 `npm pack` 后安装进 Linux `node:24-bookworm` 容器，写入仅两项访问配置（`server.host=0.0.0.0`、`server.port=3210`），未向宿主发布 3210 端口；经容器内本机 IPC 完成初始化。
  - 代理：独立 `caddy:2.11.9` 容器同时接入后端私有网络与边缘网络，仅以测试证书对外发布 HTTPS 端口；Caddyfile 使用文档最小 `reverse_proxy backend:3210` 与 `header_up -Forwarded / -X-Real-IP / -X-Forwarded-Port` 规则（测试夹具额外关闭自动 HTTPS 与使用本地测试证书）。
  - 第三方：仅接入边缘网络的第三容器可解析并访问 Caddy 代理，但无法解析后端容器名，也无法直连后端容器私网 IP:3210；代理容器可访问后端 `/api/health`。
  - 后端实际套接字：Linux 后端容器 `/proc/net/tcp` 观察到代理与后端 3210 的已建立连接，两端均为非回环容器私网 IPv4（`peer=non-loopback-ipv4 local=non-loopback-ipv4`）。浏览器经真实 Caddy 完成候选来源页面、一次审批（IPC 本机通道）、手输配对码、Passkey 注册、Secure Cookie、REST 项目创建与 WSS 订阅，退出清理成功。
  - 结果：`pnpm test:caddy` 退出 0（3 行 PASS + `CLEANUP cross-host caddy resources removed`）。
- 宿主非回环上游（`pnpm test:smoke:unified` 新增 cross-host 阶段）：真实浏览器 + 虚拟认证器 + 附加真实 TUI（node-pty）经一次性自签 TLS 夹具连接本机私网 IPv4 上的 `0.0.0.0` 后端；后端经 OS 连接表确认 `peer=non-loopback-ipv4 local=non-loopback-ipv4`。验证候选人页面 / 刷新不申请、TUI 一次批准（确认默认取消）与手输配对码、注册后启用来源版本 1 与 Secure Cookie、REST / 业务 WSS / 开发 HMR / 终端输入权就绪后指定输出与关闭 / Monaco；退出附加 TUI 后第二个浏览器上下文复用原凭据登录，无新增申请或凭据；关闭并替换同端口 TLS 代理后原会话、HMR、业务 WSS 重连且第三个浏览器上下文可用原凭据登录；退出当前浏览器会话只失效该会话。原同机 HTTPS 与双域名 TLS 阶段保留并通过。输出 11 行 PASS。
- 其余门禁：`pnpm build` 退出 0；`pnpm test:tui:pty` 19 场景 PASS；`pnpm test:e2e:auth` 23 passed（4.3 分钟）。
- 未测与限制：真实 Caddy 验证在 macOS Docker Desktop 的 Linux 容器与隔离桥接网络中完成，未使用两台物理机或独立 Linux 主机 / 网络命名空间；使用一次性自签测试证书，未验证公网 DNS / 真实证书；Caddy 脚本的审批经容器内本机 IPC（非真实 TUI），真实 TUI 批准与手输码由 `test:smoke:unified` 阶段覆盖；未在 Windows / Ubuntu 实机复跑。

## 独立验收

待工作 Agent 交接后核对候选版本、复跑门禁和真实代理场景，记录偏差、阻塞项、未测范围与结论。工作 Agent 不填写独立复验列。
