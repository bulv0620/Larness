# 165 任务

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| MS-1 | 消息流视觉骨架、Markdown 排版与代码块复制 | TGP-4 done + 规格确认 | `done` |
| MS-2 | 执行状态、计划、执行记录与异常状态 | MS-1 | `done` |
| MS-3 | 长消息与响应式验收、E2E 与文档收口 | MS-2 | `done` |

## 明细

### MS-1 消息流视觉骨架、Markdown 排版与代码块复制

- 状态：`done`
- 目标：按原型重写消息流内部结构：左对齐浅色提问带与消息图标、Larness 品牌署名、轮次细分隔、开放式正文与标题/列表/引用/表格排版、代码块语言栏与复制代码、回复底栏仅复制图标与时间，复制成功/失败使用统一 Toast。
- 验收：新增 `MessageStream.test.tsx` 与 `e2e/message-stream.spec.ts` 覆盖新 DOM/文案、代码块声明语言与无语言不猜测、复制原文/失败 Toast、底栏无文字且保留“复制答复”无障碍名称、文档预览 Markdown 不受影响；见 [acceptance.md](acceptance.md)。
- 主要改动：`MarkdownText.tsx`（新增 `variant="chat"`，默认文档变体保持原样）、`copyFeedback.ts`、`TimelineItemView.tsx`、`Timeline.tsx`、`workspace-v321.css` 时间线块与 `AttachmentStrip.tsx` 左对齐、移除 `global.css` 旧 sparkle/shimmer。

### MS-2 执行状态、计划、执行记录与异常状态

- 状态：`done`
- 目标：执行状态汇入署名旁，计划用“步”、工具用“次调用”，耗时不足一秒显示毫秒；等待批准/回答以同轮确认状态为先；失败与已重试分别计数；停止/中断/预算/截断/断线/状态缺失明示；无记录不显示空按钮；执行记录卡片与工具详情按原型排版。
- 验收：组件测试覆盖同轮等待状态、缺失状态“状态待同步”、断连恢复、失败/重试计数、毫秒格式化、无空按钮、详情顺序与工具失败标记；`TimelineContinuation`、`Conversation` 等关联回归通过；见 [acceptance.md](acceptance.md)。
- 主要改动：`Timeline.tsx` 状态摘要模型、`TimelineItemView.tsx` 计划卡/工具行、`workspace-v321.css` 状态与记录样式；`Timeline.test.tsx`、`TimelineContinuation.test.tsx`、`Conversation.test.tsx`、`designTokens.test.ts` 同步新设计断言。

### MS-3 长消息与响应式验收、E2E 与文档收口

- 状态：`done`
- 目标：长消息按实际溢出折叠 8 行并保持阅读锚点；容器宽度适配桌面 748px 阅读列、320/390 与窄分栏；更新受影响的 Mock/Auth E2E 与文档，完成浏览器视觉对照与全量门禁。
- 验收：组件与浏览器用例覆盖折叠判定/展开收起锚点、320/390/窄分栏/宽屏无横向溢出、代码与表格局部横滚、浅深主题、复制、展开收起与滚动；Mock E2E 新增 3/3，Auth 定向 9/9，`pnpm check` 与 `pnpm build` 通过；见 [acceptance.md](acceptance.md)。
- 主要改动：`TimelineItemView.tsx` 用户消息溢出测量与锚点、`workspace-v321.css` 容器查询/窄屏触控、`e2e/message-stream.spec.ts`、`e2e/conversation-theme.spec.ts`、`e2e/compact-scale.spec.ts`、`e2e-auth/m1.spec.ts`、`specs/165-web-message-stream/*`、`STATUS.md`、`specs/README.md`、`specs/ROADMAP.md`、`docs/log/2026-12.md`、`docs/open-questions.md`。
- 追加调整（2026-12-25）：按人类对测试 Web 的反馈，用户消息由满宽左对齐提问带改为右对齐紧凑气泡（宽度随内容、最大 84%、无消息图标、浅色强调背景与 14/4px 圆角，附件右对齐）；补充组件与 E2E 右对齐/宽度断言，重新运行定向 E2E 6/6、Mock 全量 54/55、`pnpm check` 与 `pnpm build`。
- 追加调整（2026-12-25）：按人类要求将底部发送框输入文字由 16px 改为 15px（行高保持 26px），更新 `e2e/compact-scale.spec.ts` 断言。
- 追加调整（2026-12-25）：运行态加载圆圈增加 `animate-spin`（`motion-reduce:animate-none`），并补充组件测试断言。
- 追加调整（2026-12-25）：展开后的执行过程详情移到计划卡片上方，补充展开记录位于计划前的 DOM 顺序断言。
- 追加调整（2026-12-25）：去掉多轮对话之间的横向分割线，并将轮次间距由 36px+30px 收紧为 24px。
- 追加调整（2026-12-25）：增大消息流左右留白（桌面 20→32px、窄容器 16→24px），同步宽度断言。
