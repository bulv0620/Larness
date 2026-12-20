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
| WC-7 | WC-6 | done | 修复草稿审批策略 `standard` 被当作未选择的问题；保留显式策略并贯通发送参数 | standard/默认策略矩阵、暂离与切换、真实 Server E2E；断言 UI、store、请求参数与服务端生效策略。见 [SessionModel 策略矩阵](../../apps/web/src/features/chat/SessionModel.test.tsx) 与 [真实 Server E2E](../../e2e-auth/policy-continuity.spec.ts) |
| WC-8 | WC-7 | done | 按项目/默认工作区保存新会话草稿上下文，真实 `startDraft`/`commitDraft` 路径恢复与清理 | 项目 A↔B、默认工作区、既有会话、附件/模型/策略恢复、成功清理、失败保留、迟到异步、项目移除。见 [DraftRecovery 测试](../../apps/web/src/features/chat/DraftRecovery.test.tsx) 与 [真实 Server E2E](../../e2e-auth/draft-continuity.spec.ts) |
| WC-9 | WC-8 | done | 建立统一交互作用域判断，约束隐藏/惰性/非活动/弹窗下的文件保存与文件粘贴等全局监听 | 可见/隐藏/inert/aria-hidden/最小化/非活动/弹窗/defaultPrevented/多编辑器/恢复/卸载。见 [FileWindow 交互测试](../../apps/web/src/features/windows/FileWindow.interaction.test.tsx) 与 [文件粘贴测试](../../apps/web/src/features/files/filePasteScope.test.tsx) |
| WC-10 | WC-9 | done | 第二轮完整验收、视觉复拍与记录追加 | `pnpm check`、`pnpm build`、三套 E2E、A1–A8 回归与第二轮验收记录。见 [第二轮验收记录](acceptance.md#7-第二轮独立审查纠错验收wc-7wc-10) |
| WC-11a | WC-10 | done | 建立按草稿/会话身份管理的发送生命周期与原子结算（`beginSubmission` / `acceptSubmission` / `failSubmission` / `migrateDraft` / `releaseSubmission`），修复首次发送期间编辑丢失、切换会话后已发送内容重现、组件重挂载重复发送；处理附件消费与失败冲突恢复 | 可控延迟下复现三问题并先红后绿；临时/正式会话、项目切换、重挂载、`timelineStore.load()`、附件与失败恢复回归；真实导航与 Composer 挂载路径。见 [发送生命周期测试](../../apps/web/src/features/chat/SendLifecycle.test.tsx) |
| WC-11b | WC-11a | in_progress | 第三轮完整回归：真实 Server E2E 延迟发送/切换验证、整仓门禁、构建、三套 E2E、视觉与回退核对，追加第三轮验收记录 | `pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`；保留前两轮记录并追加第三轮。见 [验收记录](acceptance.md) |
