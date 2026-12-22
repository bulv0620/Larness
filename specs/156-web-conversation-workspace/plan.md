# 实施计划 · Web 重构阶段 3：对话工作区

[规格](spec.md) · [任务卡](tasks.md) · [功能审计](feature-inventory.md) · [视觉验收](visual-acceptance.md)

## 1. 现有架构约束

- `main.tsx` 使用 `BrowserRouter`；`App.tsx` 在 Mock/正式模式共用 `/`；`HomeRoute` 决定 bootstrap/认证/访问提示，认证成功后才挂载 `WorkspaceHome → AppShell → WorkspaceRuntime → WorkspacePresentation`。
- `WorkspaceRuntime` 持有 `useSnapshot`、`useSessionEvents`、`TerminalScreenProvider`、`FileLifecycle` 与 reconcile；阶段 3 不改变其订阅/生命周期。`WorkspacePresentation` 在 `view=settings` 时隐藏整个工作区 wrapper（`hidden` + `inert` + `aria-hidden`）并挂载 `ManagementPage`。
- 状态归属：`navigationStore`（`larness.nav.v1`）保存项目/会话/草稿/尺寸/折叠/文件偏好；`composerStore` 保存按桶草稿/附件托盘/策略；`timelineStore` 持有按序事件投影、turn 状态与发送/停止/审批/问答动作；`windowStore`（`larness.windows.v2`）保存资源窗口与标签；TanStack Query 保存服务器快照。禁止在新页面另建第二份业务快照。
- 既有公共组件（阶段 1）与 `--ds-*` token 已覆盖 Button/IconButton/Input/Field/Switch/Checkbox/Dialog/ConfirmDialog/BottomSheet/Toast/DropdownMenu/Tooltip/PageHeader 等；工作区新组合不新增平行组件库或第二套样式体系，不引入新依赖。
- 资源面板 `ProjectResourceSidebar`、`WindowLayer`、`ResourceDock` 保持功能不变（阶段 4 迁移）；`ProjectSidebar`、`TopBar`、`ConversationWorkspace`、`Composer`、`Timeline` 等为阶段 3 迁移对象。

## 2. 技术方案

