# 遗留问题与开放决策

这里集中跟踪已发现的实现缺口、验证缺口、工程债务和待决事项。阶段验收记录保留当时的证据。当前发布范围见 [支持矩阵](known-limitations.md)，M5 / G5 已按 macOS 当前范围条件通过。

## 发布后任务与待验证项

| ID / 领域 | 遗留项 | 证据 |
|---|---|---|
| M5-F1 | Windows 11 x64 原生安装、TUI、ConPTY、命令、文件/Git、服务/预览与 PM2 已实机通过；Windows 10 x64 于 2026-11-18 由用户确认实机复测通过。 | [平台任务卡](../specs/066-cross-platform/tasks.md) |
| M5-F2 | 在 Ubuntu 22.04 / 24.04 x64 验证安装、node-pty 编译回退、终端、PM2、路径与锁。 | [平台验收](../specs/066-cross-platform/acceptance.md) |
| M5-F3 | F2 完成后按实机结果更新支持矩阵与验收；Windows 10 已验证。 | [平台任务卡](../specs/066-cross-platform/tasks.md) |
| 远程预览 | 验证独立域、通配 DNS、HTTPS 反代与浏览器行为；预览连接身份存在竞态边界。多客户端布局、外部打开和模型自主选择预览仍缺专门端到端覆盖。 | [M3 收尾](../specs/040-services-preview/closure.md) |
| 正式服务 | 核实主机重启后恢复与 PM2 运行时升级行为；正式服务秘密注入及落盘边界见 Q-029。 | [M4 收尾](../specs/050-deploy/closure.md) |
| 模型 | 实测真实第三方兼容端点与接近窗口阈值的长会话压缩质量及 UI。真实 GLM Coding 文本、推理和工具调用已有证据。 | [多模型验收](../specs/063-multi-provider/closure-d4.md) |
| 模型连接与截图 | 使用合法持有的 Key 逐预设验收真实模型发现、流式工具调用、续步和用量。使用支持图片与工具的真实线路验证截图输入。 | [077 验收记录](../specs/077-model-connections/acceptance.md) |
| Provider 重试 | 090 的步骤级重试、`PROVIDER_UNKNOWN` 分类与标题超时只在 FakeProvider 上验证；真实 5xx / 流中断 / 429 `retry-after` / 60s 窗口需按 `provider step retry`、`provider step failed`、`title summary produced no usable text` 日志核对。 | [090 tasks](../specs/090-provider-retry/tasks.md#验收记录2026-11-24macos) |
| 调度 | 补真实 Provider 定时任务、取消到终态的时延、实际重启和休眠唤醒、失败角标、任务数满额和视觉记录。 | [调度验收](../specs/064-scheduler/acceptance.md) |
| npm | 真实 registry 出现新版本时验证 TUI 提示；全局安装的交互 TUI 缺独立验收。npm 11 脚本策略可能影响原生模块安装。 | [分发验收](../specs/065-launcher-updater/acceptance.md)、[安装指南](guides/install.md) |
| 全量回归 | auth E2E 有批量时序抖动，终端用例可单独通过；对话用例仍有旧计划选择器失败记录。预览验收也记录过 PTY 测试时序抖动。2026-11-16 先后两次复现：`pnpm test` 全量 9 文件 / 16 项失败（前一次）、153 文件 / 744 用例中 37 失败 / 675 通过 / 31 跳过 + 3 个 worker 崩溃（081 改动后），失败项全部落在真实子进程、PTY、预览、Vite 与终端组。081 那次对同一 15 个文件定点串行复跑：13 个通过，只有 2 项是契约变更导致的真实断言失败并已修复，其余为并行负载与 `Worker forks emitted error` / `Unable to deserialize cloned data` 类崩溃。 | [调度验收](../specs/064-scheduler/acceptance.md)、[M3 收尾](../specs/040-services-preview/closure.md)、[079 验收记录](../specs/079-plan-progress/tasks.md#验收记录)、[081 验收记录](../specs/081-agent-lean/tasks.md#验收记录) |
| Windows 浏览器与测试基线 | M1 综合认证 E2E 在项目右键菜单步骤失败。Windows 终端测试 worker 曾以 0xC0000005 退出，复跑通过。 | [068 验收记录](../specs/068-ui-fixes/tasks.md#验收记录) |
| Server 单测基线 | 命令与终端重启恢复的根屏障已在 M2-R1 修复。Windows 曾记录服务运维预览解析请求得到 400、测试期望 503。 | [UI-F17 验收记录](../specs/068-ui-fixes/tasks.md#ui-f172026-11-13windows) |
| 前端与资源 | Monaco 生产 CSP 使用 `unsafe-eval`；Git 状态每 3 秒轮询，暂无 WS 失效接线。外部写入、进程脱组及磁盘满/数据库损坏仍是边界。 | [M2 收尾](../specs/030-dev-resources/closure.md)、[M3 收尾](../specs/040-services-preview/closure.md) |
| 发布与安全 | 本地发布无 CI / npm provenance；风险与检查证据保存在安全复核中。 | [安全复核](security/review.md) |
| 源码包管理器 | pnpm 12.18.0 的默认发布年龄策略暂时拒绝 5 个新锁项；先固定 10.34.9。等锁项满足 24 小时门槛后可重新验证 12。 | [ADR-056](adr/ADR-056-dependency-major-upgrades.md)、[DEPS-7](../specs/067-release-hardening/tasks.md#deps-7-pnpm-包管理器升级) |

## 待决

默认方案须由人类确认或由 spec 明确引用为暂定默认。

| ID | 问题 | 默认方案或当前证据 | 影响 | 跟踪 |
|---|---|---|---|---|
| Q-006 | 是否收集遥测 / 崩溃报告？ | 默认完全关闭；仅本地日志 | 隐私、实现 | 未排期 |
| Q-010 | 备份保留策略？ | 当前升级前数据库备份保留 5 份；周期性备份与含秘密备份的额外加密策略仍待决定 | M4/M5 | 未排期 |
| Q-011 | 删除 Session 时是否删除 artifacts？ | 默认保留 7 天再清理；删除前预览；不触碰项目源码 | 数据保留 | 未排期 |
| Q-012 | 是否提供中文以外的 UI 语言？ | V1 仅 zh-CN，字符串集中管理，预留 i18n | UI 实现 | 未排期 |
| Q-013 | 公网访问是否内置 TLS / 隧道？ | 不内置；文档要求用户使用 HTTPS 反代或受保护隧道 | 部署、文档 | 未排期 |
| Q-016 | 所有 Passkey 丢失 / TUI 不可用时如何恢复？ | V1 不提供 Web 恢复；TUI 撤销后重新配对；离线恢复码仍为 P1 | 恢复流程、支持成本 | 未排期 |
| Q-029 | 正式服务如何接收 `secretRef`，避免 PM2 将明文写入元数据、dump 或日志？ | M4-3 已验证守护/应用不继承 `LARNESS_*` 合成秘密，dump/pm2.log/服务日志无标记；正式 secretRef 注入与所有落盘路径仍需在产品注入前专项验证 | PM2 正式服务注入与脱敏 | M4-3b 产品秘密注入前 |
| Q-032 | 缓存命中率的发布门槛怎么定？ | 2026-11-28 用户确认：仍只观测、不设门槛；**因为始终没有真实 Provider 基线，070/071 的发布结论降级为「仅合成与 Mock 验证」**，不宣称真实命中率 | 发布结论口径、性能验收 | [070 spec](../specs/070-runtime-efficiency/spec.md) D6、Q-084 |
| Q-033 | `agent_events` / `turns` / `session_context_summaries` 的保留期与体积上限默认值？ | 建议 events 90 天、turns 180 天、摘要 90 天，另有 `maxBytes`；先由 TR-1 体积报告支撑再定；清理默认关闭、只 dry-run | 数据保留、备份体积、历史可追溯性 | [071 spec](../specs/071-turn-recovery/spec.md) D2、[ADR-058](adr/ADR-058-turn-recovery-retention.md) |
| Q-035 | TypeScript 7.0.2 对 JSDoc 中的某些文本会产生假诊断（例如注释里写 `**/test/*.ts` 会报 `TS7008 Member 'test' implicitly has an 'any' type`）。 | 已观测：改写注释即可消除；暂不改注释规范，遇到时按误报处理并记录 | 开发体验、误导性报错 | [HX-8 记录](../specs/070-runtime-efficiency/tasks.md) |
| Q-034 | 开启清理前是否强制备份，备份保留几份？ | 建议强制备份一次并复用 ADR-055 的备份路径；份数与周期沿用 Q-010 | 删除不可逆风险 | [071 spec](../specs/071-turn-recovery/spec.md) TR-4、Q-010 |
| Q-039 | 计划陈旧提醒的阈值（6 个工具调用）与「每计划版本只提醒一次」是否合适？ | 082 K-8 曾随 `plan` Profile 一起删除；127（2026-12-02）按新数据恢复为 6 次、每计划版本一次。现有基线：40 个有计划 Turn 中 31 个的最后一次计划更新晚于最后一次非计划工具调用，更新密度约 1/42。恢复后需用真实长任务复核 `plan.updated` 密度与 token 增量；若模型仍只在结尾更新，再调低阈值或允许每 N 次重复 | 长任务体验、token 成本 | [127 spec](../specs/127-plan-liveness/spec.md)、[079 spec](../specs/079-plan-progress/spec.md#13-开放问题) |
| Q-040 | 回合已完成但计划仍留 `pending` 时，是否要在回合摘要额外提示「计划未同步」？ | 默认只在计划行显示「另有 N 步未完成」，不加回合级提示；若用户仍误读计划与成果不符，再评估 | 计划可读性、界面噪声 | [080 spec](../specs/080-plan-terminal-state/spec.md#13-开放问题) |
| Q-041 | 是否继续压缩 `@larness/shared` 的 schema 字段描述（`update_plan`、`start_project_terminal`、`run_command`）？081 把重复的生命周期文案合到一处后，字段描述成为剩余固定开销的最大单项（工具 schema 仍约 4.4k token）。 | 暂不动：改 `.describe()` 属执行契约变更，需要重跑工具契约矩阵并更新 `051` 契约，单开一轮评估 | 固定开销、模型调用正确率 | [081 spec](../specs/081-agent-lean/spec.md#13-开放问题) |
| Q-077 | 088 的解析器仍在主进程执行，只有硬超时，没有 worker/内存隔离；大 PDF 或恶意 Office 文件可能阻塞事件循环。 | 当前按「进程内 + 硬超时 + 解压前置限额」交付，未宣称沙箱；下一步评估独立 worker 入口与打包（tsdown 第五入口），或改用子进程并保留超时/终止。 | 解析安全、事件循环阻塞、DA-3 验收缺口 | [088 acceptance](../specs/088-document-attachments/acceptance.md) |
| Q-078 | `attachments.ocr.mode=vision` 已进入配置 schema，但 bootstrap 未把 `visionConnectionId` 解析成可调用的转写器，视觉模式仍失败关闭。 | 默认 `auto-local` 只走本地 OCR；视觉连接接线前不得声称云端视觉可用。需要时按模型连接服务解析密钥并复用 provider，失败不回退。 | A3 视觉分支、外发隐私 | [088 acceptance](../specs/088-document-attachments/acceptance.md) |
| Q-080 | 是否提供“把附件导入项目目录”的写盘通道（`import_attachment`，L2）？ | 2026-11-28 用户确认不做，DA-12 标 `dropped`；上传只服务于会话读取，不写项目目录 | 修改真实页面/运行附件仓库的工作流 | [088 spec §7.7](../specs/088-document-attachments/spec.md#77-视图契约与格式矩阵) |
| Q-084 | 089 的真实 Provider 缓存基线（A9）尚未取得：本环境无 DeepSeek 凭据，`LARNESS_DEEPSEEK_SMOKE=1` 未运行，改造前后 `cacheReadTokens` 对比缺失。 | 2026-11-28 用户确认按「降级」处理并关闭：不补跑基线，089/070/071 的发布结论只覆盖合成与 Mock 验证，070/089 的验收记录与 ROADMAP 门禁同步注明；日后有凭据环境时再作独立观测，不阻塞发布 | 发布结论的可观测证据 | [089 acceptance](../specs/089-session-prefix-cache/acceptance.md) |
| Q-086 | 112 的 `larness stop` 是否同时停止 PM2 正式服务？ | 默认只停管理面（Server + 临时开发资源）；PM2 守护与正式服务继续运行，输出明确说明 | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-087 | 112 的 TUI `q` / Ctrl+C 语义？ | 附加模式只退出面板，新增独立“停止服务”菜单；`pnpm dev` 前台模式保持退出即停止 | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-088 | 112 是否为源码 / dev 模式提供后台 `start`？ | v1 不支持；`pnpm dev` 保持前台受管 TUI，只有打包模式支持后台 | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-089 | 112 是否新增 `larness restart`？ | 新增；初始化修改监听地址/端口与升级后都需要，避免要求用户手动 stop + start | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-090 | 112 的裸 `larness` / `node app.js` 行为？ | 2026-11-28 用户确认改为只打印命令帮助；不启动、不创建数据目录、不连接 IPC；`node app.js start` 改为后台启动语义 | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-091 | 112 的 `status` 默认格式与退出码？ | 人读摘要 + `--json`；运行 0、未运行 3、读取失败 1 | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-092 | 112 的 `stop` 在 IPC 不可达时是否提供 `--force`？ | v1 不提供；只报告 PID 与手动终止命令，避免 PID 复用误杀 | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-093 | 112 是否做开机自启或崩溃自动重启？ | 都不做；主机重启后需手动 `start`，PM2 正式服务按既有能力 | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-094 | 112 的 dev（`pnpm dev`）实例与生命周期命令边界？ | `pnpm dev` 保持前台受管；`start` 只运行打包产物；`tui` / `stop` 可作用于 dev 实例；`restart` 对 dev 拒绝并提示在 `pnpm dev` 终端重启 | 已确认 2026-11-28 | [112 spec §7.7](../specs/112-lifecycle-commands/spec.md#77-开发模式dev行为) |
| Q-095 | 112 的 `larness logs` 形态？ | 2026-11-28 用户确认要做但保持简单，并增加 `--follow`：`logs [--lines 1–1000] [--daemon] [--follow]`，默认主日志 200 行、最新在后、人读格式化；无过滤 / 上传；无文件退出 3 | 已确认 2026-11-28 | [112 spec](../specs/112-lifecycle-commands/spec.md#13-开放问题) |
| Q-097 | 113 的历史入口放在哪里？ | 由 [114](../specs/114-git-resource-tabs/spec.md) 取代：改为资源区同层三项「文件 / 更改 / 历史」，不再有第二层分段；仍不新增窗口类型 | 2026-11-28 用户确认方案 A | [114 spec](../specs/114-git-resource-tabs/spec.md) |
| Q-098 | 113 的合并提交基准与空合并呈现？ | 一律相对第一父；纯合并显示「未引入额外文件改动」；不提供对第二父 / 合并前的切换 | 已确认 2026-11-28 | [113 spec §13](../specs/113-git-history/spec.md#13-开放问题) |
| Q-099 | 113 的提交范围与 ref 展示？ | 只列当前分支 HEAD 可达提交、`--topo-order`；`refs` 只作徽标，不提供分支切换或 `--all`；子目录项目按项目路径限定 | 已确认 2026-11-28 | [113 spec §13](../specs/113-git-history/spec.md#13-开放问题) |
| Q-100 | 113 的修订 Diff Tab 身份？ | 沿用 `kind=git-diff`，`git` 改为 `worktree \| commit` 判别联合，viewKey 带 commit；持久化版本 5，旧 Tab 迁移为 worktree | 已确认 2026-11-28 | [113 spec §13](../specs/113-git-history/spec.md#13-开放问题) |
| Q-101 | 113 首版的显示范围？ | 不显示提交正文、增删行数、blame、本地历史、任意两提交比较；不做虚拟滚动 | 已确认 2026-11-28 | [113 spec §13](../specs/113-git-history/spec.md#13-开放问题) |
| Q-102 | 115 非 Git 项目的判断信号与自动恢复？ | 新增只读 `GET /git/presence`（一次 `rev-parse --show-prefix`，失败才查 `git --version`）；没装 Git 与「非仓库」一样收起分段；15s 轮询 + 聚焦 / 切项目即刷，后台不轮询；首版不给 UI 初始化入口，`git init` 走终端或 Agent | 已确认 2026-11-28 | [115 spec §12](../specs/115-conditional-resource-tabs/spec.md#12-开放问题) |
| Q-103 | 116 泳道图的视觉与性能边界？ | 列宽 10px、圆点 6px；颜色按列号循环 `accent` / `warning` / `success` / `ink-3`，仅表示列、不表示状态；不封顶列宽（列多时图变宽、subject 变窄）；展开文件列表处泳道线续画仍向下延续的列（2026-11-29 由 118 取代原「中断」决策）；不做缩放 / 分支过滤 / 虚拟化 | 已按推荐默认实现 2026-11-28，观感待人类验收 | [116 spec §12](../specs/116-git-lane-graph/spec.md#12-开放问题) |
| Q-104 | 116 行高异常的归因与处置？ | 图单元格的 `<svg viewBox="0 0 10 100" class="h-full">` 在 auto 高度父级下退回固有宽高比，撑出 10×100 的固有高度，再由 `items-stretch` 把行撑到 100px；单开 117 修渲染，不改 `layoutGitGraph` 与后端 | 已按推荐处置 2026-11-28 | [117 spec §12](../specs/117-history-row-layout/spec.md#12-开放问题) |
| Q-105 | 117 之后展开行仍断线，怎么补？ | 展开区左侧加绝对定位轨道，列 = 该行 `through ∪ outgoing`（仍在向下延续的列），宽度与位置同图单元格，`pointer-events-none`；轨道不参与布局，文件行缩进保持 117 的 `lanes × 10 + 30`（119 于 2026-11-29 把常量改为 24，公式不变）；没有延续列（如根提交）时仍渲染同宽空轨道 | 已按推荐实现 2026-11-29 | [118 spec §12](../specs/118-expanded-row-lanes/spec.md#12-开放问题) |
| Q-106 | 历史行「拥挤」选哪种密度方案？ | 方案 A：ref 默认只显示 1 个（最宽 88px，其余 `+N`），合并标记改为标题前 10px 图标，标题 `text-ink` + `title`，元信息 `hash · 作者` + 右对齐时间（10.5px），展开行 `bg-accent-soft` + 2px 色条，文件行偏移 24px；日期分组（方案 B）留待真实使用后评估，单行模式与密度开关不做 | 用户 2026-11-29 选定 A 并要求按推荐落地 | [119 spec §12](../specs/119-history-row-density/spec.md#12-开放问题) |
| Q-107 | 文件树工具行左侧空白的解法？ | 方案 A：工具行铺满，左侧显示作用域标签（未选中 = 项目名 / 会话标题 / 默认工作区，选中 = 路径尾部，`title` 给完整值），高度 32px，删除与行菜单重复的「复制相对路径」，毛玻璃改 8px 圆角并与工具行齐平；静态标题、动作收进菜单、内联筛选不做 | 用户 2026-11-29 选定 A 并要求按推荐实现 | [120 spec §12](../specs/120-file-tree-scope-header/spec.md#12-开放问题) |
| Q-109 | Agent 询问用户（121）的交互形态与边界？ | 2026-11-29 用户确认「按照你推荐的来」：`ask_user` + 浮动问答卡片（窄屏 sheet）+ `input.requested/resolved` + 新表 `input_requests`；1–4 问、5 分钟 TTL、每 Turn 最多 3 次；问答与审批分离，`autonomous` 仍可提问；`scheduled` 不提供；时间线保留已结算卡片。见 [ADR-078](adr/ADR-078-user-input-separation.md) | 已确认 2026-11-29，2026-11-30 人类验收通过 | [121 spec](../specs/121-agent-user-input/spec.md)、[tasks](../specs/121-agent-user-input/tasks.md) |
| Q-110 | 中断 Turn 的「继续」入口为何失败，如何统一？ | 2026-11-30 用户确认：Web 下线「继续这个任务」入口，中断 / 失败 / 手动停止统一为错误卡片 + 重试（重试重发该切片输入），`POST /api/turns/:id/resume` 与恢复模块保留不改；见 [ADR-079](adr/ADR-079-interrupted-as-error.md) | 已确认 2026-11-30，待人类复核观感 | [123 spec §12](../specs/123-interrupted-as-error/spec.md#12-开放问题) |
| Q-111 | checkpoint 事实面是否扩大到 `list_files` / `search_code` 等只读工具？ | 当前只记 `read_file`、`run_command` 完成结果、`file.changed`、`tool.failed`、`plan.updated` 与资源目标；扩大后压缩与恢复更完整，但会改变 checkpoint 预算与内容 | 待定：需与上下文预算一起评估，123 不做 | [123 spec §12](../specs/123-interrupted-as-error/spec.md#12-开放问题)、[turnCheckpoint](../../apps/server/src/modules/agent/turnCheckpoint.ts) |
| Q-112 | 终态提示（124）的观感是否还要继续调？ | 当前取值：`w-fit` + `sm:max-w-[22rem]`、无图标、`bg-surface-3`（中断 / 停止）与 `bg-danger/[0.045]`（失败）、标签常规字重、行内 `text-accent` 重试；未做像素级比对 | 待用户实机复核；可调项：底色深浅、卡片宽度、失败第二行是否加代码块底色、停止文案是否保留句号（改字需同步 `e2e-auth` 两处断言） | [124 spec §12](../specs/124-settled-notice-card/spec.md#12-开放问题) |
| Q-113 | 写屏障结算（125）在 Windows 上把「leader 已退出」判为可结算，是否足够？ | 沿用 `STOP_UNCONFIRMED` 口径：Windows 无进程组探测，leader 退出即可结算；若旧进程已脱离原 PID 但仍存活，可能短暂出现两个写者。POSIX 已核对 pgid 成员 | 待 Windows 实机复测；如需更强证明，可引入启动时间 / launchId 身份或进程树快照 | [125 spec §10](../specs/125-lock-settlement/spec.md#10-失败边界与恢复)、[ADR-080](adr/ADR-080-write-barrier-settlement.md) |
| Q-114 | `RESOURCE_LOCKED` 的 Web 提示是否要显示阻塞原因与 `larness unlock`？ | 125 只做 CLI / `status` / `doctor`；Web 仍只显示通用「project is locked」 | 待定：需要把屏障原因纳入项目只读视图，或在错误 payload 增加 reason（契约变更） | [125 spec §3](../specs/125-lock-settlement/spec.md#3-非目标) |
| Q-115 | 原字节下载（129）的保存体验与上限是否合适？ | 下载走浏览器另存，文件名取 `filename*=UTF-8''`；上限 64 MiB、上传 25 MiB，文本凭据扫描只覆盖 ≤1 MiB 的 UTF-8 正文 | 待 macOS / Windows 实机复核保存对话框、中文文件名与大文件表现；目录打包下载、断点续传、拖拽目录不在 129 | [129 spec §12](../specs/129-file-transfers/spec.md#12-开放问题) |
| Q-116 | 传输摘要（132）的视觉取值是否还要继续调？ | 现状：`ArrowUpDown` + `ArrowUp` / `ArrowDown` 统一 12px / 1.7；总数 `ink-3` / `ink-2`，方向有任务 `accent`、为 0 时 `ink-3/50`，失败 / 待确认 `danger` 徽标；分隔线左右内缩 12px、距底边 12px、`border-line`；聚合进度轨未做 | 待用户实机复核深浅色与 280px 窄侧栏观感；可调项：零值透明度（`/50` → `/60`）、是否加顶边聚合进度轨、摘要内容是否改为与树行同 x（`px-1` → `-mx-1`） | [132 spec §12](../specs/132-transfer-footer-visuals/spec.md#12-开放问题) |


## 已解决
- Q-096 / Q-108（2026-12-02）：`e2e-auth` 的 8 处过期断言按当前 UI 重写：Agent Profile 切换删除（ADR-075 后 coding 已含 `plan`）、非仓库项目不再断言 `tablist` / Git 分段（覆盖迁到 `git.spec.ts` 的真实仓库）、`设置与模型` → `模型与凭据`、附件改标签芯片并在预览中按真实字节校验 `naturalWidth`、提示改断言固定层 `[data-larness-toast-layer]` 而非 alert 本身、工具行宽度改 `> 90%`（120 的铺满设计）、计划步骤标签改 `已中断`、上下文用量文案改 `本轮请求输入：`。另一处是夹具缺陷：`titleSummarizer` 与 Turn 共用 `ResolvedProvider`，FakeProvider 首步被标题摘要吃掉，E2E 现将 `titleSummarizer` 设为 `false`。`test:e2e:auth` 与 `test:e2e:prod` 恢复 21/21。见 [126](../specs/126-stale-auth-e2e/spec.md)。

- m2-poc native watcher 测试脆性（2026-12-01）：不是事件丢失，而是 5s 挂钟上限在 worker 被调度饥饿时误报——直接实测 1500 次创建 + 立即写入 0 丢失（p50 12.3ms / max 15.7ms），SIGSTOP 冻结 6s 后事件仍在恢复时投递（`elapsedMs 6016`）。`waitFor` 增加可选超时，三处 watcher 等待改为 15s、用例超时 20s→60s；「必须收到事件」的断言不变。见 [125 验收记录](../specs/125-lock-settlement/tasks.md#验收记录2026-12-01)。
- Q-085（2026-11-27）：文件工具按 T2 拆读不拆写——`read_file` / `list_files` / `search_code` 接受项目外 canonical 绝对路径，写入类工具与 `run_command.cwd` 仍限当前项目根；只保留 `<dataDir>` 与伪文件系统硬闸，不按文件类型或凭据目录名拒绝。见 [109](../specs/109-external-read-scope/spec.md)。

- Q-081～Q-083、D4、D5（2026-11-24）：089 按推荐默认确认——易变上下文移出 system、合并进当前 user 消息并声明「由系统提供、不是用户指令」；会话压缩阈值降到 0.7、裁剪加滞回（0.8 触发裁到 0.6），接受长会话多一次摘要调用，压缩失败才降级为可见裁剪；附件工具常驻、用 `ATTACHMENT_NOT_FOUND` / 空列表表达不可用，联网工具仍由显式开关控制；断点归因只进 `model.usage` 与 `cache.breaks`，`turn.completed.usage` 口径不变；不实现 `prompt_cache_key` / 显式缓存断点。命中率仍只观测、不设门槛（Q-032）。见 [089 spec §13](../specs/089-session-prefix-cache/spec.md#13-开放问题) 与 [ADR-057](adr/ADR-057-runtime-efficiency.md)。

- Q-079（2026-11-24）：采用“多视图”而非单一 markdown——`read_attachment` 增加 `view="source"`（原文按行分页，仍包在 `<attachment>` 内、只当数据处理），文本类附件默认按原文注入与跨附件检索；HTML 解析补回 `<style>`、id/class 大纲与表格；不提供写盘导入，另立 Q-080。见 [088 spec §7.7](../specs/088-document-attachments/spec.md#77-视图契约与格式矩阵)。

- Q-071～Q-076（2026-11-23）：088 按推荐默认确认——首版矩阵冻结 PDF/DOCX/PPTX/XLSX/HTML/CSV/TXT/MD/PNG/JPEG/WebP，旧 Office/压缩包/音视频/SVG 拒绝；`auto-local` 只用本机 OCR，云端视觉默认关闭且必须显式选连接；20 MiB/文件、8 个/轮、200 个/会话、400 页、单文件 8k token、附件总预算 15%；v1 用 JSON Base64 上传；批准 `pdfjs-dist`、`mammoth`、`exceljs`、`jszip`、`fast-xml-parser`、`turndown`、`sanitize-html` 与可选 `tesseract.js`，不引入原生 canvas；扫描 PDF 首版不渲染。见 [088 spec](../specs/088-document-attachments/spec.md#13-已确认决策) 与 [ADR-074](adr/ADR-074-document-attachments.md)。

- Q-060～Q-070（2026-11-20）：086 按推荐默认确认——仅加载 `AGENTS.md` + `.larness/instructions.md`；项目 fact/command/gotcha 证据有效且置信度 ≥0.6 自动 active，decision 默认 review，全局 preference 仅用户明确表达且置信度 ≥0.9 自动 active；项目 active 64 KiB/300 条、总占用 192 KiB，全局 8 KiB/50 条、总占用 24 KiB；revision 3 个/30 天，review 20 条/14 天，抑制 90 天；全局偏好完整注入 ≤512 token + 项目索引 ≤1,024 字符 + 正文按需，总注入 ≤2,000 token；v1 不加额外 LLM 整理，先按指标评估。见 [086 spec](../specs/086-project-memory/spec.md#13-已确认决策) 与 [ADR-072](adr/ADR-072-project-memory.md)。

- Q-052～Q-059（2026-11-19）：085 按默认值实施——任务级 token 上限关闭、紧急兜底 24h/1000 步、换页阈值 85%、无事实用最近消息+摘要、初版不暴露配置、定时 Job 保持自身超时、输出截断单独处理、ADR-071 accepted、新增 `terminalReason=continued`、无进展 10 分钟暂停。见 [085 spec](../specs/085-long-task-continuity/spec.md#13-开放问题) 与 [ADR-071](adr/ADR-071-long-task-continuity.md)。

- M5-F1-W10（2026-11-18）：用户确认 Windows 10 x64 实机复测通过；具体版本与日志未回填。见 [验收记录](../specs/066-cross-platform/acceptance.md)。
- HX-12b（2026-11-18）：用户决定废弃 `turnRunner` 循环体拆分；082/083 后维持单循环。若后续出现具体维护痛点，按新任务重新评估。见 [070 tasks](../specs/070-runtime-efficiency/tasks.md#hx-12b-turnrunner-循环体拆分)。

- Q-051（2026-11-18）：083 决定项目开发服务统一为 `ProcessManager` 的后台任务，内存 + `agent_events`，不跨重启恢复；不新增服务表，旧 `services` 仅历史读取。PM2 运维独立在 service-ops。见 [083](../specs/083-service-model/spec.md)。

- Q-042～Q-050（2026-11-18）：人类批准 [082 spec](../specs/082-agent-kernel/spec.md#13-已确认决策) 与 [ADR-068](adr/ADR-068-agent-kernel.md) 的全部推荐默认。新会话与存量会话统一 `coding`，内测允许破坏性重构、不保留旧能力；`workspace` 仅显式选择。`plan` 仅 plan Profile；终端退出模型面；Git 模型工具移除；后台进程/服务工具按 3+4 粒度；`run_command` + `run_shell` 双路径；锁为 ProjectLease + ServiceLease；审计为 required/resource/debug；ADR-059/060 与 AGENTS.md 加载方式不变。K-1 基线见 [baseline.md](../specs/082-agent-kernel/baseline.md)。

- Q-038：MC-2 使用包内能力与显式刷新 Models.dev，公共目录只补已经发现的模型的允许字段；调用地址、授权头和协议由 Larness 管理。后续复查公共目录返回 HTTP 200，离线合并和失败路径以测试覆盖。见 [077 验收记录](../specs/077-model-connections/acceptance.md)。

- 成果区分类已落地：Turn 终态服务端输出 `fileResults`（交付 / 过程、存在性、同路径去重、上限 200 + `fileResultsOmitted`），Web 成果区只显示交付文件，临时 / 生成 / 忽略 / 已删除文件不进入成果区；`write_file` 与 `apply_patch` 统一文件结果卡，历史 Turn 回退原渲染（Q-037 关闭，2026-11-12）。2026-11-25 用户要求取消「过程文件」计数行，成果区文件卡片改为最多 3 张 + 「展开全部」，见 [074 修订](../specs/074-result-presentation/spec.md#14-修订2026-11-25用户直接要求)。
- 受管文件创建已落地：新增 `write_file`（项目内相对路径、1 MiB 上限、仅创建、已存在返回 `VERSION_CONFLICT`），成功后发 `file.changed`（`changeType=created`），检查点事实与「本次成果」卡片可见（Q-036 关闭，2026-11-12）。
- Turn 内资源观察改为「Turn 起点快照 + 显式 `refresh_observations`」，不再每步刷新 system；命令上下文契约的每步刷新条款由 [ADR-057](adr/ADR-057-runtime-efficiency.md) 替换（Q-031 关闭，2026-11-11）。
- 更新规范已按 [ADR-055](adr/ADR-055-npm-update-security.md) 对齐 npm 手动升级、迁移前备份与人工恢复。

- Q-008：`packages/shared/src/config.ts` 的默认会话期限为绝对 12 小时、空闲 30 分钟，服务端执行校验。
- Q-014：发布采用 npm 包，`package.json` 的 `bin` 指向 `app.js`，随包分发 Server / Web 构建产物及迁移文件。
- Q-015 / Q-017 / Q-018：按 [M0 认证验收](../specs/010-foundation/acceptance.md) 和 [ADR-021](adr/ADR-021-passkey-v1.md) 执行 IP 来源引导、同步 Passkey 与临时授权。
- Q-005：平台范围已明确；Windows 11 与 Windows 10 实机验证已完成（Windows 10 为用户确认），Ubuntu 见 M5-F2。

Q-004（2026-11-08）：用户确认 MIT 许可证；根包 `license: MIT` 并附 `LICENSE`，用于公共 npm 发布。

Q-009（2026-11-07）：M5-2 采用系统时区默认 + 每个任务显式 IANA 时区；`cron-parser` 计算下一次触发，春季不存在的 02:30 顺延到 03:30、秋季重复的 01:30 只执行一次，均有单元测试。见 [064 spec](../specs/064-scheduler/spec.md)。

Q-030（2026-11-07）按 [ADR-050](adr/ADR-050-pm2-cli-deployment.md) 取消专用运维模型工具与独立 Turn 入口。普通项目会话使用命令工具和系统提供的 PM2 环境/项目关系，服务运维弹窗可进入所属项目会话。

Q-027（2026-11-06）：Larness 管理进程异常退出或 TUI 正常退出时，正式 PM2 服务继续运行，重开后对账并展示实际状态。涉及 PM2 运行时替换的更新影响在对应交付前核实。见 [ADR-046](adr/ADR-046-pm2-delivery-and-lifecycle.md)。

Q-003（2026-11-06）：M4-0 验证全局检查/补装、私有 `PM2_HOME`、实例隔离与失败处理；M4-3 在 TUI 受管入口接入固定 `pm2@7.1.2` 安装/复用。支持范围见 [M4-3 验收](../specs/050-deploy/acceptance-m4-3.md)；其他平台与 PM2 升级仍待验证。

Q-002 / Q-026（2026-11-05）：人类按[评审包](../specs/040-services-preview/review.md)推荐批准 G-Spec-M3，[ADR-043](adr/ADR-043-development-preview-authorization.md) 转 accepted。Q-002 采用本机 `*.preview.localhost` + 远程独立注册域/通配 DNS/HTTPS 反代；Q-026 采用后端核验 launch/执行/监听 owner+birth/generation、≤1 秒对账、证据陈旧 >2 秒拒绝，并接受 connect 竞态残余风险。远程 HTTPS 实测延后至后续上线实验，M3-0 先做本机证据；实现细节由 G-PoC 冻结，未验证项不得宣称支持。

Q-022（2026-11-03）：人类在阅读 M2-0 PoC 后明确开始 M2-1，G-PoC-M2 通过；实测 macOS arm64，支持范围及文件最终竞态 / 进程身份边界见 [poc.md](../specs/030-dev-resources/poc.md)。

2026-11-02 人类要求开始 M2，并确认“按最新spec来”：Q-021 的开发终端并发写边界、Q-023 回放限额、Q-024 人工 Git 方案、Q-025 重叠根冲突域设计已随 ADR-029 / G-Spec-M2 批准；Q-028 采用完整 AI 输入 / 中断 / 人工接管，ADR-029 第 6 条已同步。Q-022 技术可行性证据见 M2 poc.md，G-PoC-M2 已于 2026-11-03 获人类确认。

| ID | 结论 | 记录 |
|---|---|---|
| Q-001 | V1 使用 Passkey / WebAuthn，不再签发长期设备 Token | [ADR-021](adr/ADR-021-passkey-v1.md) |
| Q-020 | 2026-11-02 人类明确开始实现，G-Spec-TUI / ADR-027 通过，T0-1 → T0-2 → T0-3 先于 M2 | [ADR-027](adr/ADR-027-tui-screen-and-input.md) |
| Q-019 | 一个工作空间只支持一个 canonical RP ID / Origin，不做多域名 | [ADR-021](adr/ADR-021-passkey-v1.md) |
| Q-007 | 产品名与命名空间统一为 Larness；默认数据目录使用 Larness | [ADR-022](adr/ADR-022-product-name-larness.md) |

## 已确认（勿重复讨论）

- ADR-030：临时服务在 Terminal 启动，服务模块只登记 / 展示 / 转发，源进程退出退登；持久服务由 PM2 管理，人和 AI 同后端能力操作。
- ADR-030：关闭 / 最小化窗口只隐藏；关闭终端 Tab 显式终止；文件 / Browser Tab 关闭不删文件 / 不停服务。
- ADR-030：服务窗口当前项目卡片 / 详情，无项目切换器或服务Tab（ADR-031/042修订早期规则）；文件与预览结果卡片点击打开用户视图。

- 产品名与内部命名空间统一为 Larness（ADR-022）。
- 单机、单工作空间、多客户端；不做多租户。
- 三栏 Chat-first、顶部入口、无 Dock、右栏四分区可调高。
- TUI 初始化与设备审批；Web 不能自我注册。
- Passkey 作为 V1 可信凭据；`允许本次` 仅短期会话。
- 全局资源 Tab 的身份、来源、分组、项目筛选与去重按 [resource-views 契约](contracts/resource-views.md) 执行。
- DeepSeek / GLM 优先，每 Turn 固定模型。
- 预览只代理已登记本机服务；同源 iframe 不可接受。
- V1 不承诺 OS 级沙箱。

## 如何新增

1. 在表中追加 `Q-0xx`，写清问题、默认、影响、截止。
2. 需要立即决策的，在 `STATUS.md` 的“待人类确认”中同步。
3. 决策完成后：写 ADR（若改变冻结行为）或更新 spec / 契约，并从本表移除或标记 `resolved`。
