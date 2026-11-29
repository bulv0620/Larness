# 计划：展开提交时泳道线连续

> 对应 [spec](spec.md)。顺序：组件红线 → 轨道组件 → 列表接入 → E2E 几何断言 → 契约。

## 1. 技术方案

### 1.1 轨道列

布局函数已经给出每行的三个集合：

- `incoming`：从上方进入本行、在本行圆点结束的列；
- `outgoing`：从圆点向下开始的列；
- `through`：整行贯穿、上下都活跃的列。

展开区位于本行**下方**，所以延续的列恰好是 `through ∪ outgoing`：

```ts
const columns = [...new Set([...row.through, ...row.outgoing])].sort((a, b) => a - b);
```

不需要重新推演列状态，也不会与图单元格的列号产生第二套真相。

### 1.2 渲染

```tsx
// GitGraphCell.tsx 追加
export function GitGraphRail({ row, lanes }: { row: GitGraphRow; lanes: number }) {
  if (lanes <= 0) return null;
  const columns = [...new Set([...row.through, ...row.outgoing])].sort((a, b) => a - b);
  return (
    <span
      aria-hidden="true"
      data-testid="git-graph-rail"
      data-lanes={lanes}
      data-columns={columns.join(",")}
      // 6px = the commit row's px-1.5, so the columns line up with the graph cell.
      className="pointer-events-none absolute inset-y-0 left-1.5 shrink-0"
      style={{ width: lanes * LANE_WIDTH }}
    >
      {columns.length ? (
        <svg viewBox={`0 0 ${lanes * LANE_WIDTH} 100`} preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full" aria-hidden="true" focusable="false">
          {columns.map((lane) => (
            <path key={lane} d={`M ${center(lane)} 0 L ${center(lane)} 100`}
              className={laneColorClass(lane)} {...STROKE} />
          ))}
        </svg>
      ) : null}
    </span>
  );
}
```

- 绝对定位：轨道不参与 flex / 文档流，宽度与高度都不影响文件列表，避免再次出现「装饰层撑高内容」。
- 没有列时仍渲染外层 `span`（宽度相同），只是不含 `<svg>`；这样轨道在两种情况下都有稳定的 DOM 与位置。
- `left-1.5` 与提交按钮的 `px-1.5` 同值，列中心因此与图单元格一致。

### 1.3 列表接入

```tsx
{open ? (
  <div className="relative">
    {graphRow ? <GitGraphRail row={graphRow} lanes={graph.lanes} /> : null}
    <CommitFiles projectId={projectId} hash={item.hash} indent={indent} onOpenFile={onOpenFile} />
  </div>
) : null}
```

- 展开区只是变成 `relative` 定位上下文，内边距与 `indent` 全部不变：117 的文件行对齐关系与既有断言原样保留。
- 轨道覆盖的区域正好是文件行的左内边距（`lanes × 10 + 30` ≥ 50px），不会压住文本；`pointer-events-none` 保证不影响点击。
- 容器无纵向 padding / margin，轨道自然与上一行、下一行相接。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 展开区左侧绝对定位画垂直线（选定） | 文件行拿到完整宽度；不改布局与缩进；列与行完全一致 | 绝对定位层需要定位上下文 | 采用 |
| 展开区改成 flex 行，轨道占一列 | 轨道参与布局、无需定位 | 文件行会二次缩进，必须重算 `indent`，改动面更大 | 不用 |
| 展开内容做成行内浮层（absolute） | 不打断线 | 需要滚动容器、遮挡后续提交，键盘焦点顺序与列表脱节 | 不用 |
| 展开内容整体右移到图列之外 | 简单 | 340px 侧栏里再让出 60–100px，路径几乎不可读 | 不用 |
| 只在展开区顶部画一个短接头 | 改动最小 | 断口仍在，等于没解决 | 不用 |

## 3. 涉及文件

```text
apps/web/src/features/git/GitGraphCell.tsx        # GitGraphRail + 共享描边常量
apps/web/src/features/git/GitHistoryList.tsx      # 展开区容器与固定 indent
apps/web/src/features/git/GitHistoryList.test.tsx # 三项组件断言
e2e-auth/git.spec.ts                              # 轨道列与几何断言
docs/contracts/m2-resources.md                    # 展开区泳道行为改写
docs/known-limitations.md                         # 删除「展开处断线」，保留其余边界
specs/116-git-lane-graph/spec.md                  # 注明展开区行为由 118 取代
```

## 4. 实施步骤

1. **EL-1（红测试）**：组件断言轨道存在、列集合正确、根提交占位无线、收起后移除；E2E 断言轨道 2 条线与同列几何。先确认三处失败。
2. **EL-2（轨道组件）**：实现 `GitGraphRail`，抽出共享描边常量。
3. **EL-3（列表接入）**：展开区改为 flex 容器，`indent` 固定为 `SUBJECT_OFFSET`；跑定向组件测试。
4. **EL-4（验证与契约）**：认证 E2E 定向复跑，`pnpm check` / `pnpm build` / `pnpm test:e2e`；同步三份契约与 ROADMAP / STATUS。

## 5. 迁移与回滚

无迁移。回滚删除轨道组件与展开区包裹即可。

## 6. 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R-1 | 轨道与提交行相差 1px 内边距，列看起来错位 | 视觉瑕疵 | 容器 `pl-1.5` 与按钮 `px-1.5` 同值，E2E 断言横坐标差 < 1.5px |
| R-2 | SVG 再次因父级高度不确定撑高展开区 | 文件列表被拉长 | `absolute inset-0`，与 117 的修复同策略 |
| R-3 | 文件行二次缩进 | 路径可用宽度变小 | `indent` 固定为 `SUBJECT_OFFSET`，由组件测试断言 |
| R-4 | 展开多个提交时状态串扰 | 线列错乱 | 轨道只读本行数据，无共享状态 |
| R-5 | 文档与 116 的旧结论冲突 | 契约自相矛盾 | 在 116 spec 与 Q-103 标注由 118 取代 |
