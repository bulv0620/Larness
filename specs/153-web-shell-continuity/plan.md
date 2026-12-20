# 153 实施计划 · 先拆生命周期

[规格](spec.md) · [任务卡](tasks.md) · [后续布局决策](../../docs/adr/ADR-085-web-presentation.md)

## 现状与目标

[WorkspaceHome](../../apps/web/src/features/workspace/WorkspaceHome.tsx)管理会话监测，[AppShell](../../apps/web/src/app/AppShell.tsx)内部使用 [useSessionEvents](../../apps/web/src/features/chat/useSessionEvents.ts)，卸载会 disconnect。[WindowLayer](../../apps/web/src/components/windows/WindowLayer.tsx)同时管理窗口展示和文件、终端生命周期。直接把这些组件改为同级路由会引入清理副作用。

保留认证成功后唯一的 AppShell，在其现有数据就绪边界内提取稳定的运行层和可切换的呈现层。运行层不依赖桌面/移动布局和页面名称。只让测试夹具替换呈现内容，正式界面仍为当前工作区。Mock 继续不启用真实文件监听。不要让现有登录门禁外移到全局 Provider 之上。

| 责任 | 处理方式 | 失败保护 |
|---|---|---|
| 会话事件 | 移动现有 hook 到稳定父层，删除旧调用；保留 timelineStore 内 load/disconnect 和序号逻辑 | 测初次挂载稳定后的增量，兼容 StrictMode 初始重挂。切换真实 ID 才释放再订阅；登出完整卸载 |
| 草稿与附件 | 保留 composerStore 现有 sessionId 分桶。提取 Composer 中需跨暂离保留的托盘、转录归属、draftPolicy 到会话内存边界。保持现有首条发送和切换语义 | 空 ID 桶不可跨项目复用，转录结束校验所属草稿；不保留原生 input、确认态和秘密。卸载/移除释放临时 URL，恢复不自动发送 |
| 文件与终端 | 将 TerminalScreenProvider 放到所有窗口内容共同父层，沿用全量 windows；FileLifecycle 只挂一次并保留原关闭对话框与监听 | TerminalScreens 用 tab.id 回收，过滤成可见窗口会误回收。保持命令终止和屏幕释放分离。外部改动按当前 scope 处理 |
| 焦点与快捷键 | 审查 AppShell 键盘处理、WindowLayer 指针监听以及输入框焦点。面板不可见时不消费业务快捷键，认证与资源清理照常执行 | 暂离时不把点击透传到底层，不对隐藏编辑器发送键盘事件，返回只恢复仍存在的元素 |

## 取舍和回滚

整页隐藏可暂时保留状态，但隐藏层会继续接收全局监听；两套壳同时挂载会产生重复订阅。选择共享一个运行层。不要为了测试给生产环境增加演示路由。先把现有能力的基线与失败用例放到对应任务，再执行最小提取。发现订阅泄漏、关闭语义改变或越权时回退对应任务提交，不清空偏好、不重启资源。若提取中发现需改协议或现有业务，单独提案。

## 验证顺序

先在现有组件测试环境构建可替换子视图，新断言必须能捕获重复监听、意外释放、串写或错误提交。每个任务跑相关 Vitest 与 pnpm check。最后跑 pnpm build、pnpm test:e2e、pnpm test:e2e:auth、pnpm test:e2e:prod，核对验收矩阵。使用隔离测试实例；记录认证器、浏览器、系统、未验证项与清理结果。禁止在用户工作项目运行破坏性验证。

## 第二轮纠错补充（WC-7～WC-10）

| 问题 | 最小修正 | 测试与保护 |
|---|---|---|
| 草稿审批策略 `standard` 被 `setDraftPolicy` 当作清除，回退项目默认值 | `draftPolicies` 保留全部显式策略键；`undefined` 才表示继承；发送链路既有 `updateSession` 参数不变 | 策略矩阵断言 UI、store、send 参数、请求参数与真实 Server 会话/项目默认结果；服务端规则不改 |
| `startDraft` 只保留单个 `draftSession`，切换项目后重建 ID，旧草稿不可达 | `navigationStore` 增加非持久化 `draftSessions` 索引（按 `default` / `project:<id>`），真实导航动作复用/提交/放弃/裁剪；`composerStore` 只在草稿 ID 被移除时释放桶；发送成功后才清草稿，失败保留输入与附件 | `DraftRecovery.test.tsx` 使用真实导航动作覆盖项目/默认工作区/既有会话/模型策略附件恢复、成功清理、失败重试、迟到异步与项目移除；`e2e-auth/draft-continuity.spec.ts` 走真实 UI；不持久化未发送内容 |
| `FileWindow` 保存快捷键与文件树粘贴监听不检查隐藏页面/非活动窗口，存在后台误触发 | 新增 `lib/interactionScope` 统一判断隐藏/inert/aria-hidden/模态/已消费事件；文件窗口增加窗口活动判定；文件粘贴/拖放、拖拽移动、附件预览、侧栏菜单与 AppShell/WindowLayer 监听统一守卫 | `FileWindow.interaction.test.tsx` 覆盖可见/隐藏/inert/aria-hidden/最小化/非活动/弹窗/defaultPrevented/多编辑器/恢复/重复挂载；`filePasteScope.test.tsx` 覆盖文件树隐藏/恢复；`AttachmentPreview`/现有 E2E 回归；后台 WS/文件监听/终端流不改 |

第二轮验证保持第一轮命令与口径：每个任务独立测试先行、单独提交；最后重新执行整仓检查、构建、三套 E2E、同视口同主题视觉对照，并在 `acceptance.md` 追加第二轮记录（保留第一轮原文）。
