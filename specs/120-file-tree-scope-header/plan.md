# 计划：文件树工具行作用域标签与毛玻璃圆角

> 对应 [spec](spec.md)。顺序：标签纯函数 → 工具行重构 → Demo 对齐 → 圆角与几何断言 → 契约。

## 1. 技术方案

### 1.1 作用域名称从哪里来

`FileTreePanel` 已经调用 `useSnapshot()` 取会话以计算 `activeWorkspaceScope`，同一份快照就够：

```ts
function scopeLabel(scope: FileScope, sessionId: string, snapshot: GatewaySnapshot) {
  if ("projectId" in scope)
    return snapshot.projects.find((project) => project.id === scope.projectId)?.name ?? "";
  if ("sessionId" in scope)
    return snapshot.sessions.find((session) => session.id === scope.sessionId)?.title ?? "";
  return unassignedWorkspaceLabel(sessionId, snapshot.sessions);
}
```

`label` 由外层 `FileTreePanel` 计算后传给 `RealFileTree`，树的 `key` 仍是 `scopeId(scope)`，切换作用域时选择状态照旧重置。

### 1.2 路径缩短

新增纯函数 `shortenPath(path, limit = 28)`：

```text
长 ≤ limit            → 原样返回
否则从最深层向上拼     → 直到再加一段就超限
拼不出任何父级        → 返回原路径（宁可长，不返回空串）
否则                  → "…/" + 拼出的尾部
```

不做依赖字宽的中文 / emoji 估算：28 是字符数上限，配合 `truncate` 兜底，`title` 始终给完整值。

### 1.3 工具行结构

```text
[ 作用域名 / 选中路径 ……………… ]  [＋文件][＋目录][搜索][全部折叠]
```

```tsx
<div role="toolbar" aria-label="文件操作" data-testid="file-tree-header"
     className="file-tree-toolbar sticky top-0 isolate z-10 -mt-1.5 -mr-1.5 -ml-1.5 mb-1 flex min-h-8 items-center gap-1 px-1.5">
  <span data-testid="file-tree-scope" title={scopeTitle}
        className="min-w-0 flex-1 truncate pl-1.5 text-[10.5px] text-ink-3">…</span>
  <div className="flex shrink-0 items-center gap-0.5">…按钮…</div>
</div>
```

- 外层从 `ml-auto w-fit` 改为铺满；按钮组自己 `shrink-0`，标签 `flex-1 min-w-0`。
- 标签是 `<span>`：不进 Tab 顺序、不响应点击。
- 高度 `min-h-9` → `min-h-8`；滚动容器 `scroll-pt-11` → `scroll-pt-10`。
- 删除「复制相对路径」按钮（`Copy` 图标一并移除），行菜单中的同名动作不变。

### 1.4 毛玻璃圆角

```css
.file-tree-toolbar::before {
  inset: 0 0 -8px;      /* 原 0 0 -8px -12px：左右溢出会被滚动容器裁掉 */
  border-radius: 8px;
  mask-image: linear-gradient(to bottom, black 75%, transparent);
}
```

- 必须同时改 `inset`：只加 `border-radius` 时，左溢出的 12px 被裁掉，左侧仍是直角。
- 原左侧横向渐隐是为右对齐工具行做的；铺满后它会把标签压暗，因此只保留底部渐隐。

### 1.5 Demo 对齐

`DemoFileTreePanel` 增加 `DemoTreeHeader`，复用 `.file-tree-toolbar` 类与同样的 `data-testid`，只显示项目名。原本 Demo 面板完全不同（无工具行），会让两种模式的顶部节奏不一致。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A 动态作用域标签（选定） | 填满空白、补上定位信息、随选中变化 | 标签信息与树有重叠 | 采用 |
| B 静态小节标题 | 最省事 | 与上方「文件」页签重复 | 不用 |
| C 动作收进 `…` 菜单 | 省 36px 垂直空间 | 可发现性下降 | 暂不做 |
| D 内联筛选 | 功能最强 | 需定义筛选语义、复用 `searchFiles`，2–3 天 | 后续切片 |
| 只加圆角不改 `inset` | 改动最小 | 左缘被裁成直角，反而更难看 | 不用 |

## 3. 涉及文件

```text
apps/web/src/features/files/pathLabel.ts            # 新增 shortenPath
apps/web/src/features/files/pathLabel.test.ts       # 6 项纯函数用例
apps/web/src/components/sections/FileTreePanel.tsx  # scopeLabel、工具行结构、删除复制按钮
apps/web/src/components/sections/FileTreePanel.test.tsx # 2 项标签用例、mock 快照补项目
apps/web/src/components/sections/DemoFileTreePanel.tsx  # DemoTreeHeader
apps/web/src/components/layout/ProjectResourceSidebar.tsx # scroll-pt-10
apps/web/src/styles/global.css                      # ::before 圆角、inset、单段 mask
e2e/demo.spec.ts                                    # 标签文本、32px、圆角与 left 断言
docs/contracts/m2-resources.md                      # 工具行契约
```

## 4. 实施步骤

1. **FH-1**：`shortenPath` + 6 项单测。
2. **FH-2**：`scopeLabel` 与工具行重构；组件测试补标签用例并先跑红。
3. **FH-3**：Demo 头部、`scroll-pt-10`、毛玻璃圆角；Demo E2E 加几何与圆角断言（先红）。
4. **FH-4**：契约、Q-107 / Q-108、ROADMAP / README / STATUS；`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 5. 迁移与回滚

无迁移。回滚清单见 spec §11；只涉及前端类名、一个新纯函数与一段 CSS，数据层无残留。

## 6. 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R-1 | 标签与树重复、显得啰嗦 | 视觉噪声 | 未选中才显示作用域名，选中后变成路径，信息随操作变化 |
| R-2 | 路径按字符数缩短，中文 / emoji 宽度不均 | 侧栏极窄时仍可能截断 | `truncate` 兜底 + `title` 完整值；不引入字宽测量 |
| R-3 | 圆角被滚动容器裁切 | 左直角右圆角 | `inset` 左右归零，并把 `left: 0px` 写进 E2E 断言 |
| R-4 | 工具行铺满后遮住更多内容 | 吸顶滚动露出被遮挡的行 | `scroll-pt-10` 与 32px 高度匹配；E2E 保留吸顶位置断言（见 Q-108） |
| R-5 | Demo 与真实模式不一致 | 演示与实际观感不同 | 抽出 `DemoTreeHeader` 复用同一类名与 DOM 钩子 |
