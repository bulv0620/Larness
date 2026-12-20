# Larness UI V3.2.1 · 变更记录（相对 V3.2）

> 日期：2026-12-20<br>
> 状态：**Design Frozen**（V3.2.1 正式前端 UI 重构设计基准）<br>
> 基线：[V3.2](../v3.2/)（保持原样，未改动）<br>
> 范围：仅 `docs/prototypes/ui-redesign/v3.2.1/` 下原型、设计/导航/实施规范、验证与截图；**未修改正式业务代码、后端接口、认证、权限或运行逻辑**。

## 1. 桌面管理端标题统一（P1）

- 新增通用页面头组件：
  - `mgResponsivePageHeadHTML()`：移动端保持紧凑居中导航（返回 + 17/600 居中标题）；桌面 ≥900px 切换为左对齐 26/600 一级标题并隐藏“返回设置”。
  - `mgDetailPageHeadHTML()`：真正的下一级详情（连接详情、添加模型连接）在桌面与移动端都保留返回，桌面为左返回 + 22/600 左标题。
- 统一桌面一级页面：外观、模型与凭据、联网搜索、记忆与偏好、自动化、运维、当前登录、关于 Larness：
  - 标题 26px / 600、左对齐；1440×900 实测全部标题 x=264 / y=36，内容左起点 x=264，首组容器 y=98。
  - 设置页与自动化/运维统一左右 32px、`margin: 0` 左对齐；常规配置页最大宽 800px，自动化/运维最大宽 1120px（继续宽屏双栏）。
  - 移除桌面一级页面多余的“返回设置”按钮；仅下一级详情显示返回。
- 桌面端“外观”改为左侧导航直接进入的一级页面（主题分组列表，复用设置列表与 `--bg-selected` 选中态）；移动端外观继续使用 Bottom Sheet（保留 Esc 关闭与焦点归还）。
- 修正响应式断点错位：桌面标题/隐藏返回行/隐藏设置管理分组与退出登录从 `@container manage (min-width:760px)` 改为与侧栏一致的 `@media (min-width:900px)`；768×1024 平板保持移动导航（返回按钮可见），避免无侧栏却隐藏返回入口。

## 2. 桌面主从列表选中状态（P1）

- 自动化任务列表、运维应用列表与自动化运行记录统一使用 `.mg-list-row.is-selected`：
  - 复用侧栏选中色 `--bg-selected`（浅色 `#E5ECFC` / 深色 `#22304C`），文字保持原色。
  - 无左粗条、无描边、无阴影；整行铺满，分组 `overflow:hidden` 保持 18px 圆角。
  - 选中行及其相邻分割线隐藏，避免分割线穿过选中背景；hover 用 `--bg-hover`，selected 覆盖 hover，focus-visible 使用焦点环，三者独立。
  - 列表项主按钮提供 `aria-current="true"`；仅列表+详情同时可见的容器 ≥900px 列表持久显示选中背景，移动端逐级导航不长期保留列表选中背景（运行记录选中态保留）。
- 交互同步：点击列表项立即更新选中与右侧详情；默认打开正确标记当前任务/应用；切换任务、应用、运行记录同步更新；开关/刷新详情/停止/启动后保持当前选中项；数据刷新不新增历史条目。

## 3. 自动化列表开关右侧留白（P2）

- `.mg-list-row` 右侧内边距 4px → 14px，gap 8px；开关可见轨道右缘距分组右边缘实测 14px（规范 12–16px，320/375/390/430 全部一致），不同任务行同轴。
- 开关按钮保持 46×44 移动触控高度，与进入详情按钮命中区独立且不重叠；开关与箭头间距实测 12px；长任务名与异常说明自然换行，320px 无横向溢出。
- 统一其他设置开关右侧留白：`.conn-model` 右内边距 8px → 14px；`.detail-switch-row`（联网搜索）14px；`.mg-switch-field`（自动化表单）14px；未使用负 margin / 溢出裁切 / 缩小触控区。

## 4. 精简重复信息与操作（P2）

