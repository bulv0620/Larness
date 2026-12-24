# 161 · 人工反馈与验收记录

[规格场景](spec.md) · [实施方案](plan.md) · [任务](tasks.md)

按 2026-12-24 桌面《优化.md》原序编号。两张参考图分别对应 03 和 17。2026-12-24 规格冻结时已核对原文、两张配图与任务分配，17 条反馈均有对应任务。下表记录阶段 8 的验收状态；WP-1 已记录（见下），其余待实施验证。

| 编号 | 复核操作与预期 | 结果 |
|---|---|---|
| 01 | 限速刷新，应用出现前有品牌加载动画，失败时能退出加载状态 | WP-2 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 02 | 生产构建打开新标签并刷新旧标签，均显示当前品牌图标 | WP-2 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 03 | 逐页检查空态，图标与短句作为整体水平垂直居中，无副文，有新增操作时仅下置一个按钮 | WP-3 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 04 | 双端新聊天项目置顶，工具行左侧仅加号与模型，加号可上传、开关联网搜索及选择策略 | WP-4 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 05 | 长会话输入区无顶部横线、底部统计或空槽，核对用量仍被记录 | WP-4 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 06 | 桌面打开多个文件，标签在右侧编辑区顶部，可切换与关闭 | WP-7 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 07 | 文件树上方只显示工具栏，选中文件不再增加路径行 | WP-7 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 08 | 长分支和窄分栏下 Git 头部不挤压，分支、同步与更多操作可达 | WP-8 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 09 | 同页显示已暂存与未暂存，底部单行输入，提交后未暂存修改留在工作树 | WP-8 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 10 | 桌面分栏只在工作区右上角出现全宽入口，能恢复原布局 | WP-6 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 11 | 调整宽度，设置内容列相对右侧可用区居中，表单文字仍左对齐 | WP-6 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 12 | 项目左侧无箭头，鼠标、键盘均可展开和收起 | WP-6 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 13 | 按下方[尺寸复核](#尺寸复核)检查全局字号、控件与可用空间，核对移动端及等宽文字例外 | WP-1 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 14 | 模型与策略面板不再常驻“下一轮生效”，逐页核对同类说明及保留的风险提示 | WP-1 已清理并记录（见下），待人工复核 |
| 15 | 手机工作区内容与底栏之间无额外空带，最后一行可点，键盘弹起不遮挡输入 | WP-9 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 16 | 手机展开 Git 历史详情，外层间距不叠加，长提交信息可读 | WP-8 已实施并记录（见下），待人工复核与 WP-10 复测 |
| 17 | 模拟断线，多处横幅收为标题旁一个红色圆形感叹号，点开可查看并重试，恢复后消失 | WP-5 已实施并记录（见下），待人工复核与 WP-10 复测 |

## 尺寸复核

WP-1 记录改前与改后值，WP-10 同场景复测。按[全局尺寸标准](spec.md#全局尺寸标准)判定，以下均待验。

| 样本 | 验证方法 |
|---|---|
| 桌面设置与运维 | 读取计算字号，一级与二级标题分别为 22、18px，列表与普通正文 14px，辅助文字 12px |
| 桌面文件与 Git | 测量外框，工作区顶栏 44px、常规按钮 32px、普通单行列表 36px、常规图标 16 × 16px。用相同长列表比较首屏完整行数与内容区高度 |
| 桌面会话与编辑器 | 聊天普通段落 15px，代码、Diff、日志与终端对照改前字号。检查长中文、路径、放大和错误换行，无裁切或重叠 |
| 手机聊天与工作区 | 输入字号至少 16px，实际触控区域至少 44 × 44px，核对末项可操作及键盘、安全区避让 |

实施时按任务补充基准与验证 SHA、环境、失败和复跑命令、实测值、未验证项与人工结论。截图及测量留在 `.artifacts/visual/161/`，临时报告放在 `.artifacts/reports/161/`，不提交。阶段 6、7 的通过记录不计入本阶段结果。

## WP-1 全局尺寸与信息密度（2026-12-24）

- **基准与分支**：基线 `837618af76927e8a4ebd365503ea029d562a1934`，分支 `task/161-web-ui-polish`；未改根字号、未使用整体 `zoom` / `transform: scale` 缩小。
- **环境**：macOS arm64、Node v24.22.2、pnpm 10.34.9、Playwright 1.65.0 Chromium。浏览器采集使用 `VITE_USE_MOCKS=1` 的 Vite dev server 与隔离真实 server E2E fixture（`LARNESS_E2E_VISUAL_FIXTURE=1`）；原始测量与截图见 `.artifacts/visual/161/{before,after}/`，对比图见 `.artifacts/visual/161/comparisons/`，完整盘点见 `.artifacts/reports/161/inventory.md`。

### 尺寸标准落实与改前 / 改后实测

| 样本 | 指标 | 改前 | 改后 | 说明 |
|---|---|---:|---:|---|
| 设置 / 自动化 / 运维 | 一级标题（桌面） | 26 / 32 | 22 / 28 | 计算字号，600 字重不变 |
| 自动化 / 运维 / 连接详情 | 二级标题（桌面） | 22 / 28 | 18 / 24 | 详情页与二级页 |
| 设置 / 模型与凭据列表 | 列表主文字 | 16 | 14 | 桌面 14 / 20；移动保持 16 |
| 设置 / 运维 | 普通正文、信息行 | 15 | 14 | `ds-type-body`、`DetailRow` |
| 设置 / 模型 / 运维 | 辅助文字、分组标题 | 13 | 12 | 计算字号；移动保持 13 |
| 设置页桌面 | 单行列表整行外框 | 54 | 36 | 移动保持 54，双行 68→56 |
| 设置页桌面 | 内容起点 y | 122 | 102 | 1440×900，同内容；复核后由 92 放宽 10px |
| 设置页桌面 | 分组间距 / 页顶内距 / 标题下边距 | 24 / 28 / 24 | 20 / 24 / 20 | 复核后放宽，避免过于拥挤 |
| 设置页桌面 | 列表图标容器（主图标仍 16×16） | 30 | 26 | 复核后收缩容器，分隔线起点 58→54 |
| 设置页桌面 | 首屏可容纳完整单行（900-y / 行高） | 14 | 22 | 按整行外框计算，增加 57% |
| 运维详情桌面 | 信息行 / 常规按钮 | 54 / 38 | 36 / 32 | 列表两行 68→57 |
| 模型与凭据桌面 | 连接列表两行行高 | 68 | 56 | `ListRow` / 管理列表两行桌面 56 |
| 工作区桌面 | 顶栏高 / 侧栏行高 | 54 / 40 | 44 / 36 | 会话顶栏、资源顶栏均 44 |
| 工作区桌面 | 侧栏文本 / 图标 | 14.5 / 18 | 14 / 16 | 导航、项目、会话同尺度 |
| 工作区桌面 | 聊天正文（用户/助手） | 15.5 / 15 | 15 / 15 | 桌面用户气泡 15 / 24 |
| 工作区桌面 | Composer 高 / 工具行 / 发送按钮 | 104 / 36 / 36 | 90 / 32 / 32 | padding 16/12/12/16→12/10/10/14 |
| 新会话桌面 | Hero 标题 | 32 / 40 | 28 / 36 | 移动保持 30 / 38 |
| 资源区桌面 | 文件 / Git 顶栏高 | 54 | 44 | 标签紧凑态 36→32 |
| 资源区桌面 | 常规按钮 / 工具按钮 | 28–36 | 32 | 文件操作、树工具、Git 工具 |
| 文件 / Git 树桌面 | 单行树行高 / 文本 | 28 / 13；26 / 11.5 | 36 / 14 | 按单行列表标准 36；图标 14 / 13→16 |
| 文件树桌面 | 滚动内容区高度 | 826 | 840 | 顶栏与工具栏收紧 |
| 文件 / Git 等宽 | Diff 代码 / Monaco / 日志 / 终端 | 12.5 / 20；13 / 21；12 / 19；xterm 13 | 同左 | 未改字号与行高 |
| 手机 390×844 | 输入字号 / Composer 高 / 触控 | 16 / 102 / 44 | 16 / 102 / 44 | 输入保持 ≥16，主要触控目标 ≥44 |
| 手机 390×844 | 设置一级标题 / 列表行高 | 32/38 / 54 | 32/38 / 54 | 保留移动文字层级与触控 |
| 手机 390×844 | 资源列表行高 / 图标容器 | 62 / 36 | 62 / 36 | 移动专用覆盖保持原样 |

### 共享层与清理

- **语义 token**：`design-tokens.css` 更新桌面一级 22/28、二级 18/24、列表 14/20、正文 14/20、输入 14/20、辅助/分组/工具栏 12/18、`--ds-space-page-desktop` 24；`global.css` 以 `max-width: 899px` 覆盖恢复移动端 16/15/13/13.5 层级，桌面 body 14。
- **共享组件**：`Button` / `IconButton`（桌面 32、移动 44）、`ListRow`（桌面 36/56，移动 54/68）、`DetailRow`、`PageHeader`（22/18 与 16 图标）、`SectionHeader`、`SelectorOption`（popover 36/14/12，sheet 保持 52/15.5）、`FormSelect`、`Input` / `Textarea`、`Switch`、`Checkbox`、`Radio`、`DropdownMenu`、`ConfirmDialog`、`CompactNavigation`、`Field`、`ErrorState`、`StatusIndicator`、`Toast`、`Tabs`、`IconContainer`。
- **复核调整（2026-12-24，人工反馈设置页偏挤）**：列表/侧栏图标容器 30→26（主图标仍 16，分隔线起点 58→54）；设置页桌面分组间距 16→20、页顶内距 20→24、标题下边距 16→20、侧栏分组间距 12→16；36px 单行列表与 32px 按钮标准不放宽。同步刷新 `.artifacts/visual/161/after/` 与 `comparisons/` 截图及实测值。
- **局部覆盖排查**：管理页 `MANAGEMENT_*`、侧栏、设置/自动化/运维列表与详情行、工作区侧栏/顶栏/Composer/时间线、资源顶栏/文件树/Git/服务/预览统一使用共享尺度；移动端显式覆盖保留原字号、行高与触控。
- **重复说明清理**：移除 `ModelControl`“切换仅对下一轮生效，当前轮次保持原配置。”、`PolicyControl` 移动弹层“策略仅对下一轮生效；完全自主会跳过逐次工具审批。”、`WebSearchPage`“会话内的开关只影响当前会话，并在下一轮生效。”、`AppearancePage` 桌面页脚主题说明（移动 BottomSheet 说明保留）；保留模型/策略确认弹窗中的完全自主风险说明、审批与操作错误反馈、字段错误、`sr-only` 文案与无障碍名称。
- **例外与未变项**：聊天正文 15px；代码、Diff、日志、终端等宽字体与字号独立保留；品牌标识与空态插图不受 16px 图标限制；未新增 REST / WS / DB / 配置 / 依赖。

### 验证

- 新增/更新断言：共享组件单测与 `apps/web/src/app/designTokens.test.ts`（桌面/移动 token 与移动覆盖）；浏览器断言 `e2e/compact-scale.spec.ts`（设置/外观一级标题、侧栏与列表行、图标、工作区/资源顶栏、文件/Git 树行、Composer/按钮、无整体缩放、模型/策略面板无“下一轮生效”且保留风险说明、移动输入 16 与 44 触控）；同步更新受标尺变化影响的既有断言（`e2e/new-chat`、`e2e/selectors`、`e2e-auth/{jobs,ops-alignment,phase3-corrective,phase4-resources,settings-alignment,terminals}`）。
- 已执行命令：`pnpm check` 通过（Web 155 文件 / 1096 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1384 通过 + 15 跳过；biome / typecheck 通过）；`pnpm build` 通过；`pnpm test:e2e`（Mock，Chromium，workers=1）37/37 通过。全量运行中曾出现 `FileTreePanel.test.tsx` worker SIGABRT / 堆上限（单测独立复跑 24/24 通过），随后整仓复跑通过；Mock 末次复跑曾出现 `conversation-theme.spec.ts` 320px 宽度断言瞬时失败，隔离复跑与随后完整 `pnpm test:e2e` 37/37 通过。
- Auth E2E：首轮完整运行 79/87，8 项失败为标尺/说明/窄桌面触控断言与 2 处实现回退（历史行高 49>48、终端外壳 padding 10≠12）；已修复并定向复跑通过（git、phase3 P1/S3/S5、settings-alignment、terminal-alignment）；最终完整 Auth 套件 87/87 通过（14.8m，phase3-corrective S5 首轮失败项在定向复跑中通过）；末次小幅按钮高度收尾后，settings-alignment / memory / jobs / ops-alignment / service-ops 定向复跑 16/16 通过。
- **复核调整后验证**：设置页/图标复核调整后再次执行 `pnpm check`（Web 155 文件 / 1096 项；Agent 80 通过 + 1 跳过；Server 1384 通过 + 15 跳过）、`pnpm build`、Mock E2E 37/37、定向 Auth（settings-alignment / memory / jobs / ops-alignment / service-ops）16/16 通过。
- **未验证 / 待人工**：移动端仅做浏览器模拟（未上真机触控/软键盘），Prod E2E 与全阶段双端复测留在 WP-10；复核后的代表性对比截图（设置页、运维、对话文件、Git、手机）待人工负责人检查。

## WP-2 启动动画与浏览器图标（2026-12-24）

- **范围**：沿用 WP-1 尺寸与语义 token；`apps/web/index.html` 启动占位改为 `ds` 页面底色上的 64×64 圆角品牌容器（圆角 19、`--ds-bg-content` 底、auth logo 阴影）+ 34×34 折叠页品牌图形，图形以 1.6s 轻微明暗呼吸指示加载；不引入人为最短展示时长。减少动效或 forced-colors 下静态展示，支持系统深浅预加载（脚本加载前由 `prefers-color-scheme` 与 `:root:not([data-theme])` 兜底，脚本到达后按 `larness.theme` 设置 `data-theme`）。主模块失败显示“页面加载失败，请重新加载。”与重载链接，15s 未完成同样退出加载态。
- **浏览器图标与缓存**：`apps/web/public/favicon.svg` 由旧蓝底白 L 改为与 `LarnessLogo` 同路径的折叠页负形 L 品牌图标（白底圆角、深色图形、浅描边），`index.html` 引用 `/favicon.svg?v=2` 以绕开旧 URL 缓存；`apps/server/src/api/static.ts` 的 `/favicon.svg` 响应改为 `cache-control: no-cache`（允许条件请求重验证），生产 `dist/index.html` 与 `dist/favicon.svg` 已核对为新内容。
- **真实浏览器检查**：使用 `pnpm build` 后的真实 `e2e-server` 生产构建（Chromium 1.65.0），分别在 1440×900 与 390×844、浅/深主题及深色减少动效下延迟主脚本截图检查：启动容器中心偏差 0px、加载后启动层隐藏；浅色背景 `rgb(245,246,248)` / 容器 `rgb(255,255,255)` / 图形 `rgb(29,29,31)`，深色 `rgb(16,17,20)` / `rgb(25,27,31)` / `rgb(245,245,247)`；正常动效 `startup-breathe`（1 个动画），减少动效 `animation-name: none`（0 个动画）；`/favicon.svg?v=2` 返回 200、`image/svg+xml`、`cache-control: no-cache`。截图与明细在 `.artifacts/visual/161/wp2/`、`.artifacts/reports/161/wp2-check.json`（本地不提交）。
- **自动化验证**：新增 `apps/web/src/app/startupAssets.test.ts`（三处品牌路径一致、旧图标移除、版本化链接、无 LARNESS 字标、减少动效与失败入口）；更新 `e2e-auth/startup.spec.ts`（脚本加载前品牌图形、居中几何、深色与减少动效、bootstrap 失败重试、主模块失败重载、favicon 内容与链接）；更新 `apps/server/test/api/static.test.ts`（favicon `no-cache` 与版本查询）。已执行 `pnpm check`（Web 156 文件 / 1099 项、Agent 80 通过 + 1 跳过、Server 1384 通过 + 15 跳过，biome/typecheck 通过）、`pnpm build`、`pnpm exec playwright test -c playwright.auth.config.ts startup.spec.ts` 4/4、`pnpm exec playwright test -c playwright.prod.config.ts startup.spec.ts` 4/4。
- **未验证 / 待人工**：未在真实旧缓存浏览器配置上做多版本升级目视；旧缓存绕过依赖版本化 URL 与新标签/刷新加载；浏览器标签页图标外观与人工复核留在 WP-10。

## WP-3 统一空态与权限区分（2026-12-24）

- **范围**：沿用 WP-1 全局尺寸与 WP-2 品牌/语义 token；`@larness/ui` 的 `EmptyState` 移除说明副文，统一为居中图标容器（52/圆角 16/图标 24，compact 40/圆角 13/图标 20）、简短主文字与可选单个操作按钮，`flex-1` 填满可用区域并同时水平/垂直居中；新增 `tone="inverse"` 供终端与日志深色表面使用；仅非空数据状态（如编辑路由缺少任务 ID）通过 `reason` 保留必要原因，真正空数据不渲染副文或说明占位。
- **页面盘点与统一**：自动化列表/详情（含无任务、未选任务、无运行记录）、运维列表/详情/日志（无服务、未选应用、找不到服务、无部署记录、空日志）、模型与凭据（无连接、目录失败、无模型、搜索无匹配）、联网搜索（无 Key）、记忆与偏好（无记忆、已停用、找不到记忆）、资源区服务/预览/文件/终端（当前项目暂无后台服务、暂无已登记服务、从文件树打开文件、当前工作区暂无文件、暂无运行中的终端）、Git 更改/历史/Diff（工作区干净、暂存区为空、暂无 Git 仓库、还没有提交、无文本改动）、传输窗口、侧栏（无项目/无匹配/暂无会话）、快速打开、目录选择、目标项目与模型菜单。文件树、管理页与资源面板空态填满各自的可用高度，截图中内容中心相对容器中心偏差 0px；移动端保留原有触控/字号并同样居中。
- **状态区分**：空数据与失败/加载/权限分离：模型连接读取失败、目录暂不可用、运维/自动化列表读取失败继续使用 `ErrorState`/`ManagementErrorBlock` 与重试；Git 不可用由灰色空态改为带重试的错误态；加载中保留状态文案；列表读取返回 403/FORBIDDEN 时使用稳定“当前操作没有权限。”文案与重试（不显示空态）；项目记忆停用继续显示独立禁用状态并禁用新建入口。
- **按钮权限核对**：自动化空态仅下置一个“新建任务”按钮；联网搜索无 Key 时仅空态下置一个“添加搜索 Key”按钮且不重复区块按钮；记忆列表为空时隐藏区块重复按钮并在空态下置一个“新建记忆”，项目记忆停用时保持禁用；模型无连接仅一个“添加连接”，无模型时“登记模型”位于空态下；运维与项目服务不提供手工登记入口；文件/预览/终端保留各自的既有显式操作（新建终端、打开文件/预览），未新增越权入口。
- **真实浏览器检查**：使用 `pnpm build` 后真实 `e2e-server` 生产构建（Chromium 1.65.0），通过隔离 API 空列表响应在 1440×900 与 390×844 浅/深主题检查 35 个状态（自动化、运维、找不到服务、模型、联网搜索、记忆、文件树/编辑器、预览、服务、终端；另含运维列表 503 失败态）。共 43 个可见 `[data-empty-state]` 实例：内容中心偏差全部 0px、无 `.ds-type-caption` 副文、每处最多 1 个操作按钮、无横向溢出、无页面错误；失败态显示“服务加载失败，请重试。”与重试且 `role=alert`，与空态区分。截图与明细在 `.artifacts/visual/161/wp3/`、`.artifacts/reports/161/wp3-check.json`（本地不提交）。
- **自动化验证**：新增/更新 `EmptyState` 单测与 Models/Ops/Automation/WebSearch/Memory/Git/Diff/ServiceWindow/Resource/ProjectSidebar/ModelControl 等测试，覆盖空态结构、无副文、403 权限文案、Git 失败带重试、移动工作区空态去说明。已执行 `pnpm check` 通过（首次全量出现既有 `FileTreePanel.test.tsx` worker SIGABRT 既有环境抖动，隔离复跑 24/24 通过后整仓复跑通过：Web 156 文件 / 1101 项、Agent 80 通过 + 1 跳过、Server 1384 通过 + 15 跳过，biome/typecheck 通过）；`pnpm build` 通过；定向真实 Auth E2E：`jobs/ops-alignment/memory/web-search/default-workspace/settings-navigation` 18/18、`service-ops` 3/3、`phase4-resources` 6/6（首轮 2 项因本机已有开发服务占用默认预览端口 3211 返回 503，改用隔离端口 3221 复跑全部通过）。
- **未验证 / 待人工**：移动端仅 Chromium 设备模拟，未上真机触控/软键盘；未运行完整 Mock/Prod E2E 与全阶段视觉矩阵（留 WP-10）；部分内联菜单/弹窗空提示仅由组件测试覆盖；人工观感与最终复核待 WP-10。


## WP-4 新聊天项目、加号菜单与会话输入区（2026-12-24）

- **范围与布局**：沿用 WP-1 全局尺寸与 WP-3 空态。新聊天项目选择统一放在输入框上方（桌面 chip 高 32、手机 chip 高 44；移动沿用原 chip 的上下边距以保持既有几何），输入框工具行左侧只保留加号与模型，发送/停止始终在右侧；桌面新聊天标题与输入框的纵向位置随项目 chip 上移 22px（标题 329→307、输入框 383→406）。原桌面工具行中的 `ProjectControl`、联网搜索 globe、审批策略 trigger 与对应容器查询规则已移除。
- **加号选项面板**：新增 `ComposerOptions.tsx`（沿用 `ModelControl` 的桌面固定定位 popover 与手机关联 `BottomSheet`）：桌面锚定弹出并翻转在加号上方、键盘 Esc/Tab/方向键可达；手机底部弹层占满宽度、行高 ≥ 44。面板包含“上传文件”（点击前不触发 filechooser）、“联网搜索”开关（`role=switch`、`aria-checked`、选中底色与开关轨道，未配置时禁用并说明原因）与“审批策略”二级列表（菜单 `aria-label=审批策略`、`menuitemradio` + `aria-checked` + 高亮/对勾选中态，返回按钮回到选项并把焦点还给策略行）。选策略或关闭后焦点回加号；完全自主仍弹出原风险确认，取消/确认后由 Composer 把焦点还给加号，草稿与风险文案均保留。运行中加号仍可打开：上传文件按原逻辑禁用并说明“正在执行中，暂时不能添加附件。”，审批策略/联网搜索按原会话设置状态禁用或可改（会话详情加载完成后的运行中轮次可切换）。
- **输入区清理**：Composer 不再渲染 `SessionUsageLine`，并跳过 `useSessionUsage` 查询；`SessionUsageLine` 组件、`useSessionUsage`、store/服务端统计与事件记录原样保留供后续统计看板。dock 去掉 1px 阴影分割线、86% 背景与 18px 背景模糊，顶部内距 6→0；时间线底部留白 22→14、滚动容器底部 14→6（手机 18→12 / 20→8）。新增 `composer-policy-summary` 与 `composer-web-search-summary` 的 `sr-only` 摘要供无障碍与断言使用。无 REST/WS/DB/配置/依赖变更。
- **文档与测试**：更新 `Composer/SessionModel/SendLifecycle/DraftRecovery/Composer.continuity/AttachmentAvailability/WorkspaceShell/WorkspaceSnapshotUi` 测试到新入口；新增 `apps/web/src/test/composerOptions.ts` 辅助；新增 mock e2e `e2e/composer-options.spec.ts`（加号不触发 filechooser、上传项才触发、无分割带与统计）并更新 `new-chat/selectors/compact-scale/conversation-theme/web-search/demo`；新增真实 Auth `e2e-auth/composer-options.spec.ts`（真实运行中等待回答的轮次可切审批策略，当前 question 继续完成，重载后仍为严格审批），更新 `m1/policy-continuity/conversation-workspace/phase4-resources/phase3-corrective`；`m1` 用 `/api/sessions/:id/usage` 断言统计仍被记录且旧进度条/用量行已移除。
- **真实浏览器检查**：`VITE_USE_MOCKS=1` Vite dev server（Chromium 1.65.0），1440×900 与 390×844 共 10 张截图，`.artifacts/visual/161/wp4/` + `.artifacts/reports/161/wp4-visual.json` 的 12/12 断言通过：工具栏恰好为 消息选项/模型/发送；dock 透明、无阴影、无 backdrop-filter；桌面选项面板在加号上方且完全位于视口内；Esc 焦点回加号；注入 52 条消息的长会话滚到底后末条完整位于 dock 上沿之上，统计行数量 0；运行中加号可用、上传文件禁用且原因正确；手机面板宽 390 且三行均 ≥44px、项目 chip 在输入框上方。已人工实看桌面分栏、全宽、选项面板/策略子视图、长会话首尾、手机会话/选项/新聊天截图。
- **自动化验证**：`pnpm check` 通过（Web 156 文件 / 1103 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1384 通过 + 15 跳过；biome/typecheck 通过）；`pnpm build` 通过；`pnpm exec playwright test --workers=1`（Mock）40/40；Auth 定向 44/44：`composer-options` 1/1、`m1` 5/5、`policy-continuity` 1/1、`conversation-workspace` 1/1、`phase4-resources` 6/6、`conversation` 1/1、`phase3-corrective` 29/29（首轮 28/29：P1-01 仍断言项目控件位于工具行内，改为在 `composer-dock` 内检查后定向重跑通过。Auth 因本机 3210 已被 `pnpm dev` 占用，使用 3260/3261 端口）。Mock 首轮首次因旧 `new-chat` 绝对坐标与旧 `demo` 停靠层样式断言失败，按新规格更新后全量复跑通过。
- **未验证 / 待人工**：未运行完整 Auth/Prod E2E 与全阶段双端矩阵（留 WP-10）；手机为 Chromium 模拟，未上真机软键盘；桌面全宽沿用现有入口截图（其收敛属 WP-6）；人工观感复核待 WP-10。


## WP-5 会话标题异常入口与故障恢复（2026-12-24）

- **单一标题入口**：新增 `SessionAnomalyBadge.tsx`，桌面位于 `.ws321-conv-title` 的标题行、手机位于 `.ws321-mtopbar-title` 的标题行（`CircleAlert` 16px 红色圆形感叹号；桌面 28px、手机 44px 点击区）。无异常时不渲染；有异常时按钮 `aria-label="会话异常，N 项"` 并带 `aria-haspopup=dialog`、`aria-expanded`。面板为桌面锚定 popover（宽 340、高 ≤480、视口内定位并自动翻转）或手机底部弹层；每项按“来源标题 / 最新状态 / 影响 / 对应重试”四级展示，动作分别为实时通道“重试”、会话内容“重试加载”、工作区“重试加载”或“重试刷新”、本机服务“重试”。键盘可 Enter 打开（聚焦第一个重试）、Tab 循环、方向键在按钮间移动、Esc 关闭并把焦点还给标题入口；外部点击关闭；切会话会关闭并重置面板，会话不可见/进入管理页时徽标卸载，恢复为空时面板自动收起。切换一个来源只移除该项，其余独立故障保留；同文案不同来源不合并（测试用“同步失败，请重试。”同时来自实时通道和会话加载仍为两行）。
- **去重与保留**：删除会话内 `reconnect-banner`（及 `.ws321-reconnect-banner` / `.has-reconnect` CSS）、`Timeline` 的 `session-load-error` 内联卡、会话页的 `workspace-load-error` / `workspace-refresh-error` 横幅（后两者仅在无标题的居中新建会话保留）；`ProjectSidebar` 新增 `showWorkspaceErrors`，会话标题入口可见时隐藏侧栏的 `sidebar-workspace-error` / `sidebar-refresh-error`，管理页、全宽/仅工作区视图、居中新建会话仍保留侧栏与其他原恢复入口。`HomeRoute` 的登录态后台连接提示从 Toast 改为写入 `connectionNoticeStore`：有会话标题时作为“本机服务”一项进入同一徽标，无标题页面（管理页、居中新建会话等）继续由 `AppShell` 渲染原位置的原 Toast（同样一条、可重试/关闭）。用户动作成功/失败/404 等真实错误态、`ErrorMessage`、`Toast` 和重试能力不变；回退时不改服务端协议与重试请求。
- **恢复与焦点**：实时通道重试仍调用 `retryConnection()`；连接恢复且用户从本页重试时按原行为聚焦待处理主操作或输入框（逻辑移到 `SessionAnomalyBadge` 的恢复 effect），重试后仍断线则保持入口。会话加载重试调用 `load(sessionId)`，成功后 `loadError` 清空并保留草稿；工作区错误/刷新错误各自 `refetch`；本机服务重试沿用 bootstrap/session 重新校验（含 online 事件）。所有状态派生自当前会话的 timeline 与共享 workspace/auth 查询，按 `sessionId` 过滤，不跨会话串状态。
- **真实浏览器检查**：`VITE_USE_MOCKS=1` Vite dev server，Chromium 1440×900 与 390×844，共 6 张截图（`.artifacts/visual/161/wp5/`）与 `.artifacts/reports/161/wp5-visual.json` 的 15/15 断言通过：正常无徽标；桌面徽标与标题同行且为红色圆形感叹号；键盘打开单一面板列出 3 个独立来源（实时通道 / 会话内容 / 本机服务），各含最新状态与影响，面板 340×427 在视口内，Esc 后焦点回入口；清除 loadError 后计数 3→2 且面板关闭；手机徽标 44×44、底部弹层 390 宽、重试目标高 44；居中新建会话无徽标并保留独立的本机服务 Toast（可见可重试/关闭）。截图已人工实看。真实断线/重连、恢复后清除与焦点回待处理主操作由 `e2e-auth/phase3-corrective.spec.ts` 的真实 WebSocket 故障注入覆盖。
- **自动化验证**：新增 `apps/web/src/app/SessionAnomalyEntry.test.tsx`（同文案独立来源不合并、仅一个入口、Esc 焦点、切会话不串、会话加载恢复、无标题页保留独立 Toast）；更新 `WorkspaceShell.test.tsx`（连接异常入口与重连后焦点回主操作）、`SessionLoadError.test.tsx`（文案/脱敏/重试经异常面板）、`WorkspaceSnapshotUi.test.tsx`（有标题时不再出现旧横幅，居中仍保留原入口）、`auth-continuity.test.tsx`（后台登录态失败显示为异常面板一项、恢复清除）；Auth `e2e-auth/support.ts` 新增 `openSessionAnomalies`，`phase3-corrective.spec.ts` 的 P1-03 故障矩阵、S2/S3/S4/S5 场景改为标题异常面板交互（含手机弹层关闭后再操作、重连后焦点回主操作、独立来源与恢复）；新增 `SessionAnomalyEntry` 4 项、无新增接口/存储/配置键/依赖。
- **已执行命令**：`pnpm check` 通过（Web 157 文件 / 1107 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1384 通过 + 15 跳过；biome / typecheck 通过）；`pnpm build` 通过；`pnpm exec playwright test --workers=1` Mock 40/40；Auth 定向：`phase3-corrective` 29/29（首轮 10.6m 因旧横幅断言与 S3 首开面板定位时序失败，更新断言并加打开后的可见性等待后 29/29；其中 S3 在完整串行中稳定复跑）、`m1/policy-continuity/conversation-workspace/phase4-resources/conversation/composer-options` 16/16；完整 Auth 89/89（15.0m）。
- **跨测试隔离修正**：完整 Auth 两次出现 88/89，唯一失败为 `P2-03` 在完整串行中超时（页面停在已打开的消息选项弹层）。根因是 WP-4 新增的 Auth `composer-options` 测试在“默认工作区”切换过策略——服务端 `rememberDefaultApprovalPolicy` 会把会话内显式策略记为所在作用域的默认策略，于是后续 P2-03 的新聊天选项面板显示“严格审批”，该测试等待“标准审批”定位直至超时（隔离运行或仅阶段三套件时通过）。已让该测试使用独立临时项目并在 finally 删除项目/会话，随后完整 Auth 89/89（15.0m）通过；同时 `chooseApprovalPolicy` 在选中后等待选项弹层关闭，避免下一步动作与关闭竞争。
- **未验证 / 待人工**：完整 Prod E2E 与全阶段视觉矩阵留 WP-10；手机为 Chromium 模拟，未上真机；视觉核验中部分异常态通过开发模块注入（真实断线由 Auth E2E 覆盖）；人工观感复核待 WP-10。


## WP-6 工作区全宽入口、侧栏项目与设置居中（2026-12-25）

- **全宽入口唯一**：删除 `ConversationWorkspace` 头部重复的“工作空间全宽 / 返回分栏”按钮及不再使用的 `workspaceExpanded` / `setWorkspaceExpanded` / `Maximize2` / `Minimize2`；只保留 `ResourceWorkspace` 头部右上角的一个入口（`aria-label`、`active`、图标不变）。桌面分栏为 1 个“工作空间全宽”，展开后为 1 个“返回分栏”，对话区不再有同名入口；点击后对话隐藏、资源占满、再点恢复原分栏。
- **项目行去箭头**：`ProjectSidebar` 的项目行移除 `ChevronRight` 与 `.ws321-project-chev`（含 reduced-motion 引用与移动端规则）。项目行仍是原生 `<button>`，保留 `aria-expanded`、整行点击、Enter/Space 键盘切换、上下文右键、拖拽排序、`在新会话 +` 按钮与项目指标。文件夹图标由展开态切换（FolderOpen/Folder），去掉箭头也让项目名称多出约 15px 可用宽度。
- **设置居中**：`SettingsRoot`、`AppearancePage`、`LoginPage`、`AboutPage`、`ModelsPage`、`WebSearchPage`、`MemoryPage` 的根容器在原有 `w-full max-w-[800px]`（记忆分栏 `max-w-[1120px]`）基础上增加 `mx-auto`。桌面 1440 时 `manage-main` 1208 宽、内容 800 宽，左右留白各 204；1280 时左右各 124；1024 时内容 792 且两侧均为 0；内容内部标题与列表仍从容器内左侧 32px 开始（未居中文字）。移动端内容保持满宽。`e2e-auth/settings-alignment.spec.ts` 中连接详情的绝对 x=264 断言改为相对 `manage-main` 的等距居中 + 736 宽。
- **真实浏览器检查**：`VITE_USE_MOCKS=1` dev server（Chromium 1440×900 / 390×844），7 张截图 `.artifacts/visual/161/wp6/` 与 `.artifacts/reports/161/wp6-visual.json` 19/19 断言通过：桌面单入口位于资源顶栏右上（x=1394,y=13.5,32×32）、对话区 0 个同名入口；`.ws321-project-chev` 0 个且 Enter/Space 切换 aria-expanded true→false→true；全宽后仅 1 个返回分栏、对话隐藏、返回后恢复；设置 1440/1280/1024 左右留白差 ≤1.5 且标题/列表仍在内容左缘；手机设置满宽无横向溢出、工作区无桌面全宽入口与箭头。截图已人工实看（桌面分栏/全宽/侧栏、设置 1440 与窄 1024、手机设置与工作区）。
- **自动化验证**：新增 `e2e/workspace-polish.spec.ts`（单入口+键盘项目折叠+全宽往返、1440/1280/1024 设置居中与内部左对齐、手机无入口无溢出）；`ProjectSidebar.test.tsx` 增“去箭头但仍可键盘展开折叠”；`WorkspaceShell.test.tsx` 增“资源顶栏仅一个全宽入口”并核对对话区无重复；`e2e-auth/settings-alignment.spec.ts` 改相对居中几何断言。无接口、存储、依赖、服务端变更。
- **已执行命令**：`pnpm check` 通过（Web 157 文件 / 1109 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1384 通过 + 15 跳过；biome / typecheck 通过；过程中两次既有环境抖动——Web Vitest worker 堆上限退出 1 次、同时开着临时 Vite 时 server 的 m3-poc/m2-poc 监听等待超时——分别隔离复跑通过并在停止临时 Vite 后整仓复跑通过）；`pnpm build` 通过；`pnpm exec playwright test --workers=1` Mock 43/43；Auth `settings-alignment` 2/2；完整 Auth 89/89（15.0m）。
- **未验证 / 待人工**：完整 Prod E2E 与 WP-10 双端复测留后续；手机为 Chromium 模拟（未上真机）；已人工实看截图，最终人工复核待 WP-10。


## WP-7 文件标签与树工具栏（2026-12-25）

- **文件标签移到右侧编辑区顶部**：`ResourceWorkspace` 顶栏移除 `fileContext`（桌面文件 `WindowTabs` 与文件动作插槽）和 “关闭当前文件” 图标按钮；桌面文件标签与 `FileWindow` 的 在文件树中定位 / 刷新文件 / 保存文件 动作统一放进 `ResourceFilesPanel` 编辑区顶部的新 `.res321-file-editor-head`（`.res321-file-editor-tabs` + 原 `FileHeaderSlotContext` 的 `.res321-head-file-actions` 插槽；`onFileHeaderSlot` 由 `ResourceWorkspace` 传入）。视图主 Tab（文件/Git/终端/预览/服务）、文件树显隐与全宽入口仍在 44px 顶栏；顶栏不再出现窗口 Tab。文件关闭只保留每个 Tab 的 `关闭 <文件名>` 按钮（共用原脏稿 confirm 流程），空文件仍为 EmptyState。移动端不改：仍用 “已打开” 条、返回文件/对话与底部 Tab 导航，不渲染桌面 `.res321-file-editor-head`。
- **文件树顶部只留工具栏**：`FileTreePanel` 与 `DemoFileTreePanel` 删除桌面 scope 行（`[data-testid=file-tree-scope]`，原会显示项目名/选中路径）与移动端 当前路径 面包屑（`nav[aria-label=当前路径]`）；移除 `scopeLabel` / `label` / `crumbs` / `shortenPath` 及对应 `.res321-tree-scope*`、`.res321-m-crumb*` CSS。工具栏仍 sticky，单击空白仍清除选中（组件测试点 scroll container；Auth 测试改用 container 的 blank click）。文件完整路径仍在编辑区底部（以及 Tab 的 `title` 现为 `项目 · 完整相对路径`）和移动端文件标题下的路径行，长路径可查看。重复的路径文本不再在树顶部出现。
- **窄分栏 / 多标签 / 长文件名**：`WindowTabs` 溢出判定沿用；桌面 1440、5 个文件时标签条 713px 内容/414px 可视（出现左右箭头）；1280 视口把对话拖到最大（资源 424，仍为 split）时编辑区 183px 宽，标签条 115px 可视、713px 内容，左右箭头均出现，5 个 Tab 都在 DOM 中，点击/键盘可切换选中，页面无横向溢出。长文件 tab 的 `title` 暴露完整相对路径，文字省略号不变。文件动作在窄宽下仍为 icon-only（原有 label 隐藏规则改为 `.res321-head-file-actions` 通用作用域）。
- **编辑面积 / 顶栏拥挤**：桌面 1440：`.res321-head` 44px、滚动宽=客户宽 718（不再溢出）；旧 8px `res321-editor-pane` 上内边距与旧树 scope 行（约 20px 树高）移除；新编辑头 40px 一行（`heads` y52→92，`.monaco-editor` 772px 高、`.res321-file-editor-body` 800px 高），标签行+文件动作共用一行，不再多叠加一行文件头/路径。窄分栏时 `.res321-head` 仍 44px 且无溢出。注：编辑正文顶部较旧 60px 后移 32px 是单行标签栏的净成本（含删去的 8px 顶部留白；待 WP-10 按尺寸复核样本复测）。
- **视觉验收**：`VITE_USE_MOCKS=1` dev server + Chromium；`.artifacts/visual/161/wp7/after/` 7 张（desktop-file-tabs / desktop-tree-toolbar / desktop-many-tabs / desktop-narrow-tabs / mobile-tree-toolbar / mobile-file-tabs / mobile-opened-strip，另有 before 基线）；`.artifacts/reports/161/wp7-visual.json` 22/22 断言：标签离开顶栏并位于编辑区顶、树顶无 scope/当前路径且选行后也不出现、5 标签溢出箭头+可选中、窄栏无页面溢出、移动端无桌面标签栏且保留已打开条/返回文件/返回对话。已人工实看桌面多标签、窄分栏与移动端截图。
- **自动化验证**：新增 `e2e/file-tabs.spec.ts`（3：桌面标签位置/树工具栏、窄分栏多标签溢出+键盘、移动端导航）；新增 `e2e-auth/files.spec.ts` 「WP-7 file tabs stay inside the narrow editor top with long paths and real actions」真实项目 5 文件（含长路径）+ 真实保存/定位/刷新动作 + 窄分栏；`e2e-auth/phase4-resources.spec.ts` VA-4 布局断言改为编辑区顶标签+动作、34/44 高度与 monaco 起点、改用「关闭 note.txt」Tab 按钮；VA-5 移除 pathNav 断言；`ResourceFilesPanel.test.tsx` 改为桌面标签+动作插槽在编辑区顶部；`ResourceWorkspace.test.tsx` 多文件/脏关闭/净关闭改走 Tab；`FileTreePanel.test.tsx` 把 scope/路径标签断言改为「只有工具栏」；`e2e/demo.spec.ts` 同步。无接口/存储/服务端变更。
- **已执行命令**：`pnpm check` 通过（Web 157 文件 / 1109；Agent 8 / 80+1；Server 229 / 1384+15；biome / typecheck 通过；首次 check 因新增 e2e 断言未 await 被 biome 拦下已修，之后一次 server `m2-poc` 监听等待偶发超时、隔离复跑 5/5 通过后整仓复跑通过）；`pnpm build` 通过；Mock E2E `pnpm exec playwright test --workers=1` 46/46；Auth 全量 90/90（15.1m）。首轮 `files+phase4-resources` 定向 7/9：`files` 旧空白点击坐标落在新 sticky 工具栏上（按新布局改为对 scroll container 的 blank click 后 3/3）、`phase4` services 隐藏后 2.3s 无 process 请求断言偶发多 1 次，单独复跑 6/6 且完整 Auth 通过。
- **未验证 / 待人工**：WP-8（Git 头/双分组）不做；完整 Prod E2E 与 WP-10 双端尺寸复测留后续；手机为 Chromium 模拟，未上真机；人工实看已做，最终人工复核待 WP-10。


## WP-8 Git 头部、双分组更改页、提交栏与手机历史（2026-12-25）

- **Git 头部精简，双入口**：`ResourceGitPanel` 的 `GitSegment` 由三改二（`changes` / `history`），删除“暂存区”Tab、分段计数胶囊，以及变更页的 `mode="worktree"` / `"staged"` 两个渲染实例；`GitChangesPanel` 固定在 `mode="all"`。`GitBranchToolbar` 的 `header` / `mobile` 形态保留：分支 pill（`管理分支`，`title` 现含“完整分支 → 上游”，长分支可查看全名）、同步 chip（`↓behind ↑ahead`，无上游也保留 0/0，popover 内同时显示“未设置上游”）、新的 `更多 Git 操作` 菜单（拉取（仅快进）/ 推送 / 刷新 Git，含分支、上游和同步摘要）。原来顶栏并排的 3 个 32px 图标按钮、`N 个文件` 文案、移动端 branch popover 内重复 actions 全部移除；`role=toolbar` / `Git 操作`、`role=status` 播报、`管理分支`、`切换分支`、`新分支名`、成功与失败反馈均保留。
- **头部实测（真实 Auth 临时仓库，长分支 `feature/a-very-long-branch-name-for-git-header-crowding-check`）**：1440 默认分栏 `res321-head` 718/718（无溢出），git 上下文 490，branch pill 220 显示完整、sync 41、more 32、seg 78、全宽 32；用分隔条把对话拉到最大后资源区 486（仍 split），head 486/486 无溢出，branch 收缩到 87（`title` 仍为完整分支名且 `管理分支` 可打开分支管理）、sync 41、more 32、seg 78 全部可见/可达。窄分栏阶段 `更多 Git 操作` 菜单的三项与分支管理区域实际打开核对。
- **更改页双分组**：`mode="all"` 渲染“已暂存 → 未暂存”两个 `<details>`（先已暂存，含各自计数），同一路径同时在两组出现；`查看差异 a.txt（已暂存）` 与 `查看差异 a.txt` 分别开对应 diff。移动端 all 模式此前会误用桌面树，已改为每个分组走 `renderRows`（`GitMobileChangeList`）。暂存 / 取消暂存 / 分组暂存 / 放弃修改 / 重试 / 锁冲突的原有语义保持，提交按钮仅在“有已暂存 + 有提交信息”时可用，绝不隐式暂存。
- **底部提交区**：`.res321-git-commit` 回到 `flex:none` 的最后一行并带顶部分隔，`.res321-git-scroll` 独自滚动、提交区不动（滚动前后 commit y 一致，实测 852）；单行 `Textarea rows=1`，桌面高 32px（input 634×32，按钮 62×32，同行右缘），placeholder“提交说明…”，按钮可见文案“提交”+ `aria-label=提交已暂存 (N)`。若内容含换行则 `rows = min(6, 行数)` 并加 `.is-multiline`（实测 3 行）；消息清空后回到单行，不静默截断多行草稿；`Meta/Ctrl+Enter` 仍提交。删除常驻“提交只包含已暂存内容”说明行，改由按钮 `title` / 文本框 `title` / `aria-keyshortcuts` 承担。移动端输入 16px/44 高、按钮 44 高，可输入区不被压扁。
- **手机 Git 历史**：展开时 subject 允许换行（`.res321-git-history-subject.is-open { white-space: normal }`），长提交信息完整可读；历史面板移动端 padding 8→0、行 padding 6→4、行主区 padding 4→0，移除文件列表 1px 行间隙与 `pb-1`。真实仓库实测：折叠行由 57→≤50，展开行 57→105（换行后的必要高度），展开行与文件列表起点无缝相接，5 个文件行仍各 44px 触控面积、文件列表 269→264，列表到下一提交之间无多余间隙；无横向溢出。桌面历史未改（行高 44/读长仍 1 行）。
- **真实仓库验证（新增 `e2e-auth/git-polish.spec.ts` 2 项）**：①同一 `a.txt` 同时已暂存 `staged version` 与未暂存 `unstaged version`，两组都在、各自 diff 内容正确；点提交前 `git diff --cached --name-only` 只有 `a.txt`（查看 diff 不改变索引）；提交后 `HEAD:a.txt = staged version`、磁盘仍 `unstaged version`、`git diff --cached --name-only` 为空、`git status --short` 仍有 `M a.txt` / `M other.txt`，`已暂存` 组隐藏而 `未暂存` 仍在；②移动端长 subject 展开的历史间距断言 + 窄分栏长分支头部无溢出/菜单/分支管理。现有 `git.spec.ts` 3 项改为菜单操作与双分组流程（含移动端暂存后提交、diff 返回、push/pull），`e2e/git-chrome.spec.ts` 2 项（Mock：两入口、双分组、固定单行提交、窄分栏无溢出、移动端两组+提交），component/integration 单测同步改造并补 1 条“同路径两组 + 多行草稿不截断”。
- **视觉/尺寸验收**：`.artifacts/visual/161/wp8/before/`（改前桌面 2 + 手机 1）、`.artifacts/visual/161/wp8/after/`（6 张：desktop-git-changes / desktop-git-narrow / mobile-git-changes / real-desktop-git-long-branch / real-desktop-git-long-branch-narrow / real-mobile-git-history-expanded），`.artifacts/reports/161/wp8-visual.json` 17/17 断言（双入口、双分组顺序、单行输入 32、按钮同行、滚动时提交栏固定、窄栏 head 486/486 无溢出、手机两分组/输入/提交栏位于列表下且高于底栏）。已人工实看 desktop 与 mobile Git 截图、展开后的手机历史截图。
- **已执行命令**：`pnpm check` 通过（Web 157 / 1110；Agent 80+1；Server 1384+15；biome / typecheck 通过；期间一次 Web worker SIGABRT / 堆上限噪声重跑通过）；`pnpm build` 通过；Mock E2E `pnpm exec playwright test --workers=1` 48/48；Auth 定向 `git.spec.ts` 3/3 + 新 `git-polish.spec.ts` 2/2；完整 Auth 92/92（15.3m）。
- **未验证 / 待人工**：WP-9 移动工作区底部间距后续；完整 Prod E2E 与 WP-10 双端复测留后续；手机为 Chromium 模拟，未上真机；人工实看已做，最终人工复核待 WP-10。


## WP-9 移动工作区底部间距与遮挡回归（2026-12-25）

- **统一面板底部预留**：`.res321-mobile .res321-panel`（非终端）与 terminal override 的 `padding-bottom` 从 `calc(58px + 8px + var(--ds-safe-bottom) + 28px)` 改为 `calc(58px + 8px + var(--ds-safe-bottom))`。浮动 Tab Bar 本身占 58px、底部间距 8px + 安全区，原 28px 顶部额外缓冲在手机文件/Git/终端/预览/服务五个页都形成一条空带，予以删除；这是按阶段 8 批准反馈 15 对 V3.2.1 旧规范（`58+8+safe+28`）的有意偏差，冻结原型文档不改。
- **五个页实测（390×844，VITE_USE_MOCKS=1）**：文件 / Git / 终端 / 预览 / 服务 `resource-panel` 的 padding-bottom 均 94→66；内容可用底部 750→778，tabbar top 778、tabbar 高 58、底距 8，因此内容底 = tabbar 顶，gap 28→0。文件 `.res321-tree-scroll` 视口高 698→726（+28），滚动到底后 `.res321-tree-scroll` 底=778 tabbar 顶，工具栏仍 sticky；终端 `.res321-terminal-panel` 底 750→778 且贴 tabbar 顶（深色底连续无空带）。其余页面不做单独 hack，共享同一条底部预留。
- **末项可达 / 触控面积**：文件树滚到底后 `README.md` 行可见（bottom≤tabbar top，高≥44），单击可选中（aria-current）；Git `提交说明…` 单行输入和提交按钮仍在 tabbar 上方（gap≤8），输入不不可点；所有面板 `padding-bottom` 仍严格等于 `tabbar 高 + 底距`（66px），未用负 margin 或覆盖隐藏末项。`--ds-safe-bottom:24px` 模拟时 padding 变 90、tabbar top 754，内容底仍=tabbar 顶（安全区只预留一次）。
- **键盘避让**：模拟软键盘把视口压到 390×520，Git 提交输入仍完整可见且底边≤ tabbar 顶（面板 flex 收缩，无覆盖）；恢复 844 后布局复原。触控目标（文件行 44、提交按钮 44、tabbar 各 tab）未缩小。
- **回归检查**：新增 `e2e/mobile-workspace-spacing.spec.ts`：五页 padding = tabbar 高+底距且 ≤66.5（无 +28），逐页 content bottom = tabbar top；文件滚底可点 README；Git 键盘缩小视口后输入仍可达；模拟 safe-area 24 时 padding=90 且内容底=tabbar top。`e2e-auth/terminal-alignment.spec.ts` 的 VA-7 底部净空断言按新规范从 `footer.bottom ≤ tabbar.y − 20` 改为 footer 底=tabbar 顶（±1，原先 28px 额外带不再保留）。既有 `e2e/git-chrome.spec.ts`（提交栏紧贴列表）和 Auth `git.spec.ts` 移动端测试同步通过。无组件逻辑、接口、存储、依赖变更。
- **视觉验收**：`.artifacts/visual/161/wp9/before/`（5 页 × 顶部/滚动底）与 `.artifacts/visual/161/wp9/after/`（5 页 × 滚动底）各 10 张；`.artifacts/reports/161/wp9-spacing-probe.mjs` / `wp9-spacing-probe-after.mjs` 前后测量。人工实看文件、Git、终端在 scroll 后的底部（文件末项贴近 tabbar、Git 提交栏与 tabbar 间从明显 28 空带缩到 8px 列表内边距、终端黑底与 tabbar 连续）。预览/服务列表短时自然空白，与底部预留无关。
- **已执行命令**：`pnpm check` 通过（Web 157 / 1110；Agent 80+1；Server 1384+15；biome/typecheck 通过）；`pnpm build` 通过；Mock E2E `pnpm exec playwright test --workers=1` 49/49；完整 Auth 92/92（15.3m；首轮 91/92 仅 VA-7 的旧 28px 净空断言失败，按新规范更新该断言后 terminal-alignment 单独 1/1 与完整复跑 92/92 均通过）。
- **未验证 / 待人工**：完整 Prod E2E、WP-10 双端尺寸复测与逐条人工验收留后续；手机为 Chromium 模拟，未上真机；软键盘为视口缩小模拟，未在真机键盘/横屏实测。
