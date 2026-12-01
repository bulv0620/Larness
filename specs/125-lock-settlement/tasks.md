---
id: 125-lock-settlement
title: 写屏障结算与 larness unlock
status: done
created: 2026-12-01
updated: 2026-12-01
---

# 125 任务

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| 125-1 | 分类矩阵与探测单测（`test/locks/barriers.test.ts`） | — | `done` |
| 125-2 | 结算核心 + 启动接线（`barriers.ts` / `settlement.ts` / `recovery.ts` / `start.ts`），含真实死 / 活进程集成 | 125-1 | `done` |
| 125-3 | 暴露：启动日志、`start` 提示、`status` / `format` / `doctor` | 125-2 | `done` |
| 125-4 | `larness unlock` 预览 / `--force` / `--allow-live` / `--json` + 参数与退出码 | 125-2 | `done` |
| 125-5 | 契约 / 指南 / ADR-080 / STATUS / ROADMAP 与整仓门禁 | 125-3, 125-4 | `done` |

## 125-1 分类矩阵与探测单测

- `apps/server/test/locks/barriers.test.ts`（18 项）：文件类保留、无身份 `PREPARED` 可结算、无身份 `WRITING` / 待对账保留、存活 / 死亡 / 探测失败、活跃 Turn 锁、被保留操作引用的锁、tombstone 排除、清除策略、`identityPid` 容错、真实 `processAlive` / `groupAlive` 探测（本进程存活、已退出子进程为 dead、抛错探测降级为 unknown）。
- 说明：分类函数与断言同批落地（同一提交内先写断言再补齐实现），未保留中间红状态。

## 125-2 结算核心 + 启动接线

- 新增 `apps/server/src/modules/locks/barriers.ts`（纯分类 + 探测）与 `settlement.ts`（只读检查、drizzle 审计、强制结算、审计写入）。
- `modules/resources/recovery.ts` 复用 `isFileOperationKind` / `lockOwnerIsActive` / `reconciledResultJson`，`finalizeUnreconciledOperations` 的同步保留行为不变。
- `bootstrap/start.ts` 在 terminals / commands / 文件 / service-ops 恢复之后、监听前 `await settleWriteBarriers({mode:"startup"})`，并把 `SettlementReport` 挂到 `RunningServer.settlement`。
- `apps/server/test/locks/settlement.test.ts`（6 项）：真实死进程结算并可重新取锁、存活进程保留且仅 `force+allowLive` 清除（进程不被杀）、文件操作启动时永不自动清、fencing 变更不伪报、二次执行幂等且不重复审计、只读检查器与 DB 路径一致。
- `apps/server/test/resources/startup-settlement.test.ts`（2 项）：真实 `startServer` 重启后死进程屏障结算（`settlement` 报告 + 重新取锁）、存活进程屏障保留（`live_process` + 项目仍阻塞）。

## 125-3 暴露

- 启动日志：保留项逐条 warn（`operationId` / `lockId` / `kind` / `status` / `reason` / `pid` / `rootRealPath`），有结算时汇总 warn。
- `larness start` 就绪后打印保留数量与 `larness unlock` 提示。
- `larness status` 的 `Locks` 行 + 可选 `resourceBarriers`（CLI 本地只读计算，`system.status` 不变）；旧 server payload 双向兼容。
- `larness doctor` 改写「写屏障」文案：只承诺清可证明项，给出原因入口与 `unlock --force`；只有锁、没有未终态操作时也报警。
- 测试：`test/cli/format.test.ts` 两态渲染、`test/cli/status.test.ts` 旧 payload 与无库回退、`test/cli/args.test.ts` help 文案。

## 125-4 `larness unlock`

- `cli/args.ts`：`unlock` 命令与 `--force` / `--allow-live` / `--json`；`--allow-live` 脱离 `--force` 时以 2 退出。
- `cli/unlock.ts`：预览（只读，0）、强制（实例运行中拒绝并 1；存活 PID 保留并 1；`--allow-live` 才清）、`--json`、无资源表 3。
- `cli/help.ts` / `cli/program.ts` 接线。
- 测试：`apps/server/test/cli/unlock.test.ts`（10 项）覆盖预览不写库、启动保留项预览、运行中拒绝、离线清理 + 幂等、`--allow-live` 门控、缺少数据库、`runCli` 分派。

## 125-5 文档与门禁

- 新增 [ADR-080](../../docs/adr/ADR-080-write-barrier-settlement.md) 与 `DECISIONS.md` 索引；契约 [m2-resources §写屏障结算](../../docs/contracts/m2-resources.md)、[runtime-entry 生命周期命令](../../docs/contracts/runtime-entry.md)、[安装指南](../../docs/guides/install.md)。
- `docs/open-questions.md` 新增 Q-113（Windows leader 口径）与 Q-114（Web 提示）。
- `STATUS.md`、`specs/ROADMAP.md`、本文件与 spec / plan 同步。

## 验收记录（2026-12-01）

- `pnpm check` 退出码 0：biome 857 文件；server 202 文件 / 1138 通过 / 15 跳过；web 63 文件 / 401 项。
- `pnpm build` 通过（server 四入口 + web）。
- `pnpm test:e2e` 26/26 通过。
- 复跑记录：修复 native watcher 用例前，连续两次全量在 `test/resources/m2-poc.test.ts` 超时（`PoC timeout: native watcher change`），单文件 4/4 通过。根因已定位并修复，见下条。
- native watcher 脆用例（2026-12-01 修复）：直接观察 fs.watch 正常投递（1500 次创建 + 立即写入 0 丢失，p50 12.3ms / max 15.7ms），并用 SIGSTOP 冻结进程 6s 实测事件在恢复后投递（`elapsedMs 6016`、收到 2 次）。因此不是事件丢失，而是 `waitFor` 的 5s 挂钟上限在 worker 被调度饥饿时误报。`waitFor` 增加可选超时参数，三处 watcher 等待改为 15s，该用例超时 20s→60s；断言仍要求「必须收到事件」，只放宽时间预算。
- `pnpm test:e2e:auth` / `pnpm test:e2e:prod`（3310/5273 备用端口，避开本机 3210 实例）：13 / 21 通过，8 项失败全部是 [Q-096](../../docs/open-questions.md) 已登记的过期断言（`批准执行`、`Agent Profile：Coding`、`设置与模型`、`项目资源` tablist、Toast `position: fixed`、附件图片），与本切片无关；按既有结论，重写前不作为发布门禁。
- 新增用例：分类 18、结算 6、启动集成 2、CLI 10、status / format / args 共 5 → 净增 41 项；既有 `commands.test.ts`（13）与 `terminals.test.ts`（15）的「存活 PID 保持屏障」断言保持通过。
- 未验证范围：Windows 实机的 leader 退出 / 孤儿子进程行为（Q-113）；Web 侧 `RESOURCE_LOCKED` 提示未改（Q-114）；未做真实服务异常退出后的手工复现（死 / 活进程场景由真实子进程 fixture 覆盖）。
