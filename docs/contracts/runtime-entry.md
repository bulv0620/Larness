# 运行入口与开发前端转发契约

> 151 按[新访问契约](management-access.md)实施：IP 仅作提示，localhost 与多个独立批准、可单独停用的 HTTPS 来源并存；每个来源独立版本，停用来源仅公开提示页。
>
> 152 按[反代入口契约](reverse-proxy.md)取消同机回环必要条件：同机、跨主机与容器反代共用入口与来源规则；后端监听地址由部署者在网络层限制可达范围，Larness 不验证防火墙 / 网络隔离。

> 状态：accepted（2026-11-02 人类指令开始实现）；配套 [ADR-028](../adr/ADR-028-unified-dev-entry.md) / [017 spec](../../specs/017-unified-entry/spec.md)。U0-1～U0-3 已完成，同目录模式切换见 [验收记录](../../specs/017-unified-entry/acceptance.md)。

## 1. 地址和配置

两种模式从同一个 dataDir 加载 config.json。访问配置只有 `server.host` 与 `server.port`（默认 127.0.0.1:3210），`LARNESS_HOST` / `LARNESS_PORT` 只覆盖运行值，不落盘；`LARNESS_PUBLIC_URL` 与旧键 `server.publicUrl`、`server.trustedProxies`、`auth`、`webauthn` 已移除，旧文件拒绝启动并给出两项配置示例。同一目录只能运行一个实例。

浏览器入口由[管理面访问契约](management-access.md)与[反代入口契约](reverse-proxy.md)及 Server 入口分类统一决定：本机 localhost、HTTPS 反代（同机、跨主机与容器共享规则）及本机确认后的多个外部 HTTPS 域名（逐来源独立版本，可单独停用/重新启用）；回环 IP、私网 HTTP 与已停用来源仅显示公开提示页，不提供注册申请、登录或业务访问。内部 Vite 使用 OS 自动分配的 127.0.0.1 端口，不是 server.port 或配置持久化内容。无新的用户配置键/用户环境变量，无 IPC/业务 WS 版本变更；数据库前向扩展见[数据模型](data-model.md)。非回环监听的可达范围由部署者通过网络隔离限制；Larness 不自动验证防火墙。

旧配置不存在可自定义的 HTTP 来源地址，均按监听 host / port 派生本机入口；不会自动删除/重建数据或改写文件。已确认的 HTTPS 反代来源不要求外部端口与本机监听端口相同。

## 2. 内部控制消息

下表仅为 supervisor 与其 Node 子进程之间的私有 process IPC，不加入本机业务 IPC methods 或浏览器 API。所有消息使用 strict Zod schema。

| 方向 | 消息 | 字段/限制 |
|---|---|---|
| Vite wrapper → supervisor | dev-web.ready | generation：本次启动 UUID；host：字面量 127.0.0.1；port：整数 1–65535；只能接受当前 wrapper 的 IPC 消息 |
| supervisor → Server | dev-web.attach | generation 与已验证的同代目标；仅受管 dev 生效，在页面转发就绪前处理 |
| Server → supervisor | dev-web.attached | 对应 generation；仅表示目标已配置，最终就绪仍需 HTML/资源探测 |

目标生命周期与进程实例绑定；重复同代消息幂等，不接受过期消息/运行中任意换目标。控制通道断开使开发转发失效并触发整组停止，不退回环境 URL。显式附加/解绑不落盘；目标和握手材料不返回 system.status。

启动顺序：TTY 检查 → 解析地址和待恢复的有效配置（待发布配置由 Server 在监听前恢复） → 启动 Vite/获取 ready → 启动 Server/attach → health 与统一入口 HTML/资源检查 → 连接现有 IPC/初始化/TUI。任一步失败共用幂等清理。初始化导致有效地址变化时，按原流程停掉整个旧运行环境再重启，不借用旧代 Vite。

## 3. HTTP 路由分派