- **自动化任务详情**：移除任务管理中的“编辑任务”行；移动端只保留紧凑导航右上角“编辑”，桌面窄容器同一入口，桌面宽容器只保留详情标题右侧“编辑”（始终只有一个可见编辑入口）；任务管理分组简化为单行暂停/启用操作，保留原业务能力。
- **运维应用详情**：移除与顶部重复的“状态”信息行，分组“运行状态”更名“应用信息”；保留 PID、端口、已运行、重启次数、启动命令、资源使用、日志与应用管理操作；停止/异常时 PID、已运行、内存、CPU 显示“—”，停止动作同步清空内存/CPU，启动/重启恢复有效值。
- **模型连接异常状态**：正常连接保持低干扰状态文字 + 小圆点；额度受限使用橙色警告图标 + 简短原因；凭据失效/连接失败使用红色错误图标 + 简短原因（`.conn-warning.is-danger`）；异常行移除右侧重复彩色圆点，保留进入箭头；连接详情异常头部不再叠加彩色圆点，状态通过文字可理解。

## 5. 自动化执行计划与状态同步（P1）

- 新增单一数据模型函数：`parseAutomationSchedule()`、`computeNextRun()`、`syncAutomationTask()`、`automationNextRunLabel()`；原型虚拟时钟固定为周三 10:00。
- 移除 `js/data.js` 中所有硬编码 `nextRun` 初始值与 `auto-toggle` 中按任务 ID 写死下次运行时间的逻辑；下次运行只由 `schedule` 推导。
- 修改执行计划后同步更新：`每天 09:00` 改为 `每天 18:00` 保存后，下次运行更新为 `今天 18:00`，列表/详情/状态摘要共享同一任务数据；复杂计划无法解析时显示“待重新计算”，不残留旧时间。
- 暂停/恢复：暂停时顶部显示“已暂停”，保留原执行计划与历史运行记录，下次运行显示“暂停期间不执行”（`nextRun` 为空，不再出现“已暂停 · 下次运行 已暂停”）；恢复后按原计划重新生成有效下次运行。
- 新建、编辑、暂停、恢复、立即运行后统一同步任务状态；列表开关与详情操作数据一致。

## 6. 跨页面导航与上下文恢复（P1）

- 建立统一导航模块（`routeFromLegacy` / `routeToUrl` / `snapshotRoute` / `applyRoute` / `navigateToRoute` / `goBackTo` / `defaultBackRoute` / `captureRouteState` / `saveNavState`），改用 History API（pushState / replaceState / popstate），支持浏览器前进/后退与页面返回一致。
- 修复 `manageBackInfo()`：不再默认返回工作空间服务页、不再把返回对话固定为 `state=running`；根据真实来源栈/`from` 与当前模拟 phase 返回；新会话、对话、工作空间服务、设置、直接访问均有明确返回目标。
- 抽屉设置入口增加真实来源传递（`drawer-settings`）；设置 → 自动化/运维返回设置；自动化 → 详情返回列表；模型与凭据 → 连接详情返回列表；多层链（对话 → 设置 → 自动化 → 任务详情）逐级返回正确。
- 上下文保留：会话 ID、项目、未发送草稿、聊天/管理/工作空间滚动位置、工作空间打开文件/当前文件/目录/搜索筛选/服务页面、协作标签页与偏好；桌面侧栏“返回工作空间”回到已有工作空间上下文，不重复入栈、不循环。
- Agent 状态：等待回答、等待审批、执行中、已停止、执行失败、已完成、断线重连返回后均保持原模拟状态；离开期间停止/审批/重试计时器仍推进共享状态；正式实现规范明确“返回以最新真实任务状态为准，不得用旧页面快照覆盖后台新状态”。
- 敏感数据：凭据仅内存保存，离开/取消清空；URL、`history.state`、`sessionStorage` 导航快照均不含明文密钥；`saveNavState` 不再因 `embed=1` 跳过（仍不保存敏感字段）。
- 直接访问无来源页面：移动默认返回 `workspace?tab=services`，桌面由侧栏承担（默认 `home-desktop`）。

