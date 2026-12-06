---
id: 147-stop-residual-process
title: 停止后残余进程强制结束
milestone: 发布后
status: done
depends_on: []
owners: [human]
created: 2026-12-06
updated: 2026-12-06
---

# 147 停止后残余进程强制结束

> 状态：`done`（2026-12-06）。用户反馈 0.6.2 的 Windows 实例已执行 `larness stop`，锁已释放但进程仍存活，随后 `npm install -g larness` 继续报 `apps\server` 的 `EBUSY`；macOS 测试正常。用户要求直接修复一版。

## 1. 背景与问题

136 已让入口在优雅关闭后显式退出，并让 `stop` 等待记录 PID 退出。但 2026-12-06 的实例（PID 25284，日志明确为 `version: 0.6.2`）证明仍有残余路径：

- 日志显示 `server.shutdown`（`ipc:cli`）后不再写日志；
- `larness.lock`、IPC token 和端口已释放，说明 `onClose` 与锁释放完成；
- 进程仍存活超过 `stop` 的 15 秒等待，`stop` 按当时设计只报告 PID，不发送信号；
- 后台 Server 的 CWD 是安装包里的 `apps/server`，Windows 不允许重命名仍被进程作为 CWD 的目录，因此 `npm install` 必然 `EBUSY`。

macOS 正常不代表实现正确：Unix 允许重命名仍被进程作为 CWD 的目录，也允许替换打开的文件；Windows 的进程退出、原生模块 teardown 与目录锁语义都不同。短时间的 start/stop 冒烟也覆盖不到长驻、带活动连接和日志 worker 的实例。

## 2. 目标

- G-1：`larness stop` 在 IPC 已确认优雅关闭、实例锁已释放后，如果记录 PID 在短宽限期内仍未退出，自动强制结束该 PID，并确认其消失。
- G-2：强制结束后仍按停止成功处理（退出码 0），但在 stderr 记录这是一次强制收尾及 PID。
- G-3：若强制结束仍失败，退出码 1，输出 PID 与手动处理提示，不继续重试。
- G-4：IPC 不可达、或优雅关闭未完成（锁仍存活）时保持失败关闭：不发送信号、不杀进程。
- G-5：Windows 上修复后，`stop` 返回 0 即可重命名 `apps/server`，不再出现安装目录 `EBUSY`；macOS / Linux 的既有正常路径不受影响。

## 3. 非目标

- NG-1：不新增 `--force` 用户参数；强制收尾只发生在已确认优雅关闭之后的自动兜底。
- NG-2：不改变 `start` 的 CWD、不引入常驻 supervisor、不改 PM2 生命周期。
- NG-3：不把“杀 PID”扩展到 IPC 不可达或锁仍存活的场景，避免 PID 复用与未完成写入误杀。
- NG-4：不定位 0.6.2 残余进程卡住的具体第三方句柄（Q-118 继续跟踪）；本切片保证终止结果。
- NG-5：不改 REST / WS / IPC / 数据库 / 配置。

## 4. 用户故事

- 作为 Windows 用户，我希望 `larness stop` 返回 0 后目录已经可以替换，以便直接执行 `npm install -g larness`。
- 作为维护者，我希望即使服务端在退出阶段卡住，停止命令也能完成清理，而不是每次手动找 PID。

## 5. 验收场景

### A1 优雅关闭后仍有残余进程

```gherkin
Given server.shutdown 已被确认且实例锁已释放
And 记录 PID 在宽限期内仍然存活
When 执行 larness stop
Then stop 强制结束该 PID 并等待其消失
And 输出 management server stopped，退出码为 0
And stderr 说明 PID 被强制终止
```

### A2 强制结束仍失败

```gherkin
Given 优雅关闭已确认且锁已释放
And 记录 PID 在强制结束后仍存活
When 执行 larness stop
Then 退出码为 1
And 输出包含 PID 与手动处理提示
```

### A3 IPC 不可达

```gherkin
Given 锁记录指向存活 PID
And IPC endpoint 不可达
When 执行 larness stop
Then 不发送信号、不杀进程、不移除锁
And 退出码为 1
```

### A4 优雅关闭未完成

