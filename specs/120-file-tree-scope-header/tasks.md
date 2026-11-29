# 任务：文件树工具行作用域标签与毛玻璃圆角

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| FH-1 | `shortenPath` 纯函数与单测 | 114 done | `done` |
| FH-2 | 工具行作用域标签与按钮组重构 | FH-1 | `done` |
| FH-3 | Demo 对齐、`scroll-pt` 与毛玻璃圆角 | FH-2 | `done` |
| FH-4 | 契约同步与整仓验证 | FH-3 | `done` |

## 任务卡

### FH-1 `shortenPath` 纯函数与单测

- 状态：`done`
- 目标：把完整相对路径缩成能放进 340px 侧栏的标签，同时不返回空串。
- 交付物：`apps/web/src/features/files/pathLabel.ts`（默认上限 28，`…/` 前缀）；`pathLabel.test.ts` 6 项。
- 验收：短路径原样；`apps/web/src/components/sections/FileTreePanel.tsx` → `…/sections/FileTreePanel.tsx`；上限放宽时多保留一段；尾部本身超长时返回原路径。
- 测试：`pnpm --filter @larness/web test:file src/features/files/pathLabel.test.ts`。

### FH-2 工具行作用域标签与按钮组重构

- 状态：`done`
- 目标：左侧不再是空带，且不引入新的可交互控件。
- 交付物：
  - `scopeLabel(scope, sessionId, snapshot)`：项目名 / 会话标题 / 默认工作区名称。
  - 工具行铺满、`min-h-8`、`-mx-1.5`；标签 `flex-1 min-w-0 truncate`，选中时显示 `shortenPath`，`title` 为完整值。
  - 删除工具的「复制相对路径」按钮；`copyPath` 保留给行菜单。
  - `data-testid="file-tree-header"` / `"file-tree-scope"`。
- 验收：未选中显示 `alpha-project`、选中显示 `…/sections/FileTreePanel.tsx`、标签无 `tabindex`、工具行无复制按钮、会话工作区显示会话标题。
- 测试：`FileTreePanel.test.tsx` 新增 2 项（先红：找不到 `file-tree-scope`）。

### FH-3 Demo 对齐、`scroll-pt` 与毛玻璃圆角

- 状态：`done`
- 依赖：FH-2
- 目标：Demo 与真实模式节奏一致；毛玻璃四角不再锋利。
- 交付物：
  - `DemoTreeHeader`（复用 `.file-tree-toolbar` 与同一 `data-testid`，只显示项目名）。
  - 滚动容器 `scroll-pt-11` → `scroll-pt-10`。
  - `.file-tree-toolbar::before`：`inset: 0 0 -8px`、`border-radius: 8px`、只保留底部 mask。
- 验收：Demo 工具行高度 32px、标签 `larness-web`、四个圆角 ≥ 6px、`left: 0px`。
- 测试：`pnpm -s playwright test demo.spec.ts -g 文件树折叠`（先红：`glass.left` 为 `-12px`）。

### FH-4 契约同步与整仓验证

- 状态：`done`
- 依赖：FH-3
- 交付物：
  - `docs/contracts/m2-resources.md`：文件树工具行段落（标签状态、32px、圆角与齐平约束、单一复制入口）；
  - `docs/open-questions.md`：Q-107（方案选择）、Q-108（过期 E2E 断言）；
  - `ROADMAP.md` 8.44、`specs/README.md`、`STATUS.md`（最近收口与待确认）。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 验收记录

- **红状态**：
  - FH-2 组件用例先红：`Unable to find [data-testid="file-tree-scope"]`，2 项失败、既有 5 项通过。
  - FH-3 E2E 先红：`expect(glass.left).toBe("0px")` 实际为 `-12px`（旧的 `inset: 0 0 -8px -12px`）。
- **单测**：`pathLabel.test.ts` 6/6。
- **组件**：`FileTreePanel.test.tsx` 7/7。
- **Demo E2E**：`demo.spec.ts` 19/19（含新增标签、32px、圆角与 `left` 断言）。
- **整仓**：`pnpm check` 退出码 0（biome 837 文件；server 195 文件 / 1083 通过 / 15 跳过；web 61 文件 / 385 项）。`pnpm build` 通过。
- **撤出的改动**：`e2e-auth/files.spec.ts` 的工具行宽度断言（`< 60%` → `> 90%`）与标签断言已从本切片撤出。该 spec 在 114 / 115 之后第 71 行即失败——临时项目不是 Git 仓库、不应有 `tablist`，测试仍断言存在并点击「Git」页签。属 Q-096 同类过期断言，未在本切片修复或放宽，见 Q-108。
- **未覆盖**：未做像素级 / 截图比对；深浅色主题、280px 窄侧栏、长中文项目名与超长路径的实际观感待人工确认。未在 Windows / Ubuntu 复跑。
