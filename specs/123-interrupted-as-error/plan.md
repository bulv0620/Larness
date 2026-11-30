# 实施计划：中断 Turn 统一为错误与重试

> 对应 spec：`spec.md`。本文件只讲“怎么做”，不改变需求。

## 1. 技术方案

Web 侧做两件事：

1. **下线继续入口**：`Timeline.tsx` 删除 `confirmResume` 状态、`resumeTurn` selector 与整段 `turnOutcome === "interrupted"` 的横幅；`visibleErrors` 去掉「最新切片 interrupted 时隐藏 `interrupted_<turnId>`」的例外，只保留按切片归属的过滤。`timelineStore.resumeTurn` 与 `继续失败：` 错误路径删除；`workspaceApi.resumeTurn` 保留（接口仍在）。

2. **统一错误卡片**：`TimelineItemView` 的 `error` 分支改成卡片：`role="alert"` + `data-testid="timeline-error"`、`rounded-xl border border-danger/30 bg-surface px-3 py-2 text-[12px] leading-5`、`AlertTriangle` 13px `text-danger`、文案 `min-w-0 flex-1 [overflow-wrap:anywhere]`、右侧 `Button size="sm" variant="secondary"` 重试。视觉与 `Toast` error 分支同源（同一组 token 与按钮尺寸），但仍在文档流内——终态提示属于区域状态。

`retryInput`（122 引入）保持不变：按 error 的 `turnId` 找 `group.users` 中同切片输入，缺失时回退最新切片，找不到则不渲染重试。中断切片重试它自己的输入；checkpoint 切片重试 checkpoint。

`eventReducer` 的 `turn.interrupted` 文案改为「上次执行被中断（服务重启或退出）。」，与横幅文案一致；已持久化事件不含文案，刷新后按新文案渲染，无需迁移。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 移除 UI 入口，保留 `/resume` | 改动限于 web，接口与其他入口不受影响，回滚简单 | 客户端少一个能力，未来要恢复需重新加 UI | 采用（用户选择） |
| 连接口与恢复模块一起删 | 代码最干净 | 需修订 ADR-058、删 `turn.resumed` / `resumed_from_turn_id` 与测试，不可局部回滚 | 不采用 |
| 只在无事实时隐藏继续条 | 保留 FAT 路径 | 需要接口新增「可恢复」字段，仍会出现「能继续但 409」 | 不采用 |
| 错误改成 Toast | 与操作反馈一致 | 终态提示需要常驻、可回看，Toast 会消失且不占位 | 不采用（ui-feedback §3） |
| 保留细线只用新按钮 | 改动最小 | 与卡片式时间线仍割裂 | 不采用（用户选择卡片） |

## 3. 目录与文件变更

```text
新增：
docs/adr/ADR-079-interrupted-as-error.md
specs/123-interrupted-as-error/{spec,plan,tasks}.md

修改：
apps/web/src/features/chat/Timeline.tsx            # 删除继续条与 resumeTurn
apps/web/src/features/chat/TimelineItemView.tsx    # error → 卡片
apps/web/src/lib/eventReducer.ts                   # turn.interrupted 文案
apps/web/src/stores/timelineStore.ts               # 删除 resumeTurn 动作
apps/web/src/features/chat/Timeline.test.tsx
apps/web/src/features/chat/TimelineContinuation.test.tsx
docs/adr/DECISIONS.md
specs/ROADMAP.md
specs/README.md
STATUS.md

删除：无
```

## 4. 实施步骤

1. 写失败测试：中断切片应出现错误卡片 + 重试且无继续条；单切片中断重试发送原任务；failed / cancelled 卡片结构；客户端错误保留。先确认失败原因是「找不到 `timeline-error` / 仍显示继续条」。
2. 改 `TimelineItemView` 的 error 分支为卡片，补 `AlertTriangle` 与 `Button` 导入。
3. 改 `Timeline.tsx`：删横幅、`confirmResume`、`resumeTurn`；简化 `visibleErrors`。
4. 改 `eventReducer` 中断文案；删 `timelineStore.resumeTurn` 与相关导入。
5. 更新受影响用例（原「继续 / 确认继续」断言改为错误卡片断言）。
6. 写 ADR-079、更新 ROADMAP / README / STATUS，跑门禁。

## 5. 数据与迁移

- schema：无。
- 兼容：旧事件不变；文案由展示层生成，刷新后自然统一。
- 回滚：还原本次提交即可；`/resume` 未被删除，回滚后继续入口可重新接线。

## 6. 回滚策略

单提交、仅 Web 渲染层。出问题直接 revert；无数据写入、无契约变化，不需要迁移回滚。服务端恢复接口在整个过程中保持可用。

## 7. 验证命令

```bash
pnpm --filter @larness/web test:file src/features/chat/TimelineContinuation.test.tsx
pnpm --filter @larness/web test:file src/features/chat/Timeline.test.tsx
pnpm --filter @larness/web typecheck
pnpm exec biome check apps/web/src/features/chat/Timeline.tsx apps/web/src/features/chat/TimelineItemView.tsx apps/web/src/lib/eventReducer.ts apps/web/src/stores/timelineStore.ts
pnpm check
pnpm build
pnpm test:e2e
```

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 用户仍想「保留已核对事实再继续」 | 中断后只能重试该切片输入 | checkpoint 切片重试仍发 checkpoint；事实不丢 |
| `role="alert"` 在历史重放时批量播报 | 屏幕阅读器噪声 | 与 Toast error 一致；若反馈明显，改为 `role="status"` |
| 旧用例大量断言继续入口 | 测试改动面大 | 只改相关断言，不删除其他覆盖 |
| 误删 `workspaceApi.resumeTurn` | 保留接口失去客户端绑定 | 明确只在 store 删除，`workspaceApi` 保留并注明 |

## 9. 未决事项

- 是否彻底移除 `POST /resume` 与恢复模块：用户已选保留接口，另起切片时再定。
- 事实提取是否扩展到只读搜索类工具：与上下文预算一起评估。
