# 152 管理面支持跨主机 HTTPS 反代

按[规格](spec.md)、[计划](plan.md)和[入口契约](../../docs/contracts/reverse-proxy.md)逐项执行。151 已验收。每次只做一个任务，开始时登记 STATUS，先写失败测试再实现。每项在本页记录红绿结果、命令与偏差，同步路线图和 STATUS，通过 pnpm check 后独立提交。交接材料写入[验收表](acceptance.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PRX-1 | 统一跨主机来源判定与限流 | ACC-20 | `done` |
| PRX-2 | 验证注册、登录、REST 与长连接 | PRX-1 | `done` |
| PRX-3 | 复现异机 Caddy 与容器访问 | PRX-2 | `done` |
| PRX-4 | 同步部署文档并交接验收 | PRX-3 | `done` |
| PRX-5 | 拒绝 HTTPS 反代入口显式冲突的 Origin 并重新交接 | PRX-4 | `done` |

2026-12-19，候选 `10694b3` 已通过[第二轮独立复验](acceptance.md#第二轮独立复验)，A1～A12 全部通过。

## PRX-1

预计 1 天，覆盖 A1、A8～A10。

- [x] 在 apps/server/test/security 固定 0.8.0 的合法异机请求被判 proxy_untrusted 的失败证据。补回环、非回环、容器、IPv6、端口、缺失与冲突头、裸 IP、非法套接字矩阵。区分正常无 Origin 的导航与要求 Origin 的操作。
- [x] 在 apps/server/src/security 的 access、guard、access-audit 中落地统一判定。保持 app.ts 全局 trustProxy 关闭。异机代理切换自报地址不能刷新限流额度。确认错误分类、审计脱敏、配置和默认监听不变。
- [x] 跑下方前两组定向测试。只替换 ADR-084 明确取代的旧断言，保留同机正例及其余拒绝场景。

## PRX-2

预计 1 天，覆盖 A2～A6、A8～A11。

- [x] 从 apps/server/test 的 api、pairing、webauthn、auth、ws、dev-web、ipc 覆盖实际路由。核对未登记、已启用、已停用三种来源。缺会话、无效 CSRF、跨来源、错误升级、伪称本机均须按原权限拒绝，含 /api/fs/directories。核对 Cookie 属性。
- [x] 测试注册中止与并发、登录提交前停用或撤销、A 与 B 隔离、重新启用、凭据撤销与会话踢出。原来源换代理保留凭据与有效会话，换外部端口需按新来源处理。使用 0.8.0 临时数据验证无需重置。
- [x] 发现遗漏时修复相应接线。若原路径已满足要求，保留新回归测试并说明。跑下方三组定向测试。

## PRX-3

预计 2 天，覆盖 A2～A7、A9～A12。

- [x] 扩展 apps/server/scripts/smoke-unified.ts 与 unified-tls-fixture.ts 等现有夹具，使用真实非回环连接。用真实浏览器、虚拟认证器和附加 TUI 验证一次批准、手输配对码、另一浏览器环境复用原凭据、退出 TUI 后登录和换代理后重连。验证业务 WSS、开发 HMR 与终端输入，等待 data-input-state=active，再断言指定输出与关闭。
- [x] 交付独立可复跑的真实 Caddy 验证步骤或脚本，列出前置条件、命令、隔离拓扑和清理方法。按[计划](plan.md)实测 Linux 后端、独立代理及容器网络，确认代理可达、第三方无法直连后端。保留同机对照。禁止在用户生产环境测试。
- [x] 跑构建、统一入口 smoke、TUI PTY、认证 E2E 和真实 Caddy 验证。将复现命令和脱敏结果填入验收表。环境不足时记录缺口，不得将模拟转发记为实测通过。

## PRX-4

预计 0.5 天，覆盖 A1～A12。

- [x] 核对 README.md、docs/guides/install.md、docs/guides/reverse-proxy.md、docs/architecture/security.md、docs/contracts 下受影响的入口与权限说明。先检查端口隔离，再给出两项配置和最小 Caddy 示例。说明共享限流、升级保留数据、回退、HTTPS_REQUIRED 和来源不匹配排查。保留旧决定的历史原文。
- [x] 按文档复跑示例和全部门禁，逐项填入验收表。区分当前结果、未测项与环境限制。提交后交给独立验收，切片保持待验收，不打 tag、不发布。

## PRX-5

预计 0.5 天，修复[首轮独立验收](acceptance.md#首轮独立验收)发现的 A9 偏差。保持原[反代入口契约](../../docs/contracts/reverse-proxy.md)和[REST 契约](../../docs/contracts/rest-api.md)。

- [x] 先为外部 HTTPS 入口补回归测试。在同一有效会话下，GET /api/projects 未带 Origin 或携带匹配值均应成功，显式携带其他来源须返回 403 ORIGIN_INVALID 并有可关联的脱敏审计。修正 apps/server/test/security/access.test.ts 里把反代 GET 来源冲突判为允许的断言，覆盖导航和 HEAD。
- [x] 在统一入口处理显式冲突。同机和异机反代一致。保留无 Origin 导航、合法读取、写操作及 WS/HMR 强制验证的规则。不要改动 151 的 localhost 直连下载场景或增加配置。
- [x] 复跑定向测试及下方门禁，记录实际结果，交回新候选独立复验。若宿主无私网 IPv4，明确列出跳过的非回环测试，不把提前返回计作实测。

### PRX-5 拒绝 HTTPS 反代入口显式冲突的 Origin

- 红：`pnpm --filter @larness/server exec vitest run test/security/access.test.ts test/security/cross-host-proxy.test.ts` 2 项失败 / 70 通过（共 72），失败原因均为反代入口放行显式冲突的 Origin：`access.test.ts` 中 GET / HEAD 携带其他来源被 `classifyAccess` 判为 `allowed: true, reason: null`；真实非回环会话下交叉 / 同机反代 `GET /api/projects` 冲突来源返回 200 而非 403 `ORIGIN_INVALID`。
- 修复：`apps/server/src/security/access.ts` 的 `checkOrigin` 增加「有 Origin 时必须精确匹配」模式，仅在转发 HTTPS 反代路径（同机与异机共用）启用；无 Origin 的 GET / HEAD 导航与合法读取仍沿用原授权，写操作与 WS/HMR 的 `requireOrigin` 规则不变；151 的 localhost 直连下载场景未改动，无配置、监听、接口或数据库变更。`access.test.ts` 移除允许冲突的旧断言，补同机 / 异机反代 GET、HEAD、导航、匹配与无 Origin 正例及写操作反例；`cross-host-proxy.test.ts` 新增真实非回环 / 同机反代会话回归：GET / HEAD 无 Origin 与匹配来源 200、冲突来源 403 `ORIGIN_INVALID`、GET / HEAD / 导航均拒绝并写按 `requestId` 可关联的脱敏 `security.access_denied`（`code/reason/method/requestId`，审计不含 Cookie 或冲突 Origin）。
- 绿：定向 72/72；三组 Server 专项 21 文件 / 143、25 文件 / 219、8 文件 / 23 全部通过；`pnpm check` 退出码 0（biome 927 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 234 文件（229 通过 + 5 跳过）/ 1383 通过 + 15 跳过，较 PRX-4 新增 1 项集成用例）；`pnpm build` 退出码 0；`test:smoke:init` 2 行 PASS；`test:smoke:unified` 11 行 PASS（含非回环跨主机 `peer=non-loopback-ipv4 local=non-loopback-ipv4`）；`test:tui:pty` 19 场景 PASS；`test:e2e:auth` 23 passed（4.3m，首跑通过）；`test:e2e:prod` 23 passed（2.8m，首跑通过）；`test:caddy` 首次因 Docker 守护进程未运行退出 1，启动本机 Docker Desktop 28.5.1 后原命令复跑 3 行 PASS + `CLEANUP cross-host caddy resources removed`（真实 Caddy 容器 / Linux 非回环后端流程）。
- 环境与未测：macOS arm64，Node v24.22.2，pnpm 10.34.9；宿主存在私网 IPv4，跨主机 / 非回环测试实际执行未跳过（`cross-host-proxy.test.ts`、`smoke-unified` 与 `test:caddy` 均有非回环连接证据）。未用两台物理机、公网域名 / 证书、0.8.0 旧二进制、Windows / Ubuntu / nginx 执行。PRX-1 偏差说明中「合法 GET 带不匹配 Origin 仍放行」的口径由本任务纠正，仅保留 151 localhost 直连行为。

## 串行验收命令

在仓库根目录运行。真实 Caddy 命令由 PRX-3 落地并追加在本节，独立于日常 pnpm check。

```bash
pnpm --filter @larness/server exec vitest run test/config.test.ts test/init test/tui test/ipc
pnpm --filter @larness/server exec vitest run test/security test/db test/auth test/pairing test/webauthn
pnpm --filter @larness/server exec vitest run test/api/pairing.test.ts test/api/webauthn.test.ts test/ws test/dev-web
pnpm check
pnpm build
pnpm test:smoke:init
pnpm test:smoke:unified
pnpm test:tui:pty
pnpm test:e2e:auth
pnpm test:e2e:prod

# 真实 Caddy + Linux 后端容器（独立于日常 pnpm check；需 Docker 守护进程、openssl 与先执行 pnpm build）
pnpm test:caddy
```

## 验收记录

### PRX-1 统一跨主机来源判定与限流

- 红：新增 / 改写 `test/security/access.test.ts` 与 `guard.test.ts` 后 `vitest run test/security/access.test.ts test/security/guard.test.ts` 共 36 项失败：合法异机 / 容器 / IPv6 请求返回 `proxy_untrusted` 而非候选条目；缺少本机 socket 地址被归为 `proxy_untrusted`；转发路径对 IP Host 仍返回无能力的 `https-candidate`；`peerAddress` 与 `rateLimitAddress` 缺失；伪造本机转发头的拒绝码仍为 `HTTPS_REQUIRED`；真实非回环 HTTP 连接下 bootstrap 被拒为 403。
- 绿：`access.test.ts + guard.test.ts` 75/75；PRX-1 前两组定向命令 `test/config.test.ts test/init test/tui test/ipc` 21 文件 / 143 项通过，`test/security test/db test/auth test/pairing test/webauthn` 24 文件 / 212 项通过；`pnpm check` 退出码 0（biome 924 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 232 文件 / 1375 通过 + 15 跳过）。全量首轮曾遇既有 `test/resources/m2-poc.test.ts` native watcher 超时，单文件 4/4 通过后复跑整仓通过。
- 实现：`classifyAccess` 在验证真实 `remoteAddress` / `localAddress` 与外部非 IP 域名 Host 后统一解释 `X-Forwarded-Proto: https` 与可选 `X-Forwarded-Host/Port/For`、`X-Real-IP`、`Forwarded`；拒绝 localhost / 裸 IP Host、缺失或非法 socket、缺失 / 矛盾 / 重复 / 链式转发头；保留同机回环正例、私网 / 公网回环规则、端口隔离与默认 443 规范化。`EntryDecision` 增加 `peerAddress`，`rateLimitAddress` 仅在同机回环转发时使用可信客户端地址，异机转发固定按实际 socket 对端限流（切换 `X-Forwarded-For` 不刷新额度）。移除 `proxy_untrusted` 原因，`entryRejectionCode` 仅把 `https_required` 映射为 `HTTPS_REQUIRED`，其余拒绝为 `ORIGIN_INVALID`；审计仍只写 `code/reason/method/requestId`。`app.ts` 未改，保持 `trustProxy: false`。
- 偏差与保留：对照现有 `test/api/files.test.ts` 与 151 契约，合法 GET 带不匹配 `Origin` 仍按 SameSite 会话保护读取，不改成拒绝（PRX-5 已纠正：反代入口显式冲突 `Origin` 须拒绝，仅 151 的 localhost 直连下载场景保持原行为）；写操作、专用握手与 `requireOrigin` 强制精确 Origin，无 Origin 导航 / GET 保持原授权。旧断言中仅替换被 152 取代的异机 `proxy_untrusted`、IP 转发候选与拒绝码分类；同机正例和其他拒绝场景保留。无配置、默认监听、数据库或依赖变更。

### PRX-2 验证注册、登录、REST 与长连接

- 测试新增：`apps/server/test/support/cross-host.ts`、`apps/server/test/security/cross-host-proxy.test.ts`（6 项）与 `apps/server/test/dev-web/cross-host.test.ts`（1 项），使用真实 `0.0.0.0` 监听与本机非回环 IPv4 socket 模拟独立主机上的反代，所有 HTTP / WS / HMR 请求都带真实 `X-Forwarded-Proto: https`、外部 Host 与 Origin；测试用限流器仅放宽额度，不改变生产默认。
- 红：新增套件首轮有测试夹具问题（dev-web 用例未创建 `devWebCache` 临时目录、两处计数 / 时点断言错误），修正夹具后出现 2 项真实失败：同机回环反代与跨主机反代下，持有外部 HTTPS 来源有效会话调用 `GET /api/fs/directories` 时，同机反代因 `request.ip` 为 `127.0.0.1` 被误判为本机目录浏览返回 200，违反「外部转发不能获得回环权限」；跨主机已因 socket 非回环返回 403。
- 修复：`apps/server/src/api/fs.ts` 不再用 `isLoopbackAddress(request.ip)`，改为只允许统一入口分类的 `request.accessEntry?.kind === "localhost"`；缺少入口或外部 / 转发来源一律 `403 FORBIDDEN`。其余实际路由接线无需修改，保留回归测试。
- 绿：`vitest run test/security/cross-host-proxy.test.ts test/dev-web/cross-host.test.ts` 7/7；PRX-2 三组定向命令：`test/config.test.ts test/init test/tui test/ipc` 21 文件 / 143 项，`test/security test/db test/auth test/pairing test/webauthn` 25 文件 / 218 项，`test/api/pairing.test.ts test/api/webauthn.test.ts test/ws test/dev-web` 8 文件 / 23 项；`pnpm check` 退出码 0（biome 927 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 234 文件 / 1382 通过 + 15 跳过）。
- 覆盖：未登记 / 已启用 / 已停用三种来源的 bootstrap、公开壳、注册、登录、REST、WS 与 dev HMR；注册拒绝 / 错码 / 过期 / 兑换后未验证前的来源与会话状态；enrollment / session / 登录 / 退出 Cookie 的 `Secure`、`HttpOnly`、`SameSite=Lax`、`Path`、`Max-Age` 与清除；缺会话、无效 CSRF、跨来源写与升级、普通 API 携带伪 `Upgrade`、纯 GET `/ws`、缺失 Origin 的 WS / HMR；跨主机与同机回环反代下 `/api/fs/directories` 和自报 `127.0.0.1` 均拒绝；WS 实时连接、退出关闭（1008）、禁用立即断线、重新启用旧会话不复活、原凭据重新登录、换代理 IP / 自报客户端地址保留凭据与有效会话、换外部端口成为候选新来源；双域名与 localhost 隔离、会话踢出只断目标会话、凭据撤销只断该凭据并保持其他来源有效、审计不含令牌 / 配对码；矛盾 / 缺失转发头与裸 IP / localhost 伪装拒绝且审计脱敏；并发首次注册仅一次 201 + 一次 410；重启前 schema 41、无新迁移、配置与项目 / 凭据 / 启用及停用来源保留，停用来源继续拒绝且重新启用后旧会话不复活。
- 沿用与未测：登录提交前停用 / 撤销竞态由既有 `test/webauthn/login-concurrency.test.ts` 覆盖并在本组通过；未运行 0.8.0 旧二进制，升级兼容性用与 0.8.0 相同的 schema 41 临时数据与仓库迁移验证。未跑 `pnpm build`、smoke、TUI PTY、浏览器 E2E、Windows / Ubuntu。

### PRX-3 复现异机 Caddy 与容器访问

- 夹具扩展：`apps/server/scripts/unified-tls-fixture.ts` 增加 `targetHost` / `listenHost` / `listenPort` / `localAddress` 选项，保留同机默认行为；`apps/server/scripts/smoke-unified.ts` 新增 `runCrossHostTlsSequence`：以 `server.host=0.0.0.0`、私网 IPv4 上游和真实浏览器 / 虚拟认证器 / 附加 PTY TUI（node-pty）验证候选人页面与刷新不申请、TUI 详情显示外部来源与默认取消后一次批准、手输配对码、注册启用与 Secure Cookie、业务 WSS / 开发 HMR / 终端 `data-input-state=active` 后指定输出并关闭 / Monaco；退出附加 TUI 后用第二浏览器上下文复用原凭据登录，无新增申请或凭据；关闭并以相同端口启动替换 TLS 代理后原会话与 HMR / WSS 重连、第三浏览器上下文仍可用原凭据登录；退出仅撤销当前会话。通过 OS 连接表（`lsof`）断言后端实际接受非回环到非回环 IPv4 连接（证据输出脱敏为 `peer=non-loopback-ipv4 local=non-loopback-ipv4`）。
- 真实 Caddy 脚本：新增 `scripts/verify-cross-host-caddy.mjs` 与根命令 `pnpm test:caddy`。前置条件为 Docker 守护进程运行、已执行 `pnpm build`、本机有 `openssl` 与 Playwright Chromium；脚本临时 `npm pack` 候选包，构建并运行 Linux `node:24-bookworm` 后端容器（两项配置 `0.0.0.0:3210`，不发布宿主端口）与独立 `caddy:2.11.9` 容器（后端私有网络 + 边缘网络，最小 `reverse_proxy` / 清理转发头规则与临时自签证书），第三容器仅在边缘网络；实测代理容器可达后端、第三容器无法将 `backend` 解析为后端容器地址或直连后端容器 IP:3210（PRX-4 复跑时修正脚本以兼容外部通配 DNS）、后端 Linux `/proc/net/tcp` 显示与 Caddy 的非回环建立连接，真实 Chromium 经 Caddy 完成候选页面、一次本机 IPC 批准与手输配对码、注册、Secure Cookie、REST 与 WSS；脚本 finally 清理容器 / 网络 / 本次构建镜像 / 临时目录。脚本不改用户生产代理、防火墙、域名、数据目录或 PM2。
- 结果：`pnpm build` 退出 0；`pnpm test:smoke:unified` 退出 0（11 行 PASS，含新增跨主机阶段与原有同机 HTTPS / 双域名阶段）；`pnpm test:caddy` 退出 0（`PASS caddy ready`、`PASS caddy network isolation`、`PASS caddy Linux backend browser flow: CONNECTED peer=non-loopback-ipv4 local=non-loopback-ipv4`、`CLEANUP cross-host caddy resources removed`）；`pnpm test:tui:pty` 19 场景 PASS；`pnpm test:e2e:auth` 23 passed（4.3m）。
- 偏差与未测：真实 Caddy 验证在 macOS arm64 的 Docker Desktop Linux 容器 / 隔离桥接网络完成，不是两台物理机或独立 Linux 主机；使用一次性自签证书与测试域名，未验证公网 DNS / 真实证书；Caddy 脚本审批走容器内本机 IPC，真实附加 TUI 批准与手输码由 smoke-unified 覆盖；未在 Windows / Ubuntu 实机复跑。证据见[验收表](acceptance.md#prx-3-真实-caddy-与跨主机验证)。

### PRX-4 同步部署文档并交接验收

- 文档核对与同步：重写 `docs/guides/reverse-proxy.md`，先说明端口隔离（防火墙 / 安全组 / 隔离网络 / 容器网络 / 加密链路，Larness 不验证），再给出 `server.host` / `server.port` 两项最小配置、最小 Caddy 示例与同机对照，并说明 nginx 示例、首次注册与来源登记、停用 / 启用 / 凭据、异机共享按 socket 对端限流、本机专用接口边界、`HTTPS_REQUIRED` / `ORIGIN_INVALID` / `UNAUTHENTICATED` / `CSRF_INVALID` / `RATE_LIMITED` 排错、从 0.8.0 升级保留数据与回退步骤。同步 `README.md`、`docs/guides/install.md`、`docs/architecture/{security,overview}.md`、`docs/contracts/{reverse-proxy,management-access,rest-api,runtime-entry,ws-events}.md`、`docs/known-limitations.md` 与 `docs/security/review.md`；`management-access.md` 末尾保留 0.8.0 原同机限定原文与历史指针，未修改 ADR-082 / 083 / 084。
- 诊断文案：`apps/server/src/doctor.ts` 去除「requires a same-host HTTPS reverse proxy / temporary LAN pairing」，改为同机 / 跨主机 / 容器反代与非回环监听不误报，并明确 Larness 未验证部署网络隔离。红：`test/status.test.ts` 新增断言在旧文案上失败（`same-host`、`temporary LAN pairing`）；绿：`test/status.test.ts` 19/19。文档中两项最小配置用构建产物 `0.0.0.0:<临时端口>` 实测 `start` / `status` / `doctor` / `stop` 退出码均 0，输出 `Origins none (unregistered)` 与诊断非回环监听说明；最小 Caddyfile 片段经 `caddy:2.11.9` `caddy validate` 退出 0（仅空格缩进格式提示），真实端到端由 `pnpm test:caddy` 覆盖。nginx 本机不可用，仅静态核对未执行。
- 门禁复跑（退出码均 0）：三组 Server 专项 21 文件 / 143 项，25 文件 / 218 项，8 文件 / 23 项；`pnpm check`（Biome 927 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 234 文件（229 通过 + 5 跳过）/ 1382 通过 + 15 跳过）；`pnpm build`；`pnpm test:smoke:init`（2 行 PASS）；`pnpm test:smoke:unified`（11 行 PASS）；`pnpm test:tui:pty`（19 场景 PASS）；`pnpm test:e2e:auth`（首跑 22/23，`m1.spec.ts` 页面 reload 后模块加载失败；单测复跑通过后原命令完整复跑 23 passed / 4.4m）；`pnpm test:e2e:prod`（23 passed / 2.9m）；`pnpm test:caddy`（修正后 3 行 PASS + `CLEANUP cross-host caddy resources removed`）。
- 门禁发现与修复：`pnpm test:caddy` 首跑及复跑在隔离断言失败（`dnsBlocked:false, directBlocked:true, proxyStatus:200`），原因是宿主外部通配 DNS 将单标签 `backend` 解析到无关地址而非后端容器 IP；`scripts/verify-cross-host-caddy.mjs` 改为断言解析结果不包含真实后端容器地址，同时保留第三方直连后端 IP:3210 被阻断与经 Caddy 代理 200 的对照，复跑通过。
- 交接与偏差：`specs/152-reverse-proxy/acceptance.md` 已逐项填写 A1～A12 工作 Agent 证据与候选环境 / 拓扑 / 门禁 / 失败复跑 / 未测项，独立复验列保持「待验」；spec 保持 `ready`，切片未标 done，不打 tag、不发布。未测：两台物理机 / 独立 Linux 主机 / 真实公网域名与证书、0.8.0 旧二进制升级或回退、Windows / Ubuntu 全套复跑、nginx 示例执行、Caddy 脚本中的真实 TUI 审批（真实 TUI 由 smoke-unified 覆盖）。
