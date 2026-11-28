---
id: 114-git-resource-tabs
title: Git 资源区扁平分段：文件 / 更改 / 历史
milestone: 发布后
status: done
depends_on: [113-git-history]
owners: [human]
created: 2026-11-28
updated: 2026-11-28
---

# 114 Git 资源区扁平分段：文件 / 更改 / 历史

> 状态：`ready`。2026-11-28 用户指出「上面一个 tab，内部又一个 tab，很奇怪」，在四个方案中选择 A：把资源区扁平成「文件 / 更改 / 历史」三项。本切片只改前端信息架构与呈现，不改服务端、不改数据。

## 1. 背景与问题

113 把历史做成 Git 面板内的第二层分段，实际呈现是：

```text
[ 文件 | Git ]          ← Tabs：role=tablist，方向键可切换
[ 更改 | 历史 ]        ← fieldset + aria-pressed 按钮，同样全宽胶囊
提交信息 …
```

两行控件视觉语汇相同、间距只有 6px，但层级和交互语义完全不同：外层是真正的 Tabs（有 tab / tabpanel 语义与键盘行为），内层是普通按钮。用户读到的不是「文件 vs Git」，而是同一个控件画了两遍。340px 侧栏里两行控件还吃掉约 64px 高度。

## 2. 目标

- G-1：资源区只有一层 Tabs，共三项：**文件 / 更改 / 历史**；`resourceTab` 取值 `"files" | "changes" | "history"`。
- G-2：「更改」= 113 之前的 Git 面板（提交框、暂存 / 未暂存树、分支管理、pull / push、放弃确认），不再含内层分段。
- G-3：「历史」= 113 的提交列表、展开文件列表、点文件打开修订 Diff；不再含内层分段。
- G-4：三个面板保持挂载，切换只改可见性；提交草稿、历史展开状态、文件树展开状态跨 Tab 保留。
- G-5：Git 状态查询在两个面板间共享同一 query key，只有当前激活的分段拥有 3s 轮询；历史列表只在历史分段激活时读取。
- G-6：视觉上是三项等宽、单行、图标 + 文字的 Tabs，与现有 `@larness/ui` `Tabs` 一致。

## 3. 非目标

- NG-1：不改任何服务端路由、Zod schema、数据库或快照 / 锁语义。
- NG-2：不改历史列表、文件列表、修订 Diff 的数据形状与行为（113 已验收）。
- NG-3：不新增窗口类型；Diff 仍在窗口层打开。
- NG-4：不做泳道图、incoming / outgoing、任意两提交比较、blame、本地历史。
- NG-5：不改变 340px 默认资源栏宽度，也不改左侧导航。
- NG-6：不为 `resourceTab` 增加持久化或迁移（它本来就不在 `larness.nav.v1` 的 partialize 中）。

## 4. 用户故事

- 作为使用 Git 的用户，我希望「文件 / 更改 / 历史」在同一层里切换，不用先理解两层控件。
- 作为正在写提交信息的用户，我希望切到历史看一眼再切回来，草稿还在。
- 作为维护者，我希望 Tab 语义、键盘行为与现有资源区一致，不引入第二套控件。

## 5. 验收场景

### A1 三个同级分段

```gherkin
Given 已打开一个项目
When 查看右侧资源区顶部
Then 只有一个 tablist
And 依次是「文件」「更改」「历史」
And 默认选中「文件」
```

### A2 切换面板

```gherkin
Given 资源区有三个分段
When 点击「更改」
Then 「更改」aria-selected=true
And #resource-changes 可见
And #resource-files 与 #resource-history 存在但不可见
When 点击「历史」
Then #resource-history 可见，其余不可见
```

### A3 键盘切换

```gherkin
Given 焦点在「文件」分段
When 按方向键 / 空格
Then 选中项与可见面板同步变化，行为与现有资源 Tabs 一致
```

### A4 草稿跨分段保留

```gherkin
Given 在「更改」输入了未提交的提交信息
When 切到「历史」再切回「更改」
Then 输入框仍是原来的内容
And 历史中已展开的提交仍保持展开
```

### A5 按需读取

```gherkin
Given 停在「文件」或「更改」分段
Then 不请求 /git/log
When 切到「历史」
Then 才请求 /git/log
And 非激活分段不产生 3s 状态轮询
```

### A6 无仓库与不可用

```gherkin
Given 项目不是 Git 仓库
When 打开「历史」
Then 显示「暂无 Git 仓库」
And 不请求 /git/log
Given Git 不可用
When 打开「历史」
Then 显示「Git 暂不可用」，不显示历史读取错误
```

### A7 历史行为不回退

```gherkin
Given 在「历史」展开一个合并提交
When 点开某个文件
Then 打开带 @ <shortHash> 的修订 Diff
And 与「更改」中的工作区 Diff 各自成 Tab（113 A9 / A10 不变）
```

### A8 Demo 模式

