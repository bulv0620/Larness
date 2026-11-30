# 任务：继续后的终态提示与重试语义

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| 122-1 | 复现用例先红 | — | `done` |
| 122-2 | 终态提示按切片归属与按切片重试 | 122-1 | `done` |
| 122-3 | 整仓门禁与收口 | 122-2 | `done` |

## 任务卡

### 122-1 复现用例先红

- 状态：`done`
- 目标：用组件测试固定复现路径与预期，先看到正确原因的失败。
- 交付物：
  - `apps/web/src/features/chat/TimelineContinuation.test.tsx` 新增 4 项用例：
    - 继续后旧 `interrupted_<turnId>` 与旧重试消失；
    - 再次停止只显示当前 `cancelled_<turnId>`，只有一个「重试」；
    - 「重试」发送当前切片的 checkpoint，而不是首切片任务文本；
    - 无 `turnId` 的客户端错误仍显示，重试发送最新切片文本。
- 验收：4 项新用例在未改 `Timeline.tsx` 时全部失败，失败信息分别指向旧提示仍渲染（2 项）、存在两个重试、发送了首切片文本。
- 测试：`pnpm --filter @larness/web test:file src/features/chat/TimelineContinuation.test.tsx`（6 通过 / 4 失败）。
- 涉及路径：`apps/web/src/features/chat/TimelineContinuation.test.tsx`

### 122-2 终态提示按切片归属与按切片重试

- 状态：`done`
- 依赖：122-1
- 目标：一个分组只讲最新切片的状态；重试不跨切片取输入。
- 交付物：
  - `visibleErrors(group, stateUser)`：保留无 `turnId` 的客户端错误与 `stateUser.turnId` 的终态项；最新切片 interrupted 时继续隐藏 `interrupted_<turnId>`；旧切片带 `turnId` 的 error 一律不渲染。
  - `retryInput(group, error, stateUser)`：按 error 的 `turnId` 在 `group.users` 中找切片输入；无 `turnId` 用 `stateUser`；找不到不给重试。
  - 注释说明“最新切片代表整组当前状态，续跑已取代旧切片的提示”。
- 验收：122-1 的 4 项用例转绿；`Timeline.test.tsx` 32/32 保持通过（单切片 interrupted / cancelled / failed 行为不变）。
- 测试：定向文件 10/10；`pnpm --filter @larness/web typecheck`；相关文件 `biome check`。
- 涉及路径：`apps/web/src/features/chat/Timeline.tsx`

### 122-3 整仓门禁与收口

- 状态：`done`
- 依赖：122-2
- 目标：按仓库门禁验证并更新状态文档。
- 交付物：
  - `pnpm check`、`pnpm build`、`pnpm test:e2e`；
  - `specs/README.md` 索引、`ROADMAP.md` 8.46、`STATUS.md` 收口与「最近收口」；
  - 本文件勾选与验收记录。
- 验收：命令退出码 0；未运行项如实记录；无接口 / 数据库变更。
- 测试：见验收记录。
- 涉及路径：`specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`

## 验收记录

- **红状态**：新增 4 项用例先红——旧 `interrupted_t1` 在继续后仍渲染（2 项）、停止后续跑切片时页面上有两个「重试」、客户端错误的重试发送了首切片「整理文档」而不是 checkpoint。
- **组件**：`TimelineContinuation.test.tsx` 10/10；`Timeline.test.tsx` 32/32。
- **定向检查**：`pnpm --filter @larness/web typecheck` 通过；`pnpm exec biome check Timeline.tsx TimelineContinuation.test.tsx` 通过。
- **整仓**：`pnpm check` 退出码 0（biome 849 文件；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 401 项）。`pnpm build` 通过。`pnpm test:e2e` 26/26。
- **未覆盖**：未新增 E2E；未做像素级 / 截图比对；只改 Web 渲染，无接口、事件、数据库、恢复语义变更。旧提示选择隐藏而非折叠，checkpoint 切片重试 checkpoint，待用户复核实际观感与重试语义。
