# 任务：侧栏拖手判定区域避让滚动条

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。本切片无独立 plan：改动集中在一个负向 inset 与一条 E2E 用例。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| RS-1 | 收窄命中层并补 E2E 命中几何断言 | — | `done` |

## 任务卡

### RS-1 收窄命中层并补 E2E 命中几何断言

- 状态：`done`
- 依赖：无
- 目标：滚动条槽内从第 3px 起的滑块区域不再被左右侧栏拖手覆盖，拖手仍可抓、可拖、可双击复位。
- 交付物：
  - `e2e/panel-resize.spec.ts`：1440×900 下对左右拖手做 `elementFromPoint` 探针——两侧 1px 命中 `separator`，两侧 3px 命中相邻面板（项目侧栏 / `<main>` / 资源侧栏）。
  - `apps/web/src/components/layout/SidebarResizeHandle.tsx`：命中层 `-left-2 -right-2` → `-left-0.5 -right-0.5`，并注释说明滑块起点约束。
- 验收：spec G-1～G-4 与全部验收场景。
- 测试：`pnpm exec playwright test e2e/panel-resize.spec.ts`。
- 涉及路径：`apps/web/src/components/layout/SidebarResizeHandle.tsx`、`e2e/panel-resize.spec.ts`。
- 备注：用户原话「左右面板调整宽度的判定区域太宽了，影响了滚动条的正常使用」。

## 验收记录

- 红：先落 `e2e/panel-resize.spec.ts`、命中层仍是 `-left-2 -right-2` 时运行 `pnpm exec playwright test e2e/panel-resize.spec.ts` → 1 failed：左侧拖手外侧 3px 命中的是 `separator: 调整项目侧栏宽度`（预期 `pane: 项目与会话导航`），即 8px 命中带确实压住侧栏滚动条槽；同一用例里两侧 1px 探针通过，证明「命中带存在」不是断言写错，其余两条 3px 探针被首条失败阻断。
- 绿：改为 `-left-0.5 -right-0.5` 后同一命令 1/1 通过（942ms）：两侧 1px 仍命中 `separator`，两侧 3px 分别落在项目侧栏、`<main>`、资源侧栏。
- 门禁：`pnpm exec biome check` 对两个改动文件通过（2 文件）；`pnpm check` 退出码 0（biome 883 文件；typecheck 6 包；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过；web 套件日志里仍有既有的 `ECONNREFUSED 127.0.0.1:3000` 噪声，不影响退出码）；`pnpm build` 通过（server 22 文件 + web 构建）。
- 未跑：完整 auth E2E、`test:e2e:prod`、Windows / Ubuntu；5px 命中带的实际手感（是否仍好抓）由用户实机验收确认。
- 设计取舍：命中带保持对称 2px 而不是「只向安全一侧扩 3px」——两侧相邻面板都可能在共享边上出现 10px 滚动条槽，按方向分支只会把同一问题搬到另一侧；5px 的对称命中带小于 1px 线的常见拖拽热区，但仍覆盖线两侧各 1px。
