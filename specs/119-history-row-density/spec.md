---
id: 119-history-row-density
title: 历史行信息密度重排：单 ref、合并图标与展开态高亮
milestone: 发布后
status: done
depends_on: [117-history-row-layout, 118-expanded-row-lanes]
owners: [human]
created: 2026-11-29
updated: 2026-11-29
---

# 119 历史行信息密度重排：单 ref、合并图标与展开态高亮

> 状态：`done`（2026-11-29）。117 交付后用户反馈历史列表「感觉很拥挤」，讨论方案 A 后由用户拍板试版并直接要求提交。本切片只改前端渲染，不新增接口、不动数据；验收记录见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

117 把行高压回 41.7px 后，横向仍然拥挤。按 340px 侧栏实测的空间预算：

| 环节 | 占用 | 剩余 |
|---|---|---|
| 侧栏默认宽度 | 340 | |
| 面板 `px-2` | −16 | 324 |
| 行按钮 `px-1.5` | −12 | 312 |
| 泳道图 2 列 | −20 | 292 |
| 箭头 + 两道 `gap-1.5` | −24 | **268** |

第一行要同时放下标题、最多 2 个 ref 胶囊（各最宽 72px）、`+N` 与合并徽标：两个胶囊加折叠计数就吃掉约 170px，标题只剩约 96px（11px 字号约 8 个汉字）。第二行把 hash、作者、合并、时间四段同灰度信息平铺，缺少层级。展开行只改变箭头方向，没有选中态，长列表里难以定位当前行。

拥挤的根因不是间距过小，而是第一行塞了五类元素。

## 2. 目标

- G-1：ref 从「最多 2 个胶囊」收紧到「只显示 1 个」，其余收进纯文本 `+N`；标题可用宽度接近翻倍。
- G-2：合并标记从第二行的文字徽标改为标题前的 10px 图标，不再与标题争宽。
- G-3：标题提级到 `text-ink` 并提供 `title`，截断时仍可悬停读全文。
- G-4：第二行只保留 `hash · 作者` 与右对齐时间，字号 9.5px → 10.5px。
- G-5：展开行用 `bg-accent-soft` 与左侧 2px 强调色条标记，不再只靠箭头。
- G-6：文件行缩进随新的箭头与间距同步为 `lanes × 10 + 24`，继续与标题左对齐。
- G-7：泳道图与展开区轨道（116 / 118）的几何、`aria-hidden` 与列语义保持不变。

## 3. 非目标

- NG-1：不做日期分组、不在行内加「今天 / 昨天」吸顶（方案 B 留待观察）。
- NG-2：不做单行紧凑模式或密度开关（方案 C / D）。
- NG-3：不改 `layoutGitGraph`、`GitGraphCell`、`GitGraphRail` 的列分配与渲染。
- NG-4：不改服务端、`/git/log` 字段、排序或分页。
- NG-5：不新增虚拟滚动、不引入依赖、不改持久化版本。
- NG-6：不改变点击行展开 / 收起、点文件开修订 Diff 的交互。

## 4. 用户故事

- 作为在 340px 侧栏里读历史的用户，我希望标题能读完整一句，而不是只剩开头几个字。
- 作为快速扫历史的用户，我希望合并提交一眼可辨，但不要占掉标题的位置。
- 作为反复展开不同提交的用户，我希望当前展开的是哪一行明显可见。

## 5. 验收场景

### A1 单 ref 胶囊

```gherkin
Given 某提交的 refs 为 ["origin/main", "HEAD -> main", "origin/HEAD", "tag: v1"]
When 渲染历史行
Then "HEAD -> main" 渲染为唯一胶囊
And "origin/HEAD" 不出现
And "origin/main" 与 "tag: v1" 折叠为 "+2"
And "+2" 的 title 为 "origin/main, tag: v1"
```

### A2 合并标记前置

```gherkin
Given 一个合并提交
Then 标题之前有一个 10px 合并图标，title 为 "合并提交"
And 元信息行不含"合并"文字
And 非合并提交没有该图标
```

### A3 标题可读

```gherkin
Given 标题被截断
Then 标题元素带 title 属性，值为完整 subject
And 标题使用 text-ink，比元信息的 text-ink-3 更亮
```

### A4 展开态

