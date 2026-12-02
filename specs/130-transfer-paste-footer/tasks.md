# 任务：传输粘贴落点与底部摘要收敛

> 状态：`todo | in_progress | blocked | review | done`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| TF-1 | 粘贴落点按最后一次面板按下 | 129 done | `done` |
| TF-2 | 底部摘要只显示上传 / 下载总数 | TF-1 | `done` |
| TF-3 | E2E、契约与状态回填 | TF-2 | `done` |

## TF-1 粘贴落点按最后一次面板按下

- 目标：没有选中行时，只要最后一次按下在文件面板内，`⌘V` 就上传到根目录；焦点在输入框 / 编辑器或面板外不接管。
- 交付物：
  - `apps/web/src/features/files/useFileDrop.ts` 的 `useFilePaste`：文档级 `pointerdown` 记录是否落在 `[data-file-tree-scroll]`，接管条件改为「按下在面板内或焦点在面板内」且不在文本控件；
  - `FileTreePanel.test.tsx` 新增用例（先红）。
- 验收：spec A1、A2、A3、A4。
- 测试：`pnpm --filter @larness/web test:file src/components/sections/FileTreePanel.test.tsx`。

## TF-2 底部摘要只显示上传 / 下载总数

- 目标：文件分段底部只有方向图标与两个总数，点击仍打开传输窗口。
- 交付物：
  - `apps/web/src/features/transfers/TransferWindow.tsx` 的 `TransferStatusBar` 渲染收敛；
  - 新增 `TransferWindow.test.tsx`（先红）。
- 验收：spec A5、A6。
- 测试：`pnpm --filter @larness/web test:file src/features/transfers/TransferWindow.test.tsx`。

## TF-3 E2E、契约与状态回填

- 依赖：TF-2
- 交付物：
  - `e2e-auth/files.spec.ts`：摘要改断言两个总数，追加空白点击后粘贴到根；
  - `docs/contracts/m2-resources.md` 的 129 段落补粘贴落点与摘要口径；
  - `ROADMAP.md`、`specs/README.md`、`STATUS.md` 与本表状态；
  - 验收记录。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth -- files.spec.ts`。

## 验收记录

- **红状态**：`TransferWindow.test.tsx` 新增用例 1 failed / 2 passed，失败点为找不到 `transfer-upload-count`（旧摘要渲染「下载 1 · 0%」+ 失败徽标）；`FileTreePanel.test.tsx` 新增用例先红 1 failed / 9 passed，空白点击后粘贴未入队（`addUploads` 调用 0 次）。
- **组件**：`FileTreePanel.test.tsx` 10/10（未按下时粘贴不入队 → 空白按下 + 点击后入队到 `.`）；`TransferWindow.test.tsx` 3/3（2 上传 1 下载只渲染 `2` / `1`、`aria-label` 含总数、无记录与 `hidden` 不渲染）。
- **E2E**：`e2e-auth/files.spec.ts` 2/2（23.8s）。129 用例改为断言摘要的 `aria-label` 总数（下载后 `0/1`、冲突后 `2/1`、结尾 `7/1`），并在「选中目录 / 选中文件粘贴」之后追加「点击面板底部空白 → 无 `aria-current` → 粘贴 rooted.txt 落在根目录」。首轮 `pnpm test:e2e:auth -- files.spec.ts` 实际跑了全部 22 项（21 通过）：129 用例在 `x=12,y=200` 处点到行、选中未清，120s 超时；改为按面板高度点底部内边距（`height - 8`）后通过。修正后只复跑 `files.spec.ts`，未再跑完整 21 项。Demo `pnpm test:e2e` 26/26。
- **整仓**：`pnpm check` 退出码 0（biome 868 文件；web 66 文件 / 416 项；server 203 文件 / 1154 通过 / 15 跳过）。`pnpm build` 通过（server 四入口 + web）。
- **未运行 / 未覆盖**：完整 auth 21 项未在修正后复跑；`test:e2e:prod`；Windows / Ubuntu 实机；真实 Finder / 资源管理器复制文件时的剪贴板行为（E2E 用 `DataTransfer` 注入）与触控板手感；11px 字号下 `⬆ n ⬇ n` 在窄侧栏的观感待实机确认。
