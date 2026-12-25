# 164 任务

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| TGP-1 | 文件树/Git 树样式对齐、提交输入框样式、单 Diff 与工具栏缝隙 | TY-2 done | `done` |
| TGP-2 | Git 树行操作按钮改为悬停浮出且非悬停不占位 | TGP-1 done | `done` |
| TGP-3 | Git 左侧列表宽度与滚动条位置对齐文件树 | TGP-2 done | `done` |
| TGP-4 | 文件工具栏顶部呼吸空间与文件/Git 列表可拖宽 | TGP-3 done | `done` |

## 明细

### TGP-1 文件树与 Git 面板视觉对齐

- 状态：`done`
- 目标：完成用户四项要求并同步测试与契约。
- 验收：见 [acceptance.md](acceptance.md)。
- 涉及路径：`apps/web/src/styles/resource-v321.css`、`apps/web/src/features/git/GitChangeTree.tsx`、`apps/web/src/components/sections/GitChangesPanel.tsx`、`apps/web/src/components/resource/ResourceGitPanel.tsx`、`apps/web/src/features/windows/DiffView.tsx`、`apps/web/src/stores/windowStore.ts`、`apps/web/src/components/sections/DemoFileTreePanel.tsx`、相关 Vitest / E2E / 契约文档。

### TGP-2 Git 行操作悬停浮出

- 状态：`done`
- 目标：右侧撤销/暂存/取消暂存/目录操作默认隐藏且不占布局宽度，悬停或聚焦行时浮出；触屏保持可见。
- 验收：见 [acceptance.md](acceptance.md#tgp-2-git-行操作悬停浮出2026-12-25)。

### TGP-3 Git 列表宽度与滚动条贴边

- 状态：`done`
- 目标：Git 分栏列表宽度与文件树一致（236px / ≤1199px 214px）；滚动条贴齐列表右边缘且稳定占位。
- 验收：见 [acceptance.md](acceptance.md#tgp-3-git-列表宽度与滚动条贴边2026-12-25)。

### TGP-4 文件工具栏顶部呼吸空间与文件/Git 列表可拖宽

- 状态：`done`
- 目标：修复文件工具栏 hover 顶住上方边界；桌面文件树和 Git 分栏列表可拖动/键盘调宽并独立持久化，手机保持整宽。
- 验收：见 [acceptance.md](acceptance.md#tgp-4-工具栏呼吸空间与左右列表可拖宽2026-12-25)。