## 7. 组件与代码规范

- 公共组件/变量：沿用 `--bg-selected`、`--bg-hover`、`--focus-ring`、`--danger`、`--warning` 语义 token；新增 `mgResponsivePageHeadHTML` / `mgDetailPageHeadHTML` / `mg-primary-body` / `.mg-list-row.is-selected` / `.conn-warning.is-danger`；未针对单页堆叠大量 `!important` 或复杂选择器。
- 清理：移除自动化详情底部重复编辑入口；移除运维详情重复状态行；移除模型异常行重复状态点；`auto-toggle` 按 ID 硬编码清除；保留旧 V3.1 未调用辅助函数未大范围清理（不迁移）。
- 保留 V3.2 冻结项：整体视觉风格、颜色体系、移动一级大标题、移动二级居中导航、桌面持久侧栏、Composer 尺寸/圆角/按钮比例、新会话首页布局、AI 时间线形态、设置分组列表、工作空间信息架构；未新增无关装饰或功能入口。

## 8. 验证与文档

- `capture.mjs` 升级为 V3.2.1：296 项自动检查全部通过（含 112 组尺寸×主题矩阵、21 张主稿、对比原图与 7 张横向对比图）；覆盖本轮 15 项重点测试及 V3.2 回归。
- 更新 `design-system.md`、`navigation-map.md`、`verification-report.md`、`verification-report.json`；新增 `design-freeze.md`。
- 对比截图：`compare-desktop-manage.png`（V3.2 / V3.2.1 桌面设置、自动化、运维并排）、`compare-desktop-selected.png`、`compare-mobile-switch.png`、`compare-mobile-details.png`、`compare-themes.png`、`compare-320-1024.png`，以及 `compare-mobile-primary.png`。
- 未修改 V3.2 目录、未修改正式业务代码、未接入真实后端；未运行整仓 `pnpm check` / `build` / E2E。

## 9. 最终缺陷修复（P0 / P1）

### 9.1 P0：自动化编辑页面错误覆盖任务

- **根因**：`auto-edit` 仅写入无身份绑定的 `S.automation.draft` 并在保存后清空；浏览器前进恢复到 `state=edit&task=dep-health` 时 `applyRoute()` 不回填编辑草稿，`automationFormHTML()` 以 `S.automation.draft || { ...D.management.newAutomation }` 兜底，导致表单显示新建默认模板（检查文档构建 / 每周五 18:00 / pnpm docs:build）；再次保存时 `auto-save` 直接按 `activeId` 写回 `dep-health`，覆盖原任务。直接打开编辑 URL 也有同样问题。
- **状态模型修复**：
  - 新增精确查找 `automationById()`（只按 ID 返回，不回落首个任务）；原 `automationBy()` 仅供非编辑列表场景使用。
  - 草稿统一为 `{ mode, taskId, name, schedule, command, enabled, dirty }`；新增 `newAutomationCreateDraft()`、`newAutomationEditDraft()`、`automationDraftBinding()`、`ensureAutomationRouteContext()`。
  - 新建使用独立初始化逻辑（`mode=create, taskId=null`），不读取编辑草稿；编辑必须存在有效任务 ID，按当前任务最新数据初始化（`mode=edit, taskId=<id>`），禁止用 `newAutomation` 兜底或复用其他任务草稿。
  - `applyRoute()` 与初始化阶段对自动化路由重建上下文；离开编辑/新建路由清空草稿；已保存/取消草稿不恢复；浏览器前进/后退重新进入编辑页按最新任务数据重建。
  - `auto-save` 保存前校验：路由/视图与 `#auto-form[data-mode]` 一致；目标任务按 ID 存在；草稿 `mode/taskId` 与路由、表单任务 ID 一致；字段与时间合法。任何身份不一致阻止保存并提示；目标任务不存在时显示“找不到该自动化任务”错误状态与“返回任务列表”，不渲染表单、不回落其他任务。
  - `auto-back` / `auto-list` / `auto-go-list` 清理草稿与错误状态；编辑表单保留 `data-mode` / `data-task-id` 便于一致性校验。
