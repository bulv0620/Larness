---
id: 125-lock-settlement
title: 写屏障结算与 larness unlock
milestone: 发布后
status: accepted
depends_on: [030-dev-resources, 112-lifecycle-commands]
owners: [human]
created: 2026-12-01
updated: 2026-12-01
---

# 125 写屏障结算与 larness unlock

> 状态：`accepted`（2026-12-01）。人类确认上一轮方案与四个待决项后要求「都按照你的推荐来，开始吧」：`unlock --force` 要求服务已停止、存活进程默认跳过（`--allow-live` 才清）、Windows 上 leader 已退出即可证明无主、本切片不做 Web 提示。实现在 [tasks](tasks.md)，技术方案见 [plan](plan.md)。

## 1. 背景与问题

一个项目根一旦出现未终态写屏障，后续所有写作业都被 `RESOURCE_LOCKED` 拒绝，而现有恢复流程没有任何人工出口：

- `finalizeUnreconciledOperations` 对 `command.run` / `terminal.create` 只要存在 `processIdentityJson` 就一律保留，即使进程早已退出（`modules/resources/recovery.ts`）；
- `CommandManager.recover()` 只回收 `STOP_UNCONFIRMED` 这一种错误码，其余带进程身份的命令写 `RECONCILIATION_REQUIRED` 且不释放锁；
- `TerminalManager.recover()` 只在「`PREPARED` 且无进程身份」时才确定无主，其余写 `RECOVERY_UNCONFIRMED` + `RECONCILIATION_REQUIRED`；
- 文件对账失败按契约保留（这是有意设计），但同样没有本机核实入口；
- `rootHasWriter` 把 pending operation 本身当写者，所以只释放锁行不够；
- `larness doctor` 的文案声称「下次启动会 finalize 非 file.save 行」，对带进程身份的 command / terminal 并不成立。

结果是靠 `ps` 也无法解释的长期锁死，只能手工改库。设计约束：不宣称沙箱、不杀进程、不猜测磁盘副作用、不降低审计证据。

## 2. 目标

- G-1：把「写屏障」定义清楚：未终态 `resource_operations`（`PREPARED` / `WRITING` / `RECONCILIATION_REQUIRED`）+ 未 tombstone（`expires_at > 0`）的 `resource_locks`。
- G-2：启动 / 重启时把**能证明无主**的屏障结算掉：终态化操作并释放锁，写审计。
- G-3：把**不能证明**的屏障显式暴露：启动日志、`larness start` 提示、`larness status`、`larness doctor`，各自给出原因码与下一步。
- G-4：新增本机 `larness unlock`：默认只读预览；`--force` 在服务停止时强制清理；`--allow-live` 才允许清理记录 PID 仍存活的屏障；`--json` 机器可读。

## 3. 非目标

- NG-1：不新增 REST / WS / IPC 写方法，不新增 Agent 工具，不改模型可见语义或错误码。
- NG-2：不做 Web / TUI 界面提示（本切片只做 CLI、status 与 doctor）。
- NG-3：不杀任何进程，不删除 `.larness-save-*` 草稿，不改源码，不停止 PM2 正式服务，不动实例锁文件。
- NG-4：不改变文件对账的保留策略，也不推断磁盘副作用结果。
- NG-5：不清理 `RECONCILIATION_REQUIRED` 的 file.save / file.action 行的磁盘结论，只允许 `unlock --force` 解除屏障（结果仍标记为未知）。
- NG-6：不做数据库迁移，不删除锁行与操作行（保留 tombstone 与历史）。

## 4. 用户故事

- 作为开发者，服务异常退出后重开项目就能继续写，不必手工改库。
- 作为开发者，当项目仍被锁住时，能从启动输出、`status` 或 `doctor` 直接看到「谁、为什么」以及下一步命令。
- 作为开发者，确认没有 Larness 在跑时，可以用 `larness unlock --force` 一次性解除全部屏障。

## 5. 验收场景

### A1 死进程屏障在启动时结算

```gherkin
Given 一条 command.run 操作为 RECONCILIATION_REQUIRED 且记录了进程身份
And 该 PID 与进程组都已不存在
When 服务启动（或 larness restart）
Then 该操作变为 FAILED 且 errorCode 为 OUTCOME_UNKNOWN，resultJson 记录 reconciledBy=startup-sweep
And 其锁行 expires_at=0，项目根可以重新取得写锁
And 写一条 resource.locks.settled 审计
```

### A2 存活进程屏障保持阻塞并暴露

