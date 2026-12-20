# 153 验收记录 · 阶段 0 会话与资源连续性

日期：2026-12-20 · 分支：`refactor/web-ui` · 基线：`e7418f0`（`main`）· 提交范围：`7d87241..5b90b85`（WC-1～WC-5）+ 本记录

## 1. 环境与验证口径

- 机器：macOS 27.0.1（Build 26A434），arm64；Node v24.22.2；pnpm 10.34.9。
- 浏览器自动化：Playwright Chromium（`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`）。Auth / Prod E2E 使用 `scripts/e2e-server.ts` 启动真实 Server 与虚拟认证器；不使用真实 Passkey 凭据。
- 隔离：组件测试使用合成响应与 `MockWebSocket`；E2E 使用临时数据目录；没有在用户工作项目中运行破坏性验证。
- 本轮只改 Web 生命周期与状态归属，无 REST / WS / 配置 / 数据库 / 依赖 / 持久化格式变更；`USE_MOCKS` 下不启用真实文件监听。

## 2. 完整门禁结果

| 检查 | 命令 | 结果 |
|---|---|---|
| 整仓检查 | `pnpm check` | 通过：biome；typecheck；web 78 文件 / 553 项；agent 8 文件 / 80 通过 + 1 跳过；server 229 文件 / 1383 通过 / 15 跳过 |
| 构建 | `pnpm build` | 通过（server 四入口 + web；既有 chunk 体积提示） |
| Mock E2E | `pnpm test:e2e` | 28/28 通过 |
| 真实 Server Auth E2E | `pnpm test:e2e:auth` | 23/23 通过（含 `files.spec.ts`、`terminals.spec.ts`、`auth.spec.ts`、`startup.spec.ts`） |
| 生产构建 E2E | `pnpm test:e2e:prod` | 23/23 通过 |

过程记录：完整并行检查在 WC-1 与 WC-5 期间各出现 1 次与本切片无关的服务端既有偶发失败（`m2-poc.test.ts` FSEvents 15 秒超时；`cross-host-proxy.test.ts` 端口 `EADDRINUSE`），对应文件单独复跑均通过，随后重跑完整 `pnpm check` 通过。未跳过、未放宽任何断言。

## 3. 验收矩阵 A1–A8

| 编号 | 结果 | 自动化证据 | 说明 / 缺口 |
|---|---|---|---|
| A1 | 通过（Chromium 组件测试） | `WorkspaceRuntime.test.tsx`：A1 展示子树替换、StrictMode 重挂；`timelineSequenceGap.test.ts` | 替换展示子树不重建 `WorkspaceRuntime`，同一会话只有 1 个有效 agent 订阅，增量只应用一次，无额外加载/断开 |
| A2 | 通过（组件测试） | `Composer.continuity.test.tsx`：A2 草稿+附件+暂离、草稿审批策略；`Composer.test.tsx`、`ConversationDrop.test.tsx` | 卸载展示后草稿/附件保留，不重复上传、不自动发送；隐藏时无发送入口；未输入秘密/原生 input/确认态 |
| A3 | 通过（组件测试） | `WorkspaceRuntime.test.tsx`：缺口+重复/迟到事件、补拉失败；`timelineApproval.test.ts` | 走既有 `syncEvents` 恢复路径，已处理审批不再可批准；缺口补拉失败保留 pending 并显示错误，不伪装成功 |
| A4 | 通过（组件测试） | `WorkspaceRuntime.test.tsx`：切换真实 ID、切换时 A 迟到；`composerStore.test.ts` 项目分桶 | 切换释放旧订阅；A 迟到结果不写入 B；空会话桶按项目隔离，A 草稿不串到 B |
| A5 | 通过（组件测试 + 真实 Server E2E） | `TerminalScreens.test.tsx`、`TerminalLifecycle.test.tsx`、`WindowLayer.test.tsx`、`FileLifecycle.test.tsx`、`FileWindow.test.tsx`；`e2e-auth/terminals.spec.ts`、`e2e-auth/files.spec.ts` | 隐藏/恢复不终止 PTY、不释放屏幕缓存与文件监听；显式关闭终端的终止请求只针对目标一次；隐藏呈现不消费快捷键/指针监听 |
| A6 | 通过（组件测试 + 真实 Server E2E） | `FileLifecycle.test.tsx` 保存失败/取消关闭、跨作用域监听；`FileWindow.test.tsx` 冲突与保存失败；`e2e-auth/files.spec.ts` | 外部修改冲突可见；保存失败或取消保留文件与草稿；未覆盖外部版本；同名文件跨项目作用域独立监听 |
| A7 | 通过（组件测试 + 真实 Server E2E） | `AppShell.baseline.test.tsx` 未授权广播/注销/隐藏快捷键；`WorkspaceRuntime.test.tsx`；`e2e-auth/terminals.spec.ts` 登出保留 PTY；`e2e-auth/auth.spec.ts` | 会话失效重新查询并卸载工作区，监听关闭；历史与快照未新增秘密字段 |
| A8 | 通过（组件测试 + 真实 Server E2E） | `AppShell.baseline.test.tsx` 未授权/访问来源无效；`e2e-auth/startup.spec.ts` | 未授权或来源无效只显示提示/认证，不创建 WebSocket，不请求项目/会话/模型，不连接终端或文件监听 |

## 4. 视觉基线对照

基线照片（WC-1，`evidence/base-*.png`）与阶段 0 完成后照片（`evidence/after-*.png`）使用同一 Mock 工作区、同一 `VITE_USE_MOCKS=1` 页面与相同主题，仅记录旧界面。

| 视口 | 主题 | 结果 |
|---|---|---|
| 390×844 | light / dark | 逐像素 0 差异 |
| 1024×768 | light / dark | 逐像素 0 差异 |
| 1440×900 | light / dark | 逐像素 0 差异 |

对照使用 Pillow 计算 RGB 差异：6 组全部 `bbox=None`、`changed_pixels=0`、`max_channel_diff=0`。仅覆盖上述三个宽度与明暗主题的默认工作区；其余页面与真实设备视觉见下节缺口。

## 5. 回退验证

- 在临时 worktree 对 `refactor/web-ui` 执行 `git revert --no-edit e7418f0..HEAD`（回退 WC-1～WC-5），退出码 0；`git diff --quiet e7418f0` 退出码 0，工作树与基线完全一致。
- 回退范围仅 Web 前端提交；`main` 未改动，服务端任务、数据库、终端/文件资源与用户偏好均未回滚或清空。没有新增持久化键，回退无需迁移或清理数据。
- 单项回退同样按 WC-1～WC-5 独立提交回退；回退后旧界面重新读取实时业务状态，不重放写操作。

## 6. 未验证与剩余缺口

- 未在真实 iPhone Safari / Android Chrome 上验证动态视口、安全区、软键盘、中文输入法候选、系统返回手势、后台恢复；本轮仅覆盖 Chromium 组件环境与 E2E。
- 未验证 Firefox / Safari 桌面渲染、读屏软件、200% 缩放、高对比度与色弱模式。
- 未在 Windows / Linux 上重跑本轮 E2E；既有平台记录不代替本批验证。
- 视觉对照仅覆盖 3 个要求宽度 × 明暗主题的默认工作区；新版页面、管理空间与布局迁移属于后续阶段，未在本阶段实施。
- 本阶段没有改动认证、权限、终端/文件/服务生命周期、REST/WS 契约或依赖；未新增原生对象 URL 预览（Composer/附件现有实现不创建临时 object URL）。
