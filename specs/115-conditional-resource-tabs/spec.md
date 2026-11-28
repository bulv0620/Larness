---
id: 115-conditional-resource-tabs
title: 非 Git 项目隐藏资源分区，初始化后自动出现
milestone: 发布后
status: done
depends_on: [114-git-resource-tabs]
owners: [human]
created: 2026-11-28
updated: 2026-11-28
---

# 115 非 Git 项目隐藏资源分区，初始化后自动出现

> 状态：`done`（2026-11-28）。用户提出「项目不是 Git 仓库时直接去掉 tab 切换区，整个就是文件区；初始化成 Git 仓库后再加回来」，并按推荐默认确认 Q-102 的四项边界。本切片新增一个只读探测接口，其余为前端条件渲染；验收记录见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

114 把资源区扁平成「文件 / 更改 / 历史」三项，但三项对**非 Git 项目**没有意义：点进去只有「暂无 Git 仓库」「示例模式不提供提交历史」。340px 侧栏里一行常年点不出内容的 Tab，是纯粹的视觉噪音。

同时，判断「是不是仓库」这件事目前没有廉价信号：

- 项目行的 `git` 来自数据库 `gitDetected`，只在**添加项目**与 **Turn 开始 / 结束**时由服务端重新探测；用户在终端里 `git init` 后，侧栏不会自己知道。
- `GET /git/status` 能间接判断（非仓库返回 `GIT_UNAVAILABLE`），但它要跑 `git status --untracked-files=all`，大仓库等于每次轮询都扫索引；而且与「没装 Git」「仓库损坏」共用同一个错误码，无法区分。
- 114 之后侧栏停在「文件」时**完全不发 Git 请求**，所以连间接信号也没有。

## 2. 目标

- G-1：项目不是 Git 仓库时，资源区**不渲染** `tablist`，文件面板直接占据整个资源区。
- G-2：项目是 Git 仓库时，行为与 114 完全一致（三项、共享状态查询、按需读取）。
- G-3：仓库出现后（`git init`、克隆、切到别的项目再切回、页面重新聚焦）无需刷新页面即可恢复三项。
- G-4：仓库消失时（删掉 `.git`）三项自动收起，当前若停在「更改」或「历史」则回落到「文件」。
- G-5：判断本身廉价且只读：一次 `git rev-parse --show-prefix`，不扫索引、不取写锁、不写数据库、不产生资源动作与审计成功事件。
- G-6：失败时按「不是仓库」处理，文件区照常可用；不出现错误横幅。

## 3. 非目标

- NG-1：不提供界面内「初始化 Git 仓库」入口；`git init` 仍由终端或 Agent 完成。
- NG-2：不改 `gitDetected` 的写入时机，不用本探测回写数据库。
- NG-3：不改「更改」「历史」两个面板的内部行为、数据形状与 113 / 114 已验收能力。
- NG-4：不做 Git 变更事件推送；自动恢复依赖轮询与聚焦刷新。
- NG-5：不改非仓库项目文件面板自身的空态（仍是「当前项目暂无文件」）。
- NG-6：不改左侧项目导航的 Git 图标判断（仍用快照里的 `git`）。

## 4. 用户故事

- 作为把普通文件夹加进来的用户，我希望右栏只有文件树，不要一个永远点不出内容的切换条。
- 作为刚在终端里 `git init` 的用户，我希望回到界面时「更改 / 历史」自己出现，不用刷新页面。
- 作为维护者，我希望这个判断不拖慢大仓库，也不新增授权面。

## 5. 验收场景

### A1 仓库项目保持三项

```gherkin
Given 项目是 Git 仓库
When 打开资源区
Then 渲染一个 tablist，依次是「文件」「更改」「历史」
And 默认选中「文件」
```

### A2 非仓库项目只有文件区

```gherkin
Given 项目不是 Git 仓库
When 打开资源区
Then 不渲染 tablist
And 不渲染 #resource-changes 与 #resource-history
And 文件面板占据整个资源区
```

