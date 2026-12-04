---
id: 139-footer-cards
title: 底部传输与 Git 工具栏改为进度环卡片
milestone: 发布后
status: done
depends_on: [132, 138]
owners: [human]
created: 2026-12-04
updated: 2026-12-04
---

# 139 底部传输与 Git 工具栏改为进度环卡片

> 状态：`done`（2026-12-04）。用户按真实使用反馈：「文件底部的传输信息和git更改底部的信息改成一个圆角的card置于底部，现在感觉有点丑」，随后在四套候选（进度环 / 双行 / 胶囊 / 素条）中选定「进度环 + 当前文件」。本切片只改两个底部区域的外观与信息组织，不改行为、接口与数据。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

文件分段与「更改」分段的底部各有一条装饰条，观感与其它区域不统一：

- 传输摘要（`TransferStatusBar`）是通栏按钮 + `border-t` 顶部细线，贴着面板底边，和上面的文件树没有层次区分。
- Git 工具栏是通栏 `border-t`，分支、`↓n ↑n`、拉取 / 推送 / 刷新平铺在一行，字号 9–10.5px，视觉上像调试信息而不是操作区。
- 两者高度、留白、边框各自不同，切「文件 / 更改」时分段底边会跳。

## 2. 目标

- G-1：两个底栏改为同一套圆角卡片外壳：`rounded-xl` + `border border-line` + `bg-surface/90` + `backdrop-blur-xl` + `shadow-[var(--shadow-card)]`，`min-h-11`（44px），左右与底部留白各 12px。
- G-2：传输卡片采用「进度环 + 当前文件」：左侧 20px 的 SVG 进度环（按已传字节计算总体百分比，刚开始时给最小 6% 可见弧），中间两行——当前运行文件名（无运行记录时为「队列已空闲」）与「共 n 项 · ↑a ↓b」（有失败 / 冲突时追加危险色徽标），右侧 hover 时右移的 `ChevronRight`。
- G-3：Git 工具栏沿用同一外壳：左侧 `accent-soft` 圆底分支图标，中间两行分支名 / 上游，右侧同步胶囊与拉取、推送、刷新按钮；分组之间用 1px 竖线分隔。
- G-4：两者共用 `min-h-11` 与 12px 留白，切「文件 / 更改」时分段底边不跳动。
- G-5：行为不变：点击传输卡片仍打开传输窗口，`aria-label` / `data-testid` / 计数口径（总数含已完成、方向计数只含 `queued ∪ running`）、分支按钮 `aria-expanded`、分支管理浮层、拉取 / 推送 / 刷新的 `aria-busy` 与禁用条件全部保持原样。
- G-6：无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。

## 3. 非目标

- NG-1：不改传输窗口内部的列表、进度、冲突与重试交互。
- NG-2：不改 Git 提交框、已暂存 / 更改分组与行内暂存、放弃操作。
- NG-3：不保留方案切换器或候选样式代码；只提交选定的进度环方案。

## 4. 验收场景

```gherkin
Given 有 1 个上传正在传输
When 查看文件分段底部
Then 出现圆角卡片，左侧进度环按已传字节显示弧长
And 卡片第一行是正在传输的文件名，第二行是「共 n 项」与上传 / 下载计数
And 点击卡片打开传输窗口

Given 所有传输都已结束但仍留在记录里
Then 第一行显示「队列已空闲」，进度环转为弱化色

Given 切到「更改」分段
Then Git 工具栏是同一套圆角卡片，底边与文件分段一致
And 分支名 / 上游、同步胶囊与拉取 / 推送 / 刷新都在卡片内
And 拉取、推送的禁用条件与 aria-busy 不变
```

## 5. 接口与数据

无接口变化。改动文件：

- `apps/web/src/features/transfers/TransferWindow.tsx`
- `apps/web/src/components/sections/GitChangesPanel.tsx`
- `apps/web/src/features/transfers/TransferWindow.test.tsx`
- `apps/web/src/features/git/gitChangesPanel.test.tsx`

选型期间的临时开关 `footerVariant.ts` / `FooterVariantSwitcher.tsx` 与本切片一起删除，不进入提交。

## 6. 安全与权限

纯前端样式与信息组织，不新增授权面，不改变文件传输与 Git 操作链路。

## 7. 失败与边界

| 情况 | 行为 |
|---|---|
| 没有传输记录 | 传输卡片不渲染（与既有 `hidden` / 空列表一致） |
| 传输大小未知（流式下载） | 环按已完成记录数占比回落，不显示 `NaN` |
| 文件名过长 | 单行 `truncate`，计数行保留 |
| 有失败 / 冲突记录 | 追加 `danger` 徽标，数字为需要处理的条数 |
| 窄侧栏 | 计数行允许收缩，卡片不换行撑高 |

## 8. 测试计划

- 组件：`TransferWindow.test.tsx` 断言当前文件名、空闲文案与进度环 `data-percent`（按字节加权）；`gitChangesPanel.test.tsx` 断言分支、同步胶囊与远端操作都在同一个 toolbar 内。
- 门禁：改动文件 `biome check`、`@larness/web` typecheck、`pnpm check`、`pnpm build`。
