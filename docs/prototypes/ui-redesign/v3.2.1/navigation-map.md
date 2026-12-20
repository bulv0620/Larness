# Larness UI V3.2.1 · 导航关系与上下文恢复

> 日期：2026-12-20 · 状态：Design Frozen（正式前端 UI 重构设计基准）<br>
> 对应 `prototype.html?screen=…` 与 `index.html`<br>
> 本轮重点：统一导航来源、浏览器前进/后退、多层返回、管理页上下文恢复、自动化编辑/新建上下文与 Agent 状态保留；正式实施约束见 [`implementation-guidelines.md`](implementation-guidelines.md)。

## 1. 两套使用空间

```
工作空间                               管理空间
├─ 新会话 / AI 对话                    ├─ 个性化：外观（桌面一级页面，移动 Bottom Sheet）
├─ 项目与历史会话                       ├─ AI 与工具：模型与凭据 / 联网搜索 / 记忆与偏好
├─ 文件 / Git / 终端 / 预览             ├─ 管理：自动化 / 运维
└─ 开发服务（临时）                     └─ 实例：当前登录 / 关于 Larness
                                         底部：退出登录
```

- 工作空间保持 V3.2 的移动首页、对话、桌面新会话、桌面协作分栏与全屏移动工作空间。
- 管理空间统一渲染为 `#manage-shell`：桌面左侧 `#manage-side`（232px，持续存在），右侧 `#manage-scroll > #manage-content`（唯一滚动区）。
- 从工作空间或设置/对话直接进入自动化/运维时，仍使用同一管理空间外壳与同一套统一导航。

## 2. 统一导航机制（V3.2.1）

`js/app.js` 内集中实现，不再分散使用 `location.href` 重新加载页面：

| 职责 | 函数 |
|---|---|
| 旧参数/链接兼容与 URL 生成 | `routeFromLegacy()`、`protoUrl()`、`routeToUrl()` |
| 当前页面快照与逻辑键 | `snapshotRoute()`、`routeKey()` |
| 进入/恢复路由并渲染 | `applyRoute()`、`mountScreen()` |
| 前进入栈/替换栈顶 | `navigateToRoute()`、`syncCurrentHistoryRoute()` |
| 返回目标推导与执行 | `defaultBackRoute()`、`manageBackInfo()`、`goBackTo()` |
| 草稿/滚动/状态快照 | `captureRouteState()`、`saveNavState()` |
| 浏览器历史事件 | `window.addEventListener("popstate", …)` |

规则：

1. 页面内导航（抽屉、设置入口、管理侧栏、列表进入详情、编辑/新建、日志）统一走 `navigateToRoute`，使用 `history.pushState` 记录实际历史；替换型动作（添加连接完成、创建任务完成、同一详情中切换选中项/运行记录）使用 `history.replaceState`，不重复堆积相同页面。
2. 离开当前页面前调用 `captureRouteState()`，把当前屏幕/视图滚动位置保存到 `S.routeScroll`（工作空间继续使用 `S.workspace.scroll`），并同步输入框草稿到 `S.drafts`。
3. `goBackTo(fallback)`：栈长度 > 1 时调用 `history.back()`，由 `popstate` 恢复来源页面；直接打开无来源（栈长度 1）时使用 `replaceState` 进入推导出的父级/默认返回目标，不形成循环。
4. `popstate` 读取历史条目的 `{ route, stack }`，恢复页面与视图；`history.state` 只保存路径参数，不含凭据/密钥。
5. `window.resize`/断点变化不改变已保存导航来源；管理侧栏切换只更新 `#manage-content`，不销毁 `#manage-side`。
6. 数据刷新（开关、立即运行、测试连接、停止/重启等）只重绘当前区域，不新增历史条目，保持当前选中项与滚动位置；路由中会变化的 id（如新运行记录）用 `replaceState` 同步。
7. 浏览器前进/后退与页面返回按钮行为一致；直接打开 URL 后按页面返回会先按层级回退（详情→列表、子页→设置），不产生循环或重复栈。

