# 实施计划：文件树拖拽移动文件与目录

> 对应 spec：`spec.md`。本文件只讲“怎么做”，不改变需求。

## 1. 技术方案

移动本身已经存在：`FileTreePanel` 的 `submit` 在 `edit.action === "move"` 分支里读取文件内容版本、检查草稿、构造 `FileAction`、调用 `applyFileAction`，成功后迁移 Tab / 草稿、重映射目录展开状态并定位结果。拖放**不新增接口**，只把这段逻辑抽成一个 `moveEntry(source, destination)`，由右键对话框与拖拽共用。

拖拽用**原生指针事件 + 事件委托**，不用 HTML5 `draggable`：

- 行是 `<button>`，Safari（macOS 主范围）对 button 发起原生拖拽行为不一致，且原生拖拽期间指针坐标不稳定；
- 复用项目列表排序已验证的形态：4px 阈值、拖动中 `user-select: none`、松手抑制一次 click；
- 委托挂在 `<fieldset>` 上，`Directory` 递归组件不必逐行注入指针回调，只需把来源 / 落点两个字符串用于样式。

落点判定用纯函数 `dragTargets.ts`：

```text
dropDestination(source, targetRow | null):
  targetRow 为目录行 → targetRow.path
  targetRow 为文件行 → parentPath(targetRow.path)
  targetRow 为 null（树内空白）→ "."
  再排除：等于来源父目录；来源是目录且落点为自身或其后代
```

指针命中的行从 `pointermove` 的 `event.target` 用 `closest("[data-file-path]")` 读取，配合 `panel.contains` 判断是否仍在文件面板内；不依赖 `elementFromPoint`（happy-dom 无布局，且真实浏览器里 `pointermove` 的 target 就是指针下的元素）。不使用 `setPointerCapture`，这样松手时 click 落在公共祖先而不是来源行。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 指针事件 + 事件委托（本方案） | 与项目列表排序同源；可测；不依赖布局 API | 需要自行处理 click 抑制与自动滚动 | **采用** |
| HTML5 `draggable` + `dragstart/drop` | 天然支持跨区域、拖影 | button 上行为不一致；Safari 兼容差；测试需要 DataTransfer | 否决 |
| 引入 dnd-kit 等库 | 功能完整 | 新依赖、体积与样式体系不一致，需求只有“拖进文件夹” | 否决 |
| 新开 `POST /api/files/move` 专用接口 | 语义直白 | 与现有动作重复，破坏幂等 / 锁 / 审计复用 | 否决 |
| 拖拽即“同级排序” | 用户也可排序 | 用户明确要的是拖进文件夹；排序是另一笔需求 | 否决 |

## 3. 目录与文件变更

```text
新增：
  specs/141-file-tree-drag-move/spec.md / plan.md / tasks.md
  apps/web/src/features/files/dragTargets.ts          # 纯落点判定
  apps/web/src/features/files/dragTargets.test.ts     # 落点单测
  apps/web/src/features/files/useFileDragMove.ts      # 指针拖拽状态机

修改：
  apps/web/src/components/sections/FileTreePanel.tsx      # moveEntry 抽取、行属性、落点环、接线
  apps/web/src/components/sections/FileTreePanel.test.tsx # 拖拽用例 + 既有移动用例
  specs/README.md / specs/ROADMAP.md / STATUS.md          # 切片登记与收口
```

不改：REST / 共享 schema / 数据库 / 事件 / 配置 / Demo 文件树 / `@larness/ui`。

## 4. 实施步骤

1. 先写失败测试：
   - `dragTargets.test.ts`：文件 / 目录 × 目录行 / 文件行 / 空白 / 当前父目录 / 自身 / 后代；
   - `FileTreePanel.test.tsx`：文件拖到目录行、文件拖到文件行、目录拖到目录行、拖回父目录无请求且不切换展开、悬停 600ms 自动展开、Esc 与面板外松开取消。
   - 确认失败原因是「模块不存在 / 行无法拖动」，不是 fixture 写错。
2. 实现 `dragTargets.ts` 与 `useFileDragMove.ts`（阈值、落点、悬停展开、边缘滚动、Esc、click 抑制、`user-select` 还原）。
3. 抽取 `moveEntry`，把 `submit` 的 move 分支改为调用它；右键对话框行为不变。
4. 行上补 `data-entry-version`、来源态与落点环；`Directory` 增加两个展示属性。
5. 定向测试 → `pnpm check` → `pnpm build`；把结果写入 `tasks.md` 验收记录。
6. 更新 `specs/README.md`、`ROADMAP.md`、`STATUS.md` 与本切片状态后提交。

## 5. 风险与回滚

- **误拖**：4px 阈值 + 松手抑制 click；拖拽不改变选中、不打开文件。
- **整树重渲染**：落点状态只在目标变化时更新，与项目排序同款；行数多时仍可接受。
- **自动滚动**：只在指针位于面板上下 24px 内滚动；离开面板立即停止并取消落点。
- **两条移动规则漂移**：对话框与拖拽共用 `moveEntry`；单测同时覆盖两者。
- **回滚**：删除 hook、行属性与落点环，`submit` 恢复内联移动分支即可；无数据迁移、无契约变更。

## 6. 未决事项

- 是否支持同级自由排序与拖拽到已打开 Tab：本切片不做，见 spec 非目标。
- 触点 / 触屏长按拖动：本切片只面向鼠标与触控板指针。
