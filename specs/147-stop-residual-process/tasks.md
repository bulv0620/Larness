# 任务：停止后残余进程强制结束

> 状态：`done`（2026-12-06）。一个任务一个提交。
> 规格见 [spec](spec.md)，计划见 [plan](plan.md)。
> 开始前在 `STATUS.md` 的「当前进行中」登记；完成后移入「最近收口」并更新 `ROADMAP.md`。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| SS-1 | stop 残余进程强制终止与单元测试 | — | `done` |
| SS-2 | lingering fixture 集成回归（Windows 目录释放） | SS-1 | `done` |
| SS-3 | ADR、契约、文档、状态回填与门禁 | SS-2 | `done` |

## 任务卡

### SS-1 stop 残余进程强制终止与单元测试

- 状态：`done`
- 依赖：无
- 目标：锁释放后 PID 仍存活时自动强制结束，并验证结果。
- 交付物：
  - `apps/server/src/cli/lifecycle.ts`：拆分等锁 / 等 PID，加入 `exitGraceMs`、`killTimeoutMs`、`terminate`。
  - `apps/server/test/cli/lifecycle.test.ts`：强制成功、强制失败、IPC 不可达、锁未释放。
- 验收：A1–A4；强制成功退出码 0 且 stderr 含 PID；强制失败退出码 1。
- 涉及路径：`apps/server/src/cli/lifecycle.ts`、`apps/server/test/cli/lifecycle.test.ts`。
- 备注：先写失败测试。

### SS-2 lingering fixture 集成回归（Windows 目录释放）

- 状态：`done`
- 依赖：SS-1
- 目标：真实 spawn 一个“释放锁但不退出”的 server，`stop` 必须结束它并可重命名服务根目录。
- 交付物：
  - `apps/server/test/fixtures/lingering-daemon.mjs`：health、lock/token、最小 IPC、shutdown 后释放锁并保持存活。
  - `apps/server/test/cli/lifecycle.test.ts` 新用例：start → stop → 断言 PID 消失、临时根目录可重命名。
- 验收：A5；测试在 Windows 上先红后绿。
- 涉及路径：`apps/server/test/fixtures/lingering-daemon.mjs`、`apps/server/test/cli/lifecycle.test.ts`。
- 备注：失败时按 PID 清理残留。

### SS-3 ADR、契约、文档、状态回填与门禁

- 状态：`done`
- 依赖：SS-2
- 目标：记录对 ADR-077 / Q-092 的补充，跑门禁并回填状态。
- 交付物：
  - `docs/adr/ADR-081-stop-residual-process.md`、`docs/adr/DECISIONS.md`。
  - `docs/contracts/runtime-entry.md`、`docs/known-limitations.md`、`docs/open-questions.md`。
  - `specs/ROADMAP.md`、`specs/README.md`、`STATUS.md`、本文件验收记录。
- 验收：`pnpm check`、`pnpm build`；Windows 实机 start/stop。
- 涉及路径：`docs/**`、`specs/ROADMAP.md`、`specs/README.md`、`STATUS.md`。

## 验收记录

- 红：`lifecycle.test.ts` 3 项失败——锁释放后残余进程没有被 terminate、强制失败分支未调用 terminate、真实 lingering server 仍返回 1。
- 绿：`lifecycle.test.ts` 13/13（含真实 spawn lingering fixture；stop 强制结束后 PID 消失，Windows 上临时服务根目录可重命名再改回）。`pnpm --filter @larness/server typecheck` 通过；改动文件 biome 通过。
- 门禁：`pnpm check` 通过（web 69 文件 / 513 项；agent 8 文件 / 80 通过 + 1 跳过；server 203 文件 / 1160 通过 / 34 跳过；biome / typecheck 全包）；`pnpm build` 通过。
- 实机（Windows）：仓库内 `node app.js start` → `node app.js stop` 正常路径复核（临时数据目录）。
- 未跑：完整 auth E2E、`test:e2e:prod`、Demo E2E、Ubuntu。
- 发布：随 `0.7.1` 发布（registry `latest`，tag `v0.7.1` → `a7083e4`，`gitHead=a7083e4`，stage id `4b8bc27f-863a-434b-9402-fa220a4ae9a8`）。