### 2.1 返回来源与目标（统一表格）

| 来源 | 操作 | 返回文案 | 返回目标 |
|---|---|---|---|
| 新会话 `home-mobile` | 抽屉 → 设置 / 自动化 / 运维 | 工作空间 | 原 `home-mobile`（保留草稿与 composing 状态） |
| 当前对话 `chat` | 抽屉 → 设置 / 自动化 / 运维 | 对话 | 原 `chat`（保留当前 phase、草稿、滚动位置；**不重置为 running**） |
| 工作空间服务 `workspace?tab=services` | 前往运维 | 工作空间 | 原 `workspace?tab=services`（保留服务子页、serviceId、打开文件与滚动） |
| 设置根页 | 管理分组 → 自动化 / 运维 | 设置 | 原设置根页（恢复滚动与行焦点） |
| 自动化列表 | 进入任务详情 | 自动化 | 原自动化列表（恢复滚动） |
| 运维列表 | 进入应用详情 | 运维 | 原运维列表（恢复滚动） |
| 模型与凭据列表 | 进入连接详情 / 添加连接 | 模型与凭据 | 原连接列表（恢复滚动；取消添加清空草稿） |
| 任务详情 | 编辑任务 | 任务详情 | 原任务详情；保存后回详情；取消不保存；编辑草稿绑定 `mode=edit + taskId`，按任务最新数据初始化 |
| 自动化列表 | 新建任务 | 自动化 | 原列表；创建成功进入新任务详情（替换新建页）；新建草稿 `mode=create + taskId=null`，独立初始化，不读取编辑草稿 |
| 编辑/新建路由 | 浏览器前进/后退、直接访问 | 按 URL 路由参数 | 编辑路由必须带有效 `task=<id>`；按当前任务重建编辑上下文，已保存/取消旧草稿不恢复；任务不存在显示错误状态并可返回列表，禁止回退到其他任务或新建模板 |
| 编辑/新建表单 | 取消 / 保存 | 任务详情或列表 | 旧草稿立即失效；保存前校验路由模式、目标任务存在、草稿任务归属、字段/时间合法性，任一不匹配阻止保存 |
| 应用详情 | 查看全部日志 | 详情 | 原应用详情；保留跟随开关与来源应用 |
| 桌面管理侧栏 | 返回工作空间 | 侧栏固定入口 | 原 `home-desktop`（栈中已有则回到该历史条目，否则替换进入，不重复堆积） |
| 直接打开无来源 | 一级管理页返回 | 工作空间 | 移动默认 `workspace?tab=services`；桌面由侧栏承担（默认 `home-desktop`） |
| 直接打开带 `from=` | 一级管理页返回 | 按 `from` | 兼容 `from=settings|chat|workspace|home-mobile|home-desktop`；`chat` 返回 URL 使用当前 phase，不再固定 `running` |

### 2.2 多层导航示例

```
对话（等待回答 / 草稿 / 滚动位置）
  → 设置（根页）
  → 自动化（列表）
  → 任务详情（运行记录）

依次返回：
任务详情 → 自动化列表 → 设置根页 → 原对话（phase=question、草稿、滚动位置均保留）
```

浏览器前进/后退沿同一历史栈移动：从任务详情后退到自动化列表再后退到设置，前进可回到对应详情；不出现重复页面或循环。

### 2.3 自动化编辑上下文与历史（最终修复）