### A3 仓库消失时回落

```gherkin
Given 停在「历史」分段且项目是 Git 仓库
When 探测结果变为「不是仓库」
Then 分段切换区消失
And 可见内容是文件面板
And navigationStore.resourceTab 复位为 files
```

### A4 仓库出现后自动恢复

```gherkin
Given 项目原本不是 Git 仓库且资源区没有 tablist
When 探测在轮询中变为「是仓库」
Then 三项出现，默认选中「文件」
And 用户不需要刷新页面
```

### A5 探测失败

```gherkin
Given /git/presence 返回 5xx 或网络失败
Then 不显示 tablist，文件面板可用
And 不出现 Toast 或错误横幅
```

### A6 未选择项目

```gherkin
Given 当前没有选中项目
Then 不渲染 tablist
And 文件面板显示既有空态
```

### A7 服务端探测只读

```gherkin
Given 任意项目
When 请求 GET /api/projects/:id/git/presence
Then 不获取项目写锁
And 不新增 resource_actions 行
And 不修改 HEAD、index 与工作区
And 响应体不含 Git stderr
```

### A8 服务端边界

```gherkin
Given 未知项目
When 请求 presence
Then 返回 404 NOT_FOUND
Given 未认证客户端
When 请求 presence
Then 返回 401 UNAUTHENTICATED
Given 项目是某个仓库的子目录
Then repository = true
```

### A9 Demo 模式

```gherkin
Given VITE_USE_MOCKS=1
When 打开 docs-site 项目的资源区
Then 没有 tablist，只有文件区
When 切换到 larness-web 项目
Then 三项出现
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 新增只读 `GET /api/projects/:id/git/presence`，响应 `{ available: boolean, repository: boolean }`；`repository` 表示项目路径位于某个 Git 工作树内。 |
| R-2 | MUST | 探测只用一次 `rev-parse --show-prefix`（现有 `gitPrefix`）；仅在该命令失败时才额外调用 `git --version` 区分「没装 Git」。 |
| R-3 | MUST | 探测失败（超时、权限、非仓库）一律返回 `repository: false`，不抛 4xx / 5xx（未知项目仍 404，未认证仍 401）。 |
| R-4 | MUST | 前端 `useGitPresence` 使用 query key `["git","presence",projectId]`；`projectId` 为空或 Demo 模式不发请求。 |
| R-5 | MUST | 真实模式按 15s 轮询并在窗口重新聚焦时刷新；轮询不增加 `refetchIntervalInBackground`，后台标签页不轮询。 |
| R-6 | MUST | `repository === false`（含请求失败、加载中）时不渲染 `tablist`、`#resource-changes`、`#resource-history`，文件面板独占资源区。 |
| R-7 | MUST | `repository === true` 时渲染与 114 一致的三个分段、同一套面板 id 与共享状态查询。 |
| R-8 | MUST | 仅当探测**确认**非仓库（`confirmedAbsent`）且 `resourceTab !== "files"` 时复位为 `files`；加载中与失败不复位，避免丢弃已选分段。复位不产生额外请求。 |
| R-9 | MUST | Demo 模式用快照项目的 `git` 字段判断，不发请求，不显示伪造分段。 |
| R-10 | MUST | 探测不取项目写锁、不写数据库、不产生 `resource_actions`，也不因非仓库而写 `git.denied` 审计。 |
| R-11 | MUST | 无新增依赖、无数据库迁移、无布局版本升级。 |
| R-12 | MUST | 契约同步：`docs/contracts/m2-resources.md`（Git 读接口与侧栏规则）、`docs/contracts/rest-api.md`（资源接口摘要）、`docs/known-limitations.md`（自动恢复依赖轮询）各补一处。 |

## 7. 接口与数据变更

```text
GET /api/projects/:id/git/presence
→ 200 { "available": true, "repository": false }
```

