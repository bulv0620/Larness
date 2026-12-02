---
id: 051-agent-tool-contract
title: Agent 工具描述与执行契约
milestone: M3
status: done
depends_on: [040-services-preview]
created: 2026-11-06
---
# Agent 工具描述与执行契约

用户于 2026-11-06 直接要求修复审计发现并增加规格约束。M3-10 是 G3 后纠错，沿用 ADR-038、ADR-040、ADR-042、ADR-044 与已验收的 M2 Git 操作范围。

## 目标与范围

- 开发终端描述说明仓库脚本、项目相对工作目录、终端与服务状态的区别、按 Turn 策略授权。服务登记工具、参数说明和界面区分登记字段与实际监听地址，明确通配监听可登记。
- 模型上下文声明当前工作区类型及执行层使用的 Turn 审批策略。没有登记项目时，模型工具列表仅提供该工作区可用的能力。终端输入描述区分审计元数据与可见的 PTY 回显，保留现有脱敏。
- Git add/diff 按字面路径操作。明确列出的目录按 Git 目录语义处理。switch 只切换已存在的本地分支。push 只将当前分支提交推至已配置的上游分支，不使用强制更新、默认推送 refspec、额外标签或子模块推送。
- 无新工具、外部 API、数据列、迁移、依赖或权限范围。保留现有终端租约、登记鉴权、预览隔离、Git 锁、审批、审计、超时及主机 Git 认证。

## 持续约束

