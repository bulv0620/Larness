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

## 7. 第二轮独立审查纠错验收（WC-7～WC-10）

日期：2026-12-20 · 分支：`refactor/web-ui` · 第一轮基准：`5090c6f` · 本轮提交：WC-7 `b64807c`、WC-8 `3aee4fe`、WC-9 `e65ff9e`、WC-10 本次提交。以上第 1～6 节保留第一轮验收原文，本节追加独立审查发现、失败复现、修复、第二轮结果与剩余风险。

### 7.1 三个问题的实际根因与失败测试复现

1. **WC-7 审批策略回退**
   - 根因：`composerStore.setDraftPolicy()` 对 `policy === "standard"` 执行删除键，导致 `selectedDraftPolicy` 变回 `undefined`；界面 `Composer` 回退读取项目默认策略，发送草稿时 `timelineStore.send()` 收到 `draftPolicy = undefined`，服务端跳过 `updateSession` 的 `approvalPolicyId` 更新，最终新会话/默认策略仍为 autonomous。
   - 失败复现（修复前）：新增 9 项策略用例中 5 项失败：`composerStore` 显式 `standard` 读取为 `undefined`；`SessionModel` 中默认 autonomous/strict/readonly → 显式 standard 的 UI 仍显示默认策略；暂离恢复 standard 用例找不到 `审批策略：标准审批`。默认 standard→strict/readonly、确认/取消 autonomous、未选择继承等 4 项对照通过。
   - 修复：`setDraftPolicy` 对所有显式策略（含 `standard`）写入 `draftPolicies[bucket]`；`undefined` 仅表示无键/继承。`Composer`、`timelineStore`、`queries`、服务端 `sessions/service.ts` 与 `projects/service.ts` 的既有链路未改服务端规则。

2. **WC-8 跨项目新会话草稿恢复**
   - 根因：`navigationStore.startDraft()` 只记住当前 `draftSession`，切到其他项目后 `draftSession` 被覆盖，再回原项目会生成新 `draft_<uuid>`；`composerStore` 的文本/托盘/审批策略以旧草稿 ID 分桶，因此出现存在但不可达的“幽灵草稿”。此外旧 `composerStore` 订阅在“草稿 → 既有会话”时过早释放草稿桶；发送无附件时立即清空输入导致失败后无法重试。
   - 失败复现（修复前）：新增 12 项 `DraftRecovery` 用例中 10 项失败：A→B→A 返回新 ID；默认工作区/访问既有会话后无法恢复原 ID；重复切换未复用；`discardDraft` 不存在；文字/附件/模型/策略联合恢复失败；发送成功后未清理；无附件草稿发送失败后输入为空；项目移除后旧草稿桶仍在。`Composer.continuity` 原审批策略用真实 `startDraft` 复现也失败（ID 变化）。
   - 修复：新增非持久化 `draftSessions: Record<"default"|"project:<id>", DraftSession>` 内存索引；`startDraft` 复用该作用域有效草稿、`selectSession` 保留索引、`commitDraft`/`discardDraft`/项目裁剪移除身份、`setDraftModel`/`setDraftWebSearch` 同步索引；`composerStore` 只对真正被移除的草稿 ID 释放分桶；`Composer` 仅在 `createTurn` 成功回调后清空文字与托盘，失败保留并允许重试；`ProjectSidebar` 删除项目时调用 `discardDraft`。未改变会话创建/提交协议，不持久化未发送正文、附件对象、凭据或敏感命令。

3. **WC-9 隐藏页面快捷键作用域**
   - 根因：`FileWindow` 的 window `keydown` 仅判断修饰键与 `s`，未判断祖先 `hidden`/`inert`/`aria-hidden`、窗口最小化/非活动、模态弹窗或 `event.defaultPrevented`；`useFilePaste` 的 document `paste`/`pointerdown` 监听也未判断文件树是否隐藏。隐藏编辑器仍调用 `writeFile`，隐藏文件树仍消费粘贴。
   - 失败复现（修复前）：新增 16 项交互用例中 13 项失败：隐藏/inert/aria-hidden/最小化/后台窗口/模态背景下 `writeFile` 被调用 1 次；已 `preventDefault` 的事件仍触发写入；多编辑器同时存在时写入 2 次（应只保存聚焦目标）；隐藏恢复前仍写入；隐藏/inert/aria-hidden 文件树调用 `onFiles`；仅“可见正常保存、可见粘贴、卸载清理监听”3 项对照通过。
   - 修复：新增 `apps/web/src/lib/interactionScope.ts`（`isInteractionScopeActive` / `hasOpenModalDialog` / `canHandleInteractionTarget`）；`FileWindow` 增加窗口活动判定与根节点作用域检查；`useFilePaste`/`useFileDrop`、`useFileDragMove`、`AttachmentPreview`、`ProjectSidebar` 上下文菜单与 `AppShell`/`WindowLayer` 全局监听统一使用该判断。后台 `useSessionMonitor`、timeline/terminal WebSocket、`useFileWatch`、`FileLifecycle` beforeunload 等生命周期监听未改，继续后台存活。

