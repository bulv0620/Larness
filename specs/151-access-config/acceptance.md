# 151 独立验收表

## 第三轮独立验收

**通过，151 按 macOS 验收范围收口。** 2026-12-19，分支 `task/151-access-config`，候选 `1592e0a4e9eff4cb0cda1149b12c8b7fc2a8db39`。工作树在复验前干净。保留前两轮结论作为历史，当前结果以本节为准。未发布、未打 tag。

### 返工核对

| 任务 | 独立复验结果 |
|---|---|
| ACC-17 | [登录提交事务](../../apps/server/src/webauthn/service.ts)复核来源版本、启用状态、凭据与注册记录。五项[并发测试](../../apps/server/test/webauthn/login-concurrency.test.ts)均通过。在实际验证函数返回后控制执行顺序，覆盖停用、停用后重新启用、两类撤销先完成以及登录先完成。检查拒绝时无新有效会话或登录成功审计，其他域名可以继续使用。精确时序由服务层验证 |
| ACC-18 | 复用上轮隔离库与 80×24 PTY，各 25 条，从第 1 项向下 20 次。完整帧中唯一选中第 21 项，Enter 打开的详情对应同一项。见 [Passkey](evidence/review-3/scroll-d.txt)、[登录会话](evidence/review-3/scroll-s.txt)、[访问域名](evidence/review-3/scroll-m.txt)。额外脚本首次读取只取得部分屏幕，改为读完并核对 24 行和页脚。仓库长列表用例也通过了 30 条记录和两种窗口尺寸 |
| ACC-19 | [同前缀凭据和过期计数](evidence/review-3/counts.txt)复测通过。两页都显示 `cred_aaaa1`，能与 `cred_aaaa2` 区分。1 个有效、1 个空闲过期、1 个绝对过期时，确认和结果均为 1。历史行仍全部失效，确认期间新增的有效会话由事务测试覆盖 |
| ACC-20 | 真实附加 TUI 踢出甲的两个标签页，乙的独立登录保留，原凭据仍可重登。随后撤销该凭据结束所有关联会话。双 TLS 域名和 localhost 同时在线，单独停用再启用 A 不恢复旧会话。补测 A 停用时 B 新建工作区会话，B 与 localhost 均通过原有业务 WS 收到订阅确认，退出本机控制客户端后 A 用原 Passkey 登录 |

### A1～A20 与完整门禁

- A1～A6 通过。配置、默认端口、IP 引导、私网拒绝、HTTPS 终端输入权与回显、普通 HTTP 和 WS/HMR 的鉴权与审计均复核。80 端口通过规范化与 IPC 测试，未绑定系统 80。
- A7～A11 通过。测试覆盖域名并存和启停、升级与旧凭据归属、失败回滚和离线登录。
- A12～A17 在自动化范围通过。核对 360 和 1160 像素下注册空态、已有凭据时主登录与角落注册。凭据显示字段通过测试。真实 iPhone「密码」展示和跨物理设备同步未测。
- A18～A20 通过。见上表的同凭据多会话、撤销范围、选择保持、确认与结果复验。

| 串行检查 | 结果 |
|---|---|
| 三组 Server 专项 | 143、191、22 项通过 |
| pnpm check | 通过。Web 527、Agent 80、Server 1354 项通过，Agent 1 项和 Server 15 项跳过 |
| pnpm build、test:smoke:init | 构建通过，初始化 2 项通过 |
| test:smoke:unified、test:tui:pty | 10 项和 19 项通过 |
| test:e2e:auth | 23/23 通过 |
| test:e2e:prod | 首跑 22/23，原命令完整复跑 23/23 通过 |

首次生产套件在 [files.spec.ts](../../e2e-auth/files.spec.ts) 第 115 行失败。创建目录后文件树的 scrollTop 为 0，预期大于 100。截图显示目录创建成功，滚动位置回到顶部。未改代码、环境参数、断言或超时，第二次完整运行通过。保留为未定位的间歇现象，未把重跑通过当作根因已修复。

