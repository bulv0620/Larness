# 计划：文件树点击空白取消选中

> 对应 [spec](spec.md)。顺序：空白判定 hook → 真实树接线（测试先行）→ Demo 与 E2E → 契约与状态回填。

## 1. 技术方案

### 1.1 为什么挂在滚动容器上

真实的空白区域分两层：文件面板 `<div class="p-1.5">` 只包住内容，下面是滚动容器 `[data-file-tree-scroll]` 的剩余高度与 8px 内边距。只给面板加 `onClick` 需要额外 `min-h-full`，且点击侧边内边距仍不会命中。把 `click` 监听挂到滚动容器，既覆盖内容下方空白，也覆盖内边距，同时天然限定在「文件」分段：`#resource-changes` / `#resource-history` 是独立容器。

监听用原生 `addEventListener`，因为容器属于外层 `ProjectResourceSidebar`，不在文件树组件的 React 子树内；文件树已有 `tree.current.closest("[data-file-tree-scroll]")` 的同类用法（滚动锚点）。

### 1.2 共享 hook

新增 `apps/web/src/features/files/useDeselectOnBlank.ts`：

```ts
const INTERACTIVE =
  "[data-file-path], [data-testid='file-tree-header'], button, input, textarea, select, form, [role='dialog'], [role='alert'], [role='menu']";

export function useDeselectOnBlank(root, clear) {
  useEffect(() => {
    const container = root.current?.closest("[data-file-tree-scroll]") ?? root.current;
    if (!container) return;
    const onClick = (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest(INTERACTIVE)) return;
      clear();
    };
    container.addEventListener("click", onClick);
    return () => container.removeEventListener("click", onClick);
  }, [root, clear]);
}
```

- `root` 是文件树根节点（真实树用现有 `fieldset` ref，Demo 新增 `div` ref）。
- `clear` 用 `useCallback(() => setSelected(null), [])`，保持 effect 依赖稳定。
- 工具行通过 `data-testid="file-tree-header"` 排除；行本身是 `button`，`[data-file-path]` 是显式兜底。
- `[role='alert']` 排除错误提示；弹窗 / 菜单若被 portal 到 body，本来就不会进入容器监听。

### 1.3 接入点

- `RealFileTree`：`const clearSelection = useCallback(() => setSelected(null), []); useDeselectOnBlank(tree, clearSelection);`
- `DemoFileTreePanel`：新增 `panel` ref 与同样的回调；空项目分支与有文件分支都挂 ref，hook 在任何条件返回前调用。

### 1.4 与现有逻辑的边界

- 行 `onFocus` 仍会把聚焦行设为选中；空白点击不会主动移动焦点，浏览器默认把焦点从行移走。
- 「全部折叠」、删除、reveal、切换 `key` 的选中处理全部保留，不合并、不重构。
- 内联编辑框的 `onBlur` 在空白点击时照常触发；本切片不阻止、不额外取消。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A 滚动容器原生监听（选定） | 覆盖全部空白与内边距；分段天然隔离；真实 / Demo 共用 | 需要 DOM 祖先查询 | 采用 |
| B 面板 `onClick` + `min-h-full` | 纯 React 事件 | 8px 侧边距仍不命中；依赖高度百分比 | 不用 |
| C 全局 document 监听 | 实现最短 | 会把「更改 / 历史」与弹窗点击算进来，需更多排除 | 不用 |
| D `onBlur` 清除 | 无监听 | 键盘导航 / 弹窗聚焦会误清，且无法区分空白 | 不用 |

## 3. 测试顺序

1. `FileTreePanel.test.tsx` 先加用例：选中 → 点工具行仍选中 → 点滚动容器 → 清除。当前实现下第二段失败。
2. 实现 hook 与真实树接线，组件用例转绿。
3. Demo 接线后跑 `demo.spec.ts`（先红：Demo 选中不清除）。
4. `e2e-auth/files.spec.ts` 加真实链路断言，跑 `files.spec.ts`。
5. `pnpm check`、`pnpm build`；回填契约与状态。
