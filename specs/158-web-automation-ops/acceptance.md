# 158 验收记录 · Web 重构阶段 5（自动化与运维）

> 状态：**`review`**（工程实现、自检与全量门禁完成，等待独立审查整体验收；不自行正式收口）。
> 分支：`task/158-web-automation-ops`；基线：`e805f28a`（阶段 3 收口）；实现提交：AOP-1 `29e8facd`、AOP-2 `42c22e21`、AOP-3 `7cd429ad`、AOP-4 `3041de3d`、AOP-5 `066b6d98`、AOP-6 `70609d68`、AOP-7 `2ae02d26`、AOP-8（本记录所在提交）。
> 日期：2026-12-22；环境：macOS arm64，Node v24.22.2，pnpm 10.34.9，Playwright 1.65.0（Chromium headless），locale zh-CN / Asia/Shanghai，视觉 DPR 1、reduced-motion。
> 并行说明：阶段 4（`task/157-web-resources`）在另一 worktree；本切片未修改其资源布局、窗口、Tab 与资源业务模块。E2E/视觉/夹具使用独立端口 3750/3751 与 `mkdtemp` 隔离临时数据目录。

## 1. 进度

- AOP-1：`done`（2026-12-22，功能审计/规格/计划/任务/视觉验收方案；无业务代码）。
- AOP-2：`done`（2026-12-22，路由白名单/URL 构建/父级回退/导航 helpers；`appRoute.test` + `navigation.test` 相关 39 项通过）。
- AOP-3：`done`（2026-12-22，自动化列表/详情/分页/运行详情/动作/独立表单/草稿与未保存保护/管理入口切换；删除 `JobsDialog`；`AutomationPage.test` 26 项 + Web 全量通过）。
- AOP-4：`done`（2026-12-22，运维列表/详情/真实字段/告警/部署历史/控制确认/日志页跟随暂停返回/项目会话与草稿保护/管理入口切换；删除 `ServiceOpsDialog`；`OpsPage.test` 15 项 + 相关通过）。
- AOP-5：`done`（2026-12-22，旧弹窗/无引用 `AdminDialogShell` 清理、旧 mock 清理、`visual-stage2` 旧兼容状态退场、工作区跨自动化/运维连续性与图标轨/抽屉/设置管理组入口回归；相关 71 项通过）。
- AOP-6：`done`（2026-12-22，合成 PM2/部署/日志夹具注入；`jobs.spec.ts` 3 项、`service-ops.spec.ts` 3 项、`conversation-workspace.spec.ts` 2 项在端口 3750/3751 通过；更新移动运维入口）。
- AOP-7：`done`（2026-12-22，`visual-stage5.mjs` 完整 154 状态双哈希稳定/0 几何失败/79 对比度/12 原型并排/秘密 0；Review 修正日志页 PM2 命令位置与截图覆盖范围；详见 [review.md](review.md)）。
- AOP-8：`done`（2026-12-22，全量门禁、前序回归、回退演练、范围核查、文档与状态收尾；保持 `review` 等待独立验收）。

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
