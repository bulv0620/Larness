# 任务：文件树拖拽移动文件与目录

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)，计划见 [plan](plan.md)。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| TM-1 | 落点判定纯函数与单测 | — | `done` |
| TM-2 | 指针拖拽交互与行接线 | TM-1 | `done` |
| TM-3 | 复用电动作并收尾结果 | TM-2 | `done` |
| TM-4 | 文档、门禁与状态回填 | TM-3 | `done` |

## 任务卡

### TM-1 落点判定纯函数与单测

- 状态：`done`
- 依赖：无
- 目标：把「拖到哪个目录」的规则集中成一个可测纯函数。
- 交付物：
  - `dragTargets.ts` 的 `dropDestination` / `dropPath`；
  - 覆盖文件 / 目录 × 目录行 / 文件行 / 空白 / 当前父目录 / 自身 / 后代。
- 验收：spec 的 G-2、G-7 与相关验收场景。
- 涉及路径：`apps/web/src/features/files/dragTargets.ts`、`dragTargets.test.ts`。

### TM-2 指针拖拽交互与行接线

- 状态：`done`
- 依赖：TM-1
- 目标：按住行拖动超过阈值进入拖拽，显示来源态与落点环，支持悬停展开、边缘滚动与取消。
- 交付物：
  - `useFileDragMove`：4px 阈值、`pointermove` 落点、600ms 悬停展开、上下 24px 自动滚动、Esc / `pointercancel` / 面板外取消、click 抑制与 `user-select` 还原；
  - 行上 `data-entry-version`、来源态 `opacity-60`、目录落点环；
  - `Directory` 增加 `dragSource` / `dragTarget` 两个展示属性。
- 验收：spec 的 G-1、G-3～G-5 与验收场景。
- 涉及路径：`apps/web/src/features/files/useFileDragMove.ts`、`apps/web/src/components/sections/FileTreePanel.tsx`。

### TM-3 复用电动作并收尾结果

- 状态：`done`
- 依赖：TM-2
- 目标：拖放与「移动…」对话框走同一段实现，成功后完成 Tab / 草稿迁移与定位。
- 交付物：
  - 从 `submit` 抽取 `moveEntry(source, destination)`；
  - 文件用内容版本（草稿基准优先）、目录用 `entryVersion`；
  - 成功：`relocateOpenFile` / `relocateOpenDirectory`、失效目录与搜索、重映射展开、reveal；失败：`fileError` 经既有 Toast；
  - 组件用例覆盖三个落点方向、无请求的非法落点、取消路径。
- 验收：spec 的 G-6、G-8 与失败边界表。
- 涉及路径：`apps/web/src/components/sections/FileTreePanel.tsx`、`FileTreePanel.test.tsx`。

### TM-4 文档、门禁与状态回填

- 状态：`done`
- 依赖：TM-3
- 目标：登记切片并记录验证结果。
- 交付物：
  - `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`（进行中 → 最近收口，超 10 项时把最旧一行移入 `docs/log/2026-12.md`）；
  - 本文件状态与验收记录；spec 状态改 `done`。
- 验收：`pnpm check` 退出码 0、`pnpm build` 通过；未跑的检查如实记录。
- 涉及路径：上述文档与 `STATUS.md`、`docs/log/2026-12.md`。

## 验收记录

- 红：`dragTargets.test.ts` 无法解析 `./dragTargets`（模块不存在）；`FileTreePanel.test.tsx` 6 项失败——落点环不存在（`ring-accent/60`）、文件 / 目录拖放均未调用 `applyFileAction`、折叠目录悬停后未展开。「Escape / 面板外取消」初始即通过（当时没有拖拽，自然不会发请求），实现后作为反例继续通过。
- 绿：`dragTargets.test.ts` 7/7；`FileTreePanel.test.tsx` 21/21（13 项既有 + 8 项新增：文件→目录行、文件→文件行落到父目录、目录→目录行用 `entryVersion`、树内空白→根、拖回自身不发请求且点击被吞掉、右键「移动…」对话框仍走同一实现、Esc / 面板外取消、悬停 600ms 自动展开后改投子目录）。
- 门禁：`pnpm check` 退出码 0（biome 879 文件；web 68 文件 / 483 项；agent 8 文件 / 80 通过 + 1 跳过；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。
- 未跑：Demo / auth / prod E2E、真实浏览器与触控板实机验证、Windows / Ubuntu。观感（落点环、来源行淡化、拖拽手感）待用户实机确认。
- 未覆盖：边缘自动滚动只有代码路径确认——`happy-dom` 无布局几何，单测里 `scrollHeight <= clientHeight` 直接跳过 rAF；真实面板溢出时才启动，需实机确认速度与触发距离（上下 24px、每帧 12px）。
- 环境噪声：首次全量 `pnpm check` 时 web 的 worker 在本文件上 `SIGABRT`（68 个隔离 worker 并行），单文件与二次全量均通过；原因未定位，按既有脆用例记录，不据此宣称实现无误。
- 复用确认：拖放与「移动…」对话框共用 `moveEntry`（内容版本、草稿冲突、幂等键重试、Tab / 草稿迁移、展开状态重映射、定位与 `fileError` 文案完全相同）；移动成功后先把对话框关掉再刷新目录，避免关闭中的弹窗被重取结果重渲染。