- **验证**：新增 10 类编辑/新建/历史组合场景（保存→前进→再次保存、取消→前进、后退→前进、返回后编辑 B、保存后再次编辑、新建→取消→编辑、编辑→取消→新建、直接进入编辑页、不存在任务 ID、草稿 taskId 与路由不一致），逐项检查路由、任务 ID、表单内容、草稿归属、保存结果与其他任务不变。

### 9.2 P1：自动化时间输入校验

- **根因**：`parseAutomationSchedule()` 仅用正则抓取数字后直接计算 `Number(hour)*60 + Number(minute)`，未校验范围，`09:75` 被换算成总分钟并格式化为 `10:15`；`工作日 24:00` 超出一天但被当作可解析；无法区分非法时间、明显格式错误与合法但不支持的复杂表达式；`auto-save` 只检查非空。
- **修复**：
  - 新增 `classifyAutomationSchedule()`，在换算总分钟数之前分别校验小时 0–23、分钟 0–59；禁止分钟进位修正。
  - 明确四类结果：`valid`（`每天/工作日/每周一…周日 HH:MM`，兼容合理空格与单数字小时，保存时归一空白）、`invalid-time`、`format-error` / `empty`、`unsupported`（合法但不支持的复杂表达式：每月、多个工作日、工作日范围、间隔、5 段 cron、每小时）。
  - 未知文本不再当作复杂表达式，归为格式错误并阻止保存；`parseAutomationSchedule()` 只在 `valid` 时返回计划对象，其他返回 `null`，`computeNextRun()` 对复杂表达式显示“待重新计算”。
  - 表单在运行时间输入框下方新增 `#auto-schedule-error`（复用 `.mg-field-error` 危险色 token），保存失败时设置 `aria-invalid="true"`、自动聚焦输入框、保留其他已填字段、不修改任务数据、不使用阻塞式 `alert`；输入修正为合法/复杂表达式后立即清除错误状态。
  - 新建与编辑共用同一校验与保存路径；暂停继续显示“暂停期间不执行”且 `nextRun=null`，恢复后按计划重算；修改合法计划后列表/详情/下次运行同步更新。
- **验证**：新增合法时间 7 项（及单数字小时/多空格兼容 3 项）、非法时间 10 项、复杂表达式 5 项、明显格式/未知 8 项、新建/编辑共享校验、计划更新与暂停/恢复、错误态 320–1440px × 浅/深色几何/对比度检查；均以真实 DOM 输入与点击完成。

## 10. 设计冻结与实施约束

- 将 V3.2.1 标记为 **Design Frozen**，更新 `README.md`、`design-system.md`、`design-freeze.md`、`navigation-map.md`、`verification-report.md` 与 `verification-report.json`；新增 [`implementation-guidelines.md`](implementation-guidelines.md) 约束后续正式前端重构（原型与正式实现关系、共享组件、业务能力保护、状态管理、移动端真机验证与模块验收）。
- `capture.mjs` 在保留 V3.2.1 原有 296 项检查的基础上新增 73 项（71 项行为/校验/组合导航/错误态视觉检查 + 2 张错误态主稿截图检查），完整回归 **369 / 369** 通过；新增 2 张错误态主稿截图（移动浅色 390×844、桌面深色 1440×900），报告截图清单由 140 增至 142（含 33 张对比原图共 175 张 PNG）。
- 本轮结束后停止原型设计迭代，不创建 V3.3，不修改正式业务代码。

## 11. 设计冻结前最终补丁（标题去重 / 复杂调度基础校验）

### 11.1 移动端编辑页面标题重复

