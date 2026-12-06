# 实施计划：停止后残余进程强制结束

> 对应 spec：[spec.md](spec.md)。

## 1. 总体思路

1. 把 `stop` 的“等锁”和“等 PID”拆开：锁释放代表优雅关闭已完成；锁未释放时绝不杀。
2. 锁释放后给进程一个很短的退出宽限期（默认 2 秒）；仍未退出则用 `SIGKILL`（Windows 为 TerminateProcess）结束锁记录 PID，再等最多 3 秒确认消失。
3. 强制成功仍返回 0，但 stderr 记录 PID；强制失败返回 1。
4. 用真实走 IPC 的 lingering fixture 覆盖 Windows 目录占用场景。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 锁释放后自动强制结束 PID（本计划） | 直接保证 stop 后目录可替换；改动集中 | 需要很短窗口内的 PID 复用风险评估 | 采用；IPC 已确认 + 锁已释放 |
| 继续只报告 PID | 无风险 | 用户每次手动清理，EBUSY 复发 | 不采用 |
| 服务端 watchdog worker/子进程 | 不依赖 CLI | 新增进程模型与平台差异，复杂 | 不做 |
| 改 start 的 CWD | 可能避免安装目录锁 | 仍锁已加载原生模块，且影响其他相对路径 | 不做 |

## 3. 目录与文件变更

```text
新增：
  apps/server/test/fixtures/lingering-daemon.mjs
  specs/147-stop-residual-process/{spec.md,plan.md,tasks.md}
  docs/adr/ADR-081-stop-residual-process.md
修改：
  apps/server/src/cli/lifecycle.ts
  apps/server/test/cli/lifecycle.test.ts
  docs/contracts/runtime-entry.md
  docs/known-limitations.md
  docs/open-questions.md
  docs/adr/DECISIONS.md
  specs/ROADMAP.md
  specs/README.md
  STATUS.md
```

## 4. 实施步骤

1. 先写单元与集成失败测试：当前 stop 在锁释放、PID 存活时返回 1，且不会调用 terminate。
2. 扩展 `StopCommandOptions`：`exitGraceMs`、`killTimeoutMs`、`terminate`。
3. 重构 `stopCommand`：等锁 → 等 PID → 必要时终止 → 验证；保持 IPC 不可达与锁未释放路径。
4. 新增 lingering fixture（最小 IPC + health + 释放锁后保持存活），验证 Windows 目录可重命名。
5. 更新 ADR / 契约 / 文档 / STATUS，跑门禁与 Windows 实机。

## 5. 数据与迁移

无。

## 6. 回滚方案

移除强制终止分支即可恢复 136 的“报告 PID”行为；无数据影响。

## 7. 验证命令

```bash
pnpm --filter @larness/server exec vitest run test/cli/lifecycle.test.ts --maxWorkers=1
pnpm --filter @larness/server typecheck
pnpm check
pnpm build
```

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| PID 在锁释放后短时间内被复用 | 误杀无关进程 | 只在 IPC 已确认 shutdown 且锁刚释放的短窗口内终止；不做 --force/离线 kill |
| 强杀丢失日志尾部 | 诊断信息减少 | 只在进程已卡住时触发；正常路径不受影响 |
| 测试 fixture 在失败时残留 | 临时目录删除失败 | 测试 finally 中按 PID 清理；fixture 支持 SIGTERM |
| Windows taskkill 依赖 | 平台差异 | 使用 Node `process.kill(pid, "SIGKILL")`，Windows 映射为强制终止 |

## 9. 未决问题

- 残余句柄来源见 Q-118。
