---
id: 132-transfer-footer-visuals
title: 传输摘要视觉重做与分隔线统一
milestone: 发布后
status: done
depends_on: [131-transfer-counts]
owners: [human]
created: 2026-12-02
updated: 2026-12-02
---

# 132 传输摘要视觉重做与分隔线统一

> 状态：`done`（2026-12-02）。131 之后的真实使用反馈两点：① 底部三个图标「有点丑」，要求给优化方案；② 文件分段底部的分隔线与「更改」分段不一致（前者封闭到底、后者内缩）。方案经用户确认后按推荐方案实现，并按「以更改为准」统一分隔线。

## 1. 背景与问题

131 的摘要渲染有三处不自洽：

1. **字形密度**：`List` 在 12px / `strokeWidth 1.8` 下是 6 段子路径挤在一起；方向图标 `ArrowUpFromLine` / `ArrowDownToLine` 是「箭头 + 基线」两组笔画，基线读起来像数字下划线。
2. **强调错位**：图标固定 `text-accent`（醒目），数字继承 `text-ink-3`（次要）；上传 / 下载为 0 时箭头仍然高亮，视觉重点落在没有信息的一侧。
3. **节奏与对齐**：`gap-1` 被下载箭头的 `ml-1.5` 打断；`min-w-2` = 8px 装不下 10.5px 的两位数字，计数进位时整行抖动。

分隔线另有几何问题：`TransferStatusBar` 是 `<Tabs>` 的直接子元素、自身无水平外边距，`border-t` 横跨整个侧栏 0px 通栏；右端顶住侧栏左侧 1px 拖手（`SidebarResizeHandle` 的 `bg-line`）、底端贴窗口底边，形成 L 形闭合。`GitChangesPanel` 的工具行被 tabpanel `px-2`（8px）+ 自身 `px-1`（4px）内缩 12px，颜色用 `border-line`，两条线因此一条「封口」、一条「悬浮」。

## 2. 目标

- G-1：摘要图标换成与悬浮栏「传输」入口同族的 `ArrowUpDown`（总数）+ `ArrowUp` / `ArrowDown`（方向），统一 `size 12` / `strokeWidth 1.7`。
- G-2：颜色表示状态而非装饰：总数 `ink-3` 图标 + `ink-2` 数字；某方向 `queued ∪ running` 时 `accent`，为 0 时降到 `ink-3/50` 且保留占位（不改变宽度）；失败 / 待确认追加 `danger` 徽标。
- G-3：结构分区：左「总数」、1px 分隔线、右「方向计数」，hover 右侧淡入 `ChevronRight` 作为可点开窗口的暗示。
- G-4：数字统一 `text-[11px]` / `font-medium` / `tabular-nums` / `min-w-[1.5ch]`，去掉 `ml-1.5`，间距回到 `gap-2` + 组内 `gap-1` / `gap-0.5`。
- G-5：分隔线按「更改」分段对齐：左右各内缩 12px、距底边 12px、颜色 `border-line`，内容 x 落在 16px（与 Git 工具行一致）。
- G-6：`aria-label`、`data-testid`（`transfer-status` / `transfer-total-count` / `transfer-upload-count` / `transfer-download-count`）与点击行为不变；无接口、事件、数据库、持久化与依赖变更。

## 3. 非目标

- NG-1：不做「两处都通栏」的反向统一，也不改 `GitChangesPanel`。
- NG-2：不在摘要里恢复百分比、进度条或「详情」文案（130 的约束保留）。
- NG-3：不实现顶边的聚合进度轨（评估时列为可选项，默认不做）。
- NG-4：不改传输 store 的字段、状态机、串行队列、冲突与重试语义；不改悬浮栏入口的徽标口径。
- NG-5：不改摘要上方列表与分隔线之间的 `pb-2` 留白，也不把摘要内容拉回与树行同 x。

## 4. 用户故事

- 作为在侧栏盯传输的用户，我希望摘要的强调落在还有任务的维度上，传完之后整条安静下来。
- 作为视觉一致性敏感的用户，我希望切换「文件 / 更改 / 历史」时底部分隔线位置不动、样式相同。
- 作为使用读屏的用户，我希望视觉重做不影响 `aria-label` 播报与可点击区域。

## 5. 验收场景

### A1 强调跟随状态

```gherkin
Given 记录为 1 条进行中的上传与 1 条已完成的下载
Then 上传组 data-active="true"，下载组 data-active="false"
And 两组都保留各自的插槽，整行宽度不变
```

