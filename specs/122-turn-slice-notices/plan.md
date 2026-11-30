# 实施计划：继续后的终态提示与重试语义

> 对应 spec：`spec.md`。本文件只讲“怎么做”，不改变需求。

## 1. 技术方案

终态提示的归属全部在 `apps/web/src/features/chat/Timeline.tsx` 的 `TurnView` 内计算：

1. 分组已有 `group.users`（每个切片的用户消息，按到达顺序）。`stateUser = group.users.at(-1)` 就是整组当前状态。
2. 终态错误项（`kind:"error"`）只保留两类：
   - `turnId === undefined`：客户端级错误（发送失败、继续失败、补拉失败），与切片无关，保留；
   - `turnId === stateUser.turnId`：最新切片的提示，保留；其中最新切片是 `interrupted` 时，`interrupted_<turnId>` 仍让位给「继续这个任务」条。
   其余带 `turnId` 的 error 属于已被继续取代的旧切片，全部隐藏。
3. 重试文本按 error 的 `turnId` 归属：
   - 有 `turnId`：`group.users.find((user) => user.turnId === item.turnId)?.text`；
   - 无 `turnId`：`stateUser?.text`；
   - 都找不到时不渲染重试按钮。
4. 「继续」条与 `resumeTurn` 完全不动；「重试」仍调用 `send(text)`。

不新增组件、不加接口、不改 store 与 reducer。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 渲染时按切片过滤（本方案） | 不改数据、不改事件；刷新重放一致；改动集中在 `TurnView` | 旧错误仍在 `items` 中，只是不可见 | 采用 |
| reducer 在 `turn.continued` / `turn.resumed` 时删除旧 error | 数据层干净 | 破坏“事件 → 时间线”可重放语义；补拉顺序变化会重现；影响其他消费者 | 不采用 |
| 保留旧提示但折叠进「执行过程」 | 保留历史 | 增加展开状态与计数，且用户明确预期只显示当前提示 | 不采用 |
| 重试统一重发首条任务文本 | 实现简单 | 丢弃已核对事实，正是本次附带问题 | 不采用 |

## 3. 目录与文件变更

```text
新增：
  specs/122-turn-slice-notices/{spec,plan,tasks}.md

修改：
  apps/web/src/features/chat/Timeline.tsx
  apps/web/src/features/chat/TimelineContinuation.test.tsx
  specs/README.md
  specs/ROADMAP.md
  STATUS.md
```

不需要修改 `docs/contracts/*`、reducer、store、server。

## 4. 实施步骤

1. 在 `TimelineContinuation.test.tsx` 增加会失败的组件测试：继续后旧提示、再次停止两条提示、重试入参、客户端错误。
2. 观察失败原因符合根因（旧提示仍渲染 / 首个用户文本被发送）。
3. 在 `TurnView` 内提取 `visibleErrors` 与 `retryText` 两个小函数；替换现有 `items.filter(error && id !== interruptedNotice)` 与 `send(user.text)`。
4. 跑定向测试、`typecheck`、biome；再跑 `pnpm check`、`pnpm build`、`pnpm test:e2e`。
5. 更新 `tasks.md` 验收记录、`ROADMAP.md` 8.46、`specs/README.md` 与 `STATUS.md`。

## 5. 数据与迁移

- schema：无。
- 兼容：旧事件、旧会话、无 `turnId` 的错误条目都按同一规则处理。
- 回滚：回退 `Timeline.tsx` 与测试即可，无数据影响。

## 6. 回滚策略

纯前端渲染规则；回滚不涉及迁移或已写入事件。

## 7. 验证命令

```bash
pnpm --filter @larness/web test:file src/features/chat/TimelineContinuation.test.tsx
pnpm --filter @larness/web typecheck
pnpm exec biome check apps/web/src/features/chat/Timeline.tsx apps/web/src/features/chat/TimelineContinuation.test.tsx
pnpm check
pnpm build
pnpm test:e2e
```

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 旧切片存在非终态 error 项 | 被一并隐藏，丢诊断 | 当前 reducer 只在终态事件生成带 turnId 的 error；组件测试覆盖失败 / 停止单切片可见 |
| `stateUser` 缺失或没有 user 消息 | 过滤误删 | `turnId === undefined` 客户端错误始终保留；找不到切片就不给重试 |
| checkpoint 文本被当普通任务发送 | 分组行为变化 | checkpoint 前缀仍由 `groupTurns` 识别并合并；组件测试断言发送文本 |
| 测试替换 store action 泄漏到其他用例 | 后续测试误用 mock | 用 `vi.spyOn` + `mockRestore`，或在用例内显式恢复 |

## 9. 未决事项

- 用户复核：旧提示选择“隐藏”而非“折叠”；checkpoint 切片重试发送 checkpoint。