### 7.2 审批策略完整链路验证

- 组件矩阵（`SessionModel.test.tsx`）：默认 autonomous/strict/readonly → 显式 standard；默认 standard → 显式 strict/readonly；默认 standard → 确认 autonomous / 取消 autonomous；未显式选择继承默认；暂离草稿后返回保留 standard。每项断言 UI 按钮、`composerStore.draftPolicies`、`createSession`/`updateSession` 与发送参数。
- 真实 Server E2E（`e2e-auth/policy-continuity.spec.ts`）：以 PATCH 将临时项目默认设为 `autonomous`，在真实 UI 新建草稿、降低为 `standard` 并发送 `list`；断言 POST 会话初始默认 autonomous、随后 `GET /api/sessions/:id` 生效 `standard`、项目默认更新为 `standard`（沿用服务端既有更新语义，未改权限/审批规则）。
- 服务端既有 `sessions/service.test.ts` / `sessions/api.test.ts` 继续通过，未修改服务端代码。

### 7.3 草稿生命周期与清理机制

- 索引与归属：`navigationStore.draftSessions` 为内存级、不进入 `larness.nav.v1` partialize；键为 `default` 或 `project:<projectId>`；文字、附件托盘、转录归属、草稿审批策略继续以草稿 ID/项目桶隔离；`composerStore` 订阅只对从前一 `draftSessions`/`draftSession` 中消失的 ID 调用 `releaseBucket`。
- 成功/失败：草稿发送成功 `createTurn` 后 `commitDraft` 移除索引并清空气泡桶与文字；发送失败保留原草稿 ID、文字、附件与策略（含上传失败场景），可再次发送重试；成功后的新会话不会恢复已发送内容。
- 放弃/项目删除/异步：`discardDraft` 释放索引与 composer 内存；`reconcileWorkspace` 裁剪已移除项目的草稿桶，`ProjectSidebar` 删除项目时主动 `discardDraft`；上传/转录按发起时的草稿桶更新，切换项目后结果只回到原桶，移除的附件迟到结果不复活。
- 真实路径 E2E（`e2e-auth/draft-continuity.spec.ts`）：真实 UI 中创建两个临时项目，A→B→A、B→A 切换验证输出逐字恢复与隔离；发送 A 后再次进入 A 新会话为空、B 仍保留；清理时归档测试会话并删除临时项目。

### 7.4 全局交互监听器审计结果

| 监听位置 | 类别 | 处理 |
|---|---|---|
| `FileWindow` window keydown | 用户交互 | 使用窗口活动 + DOM 作用域 + modal + `defaultPrevented` 判断；修复 |
| `useFilePaste` document pointerdown/paste | 用户交互 | 检查文件树作用域、modal 与已消费事件；修复 |
| `useFileDrop` 面板 dragover/drop | 用户交互 | 隐藏/inert 作用域不消费；修复 |
| `useFileDragMove` fieldset pointerdown/document keydown | 用户交互 | 拖拽起点与事件按作用域守卫；修复 |
| `AttachmentPreview` window Escape | 用户交互 | 隐藏作用域/已消费事件不关闭；修复 |
| `ProjectSidebar` 上下文菜单 window pointerdown/keydown/blur | 用户交互 | 隐藏/inert 作用域不消费；修复 |
| `AppShell` window keydown、`WindowLayer` document pointerdown | 用户交互 | 统一使用 `interactionScope` 判断；既有 WC-5 守卫收敛 |
| `Composer` / `QuickOpenFiles` / `ModelControl` / 文件树 onKeyDown 等元素级事件 | 用户交互 | 仅元素接收时生效，隐藏元素不接收真实事件；保留 |
| `useSessionMonitor`、`timelineStore`/terminal/file WebSocket、`useFileWatch`、`FileLifecycle` beforeunload | 后台生命周期 | 保持存活，不因页面隐藏停止；检查确认 |

### 7.5 第二轮完整门禁与验收结果