### A2 需处理徽标

```gherkin
Given 记录为 1 条失败上传、1 条待确认上传与 1 条已完成下载
Then 摘要显示需处理徽标 2
And aria-label 仍为「共 3 项，上传 0，下载 0」
When 记录中没有失败或待确认
Then 不渲染需处理徽标
```

### A3 分隔线与「更改」对齐

```gherkin
Given 文件分段存在传输记录且摘要可见
Then 摘要左缘与侧栏左缘的差 ≥ 12px
And 摘要分隔线颜色与 Git 工具行同为 border-line
```

### A4 入口不变

```gherkin
Given 摘要在文件分段可见
When 用户点击摘要任意位置
Then 传输窗口打开，最小化与关闭语义与 129 一致
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 总数图标为 `ArrowUpDown`，方向图标为 `ArrowUp` / `ArrowDown`，`size={12}`、`strokeWidth={1.7}`。 |
| R-2 | MUST | 每个方向组带 `data-active="true\|false"`（`queued ∪ running` 为真），`true` 时 `text-accent`，`false` 时 `text-ink-3/50`。 |
| R-3 | MUST | 需处理徽标统计 `failed ∪ conflict`，> 0 时渲染 `danger` 色徽标，`aria` 文案不进 `aria-label`。 |
| R-4 | MUST | 摘要容器为 `mx-3 mb-3 border-t border-line px-1`，与 Git 工具行的 12px 内缩、12px 底部留白一致。 |
| R-5 | MUST | 数字用 `text-[11px] font-medium tabular-nums min-w-[1.5ch]`；`aria-label`、`data-testid` 与 `onClick` 保持 131 的口径。 |
| R-6 | MUST | 不新增依赖、接口、事件、数据库列或持久化字段；无记录或 `hidden` 时仍返回 `null`。 |

## 7. 接口与数据变更

无。只改 `apps/web/src/features/transfers/TransferWindow.tsx` 的 `TransferStatusBar` 渲染（新增内部 `DirectionCount`）与其组件用例，另在 `e2e-auth/files.spec.ts` 增加一条几何断言。

## 8. 安全与权限

无新增输入面、数据暴露或写入路径：仍只读客户端内存中的传输记录，不展示路径与错误原文以外的新信息，不进入日志或审计。

## 9. 失败与边界

| 情形 | 期望 |
|---|---|
| 两个方向都为 0 | 两组都降到 `ink-3/50`，位置与宽度不变 |
| 只有失败 / 待确认 | 方向组为 0，`danger` 徽标显示需处理数量 |
| 记录数达两位 | `min-w-[1.5ch]` 保证进位不抖动 |
| 面板处于「更改」/「历史」 | `hidden` 时不渲染，分隔线只属于文件分段 |
| 侧栏收窄到 280px | 左总数 + 分隔线 + 两方向仍单行，`ChevronRight` 由 `ml-auto` 靠右 |
| 深色主题 | `ink-3/50` 与 `accent` 取语义 token，不做硬编码色值 |

## 10. 测试计划

- **组件（先红）**：`TransferWindow.test.tsx` 新增 3 项——方向组 `data-active` 跟随状态、失败 / 待确认计入徽标且不改 `aria-label`、无异常时不渲染徽标。改动前实测 6 passed / 2 failed（缺 `transfer-upload-count-group` 与 `transfer-issue-count`）。
- **E2E 几何**：`e2e-auth/files.spec.ts` 的 129 用例在摘要可见后断言「摘要左缘 − 侧栏左缘 ≥ 12」；改动前实测 `Received: 0`。
- **门禁**：`pnpm check`、`pnpm build`、`pnpm test:e2e`（Demo 26 项）、auth `files.spec.ts`。

## 11. 迁移与回滚

无迁移。回滚 = 恢复 131 的 `List` + `ArrowUpFromLine` / `ArrowDownToLine` 渲染与 `border-t border-line/60 px-3` 通栏容器，删除 3 项组件用例与 1 条 E2E 几何断言。

## 12. 开放问题

- 图标尺寸用 12 / 1.7 而非评估阶段的 11 / 1.6：`strokeWidth` 是 viewBox 单位，11px 下实际笔画只有 0.73px 会发虚，故与悬浮栏 chip 取同值。
- 聚合进度轨（评估里的可选项）未做；`ink-3/50` 在浅色主题下的对比度与 280px 窄侧栏观感已于 2026-12-02 由用户实机确认通过（Q-116 关闭）。
