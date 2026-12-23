# 158 Review 自检记录（阶段 5 视觉与交互）

- 日期：2026-12-22
- 分支：`task/158-web-automation-ops`
- 环境：macOS arm64，Node v24.22.2，pnpm 10.34.9，Playwright 1.65.0（Chromium，无 GPU 的确定性启动参数），locale zh-CN / Asia/Shanghai / DPR 1 / reduced-motion；production web build；隔离真实 Server（端到端夹具 + 固定 `VISUAL_NOW` 合成任务/服务数据）+ 虚拟认证器；端口 3750/3751；数据目录 `mkdtemp` 临时目录。
- 视觉证据（本地、不提交）：`.artifacts/visual/158/{screens,prototype-side-by-side,manifest.json,geometry-contrast-report.json,prototype-comparison.json,secret-scan.json}`；局部证据：`.artifacts/visual/158-partial/`。

## 1. 覆盖与结果

- 154 状态：9 正式视口 × 浅/深 × 自动化/运维 列表/详情矩阵（72）+ 系统主题（4）+ 视口/容器断点 899/900/1131/1132（16）+ 安全区（3）+ 自动化新建/编辑/字段错误/缺失/空/错误/加载/删除确认/失败运行详情/长文本（约 35）+ 运维部署/命名空间/异常/停止与重启确认/日志页/日志暂停/日志错误空截断/缺失/空/错误/加载/部署历史错误空/长文本（约 32）+ 阶段 1–3 代表回归（4）。
- 两次独立采集 SHA-256：154/154 一致；几何断言 0 失败；设计 token + 日志对比度 79/79 通过；秘密扫描 3 个文本 + 154 张 PNG 元数据 0 命中；12 组冻结原型并排图全部生成。
- 实看截图：桌面 1440 自动化列表/详情/编辑/删除确认、运维列表/详情/停止确认、日志页；移动 390 自动化列表/详情/创建/编辑/字段错误/删除确认/失败运行详情、运维列表/详情/日志/日志暂停/空态；320 长文本（任务名/源码/PM2 名/项目名）、缺失状态；深色自动化详情/编辑/运维详情；阶段 1–3 回归代表状态；并排图 `d-auto-detail`、`m-auto-list`、`m-auto-edit`、`d-ops-detail` 等。
- 未逐张查看全部 154 张（视口矩阵的同状态跨视口与 theme 变体按代表状态实看 + 自动几何/对比度断言覆盖）；已逐张查看上述关键与边界状态。

## 2. 发现与修正

