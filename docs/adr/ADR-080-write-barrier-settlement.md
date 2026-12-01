# ADR-080：写屏障结算与 `larness unlock`

- 状态：**accepted（2026-12-01）**
- 批准记录：2026-12-01 用户报告「启动或者重启清空锁」，要求启动时把所有能证明无主的锁结算掉、把不能证明的显式暴露出来、并增加 `larness unlock` 强制清理。Larness 给出证明规则与四个待决项，用户回复「都按照你的推荐来，开始吧」，即确认：`--force` 要求服务已停止、存活 PID 默认跳过（`--allow-live` 才清）、Windows 上 leader 已退出即可证明无主、本切片不做 Web 提示。
- 关联：[ADR-003](ADR-029-development-resource-execution.md)（同项目写串行）、[ADR-029](ADR-029-development-resource-execution.md)（锁边界）、[ADR-077](ADR-077-service-lifecycle-commands.md)（`start` / `stop` / `restart`）、[030 开发资源](../../specs/030-dev-resources/spec.md)、[125 spec](../../specs/125-lock-settlement/spec.md)。

## 背景

项目写屏障由两类持久事实组成：未终态 `resource_operations`（`PREPARED` / `WRITING` / `RECONCILIATION_REQUIRED`）与未 tombstone 的 `resource_locks`。`rootHasWriter` 把两者都视为写者，因此任何一条残留都会让项目的写作业持续返回 `RESOURCE_LOCKED`。

现有恢复链刻意保守：只回收「`PREPARED` 且无进程身份」的行；带 `processIdentityJson` 的 `command.run` / `terminal.create` 一律写 `RECONCILIATION_REQUIRED` / `RECOVERY_UNCONFIRMED` 并保留锁；文件对账失败也保留。保守本身正确——未知旧进程未清理前允许冲突写会破坏串行保证——但系统没有提供任何「已经核实过、请解除」的本机出口，只能手工改库。同时 `larness doctor` 的文案错误地声称下次启动会 finalize 这些行，进一步掩盖了问题。

## 决策

1. **定义写屏障**：未终态 `resource_operations` 与 `expires_at > 0` 的 `resource_locks`。结算必须「先终态化操作、再释放锁」，因为只做一半仍会阻塞。
2. **只结算能证明无主的屏障**。实例锁能证明没有第二个管理面在写库，但不能证明外部子进程与磁盘副作用，因此证明条件固定为：
   - 非文件、非进程类操作：无外部进程语义 → 可结算；
   - `command.run` / `terminal.create`：`PREPARED` 且无进程身份 → 可结算；有身份时先探测 PID，POSIX 还要确认同 pgid 无存活成员，Windows 只确认 leader（沿用 `STOP_UNCONFIRMED` 的既有口径）；
   - 锁：没有保留操作引用且 owner Turn 非活跃 → 可释放；
   - 探测失败按「不可证明」处理，保留屏障。
3. **文件不确定永不自动清理**：`file.save` / `file.action` 在启动结算中一律保留；只有显式 `larness unlock --force` 可以解除屏障，且操作标 `FAILED` + `FORCE_UNLOCKED`，不推断磁盘结果。
4. **结算在监听前完成**：`startServer` 在资源恢复与对账之后、HTTP 监听之前执行；重启（`larness restart` = stop + start）与前台 `pnpm dev` 自动覆盖。
5. **显式暴露**：结算保留的每一项写 warn 日志（reason / kind / status / root / pid），`larness start` 就绪后提示保留数量，`larness status`（`Locks` 行与可选 `resourceBarriers` JSON）与 `larness doctor` 给出同一原因码与 `larness unlock` 提示。不新增 REST / WS / IPC 写方法，也不做 Web 提示。
6. **`larness unlock` 的权限边界**：
   - 默认只读预览，任何情况下不写库；
   - `--force` 只在实例未运行时允许（离线单写者），否则退出 1 并提示先 `larness stop`；
   - 记录的 PID 仍存活时默认跳过并以 1 退出，只有显式 `--allow-live` 才清理；
   - 不杀进程、不删行、不执行迁移、不停止 PM2 服务、不动实例锁文件；释放仍校验 fencing token。
7. **可追溯**：启动结算写 `resource.locks.settled`（info，`source=startup`），强制清理写 `resource.locks.unlocked`（allow，`source=cli-offline`，含 `allowLive` 与计数）。审计与输出不含命令行、参数、环境、输出正文或 token 字段。
8. **幂等**：已无屏障时 `unlock`（含 `--force`）输出「没有写屏障」并退出 0，不写数据库、不写审计。

## 备选方案

- **`unlock --force` 走运行中 IPC**：可省去先停服务，但需要处理进程内 quarantine、在途操作与第二个写者，风险高于一次 `stop`；用户选择离线。
- **`--force` 连存活进程一起清**：会把「PID 仍活着」当成可忽略，可能让两个写者同时改同一个根；改为默认跳过 + `--allow-live`。
- **Windows 一律视为不可证明**：更保守，但会让 Windows 上所有异常退出的命令永久阻塞，且与既有 `STOP_UNCONFIRMED` 口径矛盾；选择按 leader 判断，并在文档写明孤儿子进程是残余风险。
- **只释放锁行、不改操作**：`rootHasWriter` 仍把 pending 操作当写者，实际不解除阻塞。
- **删除锁行 / 操作行**：丢失 fencing 历史与审计证据；选择 `expires_at=0` tombstone + `FAILED` 终态。
- **Web 弹窗提示**：本切片聚焦本机恢复路径，Web 侧 `RESOURCE_LOCKED` 文案不变，另行评估。

## 影响

- **产品 / CLI**：新增 `larness unlock`；`status` / `doctor` / `start` 增加屏障信息。`RESOURCE_LOCKED` 语义、审批与 Agent 工具不变。
- **API / 契约**：无新增或删除路由与 IPC 方法；新增内部原因码与操作 `errorCode=FORCE_UNLOCKED`，`resourceBarriers` 为可选字段（旧客户端忽略，新 CLI 对旧 server 有本地回退）。
- **数据 / 迁移**：无迁移，无新表 / 列；只更新既有行的状态与 tombstone。
- **安全**：不新增网络入口，不放宽鉴权；强制模式要求离线；不泄露命令正文与 token。
- **兼容性**：`finalizeUnreconciledOperations` 的既有行为（对无进程身份的 `PREPARED` 行终态化、文件行保留）保持不变；带死进程身份的屏障从此可自动结算——这是本 ADR 的目标变更。

## 验证与回滚

- 验证：125 的分类矩阵、真实死 / 活进程集成、CLI 预览与强制用例、原有 `commands.test.ts` / `terminals.test.ts` 的存活 PID 断言；`pnpm check`、`pnpm build`、`pnpm test:e2e`。
- 回滚：单提交；`git revert` 即恢复旧的保留策略。被结算的行已是 `FAILED` 终态，不会重新变回屏障，也不会触发重放。

## 后续

- Web 侧对 `RESOURCE_LOCKED` 增加阻塞原因与 `larness unlock` 提示。
- Windows 子进程树身份（含 launchId / 启动时间）增强，用于区分 PID 复用与孤儿进程。
- 文件对账增加人工核实入口（当前只有 `unlock --force` 能解除屏障，但仍不推断磁盘结果）。
