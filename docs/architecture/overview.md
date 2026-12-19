# 系统架构总览

> 当前实现总览，2026-11-28。G4 已通过，G5 已按 macOS 范围条件通过。PM2 部署按 [ADR-050](../adr/ADR-050-pm2-cli-deployment.md)，M5 已交付多模型、调度和 npm 分发，M6（070 / 071）已收口。更新安全规范见 [ADR-055](../adr/ADR-055-npm-update-security.md)。

## 1. 定位

Larness 是运行在单台主机上的单工作空间 AI-first Web IDE：

- 一个 Server 进程维护业务状态（SQLite）、Agent 执行和资源观察，正式服务由独立 PM2 守护进程托管；
- 多个已授权浏览器访问同一份工作空间，但各自维护窗口与布局；
- Agent 与人工 UI 走同一套 ResourceManager / 授权 / 审计路径；
- 所有代码、构建、服务都运行在 Larness 主机，不设计远程执行节点。

不可协商的约束见 [CONSTITUTION.md](../../CONSTITUTION.md)。

## 2. 运行拓扑

```text
Remote Browser A ─┐
Remote Browser B ─┼── HTTPS reverse proxy / tunnel ──┐
Local Browser ────┘   (same-host / cross-host / container; deployer isolates backend port)
                                                     ▼
                                        Fastify Web + Auth (server.host:server.port, default 127.0.0.1:3210)
                                          REST /api + WebSocket /ws + 静态资源
                                                     │
                          ┌──────────────────────────┼──────────────────────────┐
                          ▼                          ▼                          ▼
                   Workspace Domain            EventLog / EventBus        Window UI State
              Project / Session / Turn        SQLite, seq, replay        per browser only
                          │
                 ExecutionOrchestrator
                          │
        ┌─────────────────┼──────────────────┬─────────────────┐
        ▼                 ▼                  ▼                 ▼
   AgentRuntime     ResourceManager       Scheduler     PreviewRegistry
        │          File / PTY / Git /          │              │
   DeepSeek / GLM   Command / Service          │         HTTP/WS proxy
                          │                  │              │
                    Local OS / PM2 ◄─────────┘       127.0.0.1:<port>
                          │
Local Terminal ── protected local IPC (UDS / named pipe) ── Control TUI (attach)
Larness CLI ── detached Server + Web (larness start)
```

## 3. 进程与职责边界

| 进程 | 职责 | 明确不负责 |
|---|---|---|
| 入口（`app.js`） | 分派 `start`、`stop`、`tui`、`status`、`logs`、`doctor` 和版本查询；裸命令只打印帮助 | 业务逻辑、数据库访问 |
| Server | Fastify、WS、SQLite、Agent Runtime、资源管理、代理、调度 | 覆盖正在运行的自身二进制 |
| TUI Client | 初始化、设备审批 / 撤销、状态、日志、doctor、停止服务 | 绕过 Server 直接操作业务数据 |
| Web Client | 视图、窗口、输入、事件订阅 | 直接操控进程 / 文件 / 端口 |
| User Services | Agent 后台开发进程（083）、PM2 持久进程（M4） | 管理端鉴权；正式服务在 TUI 退出后继续运行（ADR-046） |
| npm CLI | 用户手动安装、升级或降级发布包 | 管理运行中的任务或恢复数据库 |

`larness start` 以 detached 进程启动管理面；`larness tui` 只附加控制面板，退出面板不停止服务；`larness stop` 经 IPC 优雅停止。`pnpm dev` 仍是前台受管入口（Vite + 源码 Server + TUI，退出即停止）。正式服务按 ADR-046 保留；`status` / `doctor` / `logs` 为只读子命令。

## 4. 服务端模块

