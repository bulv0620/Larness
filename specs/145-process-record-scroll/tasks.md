# 任务：执行过程展开限高与失败行统一折叠

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。本切片无独立 plan：改动集中在 `Timeline.tsx` 的可见过程集合与展开容器，以及对应组件测试。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| PF-1 | 失败行统一收进可展开记录，并给展开记录限高 | — | `done` |

## 任务卡

### PF-1 失败行统一收进可展开记录，并给展开记录限高

- 状态：`done`
- 依赖：无
- 目标：任何终态下失败工具行都不在摘要外平铺；展开后的过程记录有最大高度并在内部滚动。
- 交付物：
  - `apps/web/src/features/chat/Timeline.tsx`：`visibleProcess` 仅在 `expanded` 时返回 `process`；展开容器改为命名 `section`，加 `max-h-[min(50dvh,420px)] overflow-y-auto overscroll-contain`。
  - `apps/web/src/features/chat/Timeline.test.tsx`：`completed` / `interrupted` / `failed` / `cancelled` 四终态的失败行折叠用例，以及展开记录限高 / 内部滚动断言。
- 验收：spec G-1～G-4 与全部验收场景。
- 测试：`pnpm --filter @larness/web test:file src/features/chat/Timeline.test.tsx`。
- 涉及路径：`apps/web/src/features/chat/Timeline.tsx`、`apps/web/src/features/chat/Timeline.test.tsx`。
- 备注：用户原话「过程展开设置一个最大高度内部滚动」「异常中断过程失败还是会展示出来，过程失败任何情况下结束都不用在外面特殊列出来」。

## 验收记录

- 红：先改 `Timeline.test.tsx`、实现未动时运行 `pnpm --filter @larness/web test:file src/features/chat/Timeline.test.tsx` → 42 项中 3 失败：`completed` 与 `interrupted` 各在折叠态渲染出 2 条失败工具行（断言 0 条、实际 2 条），`执行过程详情` 区域不存在；`failed` / `cancelled` 仍保持折叠，证明差异确由「完成但无答复」的自动平铺分支造成。
- 绿：同命令 42/42 通过（约 0.3s）。四种终态折叠时摘要外均无失败工具行，点击摘要后失败行在记录内出现；展开记录具备 `max-h-[min(50dvh,420px)]` / `overflow-y-auto` / `overscroll-contain`，30 条步骤可一次展开且全部保留。
- 既有用例调整：`summarizes tool calls and opens individual command output directly from a failure` 原本在完成无答复时直接点失败行，现改为先展开摘要再点失败行，覆盖新的交互路径。
- 门禁：`pnpm check` 退出码 0（biome 883 文件；typecheck 6 包；web 69 文件 / 513 项；server 205 文件 / 1169 通过 / 15 跳过；web 套件仍有既有的 `ECONNREFUSED 127.0.0.1:3000` 噪声，不影响退出码）；`pnpm build` 通过（server 22 文件 + web 构建）。
- 未跑：E2E、真实浏览器滚动观感、Windows / Ubuntu；420px / 50dvh 上限与内部滚动手感由用户实机确认。
- 设计取舍：失败工具行没有删除，只从折叠态外露改为仅在展开记录内渲染；轮次级错误提示（`kind: "error"`，含中断 / 停止说明与「重试」）不属于过程失败，继续留在摘要外说明终态。