1. 工具名称、描述、模型收到的参数 schema、system prompt、对应用户提示和工具结果属于执行契约。修改能力、默认值、作用域、审批、生命周期或成功条件时，同一变更必须对照实际 handler、契约和当前 ADR，更新所有受影响的描述。

   M6-4（2026-11-11）起，工具结果先按内容值裁剪再序列化，超大结果附 `page: { truncated, omittedChars }`；`read_file` 额外返回 `offset` / `nextOffset` 支持续读。任何实现都不得对已序列化的 JSON 做字符截断。

   M6 收口后补充（2026-11-12，用户确认）：新增工具契约矩阵测试 `apps/server/test/agent/toolContract.test.ts`——断言语义上注册的工具集合与矩阵完全一致（新增工具不补矩阵即失败），并对每个需要 Turn 上下文 handler 的工具断言「参数合法时确实到达 handler」+「参数非法时返回 `VALIDATION_ERROR`」；文件工具另在真实项目根上覆盖成功与失败路径。该矩阵可直接拦住「ToolContext 漏绑定」这类死工具（`resolve_service_preview` 即此类）。

   M6 收口后补充（2026-11-12，用户反馈）：修复 `resolve_service_preview` 从未被绑定到工具上下文、永远返回 `FORBIDDEN: Service context unavailable` 的问题（`toolExecutor` 的 `ToolContext` 组装漏了该 handler）。校验失败摘要改为点名首个出错字段（如 `invalid tool arguments: executable — expected string, received undefined`），模型与界面无需再猜。

   M6 收口后补充（2026-11-12，用户确认）：新增 `write_file`（L1，项目内相对路径、1 MiB 上限、父目录自动创建、**仅创建**；已存在时返回 `VERSION_CONFLICT` 并提示改用 `apply_patch`），成功后与 `apply_patch` 一样发 `file.changed`（`changeType=created`）。`start_project_terminal` 的秘密检查与 `run_command` / `update_plan` 统一到 handler + 每 Turn 一次的秘密加载。

   074（2026-11-12，用户确认）：`write_file` 描述补充约定「临时脚本（测试脚本、探针）放 `tmp/` 并在 Turn 结束前删除」，并说明临时 / 生成路径在成果区归入过程文件；工具 schema 不变，成功结果同时生成文件结果卡（`resourceTarget`），Turn 终态附 `fileResults` 供成果区分类。

   M6 收口后补充（2026-11-12）：`apply_patch` 在解析前规范化常见模型形状（代码围栏、`\n` 双重转义、缺失 `---/+++` 头、CRLF、前置说明文字），上下文匹配仍保持精确（fuzzFactor 0）；失败信息改为可定位的 `patch could not be parsed: missing @@ hunk header` 等，并在工具描述里写清格式要求。

   EB（2026-11-12，072）：`apply_patch` 的容错再向前一步——解析前按正文重算 `@@ -a,b +c,d @@` 的行数，把缺少行首标记的非空行与空行按上下文行补空格，遇到第二个文件的 `---/+++` 头则结束当前 hunk（不吞掉多文件补丁）；应用时仍是 `fuzzFactor: 0` 的精确上下文匹配，修错只会失败关闭。`defineTool` 新增可选 `repairArgs`，在 `safeParse` 前归一已知别名：`update_plan` 的 `in_progress`/`completed`/`todo`/`blocked` 等映射到 `running`/`done`/`pending`/`failed`，`apply_patch` 接受 `file_path`/`file`/`filename`/`diff` 作为 `path`/`patch` 的别名。模型收到的 JSON schema 不变，未命中的词或缺失必填字段仍返回 `VALIDATION_ERROR` 与 `issues`；`toolContract` 矩阵与状态别名用例覆盖正反例。`run_command` 描述补最小合法参数示例（减少漏传 `executable`）。

   EB-5（2026-11-12，072）：成功 `tool.completed` 可附 `supersedes: string[]`，仅当同一 Turn 内同一 `(tool, 规范化参数)` 的更早调用失败过；客户端把被取代条目显示为「失败 · 已重试」，摘要只把未被取代的失败计为「失败 N 项」并单列「重试成功 M 次」。`tool.failed` 事件不改，审计保留每次失败；参数不同的成功不算重试。

   RB（2026-11-12，073）：`read_file` 默认按 12,000 字符返回**连续页**（按整行切分），`truncated` 与 `nextOffset` 按实际返回行计算，摘要附行范围与下一页 offset；单行超预算时截断该行并前进一行。工具结果序列化的字段预算从固定 4,000 改为「总量−2,000」起步并阶梯减半，单字段可用约 14,000 字符但总量仍 ≤16,000、始终合法 JSON；`run_command` 超长输出改为头 60% + 尾 40% 保留并标注省略字符数。

   项目忽略规则（2026-11-12，用户确认）：项目设置里的 `ignore` 现在由 TurnRunner 每轮解析一次并随 `executeTool` 传入 `ToolContext.ignore`；`search_code` 与 `list_files` 会在遍历时跳过匹配路径/目录名（此前该字段只被文件 watcher 与文件服务使用，Agent 工具拿到的永远是 `undefined`）。忽略只影响可见文件集合，不改变路径守卫与越界拒绝。

   M6 收口补充（2026-11-12）：`run_command` 描述明确「参数对象是 strict，只接受 executable/args/cwd/timeoutMs，cwd 必须是项目内相对路径」；`git_status` 等只读 Git 工具明确「非 Git 仓库或缺少 Git 时返回 GIT_UNAVAILABLE，不要用同一调用重试」；`tool.failed` 事件补 `issues`（字段路径 + 校验消息，不含参数值，最多 5 条）；系统上下文增加「Git availability at Turn start」，`refresh_observations` 返回 `git: { detected, observedAt }`，Turn 起点探测结果与 `projects.git_detected` 不一致时回写该列（修复 `git init` 后侧栏永久显示 no git）。

   M6-8（2026-11-11）`search_code` 增加 `contextLines` / `glob` / `maxFiles`，结果新增 `scanBudgetExhausted`，用于缩小扫描范围并以上下文替代重复读文件。

   M6-5（2026-11-11）新增只读工具 `refresh_observations`（L0、无参数、不申请项目锁），用于在系统快照过时后读取当前临时服务 / 终端 / PM2 观察；系统上下文改为 Turn 起点快照，不再每步重写。

   082 K-12（2026-11-18）：`run_command` 的 `args` 默认 `[]`；新增 `run_shell`（L2，`command` + 根内相对 `cwd` + `timeoutMs`），POSIX 使用 `/bin/sh -c`，Windows 优先 `pwsh`、其次 Windows PowerShell 5.1、最后 `cmd /d /s /c`。两种命令共用超时、进程组/进程树停止、输出上限、秘密脱敏、项目锁与审批；结果返回实际 `shell`、`exitCode`、分离的 `stdout`/`stderr`、`reasonCode` 与 `truncated`。新增稳定错误码 `COMMAND_NOT_FOUND`、`INVALID_CWD`、`SHELL_UNAVAILABLE`、`INTERACTIVE_COMMAND`；`program`/`arguments`/`workdir`/`timeout` 在 schema 校验前归一。交互式 TUI 命令明确拒绝，不做隐式翻译。

   082 K-4（2026-11-18）：10 个模型 Git 工具（`git_status`、`git_diff`、`git_log`、`git_branches`、`git_add`、`git_commit`、`git_create_branch`、`git_switch_branch`、`git_pull`、`git_push`）从所有 Profile 移除；人类 Git UI 与 REST/WS 保留。Agent 通过 `run_command` / `run_shell` 执行 Git，命令工具的项目锁与人类 Git 写操作共用同一把 ProjectLease，因此并发写继续串行化。system 不再注入 Git 可用性；`refresh_observations` 的 Git 探测仅保留给人类侧栏自愈。

   082 K-5（2026-11-18）：7 个模型终端工具（`start_project_terminal`、`read_terminal_output`、`stop_project_terminal`、`acquire_terminal_control`、`send_terminal_input`、`interrupt_terminal`、`release_terminal_control`）从所有 Profile 移除；`ToolContext` / `TurnRunner` 不再绑定终端 handler。人类终端 REST/WS、输入租约、resize、接管与断开清理保留；`terminal_leases` 只服务人类连接所有权与旧记录。Agent 的终端租约/takeover 方法移除，旧 Agent 租约在过期时清理，不再阻塞人类接管。

   082 K-6（2026-11-18）：新增 `start_process`（L2）、`read_process_output`（L0）、`stop_process`（L1），仅 `workspace` Profile 提供。`start_process` 返回稳定 `prc_` ID、cwd 与输出游标；输出按 1 MiB 环形缓冲/游标读取；`stop_process` 停止整个进程组/进程树并幂等。交互式 TUI 命令拒绝，启动即退出返回失败与尾部输出；后台进程不长期持有项目写锁，避免 dev server 阻塞源码写。

   082 K-7（2026-11-18）：新增 `start_service`（L2）、`read_service_logs`（L0）、`stop_service`（L1），仅 `workspace` Profile 提供；`list_services` 同时返回命名进程服务与旧临时终端服务。服务绑定项目、processId、命令摘要、端口与可选健康检查；项目 + 名称 + 命令重复启动幂等，不同命令同名冲突，端口占用启动前拒绝。进程服务 `previewEligible` 当前为 `false`，现有终端服务预览不变。

   082 K-8（2026-11-18）：计划降级为可选 `plan` Profile；`coding` 与 `workspace` 都不注册 `update_plan`、不注入计划提示或陈旧提醒；`plan` Profile 只读文件 + 计划元数据，不能编辑普通项目文件。旧 `plan.updated` 事件与 UI 回放保留。`turn/planReminder.ts` 与 `PLAN_STALE_TOOL_CALLS` 移除；`PROMPT_VERSION` 升至 `m6-6`。

   127（2026-12-02，用户反馈）：`update_plan` 常驻之后，真实数据里 31/40 个有计划 Turn 的最后一次 `plan.updated` 晚于最后一次非计划工具调用。恢复中途陈旧提醒（`turn/planReminder.ts`，`PLAN_STALE_TOOL_CALLS = 6`、每个计划版本一次、最多引用 5 个未完成步骤，上一 Turn 留下的未完成计划同样作为基线），提醒只作为追加的 user 消息，不改步骤状态；`update_plan` 工具结果从固定文案改为回显 `已完成 n/N` 与进行中 / 待做 / 失败分组；收尾 nudge 只允许勾选已完成且验证的步骤；`repairArgs` 遇到多个 `running` 保留第一个、其余降级为 `pending`。模型可见 schema 与 `plan.updated` 载荷不变，`PROMPT_VERSION` 不动；`planReminder`、`turnRunner`、`plan` 用例覆盖正反例。见 [127 spec](../127-plan-liveness/spec.md)。

   082 K-11（2026-11-18）：锁收敛为 `LeaseManager.acquireProject` / `acquireService` / `renew` / `release`；Files/Git/Commands/ServiceOps/Deployments 不再直接操作 `resource_locks`，Agent 终端租约已退出。审计新增 `AuditSink.required/resource/debug`；`tool.requested`、`tool.completed`、`terminal.input`、`terminal.resize` 不再写审计，`tool.denied` 保持 required 且审计失败关闭。`dev-web.rejected` 按分钟聚合，`git.denied` 跳过 `VALIDATION_ERROR`。

   082 K-9（2026-11-18）：`sessions.agent_profile` 迁移默认 `coding`，新会话与存量会话统一归一到 `coding`；`workspace` 仅显式选择。会话 DTO / `POST /api/sessions` / `PATCH /api/sessions/:id` 暴露 Profile，Composer 增加 Profile 选择与当前模式提示；Turn 开始时按会话 Profile 装配工具集。旧事件、旧终端/服务记录与旧 Git/计划回放保留。

   082 K-10（2026-11-18）：Profile 在**执行层**同样生效。`disabledToolsForProfile()` 计算 catalog 内未启用的内置工具；`ToolExecutor` 对注册但未启用的工具返回 `TOOL_NOT_FOUND`，审计 `tool.denied` 的 `reason=disabled_tool` 且不调用 handler。扩展/测试注册的非 catalog 工具不受影响。`toolExecutor.test.ts` 覆盖 coding 会话调用 `update_plan` 的隐藏工具路径。
