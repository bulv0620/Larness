# 153 任务卡

[规格](spec.md) · [计划](plan.md) · [路线图](../ROADMAP.md)

首批已就绪，从 WC-1 开始。任务状态以路线图为准。路径相对 apps/web/src，E2E 目录相对仓库根。每项单独提交，测试先行。若超出两天先按测试边界拆分。

| ID | 依赖 | 状态 | 目标、交付路径 | 测试与验收 |
|---|---|---|---|---|
| WC-1 | PRX-5 | done | 建立 AppShell 组件测试夹具，记录当前认证、订阅和资源退出基线，收集旧界面同状态证据；app、features/workspace、test | A7–A8；覆盖未授权、已授权、注销；旧版 3 个宽度各两主题。不得引入产品测试入口。见 [基线记录](wc-1-baseline.md) |
| WC-2 | WC-1 | done | 在 app/AppShell、features/chat/useSessionEvents 提取唯一会话订阅边界 | A1、A3、A4；替换展示子树、模拟重复和缺序、快速切会话；回归 timelineSequenceGap、timelineApproval。见 [WorkspaceRuntime 测试](../../apps/web/src/app/WorkspaceRuntime.test.tsx) |
| WC-3 | WC-2 | done | 在 features/chat/Composer、stores/composerStore 保护暂离时输入上下文，保留现有发送动作 | A2、A4；测试换项目、附件完成迟到、移除、中文组合输入和双击发送；回归 Composer、ConversationDrop。见 [Composer 连续性测试](../../apps/web/src/features/chat/Composer.continuity.test.tsx) |
| WC-4 | WC-3 | done | 在 components/windows/WindowLayer、features/files/FileLifecycle 分离文件监听和视窗 | A5–A6；FileWindow、e2e-auth/files，测试保存失败、取消关闭与跨作用域同名文件。见 [FileLifecycle 测试](../../apps/web/src/features/files/FileLifecycle.test.tsx) |
| WC-5 | WC-4 | done | 在 features/terminals/TerminalScreens、components/windows、app 提升终端缓存并核对快捷键归属 | A5、A7；TerminalClose、e2e-auth/terminals；临时隐藏、恢复、显式关闭分别核对请求与屏幕实例。见 [TerminalScreens 测试](../../apps/web/src/features/terminals/TerminalScreens.test.tsx) |
| WC-6 | WC-5 | done | 汇总验收与回退结果到本目录 acceptance.md；各场景关联测试、截图、平台和缺口 | A1–A8；按计划执行完整门禁，复查旧版无视觉变化及授权清理。未测不得标通过。见 [验收记录](acceptance.md) |
