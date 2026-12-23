# 阶段 2 导航映射与历史表

> 对应 [spec.md §5](spec.md#5-导航与状态归属冻结) 与 [plan.md §3](plan.md#3-路由与历史实现)。基准：冻结原型 `navigation-map.md`；正式实现只使用根路径 + 白名单查询参数。

## 1. 统一地址表

| 页面/状态 | 地址 | 进入方式 | 应用内返回 |
|---|---|---|---|
| 工作区（当前项目/会话/草稿/资源） | `/` | 登录成功；管理页返回 | — |
| 设置首页 | `/?view=settings` | 工作区设置入口/旧入口/返回 | 来源工作区（`navigate(-1)`）或直达 replace `/` |
| 外观（桌面） | `/?view=settings&section=appearance` | 设置首页行/桌面侧栏（同级 replace） | 桌面侧栏返回工作空间；直达回设置首页 |
| 外观（移动） | `/?view=settings&section=appearance` | 设置首页行 push；URL 表达开启的 BottomSheet | 关闭/返回 → 设置首页；hover/焦点归还“外观”行 |
| 模型与凭据列表 | `/?view=settings&section=models` | 设置首页行/侧栏/工作区快捷/旧侧栏按钮 | 设置首页或来源工作区；添加页取消回列表 |
| 模型连接详情 | `/?view=settings&section=models&connection=<id>` | 列表项 push（宽屏同级切换 replace）；保存新连接 replace | 返回父“模型与凭据”；无效 id 显示错误+回列表 |
| 添加连接 | `/?view=settings&section=models&connection=new` | 列表“添加连接”push | 取消/返回→模型列表；保存成功 replace 为连接详情 |
| 联网搜索 | `/?view=settings&section=web-search` | 设置首页/侧栏/旧侧栏按钮 | 设置首页/来源工作区；弹层系统返回先关闭弹层 |
| 记忆与偏好列表 | `/?view=settings&section=memory`（可带 `scope`/`project`） | 设置首页/侧栏/旧侧栏/项目右键；`scope=project&project=<id>` 绑定项目 | 设置首页/来源工作区 |
| 记忆详情/编辑 | `/?view=settings&section=memory&...&memory=<id>` | 列表项 push（宽屏已有详情时 replace） | 返回记忆列表；有未保存编辑先确认；无效 id 错误+回列表 |
| 新建记忆 | `/?view=settings&section=memory&...&memory=new` | 列表“新建记忆”push | 返回记忆列表；保存成功 replace 为详情；有输入先确认 |
| 当前登录 | `/?view=settings&section=login` | 设置首页/侧栏 | 设置首页/来源工作区 |
| 关于 Larness | `/?view=settings&section=about` | 设置首页/侧栏 | 设置首页/来源工作区 |
| 自动化（兼容） | `/?view=settings`（当前内容保持） + 既有 `JobsDialog` | 工作区侧栏五按钮/设置首页管理组/管理侧栏 | 关闭弹窗仍留在当前设置页；完整页面迁移留阶段 5 |
| 运维（兼容） | `/?view=settings`（当前内容保持） + 既有 `ServiceOpsDialog` | 同上 | 同上；完整页面迁移留阶段 5 |

> 移动外观的开启/关闭通过 URL 的 `section=appearance` 表达，使浏览器/系统返回与关闭 BottomSheet 等价；不向 history 写入额外重复条目。

## 2. 旧入口 → 新入口

| 旧入口（真实代码） | 行为 | 新去向 |
|---|---|---|
| `TopBar`“外观与主题”下拉 | 原选择 light/dark/system | 移除下拉；外观由 TopBar/侧栏“设置”→设置首页→外观；主题移动 BottomSheet |
| `TopBar` 版本徽标 | 显示版本/版本未知 | 关于 Larness 页真实版本 |
| `TopBar` 主机指标 | CPU/RAM | 关于 Larness 页真实 CPU/内存/磁盘/采样 |
| `TopBar` 设置入口（新增） | — | 设置首页 `/?view=settings`（保留工作区来源） |
| `ProjectSidebar` “模型与凭据” | 打开 `ModelSettingsDialog` | `section=models`；现有测试/E2E 选择器等价更新 |
| `ProjectSidebar` “联网搜索” | 打开 `WebSearchSettingsDialog` | `section=web-search` |
| `ProjectSidebar` “记忆与偏好” | 打开 `MemoryDialog` | `section=memory`（默认作用域项目/全局按当前项目；显式 `scope`/`project` 可选） |
| `ProjectSidebar` “服务运维” | 打开 `ServiceOpsDialog` | 保留旧弹窗（阶段 5 迁移） |
| `ProjectSidebar` “自动化任务” | 打开 `JobsDialog` | 保留旧弹窗（阶段 5 迁移） |
| 项目右键“项目记忆…” | 打开项目记忆弹窗 | `section=memory&scope=project&project=<id>` |
| 移动抽屉（`ProjectSidebar mobile`） | 仅项目/会话 + 五按钮 | 新增“设置”行；五按钮同上；导航后关闭抽屉 |
| 设置首页管理组“自动化/运维” | — | 打开既有 `JobsDialog`/`ServiceOpsDialog` 兼容弹窗 |

## 3. 响应式与返回路径规则

| 场景 | 行为 |
|---|---|
| 视口 `<900px` | 不显示管理侧栏；一级页面 = `PageHeader primary`（返回 + 32/600 标题）；二级页面 = `PageHeader responsive`（紧凑返回“设置” + 居中 17/600）；详情 = `PageHeader detail`（紧凑返回父列表 + 居中标题） |
| 视口 `≥900px` | 232px 持久侧栏；一级/设置子页使用 26/32/600 左对齐标题、响应式页头隐藏返回；详情（连接、添加、记忆详情/新建）保留“‹ 模型与凭据 / 记忆与偏好”+ 22/28/600 标题 |
| 管理内容容器 `≥900px` | 模型连接/记忆列表与详情双栏；列表选中 `bg-ds-selected` + `aria-current="true"`；选择现有条目 replace；首次打开/新建 push |
| 管理内容容器 `<900px` | 单列互斥；列表为默认；点击进入详情 push，详情顶部返回；不长期显示列表选中背景 |
| 900px 外层断点跨 899↔900 | 仅布局/侧栏切换，不修改 URL/history，不重挂载 `WorkspaceRuntime`/工作区 |
| 管理容器跨 899↔900 | 仅主从/单列切换，保留当前实体与表单状态，不新增历史 |
| 侧栏同级切换 | `replace` 到目标分区；保留 `origin/depth`；侧栏 DOM 不重建；不重复堆积 |
| 浏览器前进/后退 | React Router 依据历史条目恢复 URL；页面按 URL + Query 重建；实体不存在显示错误不静默回退 |
| 直接访问 | 规范化 replace；无来源时返回：详情→父列表、分区→设置首页、首页→工作区；`origin=null` 时侧栏返回 replace `/` |
| 管理内多页后返回工作空间 | 工作区入口 push 设置后，任意管理 push 记录 `depth`；侧栏“返回工作空间”通过 `navigate(-(depth+1))` 回到原工作区历史条目（不重复入栈）；直达时 replace `/` |
| 确认/底部面板打开时返回 | 优先关闭最上层临时弹层；不导航到其他页面/不退出应用 |
| **2026-12-23 · 160 P3 修订** | 模型连接详情与添加连接在宽度 ≥900px 时也使用管理空间内独立二级页（保留 232px 侧栏、返回“模型与凭据”、列表滚动与焦点恢复），不再使用宽屏主从；记忆详情与自动化/运维沿用各自容器规则 |
| **2026-12-23 · 160 P4 修订** | 自动化与运维在桌面宽容器普通首次进入、列表成功且无指定目标和恢复对象时只读展示首项（不写入/运行、不额外入栈）；指定目标失效、加载失败、空列表或已删除对象不自动切换到其他条目；自动化列表摘要显示真实计划表达式与最近结果，表单按真实字段双列紧凑排列且保留移动底部吸附操作栏（自动化 VA-10 已落地，运维由 VA-11 跟进） |

## 4. 敏感信息与持久化

- URL 仅含 `view/section/connection/scope/project/memory`；`connection`、`memory`、`project` 为 ID/`new`，不含标题、正文、密钥、路径。
- `history.state` 仅存 `__larnessNav`（origin/depth/parent 路径与固定标签）或 `__larnessOverlay` 布尔标记；不写草稿、表单、凭据、Token/Cookie/CSRF。
- 不新增 localStorage/sessionStorage 键；复用现有 `larness.theme`、`larness.nav.v1`、`larness.windows.v2` 与认证内部的 `larness.pairing.request`（仅注册流程）。
- 导航快照不恢复业务状态；返回后由既有 Query/WS/Store 提供最新状态。