- **问题**：自动化新建/编辑表单同时渲染 `mgCompactNavHTML`（顶部居中标题）与 `.mg-detail-head h1`（正文标题），移动端出现“编辑任务 / 编辑任务”重复；桌面端也存在重复的居中导航标题 + 正文左标题。
- **修复**：自动化新建/编辑表单改用现有公共组件 `mgDetailPageHeadHTML()`（`.mg-page-head.mg-detail-page-head`）输出唯一标题，删除正文重复 `<h1>`：移动端紧凑居中标题 17/600 + 左返回（新建返回“自动化”、编辑返回“任务详情”），桌面端左返回 + 左对齐 22/600 标题；内容紧接标题（移动 8px、桌面 18px 间距），无残留空白。未新增视觉样式或更改视觉体系。
- **同步核对**：添加模型连接（`mgDetailPageHeadHTML` 唯一标题）、编辑模型连接 Bottom Sheet（仅 sheet 标题“编辑连接名称”）、设置类子页面（`mgResponsivePageHeadHTML` 唯一标题）、连接详情/自动化详情/运维日志（标题为页面名 + 具体业务实体名，不重复）均无同类重复；正文实体名称标题按规则保留。
- **提示文案精简**：时间数值非法统一为“时间无效，请输入 00:00 至 23:59 之间的时间。”；格式错误/无效计划统一为“请输入有效的运行计划，例如每天 09:00。”，保持现有错误颜色、输入框状态与焦点反馈。

### 11.2 复杂调度表达式基础合法性校验

- **问题**：上一轮仅放宽了复杂表达式范围，导致 `每0分钟`、`99 99 * * *`、`*/0 * * * *` 等明显非法表达式仍可保存。
- **修复**：重构 `isSupportedComplexSchedule()` 为基于 `inspectComplexSchedule()` / `validateCronExpression()` / `validateCronField()` 的校验：
  - 时间间隔表达式必须为正数：拒绝 `每0分钟`、`每0小时`、`每0天`、`每0周`、`每0个月`、`每0.0小时`、`每-1分钟`；保留 `每 30 分钟`、`每2小时`、`每0.5小时`、`每半小时`、`每小时`。
  - 标准 5 字段数值 Cron 基础校验：字段数量必须为 5；分钟 0–59、小时 0–23、日期 1–31、月份 1–12、星期 0–7；数值不越界；步长必须为正整数且禁止零步长（`*/0`、`*/-1`、`*/1.5`）；禁止空列表项（`0,,5`）与明显错误分隔符；范围起止合法且 start ≤ end（拒绝 `5-1`、`1-8` 越界范围）。合法示例 `0 9 * * *`、`30 18 * * *`、`*/5 * * * *`、`0 9 * * 1-5`、`0 8,12,18 * * *`、`0 0 1 * *`、`0 9 * * 7` 正常保存并继续显示“待重新计算”。
  - 非法表达式阻止保存，保留用户输入，在运行时间字段下方显示简短错误并聚焦，修正后清除；不修改原任务数据；新建与编辑共用同一校验。
- **边界**：本轮仅基础合法性校验，不实现完整 Cron 调度引擎，不引入新依赖；完整调度解析、时区与执行属于正式业务后端模块职责，正式实现以后端解析结果为准。

### 11.3 回归与文档

- `capture.mjs` 保留原有 369 项检查并新增 62 项（59 项标题/复杂调度/新建编辑校验/历史恢复检查 + 3 张新增主稿截图检查），完整回归 **431 / 431** 通过，0 失败。
- 新增主稿截图：`v321-m-automation-create-390x844.png`、`v321-m-automation-edit-390x844.png`、`v321-d-automation-edit-1440x900.png`；同时重生 `v321-m-automation-invalid-schedule-390x844.png` 与 `v321-d-automation-invalid-schedule-1440x900-dark.png` 为新错误文案。主稿共 26 张，报告截图清单 145 项（含 33 张对比原图共 178 张 PNG）。
- 同步更新 `change-log.md`、`verification-report.md`、`verification-report.json`、`design-freeze.md`、`design-system.md`、`implementation-guidelines.md`、`README.md`、`index.html` 与 `js/report-summary.js`。
- 保持 V3.2.1 为最终 Design Frozen 版本；真机验证仍需在正式开发阶段完成；未创建 V3.2.2 / V3.3，未修改正式业务代码。
