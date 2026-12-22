# 任务卡 · Web 重构阶段 5（自动化与运维）

[规格](spec.md) · [计划](plan.md) · [功能审计](feature-inventory.md) · [视觉验收](visual-acceptance.md) · [验收](acceptance.md) · [路线图](../ROADMAP.md)

> 状态：`done`。2026-12-22 人类负责人确认阶段 5 收口，见[最终验收](acceptance.md#9-最终验收)。各轮执行记录保留当时的审查状态。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| AOP-1 | 功能审计、规格、计划、任务与视觉验收方案 | 156 done | `done` |
| AOP-2 | 路由解析、URL 构建、父级回退与导航历史扩展 | AOP-1 | `done` |
| AOP-3 | 自动化完整页面（列表/详情/运行历史/表单/草稿/动作）与入口切换 | AOP-2 | `done` |
| AOP-4 | 运维完整页面（列表/详情/部署历史/控制/日志页）与入口切换 | AOP-3 | `done` |
| AOP-5 | 旧入口/弹窗/测试清理、连续性与权限回归 | AOP-4 | `done` |
| AOP-6 | 真实业务 E2E、隔离夹具与 E2E 更新 | AOP-5 | `done` |
| AOP-7 | 视觉验收脚本、production build 矩阵、原型对照与 Review 自检修正 | AOP-6 | `done` |
| AOP-8 | 全量门禁、前序回归、回退演练、文档与状态收尾（保持 review） | AOP-7 | `done` |

## 任务卡

### AOP-1 功能审计、规格、计划、任务与视觉验收方案

- 状态：`done`（2026-12-22）
- 依赖：156 done
- 目标：核对仓库真实入口/旧弹窗/API/测试/冻结原型，明确阶段 5 目标/非目标/验收场景/失败与安全边界/测试与视觉门禁；登记 ROADMAP/README/STATUS；不改业务代码。
- 交付物：`specs/158-web-automation-ops/{spec,plan,tasks,feature-inventory,visual-acceptance,acceptance}.md`；`specs/ROADMAP.md`/`specs/README.md`/`STATUS.md` 注册。
- 验收：规格含目标/非目标/用户故事/Given-When-Then/需求/接口与安全/失败路径/测试计划/完成定义；任务粒度与依赖清晰；原型与真实 DTO 差异已登记；无新增 API/DB/依赖/原型修改；不影响阶段 4 模块。
- 测试：文档审阅、`git diff --check`、`git status` 范围核对。
- 提交边界：`docs(web): establish phase 5 automation and ops specification (AOP-1)`。

### AOP-2 路由解析、URL 构建、父级回退与导航历史扩展

- 状态：`done`（2026-12-22）
- 依赖：AOP-1
- 目标：`appRoute.ts` 支持 `view=automation`（`task`/`run`/`mode=create|edit`）与 `view=ops`（`app`/`mode=logs`）的白名单解析/规范化/URL 构建/父级回退；`useAppNavigation` 提供自动化/运维导航 helpers 与无来源回退；保持阶段 2 设置行为与历史 meta 不变。
- 交付物：`apps/web/src/navigation/appRoute.ts`、`useAppNavigation.ts` 与测试（`appRoute.test.ts`、`navigation.test.tsx`）。
- 验收/测试（先红后绿）：合法/非法/越界参数、顺序/规范化 replace、mode/detail/create/edit/logs 组合、未知 view 仍 → workspace、ID 校验；URL builders 语义；direct fallback 链（detail→list、edit→detail、create→list、logs→detail→list、一级→workspace）；push/replace/depth/meta/来源不回归；导航 helpers push/replace 正确；敏感正文不进 URL。
- 失败路径：非法/缺参数安全规范化或保留为缺失实体错误路由；不抛异常；不静默打开未知实体；不改变旧 `view=settings` 解析。
- 回滚：纯前端路由模块/测试单提交 revert。
- 提交边界：`feat(web): extend app routes for automation and ops (AOP-2)`。

**AOP-2 执行记录（2026-12-22）**：先补失败测试，再扩展 `appRoute.ts`：新增 `AutomationRoute`/`OpsRoute`/`ManagementRoute`、`buildAutomationUrl`/`buildOpsUrl`、`parseAppRoute` 分支与严格白名单（`task/run/mode=create|edit`、`app/mode=logs`）、未知/越界参数规范化丢弃、`create` 清 task/run、`run` 仅随 detail、`mode=edit` 无 task 保留为缺失错误路由；新增 `routeParentFallback`/`routeParentLabel`/`isManagementRoute`。`useAppNavigation.ts` 增加 `navigateAutomation`/`navigateJob`/`navigateJobCreate`/`navigateJobEdit`/`navigateOps`/`navigateOpsLogs`，管理路由 replace 保留 meta、`goBack` 使用统一父级 fallback，保持 settings/workspace 行为。测试新增 8 项（路由白名单/不规范/URL 构建/父级/导航 push-replace-meta/直达回退/规范化），navigation 两文件 28/28 通过，`src/navigation`+`src/features/management` 39/39 通过；typecheck/biome 通过。未改 UI 入口/服务端/契约/依赖/原型。

### AOP-3 自动化完整页面（列表/详情/运行历史/表单/草稿/动作）与入口切换

- 状态：`done`（2026-12-22）
- 依赖：AOP-2
- 目标：按 V3.2.1 实现自动化列表/详情/主从/运行历史分页/运行详情/操作/删除确认与独立创建/编辑表单；实现草稿 `mode+taskId` 绑定、缺失/冲突错误、保存/取消/前进后退/未保存离开保护；接通 `AppShell`/`ManagementPage`/管理侧栏/设置管理组/工作区侧栏入口；删除 `JobsDialog` 并等价迁移测试/清理 mock。
- 交付物：`features/jobs/{AutomationPage,AutomationList,AutomationDetail,AutomationForm,automationHelpers}.tsx/ts`、`api.ts`（`getJobRun` 如需）、管理/入口接线共享文件最小修改、测试；删除 `JobsDialog.tsx`/`JobsDialog.test.tsx`；必要时共享管理原语/`Switch` 最小扩展。
- 验收/测试（先红后绿）：旧 `JobsDialog.test` 7 项全部等价；新增列表开关/详情字段/立即运行/取消/重新运行/分页加载更多/选中 run/缺失 run/删除确认失败成功/加载错误空/主从容器 899↔900/移动紧凑导航/表单全部字段与校验/自主确认/模型目录/服务端错误/防重复/保存失败保留/草稿绑定/缺失任务/直达/保存新建 replace/编辑回前进最新/A→B 隔离/浏览器历史未保存保护/会话跳转/正文不入 URL；组件测试与相关 `ManagementPage`/`ProjectSidebar` 测试通过；typecheck/biome 通过。
- 失败路径：实体缺失/草稿不一致/保存/运行/取消/删除失败不假成功；不覆盖其他任务；错误稳定中文；加载失败不误空。
- 回滚：前端单提交 revert 恢复旧 JobsDialog/入口；不清理用户数据。
- 提交边界：`feat(web): migrate automation jobs to management pages (AOP-3)`。

**AOP-3 执行记录（2026-12-22）**：先写 `AutomationPage.test.tsx`（26 项）再实现；新增 `features/jobs/{AutomationPage,AutomationList,AutomationDetail,AutomationForm,automationHelpers}` 与 `ManagementPrimitives`，`api.ts` 补 `getJobRun`（既有 GET `/api/job-runs/:id`）。实现列表（真实加载/错误/空/重试、独立 Switch 暂停启用、失败警告、选中态与分割线）、详情（真实字段/计划/运行/任务管理，宽容器双栏 + 桌面 1024/移动单列紧凑导航，任务信息/脚本权限提示/Agent 配置与任务会话/执行计划/最近运行/立即运行/取消/游标分页/运行选中 replace/缺失 run/失败重新运行/输出日志/删除确认与失败恢复）、独立新建/编辑表单（全部既有字段与共享显式约束、模型目录失败仍可默认、自主确认、字段错误就地+聚焦、服务端 VALIDATION_ERROR 映射、防重复、保存失败 Toast 保留输入、草稿 mode+taskId 绑定与缺失任务错误、直达/保存/取消/前进重新读取最新、A→B 隔离、未保存离开确认、正文不入 URL）与最小 `PageHeader`/`Transition` 样式。`AppShell` 将 automation 纳入管理隐藏保活；`ManagementPage`/`ManagementShell`/`ManagementSidebar`/`SettingsRoot`/`ProjectSidebar` 自动化入口切换到 `?view=automation`，删除 `JobsDialog` 及独占测试并清理全部旧 mock；保留 `ServiceOpsDialog` 到 AOP-4。验证：`AutomationPage.test` 26/26、`pnpm --filter @larness/web test` 全量 141 文件 942 项通过、typecheck/biome 通过。未改服务端/契约/依赖/冻结原型；E2E 旧弹窗步骤在 AOP-6 更新。

### AOP-4 运维完整页面（列表/详情/部署历史/控制/日志页）与入口切换

- 状态：`done`（2026-12-22）
- 依赖：AOP-3
- 目标：按 V3.2.1 实现运维列表/详情/主从、真实字段/状态/告警、部署历史、控制确认/失败/禁用、项目会话入口、未关联/PM2 命令与独立日志页（跟随/暂停/回到最新/截断/错误重试）；接通管理路由与入口；删除 `ServiceOpsDialog` 并等价迁移测试/清理 mock。
- 交付物：`features/serviceOps/{OpsPage,OpsList,OpsDetail,OpsLogs,opsHelpers}.tsx/ts`、管理/入口接线、测试；删除 `ServiceOpsDialog.tsx`/`ServiceOpsDialog.test.tsx`；保留 `api.test.ts`。
- 验收/测试（先红后绿）：旧 `ServiceOpsDialog.test` 4 项全部等价；新增真实字段/状态/命名空间告警/PM2_MISSING/部署历史加载错误空/启动直接/停止重启确认请求体与取消/控制失败 Toast 与刷新/按钮禁用/busy/所选服务消失/列表空与错误/主从 899↔900/移动导航/日志预览与日志页跟随暂停回最新截断错误/返回保留应用与跟随/项目会话草稿与空/非空 draft/直达与缺失 app/秘密不进入 DOM；相关测试通过；typecheck/biome 通过。
- 失败路径：列表/日志/部署/控制失败不假成功、不显示旧服务数据；命名空间不一致/PM2_MISSING 不掩盖；不新增控制命令。
- 回滚：前端单提交 revert 恢复旧 ServiceOpsDialog/入口；不清理用户数据。
- 提交边界：`feat(web): migrate service ops to management pages (AOP-4)`。

**AOP-4 执行记录（2026-12-22）**：先写 `OpsPage.test.tsx`（15 项）再实现；新增 `features/serviceOps/{OpsPage,OpsList,OpsDetail,OpsLogs,opsHelpers}`：真实服务列表/主从布局/加载错误空与重试/未关联服务/安全转义 PM2 查询命令；详情真实字段（项目、PM2 名、版本、来源、命名空间、PID、健康检查、最近观察，不显示 DTO 不存在的端口/运行时长/重启次数/内存/CPU/命令）、命名空间不一致与 PM2_MISSING 等稳定告警、部署历史（加载/错误重试/空）、受控日志预览（错误重试/截断/空）、人工控制（start 直接 mutation；stop/restart `ConfirmDialog` 核对名称/项目/PM2 名、取消不发请求、`expectedPm2Name`/`confirmed:true`/随机 `requestKey`/CSRF、pending/禁用、失败 Toast 与刷新）、项目会话入口与草稿保护、独立日志页（`?view=ops&app=...&mode=logs`、跟随/暂停/自动滚底/回到最新/截断/错误重试、返回详情保持选中与跟随状态、切换 app 重置跟随）。`Switch` 仅新增可选 `size="sm"`（38×23 日志跟随）并保留默认 46×28；`ManagementPage`/`ManagementShell`/`ManagementSidebar`/`SettingsRoot`/`ProjectSidebar` 运维入口切换到新路由，删除 `ServiceOpsDialog`/独占测试并清理全部旧 mock。验证：`OpsPage.test` 15/15、相关 15 文件 136 项通过、typecheck/biome 通过。未改服务端/契约/依赖/冻结原型；E2E 旧弹窗步骤在 AOP-6 更新。

### AOP-5 旧入口/弹窗/测试清理、连续性与权限回归

- 状态：`done`（2026-12-22）
- 依赖：AOP-4
- 目标：清理所有旧弹窗/旧入口/旧 mock/死引用与视觉脚本中旧弹窗断言；确认设置/工作区入口均到新页面；补工作区连续性（草稿/附件/文件/终端/预览/运行任务）跨自动化/运维、管理侧栏 DOM 持久、滚动/焦点恢复、认证失效卸载、历史/直达/前进后退与 `workspace` 返回回归测试。
- 交付物：引用清理补丁、`WorkspaceContinuity`/`ManagementPage`/`ProjectSidebar`/`SettingsRoot` 等测试更新、`scripts/visual-stage2.mjs` 旧兼容状态更新说明（不改历史基线）、E2E 入口步骤更新（与 AOP-6 边界避免重复）；秘密扫描检查。
- 验收/测试：`rg` 检索无 `JobsDialog`/`ServiceOpsDialog`/`jobs-dialog`/`service-ops-dialog` 活动引用（历史文档/说明除外）；所有旧测试等价覆盖记录完整；连续性/权限/退出测试通过；旧 mock 移除后相关测试全绿。
- 失败路径：认证失效/退出优先清理，不因未保存守卫/页面状态阻塞；旧 URL/直接访问正确降级。
- 回滚：清理/测试变更单提交 revert（可能需恢复旧组件文件，记录）。
- 提交边界：`refactor(web): retire legacy automation and ops dialogs (AOP-5)`。

**AOP-5 执行记录（2026-12-22）**：核对活动源码（`apps/web/src`/`e2e`/`e2e-auth`/`scripts`）无 `JobsDialog`/`ServiceOpsDialog`/`jobs-dialog`/`service-ops-dialog` 实现引用（旧 E2E 选择器留在 AOP-6 更新；历史文档不计）；删除无引用的旧 `AdminDialogShell.tsx`；`scripts/visual-stage2.mjs` 撤下已不存在的两个兼容弹窗状态与交互并注明由阶段 5 新页面矩阵覆盖（不改历史基线/其他状态）。新增回归：`WorkspaceContinuity` 自动化/运维路由下工作区 hidden+inert、同一 DOM/输入/WS 订阅数量保持；`ProjectSidebar` 图标轨与展开态自动化/运维入口进入对应管理路由；`ManagementPage` 设置首页移动管理组行进入新路由；全部旧 Dialog mock 已移除。相关测试 6 文件 71 项通过；未改服务端/契约/依赖/冻结原型。真实 E2E 认证失效与入口在 AOP-6 覆盖。

### AOP-6 真实业务 E2E、隔离夹具与 E2E 更新

- 状态：`done`（2026-12-22）
- 依赖：AOP-5
- 目标：扩展隔离 `e2e-server` 测试夹具（合成 PM2 服务/部署/日志/未关联/故障场景，使用临时数据目录；不修改服务端产品逻辑）；重写 `e2e-auth/jobs.spec.ts`/`service-ops.spec.ts` 为真实新页面业务闭环；更新 `conversation-workspace.spec.ts`/`settings-navigation.spec.ts` 及其他旧入口 E2E；使用隔离端口 `LARNESS_E2E_PORT=3750`/`LARNESS_E2E_PREVIEW_PORT=3751`。
- 交付物：`scripts/e2e-server.ts` 测试夹具（FakePm2 注入/DB 服务行/部署行/日志文件/确定性作业数据/控制状态迁移）、`e2e-auth/jobs.spec.ts`、`service-ops.spec.ts`、更新相关 spec 与必要的 Mock E2E。
- 验收/测试：自动化真实闭环（创建 Cron/间隔校验错误、保存/刷新、立即运行/取消/历史分页/重新运行、编辑 A→保存→前进→再编辑、B 不变、删除确认/失败路径、缺失/非法 URL、直达/刷新/历史、秘密扫描）；运维真实闭环（列表/未关联/PM2 命令、详情/部署、启动/停止/重启确认取消与请求、失败/禁用、日志页跟随暂停回到最新/错误、项目会话入口、直达/缺失/刷新）；工作区/设置连续性、认证失效清理、移动抽屉/设置管理组；现有三套 E2E 全绿并记录偶发。
- 失败路径：401/403/409/429/404 夹具/控制失败/日志读取失败/缺失实体均覆盖真实 UI 反馈；测试不依赖真实本机 PM2/真实付费模型/外部网络。
- 回滚：夹具/测试单提交 revert；不影响产品代码。
- 提交边界：`test(web): cover automation and ops business flows end to end (AOP-6)`。

**AOP-6 执行记录（2026-12-22）**：`scripts/e2e-server.ts` 新增确定性合成 PM2 夹具（`api` 在线、`worker` 已停止、`fragile` 控制失败、`web` 部署来源含真实部署/授权/产物记录、`external-shared` 未关联命名空间、日志文件与 PM2 命令目录）并通过既有 `startServer({pm2})` 注入，新增临时夹具项目“交付服务项目”；仅测试夹具，不修改服务端产品逻辑。重写 `e2e-auth/jobs.spec.ts`（3 项：新建/服务端计划校验就地错误/运行/运行详情日志/刷新/删除确认与取消；创建 A/B 后编辑 A 保存回详情→浏览器前进重新读取最新 A、B 不变、未保存离开确认、缺失编辑 ID/非法参数规范化；移动抽屉进入、长运行开始→取消→已取消与 390px 无横向溢出；页面/localStorage 无 `sk-e2e`）。重写 `e2e-auth/service-ops.spec.ts`（3 项：真实列表/未关联/PM2 命令/部署历史/日志预览与全量日志页跟随暂停/回到最新/返回详情保留状态/启动直接/停止重启确认/取消/成功 Toast/控制失败稳定文案；移动布局/直达规范化/缺失 app 与日志缺失；项目会话入口草稿与真实注销卸载私有管理）。更新 `conversation-workspace.spec.ts` 移动运维步骤到新页面与工作区返回。验证（`LARNESS_E2E_PORT=3750 LARNESS_E2E_PREVIEW_PORT=3751`，临时数据目录）：`jobs.spec.ts` 3/3、`service-ops.spec.ts` 3/3、`conversation-workspace.spec.ts` 2/2（与 service-ops 合并 5/5）通过；Web jobs/serviceOps 单测 42/42 通过；`pnpm --filter @larness/server typecheck` 通过。全量三套 E2E 在 AOP-8 复跑记录。

### AOP-7 视觉验收脚本、production build 矩阵、原型对照与 Review 自检修正

- 状态：`done`（2026-12-22）
- 依赖：AOP-6
- 目标：新增 `scripts/visual-stage5.mjs`（默认端口 3750/3751、隔离数据目录、production build、双哈希、几何/对比度/秘密扫描、冻结原型并排、前序回归、局部证据隔离、`--skip-build/--only/--list/--scan-only`）；采集并实际逐张查看关键截图/并排图，记录 Review 发现并修正；运行视觉完整模式通过。
- 交付物：`scripts/visual-stage5.mjs`（及必要 helper/测试）、本地 `.artifacts/visual/158/` 证据（不提交）、`specs/158-web-automation-ops/review.md`（或 evidence/review 文档）、必要视觉修正代码/测试。
- 验收/测试：完整矩阵两次 SHA-256 稳定；几何/对比度/溢出/对比度 0 失败；视觉业务目标/状态/数据真实；秘密扫描 0 命中；原型并排图逐张查看记录差异/修正；代表阶段 1–3 回归无意外差异；局部失败/负例验证门禁有效；修正后相关单测/组件测试复跑通过。
- 失败路径：发现视觉/交互缺陷先记录复现→修正→复跑；门禁失败不得跳过/放宽断言。
- 回滚：视觉脚本/文档/修正逐提交可回退；不得以新采集覆盖历史基线。
- 提交边界：`test(web): complete phase 5 automation and ops visual acceptance (AOP-7)`；仅验收脚本/必要修正/Review 记录，不新增产品能力。

**AOP-7 执行记录（2026-12-22）**：新增 `scripts/visual-stage5.mjs`（production web build + 隔离真实 `e2e-server` 夹具/虚拟认证器/固定 `VISUAL_NOW`；默认端口 3750/3751；支持 `--skip-build/--only/--list/--skip-composite/--scan-only`；局部证据隔离 `.artifacts/visual/158-partial/`；无 Pillow 依赖，PNG 元数据用 Node chunk 解析、原型并排用 Playwright 合成；确定性 Chromium 启动参数）。`scripts/e2e-server.ts` 新增视觉夹具任务/运行记录与固定服务数据排序/时间，增加 legacy/broken 服务用于真实告警/异常状态。实拍完整矩阵 154 状态：两次 SHA-256 154/154 稳定、几何失败 0、对比度 79/79、秘密扫描（3 文本 + 154 PNG 元数据）0 命中、12 组冻结原型并排全部生成；局部 `--only state-ops-logs-390x844-light` partial-pass、`--scan-only` 0 命中。Review 实际查看桌面/移动/浅深/320 长文本/表单/确认/日志/空错缺失/并排图，记录并修正：日志页隐藏“本机 PM2 查询命令”折叠条（列表/详情仍保留）；失败运行详情截图滚动到运行详情；夹具时间/顺序与确定性渲染消除偶发 1 级像素差异。详见 [review.md](review.md)。未改服务端产品逻辑/契约/依赖/冻结原型。

### AOP-8 全量门禁、前序回归、回退演练、文档与状态收尾（保持 review）

- 状态：`done`（2026-12-22）
- 依赖：AOP-7
- 目标：运行并记录 `pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`（3750/3751）、`pnpm test:e2e:prod`（3750/3751）、视觉完整脚本；在隔离 worktree 按任务逆序 revert 到阶段 3 收口树验证；范围核查未改服务端产品/契约/依赖/冻结原型/阶段 4 模块；补齐 acceptance/tasks/ROADMAP/STATUS/specs README；状态置 `review` 等待独立验收。
- 交付物：`acceptance.md` 完整记录（命令/结果/证据索引/矩阵/对照/差异/未验证项/回退演练/秘密扫描）、tasks/ROADMAP/STATUS/specs README 更新、最终提交。
- 验收/测试：全部门禁通过或对既有偶发如实记录复跑；回退演练逐级树一致；`git diff --cached`/`check:artifacts`/秘密扫描通过；未推送/未合并/未发布/未改版本/未进阶段 4/6；状态保持 `review` 等待独立验收。
- 回滚：最终文档/状态提交可单独 revert；功能提交已由前序任务可逆序回退。
- 提交边界：`test(web): complete phase 5 acceptance and keep review (AOP-8)`。

**AOP-8 执行记录（2026-12-22）**：全量门禁实际运行并记录于 [acceptance.md](acceptance.md) §2：`pnpm check` 最终退出 0（biome 1093 文件 0 error；Web 141/956、Agent 8/80+1、Server 229/1383+15）；`pnpm build` 退出 0；`pnpm test:e2e` 28/28（16.4s）；`LARNESS_E2E_PORT=3750 LARNESS_E2E_PREVIEW_PORT=3751 pnpm test:e2e:auth` 复跑 71/71（13.0m）；`LARNESS_E2E_PORT=3750 pnpm test:e2e:prod` 71/71（6.8m）；`node scripts/visual-stage5.mjs` 154 状态双哈希稳定/0 几何失败/79 对比度/12 原型并排/秘密 0；`--scan-only` 0 命中。失败与处理如实记录：首次 `pnpm check` 修正 AOP-5 删除 mock 残留的 8 个测试文件空行（biome `--write`，无行为变化）；一次 Server `m2-poc` watcher 用例并行负载下 15s 超时，单跑 4/4（1.75s），整仓复跑退出 0；auth E2E 首跑 68/71 因共享 Server 累计 65 个活跃 Passkey 触发 Chromium `excludeCredentials` 64 项上限（3 个失败用例在新 Server 单跑 3/3），按范围不改服务端，测试夹具 `scripts/e2e-ipc.ts` 增加 `pruneDevices`、`e2e-auth/support.ts` 每测试首次注册前清理上一测试设备并登记 Q-121，复跑 71/71。回退演练在隔离 worktree 逆序 revert AOP-1～AOP-7 后树/索引与 `e805f28a` 完全一致（`git diff --quiet` 与 `--cached --quiet` 均 0）；范围核查未改服务端/契约/依赖/冻结原型/阶段 4 模块。补齐 acceptance/tasks/ROADMAP/STATUS/specs README/spec 状态与 Q-121；保持 `review` 等待独立验收，未 push/合并/发布/改版本/进入阶段 6。

### 独立验收非阻塞改进（2026-12-22，保持 review）

- 状态：`done`（只处理阶段 5 独立验收列出的 4 项非阻塞改进；不新增任务编号，切片整体保持 `review` 等待独立验收）
- 来源：阶段 5 独立验收非阻塞改进 1–4。
- 目标与最小实现：
  1. 移动端自动化新建/编辑长表单主操作区改为可滚达的底部吸附操作栏：`AutomationForm` 在 <900px 使用 `fixed inset-x-0 bottom-0` 全宽操作栏（`data-testid="automation-form-actions"`、`role="group"`/`aria-label="表单操作"`、左右与底部 `var(--ds-safe-*)` padding、保存/取消 `min-h-11` ≥44px）；表单卡片移动端底部 `pb-8` 预留空间，最大滚动时最后字段与操作栏仍有正间距；桌面 `min-[900px]:static` 保持原内联操作布局；保存/取消、草稿、未保存离开确认与聚焦逻辑不变。
  2. 桌面端运维“本机 PM2 查询命令”折叠条收进左侧列表列：`OpsPage` 将 `pm2Details` 移入 `ops-list-column`（桌面 300–350px 左列内；移动列表同列；移动详情保留详情下方；日志页分支不渲染）。
  3. `AutomationDetail` 对 `RATE_LIMITED`/`CONFLICT` 增加可恢复禁用状态：`立即运行` 与 `重新运行` 共享禁用；`CONFLICT` 保持到新 detail/runs 快照确认无活动运行，`RATE_LIMITED` 不立即失效查询、待既有轮询新快照后恢复；不新增接口、不写死冷却时长、不伪造倒计时；其他错误与成功后行为保持。
  4. `MemoryPage.test.tsx` 仅调整测试等待（`configure({ asyncUtilTimeout: 5_000 })`；pending mutation 后等待操作按钮 `toBeEnabled()`；以 `act(resolve...)` + 等待列表查询失效替代固定 20ms sleep），产品 `MemoryPage.tsx` 未改；同套件 `AutomationPage.test.tsx` 既有 URL 子串等待改为完整路径匹配以消除并行偶发。
- 测试（先红后绿）：`AutomationPage.test.tsx` 29/29（新增移动操作栏/安全区/44px/未保存确认与 RATE_LIMITED/CONFLICT 禁用恢复）；`OpsPage.test.tsx` 16/16（新增 PM2 列内和日志隐藏）；`MemoryPage.test.tsx` 21/21（单文件连续 10/10、并行混合 5/5）；`scripts/visual-stage5.mjs` 增加操作栏 position/safe-area/44px/底部预留/最大滚动态 clearance 与 PM2 列宽/日志隐藏几何断言。
- 验证：`pnpm check` 退出 0（biome 1093 文件 0 error；Web 141/960、Agent 8/80+1、Server 229/1383+15）；`pnpm build` 退出 0；真实 auth E2E `jobs`/`service-ops`/`conversation-workspace`/`settings-navigation` 12/12（1.8m，端口 3750/3751）；`node scripts/visual-stage5.mjs` 154 状态双哈希稳定/0 几何失败/79 对比度/12 原型并排/秘密 0（`manifest.commit=2e0338d6`）；`--scan-only` 0 命中；实看移动创建/编辑、320 创建、桌面运维列表/详情与日志页截图。未改服务端产品逻辑/契约/依赖/冻结原型/阶段 4；未 push/合并/发布/改版本/进入阶段 6。
- 提交：`2e0338d6 fix(web): address phase 5 acceptance improvements (AOP-8)`；记录见 [acceptance.md §7](acceptance.md#7-独立验收非阻塞改进2026-12-22保持-review) 与 [review.md §4](review.md#4-独立验收非阻塞改进2026-12-22保持-review)。

### 第二轮独立验收纠偏（2026-12-22，保持 review）

- 状态：`done`（只处理第二轮独立验收报告的 P1-01 与 P3-01/P3-02；不新增任务编号，切片整体保持 `review` 等待复验）。
- 来源：第二轮独立验收报告 P1-01（移动端下半部字段校验首错被固定操作栏/视口遮挡）、P3-01（单列桌面表单操作栏策略待明确）、P3-02（视觉文档额外视口声明未纳入脚本）；基线 `3a3d23c9`。
- 先红后绿与最小实现：
  1. **P1-01**：`AutomationForm.tsx` 把首错聚焦改为错误 DOM 提交后的 `useLayoutEffect` 聚焦请求（避免错误文案尚未渲染时计算滚动），`focusJobField()` 仅在操作栏实际 `position: fixed`（视口 <900px）时使用 `preventScroll` 聚焦并计算 `manage-scroll` 可见区，将目标控件与 `aria-describedby` 对应错误整体滚动到固定操作栏上沿以上（保留 12px 间距）；非固定桌面路径保持原 `focus({ preventScroll: false })` 行为不变。完全自主复选框改用真实动态 id 聚焦，并补 `aria-invalid` / `aria-describedby` 与错误 `id`；覆盖脚本源码、Agent 提示词、完全自主确认及编辑态。
  2. **P3-01**：明确并记录统一策略为「**仅视口 <900px 使用固定底部吸附操作栏**；900–1131px 单列桌面（含 1024）与 ≥1132px 桌面保持表单内联操作行，提交按钮随表单自然滚动可达，不跨侧栏吸附」，同步 `visual-acceptance.md` / `spec.md` / `acceptance.md` / `review.md`。
  3. **P3-02**：`scripts/visual-stage5.mjs` 新增 4 个额外视口（`844x390`、`390x420`、`320x320`、`720x450`=1440×900 的 200% 缩放等效）与 12 个状态（6 个响应式状态 + 6 个下半部字段聚焦状态：源码 390/320/320×320/编辑 390、Agent 提示词 390、完全自主确认 390），总矩阵 `154 → 166`；`makeState` 支持 `focusCheck`，`collectGeometry`/`validateGeometry` 断言 `activeElement` 的 `aria-invalid=true` 且完整位于操作栏上沿以上、错误文案在视口内且位于操作栏上方；聚焦状态使用 `keepScroll` 保留滚动结果。
- 测试与验证（实际运行）：
  - 组件回归（先红后绿）：`AutomationPage.test.tsx` 新增 2 项（脚本源码 390/320、Agent 提示词与完全自主确认 390 的模拟几何断言），先失败（`scrollTop=0` / 聚焦仍落在审批下拉）后实现通过；文件 31/31。
  - Auth E2E：`e2e-auth/jobs.spec.ts` 新增真实 Server 移动端聚焦可见性回归（390×844 / 320×568，首个任务 4 项）；阶段 5 相关 4 spec `jobs`/`service-ops`/`conversation-workspace`/`settings-navigation` **13/13**（2.0m，端口 3750/3751）。
  - Prod E2E：同 4 spec production build **13/13**（1.0m，端口 3750）。
  - 视觉：`node scripts/visual-stage5.mjs` 与 `--skip-build` 复跑均 **166 状态全通过**：166/166 双哈希稳定、0 几何失败、79/79 对比度、0 秘密命中、12/12 原型并排（`manifest.commit=5a1fc988`）；`--scan-only` 为 `text=3 png=166 hits=0 passed`；6 个聚焦状态实测 active 底部（739/463/215/739/739/684）均 ≤ 操作栏上沿（775/499/251/775/775/775），错误文案底部均在操作栏上方。
  - 全量门禁：`pnpm check` 退出 0（biome 1093 文件 0 error；Web 141/962、Agent 8/80+1 skip、Server 229/1383+15 skip）；`pnpm build` 退出 0；`pnpm test:e2e` 28/28（15.9s）。
- 范围：未改服务端产品逻辑/契约/依赖/冻结原型/阶段 4 模块；未 push/合并/发布/改版本/进入阶段 6。
- 提交：`5a1fc988 fix(web): keep mobile validation focus visible above action bar (158)`；记录见 [acceptance.md §8](acceptance.md#8-第二轮独立验收纠偏2026-12-22保持-review) 与 [review.md §5](review.md#5-第二轮独立验收纠偏2026-12-22保持-review)。

### 第三轮独立验收复验与收口（2026-12-22）

- 状态：`done`（第三轮独立验收复验通过，人类负责人确认阶段 5 收口）。
- 复验：第二轮 P1-01/P3-01/P3-02 全部通过；独立真实浏览器手工 16/16（390/320/320×320 聚焦可见性、编辑态与 Agent 提示词/完全自主确认、中段时区对照、桌面 1440 焦点、390/899 `fixed` 与 900–1280 `static` 策略）；`pnpm check` 退出 0（Web 141/962、Agent 8/80+1 skip、Server 229/1383+15 skip）、`pnpm build`、Mock E2E 28/28、阶段 5 相关 Auth/Prod E2E 各 13/13、`visual-stage5.mjs` 166 状态双哈希稳定/0 几何失败/79 对比度/12 原型并排/秘密 0（`manifest.commit=ed89e302`）。详见 [acceptance.md §9](acceptance.md#9-最终验收)。
- 非阻塞观察：既有 `m2-poc` native watcher 并行偶发超时、阶段 3 `conversation-workspace` 8s 停止竞态偶发超时，均单跑/合并复跑通过；移动端聚焦脚本源码错误时，错误下方的脚本权限提示行可继续下滑完整阅读，记为可选视觉润色。
- 范围：未改服务端产品逻辑/契约/依赖/冻结原型/阶段 4 模块；未 push/合并 `main`/发布/改版本/进入阶段 6。收口提交仅更新文档。