## 拖拽手感重做（2026-12-04 第二轮）

> 用户反馈「拖动感受明显是有问题的」，要求参考网上的文件树拖拽实现重做一版。规格见 [spec 第 10 节](spec.md#10-拖拽手感重做2026-12-04-第二轮)。落点规则、后端动作与右键「移动…」不变。

- 反馈补齐：跟随指针的拖影（克隆行 → 卡片 + 结果小字）、落点文件夹整行染色 + `FolderInput` 图标、文件行细 ring、root 虚线边、拒绝态 danger ring + `no-drop` 光标、全手势 `grabbing` 光标、`role="status"` 播报、来源行与后代降透明度。
- 手感修正：弹簧展开 600→500ms；自动滚动改为距边缘渐进加速（32px 区、最高 18px/帧）；每帧 `elementFromPoint` 重判落点（滚轮 / 自动滚动 / 展开导致列表移动时不再错位）；拖拽期间移除行 `title`；结束后 250ms 内的 click / dblclick 全部吞掉；触摸指针不启动移动拖拽。
- 红：`dragTargets.test.ts` 缺 `checkDrop`；`FileTreePanel.test.tsx` 中断言 `data-drag-target` / `data-drag-hover` / 拖影节点 / `FolderInput` / `data-file-drop-root` / `data-file-drag` 全部失败（实现前这些属性与节点不存在），`hint` 文案为空。绿：`dragTargets.test.ts` 8/8（新增 `same` / `invalid` 区分与 `folder` / `folder-2` 前缀反例）；`FileTreePanel.test.tsx` 21/21（新增断言并入既有拖放用例，未增加渲染次数）。
- 门禁：`pnpm check` 退出码 0（biome 879 文件；web 68 文件 / 484 项；agent 8 文件 / 80 通过 + 1 跳过；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。
- 环境修正（超出功能范围，仅让冻结门禁可跑）：这台 10 核机器的默认 fork 池在满并发下总 RSS 约 4.5 GB，`FileTreePanel` 的 worker 在跑到第 15 项左右被系统内存拒绝（`FATAL ERROR: Reached heap limit` / `SIGABRT`）。改动前的同一提交在本机也能复现（2 次中 1 次失败），提高 `--max-old-space-size` 无效，`--maxWorkers=8` / `6` / `4` 均稳定。已在 `apps/web/vitest.config.ts` 设 `maxWorkers: 4`（套件 6.4s → 7.9s）。
- 未跑：Demo / auth / prod E2E、真实浏览器与触控板实机、Windows / Ubuntu。拖影跟手程度、自动滚动速度、弹簧展开时机仍需实机观感确认；`happy-dom` 无布局与 `elementFromPoint`（恒返回 `null`），逐帧重判落点只有代码路径确认。

## 拖影卡片留白修正（2026-12-04 第三轮）

> 用户反馈跟随指针的卡片内部左侧有一大块空白（截图标注在图标前）。原因是拖影克隆了整行，带上了文件行的 `w-[11px]` 对齐占位、`gap-1.5` 与行内缩进；这些在树里用于对齐，浮到卡片里就是死区。

- 改为只取行的图标（标签前一个兄弟元素：目录是 `Folder`，文件是 `FileTypeIcon`）与原名称，新建卡片节点；缩进、占位、固定行高与行的 hover / 选中类都不再带进拖影。
- 红：`FileTreePanel.test.tsx` 新增断言 `card.children` 恰好 2 个（图标 + 名称）、首个子元素是图标；克隆实现下会多出占位 `span`（3 个）而失败。绿：本文件 21/21。