1. **设计作用域**：新增 `apps/web/src/styles/workspace-v321.css`（在 `global.css` 之后导入或由工作区入口导入），所有规则限定在 `.ws321-root` / `.ws321-chat` / `.ws321-composer` 等命名空间下，使用 `--ds-*` token 与已存在公共类（`ds-focus-ring`、`ds-tap-44`、`ds-type-*`）；不修改旧页面 token 与资源/窗口/管理页样式。保留旧 `--canvas` 等变量供未迁移资源/旧窗口使用。
2. **外壳**：`WorkspacePresentation` 改为 `ws321-root` 横向 Flex：桌面（≥768px）`WorkspaceSidebar`（复用 `ProjectSidebar` 逻辑重写呈现，宽度 `sidebarWidth` 默认 272，`sidebarCollapsed` 时 64px 图标轨；展开时保留 `SidebarResizeHandle`）；右侧 `ws321-panel` 圆角 24px 面板包裹 `ConversationWorkspace` 与既有资源侧栏/分界/窗口层；<768px 用 `ConversationWorkspace` 内移动顶栏 + `AppShell` 抽屉层。移除工作区 `TopBar` 渲染（保留组件文件供旧 Demo 测试夹具或删除无引用前先审计；阶段 6 清理）。`TopBar` 中通知铃铛职责迁移为侧栏/抽屉“待处理”入口。设置/自动化/运维/退出/宿主身份从旧底部迁移到侧栏底部和抽屉；`JobsDialog`/`ServiceOpsDialog` 仍作为阶段 5 前兼容入口。
3. **移动抽屉**：新建 `WorkspaceMobileDrawer`（或由 `ProjectSidebar mobile` 承担内容），`mobileSidebarOpen` 控制；提供 `role="dialog" aria-modal`、关闭按钮（关闭后归还焦点）、Esc/遮罩/浏览器返回（复用 `useOverlayHistory` 或现有焦点/返回逻辑；避免新增路由）；打开时隐藏背景交互，内容与桌面侧栏共用 `ProjectSidebar`。
4. **会话头与状态**：`ConversationWorkspace` 渲染桌面 `conv-head`（54px，标题 15.5/600，状态行 + `Larness · 状态` + 耗时）与移动顶栏（52px + safe-top：菜单按钮 + 待处理徽标、居中标题/状态、右侧会话操作胶囊）；状态从 `timelineStore`/pending helpers 派生：`waitingInput`、`waitingApproval`、运行中/正在停止、失败/停止/中断/完成、连接同步中（新增 `connection` 客户端状态）。新增 `timelineStore` 连接状态字段（非持久化）与 `retryConnection`，在原 WS `close` → 重连、`open/subscribed`/同步成功时更新；Mock 模式恒为 connected。`ConversationWorkspace` 在同步中显示 `reconnect-banner` + 重试。
5. **Composer**：保持现有状态/逻辑/API 调用不变，重写 JSX 结构与 class 为 V3.2.1：表面节点保留 `data-testid="composer-surface"`（新 class 控制桌面/移动圆角/内边距/阴影）；Textarea `variant="bare"` 16px/26 行高、自然增高、max 156/180；工具栏保留原按钮/标签与顺序（新增附件、模型菜单、审批策略、联网地球、发送/停止），新增新会话项目选择按钮（桌面 `ProjectControl`，移动在 Composer 上方项目 chip），模型菜单与策略菜单使用 ds token。发送/停止按钮使用可见圆+命中区（桌面 34/36，移动 36/44）。保留 `switchNotice` 轻量浮标、附件托盘/预览/拖放、防重复、失败恢复、完全自主确认。
6. **新会话布局**：`ConversationWorkspace` 在 `centered`（无 items/idle/当前为草稿或空会话）渲染桌面居中“今天想做什么？”+ Composer，移动“新对话”顶栏 + 居中标题/项目 chip + Composer；移除旧 `WelcomeBackdrop` 装饰与旧建议文案（按阶段 1 统一文案原则不新增解释性说明；保留或精简建议由 Review 决定，优先还原原型精简布局）；旧 `Welcome.test` 等价替换为项目选择/新会话布局测试或保留精简建议入口测试并记录。草稿会话的项目切换调用既有 `startDraft(projectId)` 保留每项目独立草稿。
7. **时间线**：保留 `groupTurns`/TurnView 语义/数据逻辑与所有 aria/testid/文案，仅重构视觉类与布局：`MessageBubble` 用户浅灰气泡（`--ds-bg-secondary`）`radius 20 20 7 20`、助手 markdown 无边框（去掉旧气泡框）；`PlanCard` 改为 `tl-timeline` 步骤列表（竖线、状态标记、标题/meta，保留现有 `list` 无障碍名与状态文字节点）；`process` 折叠行样式与展开记录限高；`ToolCard`/`CommandCard`/结果卡/结算提示换 ds token；保留 `conversation-scroll-edge`、`MessageNavigator`、`jump-latest`；`SessionUsageLine` 使用 ds token 并保留所有可访问标签/进度环/hover 信息。
8. **待处理卡片**：保留 `PendingApproval`/`PendingQuestion` 逻辑、状态、键盘、aria、多审批切换和跳过二次确认；JSX 改为 V3.2.1 卡片（圆角 18px/边框 ds divider、警告/品牌图标、选项 radiogroup 风格、44px 主操作/文本操作），保留现有按钮可访问名称（“批准执行/批准部署”“拒绝”“提交/下一个/上一个”“跳过/确认跳过”等）与错误就地提示。`PendingQuestion` 在无 pending 时保持隐藏；待处理导航按钮用 `document` 查找 `[data-testid="pending-zone"]`/卡片并滚动聚焦，移动端切回对话并关闭抽屉。
9. **测试策略**：先补/改组件测试（新外壳、侧栏 rail/移动抽屉/待处理、Composer 几何与项目选择、时间线语义保持、断线状态、待处理键盘/过期）；更新因互斥视觉/旧入口而失效的选择器/断言并在 `acceptance.md` 列等价覆盖；真实 E2E 新增/更新对话流程；视觉脚本在 production build + 隔离真实 Server 上采集。