| 模块 | 核心职责 | 不负责 |
|---|---|---|
| AuthManager | 初始化、设备配对、Passkey 注册 / 认证、浏览器会话、设备撤销、CSRF / Origin 校验 | Agent 工具授权决策 |
| ControlTUI / LocalIpc | 本机初始化、配对审批、设备管理、状态与日志 | 公网入口 |
| ProjectManager | 目录映射、元数据、路径授权、Git 仓库检测 | PTY 生命周期 |
| SessionManager | Session / Turn 状态、消息索引、事件序号 | 以厂商消息格式作为唯一历史 |
| AgentRuntime | Provider 适配、上下文构建、工具循环、流式事件 | 绕过 ToolRegistry 执行命令 |
| ToolRegistry / ToolExecutor | Registry 注册名称/schema/handler，Executor 按策略校验、审批和审计后调用 handler | 向模型暴露秘密 |
| TerminalManager | PTY 创建 / 写入 / resize / 终止、控制权租约 | 长期服务托管 |
| CommandRunner | 非交互短命令、超时、输出截断、取消 | 为每条命令创建终端 Tab |
| ProcessManager | 项目后台开发进程、进程组停止、日志游标与端口预览资格 | 跨重启恢复、正式服务发布 |
| 服务运维模块（M4/083） | PM2 实例检查、服务/项目关系、状态投影、日志与控制；接受 default namespace 的 Larness 名称并标注偏差 | 把 online 自动当业务健康 |
| FileManager | 授权路径读写、版本冲突检测、文件监听 | 对任意 Shell 提供文件隔离 |
| GitManager | status / diff / commit / branch 等结构化操作 | 绕过后端策略/快照/审计自动push |
| PreviewRegistry / Proxy | 按需校验进程/端口/项目、票据、HTTP / WS 转发 | 任意内网 URL 代理 |
| Scheduler（M5） | 任务持久化、触发、限流、失败记录 | 继承人工临时审批 |
| EventLog / EventBus | 先持久化后广播、增量重放 | 把 WS 当唯一状态 |
| npm 更新检查 | TUI 查询 registry 并提示新版本；Server 迁移前备份数据库 | 安装、重启和程序版本切换 |

## 5. 关键数据流

### 5.1 启动与初始化

```text
larness start
  → 后台启动打包 Server，读取数据目录与配置
  → 如需迁移已有数据库，先备份；打开业务库并执行迁移
  → 启动 Fastify（默认 127.0.0.1:3210）和本机 IPC
  → 等待 health / IPC / 锁就绪后返回
larness tui
  → 连接 IPC；未初始化时走本机向导
  → 日常查看状态、审批配对、撤销设备、查看日志、停止服务
  → 退出面板时服务继续运行
```

`pnpm dev`（或受管 `--managed`）仍是前台 supervisor：启动源码 Server，另启动受管 Vite，退出即停止。

未初始化时禁止通过 Web 创建管理员；初始化只能来自本机受 OS 权限保护的通道。

### 5.2 设备配对与 Passkey 登录

```text
浏览器 POST /api/pairing/requests
  → 服务端生成 requestId + 短编号 + pollToken，TTL 10 分钟
  → TUI 显示编号 / 来源 / 时间
  → 操作者选择 拒绝 / 允许本次 / 始终允许
  → 批准后生成一次性高熵配对码，只在 TUI 显示
  → 浏览器提交配对码（原子消费）
  ├─ 允许本次：签发短期会话，不注册 Passkey
  └─ 始终允许：返回 passkey_required + 5 分钟 enrollment Cookie
       → 浏览器注册 Passkey（WebAuthn create）
       → 服务端验证并创建设备 / credential / 会话
  → 浏览器进入唯一 Workspace
```

后续登录：

```text
未认证浏览器 → POST /api/webauthn/authentication/options
  → 浏览器 WebAuthn get（Face ID / 指纹 / PIN）
  → POST /api/webauthn/authentication/verify
  → 服务端验证签名 / challenge / origin → 签发短期会话
```

不签发长期设备 Token，也不使用 refresh token；会话过期后重新用 Passkey 认证。RP ID / Origin 只支持 `localhost` 或 HTTPS 域名，IP 地址不作为 Passkey 来源。

角色与安全细节见 [security.md](security.md)、[ADR-021](../adr/ADR-021-passkey-v1.md) 与 [010-foundation spec](../../specs/010-foundation/spec.md)。

### 5.3 Agent Turn

