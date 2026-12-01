---
id: 125-lock-settlement
title: 写屏障结算与 larness unlock
status: accepted
created: 2026-12-01
updated: 2026-12-01
---

# 125 技术方案

## 1. 屏障模型

一个「写屏障」是下列任一持久事实：

1. `resource_operations.status IN ('PREPARED','WRITING','RECONCILIATION_REQUIRED')`；
2. `resource_locks.expires_at > 0`（`expires_at = 0` 是释放 tombstone）。

`rootHasWriter` 同时看两者，所以结算必须**先终态化操作，再释放锁**：只释放锁行不会解除屏障，只终态化操作会留下无主锁。

## 2. 证明规则

启动时已持有实例锁，因此：

- 能证明：没有第二个管理面在写库（实例锁）；
- 不能证明：外部子进程是否退出、磁盘副作用结果。

据此：

| 操作 | 证明条件 | 处理 |
|---|---|---|
| file.save / file.action | 任何状态都不可自动证明 | 保留 |
| command.run / terminal.create + 进程身份 | POSIX：leader 与 pgid 成员都不在；Windows：leader 不在 | 结算 |
| command.run / terminal.create 无身份 | `status=WRITING` 或 `RECONCILIATION_REQUIRED` 不可证明 | 保留（`process_unknown`；`PREPARED` 结算） |
| 其他 kind | 无外部进程语义 | 结算 |
| 锁 | 无保留操作引用、owner Turn 非活跃 | 释放 |

探测失败（`ps` 抛错 / 超时）一律保留，避免把「探测失败」当成「进程已死」。

## 3. 模块划分

- `apps/server/src/modules/locks/barriers.ts`（纯函数 + 进程探测，无 DB 依赖）
  - `BarrierReason`、`OperationBarrierInput`、`LockBarrierInput`、`BarrierAudit`；
  - `classifyBarriers({operations, locks, probes})`；
  - `identityPid(json)`、`systemProcessProbe`（`processAlive` + `groupAlive`，Windows 只用前者）。
- `apps/server/src/modules/locks/settlement.ts`（DB 面）
  - `inspectBarriersFile(file, {probe})`：只读 SQLite 读取屏障 + 解析进程身份 + 探测，供 `status` / `doctor` / `unlock` 预览使用；
  - `collectBarrierAudit(db, {now, probe})`：drizzle 版，供启动与 `--force`；
  - `settleWriteBarriers({db, mode: "startup" | "force", allowLive, ...})`：分类 → 应用 → 审计 → 返回保留项；
  - `applySettlement`：事务内终态化操作（`OUTCOME_UNKNOWN` / `FORCE_UNLOCKED`）、`git.action` → `INTERRUPTED`、`releaseById` 释放锁。
- `apps/server/src/modules/resources/recovery.ts` 复用 `applySettlement` 的共享 helper，`finalizeUnreconciledOperations` 保留为同步兼容入口（进程身份一律按不可证明处理）。

## 4. 启动接线

`bootstrap/start.ts`：`terminals.recover()` → `commands.recover()` → 文件对账 → service-ops / deployments recover → `await settleWriteBarriers({mode:"startup"})` → 监听。

返回 `SettlementReport { finalizedOperations, releasedLocks, retained, audit }`；`startServer` 把它作为 `running.settlement` 暴露，便于测试与 `larness start` 提示。

## 5. CLI

`apps/server/src/cli/unlock.ts`：

```
larness unlock [--json]                       # 只读预览
larness unlock --force [--allow-live] [--json] # 强制清理（要求实例未运行）
```

- 预览：`inspectBarriersFile` + 探测，输出「可自动结算 / 需要人工」两段；退出码 0。
- 强制：`inspectInstanceLock` 且 `alive` → 退出 1；否则 `openDatabase` + `settleWriteBarriers({mode:"force"})`。
- 退出码：0 全部处理完；1 被拒绝或仍有保留（含未给 `--allow-live` 的存活进程）；2 用法错误；3 数据库缺失。

## 6. 暴露

- `cli/lifecycle.ts`：`startCommand` 就绪后读一次只读屏障，打印保留计数与 `larness unlock`。
- `status.ts` / `cli/status.ts`：`readStatus` 在本地附加可选 `resourceBarriers`（避免 `system.status` 每次探测进程）。
- `cli/format.ts`：`Locks` 行。
- `doctor.ts`：改写「写屏障」说明；有保留项时给原因码与 `larness unlock`。

## 7. 安全边界

- 不杀进程：`unlock` 只清 Larness 的持久屏障。
- 不删行：保留 tombstone、操作与审计可追溯。
- fencing：释放走 `releaseById(id, token)`；token 不匹配即视为未释放。
- 强制模式要求实例停止；服务在跑时只允许预览。
- 输出不含命令行、参数、环境与输出正文；审计 details 不含 token 字段。

## 8. 测试策略

- 纯分类矩阵：不启动数据库。
- 真实进程集成：`spawn(node, ["-e", "setInterval(...)"])` 写入身份，`kill` 后断言结算；存活时断言保留（沿用 `commands.test.ts` / `terminals.test.ts` 现有模式）。
- CLI：临时数据目录 + `runMigrations` 造屏障，直接调用 `unlockCommand`（不经二进制），断言 stdout / 退出码 / 数据库变化；`--force` 在实例运行时用真实 `startServer` 验证拒绝。
- 旧 payload 兼容：`completeStatus(legacyPayload, fallback)` 不含 `resourceBarriers` 时不崩。
