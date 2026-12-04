# 任务：底部传输与 Git 工具栏改为进度环卡片

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| FC-1 | 四套候选与临时切换（选型） | — | `done` |
| FC-2 | 收敛为进度环卡片 | FC-1 | `done` |
| FC-3 | 回归用例、文档与状态回填 | FC-2 | `done` |

## 任务卡

### FC-1 四套候选与临时切换（选型）

- 状态：`done`
- 依赖：无
- 目标：让用户实机对比不同底栏形态，而不是由实现方猜。
- 交付物：
  - 临时 `footerVariant.ts`（zustand store + 四套外壳）与 `FooterVariantSwitcher.tsx`（仅 DEV 可见，右下角浮动）。
  - `TransferStatusBar` 与 Git 工具栏各渲染「进度环 / 双行 / 胶囊 / 素条」四套。
- 验收：开发环境下切换即时生效，选择写入 `localStorage`；四套共用同一按钮、`aria-label` 与 test id。
- 涉及路径：用户选定后全部删除，不进入提交。

### FC-2 收敛为进度环卡片

- 状态：`done`
- 依赖：FC-1
- 目标：只保留用户选定的「进度环 + 当前文件」。
- 交付物：
  - `TransferWindow.tsx`：删除 variant 分支，卡片外壳内联；进度环按字节加权，空闲时弱化；第一行当前文件 / 「队列已空闲」，第二行总数 + 方向计数 + 危险徽标。
  - `GitChangesPanel.tsx`：删除 variant 分支，同一外壳；分支图标 + 两行分支信息 + 竖线 + 同步胶囊 + 三个操作。
  - 删除 `footerVariant.ts`、`FooterVariantSwitcher.tsx` 与 `AppShell` 的挂载。
- 验收：两处底栏同为 44px 高、12px 留白，切换分段不跳动；点击、禁用、`aria-*` 与计数口径不变。
- 涉及路径：上述组件与 `apps/web/src/app/AppShell.tsx`。

### FC-3 回归用例、文档与状态回填

- 状态：`done`
- 依赖：FC-2
- 目标：锁住选定方案的可见输出并登记切片。
- 交付物：
  - `TransferWindow.test.tsx`：当前文件名与空闲回落、进度环 `data-percent` 两项。
  - `gitChangesPanel.test.tsx`：分支 / 同步 / 远端操作同处一个 toolbar 一项。
  - `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`（「最近收口」超出 10 项的 128 移入 `docs/log/2026-12.md`）。
- 验收：受影响单测全绿；`pnpm check`、`pnpm build` 通过。
- 涉及路径：上述测试与 `specs/**`、`STATUS.md`、`docs/log/2026-12.md`。

## 验收记录

- 选型：先做四套候选并加 DEV 切换器，用户实机对比后选定「进度环 + 当前文件」。
- 绿：收敛后 `TransferWindow.test.tsx` 10/10、`gitChangesPanel.test.tsx` 10/10（新增 3 项）；改动文件 `biome ci`、`@larness/web` typecheck 通过。
- 门禁：`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 466 项；server 205 文件 / 1165 通过 / 15 跳过）、`pnpm build` 通过。
- 未跑：E2E（选择器、`aria-label` 与 test id 未变，几何断言只覆盖摘要可见性）；实机观感由用户在选型阶段确认。
