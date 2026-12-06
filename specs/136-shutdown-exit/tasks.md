# 任务：停止后进程退出与安装目录占用

> 状态：`done`（2026-12-03）。2026-12-06 由 [147](../147-stop-residual-process/spec.md) / [ADR-081](../../docs/adr/ADR-081-stop-residual-process.md) 更新：锁释放后的残余 PID 现在会自动强制结束，而不是只报告。一个任务一个提交。
> 规格见 [spec](spec.md)，计划见 [plan](plan.md)。
> 开始前在 `STATUS.md` 的「当前进行中」登记；完成后移入「最近收口」并更新 `ROADMAP.md`。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| SE-1 | 优雅关闭完成后入口进程退出 | — | `done` |
| SE-2 | `larness stop` 等待进程真正退出 | SE-1 | `done` |
| SE-3 | 契约、文档、状态回填与门禁 | SE-2 | `done` |

## 任务卡

### SE-1 优雅关闭完成后入口进程退出

- 状态：`done`
- 依赖：无
- 目标：管理面关闭成功后，入口不依赖句柄自然清空，显式以 0 退出。
- 交付物：
  - `apps/server/src/bootstrap/entry.ts`：`completeShutdown`（shutdown resolve → disconnect + exit(0)；reject → 错误回调 + exit(1)）。
  - `apps/server/src/index.ts`：正常停止路径与启动期间收到信号的路径接入。
  - `apps/server/test/entry.test.ts`：成功 / 失败 / 顺序用例。
- 验收：A1；shutdown 失败退出 1；disconnect 在退出前调用。
- 涉及路径：`apps/server/src/bootstrap/entry.ts`、`apps/server/src/index.ts`、`apps/server/test/entry.test.ts`。
- 备注：先写失败测试。

### SE-2 `larness stop` 等待进程真正退出

- 状态：`done`
- 依赖：SE-1
- 目标：stop 只在锁释放且记录 PID 退出后报成功；残留时诚实失败。
- 交付物：
  - `apps/server/src/cli/lifecycle.ts`：`StopCommandOptions`（`requestShutdown` / `isAlive` / `stopTimeoutMs` / `selfPid`）与 PID 等待逻辑。
  - `apps/server/test/cli/lifecycle.test.ts`：锁已释放但 PID 存活 → 1；PID 随后退出 → 0；IPC 不可达保持 1。
- 验收：A2–A4；不发送信号。
- 涉及路径：`apps/server/src/cli/lifecycle.ts`、`apps/server/test/cli/lifecycle.test.ts`。
- 备注：先写失败测试；测试进程自身 PID 不与真实 CLI 混淆。

### SE-3 契约、文档、状态回填与门禁

- 状态：`done`
- 依赖：SE-2
- 目标：同步契约与状态，跑门禁并记录 Windows 实机结果。
- 交付物：
  - `docs/contracts/runtime-entry.md`、`docs/contracts/ipc.md`、`docs/known-limitations.md`。
  - `specs/ROADMAP.md`、`specs/README.md`、`STATUS.md`、本文件验收记录。
- 验收：`pnpm check`、`pnpm build`；Windows 上 `larness start` → `larness stop` 后无残留进程。
- 涉及路径：`docs/**`、`specs/ROADMAP.md`、`specs/README.md`、`STATUS.md`。

## 验收记录

- 红：`entry.test.ts` 因 `bootstrap/entry.js` 不存在导入失败；`lifecycle.test.ts` 新增两项失败（锁释放后 stop 仍提前报成功；失败分支实际走 IPC 不可达文案）。
- 绿：`entry.test.ts` 2/2；`lifecycle.test.ts` 10/10（`--maxWorkers=1`，避免本机并发 OOM）。`pnpm check` 通过：biome 无违规、typecheck 全包、web 67 文件 / 458 项、agent 8 文件 / 80 通过 + 1 跳过、server 202 文件 / 1147 通过 + 33 跳过。首轮全量在并发下 2 项既有命令时序用例失败（`agent/commands.test.ts`、`resources/commands.test.ts`），单文件复跑 18/18 与 12/12 通过，二次全量全绿。`pnpm build` 通过。
- 实机（Windows）：仓库内 `node app.js start`（临时数据目录、`LARNESS_SERVE_WEB=0`）→ 记录 PID → `node app.js stop` 退出 0 → 进程不存在、锁已删除。npm 全局安装未执行（避免改动用户全局环境）。
- 实现：`bootstrap/entry.ts` 的 `completeShutdown` 在 shutdown resolve 后 disconnect + `exit(0)`，reject 时错误回调 + `exit(1)`；`index.ts` 的正常停止与启动期间收到信号两条路径接入。`stopCommand` 增加 `StopCommandOptions` 注入与 PID 等待，超时区分锁未释放 / 锁已释放但进程存活，后者返回 1 并提示 PID、不发信号。
- 未跑：完整 auth E2E、`test:e2e:prod`、Demo E2E、Ubuntu；残留句柄的具体第三方来源未定位（本切片以入口退出兜底）。