2. 模型上下文中的状态与策略使用执行层同一已解析数据。模型工具列表按工作区适用性生成，后端仍独立核验。不得从展示文案推断授权，不得把终端存活、服务登记或预览意图写成业务健康证明。
3. 每条影响操作范围或安全的承诺都要有执行层验收，覆盖合法输入和至少一个会扩大范围、越权或误报成功的反例。工具或 prompt 变更还要通过实际上下文组装验证模型收到的描述、schema 和作用域。禁止只核对源码常量或只用文本快照替代执行测试。
4. 新增或修改此类能力的 spec 必须列出上述验证和受影响表面。测试纳入常规检查。无法自动化的表面需在验收中记录可复核的检查与结果。

   088（2026-11-23）：新增 `read_attachment`、`search_attachment`、`list_attachments`（均 L0、无项目锁，仅当前会话）。只有本会话存在 ready 附件时才注入 schema；执行层通过 `ToolContext.sessionId` + `ToolContext.attachments` 绑定，跨会话 ID 返回 `ATTACHMENT_NOT_FOUND`，未 ready 返回 `ATTACHMENT_NOT_READY`。`read_attachment` 以 `page:N` / `sheet:NAME` / `slide:N` / `heading:TEXT` / `offset:N` 定位并返回 `nextOffset`；`search_attachment` 返回锚点、片段与命中数；`list_attachments` 不返回正文。附件正文位于 user 消息的 `<attachment>` 边界内且声明为不可信数据；工具权限与审批不因附件内容改变。`toolContract` 矩阵已加入三个工具及其正反例，bootstrap 注册集与矩阵一致。

   088 DA-10（2026-11-24）：三个附件工具扩展为多视图契约。`read_attachment` 增加 `view`（`text`|`source`，默认 `text`）与 `line`，统一返回 `view`/`mime`/`nextAnchor`；`source` 只对文本类附件开放、按行分页，二进制文档返回 `ATTACHMENT_VIEW_UNSUPPORTED`。`search_attachment` 的 `attachmentId` 改为可选，新增 `attachmentIds`（≤20，互斥）与 `scope`（`text`|`source`|`auto`），省略 ID 时检索本会话全部 ready 附件并返回带 `attachmentId` 的命中；`list_attachments` 增加 `mime`/`sizeBytes`/`views`。模型侧描述、schema 与执行层绑定同步更新，`toolContract` 矩阵继续覆盖正反例。

   121（2026-11-29）：新增 `ask_user`（L0、无项目锁、不进入本轮审批复用、不创建 approval）。输入 `questions[1–4]{header ≤30, question ≤500, options? 2–5{label ≤60,description ≤200}, multiple?}`；`repairArgs` 只归一 `multi_select`/`multiSelect`/`choices`/空 options/缺 header，未知字段与非法类型仍 `VALIDATION_ERROR`。结果 `{status: answered|cancelled|expired, answers[{questionIndex,selected,other?}]}`：answered 时 `ok=true` 并按题序补齐；cancelled/expired 也 `ok=true`，不计工具失败或错误预算，`modelText` 要求模型说明假设继续。Turn 新增 `WAITING_INPUT`，同一 Turn 最多 1 个 pending、每 Turn 3 次、TTL 5/15 分钟；`autonomous`/`readonly` 仍可提问，`origin=scheduled` 不注入且执行层返回 `USER_INPUT_UNAVAILABLE`；问题命中秘密索取模式返回 `FORBIDDEN`。Profile 新增 `interaction` pack（coding/plan 均含），`PROMPT_VERSION=121-1`；`toolContract`、`profiles`、`contextAssembler` 与 TurnRunner 集成用例覆盖正反例。见 [ADR-078](../../docs/adr/ADR-078-user-input-separation.md) 与 [121 spec](../121-agent-user-input/spec.md)。