| 检查 | 结果 |
|---|---|
| `pnpm check` | 通过：Web 81 文件 / 591 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1383 通过 / 15 跳过（biome + typecheck 通过） |
| `pnpm build` | 通过（既有 chunk 体积提示） |
| `pnpm test:e2e` | 28/28 通过 |
| `pnpm test:e2e:auth` | 25/25 通过（第一轮 23 项 + `policy-continuity` + `draft-continuity`） |
| `pnpm test:e2e:prod` | 25/25 通过 |

过程记录：第二轮 Auth E2E 首跑中 `m1.spec.ts` 因新增 `draft-continuity` 测试遗留的已发送会话标题含“草稿”导致计数多 1；修正新 E2E 的会话归档清理与合成文案后，完整 Auth E2E 重跑 25/25 通过，App 代码未因此改动。所有新增测试未改旧断言、未删测试、未放宽验收。

### 7.6 第二轮视觉与回退

- 视觉对照：`evidence/round2-*.png` 与第一轮基线 `evidence/base-*.png` 在 390×844、1024×768、1440×900 × 明/暗主题共 6 组逐像素 0 差异（Pillow：6 组 `bbox=None`、`changed_pixels=0`）。
- 回退演练：临时 worktree 对 WC-7～WC-9 提交执行 `git revert --no-edit 5090c6f..HEAD` 退出码 0，`git diff --quiet 5090c6f` 退出码 0，回到第一轮提交树；无服务端/数据库/偏好变更，无需清空用户数据。
- 本轮没有新增业务契约、权限语义变更或持久化迁移；未新增依赖；`main` 未改动、未推送远端、未进入阶段 1。

### 7.7 第二轮未验证范围与风险

- 延续第一轮未验证项：真实 iPhone Safari / Android Chrome 动态视口、安全区、软键盘、IME 候选、系统返回手势、后台恢复；Firefox/Safari 桌面、读屏、缩放/高对比度；Windows/Linux 浏览器 E2E。
- 新增 E2E 均为真实 Server + 虚拟认证器 + Chromium，不代表真机输入法或移动端手势验证。
- 视觉对照仅覆盖默认工作区 3 宽度 × 明暗主题；未覆盖这些纠错路径中的所有临时弹窗/文件编辑器态截图。
- 草稿上下文为内存级设计（刷新后不恢复未发送正文/附件/转录/草稿审批选择），符合本切片“不承诺刷新后恢复本地未保存附件”的边界；未引入持久化格式。


## 8. 第三轮独立审查纠错验收（WC-11）

日期：2026-12-20 · 分支：`refactor/web-ui` · 基准：`95a74d3`（WC-10）· 本轮提交：WC-11a `75ff906`、WC-11b 本次提交。以上第 1～7 节保留前两轮验收原文，本节追加第三轮三个异步发送问题的失败复现、根因、状态模型、修复、测试与剩余边界。

### 8.1 三个问题的失败测试复现与根因

修复前先新增 `apps/web/src/features/chat/SendLifecycle.test.tsx` 的三个可控延迟复现用例，未改旧断言，首次运行 3/3 失败：

1. **P1 首次发送期间输入丢失**
   - 复现：临时草稿输入「第一条消息」并发送，`createSession` 用未决 Promise 挂起；期间清空并输入「下一条消息」；释放响应后导航到新会话。失败：`expect(textarea).toHaveValue("下一条消息")` 收到空值。
   - 根因：`commitDraft()` 移除草稿身份后，`composerStore` 的导航订阅对旧草稿 ID 调用 `releaseBucket(draftId)`，把发送期间写入同一桶的新内容一并删除；`accepted` 又按旧文本值判断清理/保留，临时到正式的剩余草稿没有迁移步骤。
2. **P2 切换会话后已发送内容重现**
   - 复现：正式会话 A 输入「已经发送的内容」并发送，`createTurn` 挂起；切换项目 B；A 请求在后台成功；返回 A。失败：输入框仍为「已经发送的内容」。
   - 根因：`Composer` 的 `accepted` 回调只在 `useNavigationStore.sessionId === 原 sessionId` 时清理文本，离开原页面后成功回调不再结算该桶草稿；清理逻辑依赖当前视图而非提交所属桶。
3. **P3 组件重新挂载后重复发送**
   - 复现：临时草稿发送中挂起 `createSession`；卸载 Composer、切换项目 B、返回草稿 A 并重新挂载；再次点击发送。失败：`createSession` 被调用 2 次（预期 1 次）。
   - 根因：防重只存在组件内 `sendingRef = useRef(false)`，卸载重挂载即丢失；同时 `timelineStore.load()` 重新加载草稿时把 `turn` 重置为 `idle`，按钮与发送入口都重新放行；没有独立于组件生命周期的提交状态。

