# 路线图与任务总表

> 导航见 [规格与工程入口](README.md)。任务状态：`todo | in_progress | blocked | review | done | dropped`；`dropped` 表示经人类确认不再执行，保留任务 ID 与原因。
>
> 规则：只执行依赖全部 `done` 的最小任务；一次一个任务；里程碑门禁未过不进入下一阶段（人类明确并行除外）。

## 1. 里程碑

| 阶段 | 名称 | spec | 状态 | 门禁 |
|---|---|---|---|---|
| S0 | 视觉 Demo（纯前端 + Mock） | [000](000-visual-demo/spec.md) | `done` | G-S0 通过（2026-11-01） |
| M0 | 工程底座与可信启动 | [010](010-foundation/spec.md) | `done` | G0 通过（macOS 范围，2026-11-01）；其他平台见发布后跟踪 |
| M1 | 项目、会话与最小 Agent | [020](020-workspace-agent/spec.md) | `done` | G1 通过（2026-11-01，人类验收） |
| M2 | 开发资源与窗口层 | [030](030-dev-resources/spec.md) | `done` | G2 于2026-11-05通过人类整体验收；范围与边界见030/closure.md |
| M3 | 开发服务与隔离预览 | [040](040-services-preview/spec.md) | `done` | G3 人类验收通过（2026-11-05）；M3-0～M3-6 全部 done；远程 HTTPS 延后并标未验证 |
| M4 | 持久运行与版本发布 | [050](050-deploy/spec.md) | `done` | G4 于 2026-11-07 通过人类验收，见 [M4 收尾](050-deploy/closure.md) |
| M5 | 多模型、自动化与更新 | [060](060-extension/spec.md) | `done` | G5 条件通过（2026-11-08） |
| M6 | 运行时效率与上下文预算 | [070](070-runtime-efficiency/spec.md) | `done` | G-Spec-M6 通过（2026-11-11，D1–D7 确认、ADR-057 accepted）；070（HX）与 071（TR）于 2026-11-12 收口，HX-12b 于 2026-11-18 废弃，见 [STATUS](../STATUS.md#里程碑) |

关键路径：

```text
D0-1 → … → D0-9 → M0-1 → … → M0-9 → M1-1 → … → M1-15
→ G-Spec-M2 → M2-0 → G-PoC-M2 → M2-1 → … → M2-8 → G-Spec-M3 → M3-0 → G-PoC-M3 → M3-1 → … → M3-6 → … → M3-11 → M4-P → G-Spec-M4 → M4-0 → G-PoC-M4 → M4-1 → … → M4-4
→ M5-1a → M5-1b → M5-1c → M5-1e → M5-1d → M5-2-1 → M5-2-2 → M5-2-3 → M5-2-4 → M5-3-1 → M5-3-2 → M5-3-3 → M5-3-4 → M5-4-1 → M5-5 → M5-F1 / M5-F2 / M5-F3
```

## 2. S0 视觉 Demo

目标：用真实前端栈构建可交互、可验收的视觉基线；数据全部来自 MockGateway，不实现后端。

| ID | 任务 | 主要产出 | 依赖 | 状态 |
|---|---|---|---|---|
| D0-1 | Web 工作区脚手架 | pnpm workspace、`apps/web`、`packages/ui`、`packages/shared`、Tailwind、Biome、Vitest、Playwright、MockGateway 骨架 | — | `done` |
| D0-2 | 应用外壳与三栏布局 | AppShell、TopBar、左侧栏、中央会话区、右侧资源栏骨架、窗口层挂载点 | D0-1 | `done` |
| D0-3 | 主题与视觉系统 | 语义 token、浅 / 深 / 跟随系统、字体层级、图标、菜单层级 | D0-2 | `done` |
| D0-4 | 对话时间线与输入区 | 消息、计划、工具卡片、产物卡片、审批卡片、Composer（上下文 / 模型 / 审批策略） | D0-2 | `done` |
| D0-5 | 右侧资源分区 | 文件 / 服务 / 终端 / Git 四分区、全部 / 单项 Tabs、独立折叠滚动、拖分隔线、双击均分、键盘调整 | D0-2 | `done` |
| D0-6 | 窗口层 | WindowManager、拖动 / 缩放 / 层级 / 置顶 / 最小化 / 最大化 / 关闭、顶部入口恢复 | D0-2 | `done` |
| D0-7 | 资源窗口内容 | 文件（Monaco 只读）、终端（fake 输出）、服务（状态 / 日志）、浏览器（iframe 占位）、Git Diff | D0-6 | `done` |
| D0-8 | 响应式、键盘与可访问性 | 窄屏降级、Ctrl+K / Ctrl+B / Esc、焦点可见、ARIA、无遮挡菜单 | D0-3 ~ D0-7 | `done` |
| D0-9 | Demo 验收与视觉基线 | Playwright 冒烟与截图、验收清单、人类验收记录 | D0-8 | `done` |

## 3. M0 工程底座与可信启动

目标：`node app.js` 可启动；本机 TUI 初始化；浏览器经 TUI 配对准入；`允许本次` 得短期会话，`始终允许` 必须注册 Passkey；所有业务接口默认拒绝。

| ID | 任务 | 主要产出 | 依赖 | 状态 |
|---|---|---|---|---|
| M0-1 | Server 与 workspace 扩展 | `apps/server`、`packages/{shared,agent,resources}` 占位、Fastify、统一脚本、CI、`/api/health` | D0-9 | `done` |
| M0-2 | 配置、数据目录与日志 | 数据目录解析、`config.json` + Zod、canonical origin / RP ID 推导、pino、`doctor` / `status` | M0-1 | `done` |
| M0-3 | SQLite、迁移与审计 | Drizzle schema、迁移器、WAL / 外键、审计、Passkey 表、repository 基类 | M0-2 | `done` |
| M0-4 | 本机 IPC 与 TUI 初始化 | UDS / Named Pipe、JSON 协议、init 流程、管理员凭据、TUI 骨架 | M0-3 | `done` |
| M0-5 | 配对申请与准入 | 配对状态机、TUI 审批、一次性码、allow_once 会话、trust enrollment | M0-4 | `done` |
| M0-6 | Passkey 注册与登录 | WebAuthn options / verify、challenge、设备 / credential、TUI 撤销 | M0-5 | `done` |
| M0-7 | 鉴权与传输安全 | Session / CSRF / Origin、限流、WS 鉴权、错误码、失败关闭用例 | M0-6 | `done` |
| M0-8 | Web 认证集成 | `/login`、`/pair`、Passkey 注册 / 登录、路由守卫、登出、撤销跳转 | M0-7 | `done` |
| M0-9 | 稳定入口与 M0 验收 | `app.js`、静态托管、优雅关闭、构建、M0 门禁测试 | M0-8 | `done` |

## 4. M1 项目、会话与最小 Agent

目标：登记项目、创建会话、发送任务，Agent 用文件工具读写项目并流式返回；刷新 / 重连恢复；切模型只影响下一轮。

| ID | 任务 | 主要产出 | 依赖 | 状态 |
|---|---|---|---|---|
| M1-1 | 项目登记与路径授权 | projects 表 / API、realpath 校验、Git 检测、删除仅解除关联 | G0 | `done` |
| M1-2 | 会话、Turn 与事件存储 | sessions / turns / agent_events、seq、重放 API、崩溃标记 | M1-1 | `done` |
| M1-3 | Provider 适配与 FakeProvider | ProviderAdapter、能力声明、FakeProvider、DeepSeek 适配 | G0 | `done` |
| M1-4 | 工具注册与审批引擎 | ToolRegistry、list / read / search / patch、L0–L2、项目写锁、审计 | M1-1, M1-2 | `done` |
| M1-5 | Turn Runner 与状态机 | QUEUED→…→COMPLETED、预算、取消、项目锁续租、事件写入 | M1-2, M1-3, M1-4 | `done` |
| M1-6 | 实时对话 UI | Query + WS、乐观 / 重放、工具卡片、审批卡片、错误态 | M1-5, M0-8 | `done` |
| M1-7 | 模型 Profile 与 SecretStore | 凭据加密、模型配置、下一轮切换、密钥脱敏 | M1-3 | `done` |
| M1-8 | M1 验收与 E2E | 项目 → 任务 → 刷新恢复 → 切模型 → 取消；G1 门禁 | M1-6, M1-7 | `done` |
| M1-9 | 项目目录选择器 | 本机只读目录浏览 API + 项目对话框目录树 | M1-1 | `done` |
| M1-10 | 流式对话与 Markdown | assistant.delta 广播、进行中状态、GFM 渲染 | M1-6, M1-7 | `done` |
| M1-11 | 工作区布局与工具分组 | header 品牌、侧栏重排、工具折叠、资源栏折叠、上下文用量 | M1-6, M1-7 | `done` |
| M1-12 | 自动会话标题 | 首条消息生成标题，保留手动重命名 | M1-2 | `done` |
| M1-13 | 侧栏右键操作 | 项目 / 会话右键重命名、归档 / 移除 | M1-2, M1-9 | `done` |
| M1-14 | 仅展示最终答复 | 中间助手段落折叠隐藏，只保留每 Turn 最终文本 | M1-6, M1-10 | `done` |
| M1-15 | 草稿会话 | 新建先显示本地草稿，首条消息后才创建后端会话 | M1-2, M1-6 | `done` |

## 4.1 G1 后初始化修复（2026-11-02）

按人类要求在 M2 前顺序执行 [015](015-initialization-hardening/spec.md)。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| I0-1 | 日志真实按天保留 | G1 | `done` |
| I0-2 | 初始化配置保留与崩溃恢复 | I0-1、ADR-024 accepted | `done` |
| I0-3 | 已有凭据的主密钥启动校验 | I0-2、ADR-024 accepted | `done` |
| I0-4 | 向导简化、取消密码与配置自动应用 | I0-3、ADR-024/025 accepted | `done` |
| I0-5 | 日志清理与写入启动顺序 | I0-4 | `done` |
| I0-6 | 撤回 IPC v2 与开发数据重置 | I0-5、ADR-026 accepted | `done` |
| I0-7 | 配对码显示后回车返回 | I0-6 | `done` |

## 4.2 TUI 页面与交互统一（2026-11-02）

[016 spec](016-tui-experience/spec.md) / ADR-027 已于 2026-11-02 随人类“开始实现”指令通过 G-Spec-TUI，按 T0-1 → T0-2 → T0-3 在 M2 前顺序执行。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| T0-1 | 页面容器、输入所有权、概览与退出恢复 | I0-7 done；G-Spec-TUI / ADR-027 accepted | `done` |
| T0-2 | 配对与设备页面统一 | T0-1 | `done` |
| T0-3 | 日志/审计阅读页与整体验收 | T0-2 | `done`（2026-11-02 人类验收通过） |
| T0-4 | 初始化页文案清理（人类直接指定） | T0-3 | `done` |
| T0-5 | 概览「活跃会话」口径与命名修正（用户反馈） | T0-4 | `done` |

## 4.3 统一开发/打包入口（已验收）

[017 spec](017-unified-entry/spec.md) / [ADR-028](../docs/adr/ADR-028-unified-dev-entry.md) 已获人类批准并按 U0-1→U0-2→U0-3 先于 M2 实施；2026-11-02 人类明确“验收通过”，切片关闭。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| U0-0 | 统一入口 ADR/spec/契约与评审包 | T0-3 done；人类授权文档 | `done`（仅文档） |
| U0-1 | 受管 Vite 与限定 HTTP/HMR 转发基础 | U0-0 done；G-Spec-U / ADR-028 accepted | `done`（基础模块；默认接线属 U0-2） |
| U0-2 | supervisor 接线与共享配置/统一初始化 | U0-1 | `done` |
| U0-3 | 同目录模式切换、真实 HMR 与整体交付 | U0-2 | `done`（2026-11-02 人类验收通过） |

## 5. M2 开发资源与窗口层（G2 已通过）

2026-11-05 人类已统一通过 M2 与全部纠错；下段为历史实施顺序，当前以done表格和[最终收尾](030-dev-resources/closure.md)为准。

2026-11-02 人类要求开始 M2，并确认按最新 spec；[spec](030-dev-resources/spec.md) / [plan](030-dev-resources/plan.md) / [tasks](030-dev-resources/tasks.md) / [ADR-029](../docs/adr/ADR-029-development-resource-execution.md) 已通过 G-Spec-M2。2026-11-03 人类在阅读 [PoC 证据](030-dev-resources/poc.md) 后明确开始 M2-1，G-PoC-M2 通过；M2-1 / M2-1b / M2-2 已获人类“下一步”或“继续”确认并标 done；人类“下一步”确认 M2-3 done；人类“下一步”确认 M2-3b done；人类明确开始 M2-4b，确认 M2-4 done；M2-4b 已验收 done；人类要求开始 M2-4c；M2-4c 已验收 done；人类确认继续 M2-4d；M2-4d 已验收 done；人类确认继续 M2-5；M2-5 已验收 done；M2-5b / M2-6 / M2-7 已完成，2026-11-03 M2-8曾为G2候选；2026-11-05全部后续纠错已统一验收，M2 / G2 done。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| M2-P | M2 评审草案（仅文档） | 人类起草指令 | `done`（不代表门禁通过） |
| M2-0 | 原生 PTY、进程清理、文件与锁边界 PoC | G1 / 015 / 016 / 017 done；G-Spec-M2 / ADR-029 | `done` |
| M2-1 | FileManager、写锁与资源持久化底座 | M2-0；G-PoC-M2 | `done` |
| M2-1b | 文件监听与资源事件补拉 | M2-1 | `done` |
| M2-2 | Monaco 编辑、多 Tab 与冲突恢复 | M2-1b | `done` |
| M2-3 | CommandRunner 与受管进程协调 | M2-2 | `done` |
| M2-3b | Agent 命令工具、预算、取消与输出 UI | M2-3 | `done` |
| M2-4 | TerminalManager、PTY 与输入租约 | M2-3b | `done` |
| M2-4b | xterm 真实交互与双客户端观察 | M2-4 | `done` |
| M2-4c | Agent 项目开发终端工具、用途去重与生命周期 | M2-4b | `done` |
| M2-4d | AI 终端输入、中断、统一租约与人工接管 | M2-4c | `done` |
| M2-5 | GitManager、资源动作审批与 Agent 工具 | M2-4d | `done` |
| M2-5b | Git 资源区、Diff 与审批 UI | M2-5 | `done` |
| M2-6 | 真实资源窗口、来源/项目筛选、分组与布局恢复 | M2-2, M2-4b, M2-5b | `done` |
| M2-7 | 跨资源项目锁、fencing、并发与恢复验收 | M2-6 | `done` |
| M2-8 | M2 整体验收与 G2 | M2-7 | `done`（2026-11-05人类验收） |

## M2 纠错

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| M2-9 | [项目窗口、浮栏与终端交互修正](031-project-windows/spec.md) | M2-7 done；人类直接指令 | `done`（2026-11-04） |
| M2-10 | [共享默认工作区](032-default-workspace/spec.md) | M2-9 done；人类确认共享目录 | `done`（2026-11-04） |
| M2-11 | [纯终端体验](033-terminal-experience/spec.md) | M2-10 done；人类要求继续优化 | `done`（2026-11-04） |
| M2-12 | [右侧资源区简化](034-resource-sidebar/spec.md) | M2-11 done；人类直接要求 | `done`（2026-11-04） |
| M2-13 | [固定默认项目](035-default-project/spec.md) | M2-12 done；人类直接要求 | `done`（2026-11-04） |

| M2-14 | [真实任务计划](036-conversation-experience/spec.md) | M2-13 done；用户批准 | `done` |
| M2-15 | [紧凑对话区重构](036-conversation-experience/spec.md) | M2-14 | `done`（2026-11-04） |

| M2-16 | [对话区主题统一](037-conversation-theme/spec.md) | M2-15 done；用户直接要求 | `done`（2026-11-04） |

| M2-17 | [消息框与紧凑审批](038-message-bubbles/spec.md) | M2-16 done；用户直接要求 | `done`（2026-11-05人类验收） |

| M2-18 | [消息边缘模糊过渡](039-chat-edge-blur/spec.md) | M2-17 done；用户截图指定 | `done`（2026-11-05人类验收） |

| M2-19 | [审批盾牌与上下文圆环](041-composer-controls/spec.md) | M2-18 done；用户直接要求 | `done`（2026-11-05人类验收） |

| M2-20 | [终端空态与历史入口](042-terminal-entry/spec.md) | M2-19 done；用户确认 | `done`（2026-11-05人类验收） |

| M2-21 | [Agent 关闭终端同步 Tab](043-agent-terminal-close/spec.md) | M2-20 done；用户直接要求 | `done`（2026-11-05人类验收） |

| M2-22 | [Agent 终端保留 Shell](044-agent-shell/spec.md) | M2-21 done；用户直接要求 | `done`（2026-11-05人类验收） |

| M2-23 | [欢迎区与建议](045-workspace-polish/spec.md) | M2-22 done | `done`（2026-11-05统一验收） |
| M2-24 | 窗口关闭与动画 | M2-23 | `done`（2026-11-05统一验收） |
| M2-25 | 完全自主策略 | M2-24 | `done`（2026-11-05统一验收） |
| M2-26 | 互斥侧栏与 Git 精简 | M2-25 | `done`（2026-11-05统一验收） |

| M2-27 | [Git 文件行动作](046-git-file-actions/spec.md) | M2-26 / M2-24b done；用户直接要求 | `done`（2026-11-05统一验收） |

| M2-28 | [Git 刷新反馈收敛](047-git-feedback/spec.md) | M2-27 done；用户直接要求 | `done`（2026-11-05统一验收） |

| M2-24b | 最小化位移/取消竞态修正 | M2-26 | `done`（2026-11-05统一验收） |
| M2-29 | [M2文档收尾与合并发布](030-dev-resources/closure.md) | M2-28；人类通过G2并授权发布 | `done`（仅文档/交付） |

## 5.1 资源生命周期与阶段边界文档任务

2026-11-02 人类明确产品规则并要求补文档；ADR-030 accepted，R0-0 为单个文档任务。新增 / 同步资源视图、临时 / 持久服务契约、M2/M3 spec / plan / tasks / review 与历史设计修订入口。仅文档完成，不启动功能实现、不宣称 G-Spec / G2 / G3 通过。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| R0-0 | 资源生命周期、两类服务与结果入口文档同步 | 人类明确规则及文档指令 | `done`（仅文档） |
| R0-1 | [M3/M4边界与自主部署文档](048-service-deploy-boundary/spec.md) | G2 done；用户明确决定 | `done`（仅文档；M3/M4仍draft） |

## 6. M3 开发服务与隔离预览（已验收）

2026-11-05 人类按[评审包](040-services-preview/review.md)推荐批准 G-Spec-M3：040 spec `ready`、[ADR-043](../docs/adr/ADR-043-development-preview-authorization.md) `accepted`、Q-002/Q-026 方案确认；仅授权先做 M3-0，G-PoC-M3 通过后才 M3-1。远程独立注册域 HTTPS 实测延后至后续上线实验，本阶段标未验证。M3 不含 PM2 或正式运行，不依赖 Q-003/Q-027。详 [spec](040-services-preview/spec.md)/[plan](040-services-preview/plan.md)/[tasks](040-services-preview/tasks.md)/[review](040-services-preview/review.md)。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| M3-0 | 开发执行身份与隔离预览PoC | G2；G-Spec-M3；Q-002/Q-026方案 | `done`（G-PoC 2026-11-05） |
| M3-1 | 临时登记/源退出退登/日志与事件 | M3-0；G-PoC-M3 | `done`（2026-11-05） |
| M3-2 | 当前项目服务卡片/详情/关联日志 | M3-1 | `done`（2026-11-05） |
| M3-3 | PreviewRegistry/HTTP/WS固定上游 | M3-1 | `done`（2026-11-05） |
| M3-3b | 预览隔离与生命周期安全矩阵 | M3-3 | `done`（2026-11-05） |
| M3-4 | Browser/Agent卡片/HMR/开发API | M3-2/M3-3b | `done`（2026-11-05） |
| M3-6 | 开发预览整体验收与G3 | M3-4 | `done`（G3 2026-11-05） |

编号迁移（非活动任务，不计完成）：旧M3-5的PM2 PoC/持久运行移至M4-0/M4-3；旧M3-5b的人/AI动作移至M4-3b。M3-6不再依赖迁出项，旧S10/S11移至M4 D9/D10。

## 6.1 G3 后纠错与工作区交互修正

2026-11-06 用户确认 M3-7～M3-11 已验收。 [M3 收尾记录](040-services-preview/closure.md#g3-后工作区优化验收)

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| M3-7 | [项目会话状态、折叠与浮栏层级](049-workspace-sidebar/spec.md) | G3 done，用户直接指令 | `done` |
| M3-8 | [任务结束后停止计划动画](036-conversation-experience/spec.md#m3-8-任务结束后的计划显示) | M2-14、M3-7 done，用户直接反馈 | `done` |
| M3-9 | [任务结束后显示成果](036-conversation-experience/spec.md#m3-9-任务结束后显示成果) | M2-15、M3-8 done，用户直接指令 | `done` |
| M3-10 | [Agent 工具描述与执行契约](051-agent-tool-contract/spec.md) | G3 done，用户直接指令 | `done` |
| M3-11 | [工作区前端交互优化](052-workspace-polish/spec.md) | M3-10 done，用户直接指令 | `done` |
| M3-12 | [本机预览默认开启](040-services-preview/spec.md#m3-12-本机预览默认开启) | M3-6 done，用户直接确认 | `done`（2026-11-13 用户验收） |

## 7. M4 持久运行与版本发布

当前按 ADR-050 通过普通会话命令完成 PM2 构建、部署和运维，系统提供环境与项目关联。autonomous 对已授权命令免人工步骤，命令授权、项目锁和审计继续执行。M4-1～M4-3b 保留为旧方案记录。详[spec](050-deploy/spec.md)/[plan](050-deploy/plan.md)/[tasks](050-deploy/tasks.md)/[review](050-deploy/review.md)。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| M4-P | [技术评审材料](050-deploy/review.md) | G3、M3-11 完成；用户要求开启 M4 | `done`（仅材料） |
| M4-0 | PM2全局初始化/命名空间/退出恢复PoC | M4-P；G-Spec-M4 | `done`（G-PoC-M4 2026-11-06），见[实测](050-deploy/poc.md) |
| M4-1 | Validate/Build/Artifact/Plan | M4-0；G-PoC-M4 | `done`（2026-11-06，见[验收](050-deploy/acceptance-m4-1.md)） |
| M4-2 | 策略授权与条件人工审批 | M4-1 | `done`（2026-11-06，见[验收](050-deploy/acceptance-m4-2.md)） |
| M4-3 | PM2持久运行/Apply/健康/版本/对账 | M4-2 | `done`（2026-11-06，见[验收](050-deploy/acceptance-m4-3.md)） |
| M4-3b | 服务运维页与独立运维 Agent 工具 | M4-3 | `done`（2026-11-06，见[验收](050-deploy/acceptance-m4-3b.md)） |
| M4-R0 | [PM2 命令部署与项目关联](050-deploy/spec.md) | M4-3b done；用户直接指令 | `done` |
| M4-R1 | 服务运维 UI 一致性与人工启停 | M4-R0 已实现；用户直接指令 | `done`（见[验收](050-deploy/acceptance-ui-control.md)） |
| M4-R2 | 人工控制 HTTP、项目日志与实例说明纠错 | M4-R1 人工验收反馈；用户直接指令 | `done`（见[验收](050-deploy/acceptance-service-fixes.md)） |
| M4-R3 | 系统服务生命周期契约 | M4-R2 已实现；用户直接指令 | `done`（见[验收](050-deploy/acceptance-lifecycle-contract.md)） |
| M4-R4 | 已删除 PM2 服务退出当前列表 | M4-R3 已实现；人类验收反馈 | `done`（见[验收](050-deploy/acceptance-deleted-service-list.md)） |
| M4-4 | 正式发布/恢复/策略整体验收G4 | M4-R0～R4 | `done`（G4 通过，见[收尾](050-deploy/closure.md)） |

## 8. M5 扩展与加固

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| M5-1a | [DeepSeek 官方目录、模型与档位选择](061-deepseek-integration/spec.md)（A1–A4、A8–A10） | G4；061 spec ready | `done`（2026-11-07 人类验收） |
| M5-1b | 思考模式工具续跑与推理数据 PoC 门禁（A5、A11） | M5-1a | `done`（2026-11-07 人类验收） |
| M5-1c | 单次请求用量与上下文圆环（A6、A7） | M5-1a | `done`（2026-11-07 人类验收，随 M5-1d 关闭） |
| M5-1e | 思考过程与统一执行过程区（A12） | M5-1b | `done`（2026-11-07 人类验收） |
| M5-1d | [多 Provider、能力矩阵与上下文压缩](063-multi-provider/spec.md) | M5-1a；G-Spec | `done`（2026-11-07 人类验收） |
| M5-1d-1 | Provider 注册表、GLM / 兼容适配器与端点安全 | M5-1d ready | `done`（2026-11-07 人类验收） |
| M5-1d-2a | 目录分组与凭据绑定（服务端） | M5-1d-1 | `done`（2026-11-07 人类验收） |
| M5-1d-2b | 多 Key / Provider 选择 UI | M5-1d-2a | `done`（2026-11-07 人类验收） |
| M5-1d-2d | GLM 思考模式 | M5-1d-2b | `done`（2026-11-07 人类验收） |
| M5-1d-2c | 自定义兼容端点 | M5-1d-2d | `done`（2026-11-07 人类验收） |
| M5-2 | [Scheduler：Cron、JS / Agent Job、JobRun、限流](064-scheduler/spec.md) | G4；064 spec ready | `done`（2026-11-08 当前范围） |
| M5-2-1 | 调度核心、数据模型、脚本任务与 REST | 064 ready | `done` |
| M5-2-2 | Agent 定时任务与策略快照 | M5-2-1 | `done` |
| M5-2-3 | 自动化任务 UI、通知与运行历史 | M5-2-2 | `done` |
| M5-2-4 | 调度整体验收（时区 / 恢复 / 安全） | M5-2-3 | `done`（2026-11-08 当前范围） |
| M5-3 | [npm 分发、TUI 版本提示与升级备份](065-launcher-updater/spec.md) | G4；065 spec ready | `done`（2026-11-08 首次 npm 发布） |
| M5-3-1 | npm 包、发布模式与安装冒烟 | 065 ready | `done` |
| M5-3-2 | TUI 新版本提示 | M5-3-1 | `done` |
| M5-3-3 | 升级前数据库备份与降级保护 | M5-3-1 | `done` |
| M5-3-4 | 发布文档与整体验收 | M5-3-2、M5-3-3 | `done` |
| M5-4 | [跨平台安装与运行 PoC](066-cross-platform/spec.md) | M5-1a ~ M5-1c、M5-2、M5-3 | `done`（人类确认 macOS 当前范围；Windows/Ubuntu 承诺保留，发布后跟踪） |
| M5-4-1 | 本地冒烟与三端验收表 | 066 ready | `done`（CI 已删除；本地 macOS 通过） |
| M5-5 | [安全复核、发布清单与文档定稿](067-release-hardening/spec.md) | M5-4 | `done`（G5 条件通过） |
| M5-5-1 | 安全复核清单与残余风险 | 067 spec ready | `done` |
| M5-5-2 | 人工发布 / 升级 / 回滚清单 | M5-5-1 | `done` |
| M5-5-3 | 支持矩阵、已知限制与安装文档定稿 | M5-5-1 | `done` |
| M5-5-4 | G5 验收记录与索引同步 | M5-5-2、M5-5-3 | `done` |

### 文档整理

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| DOCS-1 | [产品门户、规格导航与对齐复核](067-release-hardening/tasks.md#docs-1-产品门户规格导航与对齐复核) | M5-5-4；用户直接要求 | `done`（仅文档） |
| DOCS-2 | [Node.js 支持说明与依赖盘点](067-release-hardening/tasks.md#docs-2-nodejs-支持说明与依赖盘点) | DOCS-1；用户直接要求 | `done`（仅文档） |
| DOCS-3 | [现行文档与 Node.js 检查对齐](067-release-hardening/tasks.md#docs-3-现行文档与-nodejs-检查对齐) | DOCS-2；用户直接要求 | `done` |
| DOCS-4 | [落实 ADR-055 更新安全规范](067-release-hardening/tasks.md#docs-4-落实-adr-055-更新安全规范) | DOCS-3；用户确认 ADR-055 | `done`（仅文档） |

### 依赖维护

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| DEPS-1 | [兼容范围内的依赖升级](067-release-hardening/tasks.md#deps-1-兼容范围内的依赖升级) | DOCS-4；用户要求全面升级 | `done` |
| DEPS-2 | [AI SDK 7 与 Provider](067-release-hardening/tasks.md#deps-2-ai-sdk-7-与-provider) | DEPS-1；ADR-056 accepted | `done` |
| DEPS-3 | [SQLite 原生模块升级](067-release-hardening/tasks.md#deps-3-sqlite-原生模块升级) | DEPS-2；ADR-056 accepted | `done` |
| DEPS-4 | [Vite 8 与 React 插件](067-release-hardening/tasks.md#deps-4-vite-8-与-react-插件) | DEPS-3；ADR-056 accepted | `done` |
| DEPS-5 | [React Router 8](067-release-hardening/tasks.md#deps-5-react-router-8) | DEPS-4；ADR-056 accepted | `done` |
| DEPS-6 | [TypeScript 7 与测试构建工具](067-release-hardening/tasks.md#deps-6-typescript-7-与测试构建工具) | DEPS-5；ADR-056 accepted | `done` |
| DEPS-7 | [pnpm 包管理器升级](067-release-hardening/tasks.md#deps-7-pnpm-包管理器升级) | DEPS-6；ADR-056 accepted | `done` |

### 发布后跟踪（不计入 M5 / G5 完成条件）

验收证据与其他遗留项见 [遗留问题](../docs/open-questions.md)。

| ID | 任务 | 说明 | 状态 |
|---|---|---|---|
| M5-F1 | Windows 终端、命令、PM2 实现与 Windows 11 实机验证 | Windows 11 实机通过：check 549/31、build、platform-smoke、pack 安装、TUI、ConPTY、命令、服务/预览、PM2 生命周期 | `done` |
| M5-F1-R1 | [Windows 部署产物原子提交纠错](066-cross-platform/tasks.md#发布后跟踪-m5-f1-r1windows-部署产物提交) | M5-F1；用户授权排查 UI-F1 检查阻塞 | `done` |
| M5-F1-SHELL | [Windows 交互终端自动选择 Shell](075-windows-terminal-shell/tasks.md) | M5-F1；用户确认回退顺序 | `done`（用户验收通过，整仓检查未通过） |
| M5-F1-W10 | Windows 10 x64 1809+ 实机复测 | 同一实现；ConPTY/CIM/taskkill/Get-NetTCPConnection 均为 Windows 10 自带能力 | `done`（2026-11-18 用户实机验证通过；版本/日志未回填） |
| M5-F2 | Ubuntu 24.04 x64 实机验证与修复 | node-pty 编译回退、路径/锁/PM2 | `done`（Ubuntu 24.04 x64 已实机） |
| M5-F3 | 三端结果补齐后的支持矩阵与验收更新 | 未验证项不标通过 | `done`（2026-12-06；Ubuntu 24.04 已标支持） |

[061 DeepSeek 官方接入、模型与思考档位](061-deepseek-integration/spec.md) 于 2026-11-07 按用户确认的三项决策（旧档案忽略、思考默认开启、推理数据先实测）由 `draft` 转 `ready`，[ADR-053](../docs/adr/ADR-053-model-catalog-thinking.md) accepted。M5-1a 已交付：目录同步与缓存、模型 / 档位选择与 Turn 快照、Provider 参数、Composer 浮层与设置页；后续工具续跑与单次圆环分别由 M5-1b / M5-1c 交付。GLM、通用兼容端点、上下文压缩与跨模型迁移见 [063 规格](063-multi-provider/spec.md)（`done`，2026-11-07 人类验收）。Scheduler 见 [064 规格](064-scheduler/spec.md)（`done`，2026-11-08 当前范围验收）。

## 8.1 M6 运行时效率（070，done）

目标：让普通续步的请求体成为上一次的严格超集（由 Provider 前缀缓存承担重复成本），让长 Turn 在预算内完成或**诚实停止**。来源为仓库外的方案稿，已按当前代码复核并收敛为 [070 规格](070-runtime-efficiency/spec.md)；行为与契约变更见 [ADR-057](../docs/adr/ADR-057-runtime-efficiency.md)（`accepted`，2026-11-11）。

门禁：G-Spec-M6 于 2026-11-11 通过（D1–D7 全部采用推荐方案）。HX-5 改变资源观察语义、HX-8 的只读并发默认不做，两者仍各自需要实现验收。G-M6 原定 = A1–A8 通过且真实 Provider 基线有记录；**HX-0～HX-12 于 2026-11-12 全部收口（HX-12b 于 2026-11-18 废弃），但真实 Provider 基线始终未取得。2026-11-28 用户确认按 Q-084 降级：070/071 的发布结论只覆盖合成与 Mock 验证，不计真实命中率；命中率仍只观测、不设代码门槛（Q-032）。**

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| HX-0 | [规格、ADR 与契约草案](070-runtime-efficiency/tasks.md#hx-0-规格adr-与契约草案) | — | `done` |
| HX-1 | [用量细分与阶段耗时基线](070-runtime-efficiency/tasks.md#hx-1-用量细分与阶段耗时基线) | HX-0 | `done`（用量细分；耗时并入 HX-2） |
| HX-2 | [截止时间与请求级约束](070-runtime-efficiency/tasks.md#hx-2-截止时间与请求级约束) | HX-0 | `done` |
| HX-3 | [终态原因落库与 Job 判定](070-runtime-efficiency/tasks.md#hx-3-终态原因落库与-job-判定) | HX-2 | `done` |
| HX-4 | [工具结果结构裁剪](070-runtime-efficiency/tasks.md#hx-4-工具结果结构裁剪) | HX-0 | `done`（批次级预算待 HX-6） |
| HX-5 | [稳定前缀与资源观察移位](070-runtime-efficiency/tasks.md#hx-5-稳定前缀与资源观察移位) | HX-1 | `done` |
| HX-6 | [每步预算预检与估算校准](070-runtime-efficiency/tasks.md#hx-6-每步预算预检与估算校准) | HX-1 | `done` |
| HX-7 | [长 Turn 检查点与有界降级](070-runtime-efficiency/tasks.md#hx-7-长-turn-检查点与有界降级) | HX-6、HX-4 | `done` |
| HX-8 | [编码工具效率与只读并发](070-runtime-efficiency/tasks.md#hx-8-编码工具效率与只读并发) | HX-4 | `done`（搜索效率；并发不做） |
| HX-9 | [工具参数校验的秘密查询收敛](070-runtime-efficiency/tasks.md#hx-9-工具参数校验的秘密查询收敛卫生项) | HX-0 | `done` |
| HX-10 | [重复失败调用的循环干预](070-runtime-efficiency/tasks.md#hx-10-重复失败调用的循环干预) | HX-0 | `done` |
| HX-11 | [Turn 级 token 消耗上限](070-runtime-efficiency/tasks.md#hx-11-turn-级-token-消耗上限) | HX-1 | `done`（默认关闭，待 D10） |
| HX-12 | [turnRunner 机械拆分](070-runtime-efficiency/tasks.md#hx-12-turnrunner-机械拆分前置工程动作) | HX-0 | `done`（纯函数层；循环体见 HX-12b） |
| HX-12b | [turnRunner 循环体拆分](070-runtime-efficiency/tasks.md#hx-12b-turnrunner-循环体拆分) | HX-12 | `dropped`（2026-11-18 用户决定；082/083 后维持单循环，不再机械拆分） |

### 8.2 M6 后续：Turn 恢复与数据保留（071，done）

目标：让被中断的长 Turn 由新 Turn 接手（复用 070 HX-7 的事实），并给事件、Turn、摘要明确寿命。行为与破坏性操作见 [ADR-058](../docs/adr/ADR-058-turn-recovery-retention.md)（`accepted`，2026-11-12）。清理默认关闭，只做 dry-run。

门禁：G-Spec-M6-R 已通过——071 的 D1–D4 于 2026-11-12 确认、ADR-058 accepted、TR-1 体积报告完成；TR-4 交付为「默认关闭 + 未启用 `maxBytes` 强制淘汰」，偏差见 Q-033 / Q-034 与 [071 tasks](071-turn-recovery/tasks.md#tr-4-保留策略与清理执行)。真实 Provider 侧的恢复与缓存观测同 070：2026-11-28 按 Q-084 降级为「仅合成与 Mock 验证」。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| TR-0 | [规格与 ADR 草案](071-turn-recovery/tasks.md#tr-0-规格与-adr-草案) | — | `done` |
| TR-1 | [数据体积诊断（只读）](071-turn-recovery/tasks.md#tr-1-数据体积诊断只读) | TR-0 | `done` |
| TR-2 | [中断 Turn 恢复](071-turn-recovery/tasks.md#tr-2-中断-turn-恢复新-turn-接手) | TR-0、070 HX-7 | `done` |
| TR-3 | [恢复入口与确认交互](071-turn-recovery/tasks.md#tr-3-恢复入口与确认交互) | TR-2 | `done`（视觉待确认） |
| TR-4 | [保留策略与清理执行](071-turn-recovery/tasks.md#tr-4-保留策略与清理执行) | TR-1、TR-0 | `done`（默认关闭） |

### 8.3 M6 后续：工具调用错误预算（072，done）

目标：把“模型形状不对 → 工具拒收 → 再烧一个步进重发”的可工程消除部分压掉。审查数据与诱因见 [072 spec](072-agent-error-budget/spec.md#1-背景与问题数据审查)；2026-11-12 用户授权“从工程化角度降低大模型错误的都要做”。

门禁：G-072 = A1–A8 通过，且 `toolContract` 矩阵、biome、各包 typecheck 不回归。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| EB-1 | [补丁信封修复](072-agent-error-budget/tasks.md) | — | `done` |
| EB-2 | [参数修复层与状态别名](072-agent-error-budget/tasks.md) | — | `done` |
| EB-3 | [命令用法与脚本](072-agent-error-budget/tasks.md) | — | `done` |
| EB-4 | [审查结论与状态回填](072-agent-error-budget/tasks.md) | EB-1～EB-3 | `done` |
| EB-5 | [失败呈现与重试语义](072-agent-error-budget/tasks.md) | EB-4 | `done` |

### 8.4 M6 后续：上下文预算（073，done）

目标：修掉“读一次看不到全文 → 再读一次”的重复读根因，并让命令输出保留尾部诊断。审查数据与验收见 [073 spec](073-context-budget/spec.md#1-背景与问题数据审查)。

门禁：G-073 = A1–A4 通过，`packages/agent`、`test/agent`、`apps/web` 不回归，typecheck 与 biome 通过。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| RB-1 | [结果预算按总量分配](073-context-budget/tasks.md) | — | `done` |
| RB-2 | [读文件字符分页](073-context-budget/tasks.md) | — | `done` |
| RB-3 | [命令输出头尾保留](073-context-budget/tasks.md) | — | `done` |
| RB-4 | [审查与状态回填](073-context-budget/tasks.md) | RB-1～RB-3 | `done` |

### 8.5 发布后：模型连接与平台接入（077，done）

目标：以连接预设和独立能力目录支撑模型选择，接入 OpenCode Go、百炼、Kimi、MiniMax。验收按 [077 规格](077-model-connections/spec.md) 与 [任务卡](077-model-connections/tasks.md)。

MC-0～MC-14 已完成，spec 于 2026-11-28 转 `done`（用户确认）。真实账号验收与全套浏览器回归范围仍记录在[验收记录](077-model-connections/acceptance.md)，属已知未验证项，不是门禁。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| MC-0 | 规格、计划、ADR 与契约草案 | 061、063、UI-F18 | `done` |
| MC-1 | 官方预设、凭据版本和存量迁移 | MC-0、077 实施获准、ADR-062 accepted | `done` |
| MC-2 | 能力来源、目录同步与预算接线 | MC-1 | `done` |
| MC-3 | 设置与会话选择器 | MC-2 | `done` |
| MC-4 | OpenCode Go | MC-3 | `done` |
| MC-5 | 阿里云百炼 | MC-4 | `done` |
| MC-6 | Kimi | MC-5 | `done` |
| MC-7 | MiniMax | MC-6 | `done` |
| MC-8 | 截图输入与能力校验 | MC-7 | `done` |
| MC-9 | 以 Key 为入口的设置和会话选择器 | MC-8、ADR-063 accepted | `done` |
| MC-10 | 会话两级菜单和设置列表精简 | MC-9、ADR-064 accepted | `done` |
| MC-11 | 能力标签和 Key 弹窗 | MC-10 | `done` |
| MC-12 | 内置平台目录与推理能力校准 | MC-11 | `done` |
| MC-13 | 模型行内操作与隐藏样式 | MC-12、ADR-065 accepted | `done` |
| MC-14 | 管理 Key 弹窗布局 | MC-13 | `done`（用户自行验收） |

### 8.6 发布后 Git 日常操作（078，done）

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| GX-1 | [人工一键拉取与推送](078-git-workflow/tasks.md) | M2-5b、ADR-066 | `done` |
| GX-2 | [目录行批量暂存和取消暂存](078-git-workflow/tasks.md) | GX-1 | `done` |
| GX-3 | [差异树缩进对齐](078-git-workflow/tasks.md) | GX-2 | `done` |
| GX-4 | [提交输入框图标按钮](078-git-workflow/tasks.md) | GX-3 | `done` |
| GX-5 | [子目录项目 Git 路径基准](078-git-workflow/tasks.md#gx-5-修复记录) | GX-2 | `done` |
| GX-6 | [未跟踪差异与 Git 失败原因](078-git-workflow/tasks.md#gx-6-修复记录) | GX-5 | `done` |

### 8.7 发布后：Agent 内核轻量化（081，done）

目标：按「轻、快、省」重测内核后，修掉四处与目标直接冲突的问题——观察快照占据缓存前缀、生命周期文案三处重复、批内串行、单步可吞掉整个窗口；同时把「回复精炼」变成工程约束。决策见 [ADR-067](../docs/adr/ADR-067-lean-agent-context.md)，验收见 [081 任务卡](081-agent-lean/tasks.md#验收记录)。

门禁：G-081 = A1–A9 通过；`test/agent` 全量绿；类型与规范通过；全量并行失败的每一项都有结论。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| LE-1 | [观察块移出缓存前缀](081-agent-lean/spec.md#6-功能需求) | 070 HX-5 done | `done` |
| LE-2 | [精炼输出约束](081-agent-lean/spec.md#6-功能需求) | LE-1 | `done` |
| LE-3 | [文案只写一份](081-agent-lean/spec.md#6-功能需求) | LE-2 | `done` |
| LE-4 | [纯读批次并发](081-agent-lean/spec.md#6-功能需求) | LE-3 | `done` |
| LE-5 | [每批结果预算](081-agent-lean/spec.md#6-功能需求) | LE-4 | `done` |
| LE-6 | [验证](081-agent-lean/tasks.md#验收记录) | LE-5 | `done` |
| LE-7 | [文档与状态回填](081-agent-lean/tasks.md#验收记录) | LE-6 | `done` |

### 8.8 发布后：Agent 内核重构（082，done）

目标：在保留人类终端、Git、服务与 PM2 操作面的前提下，把 Agent 内核收成单循环 + core 工具 + 可选能力包；模型移除 Git 与交互终端工具，计划降级为 plan Profile，Agent 长任务使用后台进程/命名服务，锁收敛为 ProjectLease + ServiceLease，审计按安全关键/资源操作/调试分级。网络搜索与 subagent 不在本切片。规格见 [082](082-agent-kernel/spec.md)，基线见 [K-1](082-agent-kernel/baseline.md)，决策见 [ADR-068](../docs/adr/ADR-068-agent-kernel.md)。

门禁：G-082-Spec 于 2026-11-18 通过（spec `ready`、ADR-068 `accepted`、Q-042～Q-050 全部确认；内测允许破坏性重构，存量会话不保留旧能力）；G-082 = K-1～K-12 完成且 A1–A14 通过。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| K-1 | [ADR-068、基线、锁/审计与契约盘点](082-agent-kernel/tasks.md#k-1-adr-068基线锁审计与契约盘点) | — | `done`（2026-11-18） |
| K-2 | [Profile / ToolPack 抽象](082-agent-kernel/tasks.md#k-2-profile--toolpack-抽象) | K-1 | `done`（2026-11-18） |
| K-3 | [coding Profile 与核心提示](082-agent-kernel/tasks.md#k-3-coding-profile-与核心提示) | K-2 | `done`（2026-11-18） |
| K-12 | [run_command/run_shell 跨平台执行](082-agent-kernel/tasks.md#k-12-run_commandrun_shell-跨平台执行) | K-3 | `done`（2026-11-18） |
| K-4 | [Git 模型工具移除与人类 UI 分面](082-agent-kernel/tasks.md#k-4-git-模型工具移除与人类-ui-分面) | K-3 | `done`（2026-11-18） |
| K-5 | [终端与 Agent 模型面分离](082-agent-kernel/tasks.md#k-5-终端与-agent-模型面分离) | K-3 | `done`（2026-11-18） |
| K-6 | [后台进程能力包](082-agent-kernel/tasks.md#k-6-后台进程能力包) | K-5 | `done`（2026-11-18） |
| K-7 | [命名服务与可选预览](082-agent-kernel/tasks.md#k-7-命名服务与可选预览) | K-6 | `done`（2026-11-18） |
| K-8 | [计划可选化](082-agent-kernel/tasks.md#k-8-计划可选化) | K-3 | `done`（2026-11-18） |
| K-11 | [锁与审计契约收敛](082-agent-kernel/tasks.md#k-11-锁与审计契约收敛) | K-2 | `done`（2026-11-18） |
| K-9 | [workspace Profile、迁移与 UI](082-agent-kernel/tasks.md#k-9-workspace-profile迁移与-ui) | K-4、K-7、K-8、K-11、K-12 | `done`（2026-11-18） |
| K-10 | [A/B 验证、全量检查与文档回填](082-agent-kernel/tasks.md#k-10-ab-验证全量检查与文档回填) | K-9 | `done`（限定范围；真实模型 A/B 未运行） |

### 8.9 项目开发服务与全局 PM2 运维（083，done）

修正 082 的 Profile 与服务边界：coding 直接管理项目后台开发任务；项目服务显示真实后台进程并删除手动登记；预览按需生成；workspace 改为 service-ops 管理 Larness 隔离 PM2；旧命令不再永久锁项目。2026-11-18 自动门禁通过（check/build、Mock 24/24、Prod 20/20）；人类视觉与用户实机 PM2/旧数据未验证。规格见 [083](083-service-model/spec.md)，决策见 [ADR-069](../docs/adr/ADR-069-project-services-and-service-ops.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| S-1 | [合同、ADR、Profile 与迁移](083-service-model/tasks.md) | — | `done`（2026-11-18） |
| S-2 | [后台进程模型与 coding 工具面](083-service-model/tasks.md) | S-1 | `done`（2026-11-18） |
| S-3 | [项目服务窗口与侧栏计数](083-service-model/tasks.md) | S-2 | `done`（2026-11-18） |
| S-4 | [按需预览](083-service-model/tasks.md) | S-2 | `done`（2026-11-18） |
| S-5 | [服务运维 Profile 与 PM2 投影](083-service-model/tasks.md) | S-1、S-4 | `done`（2026-11-18） |
| S-6 | [旧命令锁恢复](083-service-model/tasks.md) | S-2 | `done`（2026-11-18） |
| S-7 | [全量验证与收口](083-service-model/tasks.md) | S-1～S-6 | `done`（2026-11-18） |

### 8.10 Agent Profile 收敛与会话 Token 统计（084，done）

把 Profile 收敛为 `coding`（完整工具、无 `update_plan`）与 `plan`（相同工具 + `update_plan`），将 Service Ops 工具合并进两者；旧 `service-ops` 会话迁移为 `coding`。同时在输入框下方增加会话累计 Token 与最后一步实测输出速度，不做不可精确的逐字实时 speed。2026-11-18 人类审核通过 spec 与 §12 决议，实施见 [ADR-070](../docs/adr/ADR-070-agent-profiles-and-usage.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| AP-1 | [规格决议、ADR、计划与任务卡](084-agent-profiles-and-usage/tasks.md#ap-1-规格决议adr计划与任务卡) | — | `done` |
| AP-2 | [Profile 收敛、提示、迁移与选择器](084-agent-profiles-and-usage/tasks.md#ap-2-profile-收敛提示迁移与选择器) | AP-1 | `done` |
| AP-3 | [会话用量 API 与步骤耗时](084-agent-profiles-and-usage/tasks.md#ap-3-会话用量-api-与步骤耗时) | AP-1 | `done` |
| AP-4 | [输入框下方用量与最后一步速度](084-agent-profiles-and-usage/tasks.md#ap-4-输入框下方用量与最后一步速度) | AP-3 | `done` |
| AP-5 | [过程呈现收敛（状态行、波形、思考）](084-agent-profiles-and-usage/tasks.md#ap-5-过程呈现收敛状态行波形思考) | AP-1 | `done` |
| AP-6 | [全量验证、契约与状态回填](084-agent-profiles-and-usage/tasks.md#ap-6-全量验证契约与状态回填) | AP-2～AP-5 | `done` |
| AP-7 | [过程标题行视觉细化（用户反馈）](084-agent-profiles-and-usage/tasks.md#ap-7-过程标题行视觉细化用户反馈) | AP-5 | `done` |
| AP-8 | [星光图标与灰底黑扫文字（用户反馈）](084-agent-profiles-and-usage/tasks.md#ap-8-星光图标与灰底黑扫文字用户反馈) | AP-7 | `done` |
| AP-9 | [动画同步为 1 秒一轮（用户反馈）](084-agent-profiles-and-usage/tasks.md#ap-9-动画同步为-1-秒一轮用户反馈) | AP-8 | `done` |
| AP-10 | [过程动画降速（用户反馈）](084-agent-profiles-and-usage/tasks.md#ap-10-过程动画降速用户反馈) | AP-9 | `done` |
| AP-11 | [会话缓存命中率（用户反馈）](084-agent-profiles-and-usage/tasks.md#ap-11-会话缓存命中率用户反馈) | AP-3、AP-4 | `done` |
| AP-12 | [Token 行在会话页常驻（用户反馈）](084-agent-profiles-and-usage/tasks.md#ap-12-token-行在会话页常驻用户反馈) | AP-4、AP-11 | `done` |
| AP-13 | [过程标题行只显示步数（用户反馈）](084-agent-profiles-and-usage/tasks.md#ap-13-过程标题行只显示步数用户反馈) | AP-5 | `done` |

### 8.11 发布后：长任务连续执行（085，done）

目标：按用户“成本不敏感、长任务必须完成”的要求，取消任务级 token / 总墙钟 / 固定接续深度限制，改为操作级超时 + 上下文自动换页 + 无进展检测。规格见 [085](085-long-task-continuity/spec.md)，决策见 [ADR-071](../docs/adr/ADR-071-long-task-continuity.md)（accepted）。2026-11-19 人类验收通过，自动门禁与未验证边界见 [acceptance](085-long-task-continuity/acceptance.md)。

门禁：G-085 = A1–A11 通过；正常长任务不因任务级预算被截断；操作级超时、安全授权、锁、审批与审计不回归。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| LC-1 | [关闭任务级预算与收尾提示](085-long-task-continuity/tasks.md#lc-1-关闭任务级预算与收尾提示) | — | `done` |
| LC-2 | [上下文换页与无事实接续](085-long-task-continuity/tasks.md#lc-2-上下文换页与无事实接续) | LC-1 | `done` |
| LC-3 | [操作级超时与无进展检测](085-long-task-continuity/tasks.md#lc-3-操作级超时与无进展检测) | LC-1 | `done` |
| LC-4 | [上下文阈值与历史加载校准](085-long-task-continuity/tasks.md#lc-4-上下文阈值与历史加载校准) | LC-2 | `done` |
| LC-5 | [终态、UI 与可观测性](085-long-task-continuity/tasks.md#lc-5-终态ui-与可观测性) | LC-2、LC-3 | `done` |
| LC-6 | [全量验证、契约与状态回填](085-long-task-continuity/tasks.md#lc-6-全量验证契约与状态回填) | LC-1～LC-5 | `done` |

### 8.12 发布后：项目指令、项目记忆与用户偏好（086，done）

目标：自动加载项目根目录的 `AGENTS.md` 与 `.larness/instructions.md`；建立“证据驱动、默认自动生效”的项目记忆与跨项目用户偏好；用硬字节预算、评分淘汰和保留期保证长期不膨胀。记忆只作为不可信事实注入，不参与授权。规格见 [086](086-project-memory/spec.md)，方案见 [plan](086-project-memory/plan.md)。

门禁：G-086 通过（2026-11-20）——Q-060～Q-070 已确认、ADR-072 accepted、A1–A16 自动验证通过、人类审核通过；后续真实 Provider 与长期使用边界见 [acceptance](086-project-memory/acceptance.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PM-0 | [规格确认与 ADR](086-project-memory/tasks.md#pm-0-规格确认与-adr) | — | `done`（2026-11-20） |
| PM-1 | [指令文件解析与装配](086-project-memory/tasks.md#pm-1-指令文件解析与装配) | PM-0 | `done`（2026-11-20） |
| PM-2 | [记忆存储、预算与保留期](086-project-memory/tasks.md#pm-2-记忆存储预算与保留期) | PM-0 | `done`（2026-11-20） |
| PM-3 | [remember/read 工具与自动学习](086-project-memory/tasks.md#pm-3-rememberread-工具与自动学习) | PM-2 | `done`（2026-11-20） |
| PM-4 | [全局用户偏好与隐私隔离](086-project-memory/tasks.md#pm-4-全局用户偏好与隐私隔离) | PM-2、PM-3 | `done`（2026-11-20） |
| PM-5 | [上下文注入与提示](086-project-memory/tasks.md#pm-5-上下文注入与提示) | PM-1、PM-2、PM-3、PM-4 | `done`（2026-11-20） |
| PM-6 | [REST、WS 与契约](086-project-memory/tasks.md#pm-6-restws-与契约) | PM-2 | `done`（2026-11-20） |
| PM-7 | [设置页记忆与偏好管理](086-project-memory/tasks.md#pm-7-设置页记忆与偏好管理) | PM-6 | `done`（2026-11-20） |
| PM-8 | [安全、E2E 与验收](086-project-memory/tasks.md#pm-8-安全e2e-与验收) | PM-1～PM-7 | `done`（2026-11-20） |

### 8.13 发布后：联网搜索工具与独立搜索连接（087，done）

目标：新增 `web_search` / `fetch_url` 普通 Agent 工具，默认关闭、会话级地球按钮显式开启；搜索 Key 与模型 Key 完全隔离；首版支持 DeepSeek 与 GLM 国内/国际，Provider 层保持通用。不使用厂商内置 server-side 搜索。规格见 [087](087-web-search/spec.md)，方案见 [plan](087-web-search/plan.md)，决策见 [ADR-073](../docs/adr/ADR-073-web-search.md)（accepted）。

门禁：G-087 通过（2026-11-20，人类验收）——A1–A9 通过；默认关闭、Key 隔离、未配置失败关闭、秘密/URL 防护、配额与结果上限、DeepSeek + GLM 映射、地球开关切换生效；真实 Key 由用户验收确认。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| WS-0 | [规格确认与 ADR](087-web-search/tasks.md#ws-0-规格确认与-adr) | — | `done`（2026-11-20） |
| WS-1 | [Provider 层：DeepSeek / GLM 适配器](087-web-search/tasks.md#ws-1-provider-层deepseek--glm-适配器) | WS-0 | `done`（2026-11-20） |
| WS-2 | [搜索连接存储、REST 与审计](087-web-search/tasks.md#ws-2-搜索连接存储rest-与审计) | WS-0 | `done`（2026-11-20） |
| WS-3 | [Agent 工具、会话开关与上下文](087-web-search/tasks.md#ws-3-agent-工具会话开关与上下文) | WS-1、WS-2 | `done`（2026-11-20） |
| WS-4 | [设置弹窗、侧栏入口与地球按钮](087-web-search/tasks.md#ws-4-设置弹窗侧栏入口与地球按钮) | WS-2、WS-3 | `done`（2026-11-20） |
| WS-5 | [契约、E2E、真实 Key 验证与收口](087-web-search/tasks.md#ws-5-契约e2e真实-key-验证与收口) | WS-1～WS-4 | `done`（2026-11-20，人类验收通过） |
| WS-6 | [交互收敛：地球禁用、列表弹窗与统一命名](087-web-search/tasks.md#ws-6-交互收敛地球禁用列表弹窗与统一命名用户反馈) | WS-4 | `done`（2026-11-20） |
| WS-7 | [设置弹窗视觉收敛：窄版卡片列表与顶部 toast](087-web-search/tasks.md) | WS-6 | `done`（2026-11-20） |
| WS-8 | [全局消息反馈统一：Toast 组件与规范](087-web-search/tasks.md#ws-8-全局消息反馈统一toast-组件与规范用户反馈) | WS-7 | `done`（2026-11-20） |

### 8.14 发布后：文档与图片附件解析、能力路由与会话外呈现（088，done）

目标：统一附件 `AttachmentArtifact` 契约；文档走本地可插拔抽取器，图片在模型支持视觉时原图透传、否则 OCR/视觉降级；长文档只注入目录并用 `read_attachment` / `search_attachment` 按需读取；附件与图片在会话气泡之外呈现。规格见 [088](088-document-attachments/spec.md)，方案见 [plan](088-document-attachments/plan.md)，决策见 [ADR-074](../docs/adr/ADR-074-document-attachments.md)（accepted）。

门禁：G-088 通过（2026-11-24 人类实机验收）。自动化部分：Q-071～Q-076 已确认，A1–A11 按自动化覆盖通过，A12–A13（多视图/HTML 保真/文本矩阵/凭据拒绝）于 2026-11-24 按自动化覆盖；格式 fixture 与路由矩阵、气泡外布局、安全与脱敏测试通过；2026-11-23 跑过 `pnpm check` 与 server build，2026-11-24 复跑 server/web 全量测试与两端 typecheck。2026-11-24 用户实机验证原文预览与端到端附件链路，spec 转 `done`。仍未逐项验证：真实大样本（300 页 PDF、加密 PDF、中文扫描件）、云端视觉外发、Mock E2E；解析未放入 worker（Q-077）、视觉连接未接线（Q-078），详见 [acceptance](088-document-attachments/acceptance.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| DA-0 | [规格确认与 ADR](088-document-attachments/tasks.md#da-0-规格确认与-adr-074) | — | `done`（2026-11-23） |
| DA-1 | [数据模型、存储与迁移 0038](088-document-attachments/tasks.md#da-1-数据模型存储与迁移-0038) | DA-0 | `done`（2026-11-23） |
| DA-2 | [上传、状态事件与删除](088-document-attachments/tasks.md#da-2-上传状态事件与删除) | DA-1 | `done`（2026-11-23） |
| DA-3 | [抽取内核与文本类格式](088-document-attachments/tasks.md#da-3-抽取内核与文本类格式) | DA-1 | `done`（2026-11-23，worker 隔离见 Q-077） |
| DA-4 | [PDF、DOCX、PPTX、XLSX 抽取](088-document-attachments/tasks.md) | DA-3 | `done`（2026-11-23） |
| DA-5 | [图片能力路由与 OCR/视觉降级](088-document-attachments/tasks.md#da-5-图片能力路由与-ocr视觉降级) | DA-2、DA-3 | `done`（2026-11-23，视觉接线见 Q-078） |
| DA-6 | [上下文预算与附件工具](088-document-attachments/tasks.md#da-6-上下文预算与附件工具) | DA-2、DA-3 | `done`（2026-11-23） |
| DA-7 | [气泡外附件、草稿托盘与预览](088-document-attachments/tasks.md#da-7-气泡外附件草稿托盘与预览) | DA-2、DA-6 | `done`（2026-11-23） |
| DA-8 | [安全、E2E 与验收](088-document-attachments/tasks.md#da-8-安全e2e-与验收) | DA-4、DA-5、DA-7 | `done`（2026-11-23，自动化范围） |
| DA-9 | [附件标签化与重复渲染修复](088-document-attachments/tasks.md#da-9-附件标签化与重复渲染修复) | DA-7 | `done`（2026-11-23） |
| DA-10 | [多视图：source 视图、文本矩阵与跨附件检索](088-document-attachments/tasks.md#da-10-多视图source-视图文本矩阵与跨附件检索2026-11-24) | DA-9 | `done`（2026-11-24） |
| DA-11 | [HTML 结构化](088-document-attachments/tasks.md#da-11-html-结构化2026-11-24) | DA-10 | `done`（2026-11-24） |
| DA-13 | [预览解析/原文视图切换](088-document-attachments/tasks.md#da-13-预览解析原文视图切换2026-11-24) | DA-10 | `done`（2026-11-24） |
| DA-12 | 附件导入项目目录 | DA-10 | `dropped`（2026-11-28 用户确认不做，Q-080 关闭） |

### 8.15 发布后：会话级前缀缓存与压缩可达（089，done）

目标：070 已保证 Turn 内前缀逐字节稳定；本切片处理跨 Turn 的剩余漏损——把日期、联网策略、记忆索引、会话摘要、附件声明移出 system，改为当前请求的尾部消息；给每个请求一线前缀指纹与断裂归因；让会话级压缩阈值低于装配裁剪预算，消除「每轮静默丢最老历史」；附件工具改为常驻。规格见 [089](089-session-prefix-cache/spec.md)，方案见 [plan](089-session-prefix-cache/plan.md)。

门禁：G-089 = spec 第 13 节 D1–D5 确认、ADR-057 修订段落定稿、spec 转 `ready`。**已于 2026-11-24 通过**（用户确认全部推荐方案）。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PA-0 | [确认 D1–D5 并补 ADR 修订草案](089-session-prefix-cache/tasks.md#pa-0-确认-d1d5-并补-adr-修订草案) | — | `done`（2026-11-24） |
| PA-1 | [稳定/易变分层装配](089-session-prefix-cache/tasks.md#pa-1-稳定易变分层装配) | PA-0 | `done`（2026-11-24） |
| PA-2 | [前缀指纹与断裂归因](089-session-prefix-cache/tasks.md#pa-2-前缀指纹与断裂归因) | PA-1 | `done`（2026-11-24） |
| PA-3 | [用量契约与按原因汇总](089-session-prefix-cache/tasks.md#pa-3-用量契约与按原因汇总) | PA-2 | `done`（2026-11-24） |
| PA-4 | [压缩可达与裁剪滞回](089-session-prefix-cache/tasks.md#pa-4-压缩可达与裁剪滞回) | PA-1 | `done`（2026-11-24） |
| PA-5 | [工具数组会话内稳定](089-session-prefix-cache/tasks.md#pa-5-工具数组会话内稳定) | PA-1 | `done`（2026-11-24） |
| PA-6 | [回归、真实 Provider 基线与验收](089-session-prefix-cache/tasks.md#pa-6-回归真实-provider-基线与验收) | PA-2, PA-3, PA-4, PA-5 | `done`（2026-11-24） |
| PA-7 | [文档与状态收口](089-session-prefix-cache/tasks.md#pa-7-文档与状态收口) | PA-6 | `done`（2026-11-24） |

### 8.16 发布后：Provider 失败重试、诊断与标题超时（090，done）

用户报告 `PROVIDER_UNAVAILABLE` / `PROVIDER_UNKNOWN` 经常让整轮 Turn 失败，且会话标题频繁不生成。诊断：内核只在 SDK 内层对 5xx/429/网络错误重试 1 次，流中断、超时与 `PROVIDER_UNKNOWN` 不重试；`statusCode` 未进日志；标题被 20 秒硬超时打断。规格见 [090](090-provider-retry/spec.md)，方案见 [plan](090-provider-retry/plan.md)。

门禁：用户 2026-11-24 直接要求“开个任务完成修改”，批准 D1–D4 推荐方案（共 3 次尝试、1s/2s 退避；`PROVIDER_UNKNOWN` 仅无状态码或 ≥500/408/409 重试；单次 >60s 不重试；标题 60s + `maxRetries: 0`）。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PR-1 | [失败测试：重试判定与 TurnRunner 行为](090-provider-retry/tasks.md#pr-1-失败测试重试判定与-turnrunner-行为) | — | `done`（2026-11-24） |
| PR-2 | [步骤级重试与结构化失败日志](090-provider-retry/tasks.md#pr-2-步骤级重试与结构化失败日志) | PR-1 | `done`（2026-11-24） |
| PR-3 | [标题超时/诊断与压缩显式重试预算](090-provider-retry/tasks.md#pr-3-标题超时诊断与压缩显式重试预算) | PR-1 | `done`（2026-11-24） |
| PR-4 | [验证、文档与状态回填](090-provider-retry/tasks.md#pr-4-验证文档与状态回填) | PR-2, PR-3 | `done`（2026-11-24） |

### 8.17 发布后：跨 Turn 工具结果回放（091，done）

跨 Turn 历史此前只重放 user/assistant 文本，上一轮工具结果不进入下一轮，上下文占用因此呈锯齿。用户 2026-11-25 直接要求实施「① 保留最近 N token 工具结果原文 + ② 旧结果按预算 prune + ③ 用量口径」。规格见 [091](091-cross-turn-tool-replay/spec.md)。

门禁：只回放 L0 只读结果；内部 `tool.replay` 不广播；预算 `clamp(window×0.05, 2k, 32k)`；超预算先折叠再省略并显式提示；089 的 NG-3/R-4 已加日期修订段。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| 091-TR-1 | `toolReplay` 模块：构造 / 解析 / redact / 预算常量 | — | `done`（2026-11-25） |
| 091-TR-2 | `turnRunner` 对 L0 成功结果写内部 `tool.replay`，不广播 | 091-TR-1 | `done`（2026-11-25） |
| 091-TR-3 | `contextAssembler` 回放：预算内原文、超预算折叠、摘要边界、裁剪配对保护 | 091-TR-2 | `done`（2026-11-25） |
| 091-TR-4 | `listSessionEvents` 过滤 `tool.replay` | 091-TR-3 | `done`（2026-11-25） |
| 091-TR-5 | 服务端单测（replay / assembler / events / turnRunner） | 091-TR-4 | `done`（2026-11-25） |
| 091-TR-6 | ③ 用量口径修订（084）：`本轮` + `会话累计` | 091-TR-5 | `done`（2026-11-25） |
| 091-TR-7 | 文档：089 修订段、ws-events 说明、STATUS | 091-TR-6 | `done`（2026-11-25） |
| 091-TR-8 | 回归修复：公开事件序号跳号时客户端补拉不得丢弃后续事件 | 091-TR-7 | `done`（2026-11-25） |

> 编号说明：本切片任务带切片号前缀（`091-TR-*`），与 [071 Turn 恢复](071-turn-recovery/tasks.md) 的 `TR-0`～`TR-4` 不重名。

### 8.18 发布后：搜索与目录列表默认忽略构建产物（092，done）

根目录 `search_code` 在含 `.pnpm-store` / 构建产物的仓库中会被 `maxFiles` 预算耗尽并返回 0 匹配；`list_files` 也会把构建目录暴露给模型。本切片把常见包存储与构建目录加入默认忽略，补根搜索预算与显式路径回归；完整 `.gitignore` / ripgrep 另开切片。规格见 [092](092-search-ignore/spec.md)，方案见 [plan](092-search-ignore/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| SI-1 | [默认忽略与回归测试](092-search-ignore/tasks.md#si-1-默认忽略与回归测试) | 051、082 | `done`（2026-11-27） |

### 8.19 发布后：工具面与结果预算（093，done）

模型工具面与 coding 习惯不一致：read 无行号且只有 12k 字符、没有 `edit`、`write_file` 只能新建、命令输出约 6k、结果统一 JSON 且 16k 字符上限会把放大后的页面再次截断。本切片把 read 行号/50KB、`edit`、`write_file` 覆盖、命令 32KB、`modelText` 纯文本结果与结果/批预算一起改到位。规格见 [093](093-tool-interface/spec.md)，方案见 [plan](093-tool-interface/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| TI-1 | [资源层 write/edit 与测试](093-tool-interface/tasks.md#ti-1-资源层-writeedit-与测试) | 092 | `done`（2026-11-27） |
| TI-2 | [modelText、预算与 read/search/command](093-tool-interface/tasks.md#ti-2-modeltext预算与-readsearchcommand) | TI-1 | `done`（2026-11-27） |
| TI-3 | [edit 工具、write 覆盖、Profile/契约](093-tool-interface/tasks.md#ti-3-edit-工具write-覆盖profile契约) | TI-2 | `done`（2026-11-27） |
| TI-4 | [turnRunner 事件、验证与收口](093-tool-interface/tasks.md#ti-4-turnrunner-事件验证与收口) | TI-3 | `done`（2026-11-27） |

### 8.20 发布后：跨 Turn 操作日志（094，done）

091 只回放 L0 只读结果，L1+ 命令/文件操作仍不进入下一轮。本切片用内部 `tool.operation` 记录有界的命令 exit+尾部、文件路径/版本/统计与失败摘要，并通过当前 user 消息 tail 注入下一 Turn；不改变 system/history，不广播内部事件。规格见 [094](094-operation-log/spec.md)，方案见 [plan](094-operation-log/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| OL-1 | [operationLog 模块与单测](094-operation-log/tasks.md#ol-1-operationlog-模块与单测) | 093 | `done`（2026-11-27） |
| OL-2 | [TurnRunner 写入 `tool.operation`](094-operation-log/tasks.md#ol-2-turnrunner-写入-tooloperation) | OL-1 | `done`（2026-11-27） |
| OL-3 | [ContextAssembler tail 注入](094-operation-log/tasks.md#ol-3-contextassembler-tail-注入) | OL-2 | `done`（2026-11-27） |
| OL-4 | [事件过滤、全量验证与收口](094-operation-log/tasks.md#ol-4-事件过滤全量验证与收口) | OL-3 | `done`（2026-11-27） |

### 8.21 发布后：单一 Agent 模式（095，done）

移除 coding/plan 切换，保留一个通用模式；`update_plan` 常驻并始终注入计划策略；旧 `plan` 作为行为一致的兼容别名，不删 `agent_profile` 列。最近计划注入 tail，当前 Turn 计划仍有 pending/running 却纯文本停止时 nudge 一次；项目指令改为“可遵循的约定，但不能授权”，并允许项目指令提高验证门禁。决策见 [ADR-075](../docs/adr/ADR-075-single-agent-mode.md)，规格见 [095](095-single-agent-mode/spec.md)，方案见 [plan](095-single-agent-mode/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| SM-1 | [Profile 合并与计划策略](095-single-agent-mode/tasks.md#sm-1-profile-合并与计划策略) | 094 | `done`（2026-11-27） |
| SM-2 | [planState、tail 与 nudge](095-single-agent-mode/tasks.md#sm-2-planstatetail-与-nudge) | SM-1 | `done`（2026-11-27） |
| SM-3 | [项目指令/验证措辞与测试](095-single-agent-mode/tasks.md#sm-3-项目指令验证措辞与测试) | SM-2 | `done`（2026-11-27） |
| SM-4 | [Composer 移除 Profile 切换](095-single-agent-mode/tasks.md#sm-4-composer-移除-profile-切换) | SM-3 | `done`（2026-11-27） |
| SM-5 | [全量验证、文档与收口](095-single-agent-mode/tasks.md#sm-5-全量验证文档与收口) | SM-4 | `done`（2026-11-27） |

### 8.22 发布后：命令 allowlist 与本轮审批复用（096，done）

标准审批下常见只读/验证命令逐条询问；同一 Turn 重复命令也重复批准。本切片把 `git status/diff/log`、`pnpm test/check/typecheck`、`rg/ls/pwd` 等保守 allowlist 降为 L1，并让同一 Turn 内相同工具+参数的调用复用一次批准；L3 仍 deny，默认仍 standard。决策见 [ADR-076](../docs/adr/ADR-076-command-allowlist-and-turn-approvals.md)，规格见 [096](096-command-approvals/spec.md)，方案见 [plan](096-command-approvals/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| CA-1 | [allowlist 分类与测试](096-command-approvals/tasks.md#ca-1-allowlist-分类与测试) | 095 | `done`（2026-11-27） |
| CA-2 | [本 Turn 审批复用](096-command-approvals/tasks.md#ca-2-本-turn-审批复用) | CA-1 | `done`（2026-11-27） |
| CA-3 | [契约/描述、全量验证与收口](096-command-approvals/tasks.md#ca-3-契约描述全量验证与收口) | CA-2 | `done`（2026-11-27） |

### 8.23 发布后：流式启动 L0 只读工具（097，done）

当前 step 结束后才执行工具；081 的纯读并发也在结束后。本切片把 L0、无锁、策略 allow 的调用在 `tool-call` 事件到达时启动，最多 8 个，结果仍按 call 顺序消费；写/锁/审批与混合批次中的非 L0 调用保持串行。三个 L0 文件工具显式 `requiresProjectLock:false`。规格见 [097](097-streaming-reads/spec.md)，方案见 [plan](097-streaming-reads/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| SR-1 | [流内预取与 L0 元数据](097-streaming-reads/tasks.md#sr-1-流内预取与-l0-元数据) | 096 | `done`（2026-11-27） |
| SR-2 | [验证、081 修订与收口](097-streaming-reads/tasks.md#sr-2-验证081-修订与收口) | SR-1 | `done`（2026-11-27） |

### 8.24 发布后：Agent 基准任务与请求级 A/B（098，done）

092–097 后缺少可重复任务基线。本切片增加 5 个离线 fixture、Larness runner 指标与可选 request dump，并提供 opencode 手动 A/B 协议；真实模型运行需要用户 Key，不进入 CI。规格见 [098](098-benchmark/spec.md)，方案见 [plan](098-benchmark/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| BM-1 | [5 个任务 fixture 与基线测试](098-benchmark/tasks.md#bm-1-5-个任务-fixture-与基线测试) | 097 | `done`（2026-11-27） |
| BM-2 | [Larness runner、指标与 request dump](098-benchmark/tasks.md#bm-2-larness-runner指标与-request-dump) | BM-1 | `done`（2026-11-27） |
| BM-3 | [A/B 协议、验证与收口](098-benchmark/tasks.md#bm-3-ab-协议验证与收口) | BM-2 | `done`（2026-11-27） |

### 8.25 发布后：edit 参数容错（099，done）

live benchmark 发现模型把 `expectedVersion` 带进 `edit`，strict schema 返回 VALIDATION_ERROR。本切片只在 `repairEditArgs` 丢弃 `expectedVersion`/`version`，其他未知字段仍拒绝；`edit` 的版本冲突、路径、CRLF 与 replaceAll 行为不变。规格见 [099](099-edit-arg-repair/spec.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| EA-1 | [删除 expectedVersion/version 并补测试](099-edit-arg-repair/tasks.md#ea-1-删除-expectedversionversion-并补测试) | 098 | `done`（2026-11-27） |

### 8.26 发布后：探索效率（100，done）

098 实机 A/B 显示 Larness 与 opencode 完成度同级，但 long-file 任务 Larness 8 次工具调用 vs opencode 5 次。本切片把 `search_code` 默认上下文改为 1 行、上下文带行号且不重复命中行，并追加窄读提示；system prompt 明确“点名文件直接读、路径未知才 list_files、package.json 只在相关时读”。规格见 [100](100-exploration-efficiency/spec.md)，方案见 [plan](100-exploration-efficiency/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| EX-1 | [搜索上下文、窄读提示与探索约束](100-exploration-efficiency/tasks.md#ex-1-搜索上下文窄读提示与探索约束) | 098 | `done`（2026-11-27；long-file 5/4；cross 5/11、multi 10/14/2 复测为方差） |

### 8.27 发布后：更大仓库基准任务（101，done）

现有 5 个 fixture 都是 4–8 个文件，无法验证跨 3–4 层 import 的定位与多文件编辑。本切片新增约 30 文件的 `checkout-discount`：测试只指向 `quote`，根因分布在 `discount.js` 和 `quote.js`，单点修复不够。规格见 [101](101-deep-repo-benchmark/spec.md)，方案见 [plan](101-deep-repo-benchmark/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| DRB-1 | [checkout-discount fixture 与测试](101-deep-repo-benchmark/tasks.md#drb-1-checkout-discount-fixture-与测试) | 098、100 | `done`（2026-11-27；Larness 6/12/38,698 与 opencode 8/12/75,253 同级，同 diff） |

### 8.28 发布后：外部真实仓库 A/B（102，done）

合成 fixture 已证明工具面同级；本切片给 runner 增加 `--repo` 模式，复制本地真实仓库、可选 setup、以副本为 baseline 运行 prompt，并复用现有指标；样例用 Larness 副本回退 099 的 `edit` 参数容错。规格见 [102](102-real-repo-ab/spec.md)，方案见 [plan](102-real-repo-ab/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| RRA-1 | [外部仓库模式与测试](102-real-repo-ab/tasks.md#rra-1-外部仓库模式与测试) | 098、101 | `done`（2026-11-27） |
| RRA-2 | [Larness 099 样例任务与文档](102-real-repo-ab/tasks.md#rra-2-larness-099-样例任务与文档) | RRA-1 | `done`（2026-11-27；Larness 13/23/59.5s vs opencode 8/10/43.1s） |

### 8.29 发布后：真实仓库探索：精确标识符优先（103，dropped）

102 的真实 Larness 099 任务显示：Larness 23 次调用/299,718 tokens，opencode 10 次/157,152 prompt tokens；差距在 Larness 先搜错误码、宽扫 875/1232 文件，再读整文件。本切片要求先搜请求里的精确字段/函数/文件，并在 `search_code` 扫描 >200 文件时提示用 path/glob 收窄。规格见 [103](103-exact-identifier-search/spec.md)，方案见 [plan](103-exact-identifier-search/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| EIS-1 | [精确标识符 prompt 与宽扫提示](103-exact-identifier-search/tasks.md#eis-1-精确标识符-prompt-与宽扫提示) | 100、102 | `dropped`（实机回退，代码已撤销） |

### 8.30 发布后：宽搜索目录摘要（104，done）

103 的 prompt 方案实机回退；本切片改为工具结果给出按 `apps/<name>` / `packages/<name>` 的命中分布，让模型自己选择 `path` 收窄。规格见 [104](104-search-directory-summary/spec.md)，方案见 [plan](104-search-directory-summary/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| SDS-1 | [目录统计与 Top dirs 提示](104-search-directory-summary/tasks.md#sds-1-目录统计与-top-dirs-提示) | 100、102 | `done`（2026-11-27；12/17/248,490/53.5s，verify 0） |

### 8.31 发布后：简单单文件任务不创建计划（105，dropped）

104 的真实 099 任务仍用了 3 次 `update_plan`；单文件一行修复 + 一个目标测试不该建计划。本切片把策略从“3+ steps”收窄为“3+ 工作项/多文件/未知范围”，明确单文件 + 一个验证是一个工作项，`update_plan` 描述同步；复杂任务计划与状态机不变。规格见 [105](105-simple-task-plan/spec.md)，方案见 [plan](105-simple-task-plan/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| STP-1 | [收窄计划策略与文案](105-simple-task-plan/tasks.md#stp-1-收窄计划策略与文案) | 095、104 | `dropped`（计划降为 0，但 tokens/耗时回退；已回退） |

### 8.32 发布后：宽搜索 Top files 摘要（106，dropped）

104 已让模型看到 `packages/agent`，但模型仍读整 `fileTools.ts`/整测试。本切片在 Top dirs 后按主要目录给出命中最多的代表文件（≤3），让模型直接读命中文件的小窗口；不改 prompt。规格见 [106](106-search-top-files/spec.md)，方案见 [plan](106-search-top-files/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| STF-1 | [文件计数与 Top files 提示](106-search-top-files/tasks.md#stf-1-文件计数与-top-files-提示) | 104 | `dropped`（实机读取/调用回退；已回退） |

### 8.33 发布后：多轮基准采集脚本（107，done）

单轮 A/B 方差大，手动重复容易漏步骤。本切片新增 `bench:rounds`：按 N 轮跑 Larness，可选自动跑 opencode 同一 fixture，输出逐轮 `rounds.json` 与中位数 `summary.json/md/csv`。规格见 [107](107-benchmark-rounds/spec.md)，方案见 [plan](107-benchmark-rounds/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| BR-1 | [多轮采集脚本与汇总](107-benchmark-rounds/tasks.md#br-1-多轮采集脚本与汇总) | 098 | `done`（2026-11-27；真实 3 轮：Larness 202,232 prompt/106.9s vs opencode 416,106/114.2s，18/18 verify=0） |

**2026-11-27 基准阶段收口**：不再新增合成 benchmark 切片（含外部仓库多轮 108）。6 个 fixture 的完成度、步骤/调用与速度已接近 opencode；保留 `bench:agent` / `bench:rounds` 作为回归工具，后续由真实项目中的具体痛点驱动。真实仓库单轮仍有差距，但继续扩基准的收益已低于真实使用反馈。

### 8.34 发布后：文件工具作用域：放开项目外读取（109，done）

读取类 Agent 文件工具接受项目外 canonical 绝对路径，写入仍限当前项目根；只保留 `<dataDir>` 与 POSIX 伪文件系统硬闸，不按文件类型或凭据目录名拒绝。规格见 [109](109-external-read-scope/spec.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| ER-1 | [路径解析与读类工具放开外部路径](109-external-read-scope/tasks.md#er-1-路径解析与读类工具放开外部路径) | 020 / 082 | `done` |
| ER-2 | [服务端 readScope 注入与工具描述](109-external-read-scope/tasks.md#er-2-服务端-readscope-注入与工具描述) | ER-1 | `done` |
| ER-3 | [契约、安全文档与整仓验证](109-external-read-scope/tasks.md#er-3-契约安全文档与整仓验证) | ER-2 | `done` |

### 8.35 发布后：新会话继承最近选择的审批策略（110，done）

用户在项目/默认工作区修改会话审批策略后，该作用域记住最后一次选择；之后新建会话按此策略创建，已有会话保持各自策略。规格见 [110](110-session-approval-default/spec.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| AD-1 | [服务端持久化项目默认审批策略](110-session-approval-default/tasks.md#ad-1-服务端持久化项目默认审批策略) | 020 | `done`（2026-11-27） |
| AD-2 | [Web 草稿继承显示与不回写](110-session-approval-default/tasks.md#ad-2-web-草稿继承显示与不回写) | AD-1 | `done`（2026-11-27） |
| AD-3 | [契约、文档与整仓验证](110-session-approval-default/tasks.md#ad-3-契约文档与整仓验证) | AD-2 | `done`（2026-11-27；`pnpm check` / `pnpm build` 通过） |

### 8.36 发布后：服务生命周期命令（112，done）

把前台受管 TUI 拆成显式的 `start` / `stop` / `tui` / `status` / `logs`：后台启动管理面、IPC 优雅停止、按需附加控制面板、状态与日志查询；裸命令只打印帮助；`pnpm dev` 保持前台受管并明确其命令边界。关闭 TUI 不再停止后台服务，在途 Turn 继续。规格见 [112](112-lifecycle-commands/spec.md)。

**已收口（2026-11-28）**：LC-1～LC-8 完成，`pnpm check` / `pnpm build` / `pnpm test:e2e` 通过，用户在 Windows 实机验证通过；`test:e2e:prod` 的 8 项失败属既有过期断言（Q-096），不计入本切片。见 [tasks](112-lifecycle-commands/tasks.md)。

### 8.37 发布后：Git 历史浏览（113，GH-1～GH-4 done，2026-12-02 验收通过）

Git 资源区补「历史」视图：按当前分支列出提交（含合并提交），展开看该提交相对第一父的文件列表，点文件看那一次的修订 diff。只读、不取写锁；不做泳道图、历史写操作、blame 与本地历史。规格见 [113](113-git-history/spec.md)，技术方案见 [plan](113-git-history/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| GH-1 | [服务端历史列表与提交详情](113-git-history/tasks.md#gh-1-服务端历史列表与提交详情) | — | `done` |
| GH-2 | [单文件修订 diff](113-git-history/tasks.md#gh-2-单文件修订-diff) | GH-1 | `done` |
| GH-3 | [历史面板与文件列表](113-git-history/tasks.md#gh-3-历史面板与文件列表) | GH-1 | `done` |
| GH-4 | [修订 Diff 视图、持久化迁移与契约同步](113-git-history/tasks.md#gh-4-修订-diff-视图持久化迁移与契约同步) | GH-2、GH-3 | `done` |

**门禁**：Q-097～Q-101 于 2026-11-28 按推荐默认确认；`pnpm check`（server 1081 通过 / 15 跳过、web 全量）、`pnpm build`、`pnpm test:e2e` 25/25 与新增认证 E2E 通过。

### 8.38 发布后：Git 资源区扁平分段（114，GT-1～GT-4 done，2026-12-02 验收通过）

113 把历史做成 Git 面板内的第二层分段，用户反馈「上面一个 tab，内部又一个 tab，很奇怪」。按用户确认的方案 A 扁平成资源区三项：**文件 / 更改 / 历史**，只有一层 `tablist`；「更改」保留原 Git 面板全部能力，「历史」保留 113 的提交浏览。面板保持挂载以保留草稿与展开状态，状态查询共享且只由激活分段轮询。只改前端，无 REST / 数据库 / 布局迁移。规格见 [114](114-git-resource-tabs/spec.md)，技术方案见 [plan](114-git-resource-tabs/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| GT-1 | [三分段红测试与 E2E 选择器](114-git-resource-tabs/tasks.md#gt-1-三分段红测试与-e2e-选择器) | 113 done | `done` |
| GT-2 | [拆分更改 / 历史面板与共享状态查询](114-git-resource-tabs/tasks.md#gt-2-拆分更改--历史面板与共享状态查询) | GT-1 | `done` |
| GT-3 | [资源区三 Tab 与 Demo 空态](114-git-resource-tabs/tasks.md#gt-3-资源区三-tab-与-demo-空态) | GT-2 | `done` |
| GT-4 | [验证、契约文档与状态回填](114-git-resource-tabs/tasks.md#gt-4-验证契约文档与状态回填) | GT-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 828 文件；server 1081 通过 / 15 跳过；web 346 通过）、`pnpm build`、`pnpm test:e2e demo.spec.ts` 19/19；认证 E2E 历史用例通过，同文件既有 Toast 断言仍属 Q-096。见 [tasks](114-git-resource-tabs/tasks.md#验收记录)。

### 8.39 发布后：非 Git 项目隐藏资源分区（115，CT-1～CT-4 done，2026-12-02 验收通过）

非 Git 项目的资源区不再显示「文件 / 更改 / 历史」切换条，文件面板独占整个资源区；项目成为 Git 仓库后分段自动恢复。判断来自新增只读 `GET /git/presence`（一次 `rev-parse --show-prefix`，失败才多跑一次 `git --version`），前端 15s 轮询 + 聚焦 / 切项目即刷，仓库消失时回落到文件区。只新增一个只读接口，无数据库、无布局迁移、无新依赖。规格见 [115](115-conditional-resource-tabs/spec.md)，技术方案见 [plan](115-conditional-resource-tabs/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| CT-1 | [服务端 /git/presence 与只读测试](115-conditional-resource-tabs/tasks.md#ct-1-服务端-gitpresence-与只读测试) | 114 done | `done` |
| CT-2 | [前端红测试：三形态、回落、轮询出现](115-conditional-resource-tabs/tasks.md#ct-2-前端红测试三形态回落轮询出现) | CT-1 | `done` |
| CT-3 | [useGitPresence 与侧栏条件渲染](115-conditional-resource-tabs/tasks.md#ct-3-usegitpresence-与侧栏条件渲染) | CT-2 | `done` |
| CT-4 | [Demo E2E、契约同步与整仓验证](115-conditional-resource-tabs/tasks.md#ct-4-demo-e2e契约同步与整仓验证) | CT-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 830 文件；server 195 文件 / 1083 通过 / 15 跳过；web 全量）、`pnpm build`、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过，同文件既有 Toast 断言仍属 Q-096。见 [tasks](115-conditional-resource-tabs/tasks.md#验收记录)。

### 8.40 发布后：Git 历史泳道图（116，GG-1～GG-4 done，2026-12-02 由 134 移除）

113 把泳道图列为非目标，2026-11-28 用户要求实现。历史列表每行左侧增加装饰性泳道图：圆点、贯穿竖线、合流与分叉曲线。布局是前端纯函数，输入就是 113 已返回的 `parents` 与 `--topo-order` 顺序，**不改服务端、不加依赖、不加接口**；列可复用、已渲染行的列号与边在加载更多后不变（前缀稳定）。颜色按列号循环现有 token，仅表示列不含语义。规格见 [116](116-git-lane-graph/spec.md)，技术方案见 [plan](116-git-lane-graph/plan.md)。

> 2026-12-02 用户反馈真实仓库里的图不对，要求直接去掉；[134](134-git-graph-removal/spec.md) 已删除实现，规格状态改为 `dropped`，以下任务保留交付记录。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| GG-1 | [布局纯函数与列表图断言红测试](116-git-lane-graph/tasks.md#gg-1-布局纯函数与列表图断言红测试) | 113 done | `done` |
| GG-2 | [layoutGitGraph 实现与纯函数用例转绿](116-git-lane-graph/tasks.md#gg-2-layoutgitgraph-实现与纯函数用例转绿) | GG-1 | `done` |
| GG-3 | [GitGraphCell 渲染并接入历史列表](116-git-lane-graph/tasks.md#gg-3-gitgraphcell-渲染并接入历史列表) | GG-2 | `done` |
| GG-4 | [认证 E2E、契约同步与整仓验证](116-git-lane-graph/tasks.md#gg-4-认证-e2e契约同步与整仓验证) | GG-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 833 文件；web 59 文件 / 365 项；server 195 文件 / 1083 通过 / 15 跳过）、`pnpm build`、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过（4 行图、2 列、merge 行 2 条出边），同文件既有 Toast 断言仍属 Q-096。见 [tasks](116-git-lane-graph/tasks.md#验收记录)。

### 8.41 发布后：历史列表行布局（117，HR-1～HR-4 done，2026-12-02 验收通过）

116 交付后用户附截图反馈行高约 100px、圆点落到标题下方。根因是图单元格里的 `svg` 用 `viewBox="0 0 10 100"` + `h-full`，父级高度为 auto 时退回固有宽高比，把整行撑到 100px。本切片把 SVG 改为绝对定位，不参与行高计算；同时重排行内信息：标题优先、`<remote>/HEAD` 别名过滤、ref 最多 2 个加 `+N`、合并标记移到第二行、文件行按泳道宽度缩进。只改前端渲染，无接口、数据库、持久化变更。实测行高 41.7px。规格见 [117](117-history-row-layout/spec.md)，技术方案见 [plan](117-history-row-layout/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| HR-1 | [红测试：ref 折叠、行高与缩进](117-history-row-layout/tasks.md#hr-1-红测试ref-折叠行高与缩进) | 116 done | `done` |
| HR-2 | [图单元格绝对定位，消除 100px 行高](117-history-row-layout/tasks.md#hr-2-图单元格绝对定位消除-100px-行高) | HR-1 | `done` |
| HR-3 | [两行行布局、ref 胶囊与文件行对齐](117-history-row-layout/tasks.md#hr-3-两行行布局ref-胶囊与文件行对齐) | HR-2 | `done` |
| HR-4 | [验证、契约同步与状态回填](117-history-row-layout/tasks.md#hr-4-验证契约同步与状态回填) | HR-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 835 文件；server 195 文件 / 1083 通过 / 15 跳过；web 60 文件 / 374 项通过）、`pnpm build`、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过（行高 41.7px、圆点居中、相邻行相接），同文件既有 Toast 断言仍属 Q-096。见 [tasks](117-history-row-layout/tasks.md#验收记录)。

### 8.42 发布后：展开提交时泳道线连续（118，EL-1～EL-4 done，2026-12-02 随泳道图移除）

117 之后用户附截图反馈「展开修改列表后，连线会断掉」。本切片在展开区左侧加一条绝对定位的泳道轨道，列 = 该行 `through ∪ outgoing`（仍在向下延续的列），宽度与横坐标同图单元格，`pointer-events-none` 且不参与布局，文件行缩进保持 117 的公式；没有延续列（如根提交）时仍渲染同宽空轨道。只改前端渲染，无接口、数据库、持久化变更。规格见 [118](118-expanded-row-lanes/spec.md)，技术方案见 [plan](118-expanded-row-lanes/plan.md)。

> 2026-12-02 [134](134-git-graph-removal/spec.md) 随泳道图一起删除轨道，规格状态改为 `dropped`，以下任务保留交付记录。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| EL-1 | [组件与 E2E 红测试](118-expanded-row-lanes/tasks.md#el-1-组件与-e2e-红测试) | 117 done | `done` |
| EL-2 | [GitGraphRail 组件与共享描边](118-expanded-row-lanes/tasks.md#el-2-gitgraphrail-组件与共享描边) | EL-1 | `done` |
| EL-3 | [展开区接入轨道](118-expanded-row-lanes/tasks.md#el-3-展开区接入轨道) | EL-2 | `done` |
| EL-4 | [契约同步与整仓验证](118-expanded-row-lanes/tasks.md#el-4-契约同步与整仓验证) | EL-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 835 文件；server 195 文件 / 1083 通过 / 15 跳过；web 60 文件 / 377 项通过）、`pnpm build`、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过（轨道 2 列、横坐标与图单元格一致、上下相接）。见 [tasks](118-expanded-row-lanes/tasks.md#验收记录)。

### 8.43 发布后：历史行信息密度重排（119，HD-1～HD-4 done，2026-12-02 验收通过）

117 之后用户反馈历史列表「感觉很拥挤」。按 340px 侧栏实测，第一行要在 268px 可用宽度里放标题、2 个 ref 胶囊、`+N` 与合并徽标，标题只剩约 96px。本切片采用方案 A 重排：ref 默认只显示 1 个（最宽 88px，其余纯文本 `+N`）、合并标记改为标题前 10px 图标、标题提级到 `text-ink` 并带 `title`、元信息改为 `hash · 作者` + 右对齐时间（10.5px）、展开行 `bg-accent-soft` + 2px 色条、文件行偏移 30 → 24px。只改前端渲染，无接口、数据库、持久化变更。规格见 [119](119-history-row-density/spec.md)，技术方案见 [plan](119-history-row-density/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| HD-1 | [ref 默认名额收紧到 1](119-history-row-density/tasks.md#hd-1-ref-默认名额收紧到-1) | 117 done | `done` |
| HD-2 | [行结构重排](119-history-row-density/tasks.md#hd-2-行结构重排) | HD-1 | `done` |
| HD-3 | [测试同步](119-history-row-density/tasks.md#hd-3-测试同步) | HD-2 | `done` |
| HD-4 | [契约同步与整仓验证](119-history-row-density/tasks.md#hd-4-契约同步与整仓验证) | HD-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 835 文件；server 195 文件 / 1083 通过 / 15 跳过；web 全绿）、`pnpm build`、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过（合并图标按 `data-testid`、行高与轨道几何保留）。提交前一次较早全量里 server `m2-poc` 原生 watcher 用例超时，单文件复跑 4/4 通过、末次全量亦全绿。见 [tasks](119-history-row-density/tasks.md#验收记录)。

### 8.44 发布后：文件树工具行作用域标签与毛玻璃圆角（120，FH-1～FH-4 done，2026-12-02 验收通过）

用户附截图反馈文件树「左上角有点空」：工具行只有右对齐的图标组，340px 侧栏里左侧约 179px 全空。本切片采用方案 A——工具行铺满，左侧显示作用域标签（未选中 = 项目名 / 会话标题 / 默认工作区，选中 = 缩短后的路径尾部，`title` 给完整值），高度 36 → 32px，删除与行菜单重复的「复制相对路径」；随后按用户追加要求把毛玻璃背景改为 8px 圆角，并同步 `inset` 左右归零，否则溢出部分会被滚动容器裁成直边。Demo 模式补同样的工具行。只改前端渲染与样式，无接口、数据库、持久化变更。规格见 [120](120-file-tree-scope-header/spec.md)，技术方案见 [plan](120-file-tree-scope-header/plan.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| FH-1 | [`shortenPath` 纯函数与单测](120-file-tree-scope-header/tasks.md#fh-1-shortenpath-纯函数与单测) | 114 done | `done` |
| FH-2 | [工具行作用域标签与按钮组重构](120-file-tree-scope-header/tasks.md#fh-2-工具行作用域标签与按钮组重构) | FH-1 | `done` |
| FH-3 | [Demo 对齐、scroll-pt 与毛玻璃圆角](120-file-tree-scope-header/tasks.md#fh-3-demo-对齐scroll-pt-与毛玻璃圆角) | FH-2 | `done` |
| FH-4 | [契约同步与整仓验证](120-file-tree-scope-header/tasks.md#fh-4-契约同步与整仓验证) | FH-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 837 文件；server 195 文件 / 1083 通过 / 15 跳过；web 61 文件 / 385 项）、`pnpm build`、`pnpm test:e2e demo.spec.ts` 19/19（含标签、32px 高度、四角圆角与 `left: 0px` 断言）。`e2e-auth/files.spec.ts` 的工具行断言因该 spec 仍被 114 / 115 的过期断言挡住（Q-108），未纳入本切片。见 [tasks](120-file-tree-scope-header/tasks.md#验收记录)。

### 8.45 发布后：Agent 询问用户与结构化回答（121，2026-11-30 验收通过）

Agent 缺少产品方向、命名或范围信息时，原来只能猜或结束 Turn 用自然语言提问。本切片参考 opencode / Claude Code 把「问答」与「审批」分开：新增 `input_requests`、`input.requested` / `input.resolved`、`GET|POST /api/input-requests/:id` 与 L0 `ask_user` 工具；回答作为工具结果返回，Turn 从 `WAITING_INPUT` 原地继续，跳过 / 超时返回 `ok=true + status` 且不计错误预算。`autonomous` / `readonly` 仍可提问但不授予任何权限；`origin=scheduled` 不提供；问题命中秘密索取模式时拒绝。UI 为输入框上方浮动卡片，支持单选 / 多选 / 其他 / 跳过 / 计时 / 键盘，时间线保留已结算卡片。见 [121 spec](121-agent-user-input/spec.md)、[ADR-078](../../docs/adr/ADR-078-user-input-separation.md) 与 [tasks](121-agent-user-input/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| 121-1 | [数据与协议](121-agent-user-input/tasks.md#任务) | — | `done` |
| 121-2 | [工具与执行层](121-agent-user-input/tasks.md#任务) | 121-1 | `done` |
| 121-3 | [Web 问答 UI](121-agent-user-input/tasks.md#任务) | 121-1/2 | `done` |
| 121-4 | [契约与验证](121-agent-user-input/tasks.md#任务) | 121-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 397 项）、`pnpm build`、`pnpm test:e2e` 26/26；新增单测 / 集成 / Web 组件用例，未新增 `ask_user` 专用 E2E。验收期间按用户反馈把多问题改为逐步作答、时间线记录改为计划同款 `问答` 卡片。见 [tasks](121-agent-user-input/tasks.md#验收记录)。

### 8.46 发布后：继续后的终态提示与重试语义（122，2026-11-30 实现完成，2026-12-02 验收通过）

用户按真实路径复现：服务中断后点击「继续」，新 Turn 以 checkpoint 合并进旧 Turn 分组；再次停止时同时出现旧切片的「执行已中断，请重新发送任务。重试」与新切片的「已停止当前执行。重试」。根因是时间线只按 `stateUser` 判断当前切片，却把组内所有终态错误项都渲染；两个「重试」也都重发整组最初的任务文本。本切片改为按 turn 切片归属终态提示（只保留最新切片；客户端级 `turnId` 缺失错误不受影响），并让「重试」发送该 error 所属切片的输入，checkpoint 切片重试 checkpoint；「继续」仍只走 `resumeTurn`。只改 Web 渲染，无接口、事件、数据库或恢复语义变更。见 [122 spec](122-turn-slice-notices/spec.md)、[plan](122-turn-slice-notices/plan.md) 与 [tasks](122-turn-slice-notices/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| 122-1 | [复现用例先红](122-turn-slice-notices/tasks.md#122-1-复现用例先红) | — | `done` |
| 122-2 | [终态提示按切片归属与按切片重试](122-turn-slice-notices/tasks.md#122-2-终态提示按切片归属与按切片重试) | 122-1 | `done` |
| 122-3 | [整仓门禁与收口](122-turn-slice-notices/tasks.md#122-3-整仓门禁与收口) | 122-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build`、`pnpm test:e2e` 26/26；新增 4 项组件用例先红后绿，未新增 E2E，未做像素级比对。见 [tasks](122-turn-slice-notices/tasks.md#验收记录)。

### 8.47 发布后：中断 Turn 统一为错误与重试（123，2026-11-30 实现完成，2026-12-02 验收通过）

用户按真实路径遇到「继续失败：this turn has no recoverable progress to carry over」：`/resume` 要求从已持久化事件重建可恢复事实，而事实只覆盖 `read_file`、`run_command` 完成结果、`file.changed`、`tool.failed`、`plan.updated` 与资源目标；服务重启打断在飞行中的工具、或刚继续出来的 checkpoint Turn 再次被停，事实都为空，服务端以 409 透传英文原文。用户确认取消「继续这个任务」入口、统一为报错 + 重试，并要求统一错误 / 重试视觉。本切片移除继续条与二次确认、删除 `timelineStore.resumeTurn`（保留 `workspaceApi.resumeTurn` 与服务端接口），`visibleErrors` 不再隐藏最新切片的 `interrupted_<turnId>`，中断 / 失败 / 停止统一渲染为 `role="alert"` 错误卡片（`rounded-xl border-danger/30`、13px 图标、`Button size="sm"` 重试），重试仍按切片重发输入。`turn.interrupted` 文案改为「上次执行被中断（服务重启或退出）。」。只改 Web 渲染层，无接口、事件、数据库或恢复语义变更，见 [123 spec](123-interrupted-as-error/spec.md)、[plan](123-interrupted-as-error/plan.md)、[ADR-079](../../docs/adr/ADR-079-interrupted-as-error.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| 123-1 | [中断用例先红](123-interrupted-as-error/tasks.md#123-1-中断用例先红) | 122 done | `done` |
| 123-2 | [错误卡片与继续入口下线](123-interrupted-as-error/tasks.md#123-2-错误卡片与继续入口下线) | 123-1 | `done` |
| 123-3 | [ADR / 契约同步与整仓门禁](123-interrupted-as-error/tasks.md#123-3-adr--契约同步与整仓门禁) | 123-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build`、`pnpm test:e2e` 26/26；新增 2 项中断用例与 1 项 reducer 用例先红后绿，删除只覆盖已下线动作的 late-resume 用例。见 [tasks](123-interrupted-as-error/tasks.md#验收记录)。终态卡片的描边视觉已由 [124](124-settled-notice-card/spec.md) 取代，语义不变。

### 8.48 发布后：终态提示改为左侧淡色小卡片（124，2026-11-30 实现完成，2026-12-02 验收通过）

123 交付的 `rounded-xl border-danger/30 bg-surface` 错误卡片被用户判为「还是不是很好看」。逐轮定位到四个问题：盒子是时间线里的第四种容器语言；定宽 + `flex-1` 把重试推到 300px 之外，读起来像表格行；近白胶囊在淡底上没有轮廓；用户亲手按的停止与服务重启都被涂成危险色，12px 中文加 `font-medium` 也偏粗。经三轮实机反馈（收尾行 → 左侧淡红卡片 → 收敛）改为：新增 `SettleNotice.tsx`，`w-fit` 贴合文本、`rounded-lg` 无边框无阴影、无图标、重试为句中 `text-accent` 行内动作，只有带错误码的失败才占第二行；语气上仅 `turn.failed` 与客户端错误用 `bg-danger/[0.045]`，`turn.interrupted` / `turn.cancelled` 用中性 `bg-surface-3`；`eventReducer` 的 `turn.interrupted` 只存原因「服务重启或退出」，「上次执行被中断」由视图拼接。只改 Web 渲染层，切片归属与重试语义不变，无接口、事件、数据库或恢复语义变更，见 [124 spec](124-settled-notice-card/spec.md)、[tasks](124-settled-notice-card/tasks.md)、[ADR-079 修订](../../docs/adr/ADR-079-interrupted-as-error.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| 124-1 | [卡片用例改写](124-settled-notice-card/tasks.md#124-1-卡片用例改写) | 123 done | `done` |
| 124-2 | [SettleNotice 抽取与三态语气](124-settled-notice-card/tasks.md#124-2-settlenotice-抽取与三态语气) | 124-1 | `done` |
| 124-3 | [ADR 修订、文档收口与整仓门禁](124-settled-notice-card/tasks.md#124-3-adr-修订文档收口与整仓门禁) | 124-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 850 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build` 通过、`pnpm test:e2e` 26/26；用例随三轮视觉调整同步改写，未新增 E2E，未做像素级比对。见 [tasks](124-settled-notice-card/tasks.md#验收记录)。

### 8.49 发布后：写屏障结算与 larness unlock（125，2026-12-01 实现完成，2026-12-02 验收通过）

用户报告「启动或者重启清空锁」：项目根一旦残留未终态操作或锁就永久 `RESOURCE_LOCKED`，`larness doctor` 还错误声称下次启动会清掉这些行。本切片把写屏障定义为「未终态 `resource_operations` + 未 tombstone 的 `resource_locks`」，在监听前只结算能证明无主的屏障：非文件 / 非进程类操作、`PREPARED` 且无进程身份、有身份但 PID 与 pgid 都不存在（Windows 只判 leader）、无保留操作引用且 owner Turn 非活跃的锁；`ps` 探测失败按不可证明处理，文件类操作启动时永不自动清理。不能证明的屏障逐条写 warn 日志，并经 `larness start` / `status`（`Locks` 行与可选 `resourceBarriers`）/ `doctor` 暴露原因码与下一步。新增 `larness unlock`：默认只读预览；`--force` 要求实例已停止，存活 PID 默认跳过，`--allow-live` 才清理；不杀进程、不删行、不迁移、不动 PM2 与实例锁，释放仍校验 fencing。见 [125 spec](125-lock-settlement/spec.md)、[plan](125-lock-settlement/plan.md)、[tasks](125-lock-settlement/tasks.md)、[ADR-080](../../docs/adr/ADR-080-write-barrier-settlement.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| 125-1 | [分类矩阵与探测单测](125-lock-settlement/tasks.md#125-1-分类矩阵与探测单测) | — | `done` |
| 125-2 | [结算核心 + 启动接线](125-lock-settlement/tasks.md#125-2-结算核心--启动接线) | 125-1 | `done` |
| 125-3 | [暴露：日志 / start / status / doctor](125-lock-settlement/tasks.md#125-3-暴露) | 125-2 | `done` |
| 125-4 | [larness unlock](125-lock-settlement/tasks.md#125-4-larness-unlock) | 125-2 | `done` |
| 125-5 | [契约与整仓门禁](125-lock-settlement/tasks.md#125-5-文档与门禁) | 125-3, 125-4 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 857 文件；server 202 文件 / 1138 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build` 通过、`pnpm test:e2e` 26/26；新增 41 项用例，既有存活 PID 屏障断言保持通过。见 [tasks](125-lock-settlement/tasks.md#验收记录2026-12-01)。

### 8.50 发布后：过期 auth E2E 修复（126，2026-12-02 实现完成）

`pnpm test:e2e:auth` 与 `test:e2e:prod` 长期停在 13/21。逐项取证后确认 6 项是选择器过期（Agent Profile 切换已按 ADR-075 下线、非仓库项目不再有 Git 分段、`设置与模型` 改名 `模型与凭据`、附件改标签芯片、提示改挂固定层），1 项是夹具缺陷：`titleSummarizer` 与 Turn 共用同一个 `ResolvedProvider`，FakeProvider 的脚本首步被标题摘要吃掉，`commands.spec.ts` 的审批与工具调用因此根本没发生。按当前 UI 重写断言并给 E2E 关闭标题摘要（`startServer` 已有该开关）；语义覆盖不减：仓库三段由 `git.spec.ts` 承接，附件改为在预览中按真实字节校验解码，审批用例仍验证批准前无副作用与只执行一次。无产品行为、接口、数据库变更。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| 126-1 | 夹具：关闭标题摘要 | — | `done` |
| 126-2 | 8 处断言重写 | 126-1 | `done` |
| 126-3 | `test:e2e:auth` / `test:e2e:prod` / `pnpm check` | 126-2 | `done` |
| 126-4 | 文档收口与提交 | 126-3 | `done` |

**门禁**：`pnpm test:e2e:auth` 21/21（3.0m）、`pnpm test:e2e:prod` 21/21（2.6m）、`pnpm check` 退出码 0（biome 857 文件；server 202 文件 / 1138 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build` 通过。见 [tasks](126-stale-auth-e2e/tasks.md#验收记录2026-12-02)。

## 9. 门禁

### G-S0 视觉 Demo

- 对齐 `larness.md` 7.1 六条：三栏 / 主题 / 右栏分区 / 红黄绿浮窗 / 输入框聚焦 / Mock 对话与审批；
- 无底部 Dock、无模拟系统标题栏、无最左侧活动栏；
- 桌面 1440×900 与窄屏各有一组截图；人类确认。
- **状态：通过（2026-11-01）**。

### G0 可信启动与认证

对应 `larness.md` 42.1：

- 未初始化时业务 API 不开放；初始化只经本机通道；
- 未授权客户端只能访问配对页；REST / WS / 静态资源均无法读取数据；
- 配对码绑定申请、限时、限次、一次消费；并发兑换只有一个成功；
- `允许本次` 过期不可重用；`始终允许` 必须完成 Passkey 注册，未完成不创建设备 / 会话；
- Passkey 登录、撤销、challenge 重放 / 过期、错误 Origin、IP 来源均有测试；
- 不签发长期设备 Token / refresh token；
- 页面刷新或断网只影响浏览器订阅；退出受管 TUI 停止管理面、Agent 和临时开发资源，独立 PM2 正式服务继续运行；
- TLS / Cookie / CSRF / Origin / WS 鉴权安全用例通过。

### G1 工作区与 Agent

对应 42.2 前半：

- DeepSeek 至少一个可用的流式工具调用场景；FakeProvider 覆盖状态机；
- 同会话并发 Turn 被拒绝或排队；
- 文件版本冲突不静默覆盖；
- 断线重放无缺口、无重复；
- 取消后不再产生新工具调用；
- 切模型只影响下一 Turn。

**状态：通过（2026-11-01，人类验收）。** 记录见 [M1 acceptance](../specs/020-workspace-agent/acceptance.md)。

### G-Spec-M2 / G-PoC-M2 已通过（2026-11-03）

- 先人类确认 030 spec / plan / tasks、资源契约和 ADR-029，含 Agent 项目 dev 终端、开发进程与源码写锁保证边界、Git 操作范围及回放限额，才能启动 M2-0；
- M2-0 提供真实 PTY / built 寻址、进程树清理、锁失效 / 重启、文件竞争 / 监听、重叠根冲突域证据；人类确认 G-PoC-M2 后才能启动 M2-1；
- PoC 失败不得静默改用非交互输出冒充终端，范围变更回到评审。

### G2 开发资源（细化草案）

- A1–A31 自动化与真实资源证据齐全；文件树 / Monaco 编辑 / Git Diff 可用，版本冲突保留草稿且不静默覆盖；
- Agent 真实执行测试命令，输出有界、超时 / 取消停止受管进程；模型离线时资源操作可用；
- 终端多 Tab / 项目筛选 / 窗口关闭或最小化 / 刷新恢复不重建 PTY；主动关闭终端 Tab 则真实终止，失败保留、其他客户端同步终态；两独立认证客户端观察同一终端，只有当前租约可输入 / resize；
- Agent / 文件 / Git 受管源码写作业从首次接入即执行共同项目锁；dev / 交互终端的非串行写边界按 ADR-029 明确；同根 / 重叠根受保护，无重叠的跨项目可并发；旧 fencing 不可续租 / 写 / 释放新锁；
- Agent 为前后端分别创建项目终端 Tab，用途去重、有界读取 / 显式停止；已交付终端与 Turn 生命周期独立，运行时可继续编辑，不宣称服务 ready；
- Git 远端动作逐次审批、参数 / 仓库快照绑定、幂等不重复副作用；
- 重启标原 PTY / 命令中断，未知旧进程未清理前不允许冲突写；TUI 退出清理受管进程；
- check / build / Demo / auth / prod / 初始化 / 统一入口 / TUI 回归通过，真实 macOS dev / built 冒烟及人类 UI / 安全验收通过；其他平台仅据实记录。

**状态：G2 已于2026-11-05通过人类整体验收；M2-0～28及M2-24b均done。已知边界保留，见[最终收尾](030-dev-resources/closure.md)。**

### G-Spec-M3 / G-PoC-M3（已通过）

- G-Spec-M3（2026-11-05）：人类按 040 评审包推荐批准 ADR-043、来源/票据/执行身份/loopback 范围及残余风险与 PoC 证据标准；仅允许 M3-0。
- 远程独立注册域 HTTPS 实测延后至后续上线实验（人类决定）；G-PoC 按已确认范围评审，远程项明确标未验证，不得宣称已支持。
- G-PoC-M3：2026-11-05 人类确认 M3-0 证据，允许开始 M3-1；远程 HTTPS 仍为未验证项，上线实验补齐。
- 失败/新依赖/范围变化回评审，不能用文档完成代替批准。

### G3 开发服务与隔离预览

- S1–S9/S12–S18真实证据：已启动开发进程登记/日志/卡片、HTTP/WS/HMR与开发API；Ctrl+C后Shell仍活但服务退登，旧流失效，端口复用不串绑；
- 独立来源/Cookie/CSP/票据/SSRF/未知状态失败关闭；当前项目卡片/详情无服务Tab/项目切换，窗口隐藏无启停；
- 自主合法登记/预览无人工停等，未鉴权/非法目标仍拒绝，关键事件/审计真实；
- 不含PM2；Q-003/Q-027在M4解决，不以正式部署未交付阻塞G3。
- **2026-11-05 人类验收通过**：M3-6 标 done，M3 关闭；远程 HTTPS 验证见 [遗留问题](../docs/open-questions.md)。

### G-Spec-M4 / G-PoC-M4（已通过）

- 2026-11-06 用户确认正常退出 TUI 后正式服务继续运行，重开可查看实际状态。G-Spec-M4 通过，先执行 [M4-0 隔离实验](050-deploy/review.md)。
- G-PoC-M4 审阅 [M4-0 的 P1–P5 真实证据](050-deploy/poc.md)，确认交付与退出边界后才能开始 M4-1。产品验收仍按 G4 执行。
- **2026-11-06 用户确认 G-PoC-M4 通过**：接受 P1–P5 证据与已记录边界，M4-0 标 `done`，允许开始 M4-1。

### G4 持久运行与版本发布（已通过）

- 当前验收按 [050 spec 的 C1–C13](050-deploy/spec.md#验收场景)，包含实际模型上下文、命令执行与 PM2 环境同源、服务项目关联、真实构建/运行/日志/退出和四策略。
- 服务观察、事件持久化和预览资源继续分域，命令超时/取消/未知不能伪报运行健康，不能依据命令返回码重复启动。
- 2026-11-07 用户确认 M4 与 M4-R0～R4 全部验收通过。原 D1–D16 记录保留为历史，自动化与平台范围见 [M4 收尾](050-deploy/closure.md)。

### G5 发布候选（2026-11-08 按 M5-3 方案更新）

- npm 更新提示、用户手动安装；不自动更新、不自动重启；
- 升级前自动备份数据库；降级用 `npm install -g larness@<version>`；不再要求签名发布包或自动回滚；
- macOS Apple Silicon 已验证；Windows 11 / Ubuntu 结果由人类实机提供，未验证不得标通过；
- [安全复核](../docs/security/review.md)、[发布清单](../docs/process/release.md)、[已知限制](../docs/known-limitations.md) 完成；
- 历史清单与现行门禁对照见 [G5 验收](067-release-hardening/acceptance.md#历史发布清单对照)；
- **G5 条件通过（2026-11-08）**：人类确认当前 macOS 范围；Windows / Ubuntu 支持承诺保留，实机与 Windows 终端/命令实现为发布后跟踪，未验证项不标通过。

## 10. 任务卡维护

### 2026-11-11 界面与输出纠错

[068 规格](068-ui-fixes/spec.md) 的 UI-F1～UI-F7 均为 done（2026-11-11）。七项依次处理 Key 刷新、确认按钮、服务终端输出、Header 版本、自动化空态、表单组件和错误 message。[任务清单与验收](068-ui-fixes/tasks.md)

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| UI-F8 | [对话执行展示](068-ui-fixes/spec.md#ui-f8-对话执行展示) | UI-F7 done | `done` |
| UI-F9 | [新对话布局与输入框过渡](068-ui-fixes/spec.md#ui-f9-新对话布局与输入框过渡) | UI-F8 done | `done` |
| UI-F10 | [最终答复气泡](068-ui-fixes/spec.md#ui-f10-最终答复气泡) | UI-F9 done | `done` |
| UI-F11 | [本机执行提示](068-ui-fixes/spec.md#ui-f11-本机执行提示) | UI-F10 done | `done` |
| UI-F12 | [对话布局稳定性](068-ui-fixes/spec.md#ui-f12-对话布局稳定性) | UI-F11 done | `done` |
| UI-F13 | [右侧资源区 Tab](068-ui-fixes/spec.md#ui-f13-右侧资源区-tab-切换) | UI-F12 done | `done` |
| UI-F14 | [Header 服务端资源占用](068-ui-fixes/spec.md#ui-f14-header-服务端资源占用) | UI-F13 done | `done` |
| UI-F15 | [项目列表拖拽排序](068-ui-fixes/spec.md#ui-f15-项目列表拖拽排序) | UI-F14 done；用户直接要求 | `done` |
| UI-F16 | [默认工作区点击不创建会话](068-ui-fixes/spec.md#ui-f16-默认工作区点击不创建会话) | UI-F15 done；用户直接反馈 | `done` |
| UI-F17 | [首屏波浪加载](068-ui-fixes/spec.md#ui-f17-首屏波浪加载) | UI-F16 done；用户直接要求 | `done`（用户验收通过，整仓检查有既有失败） |
| UI-F18 | [会话模型与全局默认](068-ui-fixes/spec.md#ui-f18-会话模型与全局默认) | UI-F17 done；用户要求 | `done`（用户验收通过，整仓检查有既有失败） |
| UI-F19 | [会话审批策略恢复](068-ui-fixes/spec.md#ui-f19-会话审批策略恢复) | UI-F18 done；用户反馈 | `done`（用户验收通过，整仓检查有既有失败） |
| UI-F20 | [新会话圆形背景](068-ui-fixes/spec.md#ui-f20-新会话圆形背景) | UI-F19、UI-F9 done；用户要求 | `done` |
| UI-F21 | [新会话动效调整](068-ui-fixes/spec.md#ui-f21-新会话动效调整) | UI-F20、M2-18 done；用户验收 | `done` |
| UI-F22 | [添加项目目录选择](068-ui-fixes/spec.md#ui-f22-添加项目目录选择) | M1-9 done；用户要求 | `done` |
| UI-F23 | [文件树打开](068-ui-fixes/tasks.md) | UI-F22 | `done` |
| UI-F24 | [新建后列表无感](068-ui-fixes/tasks.md) | UI-F23 | `done` |
| UI-F25 | [目录右键新建](068-ui-fixes/tasks.md) | UI-F24 | `done` |
| UI-F26 | [定位居中](068-ui-fixes/tasks.md) | UI-F25 | `done` |
| UI-F27 | [项目条目标识](068-ui-fixes/tasks.md) | UI-F26 | `done` |
| UI-F28 | [发送后回到底部](068-ui-fixes/tasks.md) | UI-F27 | `done`（2026-11-17） |

### 2026-11-14 资源恢复回归

- **M2-R1** [保留未核实进程的写入屏障](030-dev-resources/tasks.md#m2-r1-保留未核实进程的写入屏障)（`done`，依赖 M2-7，2026-11-14）。

### 2026-11-12 成果展示与临时文件折叠（074，done）

用户确认「临时脚本折叠进过程」方向，[074 规格](074-result-presentation/spec.md) 已按 D-1～D-5 实现并验证（2026-11-12）。验收记录见 [任务清单](074-result-presentation/tasks.md#验收记录)；真实数据浏览器视觉验收待用户确认。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| RS-1 | [服务端成果分类与终态 `fileResults`](074-result-presentation/spec.md#7-接口与契约变更) | — | `done` |
| RS-2 | [write_file 统一文件结果卡](074-result-presentation/spec.md#7-接口与契约变更) | — | `done` |
| RS-3 | [成果区与过程行渲染](074-result-presentation/spec.md#5-验收场景) | RS-1、RS-2 | `done` |
| RS-4 | [契约与文档同步](074-result-presentation/spec.md#7-接口与契约变更) | RS-1～RS-3 | `done` |
| RS-5 | [验收与状态回填](074-result-presentation/spec.md#11-测试计划) | RS-4 | `done` |

### 2026-11-14 项目资源文件管理器

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| FR-1 | [文件树与编辑器联动](076-file-explorer/tasks.md#fr-1) | M2-2、UI-F13、M2-R1 | `done` |
| FR-2 | [文件名与路径快速打开](076-file-explorer/tasks.md) | FR-1 | `done` |
| FR-3 | [新建、重命名与移动](076-file-explorer/tasks.md) | FR-2 | `done` |
| FR-4 | [文件行仅保留右键菜单](076-file-explorer/tasks.md#fr-4) | FR-3 | `done` |
| FR-5 | [会话快捷键与聚焦搜索](076-file-explorer/tasks.md#fr-5) | FR-2、FR-4 | `done` |
| FR-6 | 快速打开结果列表留白 | FR-5 | `done` |
| FR-7 | Material 文件类型图标 | FR-6 | `done` |
| FR-7-R1 | 统一入口加载文件图标 | FR-7、U0-3 | `done` |
| FR-8 | 文件树工具栏吸顶与磨砂 | FR-7-R1 | `done` |
| FR-9 | 文件工具栏局部磨砂 | FR-8 | `done` |
| FR-10 | 单文件删除与确认 | FR-9 | `done` |
| FR-11 | 公共确认弹窗与危险按钮悬停 | FR-10 | `done` |
| FR-12 | 文件树新建输入与失焦提交 | FR-11 | `done` |
| FR-13 | 目录递归删除与确认 | FR-12 | `done` |
| FR-14 | 文件与目录统一右键操作 | FR-13 | `done` |
| FR-15 | 文件树重命名失焦提交 | FR-14 | `done` |

### 2026-11-16 计划步骤即时更新（079，done）

用户报告「计划不会一步步勾下去，等全部完成才一次性全勾」。诊断确认链路（持久化 / 广播 / 重放 / 渲染）逐条生效，问题在模型行为：提示只有软约束且没有步骤级运行时机制。按用户确认的方向实施 A（提示层加硬）+ B（运行时陈旧提醒）。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PG-1 | [计划更新行为诊断复核](079-plan-progress/tasks.md#pg-1-计划更新行为诊断复核) | 036 done | `done` |
| PG-2 | [系统提示与工具描述要求同批更新](079-plan-progress/spec.md#7-接口与契约变更) | PG-1 | `done` |
| PG-3 | [运行时计划陈旧提醒](079-plan-progress/spec.md#6-功能需求) | PG-2 | `done` |
| PG-4 | [验证、文档与状态回填](079-plan-progress/tasks.md#验收记录) | PG-3 | `done` |

### 2026-11-16 计划终态呈现（080，done）

079 的附带缺陷：7/18 个有计划的 Turn 计划终态与执行事实不一致（3 个停在 running/pending 被渲染成红叉「未完成」，4 个完成后仍留 pending）。服务端不得改写步骤状态（036），因此单开呈现切片：用回合结局解释未结束的步骤，并如实报出剩余步数。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PT-1 | [终态呈现红测试](080-plan-terminal-state/tasks.md#pt-1-终态呈现红测试) | 079 done | `done` |
| PT-2 | [计划终态派生与摘要](080-plan-terminal-state/spec.md#6-功能需求) | PT-1 | `done` |
| PT-3 | [验证](080-plan-terminal-state/tasks.md#pt-3-验证) | PT-2 | `done` |
| PT-4 | [文档与状态回填](080-plan-terminal-state/tasks.md#验收记录) | PT-3 | `done` |

### 2026-11-27 手动停止按失败效果呈现（111，done）

用户直接要求「手动中断现在也按失败的效果吧」。只改 Web 读法：`turn.cancelled` 摘要显示 `Failed`、终态提示使用失败边框并保留「重试」、截断的 `running` 计划步骤显示「已中断」；服务端状态、事件、审计、Job 与恢复条件不变，取消的回合仍不提供继续入口。规格见 [111](111-manual-stop-failure/spec.md)，任务见 [tasks](111-manual-stop-failure/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| MS-1 | [手动停止呈现红测试](111-manual-stop-failure/tasks.md#ms-1-手动停止呈现红测试) | 080 done | `done` |
| MS-2 | [摘要、提示与计划步骤按失败呈现](111-manual-stop-failure/tasks.md#ms-2-摘要提示与计划步骤按失败呈现) | MS-1 | `done` |
| MS-3 | [验证](111-manual-stop-failure/tasks.md#ms-3-验证) | MS-2 | `done` |
| MS-4 | [文档、状态回填与提交](111-manual-stop-failure/tasks.md#ms-4-文档状态回填与提交) | MS-3 | `done` |
| MS-5 | [失败回合折叠失败工具行](111-manual-stop-failure/tasks.md#ms-5-失败回合折叠失败工具行) | MS-4 | `done`（2026-11-28） |

### 2026-12-02 计划即时更新提醒与结果回显（127，done）

用户按真实使用反馈「计划总是没有及时更新：一开始没有计划卡，后面突然出现，然后全部 check 掉」。只读本机 40 个有计划的 Turn 取证：链路（落库 / 广播 / 重放 / 渲染）正常，31/40 的最后一次计划更新晚于最后一次非计划工具调用，更新密度约每 42 次工具一次；082 K-8 删除了中途陈旧提醒，095 只恢复收尾 nudge，且文案允许收尾时全勾。本切片恢复确定性中途提醒、回显工具结果里的计划进度、收紧收尾文案、把多 `running` 降级而不是整次失败。不改事件形状、计划卡与终态呈现。规格见 [127](127-plan-liveness/spec.md)，任务见 [tasks](127-plan-liveness/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PL-1 | [计划提醒纯函数与单测](127-plan-liveness/tasks.md#pl-1-计划提醒纯函数与单测) | 079 done | `done` |
| PL-2 | [TurnRunner 接线与 `update_plan` 回显](127-plan-liveness/tasks.md#pl-2-turnrunner-接线与-update_plan-回显) | PL-1 | `done` |
| PL-3 | [多 `running` 修复与收尾文案](127-plan-liveness/tasks.md#pl-3-多-running-修复与收尾文案) | PL-2 | `done` |
| PL-4 | [验证、契约与状态回填](127-plan-liveness/tasks.md#pl-4-验证契约与状态回填) | PL-3 | `done` |

### 2026-12-02 文件树点击空白取消选中（128）

用户要求：右侧文件树选中一项后，点空白的地方取消选中。当前选中态只有删除、嵌套全部折叠与切换工作区三种清除方式；工具行路径与新建目标会一直跟着上次选中。本切片把文件面板滚动容器的空白点击接到 `setSelected(null)`，排除行、工具行、表单、弹窗、菜单与错误提示，真实与 Demo 共用同一判定；只改 Web 选择态，无接口 / 数据库 / 持久化变更。规格见 [128](128-file-tree-deselect/spec.md)，任务见 [tasks](128-file-tree-deselect/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| FD-1 | [空白点击判定与真实文件树接线](128-file-tree-deselect/tasks.md#fd-1-空白点击判定与真实文件树接线) | 120 done | `done` |
| FD-2 | [Demo 对齐与 E2E 断言](128-file-tree-deselect/tasks.md#fd-2-demo-对齐与-e2e-断言) | FD-1 | `done` |
| FD-3 | [验证、契约与状态回填](128-file-tree-deselect/tasks.md#fd-3-验证契约与状态回填) | FD-2 | `done` |

### 2026-12-02 文件上传下载与传输面板（129，done）

用户要求：文件夹右键「上传文件」、文件右键「下载文件」，选中目录 / 文件时 `⌘V` 上传到该目录或所在目录，拖拽到目录行上传到该目录、拖到空白上传到根目录；文件栏下方显示传输摘要，点击打开可最小化到悬浮栏的红绿灯窗口。现有文件接口是 UTF-8 文本专用（512 KiB），本切片新增原字节 `GET|PUT /api/files/raw`（下载 64 MiB / 上传 25 MiB）、默认不覆盖与显式覆盖、写锁 / 操作 / 审计 / `file.changed` 事件，以及客户端内存传输记录、底部状态条、`transfers` 窗口与 dock 入口。目录打包下载不做。规格见 [129](129-file-transfers/spec.md)，任务见 [tasks](129-file-transfers/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| FT-1 | [原字节下载接口、菜单与测试](129-file-transfers/tasks.md#ft-1-原字节下载接口菜单与测试) | 128 done | `done` |
| FT-2 | [原字节上传接口、冲突语义与测试](129-file-transfers/tasks.md#ft-2-原字节上传接口冲突语义与测试) | FT-1 | `done` |
| FT-3 | [传输 store、状态条与传输窗口](129-file-transfers/tasks.md#ft-3-传输-store状态条与传输窗口) | FT-2 | `done` |
| FT-4 | [粘贴、拖拽落点与覆盖确认](129-file-transfers/tasks.md#ft-4-粘贴拖拽落点与覆盖确认) | FT-3 | `done` |
| FT-5 | [验证、契约与状态回填](129-file-transfers/tasks.md#ft-5-验证契约与状态回填) | FT-4 | `done` |

- 开始任务：`todo → in_progress`，在 `STATUS.md` 的「当前进行中」登记。
- 完成：更新 `tasks.md` 与本节状态，把该任务移入 `STATUS.md` 的「最近收口」，提交。
- 阻塞：`blocked` + 原因 + 需要谁决策；解除后回到 `todo`。
- 新增 / 拆分任务：先改本表与对应 `tasks.md`，保持 ID 稳定；不使用“临时任务”绕过依赖。

### 2026-12-02 传输粘贴落点与底部摘要收敛（130，done）

用户按真实使用反馈两点：① 没有选中目录时，只要在文件面板里点过（空白也算），`⌘V` 就应上传到根目录；129 只认「焦点在面板内」，点空白后焦点回到 `<body>`，粘贴被放弃。② 文件栏下方只显示上传 / 下载总数（`⬆ n ⬇ n`），不要百分比、失败 / 待确认与文案。粘贴改为在文档级记录最后一次 `pointerdown` 是否落在 `[data-file-tree-scroll]`，仍排除输入框 / 编辑器与面板外按下；摘要只按方向计数，点击仍打开传输窗口。拖拽、覆盖确认、窗口与记录语义不变，无接口 / 数据库变更。规格见 [130](130-transfer-paste-footer/spec.md)，任务见 [tasks](130-transfer-paste-footer/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| TF-1 | [粘贴落点按最后一次面板按下](130-transfer-paste-footer/tasks.md#tf-1-粘贴落点按最后一次面板按下) | 129 done | `done` |
| TF-2 | [底部摘要只显示上传 / 下载总数](130-transfer-paste-footer/tasks.md#tf-2-底部摘要只显示上传--下载总数) | TF-1 | `done` |
| TF-3 | [E2E、契约与状态回填](130-transfer-paste-footer/tasks.md#tf-3-e2e契约与状态回填) | TF-2 | `done` |

- 开始任务：`todo → in_progress`，在 `STATUS.md` 的「当前进行中」登记。
- 完成：更新 `tasks.md` 与本节状态，把该任务移入 `STATUS.md` 的「最近收口」，提交。
- 阻塞：`blocked` + 原因 + 需要谁决策；解除后回到 `todo`。
- 新增 / 拆分任务：先改本表与对应 `tasks.md`，保持 ID 稳定；不使用“临时任务”绕过依赖。

### 2026-12-02 传输摘要区分总数与进行中（131，done）

130 之后用户按真实使用反馈：底部的上传 / 下载数字要表示「正在传的数量」，另在最左加一个记录总数，用列表图标、与箭头不同的颜色；清空已完成记录后总数随之减少，记录清空时整条摘要消失。改为 `total = transfers.length`，上传 / 下载只统计 `queued ∪ running`（完成、失败、待确认都不计入）；总数字用 `List` 图标与 `ink-2` 中性色，箭头保持 `accent` 色，`aria-label` 改为 `查看传输详情：共 N 项，上传 A，下载 B`。只改 `TransferStatusBar` 的派生计数与渲染，无接口 / 事件 / 数据库 / 持久化变更。规格见 [131](131-transfer-counts/spec.md)，任务见 [tasks](131-transfer-counts/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| TC-1 | [总数与进行中计数的用例](131-transfer-counts/tasks.md#tc-1-总数与进行中计数的用例) | 130 done | `done` |
| TC-2 | [摘要渲染：列表图标 + 总数 + 进行中箭头](131-transfer-counts/tasks.md#tc-2-摘要渲染) | TC-1 | `done` |
| TC-3 | [E2E、契约与状态回填](131-transfer-counts/tasks.md#tc-3-e2e契约与状态回填) | TC-2 | `done` |

- 开始任务：`todo → in_progress`，在 `STATUS.md` 的「当前进行中」登记。
- 完成：更新 `tasks.md` 与本节状态，把该任务移入 `STATUS.md` 的「最近收口」，提交。
- 阻塞：`blocked` + 原因 + 需要谁决策；解除后回到 `todo`。
- 新增 / 拆分任务：先改本表与对应 `tasks.md`，保持 ID 稳定；不使用“临时任务”绕过依赖。

### 2026-12-02 传输摘要视觉重做与分隔线统一（132，done）

131 之后用户按真实使用反馈两点：① 底部三个图标观感不佳，要求先给方案；② 文件分段的底部分隔线是封闭的、「更改」分段的内缩，要求统一。按确认的方案 B 重做摘要渲染：`ArrowUpDown`（总数）+ `ArrowUp` / `ArrowDown`（方向）替换 `List` 与带基线的箭头，颜色改为表示状态（方向有任务才 `accent`，为 0 降到 `ink-3/50` 并保留占位，失败 / 待确认追加 `danger` 徽标），左侧总数 / 1px 分隔 / 右侧方向计数分区，数字统一 11px 等宽；分隔线以「更改」为准改为左右各内缩 12px、距底边 12px。`aria-label`、`data-testid` 与点击行为不变，无接口 / 事件 / 数据库 / 持久化变更。规格见 [132](132-transfer-footer-visuals/spec.md)，任务见 [tasks](132-transfer-footer-visuals/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| TV-1 | [状态色与需处理徽标的组件用例](132-transfer-footer-visuals/tasks.md#tv-1-状态色与需处理徽标的组件用例) | 131 done | `done` |
| TV-2 | [摘要渲染重做：同族图标 + 状态色 + 分区](132-transfer-footer-visuals/tasks.md#tv-2-摘要渲染重做) | TV-1 | `done` |
| TV-3 | [分隔线内缩到与 Git 工具行对齐](132-transfer-footer-visuals/tasks.md#tv-3-分隔线内缩到与-git-工具行对齐) | TV-2 | `done` |
| TV-4 | [E2E 几何断言、契约与状态回填](132-transfer-footer-visuals/tasks.md#tv-4-e2e-几何断言契约与状态回填) | TV-3 | `done` |

### 2026-12-02 答复中的文件链接改为应用内打开（133，done）

用户按真实使用反馈：答复里的文件链接点开后会新开一个浏览器标签、重新建立连接，期望直接弹出应用内的文件窗口。`MarkdownText` 把所有 `<a>` 渲染成 `target="_blank"`，而工作区根相对路径在生产环境会命中 SPA fallback，等于又打开一个 Larness 页面。本切片新增 `parseFileHref` 识别当前工作区根相对路径（支持 `./`、百分号编码与 `:12` / `#L12` 行号后缀），经 `FileLinkProvider` 调用现有 `openFile()` 在当前 `files` 窗口打开普通 Tab；外部链接、危险协议、越界路径、附件预览与 Demo 行为不变，失败走既有 Toast。首版不跳行号，也不支持绝对路径 / `file://` / 项目外文件。无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。规格见 [133](133-answer-file-links/spec.md)，任务见 [tasks](133-answer-file-links/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| AFL-1 | [链接识别解析器与正反例](133-answer-file-links/tasks.md#afl-1-链接识别解析器与正反例) | — | `done` |
| AFL-2 | [Provider、MarkdownText 与 AppShell 接线](133-answer-file-links/tasks.md#afl-2-provider-markdowntext-与-appshell-接线) | AFL-1 | `done` |
| AFL-3 | [E2E、文档与状态回填](133-answer-file-links/tasks.md#afl-3-e2e文档与状态回填) | AFL-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 872 文件；web 67 文件 / 459 项；server 203 文件 / 1154 通过 / 15 跳过）、`pnpm build` 通过、`pnpm test:e2e` 26/26、完整认证 E2E 23/23（含新增 `file-links.spec.ts`）；2026-12-02 用户实机验收通过。见 [tasks](133-answer-file-links/tasks.md#验收记录)。

### 2026-12-02 移除 Git 历史泳道图（134，done）

用户按真实使用反馈：「git历史显示的泳道图不对，直接把这个去掉吧」。116 引入、118 扩展、117 / 119 调整过的装饰性泳道图在真实仓库的合并 / 分页场景下与拓扑对不上，用户选择去掉而不是修正。本切片删除 `gitGraph.ts`、`GitGraphCell.tsx` 与对应单测，`GitHistoryList` 不再计算图布局、不渲染单元格与展开区轨道，文件行缩进固定为 24px；行布局、合并图标、ref 折叠、Diff 打开与 `/git/log` 返回的 `parents` 全部不变，无 REST / WS / 数据库 / 配置 / 依赖变更。规格见 [134](134-git-graph-removal/spec.md)，任务见 [tasks](134-git-graph-removal/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| GR-1 | [先改用例：断言不再渲染图](134-git-graph-removal/tasks.md#gr-1-先改用例断言不再渲染图) | — | `done` |
| GR-2 | [删除图实现并恢复固定缩进](134-git-graph-removal/tasks.md#gr-2-删除图实现并恢复固定缩进) | GR-1 | `done` |
| GR-3 | [E2E、文档与状态回填](134-git-graph-removal/tasks.md#gr-3-e2e文档与状态回填) | GR-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 869 文件；web 66 文件 / 449 项；server 203 文件 / 1154 通过 / 15 跳过）、`pnpm build` 通过、认证 E2E `git.spec.ts` 2/2。见 [tasks](134-git-graph-removal/tasks.md#验收记录)。

### 2026-12-02 侧栏底部显示服务端主机身份（135，done）

用户按真实使用反馈确认侧栏左下角的头像字母、`bulv` 与「本机操作者」都是写死的静态文本，要求改为显示运行 Larness 的服务端计算机名并去掉无意义副标题。方案经人类确认：新增已认证只读 `GET /api/system/host` 返回 `hostname` / `platform` / `arch`，服务端清洗控制字符并按 64 字符截断、空值回退 `Larness`；侧栏第一行显示去掉 `.local` 并把 `-` / `_` 转空格的美化主机名（`title` 保留原值），第二行显示 `macOS · arm64` 形式的平台与架构，头像取主机名首字母并删除写死的在线绿点，取不到时显示 `Larness 主机` 占位。主机名只对已认证会话返回，不进 `/api/bootstrap`、日志与审计；无数据库 / WS / 配置 / 依赖变更。规格见 [135](135-server-host-label/spec.md)，任务见 [tasks](135-server-host-label/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| HL-1 | [服务端主机信息与只读接口](135-server-host-label/tasks.md#hl-1-服务端主机信息与只读接口) | — | `done` |
| HL-2 | [Web 格式化与侧栏渲染](135-server-host-label/tasks.md#hl-2-web-格式化与侧栏渲染) | HL-1 | `done` |
| HL-3 | [契约、文档与状态回填](135-server-host-label/tasks.md#hl-3-契约文档与状态回填) | HL-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 874 文件；web 67 文件 / 458 项；server 204 文件 / 1161 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](135-server-host-label/tasks.md#验收记录)。

### 2026-12-03 停止后进程退出与安装目录占用（136）

用户已执行 `larness stop` 后，`npm install -g larness` 仍在重命名 `...\node_modules\larness\apps\server` 时报 `EBUSY`。取证确认管理面已完成优雅关闭（锁、IPC、数据库释放），但 Node 进程仍存活；后台进程 CWD 正是安装包内的 `apps/server`，Windows 因此拒绝重命名。本切片让入口在关闭完成后显式退出，并让 `larness stop` 等待记录 PID 真正退出；锁已释放但进程仍存活时返回 1 并提示 PID，不发送信号、不新增 `--force`。无 REST / WS / 数据库 / 配置 / 依赖变更。规格见 [136](136-shutdown-exit/spec.md)，任务见 [tasks](136-shutdown-exit/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| SE-1 | [优雅关闭完成后入口进程退出](136-shutdown-exit/tasks.md#se-1-优雅关闭完成后入口进程退出) | — | `done` |
| SE-2 | [`larness stop` 等待进程真正退出](136-shutdown-exit/tasks.md#se-2-larness-stop-等待进程真正退出) | SE-1 | `done` |
| SE-3 | [契约、文档、状态回填与门禁](136-shutdown-exit/tasks.md#se-3-契约文档状态回填与门禁) | SE-2 | `done` |

**门禁**：`pnpm check` 通过（biome 无违规；web 67 文件 / 458 项；server 202 文件 / 1147 通过 + 33 跳过；首轮 2 项既有命令时序用例在并发下失败，单文件复跑通过，二次全量全绿）、`pnpm build` 通过；Windows 仓库内 `node app.js start` → `node app.js stop` 实测进程退出、锁删除。见 [tasks](136-shutdown-exit/tasks.md#验收记录)。
### 2026-12-02 Passkey 登录页点击时获取新 challenge（137，done）

用户按真实使用反馈：退出登录很久后，未刷新的登录页点「使用 Passkey 登录」会报「登录挑战已过期」，必须手动刷新页面。原因是登录页挂载时预取 authentication challenge 并在点击时复用，而服务端 challenge 只保留 5 分钟且验证前先消费；页面空闲或一次验证失败后，旧 challenge 必然失效。改为登录页不预取，每次点击都先请求新的 `authentication/options` 再调用 WebAuthn，失败后下一次点击自动换新，无需刷新；服务端 TTL、一次性消费、Origin / RP ID 校验与会话签发不变，无接口 / 数据库 / 配置 / 依赖变更。规格见 [137](137-passkey-login-freshness/spec.md)，任务见 [tasks](137-passkey-login-freshness/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PF-1 | [登录 challenge 新鲜度用例](137-passkey-login-freshness/tasks.md#pf-1-登录-challenge-新鲜度用例) | — | `done` |
| PF-2 | [点击时获取新 challenge](137-passkey-login-freshness/tasks.md#pf-2-点击时获取新-challenge) | PF-1 | `done` |
| PF-3 | [文档、门禁与状态回填](137-passkey-login-freshness/tasks.md#pf-3-文档门禁与状态回填) | PF-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 461 项；server 205 文件 / 1165 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](137-passkey-login-freshness/tasks.md#验收记录)。

### 2026-12-04 统一文件列表与 Git 历史的行状态视觉（138，done）

用户按真实使用反馈：「文件列表、git历史列表的hover和选中的效果，保持和左侧项目、会话的效果视觉统一」。左侧 `ProjectSidebar` 的项目行 / 会话行一直是 hover `black/[.035]`（暗色 `white/[.05]`）+ `text-ink`、选中 `bg-accent-soft` + `font-medium` + `rounded-md` + `transition-colors`；右侧文件树 hover 直接用 `bg-accent-soft`、选中把文字染成 `text-accent`，Git 历史 hover 用 `bg-surface-2`、展开靠 2px `bg-accent` 竖条。本切片只改行内 Tailwind 类：文件树（真实与 Demo）与历史提交行 / 展开文件行 / 「加载更多」统一为导航的 hover 与选中观感，历史展开态删除强调竖条并把标题加粗。行为、可访问属性、拖放环、禁用态、Diff 打开与分页均不变，无 REST / WS / 数据库 / 配置 / 依赖变更。规格见 [138](138-list-row-states/spec.md)，任务见 [tasks](138-list-row-states/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| LR-1 | [行状态回归用例](138-list-row-states/tasks.md#lr-1-行状态回归用例) | — | `done` |
| LR-2 | [文件树与历史行样式统一](138-list-row-states/tasks.md#lr-2-文件树与历史行样式统一) | LR-1 | `done` |
| LR-3 | [文档、门禁与状态回填](138-list-row-states/tasks.md#lr-3-文档门禁与状态回填) | LR-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 463 项；server 205 文件 / 1165 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](138-list-row-states/tasks.md#验收记录)。

### 2026-12-04 底部传输与 Git 工具栏改为进度环卡片（139，done）

用户按真实使用反馈：「文件底部的传输信息和git更改底部的信息改成一个圆角的card置于底部，现在感觉有点丑」，随后在四套候选（进度环 / 双行 / 胶囊 / 素条）中选定「进度环 + 当前文件」。传输摘要与 Git 工具栏统一为 `rounded-xl` + `border-line` + `bg-surface/90` + 卡片阴影的 44px 底栏，左右与底部留白各 12px，切换「文件 / 更改」时分段底边不再跳动。传输卡片左侧按已传字节绘制 SVG 进度环，中间两行为当前文件名（空闲时「队列已空闲」）与「共 n 项 · ↑a ↓b」，失败 / 冲突追加危险色徽标；Git 卡片为 `accent-soft` 分支图标 + 两行分支信息 + 同步胶囊 + 拉取 / 推送 / 刷新。点击行为、`aria-label` / `data-testid`、计数口径、禁用条件与 `aria-busy` 均不变；选型用的临时切换器已删除，无 REST / WS / 数据库 / 配置 / 依赖变更。规格见 [139](139-footer-cards/spec.md)，任务见 [tasks](139-footer-cards/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| FC-1 | [四套候选与临时切换（选型）](139-footer-cards/tasks.md#fc-1-四套候选与临时切换选型) | — | `done` |
| FC-2 | [收敛为进度环卡片](139-footer-cards/tasks.md#fc-2-收敛为进度环卡片) | FC-1 | `done` |
| FC-3 | [回归用例、文档与状态回填](139-footer-cards/tasks.md#fc-3-回归用例文档与状态回填) | FC-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 466 项；server 205 文件 / 1165 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](139-footer-cards/tasks.md#验收记录)。

### 2026-12-04 文件树切换显示默认忽略项（140，done）

用户直接要求：右侧文件树在「快速打开文件」与「全部折叠」之间增加切换按钮，控制是否显示默认忽略的隐藏目录，「可以控制显示所有」，并明确 Agent 工具不要改动。本切片给目录列表增加可选 `showIgnored=true`（默认关闭、仅 Web 文件树使用），`DEFAULT_IGNORED`、`list_files` / `search_code`、快速打开与监听快照的过滤语义全部不变；受保护运行数据目录与符号链接过滤也不受开关影响。按钮状态作为浏览器视图偏好持久化。规格见 [140](140-file-tree-show-ignored/spec.md)，任务见 [tasks](140-file-tree-show-ignored/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| SI-1 | [目录列表显式忽略开关](140-file-tree-show-ignored/tasks.md#si-1-目录列表显式忽略开关服务端--用例) | — | `done` |
| SI-2 | [文件树工具栏切换按钮与视图偏好](140-file-tree-show-ignored/tasks.md#si-2-文件树工具栏切换按钮与视图偏好) | SI-1 | `done` |
| SI-3 | [契约、文档、门禁与状态回填](140-file-tree-show-ignored/tasks.md#si-3-契约文档门禁与状态回填) | SI-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 468 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](140-file-tree-show-ignored/tasks.md#验收记录)。

### 2026-12-04 文件树拖拽移动文件与目录（141，done）

用户直接要求：右侧文件列表要能把文件、文件夹拖到某个文件夹里完成移动；并确认落点采用「文件夹行 = 该文件夹、文件行 = 其父文件夹、树内空白 = 工作区根」，且包含悬停自动展开与边缘自动滚动。拖动只复用现有 `move` / `moveDirectory` 文件动作（版本校验、幂等、共同根锁、审计、事件、对账均不变），无 REST / 共享 schema / 数据库 / 事件 / 配置变更；不做同级自由排序、多选与 Demo 文件树。**2026-12-04 第二轮**：用户反馈拖动感受有问题，按 [Atlassian 树形拖拽指南](https://github.com/atlassian/pragmatic-drag-and-drop/blob/fca9d45a/packages/documentation/constellation/08-design-guidelines/index.mdx)、Finder 式整行落点与 react-arborist 的拖影思路重做反馈——拖影 + 结果小字、整行染色 + `FolderInput`、danger `no-drop` 拒绝态、root 虚线边、500ms 弹簧展开、渐进边缘滚动、逐帧重判落点、live region 与 250ms 点击抑制；为规避本机满并发导致的 worker OOM，`apps/web` 测试 fork 池上限设为 4。**2026-12-04 第三轮**：用户反馈拖影卡片内部左侧留白过大，拖影不再克隆整行，只取图标 + 名称（不再带 `w-[11px]` 对齐占位、缩进与固定行高）。规格见 [141](141-file-tree-drag-move/spec.md)，任务见 [tasks](141-file-tree-drag-move/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| TM-1 | [落点判定纯函数与单测](141-file-tree-drag-move/tasks.md#tm-1-落点判定纯函数与单测) | — | `done` |
| TM-2 | [指针拖拽交互与行接线](141-file-tree-drag-move/tasks.md#tm-2-指针拖拽交互与行接线) | TM-1 | `done` |
| TM-3 | [复用电动作并收尾结果](141-file-tree-drag-move/tasks.md#tm-3-复用电动作并收尾结果) | TM-2 | `done` |
| TM-4 | [文档、门禁与状态回填](141-file-tree-drag-move/tasks.md#tm-4-文档门禁与状态回填) | TM-3 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 879 文件；web 68 文件 / 484 项；agent 8 文件 / 80 通过 + 1 跳过；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](141-file-tree-drag-move/tasks.md#验收记录)。

### 2026-12-05 会话右侧消息导航条（142，done）

用户提供截图并询问能否在 Larness 实现：会话右侧一列长短不一的短横线，当前阅读位置对应一条更深、更粗的刻度。本切片在时间线右侧增加纯前端的消息导航：每个可见用户轮次一条刻度，长度按首条提示长度限制在 12–30px，当前轮次加粗；**2026-12-05 追加（NV-4）**：用户反馈刻度被拉满轨道、观感奇怪，改为固定 12px 行高 + 6px 间距、整组垂直居中，放不下时先压缩间距再压缩行高（下限 2px），未测量时回退默认值；**2026-12-05 追加（NV-5）**：用户追问“消息特别多会怎么样表现”，把上千轮时的 2px 细线改为有上限的区间刻度——上限按轨道高度 / 14px 与 40 条取小，超出时按连续轮次合并且标签带“第 a–b 轮”，刷新只做一次 `querySelectorAll` 并只为屏上刻度读布局，消除每帧 O(n²) 测量与上百个 Tab 停靠点；**2026-12-05 追加（NV-6）**：用户反馈导航存在感太强，未激活刻度 `bg-ink-3/35` → `/25`、悬停 `/70` → `/60`，当前刻度 `bg-ink` → `bg-ink-2`（仍 3px），几何、跳转与可访问性不变；滚动按视口顶部参考线（16–24px）同步激活项，点击 / 键盘把该轮滚到顶部下方 12px 并解除贴底跟随；少于 2 轮、内容未溢出 140px、加载中或窄屏时不渲染。不新增 REST / WS / IPC / 数据库 / 配置 / Agent 工具，也不持久化阅读位置。规格见 [142](142-conversation-navigator/spec.md)，任务见 [tasks](142-conversation-navigator/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| NV-1 | [导航数据与纯函数用例](142-conversation-navigator/tasks.md#nv-1-导航数据与纯函数用例) | — | `done` |
| NV-2 | [导航条组件与时间线接线](142-conversation-navigator/tasks.md#nv-2-导航条组件与时间线接线) | NV-1 | `done` |
| NV-3 | [文档、门禁与状态回填](142-conversation-navigator/tasks.md#nv-3-文档门禁与状态回填) | NV-2 | `done` |
| NV-4 | [刻度固定间距与垂直居中](142-conversation-navigator/tasks.md#nv-4-刻度固定间距与垂直居中) | NV-3 | `done` |
| NV-5 | [大量轮次的区间合并与测量优化](142-conversation-navigator/tasks.md#nv-5-大量轮次的区间合并与测量优化) | NV-4 | `done` |
| NV-6 | [刻度视觉弱化](142-conversation-navigator/tasks.md#nv-6-刻度视觉弱化) | NV-5 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 885 文件；web 69 文件 / 513 项；server 206 文件 / 1176 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](142-conversation-navigator/tasks.md#验收记录)。

### 2026-12-05 会话边缘渐隐避让滚动条（143，done）

142 验收期间发现：会话时间线上下两条边缘渐隐用 `inset-inline: 0` 铺满整行，把右侧滚动条滑块的上下端一起模糊压暗。本切片新增 `--scrollbar-size: 10px` 作为滚动条宽度的唯一来源，`::-webkit-scrollbar` 与 `.conversation-scroll-edge` 共用；渐隐右边界改为停在滚动条槽左侧，模糊、渐变、mask、层级与 `pointer-events: none` 不变。E2E 断言时间线确有槽宽（`offsetWidth - clientWidth > 0`），且上下渐隐右边界 ≤ 时间线右边界 − 槽宽。纯 CSS + E2E，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖。规格见 [143](143-conversation-edge-gutter/spec.md)，任务见 [tasks](143-conversation-edge-gutter/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| EG-1 | [渐隐避让滚动条与 E2E 几何断言](143-conversation-edge-gutter/tasks.md#eg-1-渐隐避让滚动条与-e2e-几何断言) | — | `done` |

**门禁**：`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过；E2E `new-chat.spec.ts` 3/3。见 [tasks](143-conversation-edge-gutter/tasks.md#验收记录)。


### 2026-12-05 侧栏拖手判定区域避让滚动条（144，done）

用户反馈左右面板的宽度拖拽判定区域太宽，影响滚动条正常使用。`SidebarResizeHandle` 的不可见命中层原为 `-left-2 -right-2`（每侧 8px、合计 17px），压住左右相邻滚动容器的 10px 滚动条槽；`::-webkit-scrollbar-thumb` 的 3px 透明边框让滑块只占槽内第 3–7px，被压住区域的指针先被拖手截获。本切片把命中层收到 `-left-0.5 -right-0.5`（每侧 2px、合计 5px），1px 分隔线视觉、hover / focus 配色、双击复位、方向键调整与折叠时 `pointer-events-none w-0` 均不变；新增 E2E 用 `elementFromPoint` 断言两侧 1px 仍命中 `separator`、3px 已落在项目侧栏 / `<main>` / 资源侧栏。纯 Web + E2E，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖。规格见 [144](144-resize-hit-area/spec.md)，任务见 [tasks](144-resize-hit-area/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| RS-1 | [收窄命中层并补 E2E 命中几何断言](144-resize-hit-area/tasks.md#rs-1-收窄命中层并补-e2e-命中几何断言) | — | `done` |

**门禁**：`pnpm check` 退出码 0（biome 883 文件；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过；E2E `panel-resize.spec.ts` 1/1。见 [tasks](144-resize-hit-area/tasks.md#验收记录)。

### 2026-12-05 执行过程展开限高与失败行统一折叠（145，done）

用户反馈两点：展开「执行过程」后长记录没有高度上限，会把整条会话顶得很长；异常中断（`interrupted`）时失败的工具行仍会平铺在记录外面。本切片把 `Timeline` 的 `visibleProcess` 收敛为 `expanded ? process : []`，删除「完成 / 中断但无答复」自动露出失败行的分支，四种终态下过程失败都只留在可展开记录里；展开容器改为带 `aria-label="执行过程详情"` 的 `section`，加 `max-h-[min(50dvh,420px)]`、`overflow-y-auto` 与 `overscroll-contain`，记录较少时按内容自适应。摘要行、步数、`Interrupted` / `Failed` 状态与轮次错误提示（含「重试」）不变。纯 Web，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖。规格见 [145](145-process-record-scroll/spec.md)，任务见 [tasks](145-process-record-scroll/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PF-1 | [失败行统一收进可展开记录，并给展开记录限高](145-process-record-scroll/tasks.md#pf-1-失败行统一收进可展开记录并给展开记录限高) | — | `done` |

**门禁**：`pnpm check` 退出码 0（biome 883 文件；web 69 文件 / 513 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](145-process-record-scroll/tasks.md#验收记录)。

### 2026-12-05 按实例区分 Passkey 注册名（146，done）

用户反馈：两台设备上各自的 Larness 注册 Passkey 后，iPhone「密码」里两条记录都是 `localhost` / `operator`，无法区分。原因是注册选项把 `userName` / `userDisplayName` 写成固定值，而 `localhost` 是唯一可用的本机 RP ID（ADR-021、Q-019），用户名是唯一可区分字段。本切片从 `instance_id` 派生 4 位短码，结合与 135 同源的服务端主机名生成 `operator@<hostname-slug>-<短码>` 与 `Larness · <主机名> · <短码>`；`user.id` 保持 `sha256(instance_id)` 原字节，认证、凭据 / 设备表、会话、撤销与审计不变，不新增配置 / 接口结构 / 数据库变更。已注册凭据不回写名字，需要区分时在 TUI 撤销后重新配对。规格见 [146](146-passkey-instance-identity/spec.md)，任务见 [tasks](146-passkey-instance-identity/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PI-1 | [派生实例注册名并补测试与契约](146-passkey-instance-identity/tasks.md#pi-1-派生实例注册名并补测试与契约) | — | `done` |

**门禁**：`pnpm check` 退出码 0（biome 885 文件；web 69 文件 / 513 项；server 206 文件 / 1176 通过 / 15 跳过）、`pnpm build` 通过。见 [tasks](146-passkey-instance-identity/tasks.md#验收记录)。

### 2026-12-06 停止后残余进程强制结束（147）

用户反馈 0.6.2 的 Windows 实例执行 `larness stop` 后锁已释放但进程仍存活，随后 `npm install -g larness` 继续因 `apps\server` 被 CWD 占用报 `EBUSY`；macOS 测试正常。136 的入口显式退出没有覆盖该长驻实例，且 `stop` 按设计只报告 PID。本切片在 IPC 确认 `server.shutdown` 且实例锁释放后，给记录 PID 一个短宽限期；仍未退出则强制结束并确认消失，成功仍退出 0、stderr 记录强制收尾，失败退出 1；IPC 不可达或锁未释放仍不发送信号。见 [ADR-081](../../docs/adr/ADR-081-stop-residual-process.md)、[147](147-stop-residual-process/spec.md) 与 [tasks](147-stop-residual-process/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| SS-1 | [stop 残余进程强制终止与单元测试](147-stop-residual-process/tasks.md#ss-1-stop-残余进程强制终止与单元测试) | — | `done` |
| SS-2 | [lingering fixture 集成回归（Windows 目录释放）](147-stop-residual-process/tasks.md#ss-2-lingering-fixture-集成回归windows-目录释放) | SS-1 | `done` |
| SS-3 | [ADR、契约、文档、状态回填与门禁](147-stop-residual-process/tasks.md#ss-3-adr契约文档状态回填与门禁) | SS-2 | `done` |

**门禁**：`pnpm check` 通过（biome / typecheck 全包；web 69 文件 / 513 项；agent 8 文件 / 80 通过 + 1 跳过；server 203 文件 / 1160 通过 / 34 跳过）、`pnpm build` 通过；`lifecycle.test.ts` 13/13（含真实 lingering fixture 与 Windows 目录重命名）；Windows 仓库内 `node app.js start` → `node app.js stop` 正常路径复核。已随 `0.7.1` 发布（tag `v0.7.1` → `a7083e4`，`gitHead=a7083e4`）。见 [tasks](147-stop-residual-process/tasks.md#验收记录)。

### 2026-12-06 会话文件拖入遮罩（148）

用户直接要求：「文件拖进会话的时候，有一个 drop 遮罩」。此前只有 Composer 的 `Textarea` 接收拖放，拖到时间线或标题栏没有反馈，浏览器还可能尝试打开文件。本切片把整个会话面板作为文件落点：拖动进入时显示 `pointer-events-none` 的「松开以添加附件」遮罩，松手后文件批次经内存队列交给 Composer，复用既有 `addFiles` 的类型 / 大小 / 数量校验、上传、图片转写与失败 Toast；输入框自有拖放移除，避免同一批文件添加两次。无会话、执行中或拖离 / 面板外松手时不显示遮罩，文本拖动不拦截。遮罩视觉经两轮返工收敛为淡蒙版 + 一张朴素卡片（`--r-lg` 圆角、1px `--line` 边框、`--shadow-pop`、16px 图标、140ms 淡入），无磨砂幕布、落点框或弹性动画。纯 Web，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖。规格见 [148](148-conversation-file-drop/spec.md)，任务见 [tasks](148-conversation-file-drop/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| FD-1 | [拖放状态 hook、遮罩组件与先行用例](148-conversation-file-drop/tasks.md#fd-1-拖放状态-hook遮罩组件与先行用例) | — | `done` |
| FD-2 | [会话面板接线与 Composer 队列消费](148-conversation-file-drop/tasks.md#fd-2-会话面板接线与-composer-队列消费) | FD-1 | `done` |
| FD-3 | [E2E、文档、门禁与状态回填](148-conversation-file-drop/tasks.md#fd-3-e2e文档门禁与状态回填) | FD-2 | `done` |

**门禁**：`pnpm check` 退出码 0（biome 890 文件；web 70 文件 / 520 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）、`pnpm build` 通过；`ConversationDrop.test.tsx` 7/7；E2E `new-chat.spec.ts` 4/4。见 [tasks](148-conversation-file-drop/tasks.md#验收记录)。

**2026-12-13 视觉返工**：用户反馈遮罩「不是很现代感，参考 Apple 的设计」。虚线边框卡片改为 macOS 拖放风格：磨砂幕布 + 内缩 1px accent 细框 + 居中半透明材质卡片（26px 圆角、顶部高光、柔和投影、深色主题单独配色），58px 圆形底回形针图标与两级文案，`prefers-reduced-motion: no-preference` 下弹性入场。交互、文案、队列与接口不变；新增 `conversation-drop.css`。E2E 增加实算样式断言。见 [tasks](148-conversation-file-drop/tasks.md#2026-12-13-视觉返工磨砂玻璃卡片)。

### 2026-12-13 成果文件卡使用 Material 类型图标（149）

用户直接要求「对话产物的文件图标也用material图标」。088 已把附件标签接到 `FileTypeIcon`（Material Icon Theme），但「本次成果」与工具卡的文件入口仍用 lucide `FileText`，同一个文件在两处图标不一致。本切片把 `ResultCard` 的 `icon` 从 `LucideIcon` 改为 `ReactNode` 图标槽，`FileResultCard` 传入 13px 的 `FileTypeIcon`；预览 / 终端卡改传既有 lucide 图标元素，chip 形状、打开文件与错误提示不变。纯 Web，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖。规格见 [149](149-artifact-file-icons/spec.md)，任务见 [tasks](149-artifact-file-icons/tasks.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| AF-1 | [成果文件卡的先行用例、Material 图标接入与门禁](149-artifact-file-icons/tasks.md#af-1-成果文件卡的先行用例material-图标接入与门禁) | — | `done` |

**门禁**：`pnpm check` 退出码 0（biome 890 文件；web 70 文件 / 522 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）、`pnpm build` 通过；`FileResultCard.test.tsx` 4/4、`AttachmentStrip.test.tsx` 9/9。见 [tasks](149-artifact-file-icons/tasks.md#验收记录)。

### 2026-12-17 本机 PM2 管理命令（150）

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PCLI-1 | [本机 PM2 列表、停止、重启、日志、监控](150-pm2-cli/tasks.md) | 083、112 | `done` |

**门禁**：CLI 与锁测试 113 项、整仓检查、构建和 macOS 双 PM2 实例验证通过。见[验收记录](150-pm2-cli/tasks.md#验收记录)。

### 2026-12-19 管理面只配 host 和 port，按域名使用 Passkey（151）

[规格](151-access-config/spec.md) 已于 2026-12-19 通过 macOS 范围独立验收。按 [ADR-083](../docs/adr/ADR-083-domain-passkeys.md) 取消临时访问，注册须手输配对码，多个 HTTPS 域名可独立启停。TUI 分开管理 Passkey 和登录会话。见[契约](../docs/contracts/management-access.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| ACC-1 | [两项配置、移除旧键、初始化与恢复](151-access-config/tasks.md) | 017、112、146 | `done` |
| ACC-2 | [入口分类及传输策略测试](151-access-config/tasks.md) | ACC-1 | `done` |
| ACC-3 | [来源持久化、会话与凭据归属](151-access-config/tasks.md) | ACC-2 | `done` |
| ACC-4 | [本机确认、配对与来源绑定](151-access-config/tasks.md) | ACC-3 | `done` |
| ACC-5 | [管理面各入口统一授权和在线失效](151-access-config/tasks.md) | ACC-4 | `done` |
| ACC-6 | [浏览器、部署文档、端到端验证与交接](151-access-config/tasks.md) | ACC-5 | `done` |
| ACC-7 | [收窄鉴权例外并补齐拒绝审计](151-access-config/tasks.md#首轮返工) | ACC-6 | `done` |
| ACC-8 | [拒绝缺少有效版本的外部来源绑定](151-access-config/tasks.md#首轮返工) | ACC-7 | `done` |
| ACC-9 | [统一 localhost 默认端口的来源格式](151-access-config/tasks.md#首轮返工) | ACC-8 | `done` |
| ACC-10 | [核实私网终端回显并重新交接](151-access-config/tasks.md#首轮返工) | ACC-9 | `dropped` |
| ACC-11 | [取消临时授权并关闭 IP 登录](151-access-config/tasks.md#域名与注册) | ACC-9 | `done` |
| ACC-12 | [迁移到按来源登记和独立版本](151-access-config/tasks.md#域名与注册) | ACC-11 | `done` |
| ACC-13 | [接通域名注册、停用和在线失效](151-access-config/tasks.md#域名与注册) | ACC-12 | `done` |
| ACC-14 | [按实例和 RP 登录并标记注册名](151-access-config/tasks.md#域名与注册) | ACC-13 | `done` |
| ACC-15 | [统一注册与登录界面](151-access-config/tasks.md#域名与注册) | ACC-14 | `done` |
| ACC-15a | [拆分 TUI 的 Passkey 管理和登录会话管理](151-access-config/tasks.md#域名与注册) | ACC-15 | `done` |
| ACC-16 | [多域名与跨浏览器联测并交接](151-access-config/tasks.md#域名与注册) | ACC-15a | `done` |
| ACC-17 | [登录提交时复核来源与凭据状态](151-access-config/tasks.md#第二轮返工) | ACC-16 | `done` |
| ACC-18 | [修复三个 TUI 长列表的选择跟随](151-access-config/tasks.md#第二轮返工) | ACC-17 | `done` |
| ACC-19 | [统一跨页凭据标识和有效会话计数](151-access-config/tasks.md#第二轮返工) | ACC-18 | `done` |
| ACC-20 | [重新交接并独立复验](151-access-config/tasks.md#第二轮返工) | ACC-19 | `done` |

**门禁通过**　候选 `1592e0a` 的 A1～A20 已按 macOS 范围复验。文件树滚动用例首跑失败、完整复跑通过，实机限制与证据见[第三轮独立验收](151-access-config/acceptance.md#第三轮独立验收)。

## 152 管理面支持跨主机 HTTPS 反代（2026-12-19）

[规格](152-reverse-proxy/spec.md) 沿用 151 的两项访问配置和按来源授权，按 [ADR-084](../docs/adr/ADR-084-management-reverse-proxy.md) 支持异机 Caddy 与容器。候选 `10694b3` 已通过[第二轮独立复验](152-reverse-proxy/acceptance.md#第二轮独立复验)，A1～A12 全部通过。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| PRX-1 | [统一跨主机来源判定与限流](152-reverse-proxy/tasks.md#prx-1) | ACC-20 | `done` |
| PRX-2 | [验证注册、登录、REST 与长连接](152-reverse-proxy/tasks.md#prx-2) | PRX-1 | `done` |
| PRX-3 | [复现异机 Caddy 与容器访问](152-reverse-proxy/tasks.md#prx-3) | PRX-2 | `done` |
| PRX-4 | [同步部署文档并交接验收](152-reverse-proxy/tasks.md#prx-4) | PRX-3 | `done` |
| PRX-5 | [拒绝 HTTPS 反代入口显式冲突的 Origin 并重新交接](152-reverse-proxy/tasks.md#prx-5) | PRX-4 | `done` |

## 153 Web 重构第一批 · 会话与资源连续性（done）

[总方案](../docs/architecture/web-ui-migration.md) · [规格](153-web-shell-continuity/spec.md) · [计划](153-web-shell-continuity/plan.md) · [任务卡](153-web-shell-continuity/tasks.md)。本批保持正式界面不变，先执行 WC-1。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| WC-1 | 认证、订阅、资源与视觉基线 | PRX-5 | `done` |
| WC-2 | 会话订阅边界 | WC-1 | `done` |
| WC-3 | 输入上下文保护 | WC-2 | `done` |
| WC-4 | 文件监听与视窗分离 | WC-3 | `done` |
| WC-5 | 终端缓存与快捷键归属 | WC-4 | `done` |
| WC-6 | 连续性验收与回退演练 | WC-5 | `done` |
| WC-7 | 审批策略回退修复 | WC-6 | `done` |
| WC-8 | 跨项目新会话草稿恢复 | WC-7 | `done` |
| WC-9 | 隐藏页面快捷键作用域统一 | WC-8 | `done` |
| WC-10 | 第二轮完整验收 | WC-9 | `done` |
| WC-11a | 异步发送与草稿生命周期一致性 | WC-10 | `done` |
| WC-11b | 第三轮完整验收 | WC-11a | `done` |

## 154 Web 重构阶段 1 · 设计系统、公共组件与认证页面（done）

[总方案](../docs/architecture/web-ui-migration.md) · [规格](154-web-design-system-auth/spec.md) · [计划](154-web-design-system-auth/plan.md) · [任务卡](154-web-design-system-auth/tasks.md) · [组件审计](154-web-design-system-auth/component-inventory.md) · [变量映射](154-web-design-system-auth/token-mapping.md) · [视觉验收](154-web-design-system-auth/visual-acceptance.md)

2026-12-20 项目负责人统一确认 Q1–Q15，规格由 `draft` 转 `ready`。按下表依次执行，每项验收通过后单独提交；Review 1–3 自检通过后继续，Review 4 集中人工签核。2026-12-21 DS-8 工程验证完成（见 [acceptance](154-web-design-system-auth/acceptance.md)），随后按独立审查完成明确认证失效修复与统一文案精简收尾（提交 `52afa37` + 文案/规范/证据提交；见 [acceptance §13](154-web-design-system-auth/acceptance.md#13-2026-12-21-独立审查后收尾调整)）。2026-12-21 人类负责人确认阶段 1 最终独立审查通过，接受设计系统、认证页面与统一文案原则，真实设备未验证项保留至发布前补验；阶段 1 正式收口（见 [acceptance §14](154-web-design-system-auth/acceptance.md#14-阶段-1-最终确认2026-12-21)）。

| ID | 任务 | 技术依赖 | 状态 | 预计粒度 |
|---|---|---|---|---:|
| DS-1 | 审计复核、旧页面/原型参考基线与视觉脚本骨架 | 153 done；spec ready | `done`（2026-12-20） | ≤2 天 |
| DS-2 | 设计变量、颜色、主题、字体、间距、圆角、阴影、动效、层级、安全区 | DS-1 | `done`（2026-12-20） | 1–2 天 |
| DS-3a | 按钮、输入、字段、字段错误、加载等基础控件 | DS-2 | `done`（2026-12-20） | 1–2 天 |
| DS-3b | 选择、切换、单选、下拉及浮层触发控件 | DS-2、DS-3a | `done`（2026-12-20） | 1.5–2 天 |
| DS-4 | Dialog、ConfirmDialog、BottomSheet、Toast 及统一反馈视觉 | DS-2、DS-3a | `done`（2026-12-20） | 1.5–2 天 |
| DS-5a | 页面标题、紧凑导航、分组及列表结构组件 | DS-2、DS-3a | `done`（2026-12-20） | 1–2 天 |
| DS-5b | 图标容器、状态指示、空状态、错误状态组件 | DS-2、DS-3a（核实无 DS-5a 技术依赖） | `done`（2026-12-20） | 1–2 天 |
| DS-6 | 正式登录页面、认证壳及约定范围的服务异常状态 | DS-3a、DS-4、DS-5a、DS-5b | `done`（2026-12-21） | 1.5–2 天 |
| DS-7 | 正式注册、配对、恢复、访问提示与认证异常状态 | DS-6 | `done`（2026-12-21） | 1.5–2 天 |
| DS-8 | 全部视觉、交互、认证、安全、兼容性及回归验收 | DS-3b、DS-4、DS-5a、DS-5b、DS-6、DS-7 | `done`（2026-12-21 工程验证与收尾调整完成，人类负责人最终审查通过；真实设备未验证项保留至发布前补验） | 约 2 天（必要时按技术边界拆分并记录） |

> Review 1–3 由执行者自检，记录证据并通过后直接继续。Review 4 集中提交人工签核。

| 检查节点 | 时点 | 重点与通过条件 |
|---|---|---|
| Review 1 | DS-2 完成后 | 设计变量完整性/原型映射/新旧隔离/旧页面无污染/深浅与跟随系统/Portal 主题/可访问性 Q14/字体间距圆角阴影层级动效安全区/旧页面基线；建议通过后再进入公共组件大规模建设 |
| Review 2 | DS-5b 完成后（DS-3a、3b、4、5a、5b 全部完成） | 通过隔离组件视觉展示/截图评审整体设计语言、字体字号字重、密度简约、间距圆角阴影克制、主次危险层级、无冗余卡片/描边/分割线/色块/控制台装饰、Apple/Google/Codex 冻结方向、移动触控、支撑后续模块表达、无重复组件/过度抽象/不必要 API/旧样式污染；以 V3.2.1 为最终视觉依据；建议通过后再 DS-6 真实登录大规模接入 |
| Review 3 | DS-6 完成后 | 正式登录 vs 冻结原型并排、Logo/标题/域名/按钮/帮助层级比例、视觉重心、主次大小交互、320–桌面、深色/跟随系统、加载/取消/失败/重试、服务不可用与 session 临时失败行为（Q7）、工作区连续性回归、认证流程未被原型替换；建议通过后再 DS-7 |
| Review 4 | DS-8 完成后 | 全量设计系统交付、正式登录/注册/配对、28 状态映射、双来源/RP 边界、凭据撤销/会话失效、错误恢复、旧页面与阶段 0 连续性、视觉矩阵/像素回归、人工签核、自动化与实际设备范围、未验证项、可回滚能力、阶段 2 启动条件；无人类签核不得宣称人工视觉验收通过 | 已由人类负责人于 2026-12-21 确认，阶段 1 正式收口 |

**门禁**：Q1–Q15 已于 2026-12-20 确认并将 spec 转 `ready`，可开始 DS-1；DS-8 需自动化/构建/三套 E2E、P1-01 连续性、P1-03 真实 L3+L4 双来源矩阵、P1-04 撤销矩阵、production build 旧页面基线、V3.2.1 视觉矩阵/对比度分类/组件隔离视觉与人工签核全部通过（未验证项按 Q13 如实记录），不以合成/route mock 替代真实双来源门禁。

## 155 Web 重构阶段 2 · 导航体系、管理空间与设置模块（done）

[总方案](../docs/architecture/web-ui-migration.md) · [规格](155-web-navigation-settings/spec.md) · [计划](155-web-navigation-settings/plan.md) · [任务卡](155-web-navigation-settings/tasks.md) · [功能审计](155-web-navigation-settings/feature-inventory.md) · [导航映射](155-web-navigation-settings/navigation-mapping.md) · [视觉验收](155-web-navigation-settings/visual-acceptance.md)

2026-12-21 阶段 1 正式收口后，人类负责人正式授权启动阶段 2 并授权完整连续执行：执行者内部审查后直接实施、阶段内 Review A–C 自行检查修正、全部工程任务完成后 Stop 等待最终人工验收。按 NAV-1 → NAV-2 → NAV-3 → NAV-4 → NAV-5 → NAV-6a → NAV-6b → NAV-6c → NAV-7 → NAV-8 → NAV-9 → NAV-10 顺序实施，每个任务独立验证提交。人类负责人已确认阶段 2 验收通过，NAV-1～NAV-10 全部 `done`（见 [acceptance](155-web-navigation-settings/acceptance.md)）。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| NAV-1 | [功能审计、规格与视觉基线建立](155-web-navigation-settings/tasks.md#nav-1-功能审计规格与视觉基线建立) | 154 done | `done` |
| NAV-2 | [应用导航与历史基础设施](155-web-navigation-settings/tasks.md#nav-2-应用导航与历史基础设施) | NAV-1 | `done` |
| NAV-3 | [管理空间骨架与响应式导航（Review A）](155-web-navigation-settings/tasks.md#nav-3-管理空间骨架与响应式导航review-a) | NAV-2 | `done` |
| NAV-4 | [设置首页与外观](155-web-navigation-settings/tasks.md#nav-4-设置首页与外观) | NAV-3 | `done` |
| NAV-5 | [当前登录、实例/主机与关于（Review B）](155-web-navigation-settings/tasks.md#nav-5-当前登录实例主机与关于review-b) | NAV-4 | `done` |
| NAV-6a | [模型与凭据列表、连接详情与响应式主从](155-web-navigation-settings/tasks.md#nav-6a-模型与凭据列表连接详情与响应式主从) | NAV-5 | `done` |
| NAV-6b | [模型连接新建、编辑与凭据管理](155-web-navigation-settings/tasks.md#nav-6b-模型连接新建编辑与凭据管理) | NAV-6a | `done` |
| NAV-6c | [模型完整能力迁移与菜单联动](155-web-navigation-settings/tasks.md#nav-6c-模型完整能力迁移与菜单联动) | NAV-6b | `done` |
| NAV-7 | [联网搜索设置](155-web-navigation-settings/tasks.md#nav-7-联网搜索设置) | NAV-6c | `done` |
| NAV-8 | [记忆与偏好及未保存保护（Review C）](155-web-navigation-settings/tasks.md#nav-8-记忆与偏好及未保存保护review-c) | NAV-7 | `done` |
| NAV-9 | [旧入口接管、清理与生命周期回归](155-web-navigation-settings/tasks.md#nav-9-旧入口接管清理与生命周期回归) | NAV-8 | `done` |
| NAV-10 | [全量工程/真实业务/视觉验收与最终材料（Review D）](155-web-navigation-settings/tasks.md#nav-10-全量工程真实业务视觉验收与最终材料review-d) | NAV-9 | `done` |

## 156 Web 重构阶段 3 · 对话工作区（done）

[总方案](../docs/architecture/web-ui-migration.md) · [规格](156-web-conversation-workspace/spec.md) · [计划](156-web-conversation-workspace/plan.md) · [任务卡](156-web-conversation-workspace/tasks.md) · [功能审计](156-web-conversation-workspace/feature-inventory.md) · [视觉验收](156-web-conversation-workspace/visual-acceptance.md) · [验收](156-web-conversation-workspace/acceptance.md)

2026-12-22 阶段 3 经人类负责人确认验收通过。对话工作区已完成导航、新会话与输入、真实事件时间线、成果、审批与问答、断线恢复及阶段 0–2 连续性回归。CONV-1～CONV-7、CONV-R1～CONV-R14 全部 `done`，见[最终验收](156-web-conversation-workspace/acceptance.md#14-最终验收)。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| CONV-1 | [功能审计、规格与视觉验收方案](156-web-conversation-workspace/tasks.md#conv-1-功能审计规格与视觉验收方案) | 155 done | `done` |
| CONV-2 | [工作区外壳、持久侧栏与移动抽屉（Review A）](156-web-conversation-workspace/tasks.md#conv-2-工作区外壳持久侧栏与移动抽屉review-a) | CONV-1 | `done` |
| CONV-3 | [新会话布局与 Composer（Review B）](156-web-conversation-workspace/tasks.md#conv-3-新会话布局与-composerreview-b) | CONV-2 | `done` |
| CONV-4 | [时间线、执行过程、成果与结算（Review C）](156-web-conversation-workspace/tasks.md#conv-4-时间线执行过程成果与结算review-c) | CONV-3 | `done` |
| CONV-5 | [待处理问答/审批、会话状态与断线（Review D）](156-web-conversation-workspace/tasks.md#conv-5-待处理问答审批会话状态与断线review-d) | CONV-4 | `done` |
| CONV-6 | [旧入口/选择器清理、E2E 更新与真实业务闭环](156-web-conversation-workspace/tasks.md#conv-6-旧入口选择器清理e2e-更新与真实业务闭环) | CONV-5 | `done` |
| CONV-7 | [视觉全矩阵、前序回归、门禁、回退演练与验收材料（Review E）](156-web-conversation-workspace/tasks.md#conv-7-视觉全矩阵前序回归门禁回退演练与验收材料review-e) | CONV-6 | `done` |
| CONV-R1 | 独立验收纠偏：P1/P2/P3 行为、布局与回归测试 | CONV-7 | `done` |
| CONV-R2 | 完整视觉门禁、矩阵/夹具/基线与真实验收扩展（P2-04） | CONV-R1 | `done` |
| CONV-R3 | 纠偏验收记录、Review F 与状态同步 | CONV-R2 | `done` |
| CONV-R4 | 第二轮独立验收纠偏：P1 S1–S4、P2 Q1–Q2 行为/布局/触控/脱敏与回归 | CONV-7 | `done` |
| CONV-R5 | 第二轮独立验收纠偏：Q3/P3 视觉业务门禁、局部证据隔离与版本化矩阵清单 | CONV-R4 | `done` |
| CONV-R6 | 第二轮纠偏验收记录、Review G 与状态同步（保持 review） | CONV-R5 | `done` |
| CONV-R7 | 第三轮独立验收纠偏：P1 审批/问答 409 校准锁与事件顺序、P2 短屏重连/附件/错误码/回归与偶发根因 | CONV-7 | `done` |
| CONV-R8 | 第三轮纠偏验收记录、Review H 与状态同步（保持 review） | CONV-R7 | `done` |
| CONV-R9 | 第四轮独立验收纠偏：P1 换 WS 重连校准锁（同序号/前进、重试耗尽、停止、认证失效）与回归 | CONV-7 | `done` |
| CONV-R10 | 第四轮独立验收纠偏：P2 延迟 409 在草稿/会话切换与认证清理后的隔离与回归 | CONV-R9 | `done` |
| CONV-R11 | 第四轮独立验收纠偏：P2 视觉门禁禁用控件豁免收敛、正向附件断言与变异负例 | CONV-R10 | `done` |
| CONV-R12 | 第四轮纠偏验收记录、Review I 与状态同步（保持 review） | CONV-R11 | `done` |
| CONV-R13 | 第五轮独立验收纠偏：P1 全入口发送/重试目标校验与 P2 附件托盘重试、审批/问答到期边界、既有终端迟到输入权焦点保护与回归 | CONV-7 | `done` |
| CONV-R14 | 第五轮纠偏验收记录、Review J 与状态同步（保持 review） | CONV-R13 | `done` |

## 157 Web 重构阶段 4 · 资源工作区（done）

[总方案](../docs/architecture/web-ui-migration.md) · [规格](157-web-resources/spec.md) · [计划](157-web-resources/plan.md) · [任务卡](157-web-resources/tasks.md) · [功能审计](157-web-resources/feature-inventory.md) · [视觉验收](157-web-resources/visual-acceptance.md) · [验收](157-web-resources/acceptance.md)

2026-12-23 人类负责人确认阶段 4 验收通过，RES-1～RES-8 全部 `done`。已按用户指令先后合入阶段 4、5，见[集成验收](157-web-resources/acceptance.md#9-阶段-4-与-5-集成验收)。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| RES-1 | [功能审计、规格、计划与视觉验收方案](157-web-resources/tasks.md#res-1-功能审计规格计划与视觉验收方案) | 156 done | `done` |
| RES-2 | [资源工作区外壳、布局偏好、响应式分栏与移动端全屏（Review A）](157-web-resources/tasks.md#res-2-资源工作区外壳布局偏好响应式分栏与移动端全屏review-a) | RES-1 | `done` |
| RES-3 | [文件面板、文件树/编辑器/冲突关闭与传输（Review B）](157-web-resources/tasks.md#res-3-文件面板文件树编辑器冲突关闭与传输review-b) | RES-2 | `done` |
| RES-4 | [Git 工作区：更改/历史、Diff Tabs 与响应式（Review C）](157-web-resources/tasks.md#res-4-git-工作区更改历史diff-tabs-与响应式review-c) | RES-3 | `done` |
| RES-5 | [终端工作区：Tab/租约/隐藏恢复与移动修饰键（Review D）](157-web-resources/tasks.md#res-5-终端工作区tab租约隐藏恢复与移动修饰键review-d) | RES-4 | `done` |
| RES-6 | [服务与预览工作区：真实进程、可预览列表、隔离预览（Review E）](157-web-resources/tasks.md#res-6-服务与预览工作区真实进程可预览列表隔离预览review-e) | RES-5 | `done` |
| RES-7 | [旧入口清理、选择器等价迁移与真实业务 E2E（Review F）](157-web-resources/tasks.md#res-7-旧入口清理选择器等价迁移与真实业务-e2ereview-f) | RES-6 | `done` |
| RES-8 | [视觉全矩阵、前序回归、全量门禁、回退演练与验收材料（Review G）](157-web-resources/tasks.md#res-8-视觉全矩阵前序回归全量门禁回退演练与验收材料review-g) | RES-7 | `done` |

## 158 Web 重构阶段 5 · 自动化与运维（done）

[总方案](../docs/architecture/web-ui-migration.md) · [规格](158-web-automation-ops/spec.md) · [计划](158-web-automation-ops/plan.md) · [任务卡](158-web-automation-ops/tasks.md) · [功能审计](158-web-automation-ops/feature-inventory.md) · [视觉验收](158-web-automation-ops/visual-acceptance.md) · [验收](158-web-automation-ops/acceptance.md)

2026-12-22 人类负责人正式授权与阶段 4 并行启动并独立完成阶段 5，随后经第三轮独立复验通过并获人类负责人确认收口。自动化与运维已迁入管理空间（列表/详情/运行历史/草稿表单/部署历史/日志页/人工控制确认，旧 `JobsDialog`/`ServiceOpsDialog` 退场）；AOP-1～AOP-8 全部 `done`，见[最终验收](158-web-automation-ops/acceptance.md#9-最终验收)。阶段 4 在独立 worktree 开发，本切片未修改其资源布局、窗口、Tab 与资源业务模块；E2E/视觉使用隔离端口 3750/3751 与临时数据目录。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| AOP-1 | [功能审计、规格、计划、任务与视觉验收方案](158-web-automation-ops/tasks.md#aop-1-功能审计规格计划任务与视觉验收方案) | 156 done | `done` |
| AOP-2 | [路由解析、URL 构建、父级回退与导航历史扩展](158-web-automation-ops/tasks.md#aop-2-路由解析url-构建父级回退与导航历史扩展) | AOP-1 | `done` |
| AOP-3 | [自动化完整页面与入口切换](158-web-automation-ops/tasks.md#aop-3-自动化完整页面列表详情运行历史表单草稿动作与入口切换) | AOP-2 | `done` |
| AOP-4 | [运维完整页面与入口切换](158-web-automation-ops/tasks.md#aop-4-运维完整页面列表详情部署历史控制日志页与入口切换) | AOP-3 | `done` |
| AOP-5 | [旧入口/弹窗/测试清理、连续性与权限回归](158-web-automation-ops/tasks.md#aop-5-旧入口弹窗测试清理连续性与权限回归) | AOP-4 | `done` |
| AOP-6 | [真实业务 E2E、隔离夹具与 E2E 更新](158-web-automation-ops/tasks.md#aop-6-真实业务-e2e隔离夹具与-e2e-更新) | AOP-5 | `done` |
| AOP-7 | [视觉验收脚本、production build 矩阵、原型对照与 Review 自检修正](158-web-automation-ops/tasks.md#aop-7-视觉验收脚本production-build-矩阵原型对照与-review-自检修正) | AOP-6 | `done` |
| AOP-8 | [全量门禁、前序回归、回退演练、文档与状态收尾](158-web-automation-ops/tasks.md#aop-8-全量门禁前序回归回退演练文档与状态收尾保持-review) | AOP-7 | `done` |

2026-12-22 阶段 5 经人类负责人确认验收通过。AOP-1～AOP-8、独立验收非阻塞改进与第二轮纠偏（移动端下半部字段校验聚焦可见性、单列桌面操作栏策略、166 状态视觉矩阵）全部完成；第三轮独立复验通过（`pnpm check`、`pnpm build`、Mock E2E 28/28、阶段 5 相关 Auth/Prod E2E 各 13/13、`visual-stage5.mjs` 166 状态双哈希稳定/0 几何失败/79 对比度/12 原型并排/秘密 0、独立真实浏览器 16/16）。未改服务端产品逻辑/契约/依赖/冻结原型/阶段 4 模块；未推送/合并/发布/改版本/进入阶段 6。证据、失败/复跑、Q-121 与未验证项见 [验收记录](158-web-automation-ops/acceptance.md#9-最终验收)。

## 159 Web 重构阶段 6 · 兼容清理与整体验收（done）

[规格](159-web-ui-closure/spec.md) · [计划](159-web-ui-closure/plan.md) · [任务](159-web-ui-closure/tasks.md) · [验收](159-web-ui-closure/acceptance.md) · [精简标准](../docs/architecture/web-ui-migration.md#阶段-6-精简验收)

157、158 已正式收口。规格、任务拆分和精简回退要求已获人类确认。WCL-1～WCL-5 已完成并分别提交；WCL-6 完成内部集成验收（A1–A8、门禁、构建、三套 E2E、精简视觉抽查、秘密扫描、Git 只读回退预检），并于 2026-12-24 与阶段 7 在同一最终代码上联合复核后经人类负责人确认收口（共享证据见 [160 VA-12](160-web-visual-alignment/acceptance.md#va-12-双端集成与独立复核2026-12-24)）；未推送、未合并 `main`、未发布、未改版本号或打 Tag。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| WCL-1 | 偏好升级与恢复 | 157、158 done | `done` |
| WCL-2 | 旧组件与窗口逻辑清理 | WCL-1 | `done` |
| WCL-3 | 旧布局样式与共享控件兼容 | WCL-2 | `done` |
| WCL-4 | 无引用依赖清理 | WCL-3 | `done` |
| WCL-5 | 跨模块连续性回归 | WCL-4 | `done` |
| WCL-6 | 集成验收与兼容性检查 | WCL-5 | `done` |

## 160 Web 重构阶段 7 · V3.2.1 双端视觉对齐（done）

[规格](160-web-visual-alignment/spec.md) · [计划](160-web-visual-alignment/plan.md) · [任务](160-web-visual-alignment/tasks.md) · [双端审计](160-web-visual-alignment/acceptance.md)

规格、任务与 P1–P4 已确认。159 与 160 按表串行实施，VA-4～VA-11 已完成并分别提交，VA-12 与 WCL-6 于 2026-12-24 在同一最终代码上联合验收并经人类负责人确认收口。编号对应审计模块，顺序按用户影响排列。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| VA-4 | 桌面协作分栏与文件编辑 | WCL-1～5 done + 160 已批准 | `done` |
| VA-2 | 项目、模型与策略选择器 | VA-4 | `done` |
| VA-5 | 手机文件导航、编辑和传输 | VA-2 | `done` |
| VA-6 | Git 变更与差异 | VA-5 | `done` |
| VA-8 | 预览与开发服务 | VA-6 | `done` |
| VA-3 | 对话时间线与执行反馈 | VA-8 | `done` |
| VA-1 | 首页、导航与认证回归 | VA-3 | `done` |
| VA-7 | 终端视图与快捷键 | VA-1 | `done` |
| VA-9 | 设置与连接层级 | VA-7 | `done` |
| VA-10 | 自动化列表、详情和表单 | VA-9 | `done` |
| VA-11 | 运维详情、日志与确认 | VA-10 | `done` |
| VA-12 | 双端集成与独立复核 | VA-11 | `done` |

## 161 Web 重构阶段 8 · 全局视觉精修与交互优化（done）

[规格](161-web-ui-polish/spec.md) · [计划](161-web-ui-polish/plan.md) · [串行任务](161-web-ui-polish/tasks.md) · [17 条反馈与验收](161-web-ui-polish/acceptance.md)

2026-12-24 159 WCL-6、160 VA-12 已联合收口，161 规格、尺寸标准、设计选择与任务拆分已获批准。按 WP-1～WP-10 串行推进。WP-1 优先统一[全局尺寸标准](161-web-ui-polish/spec.md#全局尺寸标准)，随后处理启动与空态，再调整聊天、异常、工作区、文件和 Git，最后复核手机底部布局并集成验收。WP-1～WP-9 已完成；WP-10 与阶段 8 于 2026-12-25 经用户确认完成。

| ID | 任务 | 前置 | 反馈 | 场景 | 状态 |
|---|---|---|---|---|---|
| WP-1 | 优先落实[全局尺寸标准](161-web-ui-polish/spec.md#全局尺寸标准)，验证桌面信息密度与移动触控，清理重复说明 | WCL-6、VA-12、161 规格批准 | 13、14 | A9 | done |
| WP-2 | 启动动画与浏览器图标 | WP-1 | 01、02 | A1 | done |
| WP-3 | 统一空态并逐页核对按钮权限 | WP-2 | 03 | A2 | done |
| WP-4 | 新聊天项目、加号菜单与会话输入区 | WP-3 | 04、05 | A3、A4 | done |
| WP-5 | 会话标题异常入口与故障恢复 | WP-4 | 17 | A8 | done |
| WP-6 | 工作区全宽入口、侧栏项目与设置居中 | WP-5 | 10、11、12 | A5、A7 | done |
| WP-7 | 文件标签与树工具栏 | WP-6 | 06、07 | A5 | done |
| WP-8 | Git 头部、双分组更改页、提交栏与手机历史 | WP-7 | 08、09、16 | A6、A7 | done |
| WP-9 | 移动工作区底部间距与遮挡回归 | WP-8 | 15 | A7 | done |
| WP-10 | 双端集成、尺寸与可用空间复测、逐条人工验收 | WP-9 | 全部 | A1–A9 | done |

## 162 [Web 排版与列表密度](162-web-typography/spec.md)

| ID | 任务 | 前置 | 状态 |
|---|---|---|---|
| TY-1 | [按阅读任务调整层级和行距](162-web-typography/tasks.md) | WP-10 | done |
| TY-2 | [回调桌面设置页列表行高](162-web-typography/tasks.md) | TY-1 | done |

## 163 [开发模式启动加载超时修复](163-dev-web-load/spec.md)

| ID | 任务 | 前置 | 状态 |
|---|---|---|---|
| WL-1 | [缓存开发转发 roots realpath 并调整启动超时](163-dev-web-load/tasks.md) | TY-1 | done |

## 164 [文件树与 Git 面板视觉对齐](164-web-tree-git-polish/spec.md)

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| TGP-1 | [文件树/Git 树样式对齐、提交输入框、单 Diff 与顶部缝隙](164-web-tree-git-polish/tasks.md) | TY-2 | done |
| TGP-2 | [Git 行操作按钮悬停浮出且非悬停不占位](164-web-tree-git-polish/tasks.md) | TGP-1 | done |
| TGP-3 | [Git 列表宽度与滚动条贴边对齐文件树](164-web-tree-git-polish/tasks.md) | TGP-2 | done |
| TGP-4 | [文件工具栏顶部呼吸空间与文件/Git 列表可拖宽](164-web-tree-git-polish/tasks.md) | TGP-3 | done |

## 165 [对话消息流重新设计](165-web-message-stream/spec.md)

阶段 8 后续，依赖 TGP-4（done）。MS-1～MS-3 于 2026-12-25 完成并验收；消息流视觉、状态摘要、Markdown 代码块、长消息折叠与浅深/窄屏适配按确认原型落地，见[验收记录](165-web-message-stream/acceptance.md)。

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| MS-1 | [消息流视觉骨架、Markdown 排版与代码块复制](165-web-message-stream/tasks.md) | TGP-4 | done |
| MS-2 | [执行状态、计划、执行记录与异常状态](165-web-message-stream/tasks.md) | MS-1 | done |
| MS-3 | [长消息与响应式验收、E2E 与文档收口](165-web-message-stream/tasks.md) | MS-2 | done |

## 166 [已认证的远程项目目录浏览](166-authenticated-directory-browsing/spec.md)

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| RB-1 | [开放已认证的远程目录浏览](166-authenticated-directory-browsing/tasks.md) | 152 done、ADR-086 已批准 | done |

## 167 [Web 字号规范收口](167-web-typography-constraints/spec.md)

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| TY-3 | [收口会话卡片、工作区与资源区字号约束](167-web-typography-constraints/tasks.md) | 162 TY-2、165 MS-3 | done |
