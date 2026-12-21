# Review D · CONV-5 待处理问答/审批、会话状态与断线（执行者自检）

- 日期：2026-12-21
- 证据：`.artifacts/visual/156/review-d/`（本地 Vite mock 1440×900/390×844 审批卡片实拍；临时隔离组件预览 390/1440 问答卡片实拍，预览文件用后删除，未提交）
- 范围：PendingApproval/PendingQuestion 新视觉与交互、会话头/移动顶栏真实状态、待处理导航计数/定位、timelineStore 连接状态与重连横幅/重试。

## 实际查看结果

- 审批：白底 18px 圆角卡片 + 细分割边、warning kicker “需要批准”、单色命令块（`$` 伪元素不进入文本）、查看操作详情、石墨主按钮“批准本次”与安静次操作“拒绝”；移动/桌面按钮/详情排布自然，无溢出；过期/失败/多审批切换/aria 名称与既有断言保持。
- 问答：白底 18px 卡片、品牌 kicker “需要你回答” + 倒计时、17/25 标题、选项卡片（单选圆点/多选方形、选中 bg-selected/ds-accent 边界、描述小字保留业务信息）、其他自由输入、跳过/上一个/石墨提交按钮；移动/桌面布局正常，Region 可访问名保持“需要你的选择”。
- 会话头/顶栏：状态改为真实派生（mock 待审批显示“等待批准”+ warning 点；已完成/失败/已停止/运行中/正在同步/空闲分别映射；真实 Turn 时长显示 `N 秒`/`N 分 N 秒`）；移动顶栏标题/状态居中、菜单徽标为当前会话待处理数。
- 断线：timelineStore 新增非持久化 `connection`，普通 WS close 置 `reconnecting` 并显示“连接已断开，正在同步最新进度…”+“重试”，resubscribe/sync 成功后恢复并隐藏；1008 认证失效仍直接派发既有失效事件；Mock 恒 connected。

## 发现与修正

1. **待处理状态与 mock 不一致**：原状态只看 turnPhase，mock 存在 pending 审批但 phase=idle 时显示“空闲”。→ 新增 `conversationStatus` 纯函数，pending 提问/审批优先于 idle；补充单元测试覆盖全部状态/时长。
2. **重试路径**：`retryConnection` 在已有 socket 时触发 `syncEvents`，socket 已关闭时重建连接；补充 `WorkspaceShell.test` 模拟 transport close → banner → 重试新 socket → subscribed 清除 banner，验证状态真实可恢复。
3. **无障碍与语义保持**：审批 region/批准执行/批准部署/拒绝、问答 region/选项/其他回答/跳过二次确认/数字键/Cmd+Enter/多题标签页全部保持既有测试通过；`aria-pressed`、`aria-selected`、`aria-label` 与过期禁用保持。

## 验证

- `pnpm --filter @larness/web test` 124 文件 822 项通过（新增 `conversationStatus.test` 3 项、`WorkspaceShell` 重连回归 1 项）；typecheck 通过。
- 未修改服务端/契约/依赖/冻结原型；连接状态不持久化。