环境为 macOS arm64、Node 24.22.2、pnpm 10.34.9、Python 3.9.6 和 Playwright Chromium。使用临时数据目录、虚拟认证器、本机私网接口和回环 TLS 测试代理。未在 Windows、Ubuntu、真实公网域名或第二台物理设备上复验。

## 第二轮独立复核

**退回工作 Agent，暂停发布。** 2026-12-19，分支 `task/151-access-config`，候选 `b1fba6983c13b2a4d563a08b02e45069c84c7626`。测试前工作树干净。规格沿用 `45b729c` 的 A1～A20。独立复核没有改产品代码、测试或验收标准。

### 需要返工

1. **ACC-17 · A9、A15、A16、A19，登录完成时需复核撤销状态。** 静态审查 [webauthn/service.ts](../../apps/server/src/webauthn/service.ts) 的 verifyAuthentication。来源、凭据和关联记录在异步验证前读取，完成验证后第 644～667 行的事务直接更新使用记录并签发会话。其间发生的撤销或来源版本变更没有在提交点核对。[会话解析](../../apps/server/src/auth/sessions.ts)依赖会话自身状态。[域名停用](../../apps/server/src/security/access-admin.ts)与凭据撤销只覆盖当时已存在的会话。现有注册竞态测试不能替代登录并发测试。普通撤销和停用均已实测生效，此项是静态发现的并发一致性风险，未在真实浏览器复现错误签发。
2. **ACC-18 · A20，三个管理列表无法跟随选择滚动。** 80×24 真实终端，临时库各 25 条，首行向下 20 次。视口仍为第 1～18 条，选中符号消失，Enter 打开第 21 条。三个页面的 render 都把以两个空格开头的未选中行当作定位行。见 [Passkey](evidence/review-2/scroll-d.txt)、[登录会话](evidence/review-2/scroll-s.txt)、[域名](evidence/review-2/scroll-m.txt) 的末帧与详情对照。
3. **ACC-19 · A18～A20，跨页标识和撤销结果不准确。** [真实终端转录](evidence/review-2/counts.txt)使用两枚相同标签的测试凭据。Passkey 页显示 `cred_aaaa1` 和 `cred_aaaa2`，只有第一枚有有效会话。会话页按活跃子集重新缩短为 `cred_aaa`，无法唯一对应。另有一条空闲过期、一条绝对过期的会话，期间没有新登录。确认页正确显示 1 个有效会话，成功页却显示结束 3 个。[仓储](../../apps/server/src/db/repositories/browser-sessions.ts)的 revokeDeviceSessions 返回全部更新行数，不能用作实际结束的有效会话数。未观察到另一枚凭据被撤销。

### 独立实测与限制

- macOS arm64，Node 24.22.2、pnpm 10.34.9。使用临时数据、两个测试域名、自签 TLS 回环代理、Playwright Chromium 和虚拟认证器。未使用用户配置、真实凭据、真实公网域名或真实 PM2 服务。未在 Windows、Ubuntu、真实 iPhone 或另一台物理设备上复验。局域网测试使用本机 RFC 1918 接口。
- 在仓库外复用 smoke-unified 的隔离环境和注册操作，分别在 agent.example.test、other.example.test、localhost 注册，三页同时订阅同一工作区。停用 A 后约 104 ms 内原连接全部关闭，B 和 localhost 的登录、业务连接和 HMR 保持有效。另一次补测中，A 停用期间 B 创建新工作区会话，B 和 localhost 用原有 WS 订阅该会话均收到确认。重新启用 A 后旧会话失效，关闭测试 IPC 客户端、无 TUI 时原凭据可再登录，未新增凭据或待审申请。
- 注册空态见[桌面](evidence/review-2/register-1160.png)与[窄屏](evidence/review-2/register-360.png)，已有凭据时见[桌面](evidence/review-2/login-1160.png)与[窄屏](evidence/review-2/login-360.png)。核对 1160 和 360 像素宽度下按钮、文字和横向溢出。
- 额外联测使用实际 80×24 附加 TUI 和真实 Server。甲两个标签共享登录，乙为全新浏览器上下文，使用同一虚拟凭据。面板默认取消后再踢出甲，甲两个标签的 REST、WS、HMR 失效，乙保持有效。甲能复用原凭据。第三个浏览器从角落额外注册另一枚，撤销第一枚只影响甲、乙，最后一枚提示和取消后确认均正常。首次额外联测的 PTY 辅助程序等待退出超时，改为排空终端输出后完整通过。