```gherkin
Given 某行已展开
Then 行按钮带 bg-accent-soft
And 行左缘有 2px 强化色条
And 色条 aria-hidden
```

### A5 文件行对齐

```gherkin
Given 展开一个提交
Then 文件行 padding-left 等于 lanes × 10 + 24
```

### A6 既有能力不回退

```gherkin
Given 历史列表
Then 泳道图列号与边、展开区轨道、懒加载、加载更多、失败重试、点文件开修订 Diff 与 118 一致
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | `MAX_HISTORY_REFS = 1`；`<remote>/HEAD` 不显示；`HEAD -> …` 优先占用唯一名额；其余折叠为 `+N`（无边框、`title` 列出全部、`sr-only` 说明数量）。 |
| R-2 | MUST | 合并标记是 10px `GitMerge` 图标，位于标题之前，`title="合并提交"`、图标 `aria-hidden`、附 `sr-only` 文本；元信息行不再出现合并文字。 |
| R-3 | MUST | 标题 `text-[11px] text-ink` 且带 `title={subject}`；保持 `truncate` 与 `min-w-0 flex-1`。 |
| R-4 | MUST | 元信息行 `text-[10.5px] text-ink-3`，依次为 `shortHash`、分隔点、作者（可截断）、右对齐时间；时间带 `tabular-nums` 与完整时间 `title`。 |
| R-5 | MUST | 展开行使用 `bg-accent-soft`，左缘渲染 2px `bg-accent` 色条（`absolute inset-y-0 left-0`、`aria-hidden`）；收起行用 `hover:bg-surface-2`。 |
| R-6 | MUST | 箭头 10px、行内 `gap-1`；`SUBJECT_OFFSET = 24`，文件行缩进公式为 `lanes × LANE_WIDTH + 24`。 |
| R-7 | MUST | 泳道图与轨道保持 `aria-hidden`、不进入可访问名、不新增 Tab 停靠点；列宽与颜色映射不变。 |
| R-8 | MUST | 不新增依赖、不改 REST / 数据库 / 持久化版本；ref、subject、author 仍按纯文本渲染。 |

## 7. 接口与数据变更

无。`GET /git/log` 返回的 `refs`、`parents`、`subject` 语义不变，全部改动在渲染层。

## 8. 安全与权限

无新增输入面。`title` 只拼接纯文本；ref / subject / author 不做 HTML 注入；无新增日志字段。

## 9. 失败与边界

| 情形 | 期望 |
|---|---|
| refs 为空 | 只有标题与合并图标（若为合并），无胶囊、无 `+N` |
| refs 全是 `<remote>/HEAD` | 过滤后为空，不显示胶囊 |
| refs 只有 1 个 | 直接显示该胶囊，无 `+N` |
| 合并提交且 refs 很多 | 图标 + 标题 + 1 个胶囊 + `+N`，标题仍可截断 |
| 非合并提交 | 无合并图标，标题从行首开始 |
| 展开根提交 | 轨道为空但保留占位，文件行缩进仍按 lanes 计算 |
| 窄侧栏 280px | 标题截断，胶囊最宽 88px，时间仍靠右 |

## 10. 测试计划

- **单测**：`historyRefs.test.ts` 7 项，覆盖默认只给 1 个名额、折叠顺序、去重、空输入与零上限。
- **组件**：`GitHistoryList.test.tsx` 13 项，覆盖单胶囊与 `+N`、合并图标位置与 title、元信息不含合并文字、标题 `title`、缩进 24 与轨道占位。
- **E2E（认证）**：`git.spec.ts` 历史用例改查 `data-testid="commit-merge"` 与其 title，保留行高、圆点居中、相邻行与轨道相接的几何断言。
- **门禁**：`pnpm check`、`pnpm build`、`pnpm test:e2e`；认证 E2E 用非默认端口定向复跑。

## 11. 迁移与回滚

无迁移。回滚恢复 117 的两胶囊布局、合并文字徽标与 30px 偏移即可；数据层无残留。

## 12. 开放问题

| 编号 | 问题 | 决策 |
|---|---|---|
| Q-106 | 拥挤的解法选 A（重排）、B（日期分组）、C（单行）还是 D（密度开关） | 用户 2026-11-29 选定 A 并要求按推荐落地；B 留待真实使用后再评估，C / D 不做 |
