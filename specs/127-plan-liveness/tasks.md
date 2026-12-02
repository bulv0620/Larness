# 任务：计划即时更新提醒与结果回显

> 状态：`todo | in_progress | blocked | review | done`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| PL-1 | 计划提醒纯函数与单测 | 079 done | `done` |
| PL-2 | TurnRunner 接线与 `update_plan` 回显 | PL-1 | `done` |
| PL-3 | 多 `running` 修复与收尾文案 | PL-2 | `done` |
| PL-4 | 验证、契约与状态回填 | PL-3 | `done` |

## PL-1 计划提醒纯函数与单测

- 交付物：`apps/server/src/modules/agent/turn/planReminder.ts`（`PLAN_STALE_TOOL_CALLS = 6`、`MAX_QUOTED_OPEN_STEPS = 5`、`MAX_ECHO_TITLE_CHARS = 24`、`stalePlanReminder`、`planProgressLine`）、`apps/server/test/agent/planReminder.test.ts`。
- 约束：提醒是提示，不是改写；`done` / `failed` 不参与「未完成」统计。
- 验收：S1–S3 的纯函数分支与引用上限。先红（模块不存在，套件收集失败）后绿 8/8。

## PL-2 TurnRunner 接线与 `update_plan` 回显

- 交付物：`turnRunner.ts` 的 Turn 级 `planSteps` / `toolCallsSincePlanUpdate` / `planReminderSent`；`update_plan` handler 复位并返回进度摘要；下一次 provider 请求前注入提醒；工具串行循环自增计数；Turn 起点以会话最新计划为基线。
- 验收：S1、S2、S4、S5。`turnRunner.test.ts` 新增 3 项，先红后绿（首次运行暴露测试夹具只给了 2 步脚本，nudge 后无脚本可用导致 `FAILED`，补一步后通过）。

## PL-3 多 `running` 修复与收尾文案

- 交付物：`planTool.ts` 的 `repairPlanArgs` 保留第一个 `running`、其余降级 `pending`；`turnRunner.ts` 收尾 nudge 文案要求只勾已完成且验证的步骤。
- 验收：S6、S7。`plan.test.ts` 新增 2 项、`turnRunner.test.ts` 的 nudge 用例追加 2 条断言；原「multiple running steps 返回 `VALIDATION_ERROR`」断言按新契约移除（该行为由新增用例承接）。

## PL-4 验证、契约与状态回填

- 交付物：051 持续约束追加 127 条目；`docs/contracts/agent-command-context.md` 与 `docs/contracts/ws-events.md` 同步；`docs/open-questions.md` 更新 Q-039；`ROADMAP.md`、`STATUS.md`、本表状态。
- 无 REST / WS / IPC / 数据库变更，无迁移。

## 验收记录

| 命令 | 结果 |
|---|---|
| `pnpm --filter @larness/server exec vitest run test/agent/planReminder.test.ts` | 8/8 通过（先红：`Cannot find module ... planReminder.js`） |
| `pnpm --filter @larness/server exec vitest run test/agent/plan.test.ts test/agent/turnRunner.test.ts` | 72/72 通过（6 + 66） |
| `pnpm check` | 退出码 0；biome 859 文件；server 203 文件 / 1151 通过 / 15 跳过；web 63 文件 / 401 通过 |
| `pnpm build` | 通过（server 四入口 + web） |

未运行 / 未覆盖：

- 未跑真实 Provider：更新频率与 token 增量按 098 口径不设门槛，Q-039 保留观察项；复核口径为 `apps/server/scripts/kernel-baseline.ts` 与 `kernel-ab.ts` 的 `plan.updated` 统计。
- 未新增 / 未改动 E2E：`e2e-auth/conversation.spec.ts` 的计划断言保持现状，本轮由 FakeProvider 集成测试直接断言组装后的消息。
- 未做计划卡视觉与「最后更新时间」类 UI 变更（非目标）。