- 草稿状态显式保存 `mode`（`create|edit`）、`taskId`、`name`、`schedule`、`command`、`enabled`、`dirty`；编辑草稿与任务 ID 绑定，新建草稿 `taskId=null`。
- `applyRoute()` 进入 `automation:edit` 时按路由 `task` 查找精确任务并重建编辑上下文；进入 `create` 时保留有效新建草稿或建立独立新建默认表单；离开编辑/新建路由清空草稿。
- 已知问题修复路径：编辑 `dep-health` → 保存（草稿清空并回详情）→ 浏览器前进 → 重新进入编辑路由时按 `dep-health` 最新数据初始化，而非读取 `newAutomation` 模板，也不会覆盖原任务。
- 编辑后取消、浏览器后退/前进、直接访问 `?screen=automation&state=edit&task=<id>`、不同任务间切换、保存后再次编辑均重新建立有效上下文；已保存或主动取消的旧草稿不恢复。
- 保存前校验：① 当前路由/视图仍为 `create|edit` 且与表单 `data-mode` 一致；② 编辑目标任务按 ID 存在；③ 草稿 `mode/taskId` 与路由、表单任务 ID 一致；④ 名称/命令非空、运行时间通过 `classifyAutomationSchedule()` 校验。任一身份不一致阻止保存并提示。
- 目标任务不存在：显示“找不到该自动化任务”错误状态与“返回任务列表”，不渲染编辑表单、不静默选中其他任务；缺失 `task` 参数的编辑路由同样不允许编辑。

## 3. 桌面端管理空间（≥900px 视口）

### 3.1 共享侧边导航

```
返回工作空间            ← 回到已有 home-desktop 上下文，不重复入栈
Larness
个性化
  外观                  ← 桌面一级页面（移动端仍为 Bottom Sheet）
AI 与工具
  模型与凭据
  联网搜索
  记忆与偏好
管理
  自动化
  运维
实例
  当前登录
  关于 Larness
───────────────
退出登录                ← 统一确认弹窗
```

- 宽度 232px，白底，右侧 1px 分割线；当前项低饱和雾蓝底 + 品牌文字，并同步 `aria-current="page"`。
- 左侧导航直接进入的外观、模型与凭据、联网搜索、记忆与偏好、自动化、运维、当前登录、关于 Larness 均视为**桌面一级页面**：左对齐 26/600 标题，无正文返回按钮，与自动化/运维共享同一标题几何与内容左起点。
- 侧栏在模块间切换时仍只更新右侧内容；`#manage-side` 节点不销毁、宽度与位置不变。
- 外观桌面一级页面使用 `settings-list` 主题列表，选中行复用设置列表状态；移动端从设置根页/直接参数打开外观仍使用 Bottom Sheet（保留原有焦点归还与 Esc 关闭）。
- 桌面内容区不再重复放置一级标题上方的返回行，也不再在设置页正文重复“退出登录”。

### 3.2 右侧内容与容器响应式

- 设置：内容最大宽度 800px，左对齐（`padding: 0 32px 48px`）。
- 自动化 / 运维：最大宽度 1120px，左对齐；内部 `.mg-workspace` 按内容容器宽度切换：
  - 容器 ≥ 900px：列表（300–350px）+ 详情双栏；左侧选中项低饱和浅蓝灰背景（`--bg-selected`），右侧详情与选中项同步；列表当前项 `aria-current="true"`。
  - 容器 < 900px：单列；列表为默认，点击行进入详情，详情顶部出现紧凑返回导航；1024×768 桌面使用此单列模式，不出现三栏挤压。
- 视口 900–991px 时侧栏已显示但内容容器不足 760px，仍属于桌面一级页面（26/600 左对齐标题、无返回行），保证标题体系与侧栏断点一致。
- 768×1024 平板无侧栏，保持移动导航（居中标题 + 返回）。

### 3.3 二级页面与返回

