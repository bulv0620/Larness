# 实施计划：Git 资源区扁平分段

> 对应 spec：`spec.md`。本文件只讲「怎么做」，不改需求。步骤按 [tasks.md](tasks.md) 的 GT-1 → GT-4 推进，一个任务一个提交。

## 1. 技术方案

去掉内层分段，把「更改」「历史」提升为资源区的两个同级分段：

```text
ProjectResourceSidebar
├─ Tabs（唯一 tablist）
│   ├─ files   → #resource-files   → FileTreePanel
│   ├─ changes → #resource-changes → GitChangesPanel
│   └─ history → #resource-history → GitHistoryPanel
```

`GitChangesPanel` 与 `GitHistoryPanel` 是同层兄弟，都保持挂载（`hidden` 控制可见性），因此不需要把草稿或展开状态提升到 store。

### 1.1 状态查询共享

两段都需要 `GET /git/status`：更改要变更集与快照，历史只要 `head` 判断空仓库。抽 `features/git/useGitStatus.ts`：

```ts
useGitStatus(projectId: string | null, active: boolean)
  queryKey: ["git", "status", projectId]
  refetchInterval: active ? 3000 : false
```

- 同一 query key → 同一份缓存与同一个 `queryFn`，切换分段不额外读一次。
- 只有激活分段带轮询，避免两个 observer 各自 3s 轮询导致双倍请求。
- 历史分段用 `status.data.head` 决定是否渲染列表；`head` 为 `null` 时保持「还没有提交」。

### 1.2 历史按需读取

`GitHistoryList` 增加 `active: boolean`，透传为 `useInfiniteQuery` 的 `enabled: head !== null && active`。组件保持挂载，切走再切回时展开状态不丢，但停在文件 / 更改分段时不会请求 `/git/log`。

### 1.3 组件拆分

| 现状 | 目标 |
|---|---|
| `GitPanel.tsx`（`RealGitPanel` / `DemoGitPanel`，含内层 `mode`） | `GitChangesPanel.tsx`（真实 + Demo 更改视图）<br>`GitHistoryPanel.tsx`（真实历史视图 + Demo 空态） |
| `mode === "history"` 分支 | 删除；由资源区 Tab 决定 |
| `status` / `branches` 查询内联 | `useGitStatus` 共享；`branches` 仍留在更改面板 |

`remoteError` / `localError` / `diffId` / `statusTone` 随更改面板迁移；历史面板不复制它们。

### 1.4 侧栏

```tsx
const resources = [
  { id: "files", label: "文件", icon: Files },
  { id: "changes", label: "更改", icon: GitCompare },
  { id: "history", label: "历史", icon: History },
] as const;
```

复用 `Tabs` / `TabsList` / `TabsTrigger`，三个面板用 `role="tabpanel"` + `hidden`，id 与 `aria-labelledby` 与现有命名规则一致。

## 2. 备选方案与取舍

| 方案 | 结论 |
|---|---|
| A 扁平成三项（本切片） | 采用。消灭第二层控件，语义与可访问性最干净。 |
| B 历史开独立窗口 | 历史重度使用或要做泳道图时更合适；本切片不改变窗口层。 |
| C 单滚动区上下叠放 | 提交框随滚动移出视野，两个数据源刷新节奏不同，不做。 |
| D 标题行图标切换 | 仍是模式切换，可发现性差，不做。 |

## 3. 迁移

- 无数据库、无 REST、无布局版本变更。
- `resourceTab` 不在 `larness.nav.v1` 的 `partialize` 中，刷新后回到「文件」，不需要迁移函数。
- 旧 DOM id `#resource-git` 与旧分段按钮一起删除；E2E 选择器在同一提交内更新。

## 4. 风险

| 编号 | 风险 | 处理 |
|---|---|---|
| R-1 | 两个面板各自轮询导致双倍 `/git/status` | `active` 门控 + 集成测试统计请求次数 |
| R-2 | 隐藏面板仍请求 `/git/log` | `enabled` 门控 + 集成测试断言切换前无请求 |
| R-3 | 拆分时遗漏更改面板能力（放弃确认、分支弹层、错误提示） | 现有 `gitPanel.test.tsx` 全量用例迁移，断言不放宽 |
| R-4 | 状态查询失败时历史显示成读取错误 | 历史面板先判 status 的 pending / error，再渲染列表 |
| R-5 | 三项在 340px 下换行或截断 | 等宽 + 图标，文案 2 个汉字；组件测试断言三个 tab 可见 |

## 5. 验证

- `pnpm --filter @larness/web test:file src/components/layout/ProjectResourceSidebar.test.tsx`
- `pnpm --filter @larness/web test:file src/features/git/resourceTabs.test.tsx`
- `pnpm --filter @larness/web test:file src/features/git/gitPanel.test.tsx`
- `pnpm --filter @larness/web typecheck`
- `pnpm check`（整仓门禁）
- `pnpm test:e2e -- demo.spec.ts`（Mock）
- `pnpm build`
- `e2e-auth/git.spec.ts` 在真实 Server 上复跑；`test:e2e:prod` 的既有过期断言（Q-096）不作为本切片门禁。
