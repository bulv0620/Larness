# 任务：文件树点击空白取消选中

> 状态：`todo | in_progress | blocked | review | done`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| FD-1 | 空白点击判定与真实文件树接线 | 120 done | `done` |
| FD-2 | Demo 对齐与 E2E 断言 | FD-1 | `done` |
| FD-3 | 验证、契约与状态回填 | FD-2 | `done` |

## FD-1 空白点击判定与真实文件树接线

- 目标：点击文件面板空白清除选中；行、工具行、表单、弹窗、菜单与错误提示不误清。
- 交付物：
  - `apps/web/src/features/files/useDeselectOnBlank.ts`（滚动容器监听 + 交互元素排除）；
  - `FileTreePanel.tsx` 的 `clearSelection` 与 hook 接线；
  - `FileTreePanel.test.tsx` 新增用例（先红）。
- 验收：spec A1、A2、A3、A5；组件用例先红后绿。
- 测试：`pnpm --filter @larness/web test:file src/components/sections/FileTreePanel.test.tsx`。

## FD-2 Demo 对齐与 E2E 断言

- 目标：Demo 文件树同样在空白关闭选中；真实链路有 E2E 证据。
- 交付物：
  - `DemoFileTreePanel.tsx` 接线（ref + 共享 hook）；
  - `e2e/demo.spec.ts` 现有文件树用例追加选中 / 空白清除断言；
  - `e2e-auth/files.spec.ts` 追加真实文件树选中 / 空白清除断言。
- 验收：spec A4；Demo E2E 与真实 files E2E 通过。
- 测试：`pnpm -s playwright test demo.spec.ts`、`pnpm test:e2e:auth -- files.spec.ts`。

## FD-3 验证、契约与状态回填

- 依赖：FD-2
- 交付物：
  - `docs/contracts/m2-resources.md` 文件树工具行段落补「空白点击清除选中」；
  - `ROADMAP.md`、`specs/README.md`、`STATUS.md` 与本表状态；
  - 验收记录。
- 验收：`pnpm check`、`pnpm build`。

## 验收记录

- **红状态**：`FileTreePanel.test.tsx` 新增用例先红 1 failed / 7 passed，失败点为空白点击后 `aria-current` 仍为 `true`；工具行点击保留选中即已通过。
- **组件**：`FileTreePanel.test.tsx` 8/8 通过（新增用例覆盖选中 → 点工具行仍选中 → 点滚动容器清除并恢复 `alpha-project`）。
- **Demo E2E**：`demo.spec.ts` 19/19 通过；文件树用例追加选中 `apps` → 点击 `#resource-files` 空白 → `aria-current` 消失、标签回到 `larness-web`。
- **真实 E2E**：`files.spec.ts` 复跑 1/1 通过（16.0s），追加选中 `note.txt` → 点击树左内边距空白 → `aria-current` 消失，随后双击打开流程不变。首次运行在既有「复制相对路径」菜单步骤（第 495 行）遇到 120s 超时，`element was detached from the DOM`；同一时刻页面快照显示 RAM 22.9 / 24 GB，按既有菜单时序抖动记录，未修改断言或超时。两次运行均使用独立端口（5174/3212/3213 与 5175/3214/3215），未停本机 3210 实例。
- **整仓**：`pnpm check` 退出码 0（biome 860 文件；server 203 文件 / 1151 通过 / 15 跳过；web 63 文件 / 402 通过）。`pnpm build` 通过（server 四入口 + web）。
- **未运行 / 未覆盖**：未跑完整 auth 21 项与 `test:e2e:prod`；未做像素级 / 截图比对；未在 Windows / Ubuntu 复跑。空白点击在触控板拖选文本、滚动条拖动与右键空白上的手感待用户实机确认。