| 页面 | 入口 | 桌面表现 | 移动/窄容器返回 |
|---|---|---|---|
| 外观 | 侧栏 / 设置根页行 | 一级页面，26/600 左标题 | 根页行 → Bottom Sheet；关闭/Esc 归还焦点 |
| 模型与凭据 | 侧栏 / 设置根页行 | 一级页面，26/600 左标题 | 紧凑导航返回设置根页 |
| 连接详情 / 添加连接 | 模型与凭据 | 下一级详情，保留左返回“模型与凭据” + 22/600 标题 | 紧凑导航返回模型与凭据；独立 URL 层级 |
| 联网搜索 / 记忆与偏好 / 当前登录 / 关于 Larness | 侧栏 / 设置根页行 | 一级页面，26/600 左标题 | 紧凑导航返回设置根页 |
| 自动化任务详情 | 自动化列表 | 宽容器双栏保留列表选中；窄容器详情返回列表 | 紧凑导航返回自动化列表，恢复滚动 |
| 新建 / 编辑自动化 | 加号 / 任务详情编辑 | 独立表单页；保存/取消回详情或列表 | 同左；取消不保存草稿 |
| 运维应用详情 | 运维列表 | 宽容器双栏保留列表选中；窄容器详情返回列表 | 同上 |
| 运维日志 | 应用详情“查看全部” | 独立日志页，返回详情保持选中应用 | 返回应用详情，保留跟随开关 |

## 4. 移动端导航（<900px 管理侧栏隐藏）

### 4.1 一级页面

| 一级页面 | 顶部返回（来源） | 标题 | 右上角操作 | 内容 |
|---|---|---|---|---|
| 设置 | 动态：`工作空间` / `对话` / `设置` | 设置 32px/600 左对齐 | 无 | 个性化 / AI 与工具 / 实例 / 管理分组 + 退出登录 |
| 自动化 | 动态：`工作空间` / `对话` / `设置` | 自动化 32px/600 左对齐 | 44×44 圆形 `+`（`aria-label="新建任务"`） | 任务列表；无任务时显示空状态与创建按钮 |
| 运维 | 动态：`工作空间` / `对话` / `设置` | 运维 32px/600 左对齐 | 无 | 正式应用列表 |

- 三页返回按钮、标题位置、标题与首组列表间距保持 V3.2 数值（390×844：标题 x=16/y=59，返回 x=10/高 44，首组列表顶部 y=150）。
- 设置根页保留「管理」分组（自动化、运维），进入时带 `from=settings`（兼容直链），页面返回通过历史栈回到设置根页。
- 移动端设置子页（外观除外）保留二级居中导航与“设置”返回；外观保留 Bottom Sheet。

### 4.2 二级导航

- 移动二级页面使用 `mg-compact-nav` / `mg-responsive-head` 移动态：左返回、居中标题 17/22、右侧可选操作。
- 自动化详情移动端只保留右上角“编辑”一个入口；任务管理只保留暂停/启用操作。
- 模型与凭据 → 连接详情/添加连接；自动化列表 → 任务详情 → 编辑；运维列表 → 应用详情 → 日志；均按层级入栈返回。
- 详情返回恢复来源列表滚动位置与焦点（列表滚动写入 `S.routeScroll` / `S.workspace.scroll`）。

## 5. Agent 状态与上下文恢复（重点）

- 返回对话时**禁止**把 phase 固定写成 `running`：`manageBackInfo()`、抽屉返回、工作空间 `mws-back`、浏览器历史恢复均沿用当前模拟状态。
- 已验证保留：`question`（等待回答）、`approval`（等待审批）、`running`（执行中）、`stopped-*`（已停止，含停止前来源）、`failed`（执行失败）、`completed`（已完成）、`reconnecting`（断线重连）。
- 原型中在离开页面期间，停止/审批/重试等模拟计时器仍会更新共享 `S.chat` 状态；返回后渲染最新状态，而不是历史 URL 快照中的旧状态。
- **正式实现规范**：页面导航快照只用于布局与草稿恢复；Agent 任务状态必须来自运行时/后端最新状态订阅，返回时不得用旧页面快照覆盖后台产生的新状态。原型用共享内存状态模拟这一约束。
- 保留上下文：
  - 当前会话 ID（原型 `D.scenario.id = refactor-login`）与当前项目 `S.composer.project`；
  - 未发送草稿（新会话、对话、桌面新会话、协作文本、工作空间编辑草稿）；
  - 原始滚动位置（对话 `#chat-scroll`、管理滚动区 `S.routeScroll`、工作空间 `S.workspace.scroll`）；
  - 工作空间资源：打开文件列表 `openFiles`、当前文件 `activeFile`、目录 `dirPath`、搜索筛选 `search`、Git 子页、serviceId 与服务子页；
  - 桌面协作已打开文件标签页、编辑器宽度/导航折叠偏好（`S.collab` 在 SPA 切换中保留；`resume=1` 时恢复标签页与面板）；
  - 详情页来源列表与必要筛选条件；模型/自动化/运维管理数据在同一 `S` 实例内保留。