```text
POST /api/sessions/:id/turns
  → 校验会话、模型、审批策略、幂等键
  → 获取 Session 执行锁 + 项目写锁（会写项目时）
  → 创建 Turn（QUEUED）与 user.message 事件（事务 + seq）
  → Runner：PREPARING → RUNNING
  → Provider 流式输出 → assistant delta 事件（批量）
  → 工具调用：校验 → 审批（如需）→ 执行 → 结果事件
  → 写入文件变更摘要 / 使用量 → COMPLETED / FAILED / CANCELLED
  → 释放锁
```

- 同一 Session 同时最多一个活跃 Turn；同项目写作业串行。
- 关键状态先落库再广播；刷新 / 断线只影响订阅。
- 服务器崩溃后无法证明仍存活的 Turn 标记 `INTERRUPTED`，不假装续跑。

### 5.4 资源与视图

```text
普通项目会话 ──文件 / run_command──► CommandManager ──► 项目脚本 / PM2 CLI
coding Chat ──start_process──► ProcessManager ──► 项目服务窗口 / 按需预览
服务运维弹窗 ◄──service-ops API / 工具── PM2 观察与项目关联
通用的鉴权、策略、项目锁和审计在执行和资源访问时校验
```

- 关闭 / 最小化窗口只隐藏视图；主动关闭终端 Tab 经后端 `terminate` 终止资源，失败保留 Tab；文件 / Browser Tab 关闭不影响源资源。服务窗口无服务Tab，采用当前项目卡片/详情（ADR-031/042）。
- 同一 Terminal 可被多个客户端观看，交互输入需租约。
- 开发服务是 `coding` 会话通过 `start_process` 启动的后台任务，按项目核验；正式服务可由普通项目会话中的 PM2 命令建立，服务名含稳定项目 ID，正式进程的生命周期由守护进程管理。
- Tab 身份、来源、项目筛选、分组与去重规则见 [resource-views.md](../contracts/resource-views.md)。

### 5.5 项目开发服务、持久服务与结果入口

083 起，项目服务 = `coding` 会话通过 `start_process` 启动的后台开发进程。进程属于项目与来源 Turn，项目侧栏显示运行数量，服务窗口显示状态、端口、PID、日志与停止；声明 `port` 的任务在用户点击“预览”时才校验项目归属、进程存活与端口监听并签发预览票据。关闭窗口不停止任务；临时进程不跨 Larness 重启恢复。旧 `services` 记录只保留历史查询、停止/删除与日志读取。见 [ADR-069](../adr/ADR-069-project-services-and-service-ops.md)。

`coding` 与 `plan` 都可管理 Larness 私有 PM2 中的持久服务：`list_service_ops`、`read_service_ops_logs`、`control_service_ops`。PM2 服务按完整 `larness:<projectId>:<serviceKey>` 名称关联项目；`namespace=default` 但名称合法的应用仍显示并标注偏差。控制前复核 targetId、pm2Name、项目/服务锁与授权，日志有界脱敏。默认不注入 Turn 起点 PM2 快照，模型按需读取。见 [ADR-050](../adr/ADR-050-pm2-cli-deployment.md)、[ADR-069](../adr/ADR-069-project-services-and-service-ops.md)、[ADR-070](../adr/ADR-070-agent-profiles-and-usage.md)。

写入类文件工具（`write_file` / `edit` / `apply_patch`）结果附 scope / path 卡片，点击打开文件 Tab；项目外读取结果只给绝对路径文本，不生成卡片。可预览服务结果附 processId / 相对页面路径卡片，点击解析当前授权后打开 Browser Tab。卡片只打开视图，不重新执行工具、启动资源或自动开放端口。详细契约见 [services-preview.md](../contracts/services-preview.md)。

### 5.6 预览

```text
输入 localhost:5173/dashboard
  → normalize → 匹配运行中 Process 与项目
  → 校验会话 + 服务权限
  → 签发短期预览票据
  → 独立预览来源加载 iframe
  → Larness 代理 → 127.0.0.1:5173
```

代理只允许已校验的 loopback 进程目标（项目归属、RUNNING、端口监听）；独立来源不可用时安全降级，不允许同源执行不可信项目代码。

