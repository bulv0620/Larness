# 实施计划：停止后进程退出与安装目录占用

> 对应 spec：[spec.md](spec.md)。本文件只描述怎么做，不改变需求。

## 1. 总体思路

1. 把“优雅关闭完成后结束进程”做成入口层可测试的小函数，入口调用 `process.exit(0)`；关闭失败调用 `process.exit(1)`。关闭成功的定义沿用 `createShutdown`：`app.close()`、`onClose` 资源关闭、`releaseInstanceLock`、`flushLogger` 全部完成。
2. `stopCommand` 在现有锁等待之后追加 PID 退出等待；记录 PID 在锁释放后仍存活时，超时返回 1 并提示 PID，不发信号。
3. 用注入的 `requestShutdown` / `isAlive` / `stopTimeoutMs` 覆盖 stop 的失败分支，避免测试真的杀进程。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 关闭完成后显式 `process.exit(0)`（本计划） | 对第三方句柄、worker、原生线程都有效；改动小 | 绕过自然退出，需确认日志已 flush | 采用；flush 在 shutdown 内完成 |
| 逐个关闭残留句柄 | 更“干净” | 需要先定位 PDF / canvas / worker，平台相关且易回归 | 不在本切片 |
| 自然退出 + `unref` 所有句柄 | 无强制退出 | 无法保证第三方句柄可枚举 | 不采用 |

## 3. 目录与文件变更

```text
新增：
  apps/server/src/bootstrap/entry.ts
  apps/server/test/entry.test.ts
  specs/136-shutdown-exit/{spec.md,plan.md,tasks.md}
修改：
  apps/server/src/index.ts
  apps/server/src/cli/lifecycle.ts
  apps/server/test/cli/lifecycle.test.ts
  docs/contracts/runtime-entry.md
  docs/contracts/ipc.md
  docs/known-limitations.md
  specs/ROADMAP.md
  specs/README.md
  STATUS.md
```

## 4. 实施步骤

1. 先写 `entry.test.ts` 与 `lifecycle.test.ts` 新用例，确认红：`entry.ts` 不存在、stop 在锁释放后仍报 0。
2. 实现 `bootstrap/entry.ts` 的 `completeShutdown`，在 `index.ts` 的正常停止路径与启动期间收到信号的路径都接入。
3. 扩展 `stopCommand(io, options?)`：注入 `requestShutdown` / `isAlive` / `stopTimeoutMs` / `selfPid`；成功后等待 `inspectInstanceLock` 为空且 PID 不存活。
4. 更新契约与已知限制，跑门禁与 Windows 实机 start/stop。
5. 回填 tasks / ROADMAP / README / STATUS。

## 5. 数据与迁移

无 schema、数据、迁移、备份变更。

## 6. 回滚方案

删除入口显式退出调用与 stop 的 PID 等待即可恢复旧行为；无数据影响。旧版本仍可通过手动结束 PID 清理残留进程。

## 7. 验证命令

```bash
pnpm --filter @larness/server test:file test/entry.test.ts test/cli/lifecycle.test.ts
pnpm --filter @larness/server typecheck
pnpm check
pnpm build
```

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 显式退出早于异步日志写出 | 日志尾部丢失 | `createShutdown` 已在 resolve 前 `flushLogger`；退出只在其后 |
| PID 复用导致误判仍存活 | stop 报 1 并要求手动处理 | 不发信号；只影响成功判定，不误杀 |
| 测试内嵌 server 的 PID 就是测试进程 | stop 永远等不到自身退出 | 锁记录 PID 等于当前 CLI PID 时以锁释放为准 |
| 关闭失败时退出码变化 | 现有调用方预期 | 入口原本就会以非零失败；保持 stderr 文案 |

## 9. 未决问题

- 第三方残留句柄来源；见 spec §13。
