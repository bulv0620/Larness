# Review C · CONV-4 时间线、执行过程、成果与结算（执行者自检）

- 日期：2026-12-21
- 证据：`.artifacts/visual/156/review-c/`（本地 Vite mock 1440×900 / 390×844 对话默认状态，待处理审批旧样式在 CONV-5 迁移）
- 范围：Timeline/TimelineItemView、计划步骤、执行过程折叠/限高、工具/命令卡、成果卡、结算提示、Markdown、用量行、消息导航、滚动边缘/回到最新。

## 实际查看结果

- 对话时间线去卡片化：用户消息为浅灰气泡（`--ds-bg-secondary`、`20 20 7 20` 圆角），助手正文无边框/背景；计划步骤以竖线 + 状态标记（完成对勾/运行 spinner/失败红叉/待做圆圈/已中断/未标记）呈现，状态文字与可访问名保持既有语义；执行过程摘要与展开记录使用 ds 文本/分割线，展开仍限高 `min(50dvh,420px)` 内滚。
- 工具行/命令输出、成果文件/预览/终端卡、Markdown 标题/表格/代码、会话用量行、消息导航条与回到最新均切换到 `--ds-*`；滚动边缘渐隐使用内容背景 token 并保持避让滚动条槽。
- 移动 390×844 顶栏下时间线留出安全顶部间距，无横向溢出；桌面 1440×900 内容宽度/间距与原型时间线一致；Composer 停靠与旧审批卡片仍由 CONV-5 处理。

## 发现与修正

1. **合并 CSS 选择器误伤命令日志**：此前 `.ws321-conv [role="log"]` 会给内部 CommandCard 的日志输出也加顶部 padding。→ 仅作用于 `.ws321-timeline-scroll`，命令输出恢复自然内边距。
2. **旧语义测试仍检查旧视觉类**：计划失败检查 `.text-danger`、结算提示检查 `bg-surface-3`/`bg-danger/[0.045]`、导航条检查 `bg-ink-2`/`bg-ink-3/25`。→ 保留全部语义/结构断言，替换为 `[data-status="failed"]`、`bg-ds-secondary`/`bg-ds-danger-surface`、`bg-ds-ink-2`/`bg-ds-ink-3/30`，并在验收记录登记等价替换。
3. **无障碍与语义保留**：计划 `role=list` 名称、活动步骤 `aria-current=step`、过程 `aria-expanded`/`aria-label`、工具失败/重试、成果卡真实打开、结算 `role=alert`/data-tone/重试、复制/时间、导航条 `aria-current=location` 与全部既有测试保持通过。

## 验证

- `pnpm --filter @larness/web test:file src/features/chat src/features/files/FileResultCard.test.tsx src/features/services/PreviewResultCard.test.tsx src/features/terminals/TerminalEntry.test.tsx`：21 文件 231 项（更新后 chat 18 文件 208 项）通过。
- 未修改事件投影/后端/契约/依赖/冻结原型。