## 3. 文件与模块拆分（计划）

```text
新增：
  apps/web/src/styles/workspace-v321.css          # 工作区 V3.2.1 布局/时间线/Composer/待处理/抽屉样式（按 --ds-* 与原型几何）
  apps/web/src/components/layout/WorkspaceSidebar.tsx  # 可选：若拆出桌面侧栏壳（或直接重写 ProjectSidebar）
  apps/web/src/components/layout/WorkspaceTopBar.tsx   # 移动顶栏（菜单/标题/状态/操作）
  apps/web/src/components/layout/WorkspaceMobileDrawer.tsx # 移动抽屉（或 AppShell 内）
  apps/web/src/features/chat/ConversationHeader.tsx / conversationStatus.ts # 会话状态派生/头
  apps/web/src/features/chat/ProjectControl.tsx    # 新会话项目选择（移动 chip / 桌面 Composer 控件）
  specs/156-web-conversation-workspace/{spec,plan,tasks,feature-inventory,visual-acceptance,acceptance}.md
  scripts/visual-stage3.mjs                       # 阶段 3 视觉/几何/对比度/秘密/原型对照脚本
修改：
  apps/web/src/app/AppShell.tsx                   # 新外壳/移除 TopBar/移动抽屉/面板/保持管理隐藏与资源
  apps/web/src/components/layout/ProjectSidebar.tsx # 重写呈现，保留业务逻辑与测试覆盖
  apps/web/src/features/chat/ConversationWorkspace.tsx # 新会话/头/停靠/抽屉/待处理区域
  apps/web/src/features/chat/Composer.tsx         # V3.2.1 Composer 与控件
  apps/web/src/features/chat/ModelControl.tsx     # ds 视觉（逻辑不变）
  apps/web/src/features/chat/Timeline.tsx / TimelineItemView.tsx / SettleNotice.tsx / MarkdownText.tsx / CommandCard.tsx / MessageNavigator.tsx / SessionUsageLine.tsx / PendingApproval.tsx / PendingQuestion.tsx
  apps/web/src/features/chat/AttachmentTray.tsx / AttachmentCard.tsx / AttachmentStrip.tsx / AttachmentPreview.tsx / ConversationDropOverlay.tsx + css
  apps/web/src/features/chat/Welcome.tsx（精简/迁移）
  apps/web/src/stores/timelineStore.ts            # 连接状态/retryConnection（非持久化）
  apps/web/src/styles/global.css                  # 移除 coarse pointer 对全对话按钮的过宽强制/更新滚动边缘 token，不污染旧页面
  packages/ui/src/toast.tsx                       # top 偏移改为安全区实际值（与 docs/architecture/ui-feedback.md 同步）
  docs/architecture/ui-feedback.md                # 记录顶栏移除后的 Toast 偏移
  e2e / e2e-auth 相关测试                          # 更新互斥选择器并新增真实流程
  apps/web/src/**/*.test.tsx                      # 新/更新组件测试
  specs/ROADMAP.md / specs/README.md / STATUS.md  # 进度入口/状态
删除/替换：
  TopBar 工作区渲染（保留组件待人清理或阶段 6 删除，无引用测试审计记录）
  WelcomeBackdrop 相关测试/样式若被精简布局替代，按等价覆盖记录
```

## 4. 实施步骤

