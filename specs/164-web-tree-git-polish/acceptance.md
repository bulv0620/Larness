# TGP-1 验收

基准 `df45cd71`，2026-12-25，Windows。

| 场景 | 结果 |
|---|---|
| 桌面 Git 树行 | 28px 行高、13px 字号、8px 层级缩进，文件类型图标与目录/文件层级节奏同文件树；鼠标/键盘选中与悬停同 token |
| 提交说明输入框 | 默认边框 `--ds-border-control`（浅色 rgb(221, 224, 230)），聚焦交互边框 + 3px 焦点光晕，占位辅助色，v321 bare 文本域 |
| Git 差异项 | 点击不同文件/提交时单个 Diff 目标被替换，Diff 头部不再渲染窗口 Tab 条；持久化 v6 迁移收敛旧多 Diff Tab 到活动项 |
| 文件树顶部 | 滚动容器 `padding-top: 0`，Demo 与真实树共用 `.res321-tree-head` 粘性不透明背景，工具栏顶部与滚动区贴合 |

验证：

- 定向 Vitest（ResourceGitPanel、windowLayout、GitChangeTree、gitChangesPanel、DiffView、gitHistoryPanel）6 文件 44/44 通过。
- `pnpm --filter @larness/web typecheck` 通过。
- Mock Playwright：`e2e/git-chrome.spec.ts`、`e2e/file-tabs.spec.ts`、`e2e/compact-scale.spec.ts` 10/10 通过。
- 改动代码与测试通过 Biome check；契约文档已同步。
- 真实 Auth Git 定向用例：`real Git panel batches...` 与 `browses read-only history...` 2/2 通过（缩进 8px、提交输入框浅描边、单 Diff 刷新恢复与无窗口 Tab）。
- 未运行完整 `pnpm check`、`pnpm build`、完整 Auth/Prod E2E 与真机目视。

## TGP-2 Git 行操作悬停浮出（2026-12-25）

用户反馈：Git 树行右侧撤销/暂存按钮透明但仍占位，导致文件名区域被挤窄。

- 文件行与目录行的操作按钮包进绝对定位 `.res321-git-tree-actions`，不参与行内布局；未悬停/未聚焦时 `opacity: 0; pointer-events: none`，行悬停或 `:focus-within` 时显示并可点，`hover: none` 环境常显。
- 文件操作区停在状态字母左侧（`right: 26px`），目录操作区贴行右侧（`right: 4px`），不遮挡状态标记。
- `e2e/git-chrome.spec.ts` 新增悬停用例验证未悬停 opacity 0 / pointer-events none、悬停后 opacity 1 且标签宽度不变；定向 Vitest 3 文件 27/27、Mock E2E `git-chrome` 4/4、Web typecheck 与 Biome 通过。
- 真实 Auth Git 用例复跑时已通过目录暂存/取消暂存、打开 Diff 与「打开工作区文件」步骤（截图已显示文件内容），随后在既有 Monaco `文件内容` 文本框 5s 可见性等待处超时失败；与本次行操作样式无关。

## TGP-3 Git 列表宽度与滚动条贴边（2026-12-25）

用户反馈：Git 与文件左侧列表宽度不同，且 Git 差异树滚动条与右边界有距离。

- `.res321-git-panel[data-diff-open="true"]` 桌面列表宽度 264px → 236px，紧凑覆盖 224px 删除；≤1199px 视口同文件树取 214px。
- `.res321-git-changes` 外层 padding 8px → 0，padding 移入 `.res321-git-scroll`（8px）与 `.res321-git-commit`（8px）；滚动区增加 `scrollbar-gutter: stable`，滚动条贴齐分栏右边缘；移动端覆盖保持 0 padding 与原布局。
- `e2e/git-chrome.spec.ts` 新增断言：Git 列表宽 236px、滚动容器右边缘与列表右边界（扣 1px 分隔线）误差 ≤1px、scrollbar-gutter stable、文件树宽同为 236px。
- 验证：Mock E2E `git-chrome` 5/5、`compact-scale` 4/4、`mobile-workspace-spacing` 1/1 共 10/10 通过；Web typecheck 与 Biome error-level 检查通过。

## TGP-4 工具栏呼吸空间与左右列表可拖宽（2026-12-25）

用户反馈：文件工具栏 hover 时与上方边界完全顶住；文件与 Git 左侧树列表需要可拖动调宽。

- `.res321-tree-head` 增加 `padding-top: 4px`（不透明粘性背景继续覆盖顶部，不露列表）；`e2e/file-tabs` 改为断言粘性头贴齐滚动区顶边且工具栏距头部至少 3px。
- `ResourceSplitter` 支持自定义 `aria-label`；文件面板与 Git 面板分别渲染“调整文件树宽度”“调整 Git 列表宽度”分隔条，支持指针拖动、方向键 16px / Shift 64px、Home/End、双击复位。
- `larness.resource-layout.v1` 新增 `fileTreeWidth` / `gitListWidth`（默认 null → 236px，≤1199px 视口 214px；渲染时按容器宽度与右栏最小 240px 夹紧，最小 160px）；手机端不渲染分隔条。
- 验证：定向 Vitest 6 文件 57/57、Web typecheck、Biome error-level 检查通过；Mock E2E `git-chrome` 5/5、`file-tabs` 3/3、`compact-scale` 4/4、`mobile-workspace-spacing` 1/1 共 13/13 通过（含 Git 列表与文件树键盘右移 16px 与双击复位断言）。
- 真实 Auth `phase 4 desktop workspace persists...` 已通过文件树宽度/分隔条/编辑器偏移及后续交互断言，最终仅在 Windows 清理临时目录时遇到 `EPERM`，非布局断言失败。
