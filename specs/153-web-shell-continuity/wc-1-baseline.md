# WC-1 基线记录

日期：2026-12-20 · 分支：`task/wc-1-baseline` · 基线提交：`e7418f0`

## 组件测试夹具

`apps/web/src/test/appShellFixture.tsx` 提供无产品入口的测试夹具：

- 复用 `main.tsx` 的 `ThemeProvider`、`QueryClientProvider`、`TooltipProvider` 与 `MemoryRouter` 包装，渲染真实 `HomeRoute` → `WorkspaceHome` → `AppShell`。
- 以 `fetch` 拦截返回合成的 bootstrap、session、workspace 与资源响应；所有记录不包含秘密。
- 以 `MockWebSocket` 记录连接、订阅与客户端关闭，支持服务端消息、重复事件、缺序事件与重连测试。
- 每个用例重置导航、窗口、草稿、附件队列与 timeline store。

## 当前认证、订阅与资源退出基线

| 场景 | 观察 | 用例 |
|---|---|---|
| 未授权入口 | 只显示 Passkey 注册/登录界面；不创建 WebSocket，不请求项目/会话/模型，不发起文件监听或终端连接 | `A8: an unauthenticated entry ...` |
| 访问来源无效 | 只显示访问提示；不查询 session，不订阅工作区 | `A8: an invalid access source ...` |
| 已授权工作区 | `WorkspaceHome` 建立 1 个 system 订阅与 1 个当前会话 agent 订阅；卸载时两者都由客户端关闭 | `mounts one system monitor ...` |
| 会话失效 | `larness:unauthenticated` 触发重新查询并卸载工作区，监听随之释放 | `A7 baseline: an unauthorized broadcast ...` |
| 显式注销 | 调用 `POST /api/auth/logout`（携带 CSRF），清空 Query 缓存并跳转 `/` | `supports explicit logout ...` |

当前限制（后续任务处理，WC-1 不改业务行为）：

- `useSessionEvents` 直接挂在 `AppShell` 内；替换展示子树会连带重建订阅边界，WC-2 提取稳定运行层。
- Composer 附件托盘与转录归属在局部组件状态中；暂离视图会丢失，WC-3 提升到会话内存边界。
- `FileLifecycle` 与 `TerminalScreenProvider` 都在 `WindowLayer` 内；隐藏或替换窗口层会释放文件监听/终端屏幕，WC-4/WC-5 分离。
- 窗口/快捷键监听依赖 `WindowLayer`/`AppShell` 挂载状态，WC-5 核对隐藏视图的快捷键归属。

## 旧界面同状态证据

Mock 界面（`VITE_USE_MOCKS=1`）默认会话 `ses_1`，固定 3 个宽度 × 明暗 2 主题：

- `evidence/base-390x844-light.png` / `base-390x844-dark.png`
- `evidence/base-1024x768-light.png` / `base-1024x768-dark.png`
- `evidence/base-1440x900-light.png` / `base-1440x900-dark.png`

阶段 0 不改变视觉；WC-6 用相同视口与主题复拍对比零计划差异。

## 验证

- `pnpm --filter @larness/web test:file src/app/AppShell.baseline.test.tsx`：5/5 通过。
- 环境说明：当前环境无上一沙箱的 IPC Socket 权限限制；整仓 `pnpm check` 在基准提交脚本中通过（web 527 项、server 1383 项、15 跳过）。