## 6. 安装目录与数据目录

```text
<install>/                      # 发布物，可整体替换
├── app.js                      # 稳定入口
├── apps/server/dist/           # Server、CLI、TUI、status、doctor
├── apps/server/drizzle/        # SQLite 迁移
├── apps/web/dist/              # Web 静态资源
└── node_modules/               # npm 安装的依赖

<dataDir>/                      # 独立于安装目录，0700
├── config.json
├── larness.db
├── secrets/                    # 加密凭据
├── sessions/                   # 保留旧独立工作区
│   └── global-terminal/workspace/  # 新会话的共享默认工作区
├── artifacts/<session-id>/
├── logs/
├── backups/
└── tmp/
```

默认数据目录使用 OS 标准用户数据目录（macOS `~/Library/Application Support/larness`，Linux `$XDG_DATA_HOME/larness`，Windows `%LOCALAPPDATA%\larness\Data`），可用 `LARNESS_DATA_DIR` 覆盖。关联的项目目录保留在原位置。共享默认工作区和历史独立工作区由 Larness 管理。

## 7. 仓库源码布局

```text
apps/
  web/          # React + Vite，仅依赖 packages/shared 的类型与客户端
  server/       # Fastify、SQLite、认证、资源管理、代理
packages/
  shared/       # Zod DTO、事件类型、错误码、常量
  agent/        # ProviderAdapter、ContextBuilder、工具定义
  resources/    # File / Terminal / Command / Git / Service 抽象
  ui/           # 通用 UI 原语（Radix + Tailwind）
scripts/        # 构建、发布、E2E 辅助
app.js          # 稳定入口（M0-9 创建）
```

约定：Server 不依赖 React；所有 Host / OS 差异收敛到 `platform/` 与 Adapter；DTO 与事件类型只从 `packages/shared` 导出。

## 8. 跨模块约定

| 主题 | 约定 |
|---|---|
| ID | `<prefix>_<uuidv4>`，如 `ses_…`、`trn_…`、`evt_…` |
| 时间 | Unix 毫秒整数，UTC；展示层本地化 |
| 错误 | `{ error: { code, message, details?, requestId } }`，稳定错误码 |
| 配置 | `config.json` + 环境变量覆盖；Zod 校验；启动即失败关闭 |
| 日志 | pino 结构化；`requestId` / `sessionId` / `turnId` 关联；秘密脱敏 |
| 事务 | SQLite WAL；事件写入与 `seq` 递增同事务 |
| 幂等 | 变更类请求支持 `Idempotency-Key`；服务 / 部署 / Turn 必须支持 |
| 锁 | owner、过期、心跳、fencing token；固定获取顺序 |

## 9. 平台策略

- 主开发与验收平台：macOS（当前开发机）。
- 验证在本地执行。macOS Apple Silicon、Windows 11 / 10 与 Ubuntu 24.04 x64 已验证，见 [支持矩阵](../known-limitations.md)。
- 不假设 PTY、进程统计、PM2、开机自启在三平台一致；每项平台能力都要有单独验收记录。

## 10. 非目标

多租户、远程主机编排、Docker / K8s、Electron 原生窗口、WebRTC、完整第三方网页浏览器、无审批的主机管理员操作、OS 级强沙箱。

## 当前 Agent 执行结构

生产入口在 bootstrap 注册工具，注册表只向模型提供当前会话适用的工具。按 [ADR-075](../adr/ADR-075-single-agent-mode.md) 已移除 coding / plan 的可见切换：`coding` 是唯一模式，工具面固定包含 `plan` pack；旧 `agent_profile='plan'` 仅作行为一致的兼容别名保留。终端与 Git 不在模型面（082 K-4 / K-5），`refresh_observations` 保留实现但不属于任何 Profile。