```gherkin
Given VITE_USE_MOCKS=1
Then 顶部同样是三个分段
And 「历史」显示「示例模式不提供提交历史」，不发请求
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 资源区只有一个 `tablist`，三项文案为「文件」「更改」「历史」，面板 id 分别是 `resource-files` / `resource-changes` / `resource-history`。 |
| R-2 | MUST | 分段切换沿用 `@larness/ui` `Tabs`：`aria-selected`、`tab` / `tabpanel` 关联与键盘行为与当前资源区一致。 |
| R-3 | MUST | 三个面板同时挂载，用 `hidden` 控制可见性；不卸载即不丢内部状态。 |
| R-4 | MUST | 「更改」面板保留原有全部能力：提交、暂存 / 取消暂存、放弃、分支管理、pull / push、刷新、错误提示。 |
| R-5 | MUST | 「历史」面板保留 113 的列表、加载更多、展开文件、打开修订 Diff、失败重试。 |
| R-6 | MUST | Git 状态使用同一 query key；任一时刻只有激活分段带 3s `refetchInterval`，另一分段为 `false`。 |
| R-7 | MUST | `/git/log` 仅在历史分段激活且存在 HEAD 时请求；切走后不继续翻页。 |
| R-8 | MUST | 提交、暂存等写操作成功后仍使历史失效并刷新状态（113 行为）。 |
| R-9 | MUST | 非 Git 项目与 Git 不可用时，三个分段都不显示危险色错误块，只给与「更改」一致的空态文案。 |
| R-10 | MUST | Demo 模式显示三项；历史为空态说明，不发任何请求。 |
| R-11 | MUST | 删除 `GitPanel` 组件与其内层分段，不保留兼容导出；资源区不再出现第二套分段控件。 |
| R-12 | MUST | `resourceTab` 类型收敛为三个字面量；不持久化，不加迁移。 |
| R-13 | MUST | 视觉：三项等宽、单行、图标 + 文字，选中态沿用现有 `TabsTrigger`；不新增颜色 / 阴影 token。 |
| R-14 | MUST | 更改分段的计数徽标只反映变更数量（Demo 现有数据），真实模式不新增计数请求。 |

## 7. 接口与数据变更

- **无 REST / WS / 数据库变更。** 服务端与 `@larness/shared` 不动。
- 前端状态：`navigationStore.resourceTab` 由 `"files" | "git"` 改为 `"files" | "changes" | "history"`；不进入 `partialize`，无需版本升级。
- 组件：`GitPanel.tsx` 拆为 `GitChangesPanel.tsx` 与 `GitHistoryPanel.tsx`；共享 `features/git/useGitStatus.ts`。
- DOM 契约：`#resource-git` 退役，改为 `#resource-changes` / `#resource-history`；`data-testid="git-panel"` 保留在更改面板，历史面板新增 `data-testid="git-history-panel"`。

## 8. 安全与权限

- 不新增接口、不新增授权面；所有请求仍走既有会话鉴权与 CSRF。
- 客户端只决定显示哪个只读视图，不决定可访问范围。
- 不引入新依赖。

## 9. 失败与边界

| 情形 | 期望 |
|---|---|
| 状态读取中 | 更改显示「读取 Git 状态…」；历史同样等待状态后再决定空态或列表。 |
| 状态读取失败 | 两分段都显示「Git 暂不可用」，不出现「历史读取失败」。 |
| 无 HEAD（空仓库） | 历史显示「还没有提交」，不请求 `/git/log`。 |
| 历史读取失败 | 只影响历史分段，显示既有「历史读取失败，请重试。」，可重试。 |
| 快速连续切换 | 不产生重复请求风暴；同一 query key 的并发请求由 TanStack Query 去重。 |
| 从历史切回更改 | 草稿、暂存选择、展开状态保持；不重新初始化面板。 |

## 10. 测试计划

- **组件**：`ProjectResourceSidebar.test.tsx` 覆盖 A1～A3（三项、切换、键盘、挂载）。
- **集成**：新增 `apps/web/src/features/git/resourceTabs.test.tsx` 覆盖 A4～A6、R-6 / R-7（草稿保留、按需请求、无仓库空态、轮询唯一）。
- **面板回归**：现有 `gitPanel.test.tsx` 拆成更改 / 历史两组用例，断言不放宽（A7、R-4、R-5）。
- **E2E（Mock）**：`e2e/demo.spec.ts` 改按新 Tab 名与面板 id 断言，覆盖三项与历史空态。
- **E2E（认证）**：`e2e-auth/git.spec.ts` 历史流程改为先点「更改」再点「历史」，回工作区时点「更改」；断言不减。
- **门禁**：`pnpm check`、`pnpm build`、`pnpm test:e2e`；`test:e2e:prod` 仍受 Q-096 影响，不纳入本切片。

## 11. 迁移与回滚

- 无数据库迁移；`resourceTab` 不持久化，刷新后回到「文件」。
- 回滚只需还原前端三个文件与两处 E2E 选择器，不涉及数据。

## 12. 开放问题

无。方案 A 与「文件 / 更改 / 历史」文案已由用户在 2026-11-28 确认；历史入口的旧决策 Q-097 同步改写。
