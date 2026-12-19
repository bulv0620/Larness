# 152 验收记录

分支 `task/152-reverse-proxy` 的 PRX-1～PRX-4 已完成实现、文档同步与工作 Agent 自测，**待独立验收**。判定依据见[验收场景](spec.md#验收场景)、[入口契约](../../docs/contracts/reverse-proxy.md)和[门禁命令](tasks.md#串行验收命令)。本页独立复验列保持「待验」；工作 Agent 未将切片标为 `done`、未改 spec 状态、未打 tag、未发布。

## 工作 Agent 交接

### 候选、环境与拓扑

- 分支与提交链：分支 `task/152-reverse-proxy`；基线 `035cc2f`（规格）；PRX-1 `4903934` → PRX-2 `7bf2a34` → PRX-3 `1fc8dc8` → PRX-4（本交接、文档、诊断文案与脚本加固所在提交，独立验收者以 `git rev-parse HEAD` 固定候选提交）。未打 tag，未发布。
- 环境：macOS arm64；Node v24.22.2；pnpm 10.34.9；Python 3.13.5；OpenSSL 3.0.16；Docker 28.5.1（Docker Desktop Linux 容器，镜像 `node:24-bookworm`、`caddy:2.11.9`）；Playwright Chromium 1.65.0。只使用系统临时数据目录、临时容器 / 网络 / 构建镜像、一次性自签测试证书、测试域名 `agent.example.test` 和一次性虚拟认证器；未触碰用户生产代理、防火墙、域名、证书信任、数据目录或 PM2 服务。
- Docker 拓扑（`pnpm test:caddy`，`scripts/verify-cross-host-caddy.mjs`）：
  - 后端：临时 `npm pack` 候选包安装进 Linux `node:24-bookworm` 容器；仅写入两项访问配置 `server.host=0.0.0.0`、`server.port=3210`；不向宿主发布 3210 端口；经容器内本机 IPC 完成初始化。
  - TLS 终止：独立 `caddy:2.11.9` 容器终止 HTTPS/WSS，使用一次性自签证书与测试来源 `https://agent.example.test:<临时端口>`；Caddyfile 使用最小 `reverse_proxy backend:3210` 与 `header_up -Forwarded / -X-Real-IP / -X-Forwarded-Port`，测试夹具另设 `auto_https off`、临时证书和随机宿主端口。后端与 Caddy 之间的链路为隔离容器网络内明文。
  - 代理位置与隔离：Caddy 同时接入后端私有网络与边缘网络；第三容器仅接入边缘网络，代理容器可达后端，后端无宿主端口；Linux 后端 `/proc/net/tcp` 观察到 Caddy 与 3210 的非回环连接（脱敏输出 `CONNECTED peer=non-loopback-ipv4 local=non-loopback-ipv4`）。脚本 finally 清理容器、网络、本次构建镜像和临时目录，输出 `CLEANUP cross-host caddy resources removed`。
  - 审批边界：Caddy 脚本经容器内本机 IPC 完成一次批准与手输配对码；真实附加 TUI 批准、默认取消与手输码由 `pnpm test:smoke:unified` 的 cross-host 阶段覆盖。
- 宿主非回环上游拓扑（`pnpm test:smoke:unified` 的 cross-host 阶段）：真实浏览器 + 虚拟认证器 + 附加真实 TUI（node-pty）经一次性自签 TLS 夹具连接本机私网 IPv4 上的 `0.0.0.0` 后端；TLS 在测试代理终止，后端经 OS 连接表观察到 `peer=non-loopback-ipv4 local=non-loopback-ipv4`。验证候选人页面 / 刷新不申请、TUI 一次批准（默认取消）与手输配对码、注册后启用来源版本 1 与 Secure Cookie、REST / 业务 WSS / 开发 HMR / 终端输入权就绪后指定输出与关闭 / Monaco；退出附加 TUI 后第二浏览器上下文复用原凭据登录；替换同端口 TLS 代理后原会话、HMR、业务 WSS 重连且第三浏览器上下文可用原凭据登录；退出仅失效当前会话。原有同机 HTTPS 与双域名 TLS 阶段保留并通过。
- 拓扑清理：除上述 Caddy 脚本外，smoke / E2E / 单测均使用临时数据目录与临时端口，退出后清理；未修改用户代理、防火墙或 PM2。

### 串行门禁结果

以下命令在仓库根目录串行运行，结果均为工作 Agent 当前复跑（失败与复跑单独注明；不冒充独立验收）：

| 命令 | 退出码 | 结果摘要 |
|---|---|---|
| `pnpm --filter @larness/server exec vitest run test/config.test.ts test/init test/tui test/ipc` | 0 | 21 文件 / 143 项通过 |
| `pnpm --filter @larness/server exec vitest run test/security test/db test/auth test/pairing test/webauthn` | 0 | 25 文件 / 218 项通过 |
| `pnpm --filter @larness/server exec vitest run test/api/pairing.test.ts test/api/webauthn.test.ts test/ws test/dev-web` | 0 | 8 文件 / 23 项通过 |
| `pnpm check` | 0 | Biome 927 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 234 文件（229 通过 + 5 跳过）/ 1382 通过 + 15 跳过；全部 typecheck 通过 |
| `pnpm build` | 0 | server 四入口与 Web 构建通过 |
| `pnpm test:smoke:init` | 0 | 2 行 PASS（无密码初始化重连、坏配置恢复） |
| `pnpm test:smoke:unified` | 0 | 11 行 PASS（含 cross-host、同机 HTTPS、双域名与 legacy 两项最小配置） |
| `pnpm test:tui:pty` | 0 | 19 场景 PASS |
| `pnpm test:e2e:auth` | 0（完整复跑） | 23 passed（4.4m）。首跑 22/23：`e2e-auth/m1.spec.ts` 的 M1 场景在某次 `page.reload()` 后显示「页面加载失败，请重新加载。」而非模型按钮；单测复跑通过，未改代码 / 断言，随后原命令完整复跑 23/23。保留为未定位的 Vite 模块加载间歇现象 |
| `pnpm test:e2e:prod` | 0 | 23 passed（2.9m） |
| `pnpm test:caddy` | 0（修正脚本后） | 3 行 PASS + `CLEANUP cross-host caddy resources removed`。首次及复跑均因隔离断言 `dnsBlocked:false, directBlocked:true, proxyStatus:200` 失败：宿主外部通配 DNS 把单标签 `backend` 解析到无关地址，并非后端容器 IP。脚本改为断言解析结果不包含真实后端容器 IP（DNS 失败或返回无关地址均可），并保留直连后端 IP:3210 被阻断与经代理访问 200 的对照；修正后通过。 |

补充按文档验证：

- 文档中的两项最小配置以 `0.0.0.0:<临时端口>` 写入临时数据目录，使用构建产物执行 `node app.js start` / `status` / `doctor` / `stop`，退出码依次为 0 / 0 / 0 / 0；`status` 显示 `Listen 0.0.0.0:<端口>`、`Browser http://localhost:<端口>`、`Origins none (unregistered)`；`doctor` 的 HTTPS 检查说明支持同机 / 跨主机 / 容器反代并明确 `deployment network isolation is not verified by Larness`，未把非回环监听判为异常。
- 文档中的最小 Caddyfile 片段经 `caddy:2.11.9` 容器 `caddy validate` 退出 0（输出 `Valid configuration`；仅因空格缩进提示一次 `caddy fmt` 警告）。`pnpm test:caddy` 以同一组最小 `reverse_proxy` / `header_up` 规则完成真实浏览器端到端验证（夹具附加测试证书与随机端口）。本机无 nginx，nginx 示例仅静态核对，未执行。
- PRX-4 修正 `apps/server/src/doctor.ts` 的过时文案「same-host HTTPS reverse proxy / temporary LAN pairing」，并补充 `apps/server/test/status.test.ts` 断言：诊断不再声称必须同机反代、不再提临时 LAN 配对、明确不验证网络隔离，也不对 `0.0.0.0` 误报异常。

### 验收场景逐项证据（工作 Agent）

| 场景 | 最少证据 | 工作 Agent | 独立复验 |
|---|---|---|---|
| A1 | 默认监听和最小配置 | `smoke-init` 2 项；`smoke-unified` legacy 两项配置 dev/built 行；`test/config.test.ts`、`test/init/`、`test/tui/`；`test/status.test.ts`「separates the listen address, local browser URL and confirmed reverse proxy origin」；构建产物按文档最小配置实测 start/status/doctor/stop 均退出 0 | 待验 |
| A2 | Linux 后端与异机 Caddy 首次打开、刷新、主动申请 | `pnpm test:caddy`：PASS caddy ready；浏览器打开候选页、刷新后 `pairing.list` 为空、点击后仅一条 `https-candidate` 申请且 `bindingRevision=0`（见 `scripts/verify-cross-host-caddy.mjs`）；`smoke-unified` cross-host 阶段同样验证候选页 / 刷新不申请 / 附加 TUI 显示外部域名 | 待验 |
| A3 | 注册失败无授权，批准一次并完成注册 | `test/security/cross-host-proxy.test.ts`「opens only the candidate flow, rejects aborted registration and enables the origin only after verification」「commits only one concurrent first registration through the cross-host proxy」；`smoke-unified` cross-host 单次批准 / 手输码 / 默认取消 / 注册启用；`test:caddy` 一次批准、手输配对码、注册后来源版本 1；`test/webauthn/login-concurrency.test.ts` 在本组通过 | 待验 |
| A4 | 跨浏览器登录、REST、WSS、终端回显、HMR、退出 | `smoke-unified` cross-host：退出附加 TUI 后第二浏览器复用原凭据、REST / WSS / HMR / 终端输入权就绪后指定输出与关闭 / Monaco、退出仅失效当前会话；`test:caddy` Secure Cookie、REST 项目创建、WSS 订阅；`test/dev-web/cross-host.test.ts`；`test:e2e:auth` / `test:e2e:prod` 各 23 passed | 待验 |
| A5 | 更换代理地址前后的凭据数、来源版本和会话重连 | `test/security/cross-host-proxy.test.ts`「keeps credentials and sessions when the proxy address changes, treats a new port as a new origin, and scopes disable/re-enable/kick/revoke」；`smoke-unified` cross-host 阶段替换同端口 TLS 代理后原会话、HMR、WSS 重连，第二 / 第三浏览器复用原凭据且申请数与凭据数不增加、来源版本保持 1 | 待验 |
| A6 | 从 0.8.0 保留数据升级、停用与重新启用 | `test/security/cross-host-proxy.test.ts`「keeps 0.8.0 schema data, projects, credentials and disabled origins across a restart without reset」（相同 schema 41 临时数据重启，无需迁移 / 重置），并发首次注册与停用 / 重启用用例；`smoke-unified` 双域名阶段停用后旧会话不复活、重新启用后原 Passkey 登录；文档说明升级保留与回退步骤。未运行 0.8.0 旧二进制 | 待验 |
| A7 | 代理与第三方到同一后端端口的连通性对照 | `pnpm test:caddy`：代理容器访问后端 `/api/health`；第三容器仅边缘网络，解析结果不包含后端容器地址且直连后端容器私网 IP:3210 失败，经 Caddy 访问 200；后端无宿主端口；Linux `/proc/net/tcp` 为 `peer=non-loopback-ipv4 local=non-loopback-ipv4`；脚本自动清理 | 待验 |
| A8 | 本机、裸 IP、明文和本机专用能力的边界 | `test/security/access.test.ts` 回环 IP / 私网 HTTP 仅提示、公网 HTTP 拒绝、转发 Host 为裸 IP 或 localhost 拒绝、自报地址不授予回环身份；`test/security/guard.test.ts` 远程明文拒绝；`test/security/cross-host-proxy.test.ts`「enforces session, CSRF, Origin, loopback-only and WebSocket boundaries…」；PRX-2 修复 `/api/fs/directories` 仅按 `accessEntry.kind === "localhost"` 许可，同机 / 跨主机外部转发均 403；`smoke-unified` LAN HTTP 浏览器拒绝行 | 待验 |
| A9 | 矛盾头、端口和 Origin 的正反例 | `test/security/access.test.ts`（缺失 / 重复 / 链式 / 矛盾转发头、非默认外部端口、默认 443 规范化、Host 与 Origin 精确匹配、仅真正缺 HTTPS 映射 `HTTPS_REQUIRED`）；`test/security/guard.test.ts`；`test/security/cross-host-proxy.test.ts`「rejects contradictory or fake forwarded headers and keeps private LAN HTTP notice-only」（403 `ORIGIN_INVALID` / `HTTPS_REQUIRED`、requestId 与脱敏 `security.access_denied` 审计）；`test:caddy` 非默认端口及真实浏览器 Origin | 待验 |
| A10 | 授权、CSRF、限流与握手拒绝 | `test/security/guard.test.ts`「accepts cross-host forwarded requests and shares per-address rate limits across claimed addresses」；`test/security/cross-host-proxy.test.ts` 缺会话 / 无效 CSRF / 跨来源写与升级 / 伪 Upgrade / 纯 GET WS / 缺失 Origin / 自报 127.0.0.1 拒绝；`test/dev-web/cross-host.test.ts` HMR 会话与 Origin 检查；`test/security/access.test.ts` 异机按 socket 对端限流固定且 `X-Forwarded-For` 切换不刷新额度 | 待验 |
| A11 | 并发停用、撤销、会话失效与多域名隔离 | `test/security/cross-host-proxy.test.ts` 停用即时关闭 WS（1008）、重新启用旧会话不复活、会话踢出与凭据撤销范围、双域名与 localhost 隔离、并发首次注册仅一次成功；`test/webauthn/login-concurrency.test.ts` 覆盖登录提交前停用 / 撤销并发；`test/dev-web/cross-host.test.ts` 停用关闭 HMR；`smoke-unified` 双域名 A/B + localhost 与真实 TUI 踢出 / 撤销行；`smoke-unified` browser management 行验证只踢目标会话、撤销凭据结束其全部会话 | 待验 |
| A12 | 同机、异机、容器实测及诊断说明 | 同机：`smoke-unified` 同机 HTTPS 阶段；异机：`smoke-unified` cross-host 真实私网非回环阶段；容器：`pnpm test:caddy` Linux 后端 + 独立 Caddy；`test/status.test.ts` 与构建产物按文档最小配置实测 `status` / `doctor`（列出 `accessOrigins`，不虚构域名，不误报 `0.0.0.0`，明确未验证网络隔离）；`test/security/cross-host-proxy.test.ts` 与 `guard.test.ts` 验证错误响应 `requestId` 与脱敏审计可按 ID 追踪；`docs/guides/reverse-proxy.md` 同步排错章节 | 待验 |

### 未测项与限制

- 未使用两台物理机、独立 Linux 主机 / 网络命名空间或真实公网域名 / 公网证书；跨主机与容器证据来自 macOS Docker Desktop Linux 容器隔离网络、本机非回环 IPv4 上游与一次性自签证书 / 测试域名。
- 未在本切片复跑 Windows / Ubuntu 全量门禁；macOS arm64 结果不代表这两平台。
- 未运行 0.8.0 旧二进制验证升级 / 降级；用相同 schema 41 临时数据与当前代码重启验证无需迁移、清库或重新登记。回退流程已写入文档，未实际切回旧版本执行。
- Caddy 最小片段通过 `caddy validate`；真实 Caddy 端到端验证的 Caddyfile 为适配临时测试环境附加了 `auto_https off`、临时证书与随机端口。nginx 示例未执行。
- Caddy 脚本的批准与配对码经容器内本机 IPC 完成，非真实 TUI；真实附加 TUI 的单次批准、默认取消与手输配对码由 `smoke-unified` 覆盖。
- 外部通配 DNS 可能把单标签 `backend` 解析为无关地址；隔离测试已改为验证解析结果不包含实际后端容器地址，配合直连阻断与代理可达对照，不把无关 DNS 应答误判为解析到后端。
- `pnpm test:e2e:auth` 首跑的 `m1.spec.ts` 页面模块加载失败单测复跑与完整复跑均通过，原因未定位；未修改测试或放宽断言。
- 独立验收尚未进行；独立复验列保持「待验」，最终结论由独立验收者填写。

## PRX-3 真实 Caddy 与跨主机验证（历史记录，PRX-4 复跑后更新）

- 环境与隔离：macOS arm64 主机，Node v24.22.2 / pnpm 10.34.9；Docker Desktop 28.5.1（Linux 容器），`node:24-bookworm` 与 `caddy:2.11.9` 镜像；Playwright Chromium 与一次性虚拟认证器；全部使用临时数据目录、临时容器 / 网络、一次性自签测试证书与测试域名 `agent.example.test`，未触碰用户生产代理、防火墙、域名、数据目录或 PM2；脚本退出后清理本次容器、网络、构建镜像与临时目录。
- 真实 Caddy 拓扑（`pnpm test:caddy`）：
  - 后端：由 `pnpm build` 产物 `npm pack` 后安装进 Linux `node:24-bookworm` 容器，写入仅两项访问配置（`server.host=0.0.0.0`、`server.port=3210`），未向宿主发布 3210 端口；经容器内本机 IPC 完成初始化。
  - 代理：独立 `caddy:2.11.9` 容器同时接入后端私有网络与边缘网络，仅以测试证书对外发布 HTTPS 端口；Caddyfile 使用文档最小 `reverse_proxy backend:3210` 与 `header_up -Forwarded / -X-Real-IP / -X-Forwarded-Port` 规则（测试夹具额外关闭自动 HTTPS 与使用本地测试证书）。
  - 第三方：仅接入边缘网络的第三容器可访问 Caddy 代理，但解析结果不包含后端容器地址，也无法直连后端容器私网 IP:3210；代理容器可访问后端 `/api/health`。PRX-4 复跑时曾因宿主外部通配 DNS 应答单标签 `backend` 而触发过严断言，已改为比对实际后端容器地址并保留直连阻断 / 代理可达对照。
  - 后端实际套接字：Linux 后端容器 `/proc/net/tcp` 观察到代理与后端 3210 的已建立连接，两端均为非回环容器私网 IPv4（`peer=non-loopback-ipv4 local=non-loopback-ipv4`）。浏览器经真实 Caddy 完成候选来源页面、一次审批（IPC 本机通道）、手输配对码、Passkey 注册、Secure Cookie、REST 项目创建与 WSS 订阅，退出清理成功。
  - 结果：PRX-4 最终 `pnpm test:caddy` 退出 0（3 行 PASS + `CLEANUP cross-host caddy resources removed`）。
- 宿主非回环上游（`pnpm test:smoke:unified` 新增 cross-host 阶段）：真实浏览器 + 虚拟认证器 + 附加真实 TUI（node-pty）经一次性自签 TLS 夹具连接本机私网 IPv4 上的 `0.0.0.0` 后端；后端经 OS 连接表确认 `peer=non-loopback-ipv4 local=non-loopback-ipv4`。验证候选人页面 / 刷新不申请、TUI 一次批准（确认默认取消）与手输配对码、注册后启用来源版本 1 与 Secure Cookie、REST / 业务 WSS / 开发 HMR / 终端输入权就绪后指定输出与关闭 / Monaco；退出附加 TUI 后第二个浏览器上下文复用原凭据登录，无新增申请或凭据；关闭并替换同端口 TLS 代理后原会话、HMR、业务 WSS 重连且第三个浏览器上下文可用原凭据登录；退出当前浏览器会话只失效该会话。原同机 HTTPS 与双域名 TLS 阶段保留并通过。输出 11 行 PASS。
- PRX-2 集成覆盖补充见[任务表](tasks.md#prx-2)：真实非回环 socket 的候选 / 启用 / 停用来源、Cookie 属性、授权与 CSRF、WS / HMR、换代理与换端口、停用 / 重启用 / 撤销 / 踢出、并发注册、脱敏审计及 schema 41 数据重启。
- PRX-4 其余门禁：`pnpm check` 退出 0；`pnpm build` 退出 0；`pnpm test:tui:pty` 19 场景 PASS；`pnpm test:e2e:auth` 完整复跑 23 passed；`pnpm test:e2e:prod` 23 passed；三组 Server 专项 143 / 218 / 23 项通过。

## 独立验收

待工作 Agent 交接后核对候选版本、复跑门禁和真实代理场景，记录偏差、阻塞项、未测范围与结论。工作 Agent 不填写独立复验列。
