---
id: 144-resize-hit-area
title: 侧栏拖手判定区域避让滚动条
milestone: 发布后
status: done
depends_on: []
owners: [human]
created: 2026-12-05
updated: 2026-12-05
---

# 144 侧栏拖手判定区域避让滚动条

> 状态：`done`（2026-12-05）。用户反馈「左右面板调整宽度的判定区域太宽了，影响了滚动条的正常使用」。本切片把 `SidebarResizeHandle` 的不可见命中层从每侧 8px 收到 2px，恢复滚动条轨道的可用性，分隔线视觉与拖拽行为不变。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

`SidebarResizeHandle` 的可见分隔线只有 1px，但为了好抓，在它上面盖了一层不可见的命中层：

```tsx
<span aria-hidden className="absolute inset-y-0 -left-2 -right-2" />
```

`-left-2` / `-right-2` 各向两侧延伸 8px，命中带合计 17px。左右两个拖手的相邻侧正好是滚动容器：

- 左侧栏内部的项目 / 会话列表是 `overflow-y-auto`，滚动条槽贴在整个 `aside` 的右边缘，也就是左侧拖手的左边界；
- 会话时间线是 `overflow-y-auto` + `[scrollbar-gutter:stable]`，滚动条槽贴在会话面板右边缘，也就是右侧拖手的左边界；
- `::-webkit-scrollbar` 宽 10px，`::-webkit-scrollbar-thumb` 另有 3px 透明边框，滑块本体只占槽内第 3–7px。

8px 的命中层压在轨道上，滑块前半段与轨道大部分区域都被拖手截获：指针落在那里时命中层先拿到 `pointerdown`，表现为「拖不动滑块 / 点不到轨道」。这不是滚动条本身的问题，而是拖手判定区域越界。

## 2. 目标

- G-1：命中层每侧外扩不超过 2px（合计 5px），不进入滚动条槽内从第 3px 起属于滑块的区域；`1px` 分隔线的颜色、hover / focus 配色、z-index 不变。
- G-2：双击复位默认宽度、方向键 ±16px / Shift ±64px、折叠时 `pointer-events-none w-0` 的既有行为不变。
- G-3：E2E 用 `elementFromPoint` 覆盖几何关系：分隔线两侧 1px 仍命中 `separator`（可抓），两侧 3px 已落在相邻面板（左侧栏 / `<main>` / 资源侧栏）而不再被拖手拦截。
- G-4：纯 Web 改动，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖，不改任何授权与数据。

## 3. 非目标

- NG-1：不改 `SectionSplitter`（右侧资源区的水平分区拖手），它的高度与命中方式不涉及本问题。
- NG-2：不改滚动条宽度、颜色、圆角与 `--scrollbar-size`（143 已把它收敛为单一来源）。
- NG-3：不改侧栏折叠动画、`CollapsibleSidebar` 的过渡参数，也不改侧栏宽度上下限。
- NG-4：不为「拖手 hover 加宽」新增视觉反馈，不做像素级截图比对。

## 4. 验收场景

```gherkin
Given 1440×900 桌面窗口，左右侧栏均展开
Then 左右拖手仍是 1px 竖线，role="separator" 与 aria-label 不变
And 指针位于分隔线外侧 1px 时命中拖手，光标为 col-resize，可按下拖动
And 指针位于分隔线外侧 3px 时命中相邻面板（项目侧栏 / 会话面板 / 资源侧栏），不再命中拖手
And 因此滚动条槽内从第 3px 起的滑块区域完全不被拖手覆盖

Given 拖手获得焦点
When 按 ArrowLeft / ArrowRight（含 Shift）
Then 宽度仍按 16px / 64px 调整并夹在 min～max 之间
When 双击拖手
Then 宽度回到默认值 268px（左）/ 340px（右）

Given 左侧栏或资源侧栏已折叠
Then 对应拖手仍是 w-0 + pointer-events-none，不产生新的命中区域
```

## 5. 接口与数据

- REST / WebSocket / IPC / 数据库 / 配置 / 事件：**无变更**。
- Web：
  - `apps/web/src/components/layout/SidebarResizeHandle.tsx`：命中层的负向 inset 从 8px 收到 2px，并补注释说明「不得越过滚动条槽内的滑块」。
  - `e2e/panel-resize.spec.ts`：新增命中几何用例（Mock + Chromium，1440×900）。

## 6. 安全、权限与审计

- 纯布局与指针命中区变更，不读取、不传输、不记录任何数据；不改变认证、项目授权、文件访问与 Agent 工具边界。
- 命中层仍 `aria-hidden`，不新增可聚焦元素；键盘拖拽只改本地布局宽度。

## 7. 失败与边界

| 情况 | 行为 |
|---|---|
| 侧栏折叠 | 拖手 `w-0` 且 `pointer-events-none`，不存在命中带（与改动前一致） |
| 窄屏 | 左侧拖手 `hidden md:block`、右侧 `hidden xl:block`，断点不变 |
| 指针正好落在 1px 线上 | 仍是拖手本体，按下即开始拖动（命中带向内覆盖可见线） |
| 触摸 / 触控板 | 与改动前一致：仅 `pointerdown` 起拖，无新增手势 |
| 未来调大滚动条宽度 | 命中带 5px 固定，仍小于滑块起点；改 `--scrollbar-size` 不会让拖手重新压住滑块 |

## 8. 测试计划

- E2E（`e2e/panel-resize.spec.ts`，Mock + Chromium）：
  - 红：命中层仍为 ±8px 时，两侧 3px 探针命中的是 `separator`，4 条断言失败；
  - 绿：改为 ±2px 后两侧 1px 命中 `separator`、3px 命中相邻面板。
- 门禁：改动文件 `biome check`（`apps/web/.../SidebarResizeHandle.tsx`、`e2e/panel-resize.spec.ts`）、`pnpm check`、`pnpm build`。
- 未跑：完整 auth E2E、`test:e2e:prod`、Windows / Ubuntu；实际手感（5px 命中带是否好抓）由用户实机验收确认。

## 9. 完成定义

- [x] G-1～G-4 由 E2E 与代码覆盖；
- [x] `tasks.md`、`specs/README.md`、`ROADMAP.md`、`STATUS.md` 已更新；
- [x] `pnpm check` 退出码 0、`pnpm build` 通过；
- [x] 未跑项目在验收记录中如实写明。
