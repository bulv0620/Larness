# 151 独立验收表

**2026-12-19 首轮独立验收未通过。** 候选 `b8ba317` 已退回。下方工作 Agent 交接记录保留原文，独立结果见[首轮退回依据](#首轮退回依据)。

## 第二轮交接要求

**待独立验收。** 2026-12-19 用户确认 [ADR-083](../../docs/adr/ADR-083-domain-passkeys.md)。以[修订后的 A1～A20](spec.md#验收场景)为准。保留下方首轮原文及失败证据，旧编号含义只适用于首轮。旧私网成功场景被 A4 拒绝和 A5 HTTPS 终端场景共同取代。工作 Agent 已完成 ACC-16 并在此填写候选提交、环境、证据路径、结果与未跑项；最终结论由独立验收者填写。

| 场景 | 必交证据 | 独立复验 |
|---|---|---|
| A1～A3 | 双模式初始化、仅两项配置、80 与 3210 来源规范化、回环 IP 提示、localhost 注册和登录 | 待验 |
| A4～A6 | 私网 HTTP 实际拒绝、HTTPS 项目事件和终端输入权就绪后的指定回显、关闭、普通 API 与 WS/HMR 鉴权及拒绝审计 | 待验 |
| A7～A9 | 两个真实 TLS 测试域名与 localhost 同时在线。批准及兑换后仍无会话，注册后重启，单独停用和重新启用，跨 RP 拒绝，另一域名持续收发 | 待验 |
| A10～A11 | 0040 升级、原凭据和项目、缺版本、失败回滚、并发与离线。旧凭据登录和新注册分开记录 | 待验 |
| A12～A14 | 空态、已有凭据主登录和角落注册的桌面及窄屏截图。真实本机允许或拒绝、手输码、取消与重试。甲注册后乙无站点数据，复用同一虚拟凭据，TUI 离线，申请数和凭据数均不增加 | 待验 |
| A15～A16 | 双浏览器撤销、最后一枚撤销、独立会话、重复提交、错误配对码和次数上限、过期、跨浏览器兑换拒绝、旧协议及旧临时会话拒绝 | 待验 |
| A17 | localhost、双域名、同名机器、长名称的注册 options 断言。只展示脱敏名称。单列真实 iPhone「密码」及跨设备流程的实测或未测状态，不以虚拟认证器代替真机结论 | 待验 |
| A18 | 实际 TUI 踢出甲，共享登录的两个标签页同步失效，乙保持有效。核对 REST、WS、HMR、计数、无需重新注册即可登录 | 待验 |
| A19 | 两枚同域同名凭据，一枚多会话。实测撤销一枚的影响范围、最后一枚的警告与取消、歧义关联拒绝及审计 | 待验 |
| A20 | 前台和附加两种模式的真实 PTY 记录，两页的列表、详情、空态、默认取消与窄屏。补 IPC 重复请求、过期、并发失效、超时及失败回滚测试 | 待验 |
| 门禁 | [完整命令表](tasks.md#验证命令与记录)串行结果，包含 auth 命令输出与 unified 后半段，记录首轮各问题的处理结果 | 待验 |


### 第二轮工作 Agent 交接（ACC-16）

- 候选分支、提交及基线：分支 `task/151-access-config`；起点 `d37d65e`（ACC-10 后）→ ACC-11 `9252fb2` → ACC-12 `a5ca3c3` → ACC-13 `43f4c59` → ACC-14 `3aa2dcc` → ACC-15 `894ad23` → ACC-15a `669d0f9` → ACC-16 `feat(access): complete multi-domain browser verification and docs (ACC-16)`（候选提交为本记录与证据所在提交，独立验收者以 `git rev-parse HEAD` 固定）。未发布、未打 tag，切片未标 done。
- 环境：macOS arm64；Node v24.22.2；pnpm 10.34.9；Python 3.13.5；OpenSSL 3.0.16。Chromium 由 Playwright 1.65.0 驱动，`e2e-auth`/`smoke-unified` 使用一次性虚拟认证器（ctap2 internal resident key + UV）和系统临时目录；`smoke-unified` HTTPS 使用一次性自签证书（SAN `agent.example.test` / `other.example.test`）与仅监听 `127.0.0.1` 的同机 TLS 反代；LAN 场景使用本机 RFC 1918 IPv4 接口直连真实 Chromium；未使用真实域名、证书或用户数据目录。
- 最终串行命令结果：
  - `pnpm check` 退出 0：Biome 923 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 231 文件（226 通过 + 5 跳过）/ 1342 通过 + 15 跳过。
  - `pnpm build` 退出 0。
  - `pnpm test:smoke:init` 退出 0（2 行 PASS）。
  - `LARNESS_UNIFIED_RECORD_DIR=specs/151-access-config/evidence pnpm test:smoke:unified` 退出 0，9 行 PASS：HTTP same-directory dev→built→dev；browser management（两个独立上下文共用同一 Passkey，A 两标签共享会话，B 独立会话，IPC 踢出 A 后 A 两标签 WS/HMR 关闭且 REST 401、B 持续有效、A 原 Passkey 重登无需申请且凭据/设备数不变，撤销 Passkey 后全部会话结束并回到主注册）；LAN HTTP real browser 仅 HTTPS 提示、配对/Passkey/会话/业务 API/WS 全拒绝；HTTPS same-directory dev→built（含等待终端输入权后输入、断言指定输出并关闭，以及业务 WS、HMR、Monaco/CSP、秘密解密与撤销）；legacy 全旧键拒绝不修改文件与两项最小配置双模式；unified entry acceptance。
  - `LARNESS_TUI_RECORD_DIR=specs/151-access-config/evidence pnpm test:tui:pty` 退出 0，17 场景 PASS（含前台 `management` 的 Passkey/登录会话列表、详情、默认取消、撤销后只读与另一凭据保留、踢出后空态；新增 `attached` 后台服务附加模式两页与退出面板不停止服务）。
  - `pnpm test:e2e:auth` 最终全量 23 passed（4.4m）。首个全量运行 22/23：`terminals.spec.ts` M2-9 第 7 个 tab 15 秒内未出现；该单测单独复跑通过，随后全量再次通过。`pnpm test:e2e:prod` 23 passed（2.8m）。
- 证据：[HTTP dev](evidence/http-1-dev.png)、[HTTP built](evidence/http-2-built.png)、[HTTP 回 dev](evidence/http-3-dev.png)、[HTTPS dev](evidence/https-1-dev.png)、[HTTPS built](evidence/https-2-built.png)、[LAN 私网拒绝](evidence/lan-reject.png)；首轮 `lan-1-ui.png` 仅保留作历史，不再代表当前行为。TUI 脱敏转录：[概览 100×30](evidence/overview-100x30.txt)、[概览 80×24](evidence/overview-80x24.txt)、[日志 100×30](evidence/logs-100x30.txt)、[日志 80×24](evidence/logs-80x24.txt)、[审计 100×30](evidence/audit-100x30.txt)、[审计 80×24](evidence/audit-80x24.txt)、[空间不足 60×16](evidence/small-60x16.txt)、[Passkey 详情](evidence/passkeys-detail-100x30.txt)、[Passkey 确认](evidence/passkeys-confirm-100x30.txt)、[撤销后只读](evidence/passkeys-revoked-100x30.txt)、[会话列表](evidence/sessions-list-100x30.txt)、[会话详情](evidence/sessions-detail-100x30.txt)、[会话确认](evidence/sessions-confirm-100x30.txt)、[会话空态](evidence/sessions-empty-100x30.txt)、[附加概览](evidence/attached-overview-100x30.txt)、[附加 Passkey 页](evidence/attached-passkeys-100x30.txt)、[附加 Passkey 详情](evidence/attached-passkey-detail-100x30.txt)、[附加会话页](evidence/attached-sessions-100x30.txt)、[附加退出确认](evidence/attached-exit-100x30.txt)。全部为临时 fixture 输出；不含配对码、Cookie、令牌、密钥或原始 WebAuthn credential ID。
- 对应覆盖与偏差：A1～A3/A7/A10～A12 的配置、来源规范化、注册事务与 UI 由 smoke/PTY/E2E 及服务端测试覆盖；A4 LAN 真实浏览器拒绝与 A5 HTTPS 终端/业务事件由 `smoke-unified` 覆盖，A6/旧协议/临时会话拒绝由安全回归测试覆盖；A13～A15/A18～A20 的双上下文、同会话双标签、会话踢出、撤销凭据、最后一枚提示与审计由 `test:smoke:unified`、`test:tui:pty`、`test/ipc/management.test.ts`、`test/webauthn/service.test.ts`、`test/ws/server.test.ts` 覆盖；A8/A9/A16/A17 的多来源并发/停用启用/跨 RP/身份名称由 `test/security/origin-registration.test.ts`、`test/security/request-chain.test.ts`、`test/security/no-temporary-sessions.test.ts`、`test/webauthn/{identity,service}.test.ts` 覆盖。E2E 过程中顺带修复退出登录后同址页面未刷新到登录态的问题（`useLogout` 退出成功后整页回到 `/`）。
- 未跑项与限制：未在 Windows / Ubuntu 复跑全套；未用真实 iPhone/系统密码管理器或第二台物理设备（LAN 为本机 RFC 1918 接口真实 Chromium；A17 真机显示、跨设备同步与 A8 两个真实 TLS 域名的浏览器并发未实机演示，由自签 TLS fixture 单域往返与集成测试覆盖）；未使用真实公网域名/证书；未发布、未打 tag。最终验收结论由独立验收者填写。

## 工作 Agent 交接

- 候选分支、提交及基线：分支 `task/151-access-config`；基线 `c04e3fb`（ACC-5）；候选提交为本文件与交接证据所在提交 `feat(access): complete browser compatibility, docs and verified handoff (ACC-6)`（独立验收者以 `git rev-parse HEAD` 固定候选提交）。实现链：ACC-1 `7e9fe5a` → ACC-2 `6ee4937` → ACC-3 `fe472a2` → ACC-4 `57011ca` → ACC-5 `c04e3fb` → ACC-6。未发布、未打 tag。
- OS、Node、pnpm、浏览器、测试网络和反代拓扑：
  - macOS 27.0.1 arm64，Node v24.22.2，pnpm 10.34.9，Python 3.13.5，OpenSSL 3.0.16，Playwright 1.65.0 / HeadlessChrome 158（Chromium headless shell），虚拟认证器 ctap2 internal resident key + UV。
  - 测试网络：`test:e2e:auth` 与 `smoke-unified` 的 dev 拓扑均为同源 managed Vite（Server 公开端口承载 API、静态/页面转发与 HMR，不再用 5173→3210 跨端口代理）；`test:e2e:prod` 为同源内置 dist。`smoke-unified` 的私网浏览器场景使用 `host=0.0.0.0` + 本机 RFC 1918 IPv4 接口（192.168.x.x）直连，Chromium 确认 `isSecureContext=false`、`crypto.randomUUID` 与 `navigator.clipboard` 不可用。HTTPS 场景使用临时自签证书（SAN `agent.example.test` / `other.example.test`）和仅监听 `127.0.0.1` 的同机 TLS 反向代理，外部端口 ≠ Server 监听端口，代理覆盖 `X-Forwarded-Proto: https` / `X-Forwarded-For` 并保留 Host；测试 Chromium 仅用 `--host-resolver-rules`、`--proxy-server=direct://` 和 `ignore-certificate-errors` 访问临时测试域名，未修改系统代理或证书信任。
- 红绿测试记录、整仓检查、构建、真实认证与生产 E2E 命令和结果：
  - 红/修复记录：旧 Web 直接调用 `crypto.randomUUID()` 与 `navigator.clipboard.writeText()`，在非安全上下文无降级（新增 `browser.test.ts` 与私有 LAN 真实浏览器场景验证降级）；status/doctor/CLI/TUI 旧字段为 `publicUrl` 且不展示反代/绑定状态；旧 E2E 用 Vite 5173→Server 3210 跨端口，不符合新入口；真实 smoke 首轮依次暴露系统代理拦截测试域名（`ERR_CONNECTION_CLOSED`）、Playwright request context 不继承测试域名解析、受管 Vite HMR 仍写死内部 localhost 目标（HTTPS 无 HMR）、legacy 样例仍含完整旧配置；PTY `startup-failure` 因启动失败未关闭 preview 网关导致进程不退出。均已修复并保留断言：Vite 客户端 HMR 改为连接当前页面 origin，测试浏览器绕过本机系统代理并仅对临时证书例外，legacy 样例改为全部移除键 + 两项最小配置，`startServer` 失败路径关闭 preview 网关并加回归测试。
  - `pnpm check`：退出 0。Biome 906 文件；Web 71 文件 / 524 项通过；Agent 8 文件 / 80 通过 + 1 跳过；Server 215 文件通过 + 5 跳过（220 文件）/ 1279 项通过 + 15 跳过（1294 项）。
  - `pnpm build`：退出 0（server 四入口 + web 构建；保留既有 chunk 体积提示）。
  - `pnpm test:smoke:init`：退出 0，`PASS: built runtime applies password-free initialization and reconnects on the new port`、`PASS: built runtime recovers committed settings before reading a broken config file; historical hash retained`。
  - `pnpm test:smoke:unified`（`LARNESS_UNIFIED_RECORD_DIR=specs/151-access-config/evidence`）：退出 0，HTTP 同目录 dev → built → dev、真实私网 HTTP 浏览器（allow_once + 项目/会话/消息/WS/终端，trust 与 Passkey 被拒）、HTTPS 候选域名确认 + Passkey + Secure Cookie + WSS/HMR + dev → built、legacy 移除键拒绝与两项最小配置双模式共 8 行 PASS。
  - `pnpm test:tui:pty`：退出 0，15 个真实 PTY 场景全部 PASS（含初始化向导、配对、日志/审计、小尺寸、dev 故障、server-exit、startup-failure 及 60×16 / 80×24 布局记录）。
  - `pnpm test:e2e:auth`：23 passed（4.2m，真实 Server + 同源 managed Vite + 虚拟认证器）。
  - `pnpm test:e2e:prod`：23 passed（2.7m，真实 Server + 内置 dist）。
  - 已脱敏界面/终端证据：[HTTP dev](evidence/http-1-dev.png)、[HTTP built](evidence/http-2-built.png)、[HTTP 回 dev](evidence/http-3-dev.png)、[私网 LAN 工作台](evidence/lan-1-ui.png)、[HTTPS dev](evidence/https-1-dev.png)、[HTTPS built](evidence/https-2-built.png)、[TUI 概览 100×30](evidence/tui-overview-100x30.txt)、[TUI 概览 80×24](evidence/tui-overview-80x24.txt)、[TUI 空间不足 60×16](evidence/tui-small-60x16.txt)。截图为临时 fixture 的工作台，无配对码、Cookie、密钥或真实域名；证据目录不含配对码转录。
- 临时数据目录、测试 HTTPS 代理、最小凭据样例的复现及清理步骤：
  - 复现：`pnpm check`、`pnpm build`，再依次运行 `pnpm test:smoke:init`、`pnpm test:smoke:unified`、`pnpm test:tui:pty`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`（auth/prod 共用 `scripts/e2e-server.ts` 与 `test-results/e2e-data-dir`，按序运行）。可设 `LARNESS_UNIFIED_RECORD_DIR=specs/151-access-config/evidence` 刷新脱敏截屏，`LARNESS_TUI_RECORD_DIR=<临时目录>` 刷新 TUI 转录。
  - `smoke-unified`：只在 `os.tmpdir()` 创建 `larness-unified-smoke-*` 临时工作区与数据库，`openssl` 仅在该临时目录生成一次性自签 `tls/fixture.key` / `.crt`（SAN 测试域名），TLS 代理只监听 `127.0.0.1` 临时端口；finally 关闭浏览器/代理并删除整个临时目录。最小凭据仅使用 `sk-unified-test-only-never-real` 写入临时库，用于验证密文可解密且 API/日志不泄漏；配对码只保存在进程内 `hiddenValues` 并脱敏错误输出。`smoke-init` / `tui-pty` / E2E 同样使用系统临时目录与临时空闲端口，E2E SIGTERM 时删除临时数据目录。
  - 异常中断后的清理：确认无残留 `larness` 测试子进程（`ps` 中 `larness-unified-smoke-*` / `larness-e2e-*` / `larness-pty-*`）后，删除 `os.tmpdir()` 下 `larness-unified-smoke-*`、`larness-init-smoke-*`、`larness-e2e-*`、`larness-tui-pty-*`、`larness-pty-cache-*`、`larness-vite-cache-*`；不触碰用户数据目录、系统代理、系统证书信任或 `apps/*/dist` 以外的源码。若 E2E 留下 `test-results/e2e-data-dir` 指向的临时目录可一并删除（该文件为测试夹具定位文件）。
- 已知偏差、未跑项、恢复方法：
  - 仅验证 macOS arm64；Windows / Ubuntu 未在本轮复跑。独立验收者如覆盖其他平台，需注意 `TTY` / Chromium / 临时证书与空闲端口行为。
  - A4/A5 的真实浏览器私网场景在本机经 RFC 1918 接口（非回环地址）直连并确认非安全上下文，未使用第二台物理设备或独立网络命名空间；协议层真实 TCP 测试另见 `test/security/request-chain.test.ts` 的 RFC 1918 用例。按独立验收表建议用另一设备复核。
  - A7 使用临时测试域名与自签证书，未使用真实公网域名或用户证书；A8/A9 的域名换绑/并发/旧连接关闭由真实 HTTP/WS 集成测试（`test/security/request-chain.test.ts`）、API/IPC/TUI 测试和迁移测试覆盖，`smoke-unified` 的浏览器流程覆盖候选确认、重启沿用与模式切换，不包含第二个真实浏览器域名的换绑演示。
  - 中途一次 Web 全量并行的 `FileTreePanel.test.tsx` happy-dom worker 报 SIGABRT（单文件及随后复跑均通过，最终 `pnpm check` 全绿）；未修改测试配置或放宽断言。若独立环境内存较紧，可先单独复跑该文件或限制 Vitest worker 验证是否为环境抖动。
  - 顺带修复：`startServer` 失败路径未关闭已启动的 preview 网关，导致启动失败进程持有句柄不退出（被 PTY `startup-failure` 暴露）；已在外层持有并关闭 preview，并在 `test/startup.test.ts` 增加端口释放断言。属 ACC-6 端到端验证必需修复，未扩大产品范围。
  - 恢复方法：若需回到验收前状态，回退 ACC-6 提交即可保留 ACC-1～ACC-5 数据迁移/入口实现；旧配置没有兼容层，按旧键错误提示改为两项配置；数据库迁移备份沿用现有 pre-upgrade backup。当前不发布、不打 tag，等待独立验收结论。

## 独立复核

对照 [A1–A11](spec.md#验收场景) 和[契约](../../docs/contracts/management-access.md)。验收者自行复现，记录命令、观察值及证据位置，所有凭据、二维码、Cookie、配对码和真实域名均脱敏。

| 场景 | 复核动作 | 实现证据 | 独立结论 |
|---|---|---|---|
| A1、A2 | 空目录和最小 JSON 分别启动，核对 TUI、文件、实际监听、环境优先级、非法输入与重启 | `apps/server/test/config.test.ts`（默认/两项 JSON/环境覆盖/旧键/非法输入/序列化）、`test/init/service.test.ts`、`test/ipc/init-integration.test.ts`、`smoke-init`、`smoke-unified` 最小 JSON dev↔built、TUI 概览转录与 `test/cli/format.test.ts` / `test/tui/init-settings.test.ts` | 默认和两项配置通过。端口 80 退回 ACC-9 |
| A3 | localhost 虚拟认证器注册再登录，127.0.0.1 临时配对；检查 REST、WS、HMR、终端和撤销 | `e2e-auth/auth.spec.ts`、`terminals.spec.ts`、`m1.spec.ts`（23/23，auth 与 prod）、`smoke-unified` HTTP dev→built→dev（HMR/WS/Monaco/撤销）、`test/security/request-chain.test.ts` localhost 与 127.0.0.1 用例、`test/dev-web/vite.test.ts`、[HTTP 截图](evidence/http-1-dev.png) | 本机认证与 WS 套件通过。127.0.0.1 完整浏览器流程待补，见 ACC-10 |
| A4、A5 | 用另一设备或隔离网络中的真实浏览器直连私网 IP，确认非安全上下文、明文警示、临时配对、发消息、实时回执、打开终端、拒绝持久信任 | `smoke-unified` `PASS LAN HTTP real browser`（host 0.0.0.0 + RFC1918 IP，`isSecureContext=false`、无 `crypto.randomUUID`/Clipboard API、缺失确认/trust/Passkey 拒绝、allow_once、项目/会话/消息/WS/终端）、`apps/web/src/lib/browser.test.ts`、`test/security/access.test.ts` RFC 1918 边界、`test/security/request-chain.test.ts` 私网真实 TCP/WS、`test/tui/pairing-access.test.ts` 明文警示与隐藏始终允许、[LAN 截图](evidence/lan-1-ui.png) | 配对与消息通过。终端回显连续两次失败。未完成第二设备或隔离网络验证 |
| A6 | 验证公网 HTTP、伪造代理、错端口、跨来源兑换、无会话、CSRF 和 WS 拒绝，检查日志和审计 | `test/security/access.test.ts`、`test/security/guard.test.ts`、`test/security/request-chain.test.ts`（真实 HTTP/WS，错端口/跨来源/无会话/CSRF/伪造或矛盾转发头/审计脱敏）、`test/api/pairing-access.test.ts` | 退回 ACC-7。公共鉴权例外未限定路由 |
| A7 | 实际同机 TLS 反代至回环端口，使用测试域名、WSS、Secure Cookie 和虚拟认证器完成首次配对、再登录与重启 | `smoke-unified` HTTPS dev→built（临时同机 TLS 代理、测试域名 `agent.example.test`、候选确认对象、兑换绑定、Secure Cookie、WSS/HMR、Passkey 注册/退出/再登录、重启沿用；[https dev](evidence/https-1-dev.png)、[https built](evidence/https-2-built.png)）、`test/api/pairing-access.test.ts`、`test/security/request-chain.test.ts` | 独立 TLS 测试通过注册、确认与再登录。完整 HTTPS HMR 流程待复验 |
| A8、A9 | 测试第二域名取消、并发、换绑、旧连接关闭、跨域材料拒绝、原域名恢复登录 | `test/pairing/access-binding.test.ts`（确认对象、版本冲突、事务回滚、并发、换绑失效、原凭据保留）、`test/api/pairing-access.test.ts`、`test/ipc/pairing-access.test.ts`、`test/tui/pairing-access.test.ts`（新旧来源/默认取消/换绑影响）、`test/security/request-chain.test.ts`（候选隔离与旧 WS 提交后关闭）、`test/db/management-access-migration.test.ts` | 集成测试和双域名 Chromium 换绑通过 |
| A10、A11 | 旧键一次性报错，替换为最小配置，原域名重新确认后验证原凭据和项目保留。另测新格式初始化恢复、写入失败与 TUI 离线 | `test/config.test.ts` 旧键错误不打印值；`smoke-unified` legacy 全旧键不变更拒绝 + 两项最小配置双模式；`test/init/service.test.ts`（版本 2 恢复、版本 1 拒绝、回滚、历史哈希）；`test/db/management-access-migration.test.ts`（项目/凭据/RP 保留）；`test/security/request-chain.test.ts` 原域名确认；`test/status.test.ts` 损坏绑定诊断与 doctor fail；`test/pairing/access-binding.test.ts` 损坏/失败关闭；`test/startup.test.ts` 失败清理；PTY 初始化/恢复/离线/退出场景 | A10 实测通过。A11 版本缺失时判为正常，退回 ACC-8 |
| 门禁 | 复跑[任务表](tasks.md#验证命令与记录)命令，核对实际改动、契约、范围、升级备份和剩余风险 | 交接记录中的完整命令表结果；`pnpm check`（Web 524、Agent 80+1 skip、Server 1279+15 skip）、`pnpm build`、smoke-init、smoke-unified、tui-pty 15、e2e:auth 23、e2e:prod 23 全部退出 0；证据目录为脱敏临时 fixture 输出 | 未通过。unified 两次失败，auth 22/23，单项重跑通过 |

## 首轮退回依据

候选 `b8ba3175965310e07c8f112f9702eb3c1926cb5f`，规格基线 `bf5cc63`，macOS arm64，Node 24.22.2，pnpm 10.34.9。独立复核仅改文档。用户确认交回工作 Agent 修复，保留原验收标准。

1. **ACC-7 / A6，发布阻塞。** 静态审查 [guard.ts](../../apps/server/src/security/guard.ts) 第 135–139 行。全局 onRequest 在入口分类前依据升级请求头直接返回，未核对实际路由或握手状态。专用 preValidation 仅覆盖 [业务 WS](../../apps/server/src/ws/server.ts) 和[开发 HMR](../../apps/server/src/dev-web/routes.ts)，普通 REST 处理器依赖全局检查。不能据此保证所有受保护路由均执行入口、会话与 CSRF 校验。WS 握手拒绝分支也缺少与入口拒绝对应的脱敏审计。此结论来自代码审查，未对真实实例尝试未授权访问。
2. **ACC-8 / A11。** 在迁移至 40 的临时空库只设置外部来源，缺失绑定版本。正常新库应是未绑定、版本 0，首次绑定写入的版本至少为 1。[getAccessBinding](../../apps/server/src/db/repositories/access-binding.ts) 返回了已绑定来源和版本 0，[inspectAccessBinding](../../apps/server/src/db/inspect.ts) 同时返回 ok=true。对这种不完整状态应拒绝使用并报告损坏。
3. **ACC-9 / A1、A2。** 以 resolveConfig → 浏览器 URL 标准化 → classifyAccess → isPairingTrustAvailable 作纯函数对照。3210 返回 true。80 时 [deriveWebAuthn](../../packages/shared/src/config.ts) 保留显式 :80，浏览器和入口判定得到 http://localhost。入口允许 Passkey，[配对服务](../../apps/server/src/pairing/service.ts) 却判定 trustAvailable=false。未占用系统 80 端口。
4. **ACC-10 / A4、A5。** 两次 `pnpm test:smoke:unified` 都通过 HTTP dev → built → dev，并在本机私网 IPv4 经真实 Chromium 走到终端，均以 `FAIL LAN terminal: LAN terminal output missing` 退出 1。按 AGENTS.md 第 9 条停止重试。脚本 [smoke-unified.ts](../../apps/server/scripts/smoke-unified.ts) 第 510–523 行等待终端 ID 后立刻输入；[LiveTerminalView.tsx](../../apps/web/src/features/terminals/LiveTerminalView.tsx) 在未取得输入权时不会发送输入。先验证输入权时序，现有证据不能断定是脚本竞态还是实际终端缺陷。两次均未执行该脚本后半段 HTTPS 和旧配置场景。

## 独立验证记录

- `pnpm check` 退出 0，Web 524 通过，Agent 80 通过 / 1 跳过，Server 1279 通过 / 15 跳过。`pnpm build`、`pnpm test:smoke:init`、`pnpm test:tui:pty`（15 场景）通过。
- `pnpm test:e2e:auth` 退出 1，22/23。commands.spec.ts 第 108 行 5 秒内仅看到「等待命令输出…」，未看到 running。相同候选单跑 `pnpm test:e2e:auth commands.spec.ts` 1/1 通过。没有将单项重跑计作整套通过。`pnpm test:e2e:prod` 23/23 通过。部分套件并行，prod 及命令 E2E 单项重跑使用相同候选的独立临时副本、单独端口和输出目录。返工交接需串行复核。
- **额外实测 A7–A10。** 临时构建 `bf5cc63` 的 Server 与 Web，在独立数据目录和同机测试 TLS 反代下，用 Chromium 虚拟认证器注册 Passkey、创建项目并停服。新 CLI 对旧文件同时列出四个已移除键和最小示例，文件未变。仅替换为 host、port 后启动，在原域名经本机 IPC 确认临时配对，清空 Cookie，用原 Passkey 登录。设备 ID、项目 ID 一致。再从测试域名 A 切往 B，A 原会话失效，重新确认 A 后原 Passkey 可再登录。未使用真实域名或证书。
- **PM2。** 在该临时实例的私有 PM2_HOME 启动单个测试服务，旧版 stop、新版 start 前后 PID 一致，`larness pm2 list` 可见。测试后仅清理该临时守护和目录。未操作用户实例或默认 PM2。
- 未使用第二台设备或独立网络命名空间，未在 Windows、Ubuntu 重验。未运行发布流程。

## 首轮最终结论（历史）

**退回，不发布。** 先完成 [ACC-7～ACC-10](tasks.md#首轮返工)，补齐原门禁和证据，再按新的候选提交独立复验。