```gherkin
Given 一条 command.run / terminal.create 操作记录的 PID 仍在运行
When 服务启动
Then 该操作与锁保持原状
And 启动日志 warn 该屏障的 reason=live_process 与 PID
And larness start 提示「N 个写屏障无法证明可清」并指向 larness unlock
And larness status / doctor 列出同一条原因
```

### A3 文件不确定屏障永不自动清理

```gherkin
Given 一条 file.save 或 file.action 操作仍为 PREPARED / WRITING / RECONCILIATION_REQUIRED
When 服务启动或执行 larness unlock --force（不带 --allow-live）
Then 启动结算不会改动它
And unlock --force 只有显式给 --force 才解除屏障，并把操作标为 FAILED + FORCE_UNLOCKED
```

### A4 unlock 的权限边界

```gherkin
Given 一个正在运行的管理面
When 执行 larness unlock --force
Then 命令拒绝执行并以 1 退出，提示先 larness stop
And 不写数据库、不写审计
And 只读预览 larness unlock 仍可用
```

### A5 存活 PID 与 fencing 安全

```gherkin
Given 屏障记录的 PID 仍存活
When 执行 larness unlock --force
Then 该屏障保留、退出码 1，并提示 --allow-live
When 执行 larness unlock --force --allow-live
Then 屏障被解除（仍不杀进程）
And 旧持有者因 fencing / expiresAt=0 无法再写，不会产生第二个写者
```

### A6 幂等与只读预览

