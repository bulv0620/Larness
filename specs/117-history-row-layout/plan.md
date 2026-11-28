# 计划：历史列表行布局

> 对应 [spec](spec.md)。先补真实布局断言与 ref 纯函数测试，再改渲染。

## 1. 技术方案

### 1.1 行高的根因与修法

`<svg viewBox="0 0 10 100" class="h-full w-full">` 在父级高度为 `auto` 时，`height: 100%` 不构成确定高度，SVG 使用 `viewBox` 的固有宽高比得到 10×100 的固有尺寸，`items-stretch` 把行撑到 100px。

```tsx
<span className="relative self-stretch shrink-0" style={{ width }}>
  <svg className="absolute inset-0 h-full w-full" … />
  <span className="absolute top-1/2 …" />
</span>
```

- 绝对定位的 SVG 不参与 flex 行高计算；单元格高度由 `self-stretch` 从文字块取得。
- 圆点本就绝对定位，修好后 `top-1/2` 才是真正的行中心。
- 行按钮本身不再带纵向内边距，两行文本放进内容列的 `py-1.5`，图单元格因此铺满整行，相邻行列线直接相接。首版用 `-my-1.5` 抵消内边距，实测会让相邻单元格相互重叠，已改用这个结构。

### 1.2 ref 展示

新增 `historyRefs.ts`：

```ts
export function visibleHistoryRefs(refs: readonly string[], max = 2) {
  const cleaned = refs.filter((ref) => !/^[^/]+\/HEAD$/.test(ref));
  const ordered = [
    ...cleaned.filter((ref) => ref.startsWith("HEAD -> ")),
    ...cleaned.filter((ref) => !ref.startsWith("HEAD -> ")),
  ];
  return { shown: ordered.slice(0, max), hidden: ordered.slice(max) };
}
```

- `origin/HEAD`、`upstream/HEAD` 是符号别名，与 `origin/main` 重复，直接丢弃。
- `HEAD -> x` 放最前，保证当前分支在 2 个名额内。
- 折叠数量由 `hidden.length` 决定，`title` 列出全部隐藏项。

### 1.3 行内布局

```text
[graph][chevron]  subject ………………  [ref][ref][+N]
                  hash · author · time · 合并
```

- 第一行：`subject` 为 `flex-1 min-w-0 truncate`，胶囊 `shrink-0`。
- 第二行：hash（mono）、作者（`truncate`）、时间（`ml-auto shrink-0`）、合并标记。
- 合并标记从第一行移出，文本保持「合并」，既有 E2E 不受影响。
- 列表去掉 `space-y-0.5`，靠 `py-1.5` 提供间隔。

### 1.4 文件行对齐

`GitHistoryList` 计算 `indent = graph.lanes * LANE_WIDTH + 30`（6px 按钮内边距 + 6px gap + 12px 箭头 + 6px gap），以 `paddingLeft` 传给 `CommitFiles`，替换 `pl-7` / `px-7` 的魔法值。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 给 SVG 写死 `height={rowHeight}` | 直观 | 行高由字体与两行文本决定，写死会裁切或留白 | 不用 |
| 用 canvas 画图 | 无 SVG 尺寸陷阱 | 需要 DPR、主题变化重绘、可访问性更差 | 不用 |
| 绝对定位 SVG（选定） | 零布局贡献，自适应行高 | 无 | 采用 |
| 用 CSS 绘制圆点与线（border + before/after） | 无 SVG | 跨列曲线难表达 | 不用 |

## 3. 涉及文件

```text
apps/web/src/features/git/GitGraphCell.tsx        # SVG 绝对定位
apps/web/src/features/git/GitHistoryList.tsx      # 行布局、ref 胶囊、缩进
apps/web/src/features/git/historyRefs.ts          # 新增纯函数
apps/web/src/features/git/historyRefs.test.ts     # 新增单测
apps/web/src/features/git/GitHistoryList.test.tsx # 组件断言
e2e-auth/git.spec.ts                              # 行高 / 圆点 / 连续性断言
docs/contracts/m2-resources.md                    # 行布局与 ref 折叠
docs/known-limitations.md                         # 泳道宽度不压缩
```

## 4. 实施步骤

1. **HR-1（红测试）**：`historyRefs.test.ts` 先红（模块不存在）；`GitHistoryList.test.tsx` 增加 ref 折叠、合并标记位置、缩进断言；`e2e-auth/git.spec.ts` 增加 `rowBox.height < 48`，当前实现失败。
2. **HR-2（图单元格）**：SVG 绝对定位，`-my-1.5`，复跑 E2E 行高断言转绿。
3. **HR-3（行布局）**：ref 纯函数 + 两行布局 + 文件行缩进。
4. **HR-4（验证与文档）**：`pnpm check`、`pnpm build`、`pnpm test:e2e`、定向认证 E2E，同步契约。

## 5. 迁移与回滚

无迁移。回滚仅涉及上述前端文件。

## 6. 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| P-1 | 绝对定位后单元格高度塌陷为 0 | 图不可见 | 组件测试断言图节点存在；E2E 断言单元格高度等于行高 |
| P-2 | 两行文本在小字号下仍超过 48px | 行高断言过紧 | 阈值取 48px（实测约 38px），留有余量 |
| P-3 | 折叠 `+N` 让用户误以为没有 ref | 可发现性下降 | `title` 与 `aria-label` 列出全部；`HEAD -> …` 优先展示 |
| P-4 | 去掉 `space-y` 后悬停背景连成一片 | 视觉上难分辨相邻行 | 行间仍由 `py-1.5` 留白，悬停圆角 `rounded` 区分 |
| P-5 | 泳道列数很多时图占满侧栏 | 标题不可读 | 本切片不压缩；记入 `known-limitations`，列数 ≥6 时另开切片 |