```gherkin
Given server.shutdown 已确认
And 锁记录仍显示实例存活超过宽限
When 执行 larness stop
Then 不杀进程
And 退出码为 1，提示未在时限内停止
```

### A5 Windows 安装目录释放

```gherkin
Given Windows 上运行一个关闭后仍存活的测试 server，CWD 是临时服务根目录
When stop 强制结束并退出 0
Then 该服务根目录可以被重命名
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | IPC 成功请求 shutdown 后，等待锁释放；锁仍存活则失败且不发信号 |
| R-2 | MUST | 锁释放后，等待记录 PID 退出；宽限期默认 2 秒 |
| R-3 | MUST | PID 仍存活时强制结束该 PID（SIGKILL / TerminateProcess），再等待最多 3 秒确认消失 |
| R-4 | MUST | 强制结束成功时退出码 0，stderr 记录 PID 与强制收尾 |
| R-5 | MUST | 强制结束失败或进程仍存活时退出码 1，不重复尝试 |
| R-6 | MUST | IPC 不可达时不发信号、不杀进程、不删锁，保持退出码 1 |
| R-7 | SHOULD | 停止等待时间可注入，便于测试；CLI 不新增参数 |

## 7. 接口与契约变更

- CLI 行为：`larness stop` 在已确认优雅关闭且锁释放后，可自动强制结束残余 PID；IPC 不可达语义不变。
- 同步更新：
  - `docs/contracts/runtime-entry.md` 的 stop 行与生命周期 bullet；
  - `docs/known-limitations.md` 的停止说明；
  - `docs/open-questions.md` Q-092 的范围说明；
  - 新 ADR-081 记录对 ADR-077 决策 3 的补充。
- REST / WS / IPC 方法 / 数据库 / 配置：无变更。

## 8. 数据与迁移

无。

## 9. 安全、权限与审计

- 只在 `server.shutdown` 已确认且锁已释放后强制结束；IPC 不可达路径继续 fail closed。
- 使用锁记录中的精确 PID；不扫描或杀其他进程，不杀 PM2 服务。
- 强制收尾是一次异常兜底，不改变正常优雅关闭路径。
- 审计仍由 `server.shutdown` IPC handler 写入；不新增审计动作。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 锁未在 15 秒内释放 | 不杀进程，返回 1 | 现有 `did not stop within 15s` |
| 锁已释放，PID 在 2 秒内退出 | 正常成功 | 无新增提示 |
| 锁已释放，PID 仍存活 | 强制结束后成功 | stderr 包含 PID 与 terminated |
| 强制结束后 PID 仍存活 | 返回 1 | 包含 PID 与手动处理提示 |
| IPC 不可达 | 返回 1，不杀、不删锁 | 现有 unreachable 文案 |
| 进程在强制结束前自己退出 | 正常成功 | 无新增提示 |

## 11. 可观测性

- 日志：CLI stderr 记录强制收尾；服务端日志不新增。
- 状态：`status` 不变。
- 诊断：失败输出 PID；`daemon.log` 路径不变。

## 12. 测试计划

- 单元：`apps/server/test/cli/lifecycle.test.ts` — 强制终止成功；终止后仍存活返回 1；IPC 不可达与锁未释放路径保持。
- 集成：新增 `apps/server/test/fixtures/lingering-daemon.mjs`，真实 spawn 一个“响应 shutdown、释放锁但继续存活”的服务；`stop` 必须结束它，且临时服务根目录在 Windows 上可重命名。
- 门禁：`pnpm check`、`pnpm build`；Windows 实机 start/stop 验证。

## 13. 开放问题

| 问题 | 默认 | 需要谁决策 |
|---|---|---|
| 残余进程卡住的具体句柄来源 | 继续由 Q-118 跟踪；本切片以强制终止兜底 | 工程（后续切片） |

## 14. 完成定义

- [x] 验收场景 A1–A5 通过；
- [x] 测试与检查通过；
- [x] ADR / 契约 / 文档 / STATUS 已更新；
- [x] 成功 / 失败 / 状态提示遵循统一消息反馈；
- [x] 人类评审通过（如需要）：用户直接要求修复。
