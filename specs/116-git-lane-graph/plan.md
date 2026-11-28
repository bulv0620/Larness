# 计划：Git 历史泳道图

> 对应 [spec](spec.md)。实现顺序：布局纯函数（先红测试）→ 单行渲染 → 接入列表 → E2E 与契约。无服务端改动。

## 1. 技术方案

### 1.1 输入

`/git/log` 每项已有 `hash` 与完整 `parents`，顺序为 `--topo-order`（父提交一定排在子提交之后）。页面 50 条一页，`--skip` 由 git 在完整拓扑序上切片，所以第 2 页是第 1 页的直接续写。这就是画图需要的全部输入。

### 1.2 布局算法

```ts
// apps/web/src/features/git/gitGraph.ts
const lanes: (string | null)[] = []; // lanes[i] = 第 i 列正在等待的提交；null = 空列
const seen = new Set<string>();      // 已经渲染过的提交

for (const commit of commits) {
  const before = lanes.slice();
  let lane = lanes.indexOf(commit.hash);
  if (lane === -1) lane = firstFree(lanes, 0);

  const incoming = before.flatMap((value, index) =>
    value === commit.hash ? [index] : [],
  );

  lanes[lane] = null;
  for (const index of incoming) if (index !== lane) lanes[index] = null;

  const outgoing: number[] = [];
  const first = commit.parents[0];
  if (first !== undefined && !seen.has(first)) {
    lanes[lane] = first;
    outgoing.push(lane);
  }
  for (const parent of new Set(commit.parents.slice(1))) {
    if (parent === first || seen.has(parent)) continue;
    let slot = lanes.indexOf(parent);
    if (slot === -1) slot = firstFree(lanes, lane + 1);
    if (slot === lanes.length) lanes.push(parent);
    else lanes[slot] = parent;
    outgoing.push(slot);
  }

  const through = /* 本行前后都在等待同一提交、且不是圆点列的列 */;
  while (lanes.at(-1) === null) lanes.pop();
  seen.add(commit.hash);
  rows.push({ hash: commit.hash, lane, incoming, outgoing, through });
}
```

关键性质：

- **前缀稳定**：每行只依赖「它之前的提交」与那时的 `lanes` 状态，所以 `layout(c).rows.slice(0, k)` 恒等于 `layout(c.slice(0, k)).rows`。加载更多不会重排已渲染行，翻页处也不会断线。
- **列复用**：释放的列可以被后续分支取用（`firstFree`），宽度由同时活跃的分支数决定。同一时刻并行的分支数量一般是个位数，不会因为仓库历史里有几百个已合并分支而变宽。
- **不左移**：释放列后不压缩其他列，否则已有行要整体重排，破坏前缀稳定，也会让跨行曲线出现折角。代价是可能出现短暂的中间空列。
- **不重排 = 颜色稳定**：颜色按列号取模，列号稳定等价于同一条分支颜色稳定。

### 1.3 渲染

```tsx
// apps/web/src/features/git/GitGraphCell.tsx
<span aria-hidden="true" data-testid="git-graph" data-lane={row.lane} data-lanes={lanes}
      className="relative shrink-0 self-stretch" style={{ width: lanes * LANE_WIDTH }}>
  <svg viewBox={`0 0 ${lanes * LANE_WIDTH} 100`} preserveAspectRatio="none" className="h-full w-full">
    {through}   <path d="M x 0 L x 100" />
    {incoming}  <path d="M x 0 C x 50, dot 50, dot 50" />
    {outgoing}  <path d="M dot 50 C dot 50, x 50, x 100" />
  </svg>
  <span className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current"
        style={{ left: x, top: "50%" }} />
</span>
```

- 列宽 10px 固定：`viewBox` 宽度正好等于 CSS 宽度，横向不缩放，只有纵向按行高归一化，因此曲线在行高一致时形状稳定。
- `vector-effect="non-scaling-stroke"` 让描边恒为 1.5px，不随纵向缩放变粗。
- 圆点用 HTML 绝对定位而不是 SVG `<circle>`：纵向缩放会把圆压成椭圆。
- 图与行同高：行是 `items-stretch`，图加 `-my-1` 抵消按钮的 `py-1`，相邻行的线在像素上接得上（`li` 之间没有间距）。
- 颜色取 `text-accent` / `text-warning` / `text-success` / `text-ink-3`，`stroke="currentColor"`、`bg-current`，深浅色主题自动跟随。