```gherkin
Given 已无任何屏障
When 重复执行 larness unlock --force 或 --json
Then 退出码 0、输出「没有写屏障」，数据库无变化
And 预览模式在任何情况下都不写数据库
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 屏障判定只基于 `resource_operations` 与 `resource_locks`；不新增表 / 列 |
| R-2 | MUST | 结算只处理「能证明无主」的屏障；证明条件与原因码固定见 §10 |
| R-3 | MUST | 文件类操作（file.save / file.action）在启动结算中永不自动终态化 |
| R-4 | MUST | 结算使用 fencing token 校验释放锁；校验失败不计成功 |
| R-5 | MUST | 启动结算在资源恢复之后、监听之前完成，保持单写者 |
| R-6 | MUST | `larness unlock` 默认只读；`--force` 要求实例未运行；`--allow-live` 只能与 `--force` 同用 |
| R-7 | MUST | 强制清理不杀进程、不删行、不执行迁移，只写 terminal 状态与 tombstone |
| R-8 | MUST | 每次结算 / 强制清理写一条审计，计数有界，不含命令行正文 |
| R-9 | MUST | `larness start` / `status` / `doctor` 暴露保留屏障的数量、原因与 `unlock` 提示 |
| R-10 | SHOULD | 原有 `finalizeUnreconciledOperations` 行为对无进程身份的 `PREPARED` 行保持不变 |

## 7. 接口与契约变更

- REST：无新增。`GET /api/system/resource-state` 保持只读诊断。
- WebSocket：无。
- IPC：无新增方法（`system.status` 形状不变）。
- CLI：
  - 新增 `larness unlock [--force] [--allow-live] [--json]`；
  - `larness status --json` 增加可选字段 `resourceBarriers`（`items[]`、`retained`、`settleable`），旧 server / 旧 CLI 双向忽略；
  - `larness status` 人读输出增加 `Locks` 行。
- 配置：无新增键。
- 事件 / 错误码：新增内部原因码 `settleable` / `file_uncertain` / `live_process` / `process_unknown` / `probe_failed` / `pending_operation` / `active_turn`；新增操作 `errorCode` 取值 `FORCE_UNLOCKED`（`OUTCOME_UNKNOWN` 已存在）。
- 审计：`resource.locks.settled`（info）、`resource.locks.unlocked`（allow）。
- 契约同步：`docs/contracts/m2-resources.md`、`docs/contracts/runtime-entry.md`、`docs/guides/install.md`。

## 8. 数据与迁移

- 无迁移。只更新既有 `resource_operations`（status / errorCode / resultJson / updatedAt）、`resource_actions`（git.action → INTERRUPTED）与 `resource_locks.expires_at=0`。
- 不删除行；tombstone 与历史保留。回滚只需回到旧版本二进制，数据仍可读。

## 9. 安全、权限与审计

- 身份与授权：`unlock` 只在本机 CLI 运行，要求与服务器相同的 OS 账户；不新增网络入口。
- 审批级别：人类本机命令，不经 Agent 审批；`--force` 要求实例停止，避免双写者。
- 秘密处理：输出只含 ID、kind、状态、原因、PID 与根路径，不含命令行、参数、环境或输出正文。
- 审计事件：`resource.locks.settled`（启动，info，`source=startup`）、`resource.locks.unlocked`（强制，allow，`source=cli-offline`，记录 `allowLive`）。
- 失败关闭：探测失败（`ps` 超时 / 异常）→ 保留屏障；fencing 不匹配 → 不释放；扫描 / 打开数据库失败 → `unlock` 以 1 退出且不写。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 操作无锁且无活跃 Turn | 结算 | 启动日志一行 warn + 审计计数 |
| command / terminal 记录 PID，leader 与进程组都不存在（POSIX） | 结算 | 启动日志列出 kind / PID |
| 同上，leader 已退出但仍有同组存活成员 | 保留（`live_process`） | PID + 原因 + `unlock` 提示 |
| Windows 上 leader 已退出 | 结算（按既有 `STOP_UNCONFIRMED` 先例；孤儿子进程是已记录风险） | 日志标注平台 |
| PID 存活 | 保留（`live_process`） | `unlock --allow-live` 才能清 |
| `ps` 快照失败 / 超时 | 保留（`probe_failed`） | 原因 + 重试提示 |
| 已 `WRITING` / 待对账但无进程身份 | 保留（`process_unknown`） | 原因 + `unlock --force` |
| file.save / file.action 未终态 | 保留（`file_uncertain`） | 原因 + 先核实磁盘 |
| 锁 owner Turn 仍活跃 | 保留（`active_turn`） | Turn ID |
| 锁被保留操作引用 | 保留（`pending_operation`） | 操作 ID |
| `unlock --force` 时实例在运行 | 拒绝，退出码 1 | 先 `larness stop` |
| 数据库缺失 / schema 不含资源表 | 预览提示不可用；`--force` 退出 1 | 先启动一次服务 |
| `--allow-live` 未配合 `--force` | 用法错误，退出码 2 | `--help` |

## 11. 可观测性

- 日志：`write barrier retained`（每项 warn，含 reason / kind / status / root / pid）、`startup write barrier settlement`（汇总 warn）、启动完成后的保留计数 info。
- 指标 / 状态：`larness status` 的 `Locks` 行与 `resourceBarriers` JSON。
- 诊断入口：`larness doctor` 的「写屏障」检查改正文案并给出原因与 `larness unlock`。

## 12. 测试计划

- 单元（`test/locks/barriers.test.ts`）：分类矩阵（文件、无身份、存活、死亡、探测失败、活跃 Turn、被引用锁）；PID 身份解析容错。
- 单元 / 集成（`test/locks/settlement.test.ts`）：真实 spawn 的死进程 → 结算 + 释放；存活进程 → 保留；文件 → 永不自动清；fencing 不匹配不伪报；幂等。
- 集成（`test/resources/commands.test.ts`、`terminals.test.ts`）：现有「存活 PID 保持阻塞」用例继续通过；新增「死进程重启后可写」。
- CLI（`test/cli/unlock.test.ts`、`args.test.ts`、`status.test.ts`）：预览不写库；服务在运行时拒绝 `--force`；`--allow-live` 门控；`--json` 结构；退出码；`resourceBarriers` 可选字段与旧 payload 合并。
- 文档 / 门禁：`pnpm check`、`pnpm build`；UI 未变，仍跑 `pnpm test:e2e`。

## 13. 开放问题

| 问题 | 决定（2026-12-01） | 需要谁决策 |
|---|---|---|
| `--force` 是否要求先停服务 | 是；离线单写者最安全 | 已定（人类） |
| 存活 PID 默认处理 | 默认跳过，`--allow-live` 才清 | 已定（人类） |
| Windows 上 leader 已退出是否算可证明 | 算；文档写明孤儿子进程风险 | 已定（人类） |
| 是否做 Web 提示 | 不做；只 CLI / status / doctor | 已定（人类） |

## 14. 完成定义

- [ ] 验收场景全部通过；
- [ ] 测试与检查通过（`pnpm check`、`pnpm build`、`pnpm test:e2e`）；
- [ ] 契约 / 文档 / STATUS 已更新；
- [ ] 用户可见提示走 CLI 文本与 `status` / `doctor`，未新增 Web 行内提示条；
- [x] 人类评审通过（本切片按人类 2026-12-01 指令自主完成；2026-12-02 用户确认实机目视通过）。
