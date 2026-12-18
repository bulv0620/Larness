# 151 独立验收表

当前阶段为规格交接，尚无实现证据。工作 Agent 填写候选提交、环境及复现方法，独立验收者在同一提交复跑并记录结果。未验证项明确标为待验，不得以既有版本测试代替。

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
| A1、A2 | 空目录和最小 JSON 分别启动，核对 TUI、文件、实际监听、环境优先级、非法输入与重启 | `apps/server/test/config.test.ts`（默认/两项 JSON/环境覆盖/旧键/非法输入/序列化）、`test/init/service.test.ts`、`test/ipc/init-integration.test.ts`、`smoke-init`、`smoke-unified` 最小 JSON dev↔built、TUI 概览转录与 `test/cli/format.test.ts` / `test/tui/init-settings.test.ts` | 待验 |
| A3 | localhost 虚拟认证器注册再登录，127.0.0.1 临时配对；检查 REST、WS、HMR、终端和撤销 | `e2e-auth/auth.spec.ts`、`terminals.spec.ts`、`m1.spec.ts`（23/23，auth 与 prod）、`smoke-unified` HTTP dev→built→dev（HMR/WS/Monaco/撤销）、`test/security/request-chain.test.ts` localhost 与 127.0.0.1 用例、`test/dev-web/vite.test.ts`、[HTTP 截图](evidence/http-1-dev.png) | 待验 |
| A4、A5 | 用另一设备或隔离网络中的真实浏览器直连私网 IP，确认非安全上下文、明文警示、临时配对、发消息、实时回执、打开终端、拒绝持久信任 | `smoke-unified` `PASS LAN HTTP real browser`（host 0.0.0.0 + RFC1918 IP，`isSecureContext=false`、无 `crypto.randomUUID`/Clipboard API、缺失确认/trust/Passkey 拒绝、allow_once、项目/会话/消息/WS/终端）、`apps/web/src/lib/browser.test.ts`、`test/security/access.test.ts` RFC 1918 边界、`test/security/request-chain.test.ts` 私网真实 TCP/WS、`test/tui/pairing-access.test.ts` 明文警示与隐藏始终允许、[LAN 截图](evidence/lan-1-ui.png) | 待验 |
| A6 | 验证公网 HTTP、伪造代理、错端口、跨来源兑换、无会话、CSRF 和 WS 拒绝，检查日志和审计 | `test/security/access.test.ts`、`test/security/guard.test.ts`、`test/security/request-chain.test.ts`（真实 HTTP/WS，错端口/跨来源/无会话/CSRF/伪造或矛盾转发头/审计脱敏）、`test/api/pairing-access.test.ts` | 待验 |
| A7 | 实际同机 TLS 反代至回环端口，使用测试域名、WSS、Secure Cookie 和虚拟认证器完成首次配对、再登录与重启 | `smoke-unified` HTTPS dev→built（临时同机 TLS 代理、测试域名 `agent.example.test`、候选确认对象、兑换绑定、Secure Cookie、WSS/HMR、Passkey 注册/退出/再登录、重启沿用；[https dev](evidence/https-1-dev.png)、[https built](evidence/https-2-built.png)）、`test/api/pairing-access.test.ts`、`test/security/request-chain.test.ts` | 待验 |
| A8、A9 | 测试第二域名取消、并发、换绑、旧连接关闭、跨域材料拒绝、原域名恢复登录 | `test/pairing/access-binding.test.ts`（确认对象、版本冲突、事务回滚、并发、换绑失效、原凭据保留）、`test/api/pairing-access.test.ts`、`test/ipc/pairing-access.test.ts`、`test/tui/pairing-access.test.ts`（新旧来源/默认取消/换绑影响）、`test/security/request-chain.test.ts`（候选隔离与旧 WS 提交后关闭）、`test/db/management-access-migration.test.ts` | 待验 |
| A10、A11 | 旧键一次性报错，替换为最小配置，原域名重新确认后验证原凭据和项目保留。另测新格式初始化恢复、写入失败与 TUI 离线 | `test/config.test.ts` 旧键错误不打印值；`smoke-unified` legacy 全旧键不变更拒绝 + 两项最小配置双模式；`test/init/service.test.ts`（版本 2 恢复、版本 1 拒绝、回滚、历史哈希）；`test/db/management-access-migration.test.ts`（项目/凭据/RP 保留）；`test/security/request-chain.test.ts` 原域名确认；`test/status.test.ts` 损坏绑定诊断与 doctor fail；`test/pairing/access-binding.test.ts` 损坏/失败关闭；`test/startup.test.ts` 失败清理；PTY 初始化/恢复/离线/退出场景 | 待验 |
| 门禁 | 复跑[任务表](tasks.md#验证命令与记录)命令，核对实际改动、契约、范围、升级备份和剩余风险 | 交接记录中的完整命令表结果；`pnpm check`（Web 524、Agent 80+1 skip、Server 1279+15 skip）、`pnpm build`、smoke-init、smoke-unified、tui-pty 15、e2e:auth 23、e2e:prod 23 全部退出 0；证据目录为脱敏临时 fixture 输出 | 待验 |

## 最终结论

待独立验收。记录候选提交、验收时间、通过或退回原因及需返工的场景编号。通过后再将 spec 标为 done，并更新 STATUS 和 ROADMAP。
