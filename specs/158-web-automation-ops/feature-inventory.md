# 阶段 5 功能审计与迁移对照（AOP-1）

> 2026-12-22 阶段 5 已收口。[最终验收](acceptance.md#9-最终验收)汇总了独立复验结果和发布前补验范围。

> 审计基线：2026-12-22，分支 `task/158-web-automation-ops`，基线 `e805f28a`（阶段 3 收口）。路径除注明外相对 `apps/web/src/`。核对真实代码、测试、契约与冻结原型；不按原型假数据扩展能力。

## 1. 现有入口与宿主审计

| 入口/文件 | 当前行为 | 测试/证据 | 阶段 5 处理 |
|---|---|---|---|
| `components/layout/ProjectSidebar.tsx` 展开主导航“自动化/运维” | 本地 state 打开 `JobsDialog`/`ServiceOpsDialog`；`jobsBadge = failedLast24h - seenFailures`，打开弹窗时标记 seen；维护 `serviceOpsOpen`/`jobsOpen` 与两个 Dialog 挂载 | `ProjectSidebar.test`（主导航/失败徽标/图标轨/设置）；E2E `jobs`,`service-ops` | 改为统一管理导航（自动化/运维路由）；删除弹窗 state/挂载；进入自动化路由时更新 seen；保留 aria-label/失败徽标/图标轨/移动抽屉关闭逻辑 |
| `ProjectSidebar` 图标轨（collapsed） | “自动化”在 Mock 禁用，真实模式打开弹窗；“运维”打开弹窗 | `ProjectSidebar.test` 图标轨断言 | 同路由导航；保持 Mock 下禁用自动化/可用性语义（与旧行为一致） |
| `features/settings/SettingsRoot.tsx` 移动“管理”分组 | 自动化/运维行调用 props `onOpenJobs`/`onOpenServiceOps` 打开旧弹窗；桌面隐藏该分组 | `SettingsRoot` 相关/视觉 | 改为 push 导航到新页面；移除回调 props；桌面仍由侧栏入口 |
| `features/management/ManagementShell.tsx` / `ManagementSidebar.tsx` | 侧栏“自动化/运维”按钮调用 props 打开旧弹窗，并标 `aria-haspopup="dialog"`；`activeSection` 只看 settings | `ManagementPage.test` 旧兼容弹窗测试 | props 移除；侧栏按 route 高亮 `aria-current="page"`（无 dialog 语义）；共享 232px 持久 DOM |
| `features/management/ManagementPage.tsx` | 渲染设置分区 + 常驻 `JobsDialog`/`ServiceOpsDialog`；`AppShell` 仅 `view=settings` 进入管理 | `ManagementPage.test`；旧 mock 在多个测试中引用旧 Dialog | 按 route.view 渲染自动化/运维页面；移除旧弹窗；`AppShell` 支持 `settings/automation/ops` |
| `app/AppShell.tsx` | `inManagement = route.view === "settings"`；工作区隐藏保活 | `WorkspaceContinuity.test`、E2E `settings-navigation` | 改为 `route.view !== "workspace"`；保持隐藏 wrapper/`WorkspaceRuntime` 不变 |
| `WorkspaceMobileDrawer` / `ProjectSidebar mobile` | 复用 `ProjectSidebar`，导航后 `onNavigateMobile("replace"/"history")` 关闭抽屉 | `conversation-workspace.spec` 移动抽屉 | 新入口沿用抽屉关闭/历史/replace 语义，返回工作区保留草稿 |

## 2. 旧 JobsDialog 能力审计（`features/jobs/`）

| 能力 | 现有实现/API | 当前缺口或细节 | 新页面要求与测试 |
|---|---|---|---|
| 任务列表 | `GET /api/jobs`，5s 轮询；加载/空/错误；只展示 item 摘要（不含 script/agent） | 旧列表紧凑小字；旧空态“还没有定时任务”；错误 inline | 新列表真实加载/失败（不误空）/空/重试；分组行/开关独立；文案按原型“还没有自动化任务”可更新并记录等价 |
| 失败/状态摘要 | `lastStatus` + `enabled` + `nextRunAt` | 旧列表显示 pill；旧状态映射 queued/running/succeeded/failed/timed_out/cancelled/interrupted/skipped | 真实状态语义文字 + 警告图标（失败/超时/中断）；不重复颜色/胶囊；保留状态映射 |
| 启用开关 | `PATCH /api/jobs/:id {enabled}`；失败 `onError` 内联 | 只在详情/列表文本按钮，无独立开关命中区 | 列表独立 Switch（`role=switch`、`aria-checked`、`aria-label="暂停/启用 <name>"`、46×44 命中、不冒泡进入详情）与详情“暂停任务/启用任务”操作行；失败 Toast + 刷新真实状态 |
| 任务详情 | `GET /api/jobs/:id` 2s 轮询；显示下一次/最近/超时/错过策略、脚本/Agent 配置、运行历史、project/凭据/模型/提示词/会话按钮 | 旧紧凑卡片；详情含完整 script/agent 需保留；`agent.sessionId` 可打开任务会话 | 新详情分组：任务信息/执行计划/最近运行/任务管理；保留所有字段与安全提示（脚本本机权限/输出限制脱敏）；保留打开任务会话 |
| 立即执行 | `POST /api/jobs/:id/run` 返回 run；失败 fallback“执行失败” | 旧未映射 CONFLICT/RATE_LIMITED/NOT_FOUND 具体文案；无防重复禁用在列表/详情请求中 | 按钮 pending/禁用防重复；继续以服务端为准；错误稳定中文（CONFLICT/RATE_LIMITED/NOT_FOUND/通用） |
| 取消运行 | `POST /api/job-runs/:id/cancel`；活动 `queued|running` 显示取消 | 旧 `cancelling` 任意 cancel pending 全局禁用；错误 fallback“取消失败” | 运行行/详情保留取消；仅活动显示；防重复/失败稳定提示/刷新；取消已结束映射 CONFLICT |
| 运行历史 | `GET /api/jobs/:id/runs?limit=50[&cursor]` 返回 `items,nextCursor`；2s 轮询 | 旧 API 已有 cursor 参数但 UI 未分页（仅首 50） | 新页面使用无限查询/加载更多，保留 cursor 语义；分页中轮询/新运行不丢已加载页 |
| 运行详情 | `ScheduledJobRunDto`：trigger/status/startedAt/endedAt/durationMs/exitCode/output/errorCode/errorMessage/sessionId/turnId | 旧内联显示 output、errorMessage、时间、耗时、触发、会话按钮；无独立选中态 | 选中运行（`run` URL 参数、replace、选中态 hover/selected/分割线）；展示真实字段、输出、错误映射；缺失/错配运行显示错误且不冒充其他运行 |
| 失败重试 | 无独立重试 API；既有 `runNow` 新建一次手动运行 | 原型“重试本次任务”不覆盖失败记录 | 以“重新运行/再次运行”调用既有 `POST /api/jobs/:id/run`；不新增契约；文案/测试说明新运行记录 |
| 历史分页目录 | `ScheduledJobRunDto.errorCode` 枚举：`JOB_SCRIPT_FAILED`/`JOB_TIMEOUT`/`JOB_RUN_CANCELLED`/`JOB_AGENT_FAILED`/`JOB_AGENT_INCOMPLETE`/`JOB_INTERRUPTED`/`JOB_OVERLAP` | 旧 UI 不映射 errorCode，直接显示服务端 errorMessage | 保留服务端安全 errorMessage 同时映射稳定中文错误原因；不展示原始异常/堆栈 |
| 删除任务 | `DELETE /api/jobs/:id`：`archive` 事务标记 archived、禁用停止排期、取消活动运行（runtime cancel/直接 cancelled）；历史保留 | 旧用行内确认条；“删除后不再触发，运行历史保留。运行中的任务会被取消。”；失败 inline | 新使用 v321 `ConfirmDialog`（alertdialog）展示任务名与同一影响说明；取消不发请求；失败确认框内错误或 Toast 且保留任务；成功返回列表并 invalidate list/summary/detail/runs |
| 新建/编辑表单 | `POST /api/jobs`（`ScheduledJobInput` 严格 schema）、`PATCH /api/jobs/:id`（`ScheduledJobPatch`） | 旧单页内嵌表单：name、projectId、kind、schedule type/cron/seconds、timezone、timeoutSeconds、missedPolicy、script source / agent prompt、approvalPolicy、modelKey、autonomousConfirmed；enabled 仅隐式保留 | 完整保留字段与字段约束；新增显式启用开关（使用既有 enabled 字段）；项目/类型编辑时禁用（PATCH 不支持变更）；模型目录真实；失败保留表单；校验/防重复/聚焦首错 |
| 校验约束 | 共享 schema：name 1..80 trim；cron 5 字段 9..128；interval 60..604800 整数；timezone 1..64 且服务端 IANA 校验；timeout 60..3600 整数；missed skip/run_once；script source 1..65536；agent prompt 1..10240；approval readonly/autonomous | 旧客户端仅检查 Cron 字段数、间隔≥60、超时 60..3600、名称/提示词/源码/自主确认；未检查间隔上限/时区空/Cron 服务端有效性 | 客户端前置校验共享显式约束（间隔 60–604800、时区非空、名称/内容等）；Cron 合法性/时区 IANA/资源不存在等由服务端返回 `VALIDATION_ERROR`，稳定映射为字段/表单错误；不复制 Cron 解析器到前端 |
| 草稿/路由 | 旧无路由/草稿；编辑状态为本地 `editing` | 导航图要求 `mode=create|edit + taskId` 绑定、缺失任务错误、保存/取消/前进/后退重建、A→B 隔离、未保存离开 | 独立路由页 + 草稿绑定 + 离开守卫 + 冲突/缺失错误页；保存新建 replace 详情、编辑回原详情/直达 replace；浏览器前进再编辑读最新 |
| 项目/模型/会话 | `listProjects`（按 `kind !== "default"` 过滤，默认工作区 `""`，create 可空后传 null）；`listModelCatalog` 模型 key `${credentialProfileId}::${model}`、label `${credentialLabel} · ${model.label}`；`openPinnedSession` + `close` | 旧表单编辑时 project/kind disabled；目录失败仍保留“继承会话默认”；模型/凭据不在目录时旧值回退继承默认（新需保留原值不丢失） | 使用共享 model catalog query（避免重复请求）；项目/目录失败可重试/仍可提交默认；会话跳转真实；不改变 backend 参数格式（create `ScheduledJobInput`/edit `ScheduledJobPatch`） |
| Mock/测试 | `JobsDialog.test` 7 项：列表错误不误空、保存失败可关闭保留输入、列表→详情→运行历史→立即执行、停用、创建脚本、完全自主确认、删除确认 | 旧前/后 mock 与其它测试对 `JobsDialog` 的 `vi.mock` 依赖 | 以 `AutomationPage/AutomationForm` 等价覆盖以上全部并新增主从/分页/取消/重新运行/失败/路由/草稿/离开/异步隔离等测试；删除旧 dialog/test/mock 引用 |

## 3. 旧 ServiceOpsDialog 能力审计（`features/serviceOps/`）

| 能力 | 现有实现/API | 当前缺口或细节 | 新页面要求与测试 |
|---|---|---|---|
| 正式服务列表 | `GET /api/service-ops/services`：`items`, `unassociated`, `pm2Home`；3s 轮询 | 旧卡片网格；未关联列表在底部；`pm2Home` details 折叠；“暂无正式服务”空态 | 新列表行（图标/服务名/项目/PM2 状态/异常提示/箭头）；加载/错误/空/重试；未关联与 PM2 命令保留；轮询与选中态 |
| 服务字段/状态 | `ServiceOpsServiceDto`：targetId, projectId, projectName, name, pm2Name, namespace, namespaceMismatch, source, version, artifactHash, desiredState, observedState, pid, lastHealthAt, reasonCode, updatedAt | 旧仅显示 name/state/project/pm2Name/pid/health/updated/version(部署折叠标题) + namespace mismatch title tooltip | 新详情展示真实字段并突出命名空间不一致/缺失版本/原因码；不展示原型端口/运行时长/重启次数/内存/CPU/命令（DTO 无） |
| 状态与原因 | `observedState`: stopped/starting/running/unhealthy/stopping/failed/unknown；`reasonCode` 如 HEALTH_UNVERIFIED/PM2_MISSING 等 | 旧 `PM2_MISSING` 显示特殊中文，其他 reasonCode 直接显示（可能英文 code）；HEALTH_UNVERIFIED 隐藏 | 保留 PM2_MISSING 中文引导；HEALTH_UNVERIFIED 不重复展示；其他原因稳定中文映射（防原始 code 裸露风险）；状态文字+图标/圆点，不只靠颜色 |
| 日志预览 | `GET /api/service-ops/services/:id/logs`：`{text,cursor,truncated}`；3s 轮询；错误顶部 inline | 旧日志深色 pre；truncated “仅显示最近日志。”；错误“日志读取失败，请刷新重试。”；“日志暂不可用” | 新详情日志区 + 独立日志页；保留 truncated、加载/空/错误+重试；不越过受控读取 |
| 独立日志页 | 原型有 `ops state=logs`；当前旧弹窗无独立页、无跟随开关 | 需求“运维列表/详情/部署历史/日志和人工控制页面迁移”明确日志页 | 新增 `?view=ops&app=<id>&mode=logs`：应用名 + 跟随 Switch（默认开，暂停后不轮询，恢复后重新轮询）；日志自动滚底、用户向上滚动后仍跟随?（明确：follow=true 时新日志自动滚至底部；暂停后“回到最新”滚底并 Toast）；返回详情保持选中与跟随状态 |
| 部署历史 | `GET /api/service-ops/services/:id/deployments` 返回 `{items}`；仅 `selected.source !== "pm2-cli"` 时旧启用查询 | 旧放在 `details` 折叠里，只显示 version/reasonCode\|status/relativeTime，无加载/空显式与重试 | 新独立“部署历史”分组：加载/错误重试/空态“暂无部署记录”；显示版本/状态映射/原因/时间/上一版本；pm2-cli 保持不请求（与旧语义一致） |
| 人工控制 | `POST /api/service-ops/services/:id/control`，严格 body `{action:"start"|"stop"|"restart", requestKey, expectedPm2Name, confirmed:true}`；按 `input.action` 审计/锁/幂等/项目锁 | 旧 start 直接 mutate；stop/restart 弹 `ConfirmDialog` v321，含服务名/项目/pm2Name/影响说明；请求 `requestKey=randomUuid()`；成功关闭清错；失败关闭 confirm+`controlError` 内联；busy=pending/services error/starting/stopping/unknown；PM2_MISSING 禁止 start；stopped 禁用 stop/restart | 新页面保留同一请求体/确认语义/禁用条件；失败改为 Toast（稳定错误映射）+ 刷新；成功 Toast+刷新；确认框展示“停止服务？/重启服务？”或等价稳定标题与影响；保留 `expectedPm2Name`/`confirmed:true`/随机 requestKey/防重复；无新命令（不显示 recover/发布） |
| busy/失败 | 旧 `controlError` 单条 ErrorMessage；`busy` 禁用；`control.pending` 显示“正在…，等待 PM2 状态…” | 旧错误文案“操作失败，请刷新状态和日志后再试。”；所有失败统一；当前服务从列表消失时旧 effect 重置 selected/confirmation/error | 保留 pending 状态提示与禁用；控制失败 Toast；所选服务消失时显示“找不到该服务”+返回列表并关闭确认；不误用其他服务 |
| 项目会话入口 | “在项目会话中处理”：若当前导航项目不同或无会话则 `startDraft(projectId)`；若 composer draft 空则设“请检查 PM2 服务 <pm2Name> 的状态和日志。”；`focusComposer()`；关闭弹窗 | 旧 `onOpenChange(false)` 在管理空间/工作区背景时工作；新页面需返回工作区 | 新页面进入管理空间前工作区隐藏保活；点击后 `nav.goBackToWorkspace()` + 上述动作，保留既有草稿（非空不覆盖）与真实项目切换；测试覆盖 |
| 未关联/PM2 查询命令 | `unassociated` 项显示 pm2Name；`pm2Home` details 内命令 `PM2_HOME='<escaped>' pm2 list` | 旧纯文本无 reason 说明 | 保留全部信息，reason 映射稳定中文；命令安全转义保留；不自动执行 |
| 隐藏 | old “独立于当前聊天”说明已无；旧 E2E 断言 checked | E2E `service-ops.spec` 旧断言 | 新页面不引入说明冗余；更新 E2E 到新路由/新断言 |
| Mock/测试 | `ServiceOpsDialog.test` 4 项：启动直接/返回列表、PM2 项目关联/项目会话、停止确认/失败、选中服务删除关闭确认；E2E 空列表打开关闭 | 旧 test mock api module；视觉 stage2 compat states | 新 `OpsPage/OpsLogs` 测试等价覆盖并新增部署历史/日志页/字段/缺失/禁用/复制等；删除旧 dialog/test/mock |

## 4. 旧测试/互斥断言等价覆盖计划

| 现有测试 | 旧行为 | 阶段 5 替换 | 等价/新增覆盖 |
|---|---|---|---|
| `features/jobs/JobsDialog.test.tsx`（7 项） | 在 `<Dialog>` 内直接渲染 | 删除，迁入 `features/jobs/AutomationPage.test.tsx`/`AutomationForm.test.tsx` | 列表读取错误不误空、保存失败可关闭保留输入、列表→详情→运行并立即执行、停用、创建脚本、完全自主确认、删除确认全部保留；新增：主从断点/开关独立/运行历史分页/取消/重新运行/缺失运行/删除失败/路由直达/草稿绑定/前进再编辑/A→B/未保存保护/服务端错误/模型目录/会话跳转 |
| `features/serviceOps/ServiceOpsDialog.test.tsx`（4 项） | 弹窗内选择/控制/关闭 | 删除，迁入 `OpsPage.test.tsx`/`OpsLogs.test.tsx` | 启动直接+返回列表、PM2 项目关联+项目会话、停止确认取消/确认/失败、选择服务消失清确认/错误 全保留；新增：字段显示/部署历史/日志页跟随暂停/截断/错误重试/缺失实体/命名空间/PM2_MISSING/布局断点/路由/未知错误脱敏 |
| `features/jobs`/`serviceOps` API tests | `serviceOps/api.test.ts` 已验证 control JSON body+CSRF；jobs 无独立 api.test | 保留 api.test；补充 jobs API 鉴权/参数/`getJobRun` 测试（若新增） | 写请求 body 对象+CSRF 不变；不新增契约 |
| `e2e-auth/jobs.spec.ts` | 通过旧侧栏→`jobs-dialog`→新建/运行/刷新/删除；旧空态居中几何断言 | 重写为真实新页面闭环（路由/主从/表单校验/编辑 A→前进/A、B 隔离/运行/分页/取消/删除/直达/缺失/秘密扫描），保留空态与 390 移动无溢出断言 | 原业务步骤全保留并按需求扩展；记录入口/文案变化 |
| `e2e-auth/service-ops.spec.ts` | 旧侧栏→`service-ops-dialog`→空态关闭 | 重写为真实新页面列表/详情/部署/日志/控制确认/取消/启动/停止/重启/错误（夹具提供真实服务数据） | 保留“独立于当前聊天”不存在的负向断言与空/列表路径；新增操作与日志页断言 |
| `e2e-auth/conversation-workspace.spec.ts` | 移动抽屉点运维断言 `service-ops-dialog` 可见/关闭后回工作区 | 改为断言新 `/?view=ops` 页面 + 返回工作区保留输入；其余草稿/附件/设置连续性保留 | 移动抽屉入口/返回语义等价；秘密扫描继续 |
| `e2e-auth/settings-navigation.spec.ts` | 设置→各分区/历史/直达/认证失效；旧运维步骤不在此或通过移动抽屉 | 更新任何旧弹窗/自动化入口步骤；保留全部设置/历史/直达/认证失效断言 | 管理空间跨模块历史/返回；不弱化 |
| `apps/web/src/**/*.test.tsx` 中 `vi.mock("@/features/jobs/JobsDialog")`/`ServiceOpsDialog` | 多个 AppShell/设置测试为避免旧 dialog 渲染 | 删除 mock（组件已移出管理壳），保持各自测试真实渲染新页面可被 mock 或未进入不渲染 | 确保删除后测试行为不变；`ManagementPage.test` 兼容弹窗测试改为真实路由/入口与设置壳测试 |
| `scripts/visual-stage2.mjs` 兼容弹窗状态 | `compat-jobs`/`compat-ops` 以旧 dialog 标题/角色等待 | 阶段 5 更新这些状态为“已迁移入口”新页面参照或标记为历史迁移说明，不再以旧 dialog 作为断言 | 不修改 stage2 归档基线/预期；阶段 5 视觉脚本建立新矩阵；记录旧视觉脚本状态更新原因 |
| `ProjectSidebar.test.tsx` 旧入口点击/徽标 | 只验证可见与徽标，不验证弹窗 | 增加点击自动化/运维导航到新 URL/关闭移动抽屉断言；保留徽标、图标轨、设置断言 | 等价 + 新导航断言 |

## 5. 真实业务/安全边界核对

| 边界 | 现状/契约 | 阶段 5 保持方式 |
|---|---|---|
| 所有 `/api/jobs*` | 已认证 + 写请求 CSRF；`apiFetch` 负责 CSRF/401 事件 | 只用既有 api.ts 函数；不绕 `apiFetch`；401/403 全局失效清理不变 |
| Job create/patch schema | `ScheduledJobInputSchema` strict、`ScheduledJobPatchSchema` strict；project/kind 编辑不可变；`default` project normalize null；model/credential 可空 | 构造与旧完全相同对象格式；不新增字段；不在 URL 放脚本/提示词 |
| Job runtime output | 服务端截断 64KiB 并 `OutputRedactor([])` 脱敏；`errorMessage` 为安全固定/退出码信息 | 直接展示返回 data；不从异常对象取原文；错误码映射 |
| Job sessions | Agent job 创建 `origin: scheduled` 会话，运行附加 `sessionId`/`turnId`；会话可能 archived | 打开会话只读真实 sessionId/projectId；失败/归档不伪造 |
| Service Ops auth | `GET`/`POST /api/service-ops/*` 要求 clientSession；control 需要 CSRF/Origin/权限与 `activeCommandClient`；控制加项目锁+服务锁+请求幂等 `requestKey`+`expectedPm2Name`+`confirmed:true`；写审计 | UI 继续传全字段；确认框防误触；不用 disabled 代替权限；错误映射不暴露内部栈 |
| Service Ops logs | 仅返回受控目录/登记日志、最多 1MiB 尾部、`OutputRedactor(secrets)` 脱敏；身份不匹配/符号链接拒绝 | 不直接拼路径/不跨服务读日志；只显示响应；截断提示 |
| Service Ops deployments | 按 target 查询最近 50 条；仅部署来源存在；返回安全版本/原因/时间 | 不编造部署/发布按钮；无 PM2 控制以外的写操作 |
| 项目/会话连续性 | WorkspaceRuntime 在管理空间隐藏保持；路由不重建 | 新页面仅消费 Query 与现有 stores；会话入口通过既有 navigationStore；认证失效由 HomeRoute 卸载整棵管理树 |
| 秘密 | 无 Key/Cookie/CSRF/配对码进入 URL/日志/Toast/视觉证据 | 新代码不记录这些；E2E/视觉秘密扫描覆盖页面文本、DOM、localStorage、URL、日志/证据 |
| 阶段 4 边界 | 资源布局/窗口/Tab/资源模块在另一 worktree 并行改动 | 不修改 `ProjectResourceSidebar`,`WindowLayer`,`WindowTabs`，`features/files|git|terminals|services`, `stores/windowStore`, `styles/workspace-v321.css` 资源段等等；共享导航/AppShell/ProjectSidebar 只做必要入口/路由变更最小 diff |

## 6. 原型与正式差异登记（按实施约束 §1.2/§6.2）

| 原型内容 | 真实契约/当前能力 | 正式决定 |
|---|---|---|
| 自动化“每天 09:00/工作日 23:30/每周一 10:00”文本计划、虚拟时钟下次运行 | `ScheduledJobSchedule` 仅 5 字段 Cron 或固定间隔 60–604800 秒 + IANA 时区；下次运行由服务端 `nextRunAt` 返回 | 表单使用真实类型/表达式/间隔/时区；显示真实表达式与格式化后的 `nextRunAt`；不引入自然语言解析/前端 Cron 计算 |
| 自动化命令行文本“pnpm test -- --run” | 任务 `kind=script` 为 Node ESM 源码；`kind=agent` 为提示词/模型/审批策略；无任意 shell 字段 | 脚本显示/编辑源码（含本机权限提示）；Agent 显示/编辑提示词与策略/模型；不把命令伪装成脚本 |
| 自动化运行摘要/日志 `summary/logs`、固定时长 | `ScheduledJobRunDto` 有 status/trigger/times/duration/exitCode/output/errorCode/errorMessage/sessionId；无结构化 summary | 展示真实时间/耗时/状态/触发/退出码/输出/错误；失败摘要来自 errorMessage/errorCode；无假摘要 |
| 自动化失败重试“不覆盖失败记录” | 无 retry endpoint；`POST /api/jobs/:id/run` 新建 manual run | 提供“重新运行”调用既有接口并说明为新的手动运行；不伪造覆盖/重试字段 |
| 运维端口/运行时长/重启次数/内存/CPU/启动命令/描述 | `ServiceOpsServiceDto` 无这些字段；仅 projectName/name/pm2Name/namespace/source/version/observedState/pid/lastHealthAt/reasonCode/updatedAt 等 | 不展示不存在的字段；以真实字段构成应用信息；资源使用分组省略并记录差异；不显示假端口/内存/CPU/命令 |
| 运维“异常退出·连续重启 N 次” | DTO 有 observedState=failed/unhealthy/unknown 与 reasonCode，无 restart count | 显示真实状态+reasonCode 中文映射；不显示重启次数 |
| 运维部署历史折叠在详情底部 | API 有真实部署列表，无端口等 | 新独立“部署历史”分组真实查询/状态/版本/原因/时间/上一版本 |
| 运维日志页跟随开关 | 旧弹窗无独立页；API logs 无游标增量（返回全量尾部） | 新页面按原型提供跟随/暂停/回到最新，但数据每次读取真实 `text`；暂停时不轮询，恢复后重新读取 |
| 原型演示标题/说明/副标题 | 统一文案原则：默认不显示解释性副标题；保留安全/权限/危险/字段校验/状态/必要操作指引 | 删除无关说明；保留脚本本机权限、完全自主风险、删除影响、停止/重启影响、PM2/临时服务边界、命名空间/PM2_MISSING 告警、空状态用途一行 |
| 原型运维 `namespace` / `project description` | 无 project description、namespace 字段真实存在；不一致有 `namespaceMismatch` | 列表主/副文字用真实服务名/项目名/pm2Name；详情显示 namespace 并在 mismatch 时给告警 |
| 固定截图时间/动态数据 | 服务端返回真实时间与运行输出 | 视觉/证据使用隔离夹具固定时间与合成数据；生产显示真实时间为准 |