`coding` 注册 24 个工具：`core.read`（`list_files`、`read_file`、`search_code`）、`core.write`（`write_file`、`edit`、`apply_patch`）、`core.command`（`run_command`、`run_shell`）、`plan`（`update_plan`）、`interaction`（`ask_user`）、`process`（`start_process`、`list_processes`、`read_process_output`、`stop_process`）、`serviceOps`（`list_service_ops`、`read_service_ops_logs`、`control_service_ops`）、`memory`（`remember`、`read_memory`）、`web`（`web_search`、`fetch_url`）、`attachments`（`read_attachment`、`search_attachment`、`list_attachments`）。其中 `web` 仅在会话开启联网且搜索连接可用时注入，`attachments` 仅在当前会话存在 ready 附件时注入，`ask_user` 仅在 `origin=user` 的交互会话注入；catalog 之外的未启用工具在执行层返回 `TOOL_NOT_FOUND`。工具名与 pack 归属以 [profiles.ts](../../apps/server/src/modules/agent/profiles.ts) 为准，注册见 `apps/server/src/bootstrap/start.ts`。

`start_process` 声明 `port` / `healthPath` 后，项目服务窗口可在用户点击时按需生成预览；服务运维的人工启动/停止/重启按 [ADR-051](../adr/ADR-051-human-pm2-service-control.md) 经独立 REST 调用 ServiceOpsRuntime，在项目→服务锁内复核身份并控制已有 PM2 应用，使用资源操作表持久化幂等意图。该入口不依赖当前聊天；模型侧通过 `serviceOps` 三个工具按需读取与控制，不在 Turn 起点注入 PM2 快照。

TurnQueue 默认最多同时执行两个不同会话，同一会话保持单个活跃 Turn。TurnRunner 组装系统约束、会话历史、项目指令与工具 schema，调用 Provider，再把工具调用交给 ToolExecutor 和各资源 Manager。L0、无锁、策略允许的工具调用在流式 `tool-call` 到达时即预取（097），结果仍按调用顺序消费。工具结果回填模型，直到返回答复、失败、取消或紧急兜底。ADR-071 后默认不设任务级 token 上限，24h / 1000 步仅作 bug 兜底；单次模型请求、单条命令、锁与审批保留独立超时。上下文分三级处理：达到窗口 55% 先把旧工具结果折叠为标识（可逆，正文仍在 `agent_events`），约 80% 触发摘要压缩/检查点，输入窗口达到 85% 时以 `terminalReason=continued` 创建接续 Turn；检查点保留当前需求原文、结构化事实与最近一个完整工具批次。跨 Turn 只回放 L0 只读工具结果（091）与有界的 `tool.operation` 操作摘要（094），其余历史仍只重放用户 / 助手文本。

模型请求和流式协议经 ProviderAdapter 适配，生产 resolver 接入 DeepSeek、GLM 和 OpenAI 兼容端点，测试使用 FakeProvider。上下文构建支持摘要压缩，模型和凭据在 Turn 创建时固定。

关键状态和事件在 SQLite 中持久化后通过 WebSocket 通知。浏览器负责服务端查询与窗口、导航、草稿等视图状态。命令按主机账户执行，文件工具的项目路径检查和命令策略不会构成 OS 沙箱；读取类文件工具允许项目外 canonical 绝对路径，写入类工具与 `run_command.cwd` 仍限当前项目根（109，见 [security.md](security.md)）。秘密由 SecretStore 管理并在受控执行层按需使用。

| Pack | 模型工具 |
|---|---|
| 文件读取 | list_files、read_file、search_code |
| 文件写入 | write_file、edit、apply_patch |
| 通用命令 | run_command、run_shell |
| 任务计划 | update_plan |
| 询问用户（交互会话） | ask_user |
| 后台进程 | start_process、list_processes、read_process_output、stop_process |
| 服务运维（PM2） | list_service_ops、read_service_ops_logs、control_service_ops |
| 项目记忆 | remember、read_memory |
| 联网搜索（会话开关） | web_search、fetch_url |
| 附件读取（有 ready 附件时） | read_attachment、search_attachment、list_attachments |

字段与结果口径见 [命令上下文契约](../contracts/agent-command-context.md) 与 [051 工具执行契约](../../specs/051-agent-tool-contract/spec.md)，当前验证范围见 [M4-R0 验收](../../specs/050-deploy/acceptance-cli.md)。
