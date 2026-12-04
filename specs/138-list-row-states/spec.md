---
id: 138-list-row-states
title: 统一文件列表与 Git 历史的行状态视觉
milestone: 发布后
status: done
depends_on: [128, 134]
owners: [human]
created: 2026-12-04
updated: 2026-12-04
---

# 138 统一文件列表与 Git 历史的行状态视觉

> 状态：`done`（2026-12-04）。用户按真实使用反馈：「文件列表、git历史列表的hover和选中的效果，保持和左侧项目、会话的效果视觉统一」。本切片只改 Web 端行内 Tailwind 类与一处装饰竖条，不改行为、接口与数据。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

左侧栏的项目行与会话行（`ProjectSidebar`）用一套固定的行状态：hover 是 `black/[.035]` / 暗色 `white/[.05]` 的极淡底色并把文字提到 `ink`，选中 / 展开是 `bg-accent-soft` + `font-medium` + `text-ink`，圆角 `rounded-md`，带 `transition-colors`。

右侧资源栏的行来自不同切片，各自演化出第三、第四套观感：

- 文件树（`FileTreePanel`、`DemoFileTreePanel`）：hover 直接用 `bg-accent-soft`，选中把文字染成 `text-accent`，圆角是 `rounded`；目录行与文件行 hover 还不一致。
- Git 历史（`GitHistoryList`）：hover 用 `bg-surface-2`，展开态只有 `bg-accent-soft` 而标题不加粗，另外靠一条 2px 的 `bg-accent` 竖条表示展开；展开后的文件行同样用 `bg-surface-2`。

同一屏里三种 hover、三种选中，视觉上看得出来不是一套。

## 2. 目标

- G-1：文件树（真实树与 Demo 树）的行 hover 改为 `hover:bg-black/[.035]` + `dark:hover:bg-white/[.05]`，并把文字提到 `text-ink`；不再使用 `hover:bg-accent-soft`。
- G-2：文件树选中行改为 `bg-accent-soft font-medium text-ink`，不再把文字染成 `text-accent`。
- G-3：Git 历史提交行的 hover 同上；展开态改为 `bg-accent-soft` + 标题 `font-medium`，删除 2px 强调竖条。
- G-4：Git 历史展开后的文件行与「加载更多」按钮的 hover 同样改用导航底色；行圆角统一为 `rounded-md`，并加 `transition-colors`。
- G-5：行为不变：选中 / `aria-current` / `aria-expanded` / `data-*`、双击打开、右键菜单、拖放高亮、Diff 打开、分页与错误块全部保持原样。
- G-6：无 REST / WS / 数据库 / 配置 / 依赖变更。

## 3. 非目标

- NG-1：不抽取共享的「导航行」组件或工具类，不改 `ProjectSidebar` 自身的类名。
- NG-2：不改行高、字号、图标、缩进、ref 胶囊与元数据排版。
- NG-3：不改「更改」分段的暂存 / 放弃按钮与危险色语义。

## 4. 验收场景

```gherkin
Given 文件树里有未选中的文件与目录
When 鼠标悬停一行
Then 该行出现与左侧项目 / 会话相同的极淡底色，文字变为 ink，且不再是 accent-soft

Given 文件树里点击一个文件
Then 该行显示 accent-soft 底色、font-medium 与 ink 文字，没有 accent 文字色
And 点击另一行后前一行的选中样式消失

Given Git 历史列表
When 悬停提交行
Then 使用与侧栏一致的 hover 底色
When 展开一个提交
Then 该行使用 accent-soft 底色且标题加粗，左侧没有强调竖条
And 展开的文件行 hover 与侧栏一致，点击仍打开该提交的 Diff
```

## 5. 接口与数据

无接口变化。改动文件：

- `apps/web/src/components/sections/FileTreePanel.tsx`
- `apps/web/src/components/sections/DemoFileTreePanel.tsx`
- `apps/web/src/features/git/GitHistoryList.tsx`

## 6. 安全与权限

纯前端样式，不新增授权面、不改变文件读写与 Git 只读链路。

## 7. 失败与边界

| 情况 | 行为 |
|---|---|
| 行被禁用（文件行未接线 `onOpenFile`） | 保持禁用态，`disabled:hover:bg-transparent` 不出现 hover 底色 |
| 拖放目标目录 | `ring-accent/60` 高亮保留，与 hover 底色共存 |
| 暗色主题 | hover 使用 `dark:hover:bg-white/[.05]`，与侧栏一致 |
| 触摸设备 | 无 hover，点击后即为选中态 |

## 8. 测试计划

- 组件：`FileTreePanel.test.tsx` 断言未选中行使用导航 hover 类、选中行为 `bg-accent-soft` + `font-medium` 且无 `text-accent`；`GitHistoryList.test.tsx` 断言提交行 hover / 展开类与竖条移除、展开文件行使用同一 hover 类。
- 门禁：改动文件 `biome check`、`@larness/web` typecheck、`pnpm check`、`pnpm build`。