### 8.2 最终发送状态模型

- `apps/web/src/stores/composerStore.ts` 增加按草稿/会话桶隔离的状态：`textRevisions` / `trayRevisions`（文本与附件编辑版本）、`pendingSubmissions`（每桶最多一个未结算提交）与 `failedSubmissions`（每桶最近失败快照）。状态均在内存，不进入持久化，不新增依赖。
- 原子操作：`beginSubmission()` 校验桶与目标、原子拒绝同桶重复提交并记录不可变快照（`submissionId`、`bucketId`、`draftId`、`projectId`、`idempotencyKey`、`submittedText`、`submittedDraftText`、`submittedRevision`、`submittedTrayRevision`、`submittedAttachmentKeys/files`、模型/思考/策略/Agent Profile/联网搜索/图片能力设置）；`acceptSubmission()` 按 `submissionId` 与来源桶只消费匹配版本的文本和快照附件键；`failSubmission()` 结算失败并生成可恢复快照；`migrateDraft()` / `acceptSubmission()` 迁移残余内容；`releaseSubmission()` 仅按 `submissionId` 释放匹配提交；另有 `recoverFailedSubmission()` 与 `dismissFailedSubmission()` 处理显式恢复/忽略；`releaseBucket()` 一并释放版本、提交与失败引用。
- 实际发送入口 `timelineStore.send()` 统一调用 `beginSubmission()` 作为最终防重保护；`Composer` 的本地 `sendingBuckets`（按桶 + token）仅作交互辅助并允许不同会话并发发送；按钮禁用、附件按钮与托盘禁用依据桶级 `pendingSubmission`。

### 8.3 草稿迁移与清理规则

- 发送成功只消费本次快照：文本仅在该桶当前文本版本与原文仍等于提交快照时清空；用户发送后继续编辑、清空、或清空后输入相同文字都会改变版本，均保留当前输入，不被旧回调覆盖或恢复。
- 附件按快照 `submittedAttachmentKeys` 从桶中删除，不按整桶清理；已消费附件不进入残余草稿、unmount/切桶后不重复上传或转录；迟到上传/转录结果仍按发起桶的 key 校验，已移除 key 不复活。
- 临时草稿转正式会话时，`acceptSubmission()` 先把剩余文字和未消费附件迁移到新 `sessionId` 桶，再由 `commitDraft()` 切换活动视图并触发旧桶释放；当前位于其他项目/会话时不改动当前视图，剩余内容只归属新会话桶；失败快照未被本次提交解决时随残余归属迁移。发送期间沿用“禁止新增附件”的业务限制，按钮、文件选择、粘贴与拖入队列均被拦截；即使直接并发加入新托盘项，结算也只删除已提交的 key。

### 8.4 请求防重与异步结算

- `pendingSubmissions` 绑定原始草稿/会话桶，独立于 Composer 挂载和 `timelineStore.load()`；同一桶未结算前 `beginSubmission()` 返回空，`timelineStore.send()` 不发请求；不同桶可并发发送且互不锁死。旧请求的 accept/fail/finally 均校验 `submissionId`，迟到的失效响应不会清理或覆盖更新请求。
- 请求成功、明确失败或显式释放后正确结算；`stop` 仍只作用于已接受的 Turn，不新增隐式排队。提交时记录 `idempotencyKey` 并传给 `createTurn()`；同一失败快照重试与“重试上一条”沿用同一键，保留服务端幂等语义。
- `createSession` 没有服务端幂等键的网络不确定边界记录在 [遗留问题](../../docs/open-questions.md) Q-120；未扩展服务端接口、数据库或权限契约。

### 8.5 发送失败与后续输入冲突

- `failSubmission()` 保留未提交当前内容与仍存在的附件，不覆盖发送期间的新输入，不恢复用户主动删除/清空的文字或附件；统一时间线失败条目沿用既有错误反馈，后台/冲突失败在返回所属桶或存在新输入时显示桶级恢复条。
- 内容版本变化时失败快照按桶保留，提供“恢复上一条 / 重试上一条 / 忽略”：当前草稿为空时“恢复上一条”显式恢复旧内容；存在新输入时只提供“重试上一条”，直接以原快照设置/附件重发且不覆盖当前新内容；失败快照中的附件键在移除托盘项、被新发送消费、忽略或释放桶时同步清理，避免不可达 File 引用残留或已删除附件重新出现。
- 失败后再次明确发送（未改内容）沿用失败快照的 `createTurn` 幂等键；脚手架会话在首个 Turn 失败时继续归档，草稿身份、文字与附件保留供重试。

