# Review B · CONV-3 新会话布局与 Composer（执行者自检）

- 日期：2026-12-21
- 证据：`.artifacts/visual/156/review-b/`（本地 Vite mock 实拍 1440×900 / 390×844 新会话、Composer、项目选择菜单、模型与策略菜单）
- 范围：桌面/移动新会话“今天想做什么？”、项目选择（桌面 Composer 控件/移动项目 chip）、Composer V3.2.1 几何/工具栏/发送停止、模型/思考与策略菜单、附件标签/预览/拖放视觉、移除旧圆形背景与建议入口。

## 实际查看与几何结果

- 桌面新会话 1440×900：标题左对齐 32/40/600，Composer 24px 圆角、`16px 12px 12px 16px` 内边距、单行自然高 **104px**；工具栏含项目选择（folder + 项目名 + chevron）、添加附件（+）、模型与思考、联网地球、审批策略（short label “标准”）、可见发送圆 34 / 命中 36。
- 移动新会话 390×844：顶栏“新对话”、28/36 标题、项目 chip（44px 高）、Composer 22px 圆角、`14px 12px 8px 14px` 内边距、单行自然高 **102px**、16px 输入、44px 工具栏、可见发送圆 36 / 命中 44；无横向溢出。
- 对话底部停靠 Composer 桌面 24px / 移动 22px；项目菜单元数据/选中态清晰；模型菜单为 ds 面板（保留两级结构/空错误直达模型与凭据）；策略菜单保留四档与完全自主确认。
- 旧 `WelcomeBackdrop`/`WelcomeSuggestions`/`Welcome.test` 已删除；新会话测试改为项目选择/新会话布局/Composer 停靠等价覆盖（`WorkspaceShell.test`、`ProjectControl.test`）。

## 发现与修正

1. **Composer 单行高度偏大（126/124px）**：旧 autoGrow 下限固定 48px 覆盖了 26px 行高。→ 改为读取 CSS `max-height` 并以 26px 为下限（移动 128/桌面 156 上限）；实测桌面 **104px**、移动 **102px**。
2. **项目选择控件在非目标端仍被读取**：`.ws321-project-chip`/`.ws321-comp-btn` 的 `display` 覆盖 Tailwind `hidden md:*`，导致桌面同时暴露两个目标项目按钮。→ 改为显式 `.ws321-newchat-project` / `.ws321-comp-project` 媒体显示规则；Playwright 角色查询只命中可见端。
3. **移动 Enter 误发风险**：旧 Composer 任意端 Enter 都发送。→ 桌面 Enter 发送 / Shift+Enter 换行，移动 Enter 换行、按钮发送；IME `isComposing` 保护保留；新增组件用例覆盖移动换行与发送。
4. **新会话仍保留资源 dock**：阶段 4 迁移资源入口前保留 `ResourceDock`（终端/服务快捷入口）于新会话下方，记录为阶段 3 接受差异；原型无该浮栏。新会话整体居中位置略低待视觉矩阵最终统一微调。
5. **移动端模型菜单**：当前沿用绝对定位 ds 浮层（保留原交互/可访问名）；原型移动为底部面板，列入 CONV-6/视觉评审待办，若未改造将在验收记录为接受差异。

## 验证

- `pnpm --filter @larness/web test` 123 文件 818 项通过（新增 `ProjectControl.test` 2 项、移动 Enter 用例 1 项、New chat 布局断言 1 项）；相关 `Composer.test`/`AttachmentStrip.test`/SessionModel/SendLifecycle/DraftRecovery 全部通过。
- typecheck 通过；未修改服务端/契约/依赖/冻结原型；Composer 状态/API/防重复/草稿隔离逻辑未变。