- **敏感数据**：凭据输入仅存在内存（密码类型），取消/离开/保存后清空或仅保留掩码；`saveNavState()` 不写入 `addDraft.secret`、`replace-secret` 或完整密钥，URL/`history.state` 不含密钥；验证覆盖 URL、history.state、sessionStorage 与 DOM 文本。

## 6. 导航状态保存与恢复

- `saveNavState()` 写入 `sessionStorage["larness-v31-nav"]`（不再因 `embed=1` 跳过；仍不保存敏感字段）：会话 ID、草稿、composer 选择（附件仅 id/name/meta）、`routeScroll`、chat phase/stoppedFrom/answer/scrollTop、工作空间标签页/文件/搜索/滚动/Git/终端/偏好、协作面板/标签页/折叠偏好。
- 页面切换、`pagehide` 时保存；`?resume=1` 时恢复非敏感上下文（`embed=1` 的截图矩阵不会带上 `resume`，保证确定性）。
- SPA 历史切换直接保留内存 `S` 状态；刷新后通过 `resume` 恢复草稿、标签页、滚动与模拟阶段。

## 7. 弹层与焦点

- Bottom Sheet / 居中弹窗 / Alert / Popover / Drawer 共享 Overlay 管理器：焦点陷阱、初始焦点、Esc 关闭、遮罩关闭、关闭后归还触发元素。
- 移动端：外观、模型/审批/项目选择、附件、更换凭据、编辑名称使用 Bottom Sheet；桌面端 Sheet 为 440px 居中弹窗，Alert 为 380px 居中确认框（本轮未改变）。
- 桌面外观为一级页面；移动外观仍为 Bottom Sheet。
- 禁止多层弹窗叠加：打开新浮层前 `openOverlay` 关闭当前浮层；凭据输入关闭时清空。

## 8. 原型直达参数

基础：`prototype.html?screen=<screen>&embed=1&theme=dark`；`embed=1` 隐藏外部工具条；`theme=dark` 深色；`safe=1` 模拟安全区；`from=<来源>` 管理页返回来源；`run=<id>` 自动化运行记录。

| screen | 常用 state / 参数 |
|---|---|
| `login` | `state=help` |
| `home-mobile` | `state=composing|keyboard` |
| `chat` | `state=running|question|deferred|approval|failed|stopped-question|stopped-approval|stopped-failed|stopped-running|completed|reconnecting|keyboard`；`answer=keep|remove|mobile-hide` |
| `home-desktop` | `state=collapsed` |
| `collab` | `state=files|git|terminal|preview|focus|expand|view-workspace|nav-collapsed`；`tree=1` |
| `workspace` | `tab=files|git|terminal|preview|services`；`state=search|transfers|file|edit|diff|history|terminal-*|preview-*|service-*` |
| `settings` | `state=root|models|connection|add-model|replace-key|edit-connection|delete-connection|models-empty|appearance|web|memory|session|about|logout`；`connection=<id>`（桌面 `appearance` 为一级页面，移动为 Bottom Sheet） |
| `automation` | `state=list|detail|failed|edit|create`；`task=<id>`（`edit` 必须携带有效任务 ID，不存在时展示错误状态）；`run=<id>` |
| `ops` | `state=list|detail|logs|confirm`；`app=<id>` |

## 9. 原型工具条

非嵌入模式下位于产品视口之外的顶部静态栏：返回总览、9 个屏幕入口、当前屏幕状态切换、浅色/深色切换、重置。`embed=1` 时隐藏，所有截图与验证均使用嵌入模式。