### 独立门禁

| 检查 | 结果 |
|---|---|
| 任务表中的三组 Server 专项 | 依次 137、185、22 项通过 |
| pnpm check | 默认权限复跑通过。Web 527、Agent 80、Server 1342 项通过，Agent 1 项、Server 15 项跳过 |
| pnpm build、test:smoke:init | 构建通过，初始化 2 项通过 |
| test:smoke:unified | 9 行 PASS。包含 HTTPS 输入权就绪、指定终端回显及关闭、私网拒绝、旧配置拒绝 |
| test:tui:pty | 17 场景通过，额外长列表和计数复核见上文 |
| test:e2e:auth、test:e2e:prod | 23/23（4.4 分钟）、23/23（2.9 分钟）。包含首轮命令输出和交接中曾超时的终端标签页用例 |

上述命令按任务表串行运行。首次整仓检查使用了验收脚本设置的 umask 077，令 paths.test.ts 预期创建为 0755 的测试目录直接成为 0700，因而缺少收紧权限的动作。后续按本机默认 022 复跑，未更改测试。候选相对 45b729c 的 git diff --check 另有两处历史审计转录行末空格（audit-100x30.txt 和 audit-80x24.txt 第 3 行），不影响程序行为。

首轮候选 `b8ba317` 的退回依据与历史交接记录见[首轮退回依据](#首轮退回依据)。

## 第二轮交接要求

**第二轮已复核，待返工。** 2026-12-19 用户确认 [ADR-083](../../docs/adr/ADR-083-domain-passkeys.md)。以[修订后的 A1～A20](spec.md#验收场景)为准。保留下方首轮原文及失败证据，旧编号含义只适用于首轮。旧私网成功场景被 A4 拒绝和 A5 HTTPS 终端场景共同取代。工作 Agent 已完成 ACC-16 并在此填写候选提交、环境、证据路径、结果与未跑项；独立结果见上文。

| 场景 | 必交证据 | 独立复验 |
|---|---|---|
| A1～A3 | 双模式初始化、仅两项配置、80 与 3210 来源规范化、回环 IP 提示、localhost 注册和登录 | 通过，80 端口为来源规范化及 IPC 验证，未绑定系统 80 |
| A4～A6 | 私网 HTTP 实际拒绝、HTTPS 项目事件和终端输入权就绪后的指定回显、关闭、普通 API 与 WS/HMR 鉴权及拒绝审计 | 通过，私网拒绝和 HTTPS 终端均经 Chromium 验证。ACC-7 专项通过 |
| A7～A9 | 两个真实 TLS 测试域名与 localhost 同时在线。批准及兑换后仍无会话，注册后重启，单独停用和重新启用，跨 RP 拒绝，另一域名持续收发 | 正常并行与单独启停通过。并发登录待 ACC-17 |
| A10～A11 | 0040 升级、原凭据和项目、缺版本、失败回滚、并发与离线。旧凭据登录和新注册分开记录 | 迁移、回滚、诊断及旧凭据测试通过。ACC-8 专项通过 |
| A12～A14 | 空态、已有凭据主登录和角落注册的桌面及窄屏截图。真实本机允许或拒绝、手输码、取消与重试。甲注册后乙无站点数据，复用同一虚拟凭据，TUI 离线，申请数和凭据数均不增加 | 通过，补齐两种宽度截图及无面板登录 |
| A15～A16 | 双浏览器撤销、最后一枚撤销、独立会话、重复提交、错误配对码和次数上限、过期、跨浏览器兑换拒绝、旧协议及旧临时会话拒绝 | 常规路径通过。撤销与登录同时完成待 ACC-17 |
| A17 | localhost、双域名、同名机器、长名称的注册 options 断言。只展示脱敏名称。单列真实 iPhone「密码」及跨设备流程的实测或未测状态，不以虚拟认证器代替真机结论 | 注册字段自动验证通过，iPhone 实机与跨设备同步未测 |
| A18 | 实际 TUI 踢出甲，共享登录的两个标签页同步失效，乙保持有效。核对 REST、WS、HMR、计数、无需重新注册即可登录 | 单会话踢出和同凭据重登通过，标识关联待 ACC-19 |
| A19 | 两枚同域同名凭据，一枚多会话。实测撤销一枚的影响范围、最后一枚的警告与取消、歧义关联拒绝及审计 | 撤销范围与最后一枚提示通过。并发与反馈待 ACC-17、ACC-19 |
| A20 | 前台和附加两种模式的真实 PTY 记录，两页的列表、详情、空态、默认取消与窄屏。补 IPC 重复请求、过期、并发失效、超时及失败回滚测试 | 17 项 PTY 通过，新增长列表与同前缀场景退回 ACC-18、ACC-19 |
| 门禁 | [完整命令表](tasks.md#验证命令与记录)串行结果，包含 auth 命令输出与 unified 后半段，记录首轮各问题的处理结果 | 命令最终全部通过。独立复核有未收口项，暂不发布 |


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

### 第二轮工作 Agent 交接（ACC-20）

- 候选分支、提交及基线：分支 `task/151-access-config`；第二轮返工链 ACC-17 `b7fa8f4` → ACC-18 `ef8c56a` → ACC-19 `2ac9248` → ACC-20（本交接、脚本与脱敏证据所在提交，独立验收者以 `git rev-parse HEAD` 固定）。未发布、未打 tag，切片未标 done。
- 环境：macOS arm64；Node v24.22.2；pnpm 10.34.9；Python 3.13.5；OpenSSL 3.0.16；Chromium/Playwright 1.65.0；仅使用系统临时目录、一次性自签证书与虚拟认证器；未使用用户配置、真实凭据、真实公网域名或真实 PM2 服务。
- 第二轮退回项处理与可复验证据：
  - ACC-17 / A9、A15、A16、A19：`verifyAuthentication` 在异步验证前记录来源版本，提交事务内重新校验来源启用状态与版本、有效凭据及其注册记录归属；失败写拒绝审计，不更新使用记录、不签发会话、不写登录成功审计。`apps/server/test/webauthn/login-concurrency.test.ts` 用验证结果门控确定性覆盖停用、停用后重新启用、凭据撤销先完成、注册记录撤销先完成、登录先完成后撤销，以及另一 HTTPS 域名在 A 暂停期间正常登录。静态风险与实际测试结果仍分开；未在真实浏览器复现错误签发。
  - ACC-18 / A20：三个 TUI 列表按实际换行后的正文定位唯一 `› ` 选中行，并在非小尺寸 resize 后重绘重算偏移。单测覆盖 80×24、100×30 的下移、首尾钳制、刷新重排、缩放、详情返回、Enter 打开同一条与确认默认取消；真实 PTY 新增 `long-lists`（30 项 × 三页）并提交 [scroll-passkeys-80x24](evidence/scroll-passkeys-80x24.txt)、[scroll-passkeys-100x30](evidence/scroll-passkeys-100x30.txt)、[scroll-sessions-80x24](evidence/scroll-sessions-80x24.txt)、[scroll-sessions-100x30](evidence/scroll-sessions-100x30.txt)、[scroll-domains-80x24](evidence/scroll-domains-80x24.txt)、[scroll-domains-100x30](evidence/scroll-domains-100x30.txt)。
  - ACC-19 / A18～A20：IPC `devices.list` 返回 `marker`、`sessions.list` 返回 `credentialMarker`，两页统一按全部内部凭据（含已撤销）计算冲突扩展短标记，TUI 不再按有效子集重算；`devices.revoke` 保留全部历史行的撤销失效处理，`revokedSessions` 只统计事务提交时有效 passkey 会话（与列表/概览同一 30 分钟空闲 + 绝对期限判定）。单测覆盖同前缀 `cred_aaaa1`/`cred_aaaa2`/`cred_aaaa3` 且仅第一枚有有效会话、空闲过期、绝对过期、`once`、已撤销及确认期间新增会话；真实 PTY 新增 `counts`，证据 [Passkey 页](evidence/counts-passkeys-100x30.txt)、[会话页](evidence/counts-sessions-100x30.txt)、[详情](evidence/counts-passkey-detail-100x30.txt)、[撤销结果](evidence/counts-passkey-revoked-100x30.txt)、[空态](evidence/counts-sessions-empty-100x30.txt)，显示两页均为 `cred_aaaa1`、确认 1 个有效会话、结果结束 1 个且三条历史行均已失效。同步 IPC/TUI/管理/数据模型/安全文档契约。
  - 双 TLS 域名与真实 TUI 跨浏览器：`smoke-unified` 的 browser management 场景改用真实 80×24 附加 TUI（node-pty）驱动默认取消、踢出 A、撤销凭据（两个浏览器上下文 + 同会话双标签）；新增 dual TLS domains 阶段在 `agent.example.test`、`other.example.test`、localhost 各注册并登录，真实附加 TUI 默认取消、停用/重新启用 A，验证 A REST/WS/HMR 失效、B/localhost 持续、重新启用后旧会话仍 401、原 Passkey 可再登录且无新增申请/凭据。
- 最终串行命令结果：
  - `pnpm --filter @larness/server exec vitest run test/config.test.ts test/init test/tui test/ipc`：21 文件 / 143 项通过。
  - `pnpm --filter @larness/server exec vitest run test/security test/db test/auth test/pairing test/webauthn`：24 文件 / 191 项通过。
  - `pnpm --filter @larness/server exec vitest run test/api/pairing.test.ts test/api/webauthn.test.ts test/ws test/dev-web`：7 文件 / 22 项通过。
  - `pnpm check`：退出 0；Biome 924 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 232 文件（227 通过 + 5 跳过）/ 1354 通过 + 15 跳过。
  - `pnpm build`：退出 0。
  - `pnpm test:smoke:init`：退出 0（2 行 PASS）。
  - `LARNESS_UNIFIED_RECORD_DIR=specs/151-access-config/evidence pnpm test:smoke:unified`：退出 0，10 行 PASS（HTTP dev→built→dev；真实 TUI browser management；LAN 私网拒绝；HTTPS dev→built 终端输入权等待、指定输出/关闭、WS/HMR/Monaco/CSP/秘密解密与撤销；dual TLS domains A/B + localhost；legacy 旧键拒绝与最小配置双模式；unified entry）。
  - `LARNESS_TUI_RECORD_DIR=specs/151-access-config/evidence pnpm test:tui:pty`：退出 0，19 场景 PASS（原 17 项 + `long-lists` + `counts`）。
  - `pnpm test:e2e:auth`：23 passed（4.4m）。`pnpm test:e2e:prod`：23 passed（2.8m）。
- 证据：上述新增证据，刷新后的 [HTTP dev](evidence/http-1-dev.png)、[HTTP built](evidence/http-2-built.png)、[HTTP 回 dev](evidence/http-3-dev.png)、[HTTPS dev](evidence/https-1-dev.png)、[HTTPS built](evidence/https-2-built.png)、[LAN 私网拒绝](evidence/lan-reject.png)，以及既有概览/日志/审计/Passkey/会话/附加模式转录；其中 [撤销后只读](evidence/passkeys-revoked-100x30.txt)、[会话列表](evidence/sessions-list-100x30.txt)、[会话详情](evidence/sessions-detail-100x30.txt) 已反映新标记与有效会话计数。全部为临时 fixture 脱敏输出，不含配对码、Cookie、令牌、密钥或原始 WebAuthn credential ID。
- 偏差与已观察限制：中间多次 `pnpm check` 出现既有 `test/resources/m2-poc.test.ts` watcher 超时 1 项与 Web `FileTreePanel.test.tsx` happy-dom worker SIGABRT，单文件/整仓复跑通过，最终串行命令表一次通过，未改测试配置或放宽断言。仅验证 macOS arm64；Windows / Ubuntu 未复跑；未用真实 iPhone/系统密码管理器或第二台物理设备（LAN 为本机 RFC 1918 接口真实 Chromium；双 TLS 域名为一次性自签证书与同机回环反代）；未使用真实公网域名/证书；未发布、未打 tag。最终验收结论由独立验收者填写。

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
