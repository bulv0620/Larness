---
id: 136-shutdown-exit
title: 停止后进程退出与安装目录占用
milestone: 发布后
status: done
depends_on: []
owners: [human]
created: 2026-12-03
updated: 2026-12-03
---

# 136 停止后进程退出与安装目录占用

> 状态：`done`（2026-12-03）。2026-12-06 由 [147](../147-stop-residual-process/spec.md) / [ADR-081](../../docs/adr/ADR-081-stop-residual-process.md) 更新：锁释放后的残余 PID 现在会自动强制结束，而不是只报告。。用户按真实使用问题要求修复：已执行停止后 `npm install -g larness` 仍报 `EBUSY rename ...\node_modules\larness\apps\server`。取证确认管理面已完成优雅关闭（锁文件、IPC、数据库均已释放），但 Node 进程仍在运行；后台进程的工作目录正是安装包内的 `apps/server`，Windows 因此拒绝 npm 重命名该目录。本切片修复入口退出语义，并让 `larness stop` 等待进程真正结束。

## 1. 背景与问题

2026-12-03 的 Windows 实例中，用户在 10:01 通过 TUI 触发 `server.shutdown`，随后：

- `larness status` 显示 `not running`，`larness.lock` 已删除，IPC token 与 socket 已清理，`larness.db-wal` 已归零，说明 `createShutdown` 的 `onClose`、`releaseInstanceLock`、`flushLogger` 已完成；
- 但该实例的 Node 进程（PID 31324）仍存活，命令行固定为 `...\node_modules\larness\apps\server\dist\index.js`；
- `larness start` 生成该后台进程时使用 `cwd = serverRoot()`，即 `...\node_modules\larness\apps\server`；Windows 不允许重命名仍被进程作为工作目录的目录，npm 在移动 `apps\server` 时报 `EBUSY`；
- 同一时间还有两个 2026-12-02 遗留的测试 server 进程存活，说明这是可重复的退出缺陷，而不是一次偶然锁。

当前 `index.ts` 只在 `shutdown` promise 完成后 `disconnect`，不显式结束进程；`createShutdown` 的 10 秒兜底只在关闭超时调用 `process.exit(1)`，关闭成功后会 `clearTimeout`，随后完全依赖事件循环自然清空。第三方原生模块、worker 或未释放句柄会让进程无限存活。与此同时，`stopCommand` 只以锁文件消失判定成功，因此会向用户报告 `management server stopped` 而进程仍在运行。

## 2. 目标

- G-1：管理面完成优雅关闭（app close、IPC、数据、锁、日志都完成）后，入口进程以退出码 0 显式结束，不依赖第三方句柄自然清空。
- G-2：`larness stop` 在报告成功前必须确认锁已释放且记录 PID 已退出；不能只看锁文件。
- G-3：若优雅关闭后进程仍未退出，`stop` 以退出码 1 报告 PID 与后续动作，不发送信号、不误杀其他进程。
- G-4：IPC 不可达时保持现状（不发信号、不删锁、退出码 1）；不新增 `--force`。
- G-5：不改变关闭顺序、数据落盘边界、PM2 生命周期与任何 REST / WS / 数据库 / 配置行为。

## 3. 非目标

- NG-1：不定位或移除导致进程存活的全部第三方句柄（例如 PDF / 图片 / 原生模块 worker）；本切片以入口显式退出作为兜底，残留句柄来源记入开放问题。
- NG-2：不改变 `larness start` 的 `cwd`，不改 `serverRoot()` 寻址，不引入 supervisor 或自动重启。
- NG-3：不在 `stop` 超时后自动 `kill` PID，不提供 `--force`；与 ADR-077 决策 3 和已知限制保持一致。
- NG-4：不调整 `createShutdown` 的 10 秒超时和现有 onClose 顺序。
- NG-5：不改变 `pnpm dev` 前台受管语义与 TUI 附加模式。

## 4. 用户故事

- 作为准备升级 Larness 的用户，我希望 `larness stop` 返回后安装目录不再被占用，以便直接执行 `npm install -g larness`。
- 作为排障用户，我希望停止命令只在进程真的退出后才报成功；若进程仍活着，告诉我 PID，而不是让我下一次安装时才发现。

## 5. 验收场景

### A1 优雅关闭后进程退出

```gherkin
Given 后台管理面已完成 server.shutdown 的资源释放与日志 flush
And 仍有第三方句柄让事件循环保持活跃
When 入口进程完成 shutdown promise
Then 进程以退出码 0 结束，不等待句柄自然清空
And 锁、IPC token、数据库与日志的关闭顺序保持不变
```

### A2 stop 等待进程真正退出

```gherkin
Given 管理面已确认 server.shutdown 并释放锁文件
And 进程又存活了短暂时间
When 执行 larness stop
Then stop 等待 PID 不存在后才输出 management server stopped
And 退出码为 0
```

### A3 进程在锁释放后仍未退出

```gherkin
Given server.shutdown 已被确认且锁文件已删除
And 记录 PID 在超时后仍存活
When 执行 larness stop
Then 退出码为 1，输出包含该 PID 与“进程仍存活”的提示
And 不发送任何信号，不移除其他文件
```