| 发现 | 处理 | 复验 |
|---|---|---|
| 日志独立页仍显示“本机 PM2 查询命令”折叠条，桌面日志页出现宽条、移动多余占位，且原型日志页无此内容 | `OpsPage` 仅在列表/详情显示 PM2 命令（日志页隐藏；详情/列表仍保留入口与真实目录） | 重新构建 production，重拍日志页/详情状态；`OpsPage.test` 与 E2E 通过 |
| 视觉 harness 初版在截取“失败运行详情”时滚动回顶部，截不到运行详情卡片 | harness 增加 `keepScroll` 状态选项，交互滚动到运行详情后再截图 | 重拍 `state-auto-run-failed-390x844-light` 实看：运行详情、错误/输出/重新运行按钮完整可见 |
| 初版 harness 对隐藏工作区/侧栏的同名文本取 first 导致等待隐藏节点；项目名异步加载导致自动化详情偶发不一致 | 等待仅匹配可见节点；交互等待项目名/运行行/日志加载完成后截图；`/api/service-ops/services` 在证据夹具层固定排序与时间，避免真实服务对账刷新造成顺序/相对时间抖动 | 154/154 双哈希稳定 |
| 高并发下个别状态出现 1 个通道值差 1 的文本抗锯齿像素差异（21–22 像素） | Chromium 启动增加确定性渲染参数（关闭 LCD/亚像素字体、GPU、线程/部分栅格等）并在证据样式禁用动画/过渡/几何精度文本；不改变产品代码 | 连续完整运行 154/154 哈希一致 |
| 移动自动化/运维列表真实 Cron/时区副文字换行（2 行）与原型自然语言计划单行不同 | 保持真实五字段 Cron/间隔+时区显示（不引入原型自然语言解析）；允许副文字自然换行不截断主标题 | 视觉差异记录于 [feature-inventory §6](feature-inventory.md#6-原型与正式差异登记按实施约束-12--62) |
| 运维原型端口/运行时长/重启次数/内存/CPU/启动命令在真实 DTO 不存在 | 不展示假字段，改用真实项目/PM2 名/版本/来源/命名空间/PID/健康检查/最近观察/部署历史；记录差异 | 视觉与 E2E 断言未出现不存在字段 |
| 自动化真实表单字段多于原型 3 字段，移动首屏主操作在折叠下方 | 保持全字段真实业务能力与自然滚动（桌面 760px 单列卡片、移动 16px 输入/46px 控件/18px 圆角）；无横向溢出；独立验收后将移动主操作区改为底部吸附栏（见 §4） | 320/390/1440/深色实看与几何断言；§4 重拍 154 状态通过 |

## 3. 回归与边界

- 阶段 1/2 设置首页、移动设置、外观底部面板、阶段 3 移动工作区代表状态截图无意外样式污染；几何/对比度检查（含管理页标题 26/32、详情 22、移动标题 32/紧凑 17、侧栏 232/移动隐藏、列表行 ≥68、图标 30、开关 46×28 与日志 38×23、弹窗 380/22px、表单输入 46px/卡片 18px）通过。
- 秘密：全部状态检查 DOM/URL/localStorage 不含 `sk-e2e`/CSRF/cookie 泄漏；证物文本与 PNG 元数据扫描 0 命中。
- 局部运行 `--only state-ops-logs-390x844-light` 写 `.artifacts/visual/158-partial/` 并标记 `partial-pass`，未修改完整 `.artifacts/visual/158/`；`--scan-only` 0 命中。
- 未验证（按 Q13 留发布前补验）：真实 iOS Safari/Android Chrome、真实软键盘/IME/系统返回手势/非零安全区/读屏；Chromium 视口/主题/安全区模拟不作为真机验收。真实 PM2 守护进程与真实付费模型不在验收夹具内（使用隔离合成夹具与真实 Server API 逻辑）。

> AOP-8 最终门禁复跑（含完整视觉脚本、三套 E2E、回退演练与范围核查）记录见 [acceptance.md](acceptance.md)。

## 4. 独立验收非阻塞改进（2026-12-22，保持 review）

独立验收列出的 4 项非阻塞改进已按先失败测试后最小实现处理并在本地提交 `2e0338d6`（功能/测试/验收脚本）；切片保持 `review`，未改服务端/契约/依赖/冻结原型/阶段 4 模块，未 push/合并/发布。

| 独立验收发现 | 处理 | 复验 |
|---|---|---|
| 移动端自动化新建/编辑长表单的主操作区位于长表单底部，滚动到末尾才可操作 | `AutomationForm` 在 <900px 将主操作区改为固定在视口底部的全宽安全区操作栏（`role="group"`/`aria-label="表单操作"`、`data-testid="automation-form-actions"`、`fixed inset-x-0 bottom-0`、左右与底部 `var(--ds-safe-*)` padding、保存/取消 `min-h-11` ≥44px）；表单卡片移动端底部 `pb-8` 预留空间，最大滚动时最后控件与操作栏仍有正间距；桌面 `min-[900px]:static` 保持原内联布局；保存/取消、草稿与未保存离开确认不变 | `AutomationPage.test` 29/29（新增移动操作栏/安全区/44px/保存取消/未保存确认与限流/冲突禁用恢复）；完整视觉 154 状态中移动表单固定栏贴底、按钮 44×44、320 无横向溢出、最大滚动态最后控件 clearance 55–61.5px；实看 390 创建/编辑、320 创建、1440 创建与深浅色状态 |
| 桌面端运维“本机 PM2 查询命令”折叠条横跨整个内容区 | `OpsPage` 将 PM2 折叠条收进 `ops-list-column`：桌面双栏位于左侧列表列（300–350px）内；移动列表在同一列内；移动详情保留在详情下方；日志页分支不渲染 | `OpsPage.test` 16/16（新增列内包含与日志隐藏断言）；完整视觉 `ops-list-1440/detail-1440` 的 PM2 命令 rect 宽 350px = 列表列 350px 且不越右边界；所有 `ops-logs` 状态 `pm2-command=null`；实看桌面运维列表/详情与日志页截图 |
| `RATE_LIMITED` / `CONFLICT` 下立即运行与重新运行按钮在错误后立刻恢复可点，可被连续点击 | `AutomationDetail` 为这两类错误增加 `runBlock` 可恢复禁用态：两个按钮共享禁用；`CONFLICT` 保持到 detail/runs 新快照确认无活动运行，`RATE_LIMITED` 不立即失效查询、待既有 detail/runs 轮询产生新快照后恢复；不新增接口、不写死冷却时长、不显示倒计时；成功/其他错误行为不变 | `AutomationPage.test` 新增两项：429 后两按钮禁用、无自动重试与计时文案、下一次 detail 新快照恢复；409 后保持禁用直到 runs 新快照无活动运行才恢复；既有真实 auth E2E 12/12 无回归 |
| `MemoryPage.test.tsx` 并行时序偶发失败 | 仅调整测试等待，未改 `MemoryPage.tsx` 产品行为：`configure({ asyncUtilTimeout: 5_000 })`；pending mutation 后先等待操作按钮 `toBeEnabled()` 再点击；两处固定 `setTimeout(20)` 改为 `act(resolve...)` + 等待 `listProjectMemories` 失效刷新；同套件 `AutomationPage.test` 既有 URL 子串等待改为完整路径匹配 | `MemoryPage.test` 21/21；单文件连续 10/10 通过；与 AutomationPage/OpsPage/ManagementPage 并行混合 5/5 通过（72/72） |

补充验证：`AutomationPage.test.tsx` 29 项、`OpsPage.test.tsx` 16 项、`MemoryPage.test.tsx` 21 项通过；Web typecheck 与 biome 通过；`pnpm check` 通过（Web 141/960，Agent 8/80+1 skip，Server 229/1383+15 skip）；`pnpm build` 通过；真实 auth E2E（3750/3751）`jobs`/`service-ops`/`conversation-workspace`/`settings-navigation` 12/12 通过（1.8m）；`node scripts/visual-stage5.mjs` 154/154 双哈希稳定、0 几何失败、79/79 对比度、0 秘密命中、12/12 原型并排（`manifest.commit=2e0338d6`）；`--scan-only` 为 `text=3 png=154 hits=0 passed`。详见 [acceptance.md §7](acceptance.md#7-独立验收非阻塞改进2026-12-22保持-review)。

## 5. 第二轮独立验收纠偏（2026-12-22，保持 review）

第二轮独立验收发现 1 项阻塞（P1-01）与 2 项一致性（P3-01/P3-02），按先失败测试后最小实现处理并在本地提交 `5a1fc988`（功能/测试/验收脚本）；切片保持 `review`，未改服务端/契约/依赖/冻结原型/阶段 4 模块，未 push/合并/发布。

| 发现 | 处理 | 复验 |
|---|---|---|
| 移动端 390×844 / 320×568 下半部字段校验首错被固定操作栏遮挡，点击提交看似无反应 | `AutomationForm` 在错误 DOM 提交后用 `useLayoutEffect` 执行聚焦请求；`focusJobField()` 检测操作栏 `position: fixed` 时 `preventScroll` 聚焦并把目标控件与 `aria-describedby` 错误整体滚动到固定栏上沿以上（保留 12px）；桌面非固定路径保持原行为。完全自主复选框改用真实动态 id 聚焦并补 `aria-invalid`/`aria-describedby`/错误 `id` | 组件测试 `AutomationPage.test` 31/31（新增 2 项，先红后绿）；Auth/Prod E2E 新增移动端真实几何回归；视觉 6 个聚焦状态（源码 390/320/320×320/编辑 390、Agent 提示词 390、完全自主确认 390）的 active 底部均 ≤ 操作栏上沿且错误文案在视口内；实看 390/320 截图确认可见 |
| 900–1131px 单列桌面（含 1024）表单操作栏为 static、提交按钮首屏外，策略未明确 | 明确为「仅视口 <900px 吸附；900–1131px 单列桌面与 ≥1132px 桌面保持表单内联操作行，提交按钮随表单自然滚动可达，不跨侧栏吸附」，并同步视觉/规格/验收文档 | `visual-stage5.mjs` 桌面内联断言与 `state-auto-edit-1024x768-light` 通过；文档不再与脚本行为矛盾 |
| 文档声明横屏 844×390、短视口 390×420/320×320、200% 缩放覆盖，但 154 状态矩阵未包含 | 脚本新增 `844x390`/`390x420`/`320x320`/`720x450`（200% 缩放等效）与 12 个状态（6 响应式 + 6 聚焦），新增 `focusCheck` 几何断言；总矩阵 166 状态 | `node scripts/visual-stage5.mjs` 166/166 双哈希稳定、0 几何失败、79/79 对比度、0 秘密命中、12/12 原型并排；`--skip-build` 复跑 `manifest.commit=5a1fc988`；`--scan-only` `text=3 png=166 hits=0` |

补充验证：`pnpm check` 通过（Web 141/962、Agent 8/80+1 skip、Server 229/1383+15 skip；biome 1093 文件 0 error）；`pnpm build` 通过；`pnpm test:e2e` 28/28；阶段 5 相关 Auth/Prod E2E 各 13/13 通过。详见 [acceptance.md §8](acceptance.md#8-第二轮独立验收纠偏2026-12-22保持-review) 与 [tasks.md](tasks.md)。
