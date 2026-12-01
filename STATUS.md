# STATUS

> 最后更新：2026-12-01
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-11.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

当前没有进行中任务。下一个切片由真实使用问题驱动，在 [路线图](specs/ROADMAP.md) 选 `todo` 且依赖已 `done` 的最小任务。

## 阻塞与待确认

- **实机验收证据边界（082/083）**：082 已按限定范围验收通过，但真实 Provider A/B、Windows 实机与 083 用户现有 PM2/旧命令数据未在本次环境复跑；不得据此声称这些场景已验证。
- **真实 Provider 缓存基线（Q-084，已按降级关闭）**：070/071/089 无真实命中率数据，发布结论只覆盖合成与 Mock 验证；命中率仍只观测、不设门槛（Q-032）。
- **M5-F2 Ubuntu 实机验证**：Ubuntu 22.04 / 24.04 尚未实机验证；完成后由 M5-F3 更新支持矩阵，未验证前不标支持。
- **TR-3 恢复入口视觉**：已实现，待用户确认。
- **TR-4 删除粒度**：默认保留 `sessions` 行，`deleteSessions=true` 才连会话行一起删；`maxBytes` 仅入配置、未强制淘汰。待用户复核。
- **`test:e2e:prod` 套件过期（Q-096）**：真实 Server + Chromium 20 项中 8 项失败，全部是 `e2e-auth` 仍在断言已移除 / 已改名的 UI（Agent Profile 切换、设置与模型、Toast `position: fixed`）。未修改或放宽断言；重写前不把 prod E2E 作为发布门禁。
- **116 / 117 / 118 / 119 泳道图与历史行观感**：已实现并通过结构与几何测试（含展开区轨道上下相接、行高 24–48px），但未做像素级 / 截图比对，深浅色、280px 窄侧栏、多分支宽度与「单 ref 胶囊 + 合并图标」的实际观感待目视验收（Q-103 / Q-105 / Q-106）。
- **120 文件树工具行观感与过期 E2E（Q-108）**：作用域标签、32px 高度与 8px 毛玻璃圆角已由结构 / 几何断言覆盖，但未做像素级比对，深浅色、280px 窄侧栏、长中文项目名与超长路径待目视验收。`e2e-auth/files.spec.ts` 仍被 114 / 115 的过期断言挡在第 71 行（非仓库项目不应有 `tablist`），工具行宽度断言未纳入本切片；修好前不能把该 spec 当作工具行回归证据。
- **122 / 123 / 124 终态提示观感待复核**：按切片归属终态提示（122）、「中断统一为错误 + 重试、下线继续入口」（123）与「左侧淡色小卡片」（124）已实现并通过组件与整仓门禁；旧提示选择「隐藏」而非折叠，checkpoint 切片重试发送 checkpoint，中断 / 停止为中性 `bg-surface-3`、失败为 `bg-danger/[0.045]`，均未做像素级比对与深浅色 / 窄屏目视验收。待用户实机复核观感与重试语义。Q-110 / Q-111 / Q-112 见 [遗留问题](docs/open-questions.md)。
- **125 写屏障结算的未验证面（Q-113 / Q-114）**：死 / 活进程场景由真实子进程 fixture 与 `startServer` 重启覆盖，但未在 Windows 实机复测 leader 退出与孤儿子进程行为，也未做真实服务异常退出后的手工复现；Web 侧 `RESOURCE_LOCKED` 仍只显示通用文案，未提示 `larness unlock`。见 [遗留问题](docs/open-questions.md)。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-01 | 125 写屏障结算与 `larness unlock`（125-1～125-5） | 用户报告「启动或者重启清空锁」。把写屏障定义为未终态 `resource_operations` + 未 tombstone 的 `resource_locks`，在监听前只结算能证明无主的屏障：非文件 / 非进程类操作、`PREPARED` 且无进程身份、有身份但 PID 与 pgid 都不存在（Windows 只判 leader）、无保留操作引用且 owner Turn 非活跃的锁；`ps` 探测失败按不可证明处理，`file.save` / `file.action` 启动时永不自动清理。不能证明的项逐条 warn 并经 `larness start` / `status`（`Locks` 行 + 可选 `resourceBarriers`）/ `doctor` 暴露原因码。新增 `larness unlock`：默认只读预览，`--force` 要求实例已停止，存活 PID 默认跳过、`--allow-live` 才清；不杀进程、不删行、不迁移、不动 PM2 与实例锁，释放仍校验 fencing。无新增 REST / WS / IPC 方法与数据库迁移。`pnpm check` 退出码 0（biome 857 文件；server 202 文件 / 1138 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build` 通过、`pnpm test:e2e` 26/26；新增 41 项用例。未验证：Windows 实机 leader 口径（Q-113）与 Web 提示（Q-114） | [125](specs/125-lock-settlement/tasks.md) |
| 2026-11-30 | 124 终态提示改为左侧淡色小卡片（124-1～124-3） | 123 的描边错误卡片被用户判为仍与时间线割裂。三轮实机反馈后收敛：新增 `SettleNotice.tsx`，终态提示改为左对齐 `w-fit` 小卡片（`rounded-lg`、无边框、无阴影、无图标、`sm:max-w-[22rem]`），重试是句中 `text-accent` 行内动作，只有带错误码的失败才占第二行（`CODE · detail`）；语气上仅 `turn.failed` 与 `turnId` 缺失的客户端错误用 `bg-danger/[0.045]`，`turn.interrupted` / `turn.cancelled` 改用中性 `bg-surface-3`；`eventReducer` 的 `turn.interrupted` 只存原因「服务重启或退出」，「上次执行被中断」由视图拼接。只改 Web 渲染层，切片归属、重试按切片发送输入、无继续入口与服务端接口保留全部不变；无接口 / 事件 / 数据库变更。`Timeline` 31/31、`TimelineContinuation` 11/11、`eventReducer` 18/18、web 63 文件 / 401 项；`pnpm check` 退出码 0（biome 850 文件；server 198 文件 / 1097 通过 / 15 跳过）、`pnpm build` 通过、`pnpm test:e2e` 26/26。未新增 E2E、未做像素级比对，观感待用户实机复核（Q-112） | [124](specs/124-settled-notice-card/tasks.md) |
| 2026-11-30 | 123 中断 Turn 统一为错误与重试（123-1～123-3） | 用户按真实路径遇到「继续失败：this turn has no recoverable progress to carry over」：`/resume` 依赖从事件重建的可恢复事实，服务重启打断在飞行中的工具、或刚继续出来的 checkpoint Turn 再次被停时事实为空，服务端 409 透传英文原文。经用户确认改为「移除 UI 入口、保留 API」：删除「继续这个任务」与二次确认，`visibleErrors` 不再隐藏最新切片的 `interrupted_<turnId>`，中断 / 失败 / 手动停止统一渲染为 `role="alert"` 错误卡片（`rounded-xl border-danger/30`、13px 图标、`Button size="sm"` 重试），重试仍按切片发送输入（checkpoint 切片发 checkpoint）。`turn.interrupted` 文案改为「上次执行被中断（服务重启或退出）。」；删除 `timelineStore.resumeTurn`，保留 `workspaceApi.resumeTurn`、`POST /api/turns/:id/resume`、`turn.resumed` 与 `resumed_from_turn_id`。只改 Web 渲染层，无接口 / 事件 / 数据库 / 恢复语义变更。新增 2 项中断用例与 1 项 reducer 用例先红后绿；`Timeline` 31/31、`TimelineContinuation` 11/11、web 63 文件 / 401 项；`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过）、`pnpm build` 通过、`pnpm test:e2e` 26/26。未新增 E2E、未做像素级比对，观感待用户复核。卡片视觉已由 124 取代 | [123](specs/123-interrupted-as-error/tasks.md) |
| 2026-11-30 | 122 继续后的终态提示与重试语义（122-1～122-3） | 用户复现：继续中断任务后旧「执行已中断」未隐藏，再次停止出现两条错误；两个重试都重发整组最初任务文本。改为按 turn 切片归属终态提示：组内只渲染最新切片的终态项，被继续取代的旧切片带 `turnId` error 隐藏，无 `turnId` 的客户端错误保留；最新切片 interrupted 仍由「继续这个任务」条承担说明。重试按 error 的 `turnId` 取该切片输入，checkpoint 切片重试 checkpoint；继续仍只走 `resumeTurn`。只改 `Timeline.tsx` 与组件测试，无接口 / 事件 / 数据库 / 恢复语义变更。新增 4 项组件用例先红（旧提示仍渲染、两个重试、发送首切片文本）后绿；`TimelineContinuation` 10/10、`Timeline` 32/32；`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build` 通过、`pnpm test:e2e` 26/26。未新增 E2E、未做像素级比对；隐藏旧提示与 checkpoint 重试语义待用户复核 | [122](specs/122-turn-slice-notices/tasks.md) |
| 2026-11-30 | 121 Agent 询问用户与结构化回答（121-1～121-4） | 参考 opencode v2.4.2 / Claude Code 把「问答」与「审批」分开：L0 `ask_user`（1–4 问、0 或 2–5 选项、`multiple`、自动附加「其他」）+ 新表 `input_requests` + `input.requested` / `input.resolved` + `GET\|POST /api/input-requests/:id`；Turn 新增 `WAITING_INPUT`，回答作为工具结果原地继续，跳过 / 超时返回 `ok=true + status` 且不计错误预算；TTL 5 分钟（上限 15 分钟）、每 Turn 最多 3 次、同 Turn 最多 1 个 pending。`autonomous` / `readonly` 仍可提问但不授予任何权限，`origin=scheduled` 在上下文与执行层双重排除，问题命中秘密索取模式时拒绝，问答正文不进日志与审计。UI 为输入框上方浮动卡片：多问题 `下一个` / `上一个` 逐步作答、最后一步才 `提交`，支持标签跳转、其他自由输入、跳过二次确认、计时、数字键 / 方向键 / Space / Cmd+Enter；时间线已结算记录按计划同款渲染为 `问答` 填充卡片（头部「问答」+ `2/2` + 状态，每题问 / 答两行常显）。`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 397 项）、`pnpm build` 通过、`pnpm test:e2e` 26/26。未新增 `ask_user` 专用 E2E、未做窄屏 sheet 与像素级比对、未做真实 Provider 端到端 | [121](specs/121-agent-user-input/tasks.md) |
| 2026-11-29 | 120 文件树工具行作用域标签与毛玻璃圆角（FH-1～FH-4） | 用户附截图反馈文件树工具行「左上角有点空」。340px 侧栏里左侧约 179px 为空，改为铺满工具行 + 左侧作用域标签：未选中显示项目名 / 会话标题 / 默认工作区，选中显示 `shortenPath` 后的路径尾部（上限 28 字符、`…/` 前缀、`title` 给完整值），标签为非交互文本、不进 Tab 顺序；高度 36 → 32px、`scroll-pt-11` → `scroll-pt-10`；删除与行菜单重复的「复制相对路径」。随后按用户追加要求把毛玻璃改为 8px 圆角，并把 `::before` 的 `inset` 左右归零——原左溢 12px 会被滚动容器裁成直边；只保留底部渐隐。Demo 模式补同样的工具行。只改前端渲染与样式，无接口 / 数据库 / 持久化变更。`pathLabel` 6 项、组件 7 项（新增 2 项先红）；Demo E2E 19/19（标签、32px、四角 ≥ 6px、`left: 0px`）；`pnpm check` 退出码 0（biome 837 文件；server 195 文件 / 1083 通过 / 15 跳过；web 61 文件 / 385 项）、`pnpm build` 通过。`e2e-auth/files.spec.ts` 的工具行断言因该 spec 仍被 114 / 115 过期断言挡住而撤出（Q-108）。未做像素级比对，观感待人工确认 | [120](specs/120-file-tree-scope-header/tasks.md) |
| 2026-11-29 | 119 历史行信息密度重排（HD-1～HD-4） | 117 / 118 之后用户反馈历史列表「很拥挤」。按 340px 侧栏实测，第一行要在 268px 内放标题、2 个 ref 胶囊、`+N` 与合并徽标，标题只剩约 96px。采用方案 A：ref 默认只显示 1 个（最宽 88px，`HEAD -> …` 优先，其余纯文本 `+N` 带 `title` / `sr-only`），合并标记改为标题前 10px 图标（`title="合并提交"`、图标 `aria-hidden`），标题提级 `text-ink` 并带完整 `title`，元信息改为 `hash · 作者` + 右对齐 `tabular-nums` 时间（9.5 → 10.5px），展开行 `bg-accent-soft` + 左缘 2px 色条，箭头 10px、`gap-1`、文件行偏移 30 → 24px。只改前端渲染，无接口 / 数据库 / 持久化变更。组件 13/13、纯函数 7/7；`pnpm build`、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过（合并图标按 `data-testid`、行高与轨道几何保留）。`pnpm check` 退出码 0（biome 835 文件；server 195 文件 / 1083 通过 / 15 跳过；web 全绿）；更早一次全量里 server `m2-poc` 原生 watcher 用例超时，单文件复跑 4/4 通过，属既有脆用例。试版转正，未单独记录红状态。待人类验收 | [119](specs/119-history-row-density/tasks.md) |
| 2026-11-29 | 118 展开提交时泳道线连续（EL-1～EL-4） | 117 之后用户附截图反馈「展开修改列表后，连线会断掉」。展开区左侧新增绝对定位泳道轨道 `GitGraphRail`：列 = 该行 `through ∪ outgoing`（仍在向下延续的列），宽度与横坐标同图单元格（`left-1.5`），`pointer-events-none` 且不参与布局，文件行 `indent` 保持 117 的 `lanes × 10 + 30`；没有延续列（如根提交）时仍渲染同宽空轨道；收起即移除。只改前端渲染，无接口 / 数据库 / 持久化变更。组件 3 项先红后 13/13；认证 E2E 先红（轨道数 0）后通过，断言轨道 2 列、横坐标差 < 1.5px、上下边界相接。`pnpm check` 退出码 0（biome 835 文件；server 195 文件 / 1083 通过 / 15 跳过；web 60 文件 / 377 项）、`pnpm build`、`pnpm test:e2e` 26/26。未做像素级比对；同文件另一条认证用例仍属 Q-096。待人类验收 | [118](specs/118-expanded-row-lanes/tasks.md) |
| 2026-11-28 | 117 历史列表行布局（HR-1～HR-4） | 116 的图单元格 `<svg viewBox="0 0 10 100" class="h-full">` 在 auto 高度父级下退回固有宽高比，把每行从 41.7px 撑到 110px、圆点落到标题下方。改为 SVG 绝对定位不参与行高；行按钮去掉纵向内边距，两行文本放内容列，图单元格 `self-stretch` 铺满整行。行内改为标题优先：第一行标题 + 最多 2 个 ref 胶囊（最宽 72px，过滤 `<remote>/HEAD`，超出折叠 `+N` 并带 `title` / `sr-only` 说明），第二行 hash / 作者 / 合并 / 右对齐时间；合并标记从第一行移走；文件行按泳道宽度缩进。新增 `historyRefs` 纯函数与 7 项单测，列表组件 10 项，认证 E2E 增加行高 24–48px 与圆点居中、相邻行相接断言。`pnpm check` 退出码 0（biome 835 文件；web 60 文件 / 374 项；server 195 文件 / 1083 通过 / 15 跳过）、`pnpm build`、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过（实测行高 41.7px）。只改前端渲染，无接口 / 数据库 / 持久化变更。待人类验收 | [117](specs/117-history-row-layout/tasks.md) |
| 2026-11-28 | 116 Git 历史泳道图（GG-1～GG-4） | 历史列表每行左侧增加装饰性泳道图：圆点、贯穿竖线、合流与分叉曲线。布局是前端纯函数 `layoutGitGraph`，输入只有 113 已返回的 `parents` 与 `--topo-order` 顺序，不改服务端、不加依赖、不加接口；列可复用（宽度由同时活跃分支数决定），已渲染行的列号与边在加载更多后不变（对每个前缀有单测），非拓扑序 / 已渲染父提交跳过以免悬空线。图 `aria-hidden`、不改变行可访问名与交互；颜色按列号循环 `accent` / `warning` / `success` / `ink-3`，仅表示列、不含状态含义，无新增 token。`pnpm check` 退出码 0（biome 833 文件；web 59 文件 / 365 项；server 195 文件 / 1083 通过 / 15 跳过）、`pnpm build`、`pnpm test:e2e` 26/26；认证 E2E 历史用例通过（4 行图、2 列、merge 行 2 条出边，并用 `boundingBox` 校验圆点居中与相邻行无缝隙），同文件既有 Toast 断言仍属 Q-096。无截图 / 像素比对 | [116](specs/116-git-lane-graph/tasks.md) |

> 更早的收口记录（含 114、113、112、111 与同日其余 K-5、K-4、MC-* 与 FR-* 任务）见 [历史状态日志](docs/log/2026-11.md)，按原文顺序保留。

## 环境与验证基线

原记录（2026-11-11）为「本机没有独立 `node`，`node` 由 Electron 内置的 v24.21.0（ABI 149）充当」，完整 server 套件稳定为 **73 个失败 / 19 个文件**（部署、命令、脚本、终端、预览、服务等需要真实 `node` 子进程或 PTY 的用例）。

**该基线已作废（2026-11-16 修订）**：在装有独立 `node`（v24.19.0 / pnpm 10.34.9）的环境串行复跑，server 151 个文件全部执行，仅 1 处 `git/manager` 用例超时（单独复跑 15 秒通过，属既有脆用例），无环境性失败；`apps/web` 246 项、6 个包 `tsc --noEmit`、`biome ci` 全通过。**今后同类失败按真实回归排查，不再视为常态。**

## 基准与验证策略

- **2026-11-27 基准阶段收口**：6 个 fixture ×3 轮、Larness/opencode 各 18 次运行，双方 18/18 verify=0；Larness steps/toolCalls 38/55 vs 37/57，prompt tokens 202,232 vs 416,106，总耗时 106.9s vs 114.2s。结论是“这套合成任务的完成度/工具执行/速度已接近 opencode”，不宣称所有真实项目体验等同。
- **不再新增合成 benchmark 切片**，也不再做 108（外部仓库多轮）；保留 `pnpm bench:agent` / `pnpm bench:rounds` 作为回归工具，仅在有具体问题或改动需要验证时使用。
- 真实仓库仍有单轮差距（104 最佳 12 步/17 调用/248,490 input/53.5s vs opencode 8/10/157,152/43.1s），但继续扩基准的收益已低于真实使用反馈；后续由真实项目中的具体痛点驱动（如 formatter/LSP、读取范围、恢复），不再为体感造任务。

## 交付基线

- 当前 npm `latest` 为 `0.5.0`（2026-11-28，tag `v0.5.0` 已推送）；0.4.0 全局安装缺文档解析运行时依赖（`mammoth` 等）的问题已在 0.4.1 修复。`0.5.1` 准备中：修复无效 `run_command` 参数（如只给 `cmd`）导致命令展示层抛 `ZodError`、整个 Turn 以 `INTERNAL` 失败的问题；本机 `pnpm check`（Server 1072 + 15 跳过）/ `pnpm build` / `platform-smoke` / `verify-npm-pack --install` 与空数据目录实际启动均通过，待发布。
- 迁移至 `0039`（schemaVersion 39，121 `input_requests`）。

## 维护记录（已收口）

- **依赖维护**：DEPS-1～DEPS-7 于 2026-11-09 完成（工具链升级、16 个直接依赖、pnpm 固定 10.34.9、Node 22 / 24 双线验证）。明细见归档。
- **文档整理**：DOCS-1～DOCS-4 于 2026-11-08～09 完成（规格导航、Node 支持口径、文档对齐、npm 更新安全）。明细见归档。

> 2026-11-28 的规格与文档对齐复核（070/071 状态、ROADMAP 漏登任务与门禁文案、091 索引、ADR 索引与实施状态、`architecture/overview.md` 工具表、`051` 契约条目、`data-model.md` 0037、`known-limitations.md` 图片输入、`m2-resources.md` / `services-preview.md` 修订段、README 终端描述、文档相对链接）只改文档，不新增任务 ID，明细见 [历史状态日志](docs/log/2026-11.md)。

## 里程碑

| 阶段 | 名称 | 状态 | 说明 |
|---|---|---|---|
| S0 | 视觉 Demo | `done` | G-S0 通过（2026-11-01）；`D0-1`–`D0-9` 完成 |
| M0 | 工程底座与可信启动 | `done` | 2026-11-01 G0 通过（macOS 范围）；M0-1 ~ M0-9 完成 |
| M1 | 项目、会话与最小 Agent | `done` | G1 通过（2026-11-01 人类验收）；M1-1 ~ M1-15 完成 |
| M2 | 开发资源与窗口层 | `done` | G2 于 2026-11-05 通过人类统一验收（macOS 范围） |
| M3 | 开发服务与隔离预览 | `done` | G3 人类验收通过（2026-11-05）；M3-0～M3-6 完成 |
| M4 | 持久运行与版本发布 | `done` | 2026-11-07 用户验收 G4 与 M4-R0～R4，见 [M4 收尾](specs/050-deploy/closure.md) |
| M5 | 多模型、自动化与更新 | `done` | M5-1a–e / M5-2 / M5-3 / M5-4 / M5-5 `done`；G5 条件通过（2026-11-08） |
| M6 | 运行时效率与 Turn 恢复 | `done` | 070（HX）与 071（TR）于 2026-11-12 收口；HX-12b 于 2026-11-18 按用户决定废弃 |
| 切片 | 068 / 072 / 073 / 074 / 076 / 077 / 078 / 081 / 082 / 083 / 084 / 088 / 089 / 090 / 091 / 092 / 093 / 094 / 095 / 096 / 097 / 098 / 099 / 100 / 101 / 102 / 104 / 107 / 109 / 110 / 111 / 112 / 125 | `done` | UI 修复、错误预算、上下文预算、成果呈现、文件浏览、模型连接、Git 工作流、Agent 内核、项目服务与 service-ops、Profile 收敛与用量、文档与图片附件、前缀缓存、Provider 重试、工具结果回放、搜索忽略、工具面、操作日志、单一模式、命令审批、流式读取、基准系列、项目外读取、审批默认、停止呈现、服务生命周期命令、写屏障结算与 `larness unlock`；103 / 105 / 106 为 `dropped`（实机回退，代码已撤销） |