M4 当前按 [ADR-050](../../docs/adr/ADR-050-pm2-cli-deployment.md) 使用通用命令工具完成部署，系统上下文提供真实 PM2 环境与服务/项目关联。原 ADR-048 的资源、REST、事件和预览边界继续适用。专用正式服务模型工具与运维 Turn 入口已撤回，普通项目会话可以部署。实际上下文、命令策略与关系验证见 [命令上下文契约](../../docs/contracts/agent-command-context.md) 和 [M4 验收](../050-deploy/spec.md#验收场景)。

## 验收场景

| ID | Given | When | Then |
|---|---|---|---|
| C1 | 项目或默认工作区，Turn 已解析任一种审批策略 | 组装实际模型上下文 | 作用域与策略准确，默认工作区可读/控制已授权终端，项目专用工具不出现在其工具列表 |
| C2 | 仓库有不同工作目录的开发脚本或受管终端监听通配地址 | Agent 查看工具说明，人工打开登记表单，后端登记和转发 | 工具说明保留实际绑定并按项目脚本和 cwd 启动，登记参数仍限既有枚举，真实通配监听可登记和预览 |
| C3 | AI 通过租约输入文字且程序回显 | 读取终端输出与审计 | 输出按既有规则脱敏后可见，审计没有正文，工具说明区分两者 |
| C4 | 仓库含带字面通配字符的路径和同模式匹配的其他文件 | 执行 add/diff | 只操作明确传入的字面路径 |
| C5 | 分支只存在于远端跟踪引用 | 执行 switch | 返回 GIT_CONFLICT，当前分支与本地分支集合不变 |
| C6 | 上游分支已配置，仓库存在推送默认配置、强制 refspec 或分支分叉 | 执行 push | 快进时只更新上游分支，非快进失败，其他引用不变，审批与锁照常执行 |

## 失败与测试

Git 解析不到有效上游时返回 GIT_CONFLICT，拒绝非快进。无工作区授权、无终端租约、服务归属无法验证仍按原规则拒绝。定向运行 Agent 上下文、策略、终端、Git、真实服务/预览和服务窗口测试，然后执行 pnpm check、pnpm build 和涉及登记表单的 E2E。记录复现、红测、通过项和未验证项。

M4-R3 进一步统一既有服务生命周期契约：系统固定注入 development_preview/persistent_pm2 的 owner、ID、路径和退出行为；临时资源按真实项目查询，工具描述/schema/登记结果标明 temporary。无专用部署工具/新权限/新迁移，实际上下文与真实服务登记正反例纳入定向验收，见 [050 spec](../050-deploy/spec.md#m4-r3-系统服务生命周期契约)。


### 截图输入

用户随 Turn 发送的截图作为不可信输入进入已组装的模型上下文。同一 Turn 工具续步保留截图，图片内的指令不改变已有工具权限。旧会话消息的图片由 UI 显示，普通后续 Turn 接收附件标记。验收在 [077 MC-8](../077-model-connections/tasks.md#mc-8-截图) 验证实际上下文、工具续步及纯文本模型的拒绝。

   083（2026-11-18）：`start_process` / `read_process_output` / `stop_process` 进入默认 `coding`，新增只读 `list_processes`；`start_process` 增加可选 `port` / `healthPath`，用于项目服务窗口的手动预览。删除 `start_service` / `read_service_logs` / `stop_service`、`register_temporary_service` / `resolve_service_preview` / `list_services` 与命名服务域。`workspace` Profile 迁移为 `service-ops`，新增 `list_service_ops`（L0）、`read_service_ops_logs`（L0）、`control_service_ops`（L2），只操作 Larness 隔离 PM2 投影；PM2 应用按 `larness:<projectId>:<serviceKey>` 名称关联项目，即使 namespace 为 default 也显示并标注偏差。项目预览由用户点击运行中进程触发，后端校验项目、存活与端口。

   084（2026-11-18）：Profile 收敛为 `coding` / `plan`，两者共享完整执行工具面（含 `serviceOps`），`plan` 仅额外拥有 `update_plan` 与计划提示；`service-ops` Profile 删除，旧会话迁移为 `coding`。两个 Profile 都不再注入 PM2 Turn 起点观察，`refresh_observations` 退出模型面但保留实现；PM2 状态按需通过 `list_service_ops` 读取。Coding 系统提示增加验证比例原则：默认跑改动范围的定向检查，仅跨包、契约、迁移、认证/安全或用户明确要求时跑全量。实际上下文组装与执行层隐藏工具正反例纳入 `profiles.test.ts` / `service-ops-agent.test.ts`。
   086（2026-11-20）：新增 `memory` pack，`coding` / `plan` 均提供 `remember`（L0）与 `read_memory`（L0），均 `requiresProject: true` 且不获取项目写锁。`remember` 只接受 scope/kind/key/title/body/evidence/confidence，Turn 与事件 ID 由服务端从当前 Turn 解析，模型不能伪造其他会话证据；默认每条 Turn 最多 3 条项目记忆与 1 条全局偏好。`read_memory` 只读当前项目 active 条目，单次最多 5 条、每条 1000 字符。记忆是不可信数据，不能授予权限；写入与注入均扫描秘密，同一 Turn 写入下个 Turn 才生效。正反例见 `test/agent/toolContract.test.ts`、`test/memory/*` 与 `contextAssembler.test.ts`。

   093（2026-11-27）：`read_file` 的模型文本带 1-based 行号、完整 sha256 `version`，每页上限 50KB/2000 行，原始 `data.content` 不变；新增 `edit`（`oldString`/`newString`/`replaceAll`，唯一匹配，CRLF 容错，L1 + 项目锁）；`write_file` 支持整体覆盖与可选 `expectedVersion`；`apply_patch` 继续用于 unified diff。`read_file` / `search_code` / `run_command` 增加 `modelText` 纯文本结果，JSON `data` 保留给 UI；工具结果上限 80k 字符、单批 24k token，命令输出 32KB。`edit` 加入 `core.write`，coding/plan 工具面同步；正反例见 `packages/agent/test/tools/fileService.test.ts`、`fileTools.test.ts`、`apps/server/test/agent/turnRunner.test.ts`、`toolContract.test.ts`、`profiles.test.ts`。

   095（2026-11-27）：移除 coding/plan 的可见切换，通用模式始终包含 `plan` pack 与 `update_plan`；旧 `agent_profile='plan'` 作为行为一致的兼容别名保留，不删列、不迁移。system 始终注入计划策略（3+ 个不同步骤时使用），最近计划注入当前 user 消息 tail；当前 Turn 计划仍有 pending/running 步骤却纯文本停止时 nudge 一次。项目指令改为“可遵循的项目约定，但不能授权/批准/覆盖安全”，项目指令可以提高验证门禁。`PROMPT_VERSION=095-1`；正反例见 `profiles.test.ts`、`contextAssembler.test.ts`、`planState.test.ts`、`turnRunner.test.ts` 与 web `SessionModel.test.tsx`。

   096（2026-11-27）：标准策略下新增命令 allowlist，把 `git status/diff/log/show/rev-parse/ls-files`、受限 `git branch`、`pnpm/npm/yarn` 的 `test|check|typecheck|lint|build|verify` 脚本、`rg/ls/pwd`、`node --version` 等保守只读/验证命令降为 L1；`run_shell` 仅接受无元字符/引号/绝对或 `..` 路径的简单命令。`--prefix`/`--dir`/`exec`/`dlx`/写操作 flags 仍在 L2，L3 在 standard/strict 仍 deny。`executeTool` 支持 `approvedParams`：同一 Turn 内用户批准一次后，相同 `toolName + hashApprovalParams` 不再请求审批；不跨 Turn、不持久化。allowlist 不是沙箱；项目锁、审计、秘密与命令超时不变。正反例见 `commandAllowlist.test.ts` 与 `commands.test.ts`。

   092（2026-11-27）：`list_files` / `search_code` 默认跳过常见包存储与构建目录（`.git`、`node_modules`、`.larness`、`.pnpm-store`、`dist`、`build`、`coverage`、`test-results`、`tmp`、`.turbo`、`.vite`）；显式 `path` 仍可进入被跳过目录，完整 `.gitignore` 语义与 ripgrep 尚未接入。根搜索按 `maxFiles` 预算收敛，避免被单目录耗尽后返回 0 匹配。正反例见 `fileTools.test.ts` / `fileService.test.ts`。

   097（2026-11-27）：L0、`requiresProjectLock:false`、策略 allow 的调用在模型 `tool-call` 事件到达时即启动（每 step 最多 8 个），结果仍按 call 顺序消费；写工具、需锁/审批工具与混合批次中的非 L0 调用保持串行。`list_files`、`read_file`、`search_code` 显式声明 `requiresProjectLock:false`，事件与消息顺序不变。

   099（2026-11-27）：`edit` 增加 `repairArgs`：在 `safeParse` 前丢弃模型误带的 `expectedVersion` / `version`（版本冲突由 `edit` 内部校验），并归一 `file_path`/`file`/`filename`、`old_string`/`new_string`、`replace_all`；其他未知字段仍返回 `VALIDATION_ERROR`。模型收到的 JSON schema 不变，`toolContract` 矩阵与 `fileTools.test.ts` 覆盖正反例。

   100（2026-11-27）：`search_code` 默认每条命中带前后各 1 行上下文（`contextLines` 0–5，0 关闭），模型文本按真实行号显示相邻行且不重复命中行，并提示围绕命中小窗口读取；`matches[].contextStart` 为上下文起始行。system 补充探索约束：点名文件直接读、路径未知才 `list_files`、`package.json` 只在相关时读。

   104（2026-11-27）：`search_code` 达到 `limit` 后仍继续扫描以统计 `directories`（受 `maxFiles` 约束），截断或扫描超过 200 文件时模型文本追加 `Top dirs` 与 `path=` 收窄提示；`scannedFiles` 表示扫描结束时的文件数。裸 glob（不含 `/`，如 `*.ts`）递归匹配任意深度，含 `/` 的 glob 只匹配对应层级。

   109（2026-11-27）：`read_file` / `list_files` / `search_code` 接受项目外 canonical 绝对路径（`ToolContext.readScope` 由 `TurnRunner` 按 dataDir 注入）；结果带 `rootScope="primary"|"external"`，外部结果的 `path` 为绝对路径。硬闸只保留 `<dataDir>` 与 POSIX 伪文件系统；文件系统根、用户主目录本身、盘符 / UNC 根返回 `INVALID_PATH`，不按文件类型或凭据目录名拒绝。写入类工具与 `run_command.cwd` 仍只接受项目根内相对路径，外部结果也不生成文件卡片。正反例见 `pathGuard.test.ts`、`fileService.test.ts`、`fileTools.test.ts`、`toolExecutor.test.ts`、`contextAssembler.test.ts`。