### 8.6 新增测试与真实路径

- 组件/状态回归：`apps/web/src/features/chat/SendLifecycle.test.tsx` 共 28 项，全部通过可控 Promise 延迟（不使用固定 sleep）覆盖：临时草稿成功清空/下一输入/清空/同文重输/切换项目迁移/创建与首轮失败重试/脚手架归档；正式会话 A→B→A 清理、B 编辑隔离、再次编辑保留、后台失败、双会话并发、主动清空、失效回调忽略；双击/连续 Enter/点击+Enter、卸载重挂载、切换项目返回、`timelineStore.load()` 与直接发送入口防重、实际调用次数与目标/正文/模型/策略/附件身份断言；附件共同发送、成功清理、发送中限制与并发托盘项保留、失败恢复、项目切换迟到上传/转录、移除不复活、释放引用；显式恢复、失败重试与旧 `submissionId` 结算隔离。
- 测试使用真实 `startDraft`、`selectSession`、`commitDraft`（由发送成功触发）、`timelineStore.load()`、实际 `Composer` 挂载/卸载与用户输入/点击/Enter 交互；未直接构造预期最终 Store 状态或手动恢复旧草稿 ID。
- 真实 Server E2E：新增 `e2e-auth/send-continuity.spec.ts` 2 项，用 Playwright 路由门控真实 `POST /api/sessions` / `POST /api/sessions/:id/turns` 响应：① 草稿延迟发送期间编辑并切换项目再返回，按钮禁用、只发起一次创建，成功后下一草稿保留且服务端事件只有首条用户消息；② 正式会话延迟发送时切项目 B 编辑，A 在后台成功后返回 A 输入为空、B 草稿保留。两项均通过且随 Auth/Prod 套件运行。

### 8.7 第三轮完整门禁与验收结果

| 检查 | 结果 |
|---|---|
| `pnpm check` | 通过：biome + typecheck；Web 82 文件 / 619 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1383 通过 / 15 跳过 |
| `pnpm build` | 通过（既有 chunk 体积提示） |
| `pnpm test:e2e` | 28/28 通过 |
| `pnpm test:e2e:auth` | 27/27 通过（既有 25 项 + `send-continuity` 2 项） |
| `pnpm test:e2e:prod` | 27/27 通过 |
| 视觉对照 | `evidence/round3-*.png` 与第一轮 `evidence/base-*.png` 在 390×844、1024×768、1440×900 × 明/暗主题 6 组 Pillow 逐像素 0 差异（`bbox=None`、`changed_pixels=0`） |
| 回退演练 | 临时 worktree 对 WC-11a 提交 `95a74d3..75ff906` 执行 `git revert --no-edit` 退出码 0，`git diff --quiet 95a74d3` 退出码 0；无服务端/数据库/持久化变更，无需清理用户数据 |

过程记录：首次完整 Auth E2E 在既有 `terminals.spec.ts` M2-9 第 7 个终端重命名可见性超时（26/27），单独复跑该用例通过，第二次完整 Auth 27/27；首次 Prod E2E 在既有 `m1.spec.ts` 首个 `list` 最终答复可见性超时（26/27），单独复跑该用例通过，第二次完整 Prod 27/27。两次均未改旧断言，按既有 E2E 时序抖动记录。新增测试未删除或放宽任何旧断言。

### 8.8 第三轮边界与未验证

- `createSession` 无服务端幂等键（Q-120）：网络超时/响应丢失无法确认服务端是否已创建会话，前端单桶防重与明确失败重试已覆盖，但极端不确定下仍可能产生第二个会话；按任务要求未扩展后端契约。
- 首条 Turn 被服务端接受前的创建过程没有取消接口；“明确取消”沿用现有停止执行仅取消已接受 Turn 的边界，提交在成功、失败或释放路径结算。界面只在失败/冲突时增加桶级恢复条，默认工作区视觉对照未覆盖该异常态截图。
- 延续前两轮未验证项：真实 iPhone Safari / Android Chrome 动态视口、安全区、软键盘、IME 候选、后台恢复；Firefox/Safari 桌面、读屏、缩放/高对比度；Windows/Linux 浏览器 E2E；真实 Provider 长任务。
- 本轮未改动服务端、数据库、WS、配置、依赖或持久化格式；`main` 未改动、未推送远端、未进入阶段 1。