1. **CONV-1**：完成审计/规格/计划/任务/视觉方案，记录旧入口与测试映射，提交文档。
2. **CONV-2**：写外壳/侧栏/抽屉/待处理失败测试 → 重写 `AppShell`、`ProjectSidebar`、移动抽屉/顶栏骨架；移除工作区 TopBar；保留资源粉色/设置隐藏/快捷键；Review A 截图并修正；更新/补充单测与真实选择器。
3. **CONV-3**：写新会话/Composer 布局/几何/项目选择测试 → 实现 Composer、项目控件、新会话布局、附件/模型菜单样式；保留现有 Composer/模型/策略/附件逻辑与测试；Review B 截图修正。
4. **CONV-4**：写时间线视觉/语义回归测试 → 实现 Timeline/TimelineItemView/SettleNotice/Markdown/CommandCard/结果/用量/导航样式；保留全部既有语义测试；Review C 截图修正。
5. **CONV-5**：写待处理/状态/断线测试 → 实现 PendingQuestion/PendingApproval 新视觉、会话头/移动顶栏状态、connection state 与重连 banner；Review D 截图修正。
6. **CONV-6**：旧入口/选择器/兼容清理与 E2E 更新；新增真实 Server 阶段 3 对话闭环（新会话→发送→审批/问答→停止→成果→跨设置/移动抽屉→认证失效/秘密扫描）；Mock/Auth E2E 通过。
7. **CONV-7**：`scripts/visual-stage3.mjs`、全矩阵采集/实看/修正、前序回归、全量门禁、回退演练、acceptance/状态更新；工程完成后进入 `review`，独立复验通过并经人类负责人确认后收口。
8. **CONV-R1～R3（独立验收纠偏）**：按独立验收 P1/P2/P3 修正 Web 行为/布局/错误/连接/抽屉/键盘/附件与中文状态（CONV-R1）；补完整视觉门禁（预期 143 状态、原型 7 对、阶段 2 基线 8 项哈希与失败/部分口径）、扩展真实 E2E 与决策感知审批夹具（CONV-R2）；更新 Review F、验收与状态，继续保留 `review`（CONV-R3）。
9. **CONV-R4～R6（第二轮独立验收纠偏）**：S1 预览统一模态/历史/根 inert/焦点归还；S2 快照加载/失败/空/缓存区分、归属确认前禁写、精确 projectId+策略恢复；S3 短视口资源条/待处理区/可内滚 Composer 分配、重连横幅避让与 8 行输入跨安全区/附件/多题 E2E；S4 未确认连接 UI+store 双重保护、409 主动校准；Q1 `turn.failed` 码映射安全中文（REST/WS/补拉/保留正常消息与结构化详情）；Q2 结算重试/预览/粗指针 44px；Q3/P3 视觉业务状态断言、局部证据独立 `.artifacts/visual/156-partial`/秘密扫描范围、新增 9 状态共 152 矩阵、不可变版本化清单 `stage3-expected-states.v2.json` 与恢复指引；Review G/验收/状态同步，保持 `review`（CONV-R4/R5/R6）。
10. **CONV-R7～R8（第三轮独立验收纠偏）**：审批/问答 409 与提交失败立即锁定会话并启动新代次权威补拉，排队/失败重试/WS 仍连通/旧代次不得提前开放，仅最新会话与有效 pending ID 校准后恢复；补拉与临时增量竞争时权威消息按持久化顺序落位、临时增量不覆盖落库消息且不排在更早消息之前；短视口（320×320/390×420/844×390）重连横幅避开导航/会话菜单/待处理/停止，恢复后完整提交多题；附件选择/拖放/粘贴统一归属与就绪判断、禁用或 Toast 提示并保留已接收附件；`turn.failed` 仅合约认可错误码进入安全卡片，未知大写/非字符串归 `INTERNAL`；多题精确逐题断言、真实失败发送尝试零创建/上传/Turn、按项目+会话 ID 定位同名会话；修复 files 粘性工具栏点击与 m1 补拉顺序偶发根因并重复验证；门禁/视觉/回退/验收记录与 Review H、状态同步，保持 `review`（CONV-R7/R8）。
11. **CONV-R9～R12（第四轮独立验收纠偏）**：换 WS 后订阅确认与所有恢复 `connected` 的路径共用会话/代次判断，有未满足校准锁时同序号或前进重连也必须等待新的权威补拉成功，覆盖重试耗尽、停止与认证失效（CONV-R9）；审批/问答延迟 409 失败回调校验原会话与加载代次，切到草稿、其他会话、A→B→A 或认证清理后不得锁定/补拉/写入新目标，补拉入口排除草稿（CONV-R10）；视觉门禁仅对列表失败 `new-chat` 的“添加附件”豁免中心命中，其余居中工具栏正向检查附件存在、可用且中心命中，禁用变异负例必须失败（CONV-R11）；Review I、验收与状态同步，保持 `review`（CONV-R12）。
12. **CONV-R13～R14（第五轮独立验收纠偏）**：普通发送、快捷键、历史失败重试与失败快照重试共用 `sendTargetIssue` 目标校验（当前会话、可信工作区缓存、所属项目、会话加载/失败），禁止时明确原因、保留草稿/失败快照/附件/幂等键，恢复后仅向原目标提交一次并保持确认缓存语义；附件选择/拖放/粘贴与失败托盘重试统一可用性与归属，按钮与回调再校验并保留失败文件（CONV-R13）；审批/问答点击与 store 提交前按当前时间检查到期边界，支持后台恢复/重连且保留无到期字段兼容；既有终端迟到输入权响应不抢占改名框/其他编辑控件/后台隐藏工作区焦点，保留正常自动聚焦；Review J、验收与状态同步，保持 `review`（CONV-R14）。
13. **CONV-7 最终验收**：2026-12-22 完成第五轮修复独立复验，人类负责人确认阶段 3 收口。证据与验证边界见[最终验收](acceptance.md#14-最终验收)。

## 5. 数据与迁移

- 无服务端/数据库/协议/依赖迁移。持久化仅沿用 `larness.nav.v1`、`larness.windows.v2`、`larness.theme`；`sidebarWidth` 继续生效（新用户默认 272），旧偏好不清空。回滚不清理偏好。

## 6. 回滚策略

- 每个任务独立提交，可按 CONV-7 → CONV-2 逆序 revert；纠偏提交可按 CONV-R3 → CONV-R1 逆序恢复独立验收前阶段 3 树；第二轮纠偏提交可按 CONV-R6 → CONV-R4 逆序恢复到 `184e9881`；第三轮纠偏提交可按 CONV-R8 → CONV-R7 逆序恢复到 `bbd1eaa0`；第四轮纠偏提交可按 CONV-R12 → CONV-R9（含格式 `074cc4d3` 与测试收尾 `95c8c6ac`）逆序恢复到 `afef26fa`；第五轮纠偏提交可按 CONV-R14 → CONV-R13 逆序恢复到 `47fe0f6f`；回退只涉及 Web 呈现/测试/文档，不触碰服务端/数据库/契约/冻结原型/既有基线；旧界面继续按实时 Query/事件恢复，不重放写操作。

## 7. 验证命令

```bash
pnpm check
pnpm build
pnpm test:e2e
pnpm test:e2e:auth
pnpm test:e2e:prod
node scripts/visual-stage3.mjs   # 默认先构建；支持 --skip-build / --only / --scan-only
```

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 旧侧栏五入口/E2E 选择器移除 | 既有 E2E 失败或能力看似丢失 | 设置页面已接管模型/联网/记忆；自动化/运维移入侧栏主导航；逐项更新测试并记录等价路径，不删业务断言 |
| 工作区外壳改造破坏阶段 0/2 连续性 | 隐藏/恢复重挂载、订阅重复、草稿丢失 | 保持 `WorkspaceRuntime` 与隐藏 wrapper 结构；新增连续性/单测/真实 E2E；不按路由/尺寸做 key |
| 可访问性/触控在 320px/移动退化 | 操作不可达/文字截断 | 使用 44px 触控 token，移动 Composer 16px 输入、滚动/安全区公式；视觉几何断言覆盖 320/390/横屏 |
| 新样式污染阶段 1/2/未迁移资源 | 认证/设置/资源回归 | 所有新样式作用域限定 `.ws321-*`；保留旧 token；视觉脚本采集管理页/认证/资源回归与对照 |
| 断线状态与真实 WS 生命周期不一致 | 假同步/横幅不消失 | 仅在真实 WS/同步路径更新状态，Mock 恒 connected；单测模拟 close/open/1008；真实 E2E 断线重试/认证失效 |
| 大面积测试选择器更新降低覆盖 | 回归漏检 | 仅替换互斥选择器/旧视觉类断言，保留/新增语义与失败路径断言；逐项列出替换记录 |

## 9. 未决事项

- 无新增阻塞；真实设备/输入法/系统返回/安全区/读屏按 Q13 留发布前补验；资源正式迁移留阶段 4。