### 1.4 接入列表

`GitHistoryList` 在去重后的 `items` 上算一次 `layoutGitGraph(items)`，按 hash 建索引取行数据；图宽用全局 `lanes`，所有行一致，避免文字左右跳动。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 自写布局纯函数（选定） | 无依赖、可单测、前缀稳定、只改前端 | 需要自己处理列复用与 criss-cross | 采用 |
| 服务端 `git log --graph` 解析字符画 | 一眼就是 git 自己的答案 | 字符画要反解成矢量图，`--graph` 与 `--format` 组合会改变列宽与续行；分页时列状态仍要服务端保存 | 不用 |
| 引入 `@gitgraph/*` 或 `d3` | 少写布局 | 新依赖需按 AGENTS §9 审批；库的 DOM 结构与 Tailwind token 不匹配；仍要自己做分页衔接 | 不用 |
| 服务端计算列号并返回 | 前端更薄 | 需要新增字段与分页状态，违背「不改接口」；纯展示逻辑放进服务端没有收益 | 不用 |
| 只在 merge 行画分叉图标 | 最简单 | 看不出分支从哪来、到哪去，等于没做图 | 不做 |

## 3. 涉及文件

```text
apps/web/src/features/git/gitGraph.ts             # 新增：布局纯函数 + 列色
apps/web/src/features/git/gitGraph.test.ts        # 新增：布局用例
apps/web/src/features/git/GitGraphCell.tsx        # 新增：单行 SVG
apps/web/src/features/git/GitHistoryList.tsx      # 接入：算图 + 行内渲染
apps/web/src/features/git/GitHistoryList.test.tsx # 增补可访问性与空态
e2e-auth/git.spec.ts                              # 合并结构断言
docs/contracts/m2-resources.md                    # §21 资源区描述
docs/known-limitations.md                         # 泳道图边界
specs/113-git-history/spec.md                     # 非目标注明由 116 取代
specs/ROADMAP.md / README.md / STATUS.md / docs/open-questions.md
```

## 4. 实施步骤

1. **GG-1（红测试）**：先写 `gitGraph.test.ts`（直线、两分支合并、前缀稳定、列复用、根提交、重复父、非拓扑序、空输入）与 `GitHistoryList.test.tsx` 的图断言，确认全部失败。
2. **GG-2（布局）**：实现 `layoutGitGraph`，跑纯函数用例；不渲染任何 UI，先锁定列号与边。
3. **GG-3（渲染与接入）**：实现 `GitGraphCell`，接进列表行；跑组件用例与既有历史用例，确认可访问名与交互未变。
4. **GG-4（E2E 与文档）**：认证 E2E 增加合并结构断言；同步契约、113 非目标、路线图与状态；`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 5. 迁移与回滚

无迁移。回滚删除两个新文件与 `GitHistoryList` 中两处引用；DOM 只少一个带 `data-testid` 的装饰元素，布局持久化与服务端无影响。

## 6. 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| L-1 | 340px 侧栏里图占宽，subject 变短 | 可读性下降 | 列宽 10px、列数通常 1–3；不设固定占位上限，列多时优先保留结构 |
| L-2 | 展开文件列表处线中断 | 看起来像断线 | 与 gitk 一致；契约注明；展开区不画图，避免把整段文件列表包进 SVG 高度 |
| L-3 | criss-cross 历史出现重复列 | 图变宽或线交叉 | 到达共同提交时合并到最左列（R-3），有专门用例 |
| L-4 | 分页边界处的父提交尚未加载 | 底部悬挂线 | 属预期；加载更多后自动接上，是前缀稳定的直接结果 |
| L-5 | 非拓扑序输入（后端回归 / 手工数据） | 无限延伸的悬空线 | `seen` 集合跳过已渲染父提交（R-8），有专门用例 |
| L-6 | 纵向缩放导致曲线在小行高下发扁 | 视觉不精致 | 行高恒定、`non-scaling-stroke`；曲线端点固定在 0 / 50 / 100，缩放后仍连续 |
| L-7 | 颜色被误读为状态含义 | 用户以为红色分支有问题 | 只取 4 个非危险语义中包含 `danger` 以外的 token（不使用 `danger`），契约注明颜色仅表示列 |
