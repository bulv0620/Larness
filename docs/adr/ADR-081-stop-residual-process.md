# ADR-081: 停止后残余进程强制结束

- 状态：**accepted（2026-12-06，用户直接要求修复）**
- 关联：[ADR-077](ADR-077-service-lifecycle-commands.md)、[112 spec](../../specs/112-lifecycle-commands/spec.md)、[136 spec](../../specs/136-shutdown-exit/spec.md)、[147 spec](../../specs/147-stop-residual-process/spec.md)

## 背景

ADR-077 决策 3 规定：`stop` 通过 IPC 优雅关闭，等待锁 / 端口 / IPC 释放；不把杀 PID 作为正常路径，v1 不提供 `--force`；IPC 不可达时不发信号，避免 PID 复用误杀。

136 又让入口在 shutdown 完成后显式 `process.exit(0)`，`stop` 等待记录 PID 退出。但 2026-12-06 的 Windows 实例（0.6.2，PID 25284）出现了残余路径：

- `server.shutdown`（`ipc:cli`）后日志停止，锁 / IPC / 端口已释放；
- PID 在 15 秒后仍存活，随后 `npm install -g larness` 因重命名 `apps/server` 报 `EBUSY`；
- 后台 Server 的 CWD 是安装包内的 `apps/server`，Windows 不允许重命名仍被进程作为 CWD 的目录；
- macOS 测试正常，因为 Unix 允许重命名进程 CWD、也允许替换打开文件；Windows 的原生模块 teardown 与目录锁语义不同，短时冒烟覆盖不到长驻实例。

## 决策

对 ADR-077 决策 3 作如下补充，不改变 IPC 不可达路径：

1. `stop` 先等待实例锁释放；锁在时限内未释放时，视为优雅关闭未完成，不发送信号、不杀进程，退出码 1。
2. 锁已释放后，等待锁记录 PID 在宽限期（默认 2 秒）内退出。
3. 若 PID 仍存活，对**该精确 PID**执行强制结束（Node `SIGKILL`；Windows 映射为 TerminateProcess），再等待最多 3 秒确认消失。
4. 强制结束成功仍返回 0；stderr 记录 PID 与“graceful shutdown did not exit; process was terminated”。
5. 强制结束失败或 PID 仍存活时返回 1，输出 PID 与手动处理提示，不再重复尝试。
6. 不新增 `--force` 参数；自动强制收尾只发生在“IPC 已确认 shutdown + 锁已释放”之后的异常路径。
7. IPC 不可达、锁仍存活、或未确认关闭时，继续保持不发信号、不删锁。

## 备选方案

| 方案 | 结论 |
|---|---|
| 继续只报告 PID | 不采用；Windows 安装 EBUSY 会持续复发 |
| 服务端增加独立 watchdog 线程 / 子进程 | 不采用；新增进程模型与平台差异，当前收益不足 |
| 修改 `start` 的 CWD | 不采用；仍可能被已加载原生模块锁住，且影响相对路径语义 |
| 用户显式 `--force` | 不采用；用户已要求自动兜底，且确认后的残余进程足够安全 |

## 影响

- **CLI**：`stop` 可能在优雅关闭后多等待约 2 秒并自动终止残余进程；正常退出路径无变化。
- **安全**：IPC 不可达时仍不杀 PID；强制终止只使用锁记录的 PID，且仅在确认关闭且锁刚释放的短窗口内发生。残余 PID 复用误杀风险被限制在小窗口，需在后续以进程身份校验继续收敛（Q-118）。
- **平台**：不改变 macOS / Linux 的语义；修复 Windows 目录占用。
- **数据 / 契约**：无数据库、REST、WS、IPC 方法或配置变更。
