# 任务：移除 Git 历史泳道图

> 规格见 [spec](spec.md)。

## GR-1 先改用例：断言不再渲染图

- 依赖：—
- 状态：`done`
- 交付：
  - `GitHistoryList.test.tsx` 改为断言 `git-graph` / `git-graph-rail` 不存在，文件行缩进固定 24px；保留合并标记、ref 折叠、空态 / 错误态用例。
  - 删除 `gitGraph.test.ts`。
- 验收：先红 4 项（仍渲染图 / 轨道、缩进 44px、34px）。

## GR-2 删除图实现并恢复固定缩进

- 依赖：GR-1
- 状态：`done`
- 交付：
  - 删除 `GitGraphCell.tsx`、`gitGraph.ts`。
  - `GitHistoryList.tsx` 去掉图布局、单元格与轨道，`indent` 固定为 `SUBJECT_OFFSET`（24px）。
- 验收：`GitHistoryList.test.tsx` 12/12 通过。

## GR-3 E2E、文档与状态回填

- 依赖：GR-2
- 状态：`done`
- 交付：
  - `e2e-auth/git.spec.ts` 删除图 / 轨道断言，保留行高与 Diff 流程。
  - `docs/contracts/m2-resources.md`、`docs/known-limitations.md` 标注移除；116 / 118 规格状态改为 `dropped`，113 的 NG-1 恢复生效。
  - `ROADMAP.md`、`STATUS.md` 回填。
- 验收：`pnpm check`、`pnpm build`、auth `git.spec.ts` 通过。

## 验收记录

- 红：`GitHistoryList.test.tsx` 4 failed / 8 passed，失败原因为仍渲染 `git-graph` / `git-graph-rail`、文件行缩进 `44px` / `34px`。
- 绿：`GitHistoryList.test.tsx` 12/12。
- 门禁：`pnpm check` 退出码 0（biome 869 文件；web 66 文件 / 449 项；server 203 文件 / 1154 通过 / 15 跳过）；`pnpm build` 通过；`pnpm test:e2e:auth git.spec.ts` 2/2（端口 5210 / 3240 / 3241，18.5s）。
- 未跑：完整认证 E2E 套件、`test:e2e:prod`、Demo E2E、Windows / Ubuntu；观感待实机确认。
