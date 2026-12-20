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
