# 任务：Git 资源区扁平分段

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| GT-1 | 三分段红测试与 E2E 选择器 | 113 done | `done` |
| GT-2 | 拆分更改 / 历史面板与共享状态查询 | GT-1 | `done` |
| GT-3 | 资源区三 Tab 与 Demo 空态 | GT-2 | `done` |
| GT-4 | 验证、契约文档与状态回填 | GT-3 | `done` |

## 任务卡

### GT-1 三分段红测试与 E2E 选择器

- 状态：`done`
- 依赖：113 done
- 目标：先把「只有一层 Tabs、三项、面板按需请求」写成会失败的测试。
- 交付物：
  - `ProjectResourceSidebar.test.tsx` 改为三项断言（`#resource-files` / `#resource-changes` / `#resource-history`、键盘、挂载）；
  - 新增 `apps/web/src/features/git/resourceTabs.test.tsx`：草稿跨分段保留、切到历史才请求 `/git/log`、非 Git 项目与 Git 不可用空态、轮询只来自激活分段；
  - `gitPanel.test.tsx` 拆成 `gitChangesPanel.test.tsx` 与 `gitHistoryPanel.test.tsx`，断言沿用现有内容；
  - `e2e/demo.spec.ts` 与 `e2e-auth/git.spec.ts` 改用「更改 / 历史」与新的面板 id。
- 验收：实现未改前 4 项侧栏用例全部失败（旧 `GitPanel` 渲染、缺三 Tab，`No QueryClient set`）；随后按新结构转绿。
- 测试：`pnpm --filter @larness/web test:file src/components/layout/ProjectResourceSidebar.test.tsx`、`src/features/git/resourceTabs.test.tsx`。

### GT-2 拆分更改 / 历史面板与共享状态查询

- 状态：`done`
- 依赖：GT-1
- 目标：把 `GitPanel` 的内层分段拆成两个同层面板，状态查询共享且只由激活分段轮询。
- 交付物：
  - 新增 `features/git/useGitStatus.ts`（`queryKey: ["git","status",projectId]`，`enabled` 与轮询都由 `active` 门控）；
  - `GitChangesPanel.tsx`：原更改视图 + 工具条 + 分支弹层 + 放弃确认，接收 `active`；`branches` 同样只在激活分段读取；
  - `GitHistoryPanel.tsx`：状态空态分支 + `GitHistoryList`，接收 `active`；Demo 空态；
  - `GitHistoryList` 增加 `active`，透传 `enabled`；
  - 删除 `GitPanel.tsx`，不保留兼容导出。
- 验收：GT-1 的组件 / 集成用例转绿；`gitChangesPanel.test.tsx` 9 项、`gitHistoryPanel.test.tsx` 3 项、`GitHistoryList.test.tsx` 6 项全通过，断言未放宽。
- 测试：同 GT-1，加 `src/features/git/gitChangesPanel.test.tsx`、`gitHistoryPanel.test.tsx`。

### GT-3 资源区三 Tab 与 Demo 空态

- 状态：`done`
- 依赖：GT-2
- 目标：资源区只保留一层 Tabs，三项为「文件 / 更改 / 历史」。
- 交付物：`ProjectResourceSidebar.tsx`、`navigationStore` 的 `resourceTab` 类型与 setter、Demo 历史空态文案。
- 验收：A1～A3、A8 通过；资源区只有 1 个 `tablist`，旧 `aria-pressed` 分段按钮与 `#resource-git` 已删除。
- 测试：同 GT-1。

### GT-4 验证、契约文档与状态回填

- 状态：`done`
- 依赖：GT-3
- 目标：整仓门禁与契约同步，并如实记录未运行项。
- 交付物：
  - `docs/contracts/m2-resources.md` §21（三分段、DOM id、轮询门控、Demo 空态）；
  - `docs/open-questions.md` Q-097 改写、Q-096 追加 114 复跑证据；
  - `specs/113-git-history/spec.md` 与 `tasks.md` 标注入口被 114 取代；
  - `ROADMAP.md`、`STATUS.md`、本文件状态。
- 验收：见下方「验收记录」。
- 测试：`pnpm check`、`pnpm build`、`pnpm test:e2e demo.spec.ts`、`pnpm test:e2e:auth git.spec.ts`。

## 验收记录

- **红测试**：`ProjectResourceSidebar.test.tsx` 4 项先失败（缺三 Tab / `No QueryClient set`），实现后 4/4。
- **组件 / 集成**：web 全量 58 文件、346 项通过；其中 `gitChangesPanel` 9、`gitHistoryPanel` 3、`resourceTabs` 4、`ProjectResourceSidebar` 4、`GitHistoryList` 6。
- **轮询与按需读取**：`resourceTabs.test.tsx` 用假时钟证明停在「文件」时 0 次 `/git/status`；切到「更改」1 次，切到「历史」后 3.1s 只增加 1 次；切到历史前 `/git/log` 为 0。
- **整仓门禁**：`pnpm check` 退出码 0（biome 828 文件；server 194 文件 / 1081 通过 / 15 跳过；web 346 通过）；`pnpm build` 通过。
- **E2E（Mock）**：`pnpm test:e2e demo.spec.ts` 19/19 通过（含新增的历史分段空态与互斥用例）。
- **E2E（认证，真实 Server）**：`LARNESS_E2E_PORT=3310 LARNESS_E2E_WEB_PORT=5273 pnpm test:e2e:auth git.spec.ts` — 历史只读用例通过（5.0s，含「更改 → 历史 → 两个修订 + 工作区 Diff 三 Tab → 刷新恢复」）；同文件另一条 Git 面板用例已通过新的「更改」分段进入并完成暂存流程，随后仍在既有 Toast 断言 `toHaveCSS("position","fixed")` 处失败（Q-096，计算值 `static`，固定层在宿主 div），本次未修改或放宽该断言。
- **默认端口说明**：认证 E2E 的默认 3210 被本机正在运行的 Larness 管理面占用，故用 3310 / 5273 复跑；未停止该实例。
- **未运行**：`pnpm test:e2e:prod`（Q-096 未修复，不作为本切片门禁）；Windows / Ubuntu 实机未复跑。
