---
id: 117-history-row-layout
title: 历史列表行布局：去掉异常行高与 ref 干扰
milestone: 发布后
status: done
depends_on: [116-git-lane-graph]
owners: [human]
created: 2026-11-28
updated: 2026-11-28
---

# 117 历史列表行布局：去掉异常行高与 ref 干扰

> 状态：`done`（2026-11-28）。116 交付后用户附截图反馈「UI 存在明显的问题」，表现为行高约 100px、泳道点落在文字下方、ref 胶囊挤掉提交标题。本切片只改前端渲染，不新增接口、不动数据；验收记录见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

116 的泳道图在真实浏览器里把每一行撑到约 100px（截图 1），圆点落在标题下方约 30px 处，列线变成贯穿空白的孤立长线。原因不是布局算法，而是 `GitGraphCell` 的 SVG 尺寸：

```tsx
<span className="relative ... self-stretch" style={{ width: 10 }}>
  <svg viewBox="0 0 10 100" preserveAspectRatio="none" className="h-full w-full" />
```

父级 `span` 的高度是 `auto`，`h-full`（`height: 100%`）对 auto 高度父级不生效，于是 SVG 退回**由 `viewBox` 推导的固有宽高比**：宽 10、高 100，得到 10×100 的固有高度，再由 `items-stretch` 把整行撑到 100px。圆点 `top-1/2` 随之落到这 100px 的中点。

同批暴露的第二个问题是信息层级：一行里 `subject`、合并徽标与最多 4 个 ref 胶囊争抢 340px，`origin/HEAD` 这类纯别名也占一个胶囊，导致标题只剩「feat(web): draw a lane graph…」。展开后的文件行从 `pl-7`（28px）起排，与标题的 40px 起点不对齐。

## 2. 目标

- G-1：历史行恢复为紧凑两行（Chromium 实测 41.7px），泳道圆点垂直居中于本行，相邻行列线相接。
- G-2：提交标题优先获得剩余宽度；ref 胶囊不再挤掉标题。
- G-3：过滤 `<remote>/HEAD` 这类符号别名，ref 最多显示 2 个，其余折叠为 `+N` 并可通过 `title` 查看全部。
- G-4：合并标记移到第二行，不再与标题争宽；文本「合并」保留（既有 E2E 依赖）。
- G-5：展开的文件行与标题左对齐，状态列与路径列间距稳定。
- G-6：行距取消 `space-y` 间隙，泳道线在行间连续。
- G-7：几何行为由真实浏览器断言守住，避免再次出现「单测全绿、界面撑高」。

## 3. 非目标

- NG-1：不改 `layoutGitGraph` 的列分配语义，不改 `--topo-order` 与后端接口。
- NG-2：不新增虚拟滚动、不引入依赖。
- NG-3：不做泳道图的交互（点线过滤分支、悬停高亮祖先）、不做 minimap。
- NG-4：不新增窗口类型、不改持久化版本。
- NG-5：不改文件列表的数据与打开修订 Diff 的行为。

## 4. 用户故事

- 作为查看历史的用户，我希望一屏能看见十来个提交，而不是三四个。
- 作为在窄侧栏里阅读的用户，我希望标题完整可读，分支信息不抢位置。
- 作为维护者，我希望这类「只在真实布局里出现」的缺陷被 E2E 断言挡住。

## 5. 验收场景

### A1 行高紧凑

```gherkin
Given 历史列表已加载
When 测量任一提交行
Then 行高不超过 48px
And 泳道单元格高度与行高一致
And 圆点垂直中心与行中心相差不超过 1.5px
```

### A2 泳道线连续

```gherkin
Given 相邻两行都有泳道
Then 上一行的底边与下一行的顶边相接（差值 < 1px）
```

### A3 ref 过滤与折叠

```gherkin
Given 某提交的 refs 为 ["HEAD -> main", "origin/HEAD", "origin/main", "tag: v1"]
Then 渲染的胶囊不包含 "origin/HEAD"
And 最多 2 个胶囊
And 其余以 "+N" 呈现，title 列出被折叠的 ref
```