- `available`：服务端能执行 `git --version`；只在探测失败时才真正检查。
- `repository`：项目路径在 Git 工作树内（含仓库子目录）。
- 新增 `GitPresenceView` 类型（`packages/shared/src/git.ts`），前端 `readGitPresence`。
- 无 WS 事件、无数据库列、无 `larness.windows.v2` 版本变化。

## 8. 安全与权限

- 路由挂在既有 `registerGitRoutes`，沿用 `run()` 的会话鉴权、项目解析与错误映射；不新增授权面。
- 返回值只有两个布尔，不携带路径、ref、stderr 或 Git 版本。
- 客户端只用它决定「显示不显示只读视图」，不用于授权判断；隐藏分段不等于限制能力，服务端每个 Git 接口仍独立鉴权。

## 9. 失败与边界

| 情形 | 期望 |
|---|---|
| 探测加载中（首次） | 先按「不是仓库」渲染文件区，探测返回后按需加上分段；不显示骨架或错误；不清空已选分段（`confirmedAbsent` 才复位） |
| 探测 5xx / 网络失败 | 无 tablist；文件区可用；不 Toast；不因一次失败复位已选分段 |
| 已有结果是仓库、后续轮询失败 | 保留上次结果（TanStack 保留旧 data），分段不闪烁 |
| `git` 未安装 | `available: false`、`repository: false`；无 tablist，无额外提示 |
| 项目是仓库子目录 | `repository: true`，与 `git status` 的既有语义一致 |
| 空仓库（`init` 后无提交） | `repository: true`；三项可见，历史显示「还没有提交」 |
| 项目目录被删除 | 探测失败 → 无 tablist；文件区显示既有错误 |
| 停在「更改」时 `.git` 被删 | 15s 内收起并回落到文件区；未提交的提交信息随面板卸载丢失（已在契约注明） |
| Demo 模式 | 按快照 `git` 判断，不发请求 |

## 10. 测试计划

- **服务端**：新增 `apps/server/test/git/presence.test.ts` 覆盖仓库 / 非仓库 / 子目录 / 未知项目 / 未认证 / 只读断言（无 `resource_actions`、HEAD 与 index 不变、响应不含 stderr）。
- **组件**：`apps/web/src/components/layout/ProjectResourceSidebar.test.tsx` 覆盖 A1 / A2 / A6（有仓库、无仓库、无项目），`useGitPresence` 用 mock 控制返回值。
- **集成**：`apps/web/src/features/git/resourceTabs.test.tsx` 覆盖真实 fetch 路径下的 A2 / A3 / A4 / A5（无仓库、回落、轮询后出现、失败隐藏），断言不放宽既有按需读取用例。
- **E2E（Mock）**：`e2e/demo.spec.ts` 的 docs-site 用例改为「没有 tablist、文件空态」，并保留 larness-web 的三项断言。
- **门禁**：`pnpm check`、`pnpm build`、`pnpm test:e2e`；认证 E2E 用非默认端口定向复跑 `git.spec.ts`。

## 11. 迁移与回滚

- 无数据库迁移、无持久化版本变更。
- 回滚：删除 presence 路由与 `useGitPresence`，侧栏恢复无条件渲染三项；数据层无残留。

## 12. 开放问题

无。Q-102 的四项默认已由用户在 2026-11-28 确认：

| 编号 | 决策 | 结论 |
|---|---|---|
| Q-102a | 用什么信号判断 | 新增 `GET /git/presence`（`rev-parse --show-prefix`），不复用 `/git/status` |
| Q-102b | 没装 Git 时怎么呈现 | 与「非仓库」一样收起分段，不额外提示 |
| Q-102c | 自动恢复延迟 | 15s 轮询 + 窗口聚焦 / 切项目即刷；后台不轮询 |
| Q-102d | 非仓库项目是否给 UI 初始化入口 | 首版不给，`git init` 走终端或 Agent |
