# 阶段 3 功能审计与迁移对照（CONV-1）

> 2026-12-22 阶段 3 已收口。[最终验收](acceptance.md#14-最终验收)汇总了独立复验结果和发布前补验范围。

> 审计基线：2026-12-21，分支 `refactor/web-ui`，HEAD `7aa15527`。路径除注明外相对 `apps/web/src/`。核对真实代码/测试/契约与冻结原型，不按原型假数据扩展能力。

## 1. 现有入口审计（阶段 3 范围）

| 现有组件/文件 | 当前职责 | 真实行为/测试 | 阶段 3 处理 |
|---|---|---|---|
| `app/AppShell.tsx` | TopBar + 左 CollapsibleSidebar(ProjectSidebar) + ConversationWorkspace + 右资源栏 + WindowLayer + QuickOpen + 移动抽屉 | 工作区隐藏（`hidden+inert`）供设置复用；快捷键 ⌘K/⌘B/⌘P/Esc；mobileSidebarOpen 抽屉；根 `workspace-home` | 重写外壳为 V3.2.1：桌面侧栏+圆角面板，移动顶栏+抽屉，移除 TopBar；保留隐藏/快捷键/QuickOpen/资源栏/WindowLayer/事件生命周期 |
| `components/layout/TopBar.tsx` | 品牌、侧栏按钮、项目/状态、设置按钮、通知铃铛（待审批/问答） | 通知菜单显示当前会话 pending；设置导航；读取 timeline | 工作区不再渲染；待处理迁移到导航（侧栏/抽屉/移动顶栏徽标）；设置入口迁移到侧栏/抽屉；CONV-6 审计无引用后删除组件并清理 Mock 样例引用 |
| `components/layout/ProjectSidebar.tsx` | 项目/会话树：搜索、分页 5/5、拖拽/键盘排序、折叠、右键菜单、默认工作区、最近会话、底部设置+五管理入口+宿主身份+退出；承载 ProjectDialog/Rename*/Confirm 与 Jobs/ServiceOps 弹窗 | `ProjectSidebar.test` 大量断言（名称/aria/分页/排序/宿主/旧五入口）；`e2e-auth` 多处用“在 X 中新建会话”、旧五入口、`logout-button`；`e2e/demo` 用“最近”等 | 重写为 V3.2.1 侧栏/抽屉：新建对话、搜索输入、待处理、自动化、运维、项目列表（含独立会话）、设置、宿主身份+退出；保留全部业务逻辑/aria 约定/上下文菜单；旧五入口的去向：模型/联网/记忆由设置页面承接，自动化/运维保留兼容弹窗；更新测试与 E2E 选择器并记录等价 |
| `components/layout/CollapsibleSidebar.tsx` / `SidebarResizeHandle.tsx` | 左右栏收起动画与拖拽调宽 | `CollapsibleSidebar.test`；`panel-resize` 命中带；`e2e/demo` 宽度 268/340 | 左栏改用图标轨（272↔64）保留宽度拖拽/键控；右栏保持；分隔线标签保留；宽度默认 272（旧偏好仍生效） |
| `features/chat/ConversationWorkspace.tsx` | 会话头（标题/工作区/资源切换/会话操作）、居中新会话/普通时间线、Composer 停靠、PendingApproval/PendingQuestion、ResourceDock、拖放遮罩、RenameSessionDialog | `new-chat.spec` 断言 `data-placement`、welcome-backdrop、composer 动画/滚动边缘/拖放；`e2e/demo` 断言 dock 样式与标题；`settings-navigation` 草稿/附件跨设置；`conversation` 真实计划/停止 | 重写外壳与头：桌面 conv-head + 移动顶栏；居中标题“今天想做什么？”；保留 composer-dock/placement/动画/滚动/拖放/ResourceDock/会话操作；状态来自真实 timeline；重连 banner（新增客户端状态） |
| `features/chat/Welcome.tsx` + `welcome-backdrop.css` + `Welcome.test.tsx` | 居中新会话装饰背景、标题“想在 X 中做些什么？”、三条建议 | 单测建议填入草稿并聚焦；E2E 断言 welcome-backdrop 动画/居中 | 按原型精简为“今天想做什么？”（桌面/移动）+ 项目选择；移除装饰性 backdrop；旧测试等价替换/更新（建议入口若保留则保持测试）并在验收记录差异；不把解释文案堆回 |
| `features/chat/Composer.tsx` | 输入、发送/停止、模型/思考、策略四档+自主确认、联网地球、附件选择/粘贴/拖放/上传/转写/预览/移除/重试、草稿/失败提交/防重复、会话用量行 | `Composer.test`、`Composer.continuity.test`、`SessionModel.test`、`SendLifecycle.test`、`DraftRecovery.test`、`Attachment*`、E2E m1/web-search/draft/send/policy | 保留逻辑/状态/API/标签，重写结构与视觉，新增项目选择（新会话）；工作区样式 token 化；保持全部断连续性与防重复断言，仅更新互斥几何/class 断言 |
| `features/chat/ModelControl.tsx` | 两级模型/思考 popover，空/错误目录可跳“模型与凭据” | `Composer.test`/`SessionModel.test`/E2E m1 模型菜单 | 保留逻辑/aria/两级结构/直达链接；视觉换 ds token、位置尺寸符合原型；不新增能力 |
| `features/chat/Timeline.tsx`、`TimelineItemView.tsx`、`SettleNotice.tsx`、`MarkdownText.tsx`、`CommandCard.tsx`、`SessionUsageLine.tsx`、`MessageNavigator.tsx`、`navigatorModel.ts`、`useCommandWatch.ts` | Turn 分组/自动继续/计划/过程折叠/工具/命令/问答记录/成果/结算重试/滚动/消息导航/复制时间/用量 | `Timeline.test` 30+ 语义/类断言、`TimelineContinuation.test`、`TimelineItemView.test`、`Conversation.test`、`SessionUsageLine.test`、`navigatorModel.test`、E2E conversation/commands/m1 | 保留分组/状态/aria/testid/文案/逻辑；仅重写视觉布局与类，更新互斥类断言（如旧红框/旧卡片）；用 V3.2.1 计划/过程/成果/结算视觉；新增断线展示在会话层不破坏时间线 |
| `features/chat/PendingApproval.tsx`、`PendingQuestion.tsx`、`CommandCard.tsx` | 待处理审批/问答就地卡片；多审批切换、过期/失败；多问题/其他/跳过二次确认/键盘/超时 | `Conversation.test`、`PendingQuestion.test`、`e2e-auth/commands`,`m1`、`e2e/conversation-theme` | 保留全部逻辑/aria/按钮名/错误文案；视觉升级 V3.2.1（选项列表/卡片/主次操作/警告/品牌）；导航“待处理”定位 |
| `features/chat/AttachmentTray.tsx`、`AttachmentCard.tsx`、`AttachmentStrip.tsx`、`AttachmentPreview.tsx`、`AttachmentPreview.test`、`useConversationFileDrop.ts`、`ConversationDropOverlay.tsx` + `conversation-drop.css` | 附件托盘/已发送标签/预览（文本/原文/图片/下载/关闭）/拖放遮罩 | `AttachmentStrip.test`、`AttachmentPreview.test`、`ConversationDrop.test`、E2E draft/settings-navigation/m1 | 保留行为/测试语义；视觉 token 化、触控/对比度与文案原则；拖放遮罩、卡片/预览 ds 风格 |
| `features/chat/useSessionEvents.ts`、`stores/timelineStore.ts`、`lib/eventReducer.ts`、`stores/composerStore.ts` | 单会话事件订阅/补拉/投影/发送/停止/审批/问答/草稿/附件桶 | `WorkspaceRuntime.test`、`timelineSequenceGap`、`composerStore.test`、`SendLifecycle`、真实 E2E 断线/连续性 | 不改协议/投影语义；仅在 timelineStore 增加非持久化连接状态（断开/同步中/恢复）与重试用于 UI；Mock 模式不误报；保持 `useSessionEvents` 订阅/释放契约 |
| `components/windows/ResourceDock.tsx`、`ProjectResourceSidebar.tsx`、`WindowLayer/*` | 资源入口/文件树-Git 面板/窗口层/终端/预览/服务 | 大量资源/窗口测试与 E2E | 阶段 3 不迁移；保留功能与样式（新外壳内不破坏其布局/命中/滚动）；阶段 4 处理 |
| `features/projects/ProjectDialog.tsx`、`RenameProjectDialog.tsx`、`RenameSessionDialog.tsx`、`features/jobs/JobsDialog.tsx`、`features/serviceOps/ServiceOpsDialog.tsx` | 项目/会话对话框与兼容管理弹窗 | ProjectSidebar 测试/E2E jobs/service-ops/m1 | 保留；侧栏/抽屉新入口继续触发，dialog 内部视觉随阶段 5/6；不提前重写 |

## 2. 功能保留矩阵

| 能力 | 旧入口 | 阶段 3 入口/位置 | 必须保持的行为 | 自动化/视觉覆盖 |
|---|---|---|---|---|
| 新建会话（全局/项目） | 侧栏“新建会话”+项目加号 | 侧栏/抽屉“新建对话”+项目 `在 X 中新建会话` | 每项目/默认工作区独立草稿、聚焦 Composer、先在草稿发送建会话 | ProjectSidebar/Composer/新会话测试 + draft-continuity/send-continuity |
| 项目新增/改名/移除/排序/折叠 | 侧栏项目行/右键/添加按钮 | 同侧栏/抽屉保留按钮与菜单 | 目录选择、仅元数据删除、拖拽/键盘排序、折叠重置分页、告警指示 | ProjectSidebar.test + m1/真实 E2E |
| 会话搜索/分页/改名/归档/运行态 | 侧栏搜索/展开/右键/运行图标 | 同侧栏/抽屉 | 5/5 分页、搜索过滤、右键菜单/移动可达、运行 spinner/aria-busy、草稿标签 | ProjectSidebar.test + sidebar.spec/draft |
| 默认工作区 vs 项目 vs 独立会话 | 项目分组+最近列表 | 项目分组+独立会话分组（保留区别） | workspaceKind/scope 不串用，最近/独立会话可见 | ProjectSidebar.test + default-workspace E2E |
| 侧栏宽/折叠 | 拖拽/⌘B/收起 | 拖拽 220–360/⌘B/64px 图标轨 | 偏好 `larness.nav.v1` 保持；内容不重建 | panel-resize/AppShell 测试 + Review A |
| 移动抽屉 | 打开导航/关闭/点外 | 顶栏菜单/抽屉 | 打开关闭、导航后关闭、无草稿丢失、焦点/返回 | 移动抽屉测试 + settings-navigation + Review A |
| 待处理导航 | TopBar 铃铛 | 侧栏/抽屉“待处理”+移动菜单徽标 | 当前可知待审批/问答计数、定位卡片、无伪造跨会话聚合 | 导航/待处理测试 + Review |
| 设置/自动化/运维入口 | 顶栏设置 + 侧栏五入口 | 侧栏/抽屉设置行 + 自动化/运维主导航 | 设置走现有管理空间；自动化/运维旧弹窗真实可用 | E2E 更新 + compat tests |
| 宿主身份/退出 | 侧栏底部 | 侧栏/抽屉底部 | `server-host-*` 标识与 `logout-button` 真实退出清理 | ProjectSidebar.test + auth/auth-layout |
| 新会话布局 | 居中欢迎+Composer | 原型新会话桌面/移动 | 标题/项目选择/Composer 停靠与过渡、发送后历史 | new-chat/transition tests + Review B |
| Composer 输入/工具栏 | 旧 Composer | 同 Composer V3.2.1 | 文本/发送/停止/模型/思考/策略/联网/附件/IME/Enter/草稿/防重复/失败恢复 | 现有 Composer/SessionModel/Send/Draft 测试 + E2E |
| 模型/策略/联网设置直达 | 模型菜单空/错链接 | 同保留 | 不新增协议；共享 Query 一致 | SessionModel.test/m1/web-search |
| 时间线/计划/过程/工具/命令/成果/结算 | 旧视觉 | V3.2.1 视觉 | 事件投影/分组/状态/重试/打开结果/命令输出/限高/无障碍名全部保留 | Timeline* 测试 + conversation/commands E2E + Review C |
| 审批/问答 | 旧卡片 | V3.2.1 待处理卡片 | 批准/拒绝/切换/过期/失败；多问题/其他/跳过/超时/键盘 | Conversation/PendingQuestion 测试 + commands/m1 + Review D |
| 会话状态/断线 | 旧顶栏状态/无横幅 | 会话头/移动顶栏/重连 banner | 真实状态、断线提示+重试、恢复同步、认证失效优先 | status/store 测试 + 新 E2E + Review D |
| 资源/窗口/设置连续性 | 现有 | 外壳内保留 | 隐藏保活、订阅、文件/终端/预览/窗口、设置返回草稿 | 阶段 0/2 全量回归 + 新 E2E |

## 3. 旧测试/互斥断言替换审计（执行前登记，完成后核对）

| 测试/断言 | 旧行为 | 阶段 3 变化 | 等价/新断言 |
|---|---|---|---|
| `ProjectSidebar.test` 旧五入口/底部两行/最近 | 五图标行、最近小节、旧宿主布局 | 新侧栏：主导航、项目+独立会话、宿主/退出/设置底栏 | 保留宿主身份/排序/分页/项目/会话/右键/设置导航断言，按新结构更新入口与分组；逐项保留业务断言 |
| `e2e-auth/service-ops.spec`/`jobs.spec`/`web-search.spec`/`m1.spec`/`settings-navigation.spec` 入口点击 | 通过旧侧栏“服务运维/自动化任务/联网搜索/模型与凭据”按钮直达 | 新入口：侧栏/抽屉“运维/自动化”，设置页面“联网搜索/模型与凭据”（或管理空间） | 保留后续全部业务/权限/脱敏断言，仅更新入口步骤；记录路径 |
| `e2e/demo.spec` 最近/侧栏宽度 268/抽屉旧短标签/Placeholder | 旧视觉与旧文案 | 侧栏 272、独立会话分组、新抽屉导航、新占位“描述任务，或添加文件…” | 行为断言保留；几何/占位/入口按新设计更新并在 acceptance 记录 |
| `e2e/new-chat.spec` welcome-backdrop/旧标题/动画 | 旧圆形背景/标题“想在…中做些什么？” | 原型“今天想做什么？”无装饰背景；停靠/居中过渡保留 | 断言更新为新标题/布局/项目选择/Composer 停靠/拖放/无溢出，保留 reduced-motion 与动画时长断言（如仍适用） |
| `Timeline.test` 旧 class/颜色/边框断言 | 旧 `bg-surface-3`、旧红框/`surface` 等 | V3.2.1 token/新类 | 保留语义/无障碍/失败提示/计划/过程/结果/重试断言；更新互斥视觉类/token 断言并新增新视觉断言 |
| `e2e/conversation-theme.spec` 旧待处理按钮色/气泡 surface | 旧蓝色主按钮/旧气泡色 | ADR-085 D1 石墨/浅灰用户气泡/助教无边框 | 更新为 ds token/新颜色并保留主题/可读性/键盘/审批尺寸断言 |
| `TopBar` 相关旧测试/组件 | 旧顶栏职责 | 工作区移除 TopBar；CONV-6 删除无引用组件 | 已审计无引用并删除 `TopBar.tsx`，Mock 样例同步；通知能力由待处理导航覆盖测试 |

## 4. 审计结论

- 阶段 3 全部能力可复用现有 API/Query/store 与测试基础；无服务端/数据/契约变更。
- 主要风险：外壳/侧栏改动波及阶段 0/2 连续性、旧入口选择器、旧视觉断言；通过作用域样式、保留语义结构、逐项等价覆盖与真实 E2E/视觉回归控制。


## 5. 独立验收纠偏审计（2026-12-21）

- 保留阶段 3 全部既有业务能力与等价覆盖；新增/调整仅限 Web 呈现、客户端状态与测试。
- 独立验收发现映射：P1-01/P1-02 → Composer 容器查询与工具栏收缩/换行、短视口待处理与 Composer 高度分配；P1-03 → `timelineStore` 订阅确认/补拉/代次与重试；P2-01 → `lib/api.ts` 稳定错误映射、会话加载失败区域与重试（不暴露原文/不误报空闲）；P2-02 → `useOverlayHistory` 消费/焦点归属、抽屉导航与响应式释放；P2-03 → 44px 触控与安全区；P2-05 → `PendingQuestion` 键盘焦点/选中同步；P2-06 → 本地草稿附件预览/禁用提示；P3-01/P3-02 → 移动草稿会话菜单隐藏与中文过程状态。
- 未迁移范围与安全边界不变：服务端 API/WS/DB/配置/依赖/冻结原型均未修改；`scripts/e2e-server.ts` 只调整测试夹具（决策感知审批回复、`question multi`）。


## 6. 第二轮独立验收纠偏审计（2026-12-22）

- 仍仅改 Web 呈现/客户端状态/测试/视觉脚本/文档；服务端 API/WS/DB/配置/依赖/冻结原型/既有基线无差异。
- 映射：S1 `AttachmentPreview` 复用 Radix Dialog + `useOverlayHistory` + 根 inert/焦点归还/内容层级；S2 `useSnapshot` 状态与 `ProjectSidebar`/`ProjectControl`/`ConversationWorkspace`/`Composer` 归属确认与写保护；S3 `workspace-v321.css` 底部 dock 剩余高度分配/短视口输入 cap/重连横幅避让；S4 `PendingApproval`/`PendingQuestion` 未同步禁用 + `timelineStore` 写守卫与 409 补拉校准；Q1 `eventReducer` `turn.failed` 码映射安全中文（REST/WS/补拉共用）；Q2 `SettleNotice`/预览/粗指针 Coarse 44px；Q3/P3 视觉脚本业务断言/独立局部证据目录/版本化清单 `stage3-expected-states.v2.json`。
- 既有有效断言保持（未放宽阈值）；新增单测/真实 E2E/视觉状态见 Review G 与 acceptance §10。


## 7. 第三轮独立验收纠偏审计（2026-12-22）

- 仍仅改 Web 呈现/客户端状态/测试与文档；服务端产品逻辑、REST/WS/IPC/DB/配置/依赖、契约、冻结原型与历史视觉基线/清单无差异。
- 映射：P1 审批/问答 409 锁定 → `timelineStore` 代次/会话/epoch 校验与 `syncEvents` 新权威补拉、`lockForAuthoritativeSync`、store 写守卫；补拉与临时增量竞争 → `eventReducer` 临时占位不覆盖落库消息且权威消息按持久化顺序重排 + store 补拉期间不新建临时占位；P2 短屏重连 → `workspace-v321.css` 短视口横幅位于顶栏下方并预留安全区/工具栏高度，压缩 dock 与隐藏非必要提示；P2 附件 → `Composer` 统一就绪/归属原因，入口禁用并对文件选择/拖放/粘贴 Toast 提示，保留托盘；P2 错误码 → `eventReducer` 以共享 `ERROR_CODES` 白名单校验，未知大写/非字符串/非法码归 `INTERNAL`；P2 测试可靠性 → 多题逐题精确断言、真实失败发送尝试计数、项目+会话 ID 定位同名会话、`files.spec.ts` 显式命中等待与真实中心点击避免粘性工具栏被 Playwright 滚回顶部、`m1` 事件顺序根因回归。
- 新增/扩展测试：`timelineCalibration.test.ts`、`AttachmentAvailability.test.tsx`、`failureBackfill.test.ts`、`eventReducer.test.ts`、`timelineSequenceGap.test.ts`、`timelineApproval.test.ts`、`e2e-auth/phase3-corrective.spec.ts`、`e2e-auth/files.spec.ts`。


## 8. 第四轮独立验收纠偏审计（2026-12-22）

- 仍仅改 Web 客户端状态/测试/视觉门禁脚本/文档；服务端产品逻辑、REST/WS/IPC/DB/配置/依赖、契约、冻结原型与历史视觉基线/清单无差异。
- 映射：P1 换 WS 同序号绕过校准锁 → `timelineStore` `subscribed` 处理与 `syncEvents` 恢复路径共用 `requiredSyncGeneration`/`completedSyncGeneration` 判断，`load`/`disconnect` 重置代次；P2 延迟 409 污染草稿/新会话 → `lockForAuthoritativeSync` 与审批/问答失败/成功回调校验原 `sessionId` 与 `loadToken`，`syncEvents`/重试/排队/收尾同样校验加载代次并排除 `draft_`；P2 视觉禁用豁免过宽 → `visual-stage3-gate.mjs` `composerToolbarIssues` 仅豁免明确列表失败 `new-chat` 的附件禁用，正向断言正常附件入口存在/可用/命中，gate 单测与隔离脚本变异负例覆盖。
- 新增/扩展测试：`timelineCalibration.test.ts`（+3）、`timelineSwitchIsolation.test.ts`（4）、`phase3-corrective.spec.ts`（+3）、`visual-stage3-gate.test.mjs`（+1）。


## 9. 第五轮独立验收纠偏审计（2026-12-22）

- 仍仅改 Web 客户端状态/交互/测试与文档；服务端产品逻辑、REST/WS/IPC/DB/配置/依赖、契约、冻结原型与历史视觉基线/清单无差异。
- 映射：P1 禁止发送时重试仍可创建 Turn → 新增共享 `lib/sendTarget.ts`（`sendTargetIssue` 统一校验导航会话/时间线加载结果/会话加载失败/工作区可信状态/项目归属；`workspaceTrustFromQueryState` 让 store 读取已确认 Query 缓存并在后台刷新失败时保留可信语义）；`Composer` 普通发送/快捷键/失败快照重试、`ConversationWorkspace`/`Timeline` 历史失败重试与 `timelineStore.send` 全部共用；禁止时在工作区状态、结算卡、失败快照区和按钮 `title` 明确原因，保留草稿/原失败快照/附件/幂等键，恢复后仅向原会话提交一次；P2 附件托盘重试 → `AttachmentTray` 重试按钮接入 disabled/title，`Composer.retryItem` 复核当前会话桶、时间线加载、当前 Query 目标与会话归属，禁止时保留失败文件/草稿，恢复后手动上传一次；P2 审批/问答到期边界 → `PendingApproval`/`PendingQuestion` 点击时 `Date.now()` 复核、过期即刷新禁用并监听 visibilitychange/focus，`resolveApproval`/`answerInput` 在请求前拒绝过期决策且无锁/补拉副作用，保留无 `expiresAt` 审批兼容；R-16 既有 P1 终端焦点 → `LiveTerminalView.shouldFocusTerminalOnLease` 保护可见性/隐藏与 inert/编辑控件/外部模态，正常创建仍自动聚焦。
- 新增/扩展测试：`sendTarget.test.ts` 5、`sendTargetGuard.test.ts` 4、`SendTargetUi.test.tsx` 2、`PendingDecisionExpiry.test.tsx` 5、`terminalFocus.test.ts` 4、`Timeline.test.tsx` +1、`AttachmentAvailability.test.tsx` +1、`AttachmentTray.test.tsx` +1、`stalePending.test.ts` +2 与 `e2e-auth/phase3-corrective.spec.ts` +6 项真实 E2E；详见 [Review J](review-j.md)。