### A4 标题优先

```gherkin
Given 一行有 2 个 ref 与一个合并标记
Then 标题元素带 truncate 且占据剩余宽度
And 合并标记在第二行
```

### A5 文件行对齐

```gherkin
Given 展开一个提交
Then 文件按钮的 padding-left 等于泳道宽度 + 箭头区宽度
And 状态列与路径列不重叠
```

### A6 既有能力不回退

```gherkin
Given 历史列表
Then 折叠 / 展开、懒加载、加载更多、失败重试、点击文件开修订 Diff 的行为与 116 一致
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | `GitGraphCell` 的 SVG 绝对定位（`absolute inset-0`），不得向 flex 行贡献固有高度。 |
| R-2 | MUST | 行按钮使用 `items-stretch` 且不再有行间 gap；泳道单元格 `-my-*` 抵消行内边距，保证列线相接。 |
| R-3 | MUST | 新增纯函数 `visibleHistoryRefs(refs, max)`：丢弃 `<remote>/HEAD`、去重，`HEAD -> …` 排在最前，返回 `{ shown, hidden }`。 |
| R-4 | MUST | 胶囊最多 2 个，每个最宽 72px；超出时显示 `+N`，`title` 为全部被折叠的 ref，并用 `sr-only` 文本说明折叠数量。 |
| R-5 | MUST | 第二行依次为 `shortHash`、作者、合并标记；相对时间用 `ml-auto` 靠右，作者先被截断。 |
| R-6 | MUST | 文件行缩进 = 泳道宽度 + 箭头区，由 `GitHistoryList` 计算后传入，不使用魔法 class。 |
| R-7 | MUST | 泳道图保持 `aria-hidden`，不进入可访问名，不新增 Tab 停靠点。 |
| R-8 | MUST | 不新增依赖、不改 REST / 数据库 / 持久化版本。 |

> 119（2026-11-29）取代 R-4 / R-5 的行内规则：ref 默认只显示 1 个（最宽 88px），合并标记改为标题前的 10px 图标，不再保留文字「合并」，元信息行改为 `shortHash · 作者 · 时间`，文件行偏移改为 24px。见 [119 spec](../119-history-row-density/spec.md)。

## 7. 接口与数据变更

无。纯前端渲染改动，`GET /git/log` 返回的 `refs` 字段语义不变。

## 8. 安全与权限

无新增输入面。ref / subject / author 仍是不可信文本，只作纯文本渲染，`title` 也只拼接纯文本；渲染前不做 HTML 注入。

## 9. 失败与边界

| 情形 | 期望 |
|---|---|
| refs 为空 | 只渲染标题，无胶囊、无 `+N` |
| refs 全是 `<remote>/HEAD` | 过滤后为空，不显示胶囊 |
| refs 超过 2 个 | 显示前 2 个 + `+N` |
| 泳道列数为 0（空列表） | 不渲染图 |
| 合并提交 | 第二行显示「合并」，标题不与徽标争宽 |
| 窄侧栏（280px） | 标题截断、胶囊仍最多 2 个、时间靠右 |

## 10. 测试计划

- **单测**：`historyRefs.test.ts` 7 项，覆盖过滤、排序、去重、折叠、空输入。
- **组件**：`GitHistoryList.test.tsx` 增加 ref 过滤 / 折叠断言、合并标记位置、文件行缩进；既有 6 项用例保持通过。
- **E2E（认证）**：`git.spec.ts` 历史用例增加行高 < 48px、圆点居中、相邻行相接的断言；当前实现会先失败。
- **门禁**：`pnpm check`、`pnpm build`、`pnpm test:e2e`；认证 E2E 用非默认端口定向复跑。

## 11. 迁移与回滚

无迁移。回滚恢复 116 的渲染即回到行高异常状态，数据层无残留。

## 12. 开放问题

| 编号 | 问题 | 决策 |
|---|---|---|
| Q-104 | 截图里「行高异常 + 圆点错位」是否单开切片 | 单开 117 修复，不重写 116 的布局算法；116 的算法与单测保留 |