| 请求 | dev | 打包运行 |
|---|---|---|
| /api 及 /api/* | Server 路由/错误；未知路径也不进 Vite | 同左 |
| /ws 及其保留子路径 | 业务 WS 或拒绝，不进入前端回退 | 同左 |
| /_larness/dev/hmr | 仅有效 WS upgrade；普通 HTTP 404 | 404，无升级处理器 |
| 其他 /_larness/* | 404 | 404 |
| GET/HEAD 页面、前端模块、资源 | 通过统一入口判定后转发固定 Vite（候选 HTTPS 仅公开页面壳） | 原有静态/SPA 规则；同一入口判定（候选 HTTPS 仅公开页面壳）；开发专属路径例外见下 |
| 前端路径的其他 HTTP 方法 | 拒绝，不转发；使用既有 NOT_FOUND/404 | 原有路由规则 |

打包运行的 /@vite/*、/@react-refresh、/@fs/*、/@id/*、/src/*、/node_modules/*、/__vite*、/__open-in-editor 以及 /_larness/* 明确 404，不能被通配 SPA 返回 index.html。现有业务 REST/WS 路径不改变。

前端资源允许根是受管程序已知 realpath 集合：apps/web、packages/ui、packages/shared 与其必要前端依赖（含 pnpm 实际 store 中解析到的依赖根）；不允许整个仓库、任意 node_modules 上级、用户项目或数据目录。逻辑模块路径/编码解析必须与 Vite 解析一致，多重编码/畸形路径失败关闭；/@fs 只允许明确根内的实际资源。拒绝 .env、密钥/config/DB/日志、Server 源码和越界 symlink；由 Vite fs.strict / fs.allow / fs.deny 与入口边界联合验证。禁止 open-in-editor 等开发控制请求。缺失资源保持错误，不能由转发器任意重写成 HTML。

前端请求使用与 REST/WS 相同的入口判定：Host/端口/原始 socket 对端与传输规则一致；有 Origin 时必须符合当前入口，无 Origin 的浏览器导航可用；候选 HTTPS 可加载公开页面壳与注册申请但不能开通 HMR；已停用来源、回环 IP 与私网 HTTP 只显示公开提示页。不能用 Vite 的宽松 CORS 绕过入口，不能反射任意 Origin。

## 4. 头、流和错误

- HTTP 请求剥离 Cookie、Authorization、Proxy-Authorization、x-csrf-token、Forwarded、X-Forwarded-*、hop-by-hop 头；HMR 先由 Server 校验会话，再以受控 Upgrade/Connection 建立上游握手。上游 Host 固定为已登记内部目标，不采用浏览器输入；Vite allowedHosts 保持明确列表，Origin 保留已校验值。
- 响应丢弃 Set-Cookie、hop-by-hop 头和上游 CSP/CORS；CSP/跨源策略由管理入口统一设置。禁止将内部目标的 Location 发给浏览器，不跟随上游重定向。外部重定向也不得成为可选代理目标。
- dev HTML/模块 no-store；HTTP 采用流式背压，单响应上限 32 MiB，不完整缓冲任意响应；转发端连接/响应首部超时 5 秒、响应传输空闲超时 30 秒。浏览器断开即销毁上游流，停机销毁全部代理流。启动探测须覆盖冷启动资源转换，依赖扫描与首轮预构建在就绪前完成。大于 1 MiB 的第三方模块省略 Vite 的兜底内联 source map，避免 Monaco TypeScript 服务被重复嵌入后超限；不改变源码内容或 32 MiB 上限。
- 新错误 `DEV_WEB_UNAVAILABLE`，HTTP 503，使用既有错误结构，消息为“开发页面暂不可用，请查看本机 TUI”；仅在响应未开始时返回，已发部分内容则中断连接。不返回内部地址/路径、原始异常/堆栈或认证材料，不把 Vite 不可用伪装成静态 dist 成功。
- 现有业务错误仍由原处理器返回。U0-1 已同步 shared 错误 schema 和 REST 错误表，U0-2 已接线到默认产品入口。

## 5. HMR 与安全头

- 专用路径 /_larness/dev/hmr，与 /ws 分开；仅 dev 且当前目标已附加时处理。浏览器连接地址使用当前入口对应的 ws/wss，设置 clientPort/path，不暴露或回退内部端口。
- 握手先按统一入口判定与当前会话来源校验（含绝对/空闲期限与 origin 绑定），错误复用 UNAUTHENTICATED / ORIGIN_INVALID / HTTPS_REQUIRED；候选 HTTPS、已停用来源、未确认来源和无会话不能以 localhost 豁免。登录/配对页可加载公开壳资源，HMR 在登录成功后重试；来源停用、登出、撤销后关闭对应 HMR 通道，不使用匿名 vite-ping 探活，不回退内部端口。期限至少按现有业务 WS 的心跳频率复核，不将 HMR 心跳视为用户活动延长空闲期限。
- 仅允许 Vite HMR 的受控握手/子协议；保留 Vite 自身 token 验证，不实现通用 WS 隧道。握手查询串/子协议中的临时材料不得进入日志/审计/错误/截图。审计拒绝时仅记录脱敏路径、稳定原因和关联 ID。
- 帧上限 1 MiB，待发送缓冲上限 8 MiB，超限关闭连接，不能无界积压；停止/上游断开/授权失效都关闭双向连接。未知 upgrade 直接拒绝，不抢占业务 WS。
- dev HTML 逐响应生成不可预测 nonce，并给 Vite/React refresh 注入的合法内联脚本附加对应 nonce；主题初始化使用同源模块；script-src 使用 self + nonce，保持其余当前 CSP 限制。样式策略沿用当前允许内联样式；不新增 unsafe-eval 或 script unsafe-inline，不去掉 frame-ancestors。不能直接透传任意 Vite 错误 HTML 绕过 nonce 流程。
- 生产静态 CSP 与业务 API CSP 不变。真实 Chromium 验证登录、主题、React refresh、Monaco/worker、业务 WS 和 HMR，无 CSP 控制台错误且恶意脚本不执行。

## 6. 故障和退出

Vite 退出/控制通道中断使 dev 运行环境失败；supervisor 停止本次 Server 与剩余子进程，不影响其他数据目录实例。HTTP 连接短暂失败先按上节返回，若进程已退出则走整体清理。公开端口冲突不自动跳号，内部端口由 OS 分配不持久化。正常退出、重复信号、初始化重启、启动失败均释放转发连接、监听、锁、IPC 和 TUI 原始模式；Vite wrapper 被 SIGKILL 后，仍存活的 supervisor 清理已验证同代临时缓存；supervisor 自身被 SIGKILL 的限制沿用 ADR-023。

## 生命周期命令（112 / ADR-077，2026-11-28）

| 命令 | 行为 | 退出码 |
|---|---|---|
| `larness` / `node app.js` | 只打印帮助，不启动、不创建数据目录、不连接 IPC | 0 |
| `larness start` | 以 detached 子进程启动 `apps/server/dist/index.js`；stdin 关闭，stdout/stderr 写入 `<dataDir>/logs/daemon.log`（0600）；等待 `/api/health`、IPC token 与锁记录 pid 就绪后返回。已有健康实例时报告 PID/地址，不启动第二个 | 0 / 1 / 2 |
| `larness stop` | 经 IPC `server.shutdown`（`confirm: true`、`source: "cli"`）优雅关闭，等待锁 / IPC / 端口释放与记录 PID 退出。未运行幂等成功；IPC 不可达或锁未释放时不发信号、不删锁；锁已释放但 PID 仍存活时，宽限 2 秒后自动强制结束该 PID 并确认消失（成功仍为 0，失败为 1） | 0 / 1 / 2 |
| `larness restart` | 先 stop 再 start；停止失败不启动；`mode=foreground` 或 `dev=true` 的实例拒绝 | 0 / 1 / 2 |
| `larness tui` | 只附加到运行中的实例；`q` / Ctrl+C 退出面板，服务继续运行 | 0 / 1 / 2 / 3 |
| `larness status` | 默认人读摘要；`--json` 输出 `StatusReport` | 0 / 1 / 2 / 3 |
| `larness logs` | 读当前数据目录的最近日志；`--lines 1–1000`、`--daemon`、`--follow` | 0 / 1 / 2 / 3 |
| `larness pm2` | 本机管理当前数据目录的 PM2，见下文 | 原生退出码或 1 / 2 / 3 |
| `larness doctor` | 保持既有本机诊断 | 0 / 1 / 2 |
| `larness unlock` | 只读列出写屏障与原因；`--json` 机器可读 | 0 / 1 / 2 / 3 |
| `larness unlock --force` | 实例未运行时清理写屏障；`--allow-live` 才清记录 PID 仍存活的项（不杀进程） | 0 / 1 / 2 / 3 |

- 后台启动继承现有 `LARNESS_*` 覆盖，并注入 `LARNESS_LIFECYCLE_MODE=background`、`LARNESS_LOG_STDERR=0`、`LARNESS_PM2_AUTO_INSTALL`（用户值优先，默认 `1`）。不经过 shell，不接受用户脚本路径。
- 就绪失败时只尝试 IPC 优雅关闭本次 pid，不发送 SIGKILL；错误输出包含 PID 与 `daemon.log` 路径。超过 5 MiB 的 `daemon.log` 在下次 `start` 时轮换为 `daemon.log.1`。
- 管理面在优雅关闭（app close、资源、锁、日志 flush）完成后以退出码 0 显式结束，不等待第三方句柄自然清空。`stop` 只有确认记录 PID 退出才报告成功；锁已释放但进程仍存活时，宽限 2 秒后对记录 PID 强制结束并最多再等 3 秒确认，成功退出 0 并在 stderr 记录强制收尾，失败退出 1。IPC 不可达或锁未释放时仍不发送信号。
- `stop` 只停管理面与临时开发资源，不停止 PM2 守护或正式服务（ADR-046）。审计记录 `server.shutdown` 与 `source=cli|tui`。
- 主机重启不自动恢复管理面；不提供开机自启或崩溃自动重启。
- `unlock --force` 与 `start` 共用同一份结算实现（ADR-080）：不删行、不迁移、不停止 PM2 服务、不动 `larness.lock`；实例仍在运行时只允许只读预览。`start` 就绪后如仍有无法证明无主的屏障，会打印数量并指向 `larness unlock`。
- `status --json` 增加可选的 `resourceBarriers`（由 CLI 本地只读计算，新旧 server 双向兼容）；人读摘要增加 `Locks` 行。

### 本机 PM2 命令（150）

- `larness pm2`、`larness pm2 --help` 只打印帮助。`list`、`logs`、`monit` 连接原生终端，日志和交互监控用 Ctrl+C 退出。原生输出仅在操作者终端展示，可能含应用敏感信息，分享前请脱敏。
- `larness pm2 stop <id|all>` 和 `larness pm2 restart <id|all>` 接受当前 PM2 数字 ID 或 `all`。范围是实例全部应用，含未关联项目的应用。复用本机操作系统账户、`LARNESS_DATA_DIR` 和受管 PM2 入口检查。忽略外部 `PM2_HOME` 和 PM2 socket 覆盖，核对私有目录、PID、守护版本及 RPC 返回的实例身份，不调用 shell、不自动安装、不依赖管理面或 IPC。
- 变更要求当前版本兼容的已有数据库。复用已关联项目和服务租约，按 PM2 ID 协调本机操作，执行前复核目标。审计 `pm2.cli.*` 只记录操作、目标、数量、关联 ID 和结果码。启动结算与 `unlock --force` 按现有活进程规则保留仍在运行的 CLI 的锁。管理面按原流程重新观察实际状态。
- 参数错误退出 2，无法核验守护退出 3，入口不可用或锁冲突等失败退出 1。PM2 正常退出时沿用原生返回码。控制命令 30 秒超时，结果不明时先用 `larness pm2 list` 核验，不自动重试。命令成功仅代表 PM2 命令完成，应用健康另行核验。

### 开发模式边界

`pnpm dev` 仍是前台受管入口：`tsx src/tui/main.ts --managed --dev` 启动 Vite + 源码 Server + TUI，退出即停止。`start` 只运行构建产物，不启动 Vite、不加载 `src`；缺少 `apps/server/dist/index.js` 或 `apps/web/dist/index.html` 时拒绝并提示 `pnpm build` / `pnpm dev`。

| 能力 | `pnpm dev` | `larness start` |
|---|---|---|
| Server | `src` + tsx | `dist/index.js` |
| Web | Vite + HMR，经 Server 转发 | 已构建 `apps/web/dist` |
| 进程 | 前台 supervisor，与 TUI 同终端 | detached，无 TUI |
| 关闭终端 / 退出 TUI | 停止 Server 与 Vite | 不影响 |
| `stop` | 支持；supervisor 清理 Vite | 支持 |
| `restart` | 拒绝 | 支持 |
| `tui` | 可附加，服务端锁 `mode=foreground`、`dev=true` | 可附加 |
| 日志 | `larness.log` + TUI 环形缓冲 | `larness.log` + `daemon.log` |

前台 dev 实例被 CLI `stop` 后，TUI 经由 IPC 断开感知，清理 Vite 与终端并显示“服务已停止”，不把连接中断当作启动失败。初始化修改监听地址或端口需要重启时，附加模式只提示执行 `larness restart`，不静默停服。

## 正式服务运行边界（ADR-042，2026-11-05）
M4-3 已在 TUI 受管 Server 启动时检查全局 PM2，缺失时安装 `pm2@7.1.2`；使用每实例私有 `PM2_HOME=<dataDir>/pm2` 和命名空间 `larness`。TUI 正常退出或管理进程异常退出时只停止管理面/临时开发资源，**不停止 PM2 守护和正式服务**；重开由 `reconcile` 核对实际实例、服务、版本、配置与健康。初始化失败只限制正式服务管理，不阻塞开发。`LARNESS_PM2_AUTO_INSTALL` / `LARNESS_PM2_PREFIX` 仅用于受管入口与测试注入，不进入 Web 配置；`startServer` 的 `pm2`/`pm2Global` 选项供测试注入。详见 [部署契约](deployment.md#32-m4-3-冻结2026-11-06) 与 [M4-3 技术冻结](../../specs/050-deploy/m4-3-design.md)。
