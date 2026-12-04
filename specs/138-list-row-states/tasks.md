# 任务：统一文件列表与 Git 历史的行状态视觉

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| LR-1 | 行状态回归用例 | — | `done` |
| LR-2 | 文件树与历史行样式统一 | LR-1 | `done` |
| LR-3 | 文档、门禁与状态回填 | LR-2 | `done` |

## 任务卡

### LR-1 行状态回归用例

- 状态：`done`
- 依赖：无
- 目标：把「与侧栏一致」的 hover / 选中类写成断言，避免以后再分叉。
- 交付物：
  - `apps/web/src/components/sections/FileTreePanel.test.tsx`：新增 1 项。
  - `apps/web/src/features/git/GitHistoryList.test.tsx`：新增 1 项。
- 验收：对改动前的实现运行，两项新用例失败（文件行 hover 为 `bg-accent-soft`、选中为 `text-accent`；提交行 hover 为 `bg-surface-2`，展开仍有绝对定位竖条）。
- 涉及路径：`apps/web/src/components/sections/FileTreePanel.test.tsx`、`apps/web/src/features/git/GitHistoryList.test.tsx`。

### LR-2 文件树与历史行样式统一

- 状态：`done`
- 依赖：LR-1
- 目标：采用 `ProjectSidebar` 的行状态类。
- 交付物：
  - `FileTreePanel.tsx`、`DemoFileTreePanel.tsx`：hover `black/[.035]` / `dark:white/[.05]` + `text-ink`，选中 `bg-accent-soft font-medium text-ink`，`rounded-md` + `transition-colors`。
  - `GitHistoryList.tsx`：提交行 hover 同上、展开 `bg-accent-soft` + 标题 `font-medium`、删除强调竖条；文件行与「加载更多」同 hover，`rounded-md`。
- 验收：LR-1 两项转绿；行行为、可访问属性与按钮可用性不变。
- 涉及路径：上述三个组件。

### LR-3 文档、门禁与状态回填

- 状态：`done`
- 依赖：LR-2
- 目标：登记切片并跑门禁。
- 交付物：
  - `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`（超出 10 项的 129 行移入 `docs/log/2026-12.md`）。
- 验收：`pnpm check`、`pnpm build` 通过。
- 涉及路径：`specs/**`、`STATUS.md`、`docs/log/2026-12.md`。

## 验收记录

- 红：先写两项回归用例，把三个组件恢复到改动前再跑——文件树用例因行 hover 为 `bg-accent-soft`、选中带 `text-accent` 失败；历史用例因提交行 hover 为 `bg-surface-2`、展开态仍渲染绝对定位竖条失败。
- 绿：恢复改动后 `FileTreePanel.test.tsx` 11/11、`GitHistoryList.test.tsx` 13/13（各新增 1 项）；恢复前的失败输出保留在上述红记录。
- 门禁：`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 463 项；server 205 文件 / 1165 通过 / 15 跳过）；`pnpm build` 通过。
- 未跑：E2E（纯类名与装饰竖条变更，选择器与几何断言不受影响）；实机观感待用户确认。
