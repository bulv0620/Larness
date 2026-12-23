# 158 验收记录 · Web 重构阶段 5（自动化与运维）

> 状态：**`done`**。2026-12-22 人类负责人确认阶段 5 收口，见[最终验收](#9-最终验收)。§2–§8 保留各轮当时的结果（`review` 等状态为历史记录）。
> 分支：`task/158-web-automation-ops`；基线：`e805f28a`（阶段 3 收口）；实现提交：AOP-1 `29e8facd`、AOP-2 `42c22e21`、AOP-3 `7cd429ad`、AOP-4 `3041de3d`、AOP-5 `066b6d98`、AOP-6 `70609d68`、AOP-7 `2ae02d26`、AOP-8（本记录所在提交）。
> 日期：2026-12-22；环境：macOS arm64，Node v24.22.2，pnpm 10.34.9，Playwright 1.65.0（Chromium headless），locale zh-CN / Asia/Shanghai，视觉 DPR 1、reduced-motion。
> 并行说明：阶段 4（`task/157-web-resources`）在另一 worktree；本切片未修改其资源布局、窗口、Tab 与资源业务模块。E2E/视觉/夹具使用独立端口 3750/3751 与 `mkdtemp` 隔离临时数据目录。

2026-12-23 已合入 `refactor/web-ui`，见[与阶段 4 的集成验收](../157-web-resources/acceptance.md#9-阶段-4-与-5-集成验收)。

## 1. 进度

- AOP-1：`done`（2026-12-22，功能审计/规格/计划/任务/视觉验收方案；无业务代码）。
- AOP-2：`done`（2026-12-22，路由白名单/URL 构建/父级回退/导航 helpers；`appRoute.test` + `navigation.test` 相关 39 项通过）。
- AOP-3：`done`（2026-12-22，自动化列表/详情/分页/运行详情/动作/独立表单/草稿与未保存保护/管理入口切换；删除 `JobsDialog`；`AutomationPage.test` 26 项 + Web 全量通过）。
- AOP-4：`done`（2026-12-22，运维列表/详情/真实字段/告警/部署历史/控制确认/日志页跟随暂停返回/项目会话与草稿保护/管理入口切换；删除 `ServiceOpsDialog`；`OpsPage.test` 15 项 + 相关通过）。
- AOP-5：`done`（2026-12-22，旧弹窗/无引用 `AdminDialogShell` 清理、旧 mock 清理、`visual-stage2` 旧兼容状态退场、工作区跨自动化/运维连续性与图标轨/抽屉/设置管理组入口回归；相关 71 项通过）。
- AOP-6：`done`（2026-12-22，合成 PM2/部署/日志夹具注入；`jobs.spec.ts` 3 项、`service-ops.spec.ts` 3 项、`conversation-workspace.spec.ts` 2 项在端口 3750/3751 通过；更新移动运维入口）。
- AOP-7：`done`（2026-12-22，`visual-stage5.mjs` 完整 154 状态双哈希稳定/0 几何失败/79 对比度/12 原型并排/秘密 0；Review 修正日志页 PM2 命令位置与截图覆盖范围；详见 [review.md](review.md)）。
- AOP-8：`done`（2026-12-22，全量门禁、前序回归、回退演练、范围核查、文档与状态收尾；后续经第三轮独立复验通过并收口，见 §9）。

## 2. 最终门禁（本轮实际运行）

| 命令 | 结果 |
|---|---|
| `pnpm check` | 退出码 0（最终复跑）：`check:artifacts` + `check-artifacts.test` + `biome ci`（Checked 1093 files，0 errors，456 条既有 warning，主要位于冻结原型 CSS/JS 及既有测试夹具）+ `pnpm typecheck` + `pnpm test`；Web 141 文件 / 956 项通过，Agent 8 文件 / 80 通过 + 1 跳过，Server 229 文件 / 1383 通过 + 15 跳过。 |
| `pnpm build` | 退出码 0（typecheck + server 四入口 + production web；保留既有 monaco/editor chunk 体积提示）。 |
| `pnpm test:e2e` | 退出码 0：**28/28 通过**（16.4s，Vite Mock）。 |
| `LARNESS_E2E_PORT=3750 LARNESS_E2E_PREVIEW_PORT=3751 pnpm test:e2e:auth` | 退出码 0：**71/71 通过**（13.0m，真实 Server + Vite dev + 虚拟认证器；首跑 68/71 的根因与夹具修正见 §3）。含 `jobs.spec.ts` 3/3、`service-ops.spec.ts` 3/3、`conversation-workspace.spec.ts` 2/2、`settings-navigation.spec.ts` 4/4 与前序回归。 |
| `LARNESS_E2E_PORT=3750 pnpm test:e2e:prod` | 退出码 0：**71/71 通过**（6.8m，真实 Server + production build）。 |
| `node scripts/visual-stage5.mjs` | 退出码 0：production build 后采集 **154 状态**；154/154 两次 SHA-256 一致；几何失败 0；对比度 **79/79**；秘密扫描 **3 文本 + 154 PNG 元数据 0 命中**；**12/12** 冻结原型并排图生成（`manifest.commit=2ae02d26`）。 |
| `node scripts/visual-stage5.mjs --scan-only` | 退出码 0：`text=3 png=154 hits=0 conclusion=passed`。 |

### 门禁过程中的失败与复跑（如实记录）

- 首次 `pnpm check`（AOP-7 提交后）因 8 个既有 Web 测试文件残留多余空行（AOP-5 删除旧弹窗 mock 时产生）报 biome format 错误；仅用 `biome check --write` 删除 8 个空行，无行为变化，重新运行退出码 0。
- 最终 `pnpm check` 一次复跑中 `apps/server/test/resources/m2-poc.test.ts` 的 `rejects file replacement and outside symlinks, detects watcher loss and rescans` 在并行负载下等待 15s 超时；该文件单独运行 **4/4 通过（1.75s）**，随后整仓 `pnpm check` 复跑退出码 0（Web 141/956、Agent 8/80+1、Server 229/1383+15）。属既有真实文件系统 watcher 时序偶发，未改断言。
- `test:e2e:auth` 首跑 **68 通过 / 3 失败**（`terminals.spec.ts` 2 项、`web-search.spec.ts` 1 项，均卡在 `registerPasskey` 点击“创建 Passkey”后等待 `workspace-home` 超时）。取证：失败截图显示“注册操作失败，请重试。”；WebAuthn challenge 未被消费；数据库中已有 67 条凭据、其中 65 条活跃，`registrationOptions` 将全部活跃凭据放入 `excludeCredentials`，Chromium 对超过 64 项的列表抛 `RangeError`。阶段 5 新增 6 个真实 E2E 后共享 Server 累计活跃 Passkey 首次超过 64。3 项失败用例在全新 Server 上单独复跑 **3/3 通过（1.3m）**。处理：不修改服务端产品逻辑；在测试夹具 `scripts/e2e-ipc.ts` 增加 `pruneDevices` 命令、`e2e-auth/support.ts` 在每个测试首次注册前撤销上一测试设备（当前测试的多页面 passkey 保持有效）；将产品侧限制登记为 [Q-121](../../docs/open-questions.md)。整包复跑 **71/71 通过**，随后 prod 整包 **71/71 通过**。

## 3. 视觉验收与原型对照

- 证据目录（本地、Git 忽略、不提交）：`.artifacts/visual/158/`：`screens/`（154 PNG）、`prototype-side-by-side/`（12 组）、`manifest.json`、`geometry-contrast-report.json`、`prototype-comparison.json`、`secret-scan.json`；局部运行写隔离的 `.artifacts/visual/158-partial/`（`--only state-ops-logs-390x844-light` 验证 `partial-pass`，不覆盖完整证据）。
- 状态分布：`viewport-theme` 72（9 视口 320×568/375×812/390×844/430×932/768×1024/1024×768/1280×800/1440×900/1920×1080 × 浅/深 × 自动化/运维 列表/详情）、`system-theme` 4、`breakpoints` 12（视口 899↔900、内容容器 1131↔1132）、`safe-area` 3、`states` 52、`dialogs` 7、`regression` 4（阶段 1–3 代表状态）；主题分布 light 105 / dark 45 / system-light 2 / system-dark 2。
- 覆盖：自动化列表/详情/新建/编辑/字段错误/缺失/空/加载/错误/删除确认/失败运行详情/长文本；运维列表/详情/部署历史/命名空间告警/异常/停止与重启确认/日志页/日志暂停/日志错误与截断/缺失/空/错误/长文本；阶段 1–3 设置首页、移动设置、外观面板与工作区代表回归。
- 自动检查：无横向溢出；桌面侧栏 232px 与内容容器；双栏/单列断点；标题 26/32、移动 32/38、紧凑 17/22、详情 22；行高 ≥68/54；图标 30×30；Switch 46×28 与日志 38×23；确认框 380px/22px；表单输入 46px/卡片 18px；79 项 alpha 合成 WCAG 对比度全部通过（含深色日志区）。
- 实际查看（Review 自检）：桌面 1440 自动化列表/详情/编辑/删除确认/运维列表/详情/停止确认/日志页；移动 390 自动化列表/详情/创建/编辑/字段错误/删除确认/失败运行详情/运维列表/详情/日志/日志暂停/空态；320 长文本与缺失状态；深色自动化详情/编辑与运维详情；阶段 1–3 回归代表；并排图 `d-auto-detail`、`m-auto-list`、`m-auto-edit`、`d-ops-detail` 等。发现与修正（日志页隐藏“本机 PM2 查询命令”折叠条、失败运行截图滚动定位、夹具固定时间/排序与确定性渲染参数消除偶发 1 级像素差异）已记录于 [review.md](review.md)。
- 已知原型与真实契约差异（以真实 DTO 为准，见 [feature-inventory.md](feature-inventory.md#6-原型与正式差异登记按实施约束-12--62)）：原型自然语言计划由真实五字段 Cron/间隔+时区替代；运维端口/运行时长/重启次数/内存/CPU/启动命令在真实 DTO 不存在，改用真实项目/PM2 名/版本/来源/命名空间/PID/健康检查/最近观察/部署历史；自动化表单保留全部既有真实字段（移动首屏主操作自然滚动可达）。

## 4. 验收场景与证据（spec §5 A1–A9）

| 场景 | 证据 |
|---|---|
| A1 自动化列表/详情/主从 | `AutomationPage.test`（26 项：真实加载/错误/空、主从 899↔900、独立开关 PATCH 不触发行、详情真实字段、立即运行/取消/禁用、分页/运行选择/缺失运行/失败重跑、删除确认与失败、会话跳转、长内容与异步隔离）；`appRoute.test`/`navigation.test`；`e2e-auth/jobs.spec.ts` 3 项；视觉 72 主矩阵 + 状态/断点/安全区状态。 |
| A2 运行历史、详情与重跑 | `AutomationPage.test` 游标分页/运行选择 replace/失败运行重新运行（复用 `POST /api/jobs/:id/run`）/错误映射；`jobs.spec.ts` 真实运行、取消、运行详情输出、刷新保持；视觉失败运行详情。 |
| A3 创建/编辑、校验、草稿 | `AutomationPage.test` 表单全部字段与显式约束、模型目录失败仍可提交、自主确认、字段错误就地+聚焦、服务端 `VALIDATION_ERROR`、防重复、保存失败保留、草稿 `mode+taskId` 绑定与缺失/不一致错误、A→B 隔离、保存/取消/前进读取最新、浏览器历史未保存保护、正文不入 URL；`jobs.spec.ts` 真实创建/校验/编辑 A/前进再编辑/B 不变/未保存离开/直达缺失与非法参数规范化/移动 390 无溢出；视觉新建/编辑/错误/缺失/320 长文本/深色。 |
| A4 运维列表/详情/部署历史 | `OpsPage.test`（15 项：真实加载/错误/空、未关联服务、PM2 命令、真实字段且无假字段、命名空间不一致与 `PM2_MISSING` 告警、部署历史加载/错误重试/空、主从 899↔900、移动导航）；`service-ops.spec.ts` 真实列表/未关联/PM2 命令/部署历史/直达与缺失；视觉运维 72 主矩阵 + 状态/断点/深色。 |
| A5 运维控制、日志与失败路径 | `OpsPage.test` 启动直接、停止/重启 `ConfirmDialog` 取消不发请求、请求体 `expectedPm2Name`/`requestKey`/`confirmed:true`/CSRF、pending/禁用、失败 Toast 与刷新、实体消失、日志页跟随/暂停/回到最新/截断/错误重试/返回保留、项目会话入口与草稿；`service-ops.spec.ts` 真实控制成功/取消/失败稳定文案/日志页/项目会话与认证失效卸载；视觉确认框/日志页/日志暂停/错误/截断/空。 |
| A6 路由、历史、直达与入口 | `appRoute.test`/`navigation.test` 白名单、非法参数规范化、URL builders、父级回退、push/replace/depth/meta、直达回退；`WorkspaceContinuity.test`、`ProjectSidebar.test`、`ManagementPage.test`、`ManagementSidebar` 相关回归（设置首页移动管理组、图标轨/展开/抽屉入口、管理侧栏 DOM 保持、路由切换工作区 hidden+inert）；真实 E2E 直达/刷新/前进后退/规范化；视觉 899↔900 与 1131↔1132。 |
| A7 失败、权限、并发与安全 | 组件与真实 E2E 覆盖 401/403/404/409/429 与失败重试/防重复/失败不假成功；`rg` 确认 `apps/web/src`、`e2e`、`e2e-auth`、`scripts` 无 `JobsDialog`/`ServiceOpsDialog`/`jobs-dialog`/`service-ops-dialog` 活动引用；视觉秘密扫描 0 命中；既有认证失效清理与 CSRF 由共用 `apiFetch`/全局清理保持。 |
| A8 连续性、旧弹窗退场与回归 | `WorkspaceContinuity.test` 覆盖自动化/运维路由下工作区 hidden+inert、同一 DOM/输入/WS 订阅、图标轨/抽屉/设置管理组入口；相关旧 mock 全部移除；`e2e-auth` 全量 71/71（含 `conversation-workspace`、`settings-navigation`、`draft/send/policy continuity`、`memory`、`web-search`、`files`、`git`、`terminals` 等前序回归）；生产构建 E2E 71/71。 |
| A9 视觉与工程门禁 | 本文件 §2–§3；production build 双哈希稳定/几何/对比度/原型并排/秘密扫描；`pnpm check`、`pnpm build`、三套 E2E、回退演练见 §5。 |

## 5. 回退演练与范围核查

- 回退演练：在隔离临时 worktree（detached HEAD `2ae02d26`）执行 `git revert --no-commit 29e8facd^..HEAD`，退出码 0、无冲突；`git diff --quiet e805f28a` 与 `git diff --cached --quiet e805f28a` 均为 0，索引与工作树精确回到阶段 3 收口树 `e805f28a`。演练 worktree 已移除。AOP-8 自身仅含验收文档、状态更新、格式修正（8 个测试文件删除多余空行）与 E2E 测试夹具（`scripts/e2e-ipc.ts`、`e2e-auth/support.ts`），不改变业务行为。
- 范围核查（`git diff --name-only e805f28a..HEAD` 排除 AOP-8 后）：未修改 `apps/server/**` 产品逻辑、`packages/shared/**`、`docs/contracts/**`、`docs/prototypes/**`、`package.json`/`pnpm-lock.yaml`/各包依赖、阶段 4 资源模块（`features/files|git|terminals|services`、窗口、`ProjectResourceSidebar`、`windowStore`、`workspace-v321.css` 等）。前端共享改动仅 `packages/ui/src/switch.tsx` 增加可选 `size="sm"` 日志跟随尺寸、管理原语 `ManagementPrimitives.tsx`、管理壳/侧栏/入口接线与导航路由；测试夹具改动仅 `scripts/e2e-server.ts`、`scripts/e2e-ipc.ts`、`e2e-auth/support.ts`、`scripts/visual-stage2.mjs`（撤下不存在的旧兼容弹窗状态）、`scripts/visual-stage5.mjs`（新增）。
- 文档：`specs/158-web-automation-ops/{spec,plan,tasks,feature-inventory,visual-acceptance,acceptance,review}.md`、`specs/ROADMAP.md`、`specs/README.md`、`STATUS.md`；新增 [Q-121](../../docs/open-questions.md)（Chromium `excludeCredentials` 64 项上限）。未修改 ADR、未 bump 版本、未打 tag、未 push、未合并 `main`、未发布、未进入阶段 6。

## 6. 未验证项与后续

- 真机/真实输入（既有 Q13，保留至发布前补验）：真实 iOS Safari / Android Chrome、真实软键盘与输入法组合、系统返回手势、非零安全区、读屏与 200% 缩放；本切片 Chromium 视口/主题/安全区为模拟验证，不冒充真机验收。
- 验收夹具使用隔离真实 Server + 虚拟认证器 + 合成 PM2/部署/日志/任务数据与 FakeProvider；未在验收内启动真实 PM2 守护进程、真实付费模型 Provider 或真实远程 HTTPS 反代/跨主机环境。
- [Q-121](../../docs/open-questions.md)：活跃 Passkey 超过 64 时 Chromium 注册失败属既有认证实现边界，阶段 5 按范围未修改服务端；E2E 夹具每测试清理上一测试设备以隔离共享 Server 累计状态，产品侧策略待后续认证切片评估。
- 阶段 4（资源布局/窗口/服务模块）在独立 worktree 并行实施，本切片只验证阶段 1–3 回归，不宣称阶段 4 完成。

## 7. 独立验收非阻塞改进（2026-12-22，保持 review）

> 基线 `dc15dfad`；实现提交 `2e0338d6 fix(web): address phase 5 acceptance improvements (AOP-8)`（功能、组件测试与 `scripts/visual-stage5.mjs` 几何门禁）；文档提交见本记录所在提交。仅处理独立验收列出的 4 项非阻塞改进；切片状态保持 `review`，未改服务端产品逻辑/契约/依赖/冻结原型/阶段 4，未 push/合并 `main`/发布/改版本/进入阶段 6。

| 项 | 独立验收发现 | 处理 | 验证 |
|---|---|---|---|
| 1 | 移动端自动化新建/编辑长表单的主操作区在长表单底部，需要滚到末尾 | `AutomationForm` 在 <900px 将操作区改为 `fixed inset-x-0 bottom-0` 全宽底部吸附栏（`role="group"`/`表单操作`、`data-testid="automation-form-actions"`、左右/底部安全区 padding、保存/取消 `min-h-11` ≥44px）；表单卡片移动端底部 `pb-8` 预留操作栏空间；桌面 `min-[900px]:static` 保持原内联布局；保存/取消与未保存离开保护不变 | `AutomationPage.test` 29/29（含移动操作栏、安全区 class、44px、保存/取消、未保存确认）；视觉 390/320 创建/编辑/错误状态固定栏贴底、按钮 44×44、无横向溢出、最大滚动态最后控件 clearance 55–61.5px；实看 `state-auto-create-390x844-light`、`state-auto-edit-390x844-light`、`state-auto-create-320x568-light`、`state-auto-create-1440x900-light` |
| 2 | 桌面端运维“本机 PM2 查询命令”折叠条横跨整个内容区 | `OpsPage` 将 `pm2Details` 放入 `ops-list-column`（桌面 300–350px 左列；移动列表同列；移动详情保留详情下方；日志页不渲染） | `OpsPage.test` 16/16（列内包含 + 日志隐藏）；视觉 `ops-list/detail-1440x900-light`（及异常/空态）PM2 rect 宽 350px = 列宽 350px 且不越界，所有 `ops-logs` 状态 `pm2-command=null`；实看桌面运维列表/详情与日志页截图 |
| 3 | `RATE_LIMITED`/`CONFLICT` 下立即运行与重新运行按钮错误后立即恢复可点 | `AutomationDetail` 增加 `runBlock` 可恢复禁用态，两按钮共享禁用：`CONFLICT` 保持到新 detail/runs 快照无活动运行，`RATE_LIMITED` 不立即刷新、等既有轮询新快照恢复；不新增接口、不写死冷却时长、不伪造倒计时 | `AutomationPage.test` 新增 2 项覆盖 429/409、两按钮禁用、无自动重试/倒计时文本、下一快照恢复；既有真实 auth E2E 12/12 无回归 |
| 4 | `MemoryPage.test.tsx` 并行时序偶发失败 | 仅调整测试等待，未改 `MemoryPage.tsx` 产品行为：`configure({ asyncUtilTimeout: 5_000 })`；pending mutation 后先等按钮 enabled；两处固定 20ms sleep 改为 `act(resolve...)` + 等待列表查询失效刷新；同套件 `AutomationPage.test` 既有 URL 子串等待改完整路径匹配 | `MemoryPage.test` 21/21；单文件连续 10/10 通过；与 AutomationPage/OpsPage/ManagementPage 并行混合 5/5 通过（72/72）。此前并行压测偶发来自 disabled 按钮点击与固定 20ms 等待，修正后无不稳定复现 |

### 7.1 本轮验证命令与结果

| 命令 | 结果 |
|---|---|
| `pnpm --filter @larness/web test:file src/features/jobs/AutomationPage.test.tsx src/features/serviceOps/OpsPage.test.tsx src/features/settings/memory/MemoryPage.test.tsx` | 3 文件 66 项通过（AutomationPage 29、OpsPage 16、MemoryPage 21）；`pnpm --filter @larness/web typecheck` 与对应 biome 检查通过 |
| `pnpm check` | 退出码 0：`check:artifacts` + `check-artifacts.test` + `biome ci`（Checked 1093 files，0 errors；既有 warning 保留）+ `pnpm typecheck` + `pnpm test`；Web 141 文件 / **960** 项通过，Agent 8 文件 / 80 通过 + 1 跳过，Server 229 文件 / 1383 通过 + 15 跳过 |
| `pnpm build` | 退出码 0（typecheck + server 四入口 + production web；既有 monaco/editor chunk 体积提示保留） |
| `LARNESS_E2E_PORT=3750 LARNESS_E2E_PREVIEW_PORT=3751 pnpm test:e2e:auth jobs.spec.ts service-ops.spec.ts conversation-workspace.spec.ts settings-navigation.spec.ts` | 退出码 0：**12 passed (1.8m)**（jobs 3、service-ops 3、conversation-workspace 2、settings-navigation 4；真实 Server + Vite dev + 虚拟认证器，临时数据目录） |
| `node scripts/visual-stage5.mjs` | 退出码 0：production build 后采集 **154 状态**；154/154 双哈希稳定；几何失败 0；对比度 79/79；秘密扫描 3 文本 + 154 PNG 元数据 0 命中；12/12 冻结原型并排生成（`manifest.commit=2e0338d6`）；新增操作栏 fixed/bottom/安全区/44px/底部预留/最大滚动 clearance 与 PM2 列表列宽度/日志隐藏断言通过 |
| `node scripts/visual-stage5.mjs --scan-only` | 退出码 0：`text=3 png=154 hits=0 conclusion=passed` |

### 7.2 实际查看与范围

- 实看本轮重拍截图：移动 `state-auto-create-390x844-light`、`state-auto-edit-390x844-light`、`state-auto-create-320x568-light`（底部吸附栏贴底、安全区内边距、按钮 44px、320 无横向溢出）、桌面 `ops-list-1440x900-light`、`ops-detail-1440x900-light`（PM2 折叠条与左列同宽，不再跨右列）、`state-ops-logs-1440x900-light`（日志页无 PM2 折叠条），以及桌面创建表单保持原内联操作行。
- 变更范围：`apps/web/src/features/jobs/{AutomationForm,AutomationDetail,AutomationPage.test}.tsx`、`apps/web/src/features/serviceOps/{OpsPage,OpsPage.test}.tsx`、`apps/web/src/features/settings/memory/MemoryPage.test.tsx`（测试等待 only）、`scripts/visual-stage5.mjs`（验收脚本新断言）；文档 `specs/158-web-automation-ops/{tasks,acceptance,review}.md`。未改 `apps/server/**`、`packages/shared/**`、`docs/contracts/**`、`docs/prototypes/**`、依赖/锁文件、阶段 4 资源模块；未新增 API/DB/WS/IPC/配置键。
- 未验证项延续 Q13（真实 iOS Safari/Android Chrome、真实软键盘/IME/系统返回、非零安全区、读屏等留发布前补验）；视觉安全区为 Chromium CSS 变量模拟，不作为真机验收。

## 8. 第二轮独立验收纠偏（2026-12-22，保持 review）

> 基线 `3a3d23c9`；实现/测试/脚本提交 `5a1fc988 fix(web): keep mobile validation focus visible above action bar (158)`；文档提交见本记录所在提交。只处理第二轮独立验收 P1-01、P3-01、P3-02；切片状态保持 `review`，未改服务端产品逻辑/契约/依赖/冻结原型/阶段 4 模块，未 push/合并 `main`/发布/改版本/进入阶段 6。

### 8.1 问题与处理

| 项 | 第二轮独立验收发现 | 处理 | 验证 |
|---|---|---|---|
| P1-01（必改） | 移动端 390×844/320×568 点击底部操作栏提交后，脚本源码等下半部字段首错聚焦只调用 `focus({ preventScroll: false })`，控件与错误被固定操作栏/视口遮挡，页面看起来无反应 | `AutomationForm` 改用 `useLayoutEffect` 在错误 DOM 提交后执行聚焦请求；`focusJobField()` 仅在操作栏实际 `position: fixed`（视口 <900px）时 `preventScroll` 聚焦并按 `manage-scroll` 可见区与固定栏上沿（保留 12px 间距）滚动目标控件 + `aria-describedby` 错误；桌面非固定路径保持原行为。完全自主复选框改用真实动态 id 聚焦并补 `aria-invalid`/`aria-describedby`/错误 `id`；覆盖脚本源码、Agent 提示词、完全自主确认、编辑态 | 先红后绿组件回归 `AutomationPage.test` 31/31（新增 2 项）；新增真实 Server E2E 回归 `jobs.spec` 390/320 通过；视觉 6 个聚焦状态几何实测 active 底部均完整位于操作栏上沿以上、错误文案均在视口内且不被遮挡；390/320 截图实看确认焦点与“请填写脚本源码”可见 |
| P3-01 | 900–1131px 单列桌面（含 1024）表单操作栏仍为 static、提交按钮在首屏外，与移动吸附行为不一致 | 明确策略：**仅视口 <900px** 使用固定底部吸附操作栏；900–1131px 单列桌面与 ≥1132px 桌面保持表单内联操作行（提交按钮随表单末尾滚动可达，不跨侧栏吸附）。同步 `visual-acceptance.md`、`spec.md`、`acceptance.md`、`review.md` | 视觉既有 `state-auto-edit-1024x768-light` 仍按桌面内联断言通过；文档与脚本 `expectedPosition = width < 900 ? "fixed" : "static"` 一致 |
| P3-02 | `visual-acceptance.md` / `spec.md` 声明覆盖横屏 844×390、短视口 390×420/320×320、200% 缩放，但脚本 154 状态未包含 | `scripts/visual-stage5.mjs` 新增 `844x390`、`390x420`、`320x320`、`720x450`（1440×900 的 200% 缩放等效 CSS 视口）与 12 个状态（6 响应式：自动化新建/运维列表在横屏、短视口与 200% 等效；6 聚焦：源码 390/320/320×320/编辑 390、Agent 提示词 390、完全自主确认 390）；新增 `focusCheck` 几何断言（activeElement 的 `aria-invalid=true` 且完整位于固定栏上沿以上、错误文案在视口内且位于固定栏上方）；聚焦状态 `keepScroll` 保留滚动位置 | 视觉矩阵 **166 状态**（原 154 + 12），两次采集 166/166 双哈希一致；几何失败 0；聚焦状态全部通过；`--scan-only` `text=3 png=166 hits=0 passed` |

### 8.2 本轮验证命令与结果

| 命令 | 结果 |
|---|---|
| `pnpm --filter @larness/web test:file src/features/jobs/AutomationPage.test.tsx` | 31/31 通过（新增 2 项；实现前失败原因分别为 `scrollTop=0` 与焦点落在审批下拉而非复选框） |
| `pnpm check` | 退出码 0：`check:artifacts` + `check-artifacts.test` + `biome ci`（Checked 1093 files，0 errors，456 warnings/21 infos 为既有）+ `pnpm typecheck` + `pnpm test`；Web 141 文件 / **962** 项通过，Agent 8 文件 / 80 通过 + 1 跳过，Server 229 文件 / 1383 通过 + 15 跳过 |
| `pnpm build` | 退出码 0（typecheck + server 四入口 + production web；既有 monaco/editor chunk 提示保留） |
| `pnpm test:e2e` | 退出码 0：**28/28 通过**（15.9s，Vite Mock） |
| `LARNESS_E2E_PORT=3750 LARNESS_E2E_PREVIEW_PORT=3751 pnpm test:e2e:auth jobs.spec.ts service-ops.spec.ts conversation-workspace.spec.ts settings-navigation.spec.ts` | 退出码 0：**13 passed (2.0m)**（jobs 4、service-ops 3、conversation-workspace 2、settings-navigation 4；含新增 `scrolls mobile lower-field validation errors above the fixed form action bar`） |
| `LARNESS_E2E_PORT=3750 pnpm test:e2e:prod jobs.spec.ts service-ops.spec.ts conversation-workspace.spec.ts settings-navigation.spec.ts` | 退出码 0：**13 passed (1.0m)**（production build，同 4 个阶段 5 相关 spec） |
| `node scripts/visual-stage5.mjs` | 退出码 0：production build 后采集 **166 状态**；166/166 双哈希稳定；几何失败 0；对比度 79/79；秘密扫描 3 文本 + 166 PNG 元数据 0 命中；12/12 冻结原型并排生成；矩阵分布 `viewport-theme 72 / system-theme 4 / breakpoints 12 / safe-area 3 / states 58 / responsive 6 / dialogs 7 / regression 4` |
| `node scripts/visual-stage5.mjs --skip-build` | 退出码 0：166 状态复跑全通过，`manifest.commit=5a1fc988`；新增聚焦几何断言全部通过：active 底部/操作栏上沿为 739/775、463/499、215/251、739/775、739/775、684/775，错误文案底部 763/487/239/763/763/763 均在其上方 |
| `node scripts/visual-stage5.mjs --scan-only` | 退出码 0：`text=3 png=166 hits=0 conclusion=passed` |

### 8.3 实看与范围

- 实看本轮截图：`state-auto-invalid-source-create-390x844-light`、`state-auto-invalid-source-short-320x320-light`、`state-auto-invalid-approval-390x844-light`（焦点控件与错误文案均显示在固定操作栏上方，操作栏贴底未遮挡）、`state-auto-create-844x390-light`、`state-auto-create-720x450-light`（横屏/200% 等效无横向溢出与操作可达）。
- 变更范围：`apps/web/src/features/jobs/{AutomationForm.tsx,AutomationPage.test.tsx}`、`e2e-auth/jobs.spec.ts`、`scripts/visual-stage5.mjs`；文档 `specs/158-web-automation-ops/{spec,visual-acceptance,tasks,acceptance,review}.md`、`specs/ROADMAP.md`、`specs/README.md`、`STATUS.md`。未改 `apps/server/**`、`packages/shared/**`、`docs/contracts/**`、`docs/prototypes/**`、依赖/锁文件、阶段 4 资源模块。
- 未验证项延续 Q13（真实 iOS Safari/Android Chrome、真实软键盘/IME/系统返回、非零安全区、读屏等留发布前补验）；视觉 200% 为 `720×450` CSS 视口等效布局验证，非真实浏览器缩放控件验收。

## 9. 最终验收

2026-12-22，第三轮独立验收复验通过，人类负责人确认阶段 5 正式收口。自动化与运维已迁入管理空间正式页面（列表/详情/运行历史/草稿表单/部署历史/日志页/人工控制确认，旧 `JobsDialog`/`ServiceOpsDialog` 退场），AOP-1～AOP-8 全部 `done`。

### 复验范围与结果

独立复验候选 `ed89e302`（功能纠偏提交 `5a1fc988`，本收口提交仅更新文档），使用隔离真实 Server、虚拟认证器、临时数据目录与 production web build。本地独立报告与证据在 `.artifacts/reports/158/review3/`（Git 忽略，不提交）。

| 范围 | 结果 |
|---|---|
| 第二轮问题复核 | P1-01：390×844/320×568/320×320 短视口脚本源码、390×844 编辑态脚本源码、Agent 提示词、完全自主确认错误均聚焦目标控件并滚动到固定操作栏上沿以上，`aria-invalid=true`，无横向溢出；P3-01：390/899 `fixed`，900/1024/1131/1132/1280 `static`，提交按钮 44px 且滚动到底可点击；P3-02：视觉矩阵 166 状态，含横屏/短视口/200% 等效与 6 个聚焦状态 |
| 业务与连续性 | 独立真实浏览器手工 16/16 通过（含中段时区字段对照、桌面 1440 焦点对照），`pageErrors=0`，URL/localStorage/DOM 无秘密；`AutomationPage.test` 31/31；Mock E2E 28/28；阶段 5 相关 Auth/Prod E2E 各 13/13（`jobs`/`service-ops`/`conversation-workspace`/`settings-navigation`） |
| 工程与回退 | `pnpm check` 最终退出 0（Web 141/962、Agent 8/80+1 跳过、Server 229/1383+15 跳过）；`pnpm build` 退出 0。复验中一次 Server `m2-poc` 既有 watcher 用例并行下超时，单跑 4/4 通过，最终整仓复跑通过。回退演练与范围核查沿用 §5：AOP-1～AOP-7 逆序 revert 精确回到 `e805f28a`，未改服务端产品逻辑/契约/依赖/冻结原型/阶段 4 模块 |
| 视觉与证据 | `visual-stage5.mjs` 166/166 双哈希稳定、0 几何失败、对比度 79/79、12/12 冻结原型并排、秘密扫描 3 文本 + 166 PNG 0 命中；`--scan-only` 0 命中；实看 6 个聚焦、6 个额外视口与 1024 桌面状态及独立手工截图。完整 Auth/Prod 71/71 来自 §2（AOP-8）记录，本轮未重复运行全量 |

### 非阻塞观察与发布前补验

- 既有测试时序偶发（非本次修复引入）：`m2-poc.test.ts` native watcher 负载下超时、`conversation-workspace.spec.ts` 8s 合成 Provider 停止竞态超时；单跑与合并复跑均通过，后续按需加固。
- 移动端聚焦脚本源码错误时，紧随错误下方的脚本权限提示行在固定操作栏上方仅部分可见，继续下滑可完整阅读；目标控件与错误文案完整可见，作为可选视觉润色保留。
- 发布前补验沿用 Q13：真实 iOS Safari / Android Chrome、真实软键盘与输入法、系统返回手势、非零安全区设备、读屏与真实 200% 浏览器缩放；视觉 200% 为 720×450 等效 CSS 视口验证。Q-121（活跃 Passkey 超过 64 项的既有认证实现边界）保留跟踪。
- 本次收口仅更新文档，未改代码/契约/依赖/冻结原型/阶段 4 模块；未推送、合并 `main`、发布、改版本或进入阶段 6。
