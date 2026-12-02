# STATUS

> 最后更新：2026-12-02
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-11.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

当前没有进行中任务。下一个切片由真实使用问题驱动，在 [路线图](specs/ROADMAP.md) 选 `todo` 且依赖已 `done` 的最小任务。

## 阻塞与待确认

- **127 计划提醒阈值（Q-039）**：提醒频率是行为指标，功能断言只能覆盖「是否注入、何时复位」，覆盖不了「模型是否因此更勤更新」。本轮未跑真实 Provider；恢复 6 次阈值后的 `plan.updated` 密度与 token 增量待真实长任务复核。
- **实机验收证据边界（082/083）**：082 已按限定范围验收通过，但真实 Provider A/B、Windows 实机与 083 用户现有 PM2/旧命令数据未在本次环境复跑；不得据此声称这些场景已验证。
- **真实 Provider 缓存基线（Q-084，已按降级关闭）**：070/071/089 无真实命中率数据，发布结论只覆盖合成与 Mock 验证；命中率仍只观测、不设门槛（Q-032）。
- **M5-F2 Ubuntu 实机验证**：Ubuntu 22.04 / 24.04 尚未实机验证；完成后由 M5-F3 更新支持矩阵，未验证前不标支持。
- **TR-3 恢复入口视觉**：已实现，待用户确认。
- **TR-4 删除粒度**：默认保留 `sessions` 行，`deleteSessions=true` 才连会话行一起删；`maxBytes` 仅入配置、未强制淘汰。待用户复核。
- **116 / 117 / 118 / 119 泳道图与历史行观感**：已实现并通过结构与几何测试（含展开区轨道上下相接、行高 24–48px），但未做像素级 / 截图比对，深浅色、280px 窄侧栏、多分支宽度与「单 ref 胶囊 + 合并图标」的实际观感待目视验收（Q-103 / Q-105 / Q-106）。
- **120 文件树工具行观感**：作用域标签、32px 高度与 8px 毛玻璃圆角已由结构 / 几何断言覆盖（`e2e-auth/files.spec.ts` 的铺满宽度断言已随 126 恢复），但未做像素级比对，深浅色、280px 窄侧栏、长中文项目名与超长路径待目视验收。
- **122 / 123 / 124 终态提示观感待复核**：按切片归属终态提示（122）、「中断统一为错误 + 重试、下线继续入口」（123）与「左侧淡色小卡片」（124）已实现并通过组件与整仓门禁；旧提示选择「隐藏」而非折叠，checkpoint 切片重试发送 checkpoint，中断 / 停止为中性 `bg-surface-3`、失败为 `bg-danger/[0.045]`，均未做像素级比对与深浅色 / 窄屏目视验收。待用户实机复核观感与重试语义。Q-110 / Q-111 / Q-112 见 [遗留问题](docs/open-questions.md)。
- **125 写屏障结算的未验证面（Q-113 / Q-114）**：死 / 活进程场景由真实子进程 fixture 与 `startServer` 重启覆盖，但未在 Windows 实机复测 leader 退出与孤儿子进程行为，也未做真实服务异常退出后的手工复现；Web 侧 `RESOURCE_LOCKED` 仍只显示通用文案，未提示 `larness unlock`。见 [遗留问题](docs/open-questions.md)。
- **128 文件树空白取消选中**：组件与 E2E 已覆盖空白清除、行 / 工具行保留；未做像素级比对，未跑完整 auth 21 项与 `test:e2e:prod`，空白区手感待用户实机复核。
- **129 文件上传下载（Q-115）**：原字节接口、传输窗口与拖拽 / 粘贴由服务端 3 项、web 15 项与 auth files 2 项 E2E 覆盖；未跑完整 auth 21 项与 `test:e2e:prod`，未在 Windows / Ubuntu 复测，25 MiB / 64 MiB 真实大文件、浏览器保存对话框与中文文件名待实机复核；目录打包下载与断点续传不在本轮。
- **131 传输计数观感与进行中口径**：总数 / 进行中两套计数由组件 5 项与 auth 22 项覆盖，但 E2E 每步都 await 到落盘，进行中数字恒为 0，真实慢速上传时的刷新频率未单独验证；`ink-2` 总数字与 `accent` 箭头在深浅色、280px 窄侧栏下的对比度未做像素级比对，待实机确认。
- **132 传输摘要视觉与分隔线（Q-116）**：图标同族、状态色、需处理徽标与 12px 内缩分隔线由组件 8 项与 auth `files.spec.ts` 的几何断言覆盖；聚合进度轨按方案未做，`ink-3/50` 零值在浅色主题的对比度、280px 窄侧栏下的观感未做像素级比对，待实机确认。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-02 | 132 传输摘要视觉重做与分隔线统一（TV-1～TV-4） | 131 之后的真实使用反馈两点：底部三个图标观感不佳，且文件分段的底部分隔线封闭、「更改」分段内缩。按确认的方案 B 重做 `TransferStatusBar`：`ArrowUpDown`（总数）+ `ArrowUp` / `ArrowDown`（方向）替换 `List` 与带基线的箭头，统一 12px / 1.7；颜色改为表示状态（方向有 `queued ∪ running` 才 `accent`，为 0 降到 `ink-3/50` 并保留占位，失败 / 待确认追加 `danger` 徽标），左侧总数 + 1px 分隔 + 右侧方向计数分区，hover 末尾淡入 `ChevronRight`，数字 11px / `font-medium` / `tabular-nums` / `min-w-[1.5ch]`；分隔线以「更改」为准改为 `mx-3 mb-3 border-t border-line px-1`（左右各 12px、距底边 12px），不再与 1px 拖手和底边形成封闭拐角。`aria-label`、`data-testid` 与点击行为不变，无接口 / 事件 / 数据库 / 持久化变更。红：组件 6 passed / 2 failed（缺 `transfer-*-count-group` 与 `transfer-issue-count`），E2E 几何断言实测 `0`。组件 8/8、web 66 文件 / 421 项、auth `files.spec.ts` 2/2（端口 5178 / 3218 / 3219、5180 / 3220 / 3221、5182 / 3222 / 3223 各跑一次，最后一次 24.4s；中途一次同文件运行在摘要可见性断言失败、未改断言复跑通过，按脆用例记录）、Demo E2E 26/26、`pnpm check` 退出码 0（biome 868 文件；server 203 文件 / 1154 通过 / 15 跳过）、`pnpm build` 通过。未跑完整 auth 22 项 / `test:e2e:prod` / Windows / Ubuntu，聚合进度轨未做，观感待实机确认（Q-116） | [132](specs/132-transfer-footer-visuals/tasks.md) |
| 2026-12-02 | 131 传输摘要区分总数与进行中（TC-1～TC-3） | 130 的真实使用反馈：箭头数字改为「进行中」口径，另在最左加一个记录总数（`List` 图标、`ink-2` 中性色，与 `accent` 箭头区分）。`TransferStatusBar` 计算 `total = transfers.length`、`active = queued ∪ running`，完成 / 失败 / 待确认只计入总数；`aria-label` 改为「共 N 项，上传 A，下载 B」，`清除已完成` 后总数随之减少，记录清空时整条摘要不渲染。只改派生计数与渲染，无接口 / 事件 / 数据库 / 持久化变更。红：组件 3 项先失败（缺 `transfer-total-count`、上传计数仍含已完成与失败）。`TransferWindow.test.tsx` 5/5；完整 auth 22/22（3.1m，端口 5176 / 3216 / 3217，`files.spec.ts` 计数断言改为下载后 `1/0/0`、冲突后 `3/0/0`、末尾 `8/0/0`；进行中数字在 E2E 中恒为 0，该口径只由组件用例覆盖）；Demo E2E 26/26；`pnpm check` 退出码 0（biome 868 文件；web 66 文件 / 418 项；shared 8 文件 / 80 项；server 203 文件 / 1154 通过 / 15 跳过；首轮全量在 server 有 1 项失败且未捕获用例名，单包复跑 1154/1154 与二次全量均通过，按既有脆用例记录）；`pnpm build` 通过。顺手修掉 `specs/ROADMAP.md` 末尾上一轮遗留的 `*** End Patch` 残行。未跑 `test:e2e:prod` / Windows / Ubuntu，`ink-2` 与 `accent` 的观感待实机确认 | [131](specs/131-transfer-counts/tasks.md) |
| 2026-12-02 | 130 传输粘贴落点与底部摘要收敛（TF-1～TF-3） | 129 的真实使用反馈两点。① 粘贴：`useFilePaste` 改为在文档级记录最后一次 `pointerdown` 是否落在 `[data-file-tree-scroll]`，接管条件从「焦点在面板内」放宽为「最后一次按下或焦点在面板内」，仍排除输入框 / 编辑器与面板外按下；无选中时目标即 `.`，点空白清除选中后可直接 `⌘V` 上传到根目录。② 底部摘要：`TransferStatusBar` 只渲染上传总数与下载总数（`⬆ n ⬇ n`），移除百分比、进行中 / 失败 / 待确认徽标与「详情」文案，`aria-label` 带两个总数；点击仍打开传输窗口，进行中 / 失败仍在悬浮栏「传输」入口显示。拖拽、覆盖确认、窗口与内存记录语义不变，无接口 / 数据库变更。红：TransferWindow 新增 1 项、FileTreePanel 新增 1 项先失败。组件 `FileTreePanel` 10/10、`TransferWindow` 3/3；auth `files.spec.ts` 2/2（23.8s，追加「空白点击 → 粘贴 rooted.txt 落在根」与摘要总数断言；首轮全量 22 项 21 通过，唯一失败是原用例 `x=12,y=200` 点到行导致选中未清，改点面板底部内边距后通过）；Demo E2E 26/26；`pnpm check` 退出码 0（biome 868 文件；web 66 文件 / 416 项；server 203 文件 / 1154 通过 / 15 跳过）；`pnpm build` 通过。未在修正后复跑完整 auth 21 项 / `test:e2e:prod`，未做 Windows、Ubuntu 与真实剪贴板实机验证 | [130](specs/130-transfer-paste-footer/tasks.md) |
| 2026-12-02 | 129 文件上传下载与传输面板（FT-1～FT-5） | 用户要求文件夹右键上传、文件右键下载、`⌘V` 与拖拽上传（拖到目录 = 该目录、拖到空白 = 根），文件栏下方显示传输摘要并可打开最小化到 dock 的红绿灯窗口。新增原字节 `GET|PUT /api/files/raw`（下载 64 MiB / 上传 25 MiB，`Idempotency-Key` + 可选 `If-Match`，写锁 / `file.upload` 操作 / 审计 / `file.changed`），二进制与 UTF-8 文本分开；目标已存在返回 `CONFLICT` 并在传输窗口显式「覆盖」，确认前不写盘。Web 新增内存传输 store（同工作区串行、XHR 进度、冲突 / 取消 / 重试）、文件分段底部摘要、`transfers` 窗口（无 Tab 栏、黄色进 dock、红色只隐藏、不进入布局持久化）与 dock 常驻入口；菜单、粘贴与拖拽按行 / 选中解析目标目录。目录打包下载不做。服务端 12/12（新增 3 项）、web 传输 store 6/6 + 目标解析 3/3 + 面板 9/9、auth files E2E 2/2（连跑 3 次）、demo E2E 26/26、`pnpm check` 退出码 0（biome 867 文件；server 208 文件 / 1154 通过 / 15 跳过；web 65 文件 / 412 项）、`pnpm build` 通过。未跑完整 auth 21 项 / prod E2E / Windows 实机，Q-115 待实机复核 | [129](specs/129-file-transfers/tasks.md) |
| 2026-12-02 | 128 文件树点击空白取消选中（FD-1～FD-3） | 用户要求右侧文件树选中一项后点空白取消。新增 `useDeselectOnBlank`：在 `[data-file-tree-scroll]` 上监听 click，排除行、工具行、按钮 / 表单、弹窗、菜单与错误提示，命中空白时 `setSelected(null)`；真实树与 Demo 共用。清除后工具行恢复作用域名称、行 `aria-current` 与高亮消失，新建目标回到根目录。只改 Web 选择态，无接口 / 数据库 / 持久化变更。组件 8/8（新增 1 项先红）、demo E2E 19/19、auth files 复跑 1/1（16.0s；首次在既有「复制相对路径」菜单步骤遇 120s 上限、页面快照 RAM 22.9 / 24 GB，按已知时序抖动记录）、`pnpm check` 退出码 0（biome 860 文件；server 203 文件 / 1151 通过 / 15 跳过；web 63 文件 / 402 项）、`pnpm build` 通过。未跑完整 auth 21 项 / prod E2E / 像素级比对，待实机复核 | [128](specs/128-file-tree-deselect/tasks.md) |
| 2026-12-02 | 127 计划即时更新提醒与结果回显（PL-1～PL-4） | 用户反馈计划更新不及时（一开始没有计划卡、后面突然出现、最后一下全勾）。40 个有计划 Turn 取证确认链路正常：31/40 的最后一次计划更新晚于最后一次非计划工具调用，密度约 1/42；082 K-8 删除中途提醒、095 只留收尾 nudge 且文案允许全勾。恢复 `turn/planReminder.ts`（6 次工具调用、每计划版本一次、最多引用 5 步，上一 Turn 未完成计划也作基线），`update_plan` 结果回显 `已完成 n/N` 与分组步骤，收尾 nudge 只允许勾选已验证步骤，多 `running` 保留第一个其余降级 `pending`。事件载荷、模型 schema、计划卡与终态呈现不变。`pnpm check` 退出码 0（biome 859 文件；server 203 文件 / 1151 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build` 通过；新增 13 项用例。未跑真实 Provider，密度与 token 增量待复核（Q-039） | [127](specs/127-plan-liveness/tasks.md) |
| 2026-12-02 | 126 过期 auth E2E 修复（126-1～126-4） | 用户要求「先全部验收通过」后逐项取证 8 项失败：6 项选择器过期（Agent Profile 切换已按 ADR-075 下线、非仓库项目无 Git 分段、`设置与模型` → `模型与凭据`、附件改标签芯片、提示改挂固定层、工具行铺满、计划步骤读 `已中断`、上下文用量文案），1 项夹具缺陷（`titleSummarizer` 与 Turn 共用 `ResolvedProvider`，FakeProvider 首步被标题摘要吃掉，`run_command` 从未执行），1 项跨用例串扰（共享数据目录让 `sidebar.spec.ts` 的分页假设失效）。按当前 UI 重写断言并给 E2E 关闭标题摘要，语义覆盖不减：仓库三段由 `git.spec.ts` 承接，附件改为在预览中按真实字节校验解码，审批仍验证批准前无副作用与只执行一次。无产品行为 / 接口 / 数据库变更。`pnpm test:e2e:auth` 21/21（3.0m）、`test:e2e:prod` 21/21（2.6m）、`pnpm check` 退出码 0（biome 857 文件；server 202 文件 / 1138 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build` 通过；Q-096 / Q-108 关闭。未在 Windows / Ubuntu 复跑 | [126](specs/126-stale-auth-e2e/tasks.md) |
| 2026-12-01 | 125 写屏障结算与 `larness unlock`（125-1～125-5） | 用户报告「启动或者重启清空锁」。把写屏障定义为未终态 `resource_operations` + 未 tombstone 的 `resource_locks`，在监听前只结算能证明无主的屏障：非文件 / 非进程类操作、`PREPARED` 且无进程身份、有身份但 PID 与 pgid 都不存在（Windows 只判 leader）、无保留操作引用且 owner Turn 非活跃的锁；`ps` 探测失败按不可证明处理，`file.save` / `file.action` 启动时永不自动清理。不能证明的项逐条 warn 并经 `larness start` / `status`（`Locks` 行 + 可选 `resourceBarriers`）/ `doctor` 暴露原因码。新增 `larness unlock`：默认只读预览，`--force` 要求实例已停止，存活 PID 默认跳过、`--allow-live` 才清；不杀进程、不删行、不迁移、不动 PM2 与实例锁，释放仍校验 fencing。无新增 REST / WS / IPC 方法与数据库迁移。`pnpm check` 退出码 0（biome 857 文件；server 202 文件 / 1138 通过 / 15 跳过；web 63 文件 / 401 项）、`pnpm build` 通过、`pnpm test:e2e` 26/26；新增 41 项用例。未验证：Windows 实机 leader 口径（Q-113）与 Web 提示（Q-114） | [125](specs/125-lock-settlement/tasks.md) |
| 2026-11-30 | 124 终态提示改为左侧淡色小卡片（124-1～124-3） | 123 的描边错误卡片被用户判为仍与时间线割裂。三轮实机反馈后收敛：新增 `SettleNotice.tsx`，终态提示改为左对齐 `w-fit` 小卡片（`rounded-lg`、无边框、无阴影、无图标、`sm:max-w-[22rem]`），重试是句中 `text-accent` 行内动作，只有带错误码的失败才占第二行（`CODE · detail`）；语气上仅 `turn.failed` 与 `turnId` 缺失的客户端错误用 `bg-danger/[0.045]`，`turn.interrupted` / `turn.cancelled` 改用中性 `bg-surface-3`；`eventReducer` 的 `turn.interrupted` 只存原因「服务重启或退出」，「上次执行被中断」由视图拼接。只改 Web 渲染层，切片归属、重试按切片发送输入、无继续入口与服务端接口保留全部不变；无接口 / 事件 / 数据库变更。`Timeline` 31/31、`TimelineContinuation` 11/11、`eventReducer` 18/18、web 63 文件 / 401 项；`pnpm check` 退出码 0（biome 850 文件；server 198 文件 / 1097 通过 / 15 跳过）、`pnpm build` 通过、`pnpm test:e2e` 26/26。未新增 E2E、未做像素级比对，观感待用户实机复核（Q-112） | [124](specs/124-settled-notice-card/tasks.md) |
| 2026-11-30 | 123 中断 Turn 统一为错误与重试（123-1～123-3） | 用户按真实路径遇到「继续失败：this turn has no recoverable progress to carry over」：`/resume` 依赖从事件重建的可恢复事实，服务重启打断在飞行中的工具、或刚继续出来的 checkpoint Turn 再次被停时事实为空，服务端 409 透传英文原文。经用户确认改为「移除 UI 入口、保留 API」：删除「继续这个任务」与二次确认，`visibleErrors` 不再隐藏最新切片的 `interrupted_<turnId>`，中断 / 失败 / 手动停止统一渲染为 `role="alert"` 错误卡片（`rounded-xl border-danger/30`、13px 图标、`Button size="sm"` 重试），重试仍按切片发送输入（checkpoint 切片发 checkpoint）。`turn.interrupted` 文案改为「上次执行被中断（服务重启或退出）。」；删除 `timelineStore.resumeTurn`，保留 `workspaceApi.resumeTurn`、`POST /api/turns/:id/resume`、`turn.resumed` 与 `resumed_from_turn_id`。只改 Web 渲染层，无接口 / 事件 / 数据库 / 恢复语义变更。新增 2 项中断用例与 1 项 reducer 用例先红后绿；`Timeline` 31/31、`TimelineContinuation` 11/11、web 63 文件 / 401 项；`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过）、`pnpm build` 通过、`pnpm test:e2e` 26/26。未新增 E2E、未做像素级比对，观感待用户复核。卡片视觉已由 124 取代 | [123](specs/123-interrupted-as-error/tasks.md) |
> 更早的收口记录（含 122、121、120、119、118、117、114、113、112、111 与同日其余 K-5、K-4、MC-* 与 FR-* 任务）见 [历史状态日志](docs/log/2026-11.md)，按原文顺序保留。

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
