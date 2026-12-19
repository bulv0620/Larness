# 151 工作 Agent 任务表

入口为 [spec](spec.md) → [plan](plan.md) → 本表 → [ADR-083](../../docs/adr/ADR-083-domain-passkeys.md) 和[访问契约](../../docs/contracts/management-access.md)。按仓库 [AGENTS.md](../../AGENTS.md) 先登记、先写失败测试、逐项验收并提交。每次只取首个依赖已完成的 todo。2026-12-19 [第三轮独立验收通过](acceptance.md#第三轮独立验收)。ACC-10 已撤销，其余任务均完成，当前无待办。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| ACC-1 | 两项配置、移除旧键、初始化与恢复 | 017、112、146 | `done` |
| ACC-2 | 入口分类及传输策略测试 | ACC-1 | `done` |
| ACC-3 | 来源持久化、会话与凭据归属 | ACC-2 | `done` |
| ACC-4 | 本机确认、配对与来源绑定 | ACC-3 | `done` |
| ACC-5 | 管理面各入口统一授权和在线失效 | ACC-4 | `done` |
| ACC-6 | 浏览器、部署文档、端到端验证与交接 | ACC-5 | `done` |
| ACC-7 | 收窄鉴权例外并补齐拒绝审计 | ACC-6 | `done` |
| ACC-8 | 拒绝缺少有效版本的外部来源绑定 | ACC-7 | `done` |
| ACC-9 | 统一 localhost 默认端口的来源格式 | ACC-8 | `done` |
| ACC-10 | 核实私网终端回显并重新交接 | ACC-9 | `dropped` |
| ACC-11 | 取消临时授权并关闭 IP 登录 | ACC-9 | `done` |
| ACC-12 | 迁移到按来源登记和独立版本 | ACC-11 | `done` |
| ACC-13 | 接通域名注册、停用和在线失效 | ACC-12 | `done` |
| ACC-14 | 按实例和 RP 登录并标记注册名 | ACC-13 | `done` |
| ACC-15 | 统一注册与登录界面 | ACC-14 | `done` |
| ACC-15a | 拆分 TUI 的 Passkey 管理和登录会话管理 | ACC-15 | `done` |
| ACC-16 | 多域名与跨浏览器联测并交接 | ACC-15a | `done` |
| ACC-17 | 登录提交时复核来源与凭据状态 | ACC-16 | `done` |
| ACC-18 | 修复三个 TUI 长列表的选择跟随 | ACC-17 | `done` |
| ACC-19 | 统一跨页凭据标识和有效会话计数 | ACC-18 | `done` |
| ACC-20 | 重新交接并独立复验 | ACC-19 | `done` |

## 独立验收结论

2026-12-19，候选 `1592e0a` 通过 macOS 范围复验。登录并发、长列表、跨页标记与有效会话计数退回项已关闭。生产 E2E 首跑文件树滚动断言失败，原命令完整重跑通过，原因未定位。真机范围和全部结果见[验收表](acceptance.md#第三轮独立验收)。未发布或打 tag。

## 第二轮返工

2026-12-19，候选 `b1fba69` 按[独立复核](acceptance.md#第二轮独立复核)退回。保留 ACC-1～16 交付记录。仍按 A1～A20 验收，逐项先红后绿并提交。

- [x] **ACC-17（A9、A15、A16、A19）**　对登录验证与本机撤销、停用并发的完成顺序补确定性测试。提交登录会话前，在同一事务内复核来源启用状态及版本、凭据与关联记录的有效归属。覆盖停用后重启用、撤销先完成、登录先完成和其他域名不受影响。旧授权失效后不得再生成有效会话或登录成功审计。保留静态风险与实际测试结果的区别。
- [x] **ACC-18（A20）**　在 80×24 和 100×30 下为 Passkey、登录会话、访问域名分别准备超出一屏的列表。上移下移、到达首尾、刷新重排、缩放和详情返回都要看得到唯一选中项，Enter 打开同一条。验证确认页仍默认取消，新增真实 PTY 回归。
- [x] **ACC-19（A18～A20）**　两页使用能唯一对应的凭据标识，覆盖同前缀凭据中只有一枚持有有效会话的情况。保留所有历史行的撤销失效处理，结果提示按事务提交时实际结束的有效会话统计。补测空闲过期、绝对过期、已撤销及确认期间新增会话。同步受影响的 IPC 和 TUI 契约。
- [x] **ACC-20（重新交接）**　按下方命令表串行验证，重做第二轮退回场景，保留双 TLS 域名和真实 TUI 跨浏览器验证，提交新候选及脱敏证据。更新状态与路线图，待独立复验，不发布、不打 tag。


## 首轮返工

2026-12-19，用户选择退回工作 Agent，随后批准 ADR-083，将按域名注册纳入本切片。保留 ACC-1～6 的历史记录，按下列顺序逐项先红后绿，每次提交前跑 pnpm check。

- [x] **ACC-7（A6，阻塞）**　修订 server/security/guard、ws/server 和 dev-web/routes 的鉴权分工。只有明确匹配业务 WS 或开发 HMR 专用路由的真实升级请求可交由对应握手处理器校验。普通 API 必须始终执行入口、会话、CSRF 和限流检查。补充真实请求链与握手拒绝审计测试，覆盖未登录、来源不符、会话过期、缺少 CSRF、非升级请求和合法连接。拒绝须可关联且不含秘密。
- [x] **ACC-8（A11）**　统一 db/repositories/access-binding 和 db/inspect 的绑定完整性校验。外部来源已存在时必须有合法正版本。测试空实例、正常绑定、缺版本、零版本、损坏状态及回滚。验证运行时拒绝使用损坏记录，status / doctor 给出一致诊断，不自动覆盖记录。
- [x] **ACC-9（A1、A2）**　调整 shared/config、配对与开发入口的来源规范化，覆盖 localhost 端口 80 与 3210 对照。检查实际 TUI 的 trustAvailable、批准、注册与再登录，错误端口仍拒绝。测试无需占用系统 80 端口。
- **ACC-10（已撤销）**　用户取消临时访问，旧私网 HTTP 成功路径不再适用。两次回显失败未判通过。A4 私网拒绝和 A5 真实终端闭环转交 ACC-16，原安全与业务断言保留。

## 域名与注册

- [x] **ACC-11（A3、A4、A12、A16）**　先测旧授权在接口、持久会话、WS 和 HMR 均不可再用。删除 allow_once / trust 二选一、临时签发及客户端分支。注册保留本机允许或拒绝、短编号和手输一次性码。兑换关联原申请与发起浏览器，批准和兑换均无会话。回环 IP 和私网仅提示。同步 IPC、TUI、REST、会话类型、相关测试夹具与 E2E 登录准备，禁止保留测试专用登录旁路。
- [x] **ACC-12（A8～A11、A16）**　从 0040 向前迁移，建立逐来源状态、版本、事务与查询。测空库、原有效绑定、历史域名待启用、未知 RP、缺版本、备份失败、升级中断和重启。旧临时授权、在途申请与挑战不可复用。更新数据模型。不得删除用户数据。
- [x] **ACC-13（A6～A11、A16）**　接入来源集合、首次注册事务、access.list / access.setEnabled 与 TUI 域名页。校验精确来源、独立版本和凭据归属。补齐并发注册、停用与验证竞态、回滚、旧连接关闭、其他域名继续使用和重新启用测试。更新 status、doctor、IPC、TUI、REST、WS、运行入口和安全架构。
- [x] **ACC-14（A12～A17）**　调整 webauthn/identity、service、bootstrap、凭据查询和关联撤销。按当前实例及 RP 计算注册状态，排除已撤销项。新用户名和显示名同时含域名、机器、实例短码。验证长度、回退、真实 options、旧凭据再登录、不同浏览器独立会话、跨实例和跨 RP 拒绝。更新 REST 与数据模型。
- [x] **ACC-15（A3、A4、A12～A15）**　整合 HomeRoute、PairPage、登录和旧路由。空态主注册，已有凭据时主登录、右上角小号注册。无自动申请。覆盖刷新、无匹配凭据、取消、批准、错码、过期、重复点击、撤销后重载和原会话有效路径。测试桌面与窄屏、键盘焦点、错误可恢复和 TUI 脱敏显示。
- [x] **ACC-15a（A15、A18～A20）**　按[管理操作契约](../../docs/contracts/management-access.md#本机管理凭据和登录会话)先写 IPC、TUI 和失效范围的失败测试。在前台受管与附加模式拆除旧设备入口，分别实现 Passkey 管理和登录会话管理的列表、详情、确认与刷新。复核 devices.revoke 只影响选中凭据及其会话，sessions.revoke 仅影响选中浏览器会话。覆盖关联歧义、同名记录、过期、并发、超时、最后一枚提示、状态计数和审计。同步 IPC、TUI 与受影响的帮助文案，提交前跑真实 PTY 和 pnpm check。
- [x] **ACC-16（A1～A20、门禁）**　更新 smoke-unified、auth / prod E2E、TUI PTY、CLI、README、安装和反代示例。用两个独立浏览器环境和同会话多标签页实测 TUI 单独踢出、再登录、撤销凭据及其他会话不受影响。私网直连以真实浏览器验证拒绝。终端正例转至 HTTPS，先等订阅和输入权生效，再输入并验证指定输出、业务事件、关闭和错误路径，禁止固定延时或削弱断言。完整串行复跑下方命令，特别复核 auth 命令输出与 unified 后半段。按[新验收表](acceptance.md#第二轮交接要求)提交脱敏证据和未跑项，交给独立验收者。

## 首轮逐项交付（历史）

- [x] **ACC-1**　修改 shared/config、server/bootstrap、init、tui/init-*、tui/main 与初始化脚本。验证 A1、A2、A10 的配置部分。覆盖仅两项 JSON、旧键拒绝及提示、非法输入、环境覆盖和新格式 init_pending 恢复。删除旧参数、旧环境变量及对应兼容逻辑，同步调整旧测试，保留拒绝错误输入和伪造来源的断言。初始化向导与新文件均移除多余访问项。同步 [IPC](../../docs/contracts/ipc.md) 与 [TUI](../../docs/contracts/tui.md) 初始化条款。
- [x] **ACC-2**　server/security、app 与对应测试。为 A3–A7 定义可复用的入口判定，覆盖真实 socket 对端、RFC 1918 边界、IPv4 映射、端口、Host、Origin、转发链和缺失来源。禁止在授权接线完成前开放候选域名或私网业务访问。
- [x] **ACC-3**　server/db、auth、webauthn 与 repositories。验证 A8–A11 的升级、数据隔离、事务及回滚。不导入旧文件中的来源或代理列表，保留原域名有效凭据。同步[数据模型](../../docs/contracts/data-model.md)与迁移测试。
- [x] **ACC-4**　server/pairing、api/pairing、ipc、tui/pairing、tui/schemas、webauthn。为 A4–A9、A11 接入本机确认、版本比较、兑换事务和 RP 校验。测试 IPC 缺确认信息、过期、重复、并发、错误来源和脱敏审计。更新 IPC、TUI 和 [REST](../../docs/contracts/rest-api.md)。新入口对业务仍默认关闭，等待 ACC-5。
- [x] **ACC-5**　server/app、bootstrap、security、auth、api、ws、dev-web 与 Web 认证页面。接通 A3–A11 的真实请求链和断连。替换原来只接受单个 canonical origin 的断言时，保留合法回环正例、错误端口、跨来源、无会话和已撤销反例。同步[运行入口](../../docs/contracts/runtime-entry.md)、[WS](../../docs/contracts/ws-events.md)、REST 和[安全架构](../../docs/architecture/security.md)。
- [x] **ACC-6**　apps/web、server/cli、status、doctor、tui、e2e-auth、scripts、README 与安装指南。补齐私网浏览器能力兼容，清理旧向导文案，提供两项配置和同机反代示例。完成 A1–A11 的真实路径，提交[验收表](acceptance.md)和已脱敏的界面证据。交接后由独立验收者决定是否收口。

## 验证命令与记录

每项从以下命令中选对应套件先红后绿，提交前均跑 `pnpm check`。新测试纳入同一门禁。使用真实 Server、临时数据目录，禁止以 Mock E2E 代替认证。涉及 UI 时保留桌面与窄屏、TUI 截图或脱敏转录，检查文字完整、默认取消、错误可恢复。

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
```

ACC-20 重新跑完整命令表和[验收表](acceptance.md)的网络场景。逐项在本表记录提交、失败原因、通过数据、未跑项和偏差；更新 ROADMAP 与 STATUS。实现任务完成后保持切片待独立验收，不发布、不打 tag。

## 验收记录

### ACC-1 两项配置、移除旧键、初始化与恢复

- 提交：`feat(config): limit access config to host and port (ACC-1)`。
- 红：新增 / 改写 `config.test.ts`、`init/service.test.ts`、`ipc/protocol.test.ts`、`tui/init-settings.test.ts`、`tui/tui.test.ts` 后，5 个文件 27 项失败（旧 schema 接受 / 依赖 publicUrl、旧向导仍询问 publicUrl、缺新序列化导出）。
- 绿：`pnpm --filter @larness/server exec vitest run test/config.test.ts test/init test/tui test/ipc test/security test/db test/auth test/pairing test/webauthn test/api/pairing.test.ts test/api/webauthn.test.ts test/api/static.test.ts test/ws test/dev-web test/status.test.ts test/startup.test.ts` 36 个文件 235 项通过；`pnpm check` 退出 0（Biome 892 文件；Web 70 文件 / 522 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 212 文件 / 1198 通过 + 15 跳过）。
- 覆盖：仅两项 JSON 与省略默认项、旧键一次列明路径 + 最小示例且不打印值 / 不改原文件、未知键与拼错键 / 非法端口 / 损坏 JSON / 未知版本拒绝、`LARNESS_HOST` / `LARNESS_PORT` 覆盖且 `LARNESS_PUBLIC_URL` 被忽略、环境覆盖不落盘、新初始化与恢复同一序列化规则、版本 2 的 `init_pending` 崩溃恢复与旧版本 1 拒绝重放、向导只问 host / port。
- 未跑项：`pnpm build`、真实认证 / 生产 E2E、smoke、PTY、Windows / Ubuntu（按计划留到 ACC-6 完整命令表）；`pnpm check` 已覆盖类型检查与全量单测。过渡期仍只保护原本机入口，新来源路由与反向代理确认尚未接入。

### ACC-2 入口分类及传输策略测试

- 提交：`feat(security): classify management access entries (ACC-2)`。
- 红：新增 `test/security/access.test.ts` 后因缺少 `src/security/access.ts` 整套件无法加载（0 项执行）；实现前另确认旧 guard 无统一入口判定。
- 绿：`pnpm --filter @larness/server exec vitest run test/security` 4 个文件 62 项通过（其中入口表驱动 45 项）；`pnpm check` 退出 0（Biome 894 文件；Web 70 文件 / 522 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 213 文件 / 1244 通过 + 15 跳过）。首次全量运行既有 `test/resources/m2-poc.test.ts` watcher 偶发超时 1 项，单独复跑 4/4，再次全量通过。
- 覆盖：本机 localhost / 回环 IP / `[::1]` / IPv4 映射回环、RFC 1918 四段边界（含 10/8、172.16/12、192.168/16 与相邻非私网）、IPv4 映射私网、监听端口与 Host/Origin 精确匹配、缺失 socket/Host/来源失败关闭、私网直连禁止转发头、公网明文拒绝、同机回环反代 `X-Forwarded-Proto=https` 校验、`X-Forwarded-Host/Port/For` 与 `Forwarded` 矛盾/链式拒绝、候选 HTTPS 与已确认 HTTPS 能力分离（候选 `canPair` 但不可认证/业务/Passkey）、IP 外部来源不可注册 Passkey、`requestAccessInput` 只读原始 socket 对端与 `request.ip` 伪造无关。
- 过渡保护：`apps/server/src/app.ts` 保持 `trustProxy: false`；guard 尚未接入新入口，新增集成断言确认私网 HTTP 与候选域名仍返回 403，未开放候选域名或私网业务访问。A3–A7 的真实路由接线留待 ACC-5。
- 未跑项：`pnpm build`、认证 / 生产 E2E、smoke、PTY、Windows / Ubuntu（ACC-6 完整命令表）。

### ACC-3 来源持久化、会话与凭据归属

- 提交：`feat(db): persist entry origins and credential RP ownership (ACC-3)`。
- 红：新增 `test/db/access-binding.test.ts`、`test/db/management-access-migration.test.ts` 及 origin/RP 断言后，仓库模块与迁移列缺失导致对应套件失败（`access-binding` 模块未找到、迁移仍为 39、挑战/会话来源为 null）。
- 绿：`pnpm --filter @larness/server exec vitest run test/db test/auth test/pairing test/webauthn test/updates` 16 个文件 104 项通过；`pnpm check` 退出 0（Biome 898 文件；Web 70 文件 / 522 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 215 文件 / 1259 通过 + 15 跳过）。
- 覆盖：迁移 `0040_management_access` 前向新增 `app_meta` 绑定键（`access_external_origin` / `access_binding_revision` + CAS 单调版本、损坏失败关闭）、`device_requests.access_kind/binding_revision`、`browser_sessions.origin`、`webauthn_challenges.origin`、`webauthn_credentials.rp_id` 与索引；旧库最小样例升级保留项目 / 会话 / 设备 / 凭据，凭据 `rp_id` 从注册申请来源派生（未知保持 NULL），旧未完成申请过期并清除配对材料，旧会话吊销、旧挑战消费；事务回滚覆盖绑定替换 + 会话/申请失效 + 审计；并发仅一次绑定成功；WebAuthn 挑战按来源校验、凭据按 RP 过滤、会话按来源解析，旧无来源会话不可用。
- 未跑项：`pnpm build`、真实认证 / 生产 E2E、smoke、PTY、Windows / Ubuntu（ACC-6 完整命令表）；API/TUI 仍沿用过渡期原本机入口，来源绑定与确认流程待 ACC-4/ACC-5 接线。

### ACC-4 本机确认、配对与来源绑定

- 提交：`feat(pairing): require local source confirmation and bind domains on redeem (ACC-4)`。
- 红：新增 `test/pairing/access-binding.test.ts`、`test/ipc/pairing-access.test.ts`、`test/api/pairing-access.test.ts`、`test/tui/pairing-access.test.ts` 及协议断言时，首次运行暴露确认对象 / 绑定提交 / TUI 确认负载与预期不符（access-binding 2 项、TUI candidate 断言失败），补齐接线后转绿。
- 绿：`pnpm --filter @larness/server exec vitest run test/api/pairing-access.test.ts test/ipc/pairing-access.test.ts test/pairing test/tui test/api/pairing.test.ts test/api/webauthn.test.ts test/webauthn test/security` 22 个文件 181 项通过；`pnpm check` 退出 0（Biome 902 文件；Web 70 文件 / 522 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 219 文件 / 1275 通过 + 15 跳过）。
- 覆盖：`pairing.list` 返回 `accessKind / currentExternalOrigin / bindingRevision / trustAvailable`；`pairing.approve` schema 与后端校验 `accessConfirmation`（私网 HTTP / 候选域名缺确认 FORBIDDEN、字段不符 FORBIDDEN、版本过期 CONFLICT、重复 / 并发 CONFLICT、过期 FORBIDDEN）；trust 对私网 HTTP / 回环 IP / IP 拒绝，候选域名仅允许非 IP；候选来源在配对码成功兑换事务中才写入绑定并递增版本，旧来源会话 / 未完成申请 / 挑战同时失效并清除材料，旧会话事件在事务提交后发出；兑换失败 / 错误码 / 错误来源 / 审计写入失败全部回滚且不改变绑定；WebAuthn 使用确认来源 RP ID，旧域名凭据保留且重确认后可登录；TUI 显示明文警示与新旧来源 / 失效影响、隐藏私网 trust、确认默认取消、发送确认对象；REST 同步来源绑定 / Secure Cookie / 轮询来源约束；审计不含配对码、轮询 Token、会话 Token。
- 未跑项：`pnpm build`、真实认证 / 生产 E2E、smoke、PTY、Windows / Ubuntu（ACC-6 完整命令表）。guard 与业务入口尚未统一接入分类，候选域名 / 私网业务访问保持关闭，等待 ACC-5。

### ACC-5 管理面各入口统一授权和在线失效

- 提交：`feat(security): enforce unified management entries across REST, WS and dev web (ACC-5)`。
- 红：guard 接入统一入口分类后的首次服务端全量运行 184 项失败：既有 inject 未带真实 Host/Origin 默认、GET 跨源读取与写请求 Origin 规则冲突、/ws 升级经 JSON 错误钩子挂起、/api/init 404 被前置拦截、旧测试 WebSocket 以 127.0.0.1 Host 配 localhost Origin/会话、若干旧审批测试缺回环来源确认；逐项修正默认注入 Host、按方法区分 Origin、升级握手由路由 preValidation 返回、保留 /api/init 404、更新测试真实 Host/Origin/会话来源后转绿。
- 绿：新增 `test/security/request-chain.test.ts` 真实 HTTP/WS 链路 3 项通过（含局域网 192.168.x 真实直连）；`pnpm --filter @larness/server exec vitest run` 215 个文件 / 1278 项通过 + 15 跳过；`pnpm check` 退出 0（Biome 904 文件；Web 70 文件 / 522 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 220 文件 / 1278 通过 + 15 跳过）。
- 覆盖：guard 统一执行入口分类、Host/端口/Origin/传输拒绝审计、未初始化门禁、来源绑定会话（`origin`）、CSRF 与限流；私网 HTTP 与候选域名路由能力分离，候选仅公开壳 / 最小 bootstrap / 配对流程，旧会话与 Passkey 不可用；`/api/bootstrap` 按入口和 RP 计算 `passkeyEnabled/passkeyRegistered/passkeyOrigin`，确认外部域名复用原凭据、候选不泄露其他域名或凭据；WS 与 dev-web/HMR 使用同入口分类与来源会话，绑定变更在事务提交后关闭旧连接（1008 binding_changed）；HTTP/HTTPS Cookie Secure、退出清除与撤销失效；健康检查与既有业务路由保持；更新 runtime-entry / ws-events / REST / security 架构契约与 Web 认证页提示。
- 未跑项：`pnpm build`、真实认证 / 生产 E2E、smoke、PTY、Windows / Ubuntu（ACC-6 完整命令表与真实 TLS 反代验收）。

### ACC-6 浏览器、部署文档、端到端验证与交接

- 提交：`feat(access): complete browser compatibility, docs and verified handoff (ACC-6)`（候选提交为本文件与验收证据所在提交，基线 `c04e3fb`）。
- 红：旧 Web 在非安全上下文直接调用 `crypto.randomUUID()` 与 `navigator.clipboard.writeText()`；status/doctor/CLI/TUI 无三地址与反代/绑定状态；旧 auth E2E 用 Vite 5173→Server 3210 跨端口；真实 smoke 首轮暴露系统代理拦截测试域名、Playwright request context 不继承测试域名解析、受管 Vite HMR 目标写死内部 localhost（HTTPS 无 HMR）、legacy 样例仍是旧完整配置；PTY `startup-failure` 因失败启动未关闭 preview 网关而挂起。
- 绿：`pnpm check` 退出 0（Biome 906 文件；Web 71 文件 / 524 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 220 文件 / 1279 通过 + 15 跳过）；`pnpm build` 退出 0；`pnpm test:smoke:init` 通过（无密码初始化重连 + 版本 2 恢复）；`pnpm test:smoke:unified` 通过（HTTP dev→built→dev、私网 LAN 真实浏览器、HTTPS 候选确认/Passkey/Secure Cookie/WSS/HMR dev→built、legacy 移除键拒绝与两项最小配置双模式）；`pnpm test:tui:pty` 15 场景通过；`pnpm test:e2e:auth` 23 passed（4.2m）；`pnpm test:e2e:prod` 23 passed（2.7m）。
- 覆盖：新增 `apps/web/src/lib/browser.ts`（`crypto.getRandomValues` 标准 UUID v4 + Clipboard API 降级）并替换所有调用点；status/doctor/CLI/TUI 区分监听地址、本机浏览器地址与已确认反代域名（未确认不虚构、绑定损坏 fail closed 报告）；TUI 初始化/摘要文案清理并显示三地址；README、安装指南与新增 `docs/guides/reverse-proxy.md`（两项配置、同机 nginx/Caddy TLS 反代、保留 Host、覆盖转发头、WS、限制后端直连、首次域名确认）；E2E auth 改同源 managed Vite、prod 用内置 dist；测试脚本适配新配置与入口并保留脱敏。
- 偏差：修复 `startServer` 失败路径未停止 preview 网关导致的进程挂起，并在 `test/startup.test.ts` 增加端口释放断言；临时 Web 并行运行出现一次 `FileTreePanel` happy-dom worker SIGABRT（单文件与最终全量通过，未改测试配置）；无产品范围扩展，无发布/tag。
- 未跑项：Windows / Ubuntu 复跑、第二台物理设备或隔离网络中的 A4/A5 浏览器、真实公网域名/证书与独立验收（按 [acceptance.md](acceptance.md) 由独立验收者复核；实现证据已提交，spec 未标 done）。

### ACC-7 收窄鉴权例外并补齐拒绝审计

- 提交：`fix(security): narrow upgrade exemptions and audit handshake rejections (ACC-7)`。
- 红：新增 `test/security/handshake.test.ts` 后 3 项全部失败：普通 `GET /api/projects` 携带 `Upgrade: websocket`（无 `Connection: upgrade`）被 guard 放行返回 200；`GET /ws` 非升级请求返回 403 而非 404；HMR 伪造 `Upgrade` 头无真实升级返回 401 而非 404；新增断言同时覆盖 WS/HMR 拒绝缺少按 `requestId` 关联的 `security.access_denied` 审计。另验证真实升级到普通 API 时，guard 拒绝后发现未关闭 raw socket 会挂住 `running.shutdown`。
- 绿：`pnpm --filter @larness/server exec vitest run test/security/handshake.test.ts` 3 项通过；`test/security`、`test/ws`、`test/dev-web`、`test/api/static.test.ts` 12 个文件 85 项通过；服务端全量 221 文件（216 通过 + 5 跳过）/ 1282 项通过 + 15 跳过；`pnpm check` 退出 0（Biome 908 文件；Web 71 文件 / 524 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 221 文件 / 1282 通过 + 15 跳过）。
- 覆盖：`guard` 仅在真实升级（GET + `Upgrade: websocket` + `Connection` 含 `upgrade` token）且精确匹配 `/ws` 或开发模式 `HMR_PATH` 时跳过自身检查；带 `Upgrade` 头的普通 API 仍完整执行入口、会话、CSRF、限流（`security.rate_limited` 含 `requestId`），对未初始化/会话缺失或过期/CSRF 失败补写脱敏 `security.access_denied`（`requestId/code/reason`）；非专用路由真实升级拒绝后关闭 raw socket，避免 Fastify websocket 清理缺失导致停服挂起。`ws/server` 与 `dev-web/routes` 的握手仅在 `request.ws === true` 时校验，业务 WS 与开发 HMR 逐条写脱敏 `security.access_denied` 审计（不记录 Cookie、令牌、查询串或转发头），开发页面/资源拒绝仍按分钟聚合 `dev-web.rejected`；新增真实 HTTP/WS/HMR 测试覆盖未登录、来源不符、会话过期、缺少 CSRF、非升级请求、合法连接与审计脱敏，并更新 `docs/architecture/security.md` 噪声控制说明。
- 未跑项：`pnpm build`、smoke、TUI PTY、auth/prod E2E（按 ACC-16 完整门禁复跑，本轮只跑 `pnpm check` 与定向服务端测试）；下一项 ACC-8。

### ACC-8 拒绝缺少有效版本的外部来源绑定

- 提交：`fix(access): reject bound origins without a positive revision (ACC-8)`。
- 红：在 `test/db/access-binding.test.ts`、`test/status.test.ts` 与 `test/pairing/access-binding.test.ts` 新增外部来源存在但缺版本或版本为 0 的断言后 4 项失败：`getAccessBinding` 返回已绑定来源 + 版本 0，`inspectAccessBinding` 返回 ok=true，`collectStatus` 把损坏来源当作已确认反代并泄露为 `externalOrigin`，运行时配对请求未按损坏拒绝。
- 绿：`pnpm --filter @larness/server exec vitest run test/db/access-binding.test.ts test/status.test.ts test/pairing/access-binding.test.ts test/db/management-access-migration.test.ts` 4 个文件 37 项通过；`pnpm check` 退出 0（Biome 908 文件；Web 71 文件 / 524 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 221 文件 / 1285 通过 + 15 跳过）。
- 覆盖：`getAccessBinding` 与 `inspectAccessBinding` 对外部来源存在但缺版本或版本为 0 统一判为 `CORRUPT` / `access binding revision metadata is corrupt`，返回失败关闭状态且不虚构来源；空实例未绑定版本 0 与“来源为空 + 正版本”仍合法；正常绑定版本 1 通过；`setAccessBinding` 在损坏记录上抛错且不覆盖原 `app_meta` 值；`collectStatus` 报 warning、`externalOrigin=null`、`bindingRevision=0`，`doctor` 的 `proxy` 检查失败并给出同一诊断；运行时配对申请在损坏记录上失败关闭；status / doctor 只读检查不改写元数据。
- 未跑项：`pnpm build`、smoke、TUI PTY、auth/prod E2E（留 ACC-16 完整门禁）；下一项 ACC-9。

### ACC-9 统一 localhost 默认端口的来源格式

- 提交：`fix(access): normalize localhost origins on the default HTTP port (ACC-9)`。
- 红：新增 `test/config.test.ts` 的默认端口断言与 `test/pairing/local-port.test.ts` 的 port 80 全流程测试后 2 项失败：`deriveWebAuthn({ port: 80 }).origin` 返回 `http://localhost:80`（未按标准 URL 省略默认端口），`localBrowserUrl(..., 80)` 同样保留 `:80`；实际 IPC `pairing.list` 对 `http://localhost` 的 localhost 请求给出 `trustAvailable=false`（与入口允许 Passkey 不一致）。
- 绿：`pnpm --filter @larness/server exec vitest run test/config.test.ts test/pairing/local-port.test.ts test/security/access.test.ts test/tui/supervisor.test.ts` 4 个文件 66 项通过；`pnpm check` 退出 0（Biome 909 文件；Web 71 文件 / 524 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 222 文件 / 1288 通过 + 15 跳过）。
- 覆盖：`localBrowserUrl` 以标准 URL origin 输出（协议/主机小写、端口 80 省略、非默认端口保留，IPv4/IPv6/0.0.0.0/回环映射保持既有推荐地址）；`deriveWebAuthn` 使用同一规范化来源；`app.inject` 默认 Host、supervisor 的 serverUrl 同步规范化；不绑定系统 80 端口，通过 `createApp({services})` + 实际 IPC handler 验证 port 80 的 `pairing.list` `trustAvailable=true`、`pairing.approve`（trust）、`pairing.redeem` 进入 enrollment、`registration/options` + `registration/verify` 注册、`authentication/options` + `authentication/verify` 再登录及会话 `origin=http://localhost`；错误端口 `http://localhost:3210` 的 REST 申请拒绝、IPC trustAvailable=false 且 trust 批准返回 FORBIDDEN；保留 port 3210 对照与默认端口拒绝未规范化来源的行为。
- 未跑项：`pnpm build`、smoke、TUI PTY、auth/prod E2E（留 ACC-16 完整门禁）；ACC-10 已撤销，下一项 ACC-11。

### ACC-11 取消临时授权并关闭 IP 登录

- 提交：`feat(access): remove temporary authorization and close IP login (ACC-11)`。
- 红：新增 `test/security/no-temporary-sessions.test.ts` 并更新 `test/security/access.test.ts`、`test/auth/session.test.ts` 后 9 项失败：poll 响应仍带 `decision: null`；旧 `once` 会话在 `/api/auth/session` 仍返回 200；`LARNESS_HOST=0.0.0.0` 下注入路径与能力判定不匹配；回环 IP / 私网 HTTP 仍有 `pair` / `authenticate` / `workspace` 能力；`issueSession` 仍接受 `once`。
- 绿：`pnpm --filter @larness/server exec vitest run test/security/no-temporary-sessions.test.ts test/security/access.test.ts test/auth/session.test.ts test/pairing test/api/pairing.test.ts test/api/pairing-access.test.ts test/api/webauthn.test.ts test/ipc/pairing-access.test.ts test/tui test/security/handshake.test.ts test/security/request-chain.test.ts test/security/guard.test.ts` 23 个文件 162 项通过；服务端全量 `pnpm --filter @larness/server exec vitest run` 218 通过 / 5 跳过（223 文件）、1289 通过 / 15 跳过；`pnpm check` 退出 0（Biome 911 文件；Web 71 文件 / 526 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 223 文件 / 1289 通过 + 15 跳过）。
- 覆盖：移除 `allow_once` / `trust` 协议字段与 IPC 决策参数，`pairing.approve` 必填与申请及当前绑定一致的 `accessConfirmation`，旧 `decision` 输入按参数错误拒绝；`pairing.redeem` 必须带发起浏览器持有的 `x-pairing-token`（缺失 / 错误 `NOT_FOUND`）与精确 `Origin`，批准与兑换都不签发会话，仅返回 5 分钟 enrollment Cookie；注册验证成功后才创建 passkey 会话；旧 `once` 会话在 REST、`/api/auth/session` 与 WS 均被拒绝（共享 `resolveActiveSession` 同时覆盖 HMR），`countOnlineSessions` 排除旧 `once`；回环 IP 与私网 RFC 1918 HTTP 能力全关、bootstrap 三项全 false 且不暴露 localhost，配对 / Passkey / 业务 API 与 WS 均 403，Web 端 `AccessNotice` 仅显示 localhost 同端口或 HTTPS 提示且不发起注册申请；网关仅放行 localhost / HTTPS / 候选 HTTPS 的配对路径与具备 Passkey 能力的 WebAuthn 路径；TUI 注册视图改为「允许注册 / 拒绝 / 返回」并携带确认对象，删除明文临时配对选项；测试夹具 `startAuthorizedServer` 与 E2E 登录准备改为真实注册流程，无测试专用登录旁路。
- 契约同步：`docs/contracts/{management-access,rest-api,ipc,tui,runtime-entry,data-model}.md` 与 `docs/architecture/security.md` 更新临时会话、决策参数、回环 IP / 私网提示与注册流程说明。
- 未跑项：`pnpm build`、smoke、TUI PTY、auth/prod E2E（ACC-16 完整门禁与真实浏览器联测；`scripts/e2e-ipc.ts` 已切换为确认对象调用，E2E 场景与 `smoke-unified` 仍在 ACC-16 更新）；下一项 ACC-12。

### ACC-12 迁移到按来源登记和独立版本

- 提交：`feat(db): migrate management access to per-origin state (ACC-12)`。
- 测试顺序偏差：迁移 `0041_access_origins`、`access-origins` 仓库与运行时接线先落盘，随后补充 `test/db/access-origins-migration.test.ts`、`test/db/access-origins.test.ts` 并改写旧绑定测试；新增测试暴露并修复：中断迁移断言需按 drizzle 包装错误处理、同源并发首次登记才是冲突、损坏来源行需对全表校验（`getAccessOrigin`/`createAccessOrigin` 均先校验全表）、原测试 helper 需回退到 0039 才能继续覆盖 0040 回填、状态诊断与 hardcoded schema 40 断言同步到 41。不冒充先红后绿。
- 绿：`pnpm --filter @larness/server exec vitest run test/db/access-origins-migration.test.ts test/db/access-origins.test.ts` 2 个文件 27 项通过；服务端全量 `pnpm --filter @larness/server exec vitest run` 219 通过 / 5 跳过（224 文件）、1307 通过 / 15 跳过；`pnpm check` 退出 0（Biome 913 文件；Web 71 文件 / 526 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 224 文件 / 1307 通过 + 15 跳过）。首轮全量中既有 `m2-poc` watcher 超时 1 项，单独复跑 4/4 后整仓复跑通过（已知偶发）。
- 覆盖：`0041_access_origins` 建表 `access_origins(origin PK, enabled 0/1, revision > 0, created_at, updated_at)` 与 CHECK；空库迁移；有效旧单绑定继承为启用并保留版本（`enabled=1`、原版本），旧 `app_meta.access_*` 删除；仅合法正版本/空来源正版本合法，来源缺版本 / 0 / 非法版本 / 非规范或带路径来源在迁移前置校验拒绝且不改 schema / 元数据 / 会话 / 申请；历史来源仅由可核实 `webauthn_credentials.rp_id` 与 `created_by_request_id → device_requests.client_origin` 精确匹配的规范 HTTPS 记录恢复为 `enabled=0, revision=1`（拒绝不匹配、IP、localhost、缺 RP、未知来源，不让历史记录覆盖已继承启用来源）；迁移吊销全部旧会话、消费挑战、过期在途申请并清空码 / enrollment 材料、保留项目 / 会话历史 / 设备 / 凭据；迁移用 `__drizzle_migrations` 插入触发器模拟中断后整体回滚，移除触发器重跑成功；`backups` 不可写时启动在迁移前失败（库仍为 40），修复后重启备份并迁移到 41；仓库支持独立来源版本、首次登记、CAS 启停、重复 / 过期版本 / 未登记 CONFLICT、并发首次登记单成功、事务回滚、损坏行全表失败关闭（不写回 / 修补）；运行分类改读启用来源集合，配对请求 / 批准 / 兑换按来源自身版本校验（过渡期保持单启用来源替换与旧来源会话 / 申请 / 挑战失效），状态 / doctor 读取 `access_origins` 并统一报告 `access origin metadata is corrupt`。
- 契约同步：`docs/contracts/data-model.md` 更新 `0041_access_origins`、迁移继承 / 历史来源恢复 / 故障关闭规则；旧 `access-binding` 仓库删除并由 `access-origins` 取代。
- 未跑项：`pnpm build`、smoke、TUI PTY、auth/prod E2E（ACC-16 完整门禁）；下一项 ACC-13（来源集合、首次注册事务、access.list / setEnabled 与 TUI 域名页）。

### ACC-13 接通域名注册、停用和在线失效

- 提交：`feat(access): add per-origin registration and domain controls (ACC-13)`。
- 测试顺序偏差：核心接线先落盘，再补 `test/security/origin-registration.test.ts`、`test/tui/domains.test.ts`，并扩展 `test/webauthn/service.test.ts` 竞态用例；随后改写既有入口/配对/请求链测试适配多来源语义。新增测试暴露并修复：localhost 配对误走外部 HTTPS 规范化导致创建失败、TUI 冲突刷新复用同一 busy 状态被 `load` 忽略且刷新清掉错误、TUI Escape 连发、注册测试 HTTPS 反代需真实 TCP socket（`app.inject` 无本地地址）与高频率 WebAuthn 限流、测试助手 localhost `accessKind` 判定、并发首次注册限流窗口。不冒充先红后绿。
- 绿：`pnpm --filter @larness/server exec vitest run test/security/origin-registration.test.ts test/tui/domains.test.ts test/webauthn/service.test.ts` 25 项通过后扩展为 26 项；服务端全量 221 通过 / 5 跳过（226 文件）、1317 通过 / 15 跳过；`pnpm check` 退出 0（Biome 917 文件；Web 71 文件 / 526 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 226 文件 / 1317 通过 + 15 跳过）。
- 覆盖：入口分类拆为 `https`（启用）、`https-candidate`（未登记，仅注册申请与 enrollment 注册）、`https-disabled`（已停用，能力全假）；多来源并行登记 A/B 及同 host 不同端口 A:8443 均独立版本 1，同名 RP 共享 `excludeCredentials`/凭据校验但端口须单独批准；候选批准与兑换不启用来源、无会话，注册 options/verify 走 enrollment 并在验证成功事务内启用来源、创建设备/凭据/会话、过期同来源其他在途申请；并发首次注册仅一次 201，另一次 410 `ENROLLMENT_EXPIRED`，只产生一枚凭据/设备/会话与一条来源；既有来源再次注册只新增凭据/设备；`access.list` 返回 `origin/enabled/bindingRevision`，`access.setEnabled` CAS 启停（未知/过期 versions CONFLICT、非法来源 VALIDATION_ERROR、并发单成功、拒绝审计 `access.origin.denied`）；停用事务吊销该来源全部会话、过期在途申请/enrollment、消费挑战，提交后 1008 `origin_disabled` 关闭业务 WS（HMR 共用 `session.revoked` 通道），对应来源 REST 403 / session 401 / 新注册、认证、业务 WS 全部拒绝，bootstrap 三项 false 且不泄露其他来源；其他已启用来源与 localhost 持续工作；重新启用递增版本、旧会话仍 401、旧 enrollment 410、原凭据重新登录成功且不新增凭据；注册 options 后来源被停用或并发启用时 verify 事务内复核失败 `ENROLLMENT_EXPIRED` 且无部分写入；审计写入失败时设备/凭据/会话/来源整体回滚，移除触发器后重试成功；TUI 访问域名页列表/详情/影响/默认取消/启停提交/冲突刷新保留错误与选中 origin/超时结果待确认不自动重试/空态；`system.status` / `doctor` / CLI / TUI 概览改用 `accessOrigins` 列表并显示损坏失败关闭。
- 契约同步：`docs/contracts/{rest-api,ipc,tui,ws-events,runtime-entry,data-model}.md` 与 `docs/architecture/security.md` 更新多来源、候选注册启用、停用失效、`access.list` / `access.setEnabled`、`https-disabled` 与状态/诊断字段。
- 未跑项：`pnpm build`、smoke、TUI PTY、auth/prod E2E（ACC-16 完整门禁，含真实 TLS 反代/双浏览器/HMR 联测）；下一项 ACC-14。

### ACC-14 按实例和 RP 登录并标记注册名

- 提交：`feat(webauthn): scope passkey identity and status by instance and RP (ACC-14)`。
- 过程说明：identity 测试先改后红（6/8 失败于旧 `operator@...-短码` 名称），随后实现新名称格式并转绿；凭据查询排除撤销设备/凭据与新增 service 测试在实现同批补齐，未单独保留第二段红记录。
- 绿：`pnpm --filter @larness/server exec vitest run test/webauthn test/db/access-origins.test.ts test/api/webauthn.test.ts` 4 个文件 43 项通过；`pnpm check` 退出 0（Biome 917 文件；Web 71 文件 / 526 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 226 文件 / 1320 通过 + 15 跳过）。
- 覆盖：`passkeyUserIdentity` 保持 `user.id = sha256(instance_id)` 原字节；`user.name = <域名> · <机器 slug> · <短码>`、`user.displayName = Larness · <域名> · <机器名> · <短码>`（localhost、外部域名、同机同名不同实例均区分；域大小写归一、国际化域 punycode；主机名非 ASCII 的 slug 回退 `larness` 且显示保留原文）；两个字段按 UTF-8 字节 ≤64：优先按完整 code point 缩短机器名并保留短码，超长域名中段省略 + 完整域名的稳定 4 位 hex 摘要标记（同前缀不同域名可区分且重复稳定），无替换字符；真实 `registration/options` 断言新名称与 `rp.id`；旧/回填 RP 凭据可再登录，RP 为 NULL 的旧凭据在任何 RP 拒绝；跨 RP（即使签名方按目标 RP 签名）返回 `PASSKEY_AUTH_FAILED`；跨实例同一认证器因无凭据记录拒绝；同一凭据两浏览器独立会话均有效，撤销其中一会话另一会话仍有效；`passkeyRegistered` / 活跃凭据查询按当前 RP 且同时排除已撤销凭据与已撤销设备关联记录（bootstrap 撤销后 false）。
- 契约同步：`docs/contracts/{rest-api,data-model}.md` 与 `docs/architecture/security.md` 更新新显示字段、长度/回退规则、RP 归属查询与排除撤销项说明。
- 未跑项：`pnpm build`、smoke、TUI PTY、auth/prod E2E（ACC-16 完整门禁）；真机 iPhone 显示另列；下一项 ACC-15。

### ACC-15 统一注册与登录界面

- 提交：`feat(web): unify passkey login and registration screen (ACC-15)`。
- 红：新增 `apps/web/src/features/auth/auth.test.tsx` 后在旧 `HomeRoute` / `LoginPage` / `PairPage` 上运行失败：空 RP 无主注册按钮、已有凭据无右上角小号注册入口、旧路由与旧页面各自逻辑；整合为 `AuthScreen` 后又发现本地 `startRegistration` 与 `@simplewebauthn/browser` 导入同名遮蔽导致真实创建未被调用，以及测试 mock 默认支持与请求处理签名问题，修正后转绿。
- 绿：`pnpm --filter @larness/web test:file src/features/auth/auth.test.tsx` 14 项通过；`pnpm check` 退出 0（Biome 915 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 226 文件 / 1320 通过 + 15 跳过）。
- 覆盖：`HomeRoute` 以 bootstrap + 会话驱动，`/login` 与 `/pair` 重定向 `/`、已登录任意旧路由进入工作区且不清原会话；空 RP（含候选 HTTPS）主按钮「注册 Passkey」，已有凭据主按钮「使用 Passkey 登录」+ 右上角小号 `text-xs` 注册入口；打开/刷新/恢复等待中申请/登录取消/无匹配凭据均不自动 POST 申请；请求中与挑战请求失败按钮恢复可用、错误可重试；注册 token 无匹配显示无有效凭据重试并以新挑战重新登录；手输配对码错码展示剩余次数、可重试兑换、过期/拒绝/重载覆盖恢复与 `重新申请` 显式点击、恢复等待申请恢复轮询不重复申请、enrollment 后创建 Passkey 验证一次并进入工作区、重复点击/双击只发一次 options/verify；本机撤销后 bootstrap 刷新回到注册主界面；浏览器不支持 WebAuthn 明确提示且不申请；loopback IP / LAN HTTP / 已停用 HTTPS / 未初始化仅提示不申请；桌面与窄屏宽度类、键盘 Tab 顺序与 Enter 触发登录；`docs/architecture/stack.md` 更新路由与旧路径重定向说明。
- 未跑项：`pnpm build`、smoke、TUI PTY、auth/prod E2E（ACC-16 完整门禁与真实浏览器截图）；下一项 ACC-15a（TUI 拆分 Passkey 管理与登录会话管理）。

### ACC-15a 拆分 TUI 的 Passkey 管理和登录会话管理

- 提交：`feat(tui): split passkey and login session management (ACC-15a)`。
- 红：先新增/更新 `test/ipc/protocol.test.ts`、`test/security/session-display.test.ts`、`test/ipc/management.test.ts`、`test/webauthn/service.test.ts` 及 `test/tui/{markers,passkeys,sessions}.test.ts`：协议仍接受缺 credentialId 的旧参数、service 仍按 deviceId 批量撤销、devices.list 缺 rpId / activeSessionCount、sessions.list 未过滤过期/空闲/once 且无摘要与关联凭据、markers/passkeys/sessions 模块缺失；实现后重跑并修正测试夹具（短标记最小 8 位、单凭据与冲突扩展、同步抛出与测试等待顺序），另补会话撤销审计失败回滚与确认期间新增会话被一并撤销用例。
- 绿：`pnpm --filter @larness/server exec vitest run test/tui/passkeys.test.ts test/tui/sessions.test.ts test/tui/markers.test.ts test/ipc/management.test.ts test/webauthn/service.test.ts test/api/webauthn.test.ts test/ws/server.test.ts test/tui/screen-dashboard.test.ts` 通过；服务端全量 `pnpm --filter @larness/server exec vitest run` 226 通过 / 5 跳过（231 文件）、1342 通过 / 15 跳过；`pnpm check` 退出 0（Biome 923 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 231 文件 / 1342 通过 + 15 跳过）。`pnpm build` 退出 0；`pnpm test:tui:pty` 16 场景通过（新增 `management` 真实 PTY：Passkey 列表/详情/默认取消/撤销后只读与另一凭据保留/登录会话列表/详情/取消/踢出后空态；同时修正旧 pairing 兑换头与 overview 文案）。
- 覆盖：`devices.list` credentials[] 增加 `rpId`、`activeSessionCount`（仅有效会话、唯一关联且未撤销才计数，不暴露原始 WebAuthn credential ID/公钥）；`devices.revoke` 必填 `deviceId + credentialId`（内部凭据记录 ID），事务校验存在、所属注册记录匹配、1:1 唯一关联、未撤销；缺失 `NOT_FOUND`，不匹配/多凭据歧义/已撤销 `CONFLICT`，拒绝写 `device.revoke_denied` 脱敏审计；成功只撤销选中凭据、注册记录与全部关联会话（含确认期间新增会话），响应 `{ok, revokedCredentials:1, revokedSessions}`，写 `device.revoked` 审计并提交后发事件关闭 WS（现有其他凭据与他会话保持可用），审计/约束失败只回滚不发事件；`sessions.list` 只返回当前可认证 passkey 会话（与 `system.status.sessions.online` 同一套未撤销/绝对期限/30 分钟空闲判定，排除 `once`），返回 `origin`、实际登录 UA 派生的 `browser/system` 摘要（过滤控制/格式字符，缺失未知为 null）、`status:"active"`、唯一关联凭据记录 ID（多凭据/缺失为 null 不猜测）；注册与登录请求分别记录各自请求 UA/IP（后续登录不复用注册 UA）；`sessions.revoke` 仅接受 `sessionId`（额外字段 VALIDATION_ERROR），事务复核当前有效后只撤销该行并写 `session.revoked` 审计/发事件，已撤销/过期/空闲超时/once 返回 `NOT_FOUND`（写 `session.revoke_denied`）；并发/重放不重复写，审计无令牌/Cookie/原始凭据 ID/密钥；同一会话多标签 WS 全部 1008 关闭而另一会话/凭据保持收发；TUI 新菜单顺序「注册申请 → Passkey 管理 → 登录会话管理 → 访问域名 → 日志 → 审计 → 生命周期项」，前台/附加模式快捷键 `p/d/s/m/l/a` 与停止/退出索引；Passkey 页空态、同名凭据短标记冲突扩展、详情域名/注册时间/最近使用/状态/有效会话数、确认默认取消、最后一枚提示且不阻止撤销、已撤销只读、刷新按稳定 ID 保持选择、超时结果待确认不自动重试、冲突刷新保留错误不转移动作、窄屏滚动；登录会话页空态、历史未知字段显示未知、同名会话短标记、来源/浏览器系统/关联凭据/时间/有效期详情、确认默认取消且只提交 sessionId、踢出后列表空态与其余会话保留、超时/冲突刷新核实不转移动作、窄屏滚动；旧设备页/旧 dashboard 文件移除。
- 契约同步：`docs/contracts/{ipc,tui,data-model}.md` 与 `docs/architecture/security.md` 更新 IPC 字段/参数与错误码、TUI 菜单与页面、会话 UA 来源与脱敏、事务撤销与事件语义。
- 未跑项/后续：`test:smoke:init`、`test:smoke:unified`、`test:e2e:auth`、`test:e2e:prod` 与真实浏览器跨设备场景留 ACC-16；`scripts/e2e-ipc.ts`、`apps/server/scripts/smoke-unified.ts`、`e2e-auth/*` 仍有旧审批/撤销参数调用，随 ACC-16 更新。

### ACC-16 多域名与跨浏览器联测并交接

- 提交：`feat(access): complete multi-domain browser verification and docs (ACC-16)`（候选提交为本表、[验收交接](acceptance.md#第二轮工作-agent-交接acc-16)与证据所在提交；以 `git rev-parse HEAD` 为准）。
- 红/修复：`e2e-auth/*` 仍走旧 `/pair` 自动申请、`allow_once`/`trust` 与旧 `devices.revoke` 参数，批量更新为真实注册流程（`support.ts` 新增虚拟认证器、`e2eIpc` 与 `registerPasskey`）后暴露：退出登录仅 `queryClient.clear()` 不触发同址登录页刷新（改为退出后 `window.location.replace("/")`）；`smoke-unified` 旧 LAN 临时授权/单向绑定流程不符合新契约、HTTPS 终端缺输入权等待、撤销调用缺 credentialId；`smoke-init` 仍断言旧 `externalOrigin/bindingRevision`；`test-tui-pty.py` 的 pairing 兑换缺 `x-pairing-token` 且旧 overview 文案过时；新增 attached PTY 时修复测试夹具 dev 模式命令覆盖条件。
- 绿（最终串行命令表）：`pnpm check` 退出 0（Biome 923 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 231 文件 / 226 通过 + 5 跳过、1342 通过 + 15 跳过）。`pnpm build` 退出 0。`pnpm test:smoke:init` 退出 0（2 行 PASS）。`LARNESS_UNIFIED_RECORD_DIR=specs/151-access-config/evidence pnpm test:smoke:unified` 退出 0（HTTP dev→built→dev、browser management 双浏览器上下文同凭据/TUI 踢出/重登/撤凭据、LAN HTTP 仅提示拒绝、HTTPS dev→built 含终端输入权等待与指定输出/关闭、legacy 旧键拒绝与两项最小配置、unified entry，共 9 行 PASS）。`LARNESS_TUI_RECORD_DIR=specs/151-access-config/evidence pnpm test:tui:pty` 退出 0（17 场景 PASS，含前台 `management` 两页与新增 `attached` 背景服务附加模式两页/退出面板语义）。`pnpm test:e2e:auth` 最终全量 23 passed（4.4m；此前一次全量 22/23 因 `terminals.spec.ts` M2-9 第 7 个 tab 15 秒不可见，单测复跑通过后全量再次通过）。`pnpm test:e2e:prod` 23 passed（2.8m）。
- 覆盖：`smoke-unified` 新增真实双浏览器上下文共用同一 Passkey（CDP 导出/导入虚拟凭据）、A 双标签共享会话、B 独立会话；TUI 会话踢出只关闭 A 两标签 WS/HMR、REST 401、B 保持收发、A 用原凭据重登不新增申请/凭据/设备、撤销 Passkey 结束所有会话并使来源回到主注册；LAN 真实浏览器私网 HTTP 仅 HTTPS 提示且无双按钮/无申请/无会话/无业务 API/WS；HTTPS 真域名自签反代完成 dev→built，等待终端 `data-input-state=active` 与业务 WS 订阅后输入指定文本验证输出并关闭，保留 WS、HMR、Monaco/CSP、秘密解密与撤销断言；`e2e-auth` 所有场景改走真实 Passkey 注册（空 RP 首屏不自动申请、刷新不申请、退出回主登录、撤销最后一枚回主注册/无会话残留）与真实虚拟认证器；`smoke-init` 状态断言改为 `accessOrigins=[]`；CLI status 文案更新为 `Origins/access origins` 与待注册申请计数；README、安装指南、反代指南同步多域名注册、逐来源启停、TUI Passkey/登录会话与域名管理、私网 HTTP 仅提示。
- 证据：`specs/151-access-config/evidence/{http-1-dev,http-2-built,http-3-dev,https-1-dev,https-2-built,lan-reject}.png`、`{overview-100x30,overview-80x24,logs-100x30,logs-80x24,audit-100x30,audit-80x24,small-60x16}.txt`、`{passkeys-detail,passkeys-confirm,passkeys-revoked,sessions-list,sessions-detail,sessions-confirm,sessions-empty,attached-overview,attached-passkeys,attached-passkey-detail,attached-sessions,attached-exit}-100x30.txt`；旧 `lan-1-ui.png` 保留作首轮历史证据。所有转录未含配对码、Cookie、令牌、密钥或原始 WebAuthn credential ID。
- 未跑/限制：Windows / Ubuntu 未复跑；真实 iPhone/密码管理器显示与跨设备流程未测（由身份单测和虚拟认证器覆盖）；未使用真实公网域名/证书，仅临时测试域名与一次性自签证书；未用第二台物理设备，LAN 拒绝为本机 RFC 1918 接口上的真实 Chromium；未在 smoke 中同时用两个真实 TLS 域名跑双浏览器（双来源启用/停用/迁移与跨 RP 由服务端/数据库/IPC 集成测试覆盖）；未发布、未打 tag，切片最终结论留给独立验收。

### ACC-17 登录提交时复核来源与凭据状态

- 提交：`fix(webauthn): recheck source and credential at login commit (ACC-17)`。
- 红：新增 `test/webauthn/login-concurrency.test.ts`（在 `@simplewebauthn/server` 验证返回后暂停的确定性门控）后 4 项失败：来源停用、停用后重启用、凭据撤销先完成、注册记录撤销先完成时登录仍签发会话并写登录成功审计。
- 绿：`pnpm --filter @larness/server exec vitest run test/webauthn/login-concurrency.test.ts test/webauthn/service.test.ts test/api/webauthn.test.ts test/security/origin-registration.test.ts` 4 文件 33 项通过；`pnpm check` 退出 0（Biome 924 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 232 文件（227 通过 + 5 跳过）/ 1347 通过 + 15 跳过）。
- 覆盖：`verifyAuthentication` 在异步验证前捕获来源版本（HTTPS 来源为绑定版本，localhost 为 0），提交事务内重新执行来源可用性校验并要求版本一致；事务内以有效凭据查询（同时排除已撤销凭据及已撤销注册记录）与注册记录复核归属，失败写 `auth.passkey.login_failed` 拒绝审计，不更新凭据计数器 / 最近使用 / 注册记录最近使用、不签发会话、不写 `auth.passkey.login` 成功审计；覆盖来源停用、停用后重新启用、凭据撤销先完成、注册记录撤销先完成、登录先完成后撤销（新签发会话被撤销）以及其他 HTTPS 域名在 A 暂停期间正常登录且保持有效；旧会话停用后失效且重新启用不复活。
- 说明：这是针对独立复核静态发现并发风险的确定性测试，不代表真实浏览器复现过错误签发；未跑完整门禁外的 E2E / smoke / PTY（留 ACC-20 完整命令表）；下一项 ACC-18。

### ACC-18 修复三个 TUI 长列表的选择跟随

- 提交：`fix(tui): keep selected row visible in long lists (ACC-18)`。
- 红：在 `test/tui/{passkeys,sessions,domains}.test.ts` 为三页各加 25 项 80×24 / 100×30 列表测试（下移、到首尾、刷新重排、缩放、详情返回、确认默认取消）后 3 项失败：80×24 向下至第 19 条起选中符号消失，视口停在首行（复现独立复核描述）；缩放后也不会重新定位选中项。
- 绿：`pnpm --filter @larness/server exec vitest run test/tui/passkeys.test.ts test/tui/sessions.test.ts test/tui/domains.test.ts test/tui/terminal.test.ts` 4 文件 26 项通过；新增真实 PTY `long-lists` 场景（30 项 Passkey / 登录会话 / 访问域名，100×30 与 80×24 切换、滚动到第 21 与第 30 条、详情打开同一条、确认默认取消）通过；`pnpm --filter @larness/server build` 通过；`pnpm test:tui:pty` 18 场景全部 PASS；`pnpm check` 退出 0（Biome 924 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 232 文件 227 通过 + 5 跳过 / 1350 通过 + 15 跳过）。复跑过程记录：首次全量 `m2-poc` watcher 超时 1 项，单文件复跑 4/4 后整仓复跑通过；另一次全量 Web 并行运行既有 `FileTreePanel.test.tsx` happy-dom worker SIGABRT，复跑通过（与独立验收记录的已知环境抖动一致）。
- 覆盖：三个页面渲染时改用实际换行后的 `bodyLines` 查找唯一 `› ` 选中行并据此滚动（不再把未选中行的两个前导空格当作定位行，长地址换行也能定位）；`TerminalSession` 非小尺寸 resize 后通知页面重绘（保留小尺寸输入暂停语义），页面收到更新后重新计算列表偏移；首尾钳制、刷新按稳定 ID 保持选择、从详情返回与 80×24↔100×30 缩放后选中项唯一可见，确认页仍默认取消。真实 PTY 新增 `long-lists` 回归（原 17 场景 + 1）。
- 未跑项：auth / prod E2E、smoke、Windows / Ubuntu（ACC-20 串行复跑完整门禁）；下一项 ACC-19。

### ACC-19 统一跨页凭据标识和有效会话计数

- 提交：`fix(tui): align credential markers and effective revocation counts (ACC-19)`。
- 测试顺序偏差：标记与计数实现和对应测试同批完成，未单独保留红阶段输出；旧行为由第二轮独立复核证据 [scroll-s.txt / counts.txt](evidence/review-2/counts.txt) 记录（会话页将 `cred_aaaa1` 按有效子集缩短为 `cred_aaa`，确认页 1 个有效会话而结果提示结束 3 个）。
- 绿：`pnpm --filter @larness/server exec vitest run test/ipc/management.test.ts test/webauthn/service.test.ts test/tui/passkeys.test.ts test/tui/sessions.test.ts test/tui/domains.test.ts test/tui/markers.test.ts test/api/webauthn.test.ts test/security/session-display.test.ts` 8 文件 57 项通过；`pnpm --filter @larness/server build` 通过；`pnpm test:tui:pty` 18 场景全部 PASS（管理场景随新标记更新 `cred_aaaa2`）；`pnpm check` 退出 0（Biome 924 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 232 文件 227 通过 + 5 跳过 / 1354 通过 + 15 跳过）。首次检查类型错误 `createBrowserSession` 不接受旧 `once` 类型，改为显式历史行 SQL 夹具后通过；另一次 `m2-poc` watcher 超时 1 项单文件复跑 4/4 后整仓复跑通过。
- 覆盖：`shortMarkers` 移至 `security/record-markers.ts`，IPC `devices.list` credentials[] 返回 `marker`、`sessions.list` 返回 `credentialMarker`，两者按全部内部凭据记录（含已撤销）统一冲突扩展，TUI 直接展示服务端标识不再按当前会话子集重算；IPC 新测试强制同前缀 `cred_aaaa1` / `cred_aaaa2` / `cred_aaaa3`（仅第一枚有有效会话，第三枚已撤销）断言两页都展示 `cred_aaaa1` 等完整可对应标记且不泄露原始 credential ID / 公钥 / token hash；TUI 会话页测试断言单条有效会话仍显示服务端 `cred_aaaa1` 而不是 `cred_aaa`。`devices.revoke` 在事务内先统计当前有效 passkey 会话数（与列表/概览同一 `isActivePasskeySession(now, 30 分钟空闲)` 判定），再保留原 `revokeDeviceSessions` 对该注册记录全部未撤销历史行的失效处理；服务测试覆盖空闲过期、绝对过期、旧 `once`、已撤销行（保留原 `revokedAt`）、确认期间新增会话（计入并撤销），断言返回与成功审计 `revokedSessions` 只统计 2 个有效会话而所有历史行均已失效；TUI Passkey 页测试断言确认页快照 1 个会话、结果按服务端返回值显示结束 2 个并刷新为 0。同步 `docs/contracts/{ipc,tui,management-access,data-model}.md` 与 `docs/architecture/security.md`。
- 未跑项：完整 auth / prod E2E、smoke、Windows / Ubuntu（留 ACC-20 完整命令表）；下一项 ACC-20。

### ACC-20 重新交接并独立复验

- 提交：候选为本次交接、脚本与脱敏证据所在提交（分支 `task/151-access-config`，独立验收者以 `git rev-parse HEAD` 固定）；实现提交链 ACC-17 `b7fa8f4` → ACC-18 `ef8c56a` → ACC-19 `2ac9248` → ACC-20 本提交。未发布、未打 tag，切片未标 done。
- 环境：macOS arm64；Node v24.22.2；pnpm 10.34.9；Python 3.13.5；OpenSSL 3.0.16；Chromium/Playwright 1.65.0；仅系统临时目录、一次性自签证书与虚拟认证器；未使用用户配置、真实凭据、真实域名或真实 PM2 服务。
- 串行命令结果：
  - `pnpm --filter @larness/server exec vitest run test/config.test.ts test/init test/tui test/ipc`：21 文件 / 143 项通过。
  - `pnpm --filter @larness/server exec vitest run test/security test/db test/auth test/pairing test/webauthn`：24 文件 / 191 项通过。
  - `pnpm --filter @larness/server exec vitest run test/api/pairing.test.ts test/api/webauthn.test.ts test/ws test/dev-web`：7 文件 / 22 项通过。
  - `pnpm check`：退出 0；Biome 924 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 232 文件（227 通过 + 5 跳过）/ 1354 通过 + 15 跳过。
  - `pnpm build`：退出 0（server 四入口 + web 构建）。
  - `pnpm test:smoke:init`：退出 0（2 行 PASS）。
  - `LARNESS_UNIFIED_RECORD_DIR=specs/151-access-config/evidence pnpm test:smoke:unified`：退出 0，10 行 PASS（HTTP 同目录 dev→built→dev；browser management 改为真实 80×24 附加 TUI 驱动默认取消、踢出 A 两个标签、B 保持、原凭据重登不变数量、撤销凭据结束全部会话；LAN 私网拒绝；HTTPS dev→built 含终端输入权等待与指定输出/关闭、业务 WS、HMR、Monaco/CSP、秘密解密与撤销；新增 dual TLS domains A/B + localhost：真实附加 TUI 默认取消停用 A，A REST/WS/HMR 失效而 B/localhost 持续，重新启用后旧会话仍 401、原 Passkey 可再登录且无新增申请/凭据；legacy 旧键拒绝与两项最小配置双模式；unified entry）。
  - `LARNESS_TUI_RECORD_DIR=specs/151-access-config/evidence pnpm test:tui:pty`：退出 0，19 场景 PASS（原 17 项 + 新增 `long-lists` 30 项三页 80×24 / 100×30 滚动/缩放/详情/默认取消 + 新增 `counts` 同前缀凭据跨页标记、确认 1 个有效会话、结果结束 1 个、三条历史行均失效与空态）。
  - `pnpm test:e2e:auth`：23 passed（4.4m）。`pnpm test:e2e:prod`：23 passed（2.8m）。
- 复测过程记录：中间多次 `pnpm check` 曾出现既有 `test/resources/m2-poc.test.ts` watcher 超时 1 项与 Web `FileTreePanel.test.tsx` happy-dom worker SIGABRT；单文件/整仓复跑均通过，最终命令表串行运行一次通过，未修改测试或放宽断言。独立复核首轮曾受验收脚本 `umask 077` 影响 `paths.test.ts`，本次按本机默认 022 运行。
- 重做退回场景：
  - ACC-17：`test/webauthn/login-concurrency.test.ts` 用 `verifyAuthenticationResponse` 返回后门控确定性覆盖停用、停用后重启用、撤销凭据先完成、撤销注册记录先完成、登录先完成后撤销；保留静态发现风险与实际测试的区别（未在真实浏览器复现错误签发）。
  - ACC-18：三页单测覆盖 80×24 / 100×30 下移、首尾、刷新重排、缩放、详情返回与唯一选中项；真实 PTY `long-lists` 对照证据 [scroll-passkeys-80x24](evidence/scroll-passkeys-80x24.txt)、[scroll-passkeys-100x30](evidence/scroll-passkeys-100x30.txt)、[scroll-sessions-80x24](evidence/scroll-sessions-80x24.txt)、[scroll-sessions-100x30](evidence/scroll-sessions-100x30.txt)、[scroll-domains-80x24](evidence/scroll-domains-80x24.txt)、[scroll-domains-100x30](evidence/scroll-domains-100x30.txt)。
  - ACC-19：IPC 同前缀 `cred_aaaa1`/`cred_aaaa2`/`cred_aaaa3`（第三枚已撤销、仅第一枚有有效会话）断言两页 `marker`/`credentialMarker` 一致；服务测试覆盖空闲过期、绝对过期、`once`、已撤销与确认期间新增会话；真实 PTY `counts` 证据 [Passkey 页](evidence/counts-passkeys-100x30.txt)、[会话页](evidence/counts-sessions-100x30.txt)、[详情](evidence/counts-passkey-detail-100x30.txt)、[撤销结果](evidence/counts-passkey-revoked-100x30.txt)、[空态](evidence/counts-sessions-empty-100x30.txt)。原管理与两页证据已随新标记与计数刷新：[撤销后只读](evidence/passkeys-revoked-100x30.txt)、[会话列表](evidence/sessions-list-100x30.txt)、[会话详情](evidence/sessions-detail-100x30.txt)。
  - 双 TLS 域名与真实 TUI：`smoke-unified` 新阶段在 `agent.example.test`、`other.example.test`、localhost 各注册并登录，真实附加 TUI 默认取消、停用/重新启用 A，核对 A 的 REST/WS/HMR 与 B/localhost 持续；原 browser management 场景也改用真实附加 TUI 驱动会话踢出与凭据撤销（两个独立浏览器上下文 + 同会话双标签）。
- 证据：上述新证据 + 刷新后的 [HTTP dev](evidence/http-1-dev.png)、[HTTP built](evidence/http-2-built.png)、[HTTP 回 dev](evidence/http-3-dev.png)、[HTTPS dev](evidence/https-1-dev.png)、[HTTPS built](evidence/https-2-built.png)、[LAN 私网拒绝](evidence/lan-reject.png) 与既有概览/日志/审计/Passkey/会话/附加模式转录；全部为临时 fixture 脱敏输出。
- 未跑/限制：仅 macOS arm64；Windows / Ubuntu 未复跑；未用真实 iPhone/系统密码管理器或第二台物理设备（LAN 为本机 RFC 1918 接口真实 Chromium；双 TLS 域名为一次性自签证书与同机回环反代；未使用真实公网域名/证书）；未发布、未打 tag；最终独立验收结论由独立验收者填写。
