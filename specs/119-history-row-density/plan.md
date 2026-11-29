# 计划：历史行信息密度重排

> 对应 [spec](spec.md)。顺序：行内结构重排 → 展开态 → 缩进同步 → 测试与契约。

## 1. 技术方案

### 1.1 ref 名额

`visibleHistoryRefs` 已有 `max` 参数和「HEAD 优先」排序，只需把默认常量从 2 改为 1：

```ts
export const MAX_HISTORY_REFS = 1;
```

- 排序不变：`HEAD -> …` 先占位，其余按 Git 顺序进 `hidden`；
- `+N` 从描边胶囊改为纯文本，减少一处视觉噪声；
- 胶囊最宽 72px → 88px：只剩一个胶囊时，可以多显示几个字符。

### 1.2 行内结构

```text
[图][箭头] [合并图标] 标题……………… [ref] [+N]
            hash · 作者                    时间
```

- 合并图标放进第一行，`shrink-0`，位于标题之前；图标 `aria-hidden`，`title` + `sr-only` 保留语义，因此行按钮的可访问名仍包含「合并提交」。
- 第一行 `text-[11px] text-ink`、`title={subject}`；宽度仍由 `min-w-0 flex-1 truncate` 决定。
- 第二行 `text-[10.5px]`：`shortHash` → `·` → 作者 → `ml-auto` 时间；分隔点 `aria-hidden`，时间 `tabular-nums`。
- 行内 `gap-1.5` → `gap-1`，箭头 12px → 10px，`SUBJECT_OFFSET` 30 → 24。

### 1.3 展开态

```tsx
<button className={`relative flex w-full items-stretch gap-1 rounded px-1.5 text-left ${
  open ? "bg-accent-soft" : "hover:bg-surface-2"
}`}>
  {open ? (
    <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 rounded-full bg-accent" />
  ) : null}
```

- 色条绝对定位在行内左缘，不占宽度；`w-0.5` = 2px。
- 展开态不再叠加 hover 背景，避免两层色叠加后深浅不一致。

### 1.4 缩进

`indent = graph.lanes * LANE_WIDTH + SUBJECT_OFFSET`，`SUBJECT_OFFSET = 24`（6px 内边距 + 4px 间隙 + 10px 箭头 + 4px 间隙）。与标题左边缘一致，`GitGraphRail` 的 `left-1.5` 不受影响。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A 重排行内信息（选定） | 标题宽度接近翻倍；元素从 5 类降到 3 类；不改数据层 | 第二个 ref 需要悬停查看 | 采用 |
| B 按日期分组 + 单行 | 密度最高，接近 GitHub 网页提交列表 | 分组吸顶与逻辑要新增测试；垂直空间反而增加 | 留待观察 |
| C 单行 + 展开详情 | 一屏可看两倍提交 | 默认看不到作者与时间；与「点行展开文件」争用同一点击 | 不用 |
| D 密度开关 | 兼顾偏好 | 两套样式长期维护 | 不用 |
| 保留 2 胶囊但改窄 | 分支可见性更好 | 收益有限，标题仍紧张 | 不用 |

## 3. 涉及文件

```text
apps/web/src/features/git/historyRefs.ts         # MAX_HISTORY_REFS = 1 与注释
apps/web/src/features/git/GitHistoryList.tsx     # 行结构、合并图标、展开态、SUBJECT_OFFSET 24
apps/web/src/features/git/historyRefs.test.ts    # 默认名额与折叠期望
apps/web/src/features/git/GitHistoryList.test.tsx # 组件断言与缩进
e2e-auth/git.spec.ts                             # 合并图标查询
docs/contracts/m2-resources.md                   # 行布局契约改写
docs/known-limitations.md                        # ref 胶囊上限改写
specs/117-history-row-layout/spec.md             # 注明 R-4 / R-5 由 119 取代
```

## 4. 实施步骤

1. **HD-1**：改 `historyRefs` 默认名额与纯函数用例。
2. **HD-2**：重排 `GitHistoryList` 行结构（合并图标、标题提级、元信息、展开态、箭头与偏移）。
3. **HD-3**：同步组件测试与认证 E2E 查询。
4. **HD-4**：`pnpm check` / `pnpm build` / `pnpm test:e2e` / 认证 E2E 定向复跑；同步契约与状态。

## 5. 迁移与回滚

无迁移。回滚 = 恢复 2 胶囊、合并文字与 30px 偏移，数据层无残留。

## 6. 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R-1 | 只剩 1 个胶囊后，第二个分支不可见 | 用户误判当前分支 | `+N` 的 `title` 列出全部，`sr-only` 说明数量；后续可评估方案 B |
| R-2 | 合并图标失去文字后语义变弱 | 读屏或视觉误读 | `title` + `sr-only`，行按钮可访问名保留「合并提交」 |
| R-3 | 字号从 9.5px 提到 10.5px 撑高行 | 一屏可见提交变少 | E2E 断言行高 24–48px；实测仍在区间内 |
| R-4 | 展开态色条与泳道图争用左侧空间 | 视觉重叠 | 色条 `w-0.5` 在 `px-1.5` 内边距内，图单元格从 padding 之后开始 |
| R-5 | 文档仍写「2 个胶囊 / 合并文字」 | 契约自相矛盾 | 同步 m2-resources、known-limitations 与 117 spec |
