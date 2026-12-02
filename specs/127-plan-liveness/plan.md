# 127 实施计划

> 顺序与风险说明。任务状态见 [tasks](tasks.md)。

## 顺序

1. **纯函数先行**（PL-1）：先建 `turn/planReminder.ts` 与单测。它没有数据库、并发或 provider 依赖，可以先把「何时提醒、提醒什么、引用上限」钉死。
2. **运行时装线**（PL-2）：在 `TurnRunner` 的 Turn 级状态里保存 `planSteps` / `toolCallsSincePlanUpdate` / `planReminderSent`；`update_plan` handler 里复位并回显进度；下一个 provider 请求前注入提醒；工具串行循环里自增计数。集成测试用 FakeProvider 观察真实组装的消息。
3. **修复与文案**（PL-3）：`repairPlanArgs` 多 `running` 降级；收尾 nudge 文案收紧。两者都只改字符串/纯映射，单独测试。
4. **门禁与回填**（PL-4）：定向测试 → `pnpm check` → `pnpm build`；同步 051 持续约束、Q-039、STATUS 与 tasks。

## 风险与规避

| 风险 | 规避 |
|---|---|
| 提醒变成新的上下文负担 | 每计划版本只提醒一次、最多引用 5 步、上限约 1,200 字符；只在本 Turn 有未完成计划时触发 |
| 提醒与收尾 nudge 叠加导致模型多跑一轮 | 两者触发点不同（工具批次后 vs 准备停止时）；提醒不改变预算，Turn 仍按原有预算结束 |
| 跨 Turn 状态误判 | 只用会话最新计划作为基线；计划全 `done` / `failed` 时提醒函数返回 `null`；收尾 nudge 仍按 `turnId` 过滤 |
| 结果回显让工具结果变长 | 单行分组摘要，12 步以内约 60 token；仍走统一的工具结果裁剪与秘密检查 |
| 多 `running` 降级掩盖模型错误 | 只降级状态、不改 ID / 标题 / 顺序；未知词仍 `VALIDATION_ERROR`；只在 `repairArgs` 层做，schema 不变 |
| 提醒改动影响前缀缓存 | 提醒作为追加消息进入尾部，不改 system / 历史前缀；`PROMPT_VERSION` 仅在系统提示变化时调整（本切片不改 system 文本） |

## 验证策略

- 定向：`pnpm --filter @larness/server exec vitest run test/agent/planReminder.test.ts test/agent/plan.test.ts` 与 `test/agent/turnRunner.test.ts`。
- 门禁：`pnpm check`（biome + typecheck + 全部单测）、`pnpm build`。
- 不跑真实 Provider，不新增 E2E：本切片改的是模型上下文与工具结果，FakeProvider 集成测试直接断言组装后的消息，比 E2E 更贴近契约；`e2e-auth/conversation.spec.ts` 的计划断言保持现状。
- 行为指标（更新密度）只作为后续复核口径记录，不设门槛。