### A4 IPC 不可达保持失败关闭

```gherkin
Given 锁记录指向存活 PID
And IPC endpoint 不可达
When 执行 larness stop
Then 退出码为 1，输出 IPC 不可达
And 原锁文件保留，不发送信号
```

### A5 Windows 安装目录可替换（人工）

```gherkin
Given Windows 上通过 larness start 启动后台实例
When 执行 larness stop 并等待返回 0
Then 任务管理器中不存在该 larness Node 进程
And 随即执行 npm install -g larness 不再出现 apps\server 的 EBUSY
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 入口在 shutdown 成功完成后调用显式退出，退出码 0；shutdown 失败时退出码 1 |
| R-2 | MUST | 退出前保留现有 disconnect、锁释放与日志 flush 语义 |
| R-3 | MUST | `stop` 成功条件 = 锁已释放且记录 PID（不等于当前 CLI 进程）不再存活 |
| R-4 | MUST | `stop` 超时后区分“锁未释放”与“锁已释放但进程仍存活”，后者的输出包含 PID |
| R-5 | MUST | 两类超时都返回退出码 1，且不发送信号 |
| R-6 | MUST | IPC 不可达路径保持不发信号、不删锁、退出码 1 |
| R-7 | SHOULD | `stop` 的等待复用现有 15 秒总预算，不新增可配置 flag |

## 7. 接口与契约变更

- REST / WebSocket / IPC 方法 / 数据库 / 配置：无变更。
- CLI 语义：`larness stop` 除锁 / IPC / 端口释放外，还等待记录 PID 退出；锁已释放但进程仍存活时返回 1 并提示 PID。同步更新：
  - `docs/contracts/runtime-entry.md` 的 `stop` 行与生命周期 bullet；
  - `docs/known-limitations.md` 的停止说明；
  - `docs/contracts/ipc.md` 的 `server.shutdown` 关闭完成说明（进程退出）。

## 8. 数据与迁移

无。不新增表、列、事件或持久化字段。

## 9. 安全、权限与审计

- 不新增接口与信号路径；`stop` 仍只走本机 IPC。
- 不因 PID 存活自动 `kill`，避免 PID 复用误杀；与 ADR-077 / Q-092 一致。
- 审计仍由 `server.shutdown` IPC handler 写入；本切片不新增审计动作。
- 失败关闭：无法确认进程退出时不报告成功。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| shutdown 成功但有残留句柄 | 入口显式退出 0 | 无新增输出 |
| shutdown 失败 | 入口退出 1，保持现有错误输出 | `shutdown failed`（stderr） |
| stop 时锁已释放、PID 仍存活 | 等待到 15 秒后返回 1 | 包含 PID 与手动结束提示 |
| stop 时锁仍存活且超时 | 返回 1 | 现有 `did not stop within 15s` 文案 |
| IPC 不可达 | 返回 1，不发信号 | 现有 `IPC endpoint is unreachable` 文案 |
| 锁记录无 PID | 仅等待锁释放 | 保持现有成功/失败分支 |
| 调用进程就是锁记录 PID（测试内嵌 server） | 锁释放即视为停止 | 无新增输出 |

## 11. 可观测性

- 日志：不新增日志字段；退出不额外写日志。
- 状态：`status` 仍以锁为准，不在本切片扩展。
- 诊断：`stop` 失败输出 PID；`daemon.log` 位置不变。

## 12. 测试计划

- 单元：`apps/server/test/entry.test.ts` — shutdown resolve 时调用 exit(0) 与 disconnect；reject 时调用 exit(1) 与错误回调。
- 单元：`apps/server/test/cli/lifecycle.test.ts` 增补 — 注入 requestShutdown / isAlive / stopTimeoutMs，覆盖“锁已释放但 PID 存活 → 1”“PID 随后退出 → 0”；既有 IPC 不可达与成功用例保持。
- 集成 / 人工：Windows 上 `pnpm build` 后 `larness start` → `larness stop`，确认进程退出；随后执行一次全局安装（由人类或发布流程执行）。
- 门禁：`pnpm check`、`pnpm build`。

## 13. 开放问题

| 问题 | 默认 | 需要谁决策 |
|---|---|---|
| 优雅关闭完成后仍保持进程存活的具体第三方句柄来源 | 本切片只修退出兜底；后续如复现再按真实场景定位（Q-118） | 工程（后续切片） |
| 是否允许 `stop` 超时后自动 kill | 不做；保持 ADR-077 / Q-092 | 产品 |

## 14. 完成定义

- [x] 验收场景 A1–A4 自动化通过；A5 已在 Windows 仓库内 start/stop 验证进程退出（npm 全局安装未执行）；
- [x] 测试与检查通过；
- [x] 契约 / 文档 / STATUS 已更新；
- [x] 成功 / 失败 / 状态提示遵循统一消息反馈，没有新增行内提示条；
- [x] 人类评审通过（如需要）：用户直接要求修复，实机安装验证待用户执行。
