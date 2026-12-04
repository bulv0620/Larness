---
id: 140-file-tree-show-ignored
title: 文件树切换显示默认忽略项
milestone: 发布后
status: done
depends_on: [076, 092]
owners: [human]
created: 2026-12-04
updated: 2026-12-04
---

# 140 文件树切换显示默认忽略项

> 状态：`done`（2026-12-04）。用户直接要求：右侧文件树在「快速打开文件」与「全部折叠」之间增加一个切换按钮，控制是否显示默认忽略的隐藏目录，「可以控制显示所有」，并明确 **Agent 工具不要改动**。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

右侧文件树与快速打开共用 `isIgnoredFile`：默认名单（`DEFAULT_IGNORED`：`.git`、`node_modules`、`.larness`、`.pnpm-store`、`dist`、`build` 等）与项目 `settings.ignore` 命中的条目不会出现在目录列表里（[092](../092-search-ignore/spec.md)、[030](../030-dev-resources/spec.md#31-文件)）。

这层过滤对 Agent 扫描是对的，对**人工浏览**却成了盲区：

- 想确认 `dist/` 里的产物、或查看 `.github/` 之外的隐藏目录，只能改项目 `settings.ignore`，而 Web 端没有编辑入口；
- 想临时看一眼 `node_modules` 是否装好、`.git` 里某个 hook 是否存在，在界面上无路可走；
- 用户明确要求「可以控制显示所有」，即把这条过滤做成可切换的**视图偏好**，而不是改默认值。

## 2. 目标

- G-1：文件树工具栏在「快速打开文件」与「全部折叠」之间新增一个切换按钮，控制当前工作区是否显示默认忽略的目录与文件；按钮只用图标区分开 / 关（`Funnel` ↔ `FunnelX`），不额外加底色。
- G-2：开启后，目录列表返回 `DEFAULT_IGNORED` 与项目 `settings.ignore` 命中的条目；关闭后恢复现有过滤。
- G-3：按钮状态写入浏览器视图偏好（与展开状态、侧栏宽度同一层），刷新页面后保留；默认关闭。
- G-4：**Agent 工具行为不变**：`list_files` / `search_code` 仍按原默认忽略与项目 `ignore` 过滤，不新增、不修改任何工具参数与描述。
- G-5：受保护边界不变：Larness 运行数据目录、符号链接、非普通文件、路径越界与认证仍按现有规则拒绝或隐藏，不因本开关放宽。
- G-6：快速打开（`GET .../files/search`）与文件监听快照维持现有忽略语义，本切片不改其行为。

## 3. 非目标

- NG-1：不解析 `.gitignore`，不引入 `ripgrep`，不改变默认名单内容（092 的边界继续有效）。
- NG-2：不新增项目级「取消默认忽略」设置项，也不提供 `settings.ignore` 的 Web 编辑界面。
- NG-3：不改变文件读取 / 保存 / 删除 / 移动的授权与路径校验；忽略从来不是授权边界。
- NG-4：不让快速打开、聊天成果分类或 Agent 工具看到被忽略项。
- NG-5：不为 `node_modules` 等子树建立实时监听；已忽略目录中的变化仍按现有监听快照语义处理（可能需重新加载目录）。
- NG-6：不改 Demo / Mock 文件树，不改 `@larness/ui` 组件契约。

## 4. 验收场景

```gherkin
Given 项目根有 .git/、node_modules/、dist/ 与 src/
When 查看文件树工具栏
Then 「快速打开文件」与「全部折叠」之间有一个切换按钮
And 默认未按下，目录列表只显示 src

Given 用户按下该切换按钮
Then 目录列表请求带 showIgnored=true
And .git、node_modules、dist 与 src 同时出现
And 按钮进入按下态并可通过 title 读到「隐藏忽略项」
And 按下态只切换图标（`Funnel` → `FunnelX`），不出现额外底色

Given 已显示的 node_modules 被展开且目录内文件很多
When 滚动到底部
Then 仍按现有 limit / cursor 分页加载，不一次性返回整棵子树

Given 项目根同时包含 Larness 运行数据目录与 .git/
When 开启显示所有
Then .git 出现
And 运行数据目录仍然不出现
And 符号链接仍不出现

Given 开启显示所有后重新加载页面
Then 按钮仍为按下态，tree 仍返回忽略项

Given 关闭显示所有时选中的行位于被忽略目录内
Then 选中被清除，工具行恢复作用域名称

Given 同一工作区分别用 list_files / search_code 查询
When 文件树已开启显示所有
Then 两个 Agent 工具仍不返回 .git、node_modules、dist 下的路径
```

## 5. 接口与数据

- REST：`GET /api/{projects|sessions|workspaces}/:id/files` 新增可选查询参数 `showIgnored=true|false`（默认 `false`）。为 `true` 时目录列表不再应用默认名单与项目 `settings.ignore`；其余校验、分页、cursor、`entryVersion` 与受保护目录排除不变。
- 共享 schema：`FileListQuerySchema` 增加该参数；`FileListResult` 形状不变。
- Web：`listDirectory(scope, path, cursor, showIgnored)`；查询键追加该标志；`navigationStore` 增加持久化的布尔视图偏好。
- 数据库 / 事件 / 配置：无变更。
- 契约文档：更新 [REST](../../docs/contracts/rest-api.md) 的目录列表行与 [M2 资源契约](../../docs/contracts/m2-resources.md) 的 M2-1 目录默认段。

## 6. 安全、权限与审计

- 认证与 CSRF：沿用现有已认证 GET；不新增未鉴权入口。
- 授权：`showIgnored` 只影响**枚举**，不改变 `resolveFilePath` 的根内校验；读取 / 写入仍逐次授权。
- 受保护数据：`exclude`（Larness `dataDir`）始终生效，优先于本开关；不允许借此列出运行数据。
- 秘密：开关不改变凭据检测；被忽略项中的已知凭据在读取时仍按现有策略拒绝编辑。
- 审计：无新增事件；目录 GET 不写审计（与现状一致）。

## 7. 失败与边界

| 情况 | 行为 |
|---|---|
| `showIgnored` 取非布尔值 | `VALIDATION_ERROR`（schema 拒绝） |
| 分页 cursor 在切换开关后继续使用 | revision 不同返回 `CONFLICT`，界面重新加载目录 |
| 开启后目录条目极多（`node_modules`、`.pnpm`） | 仍单层、按 `limit` 分页；不递归返回子树 |
| 忽略子树内的变化 | 监听快照仍过滤，开启态可能有延迟；重新切换或重新加载目录即可刷新 |
| 关闭时选中行落在被忽略目录 | 清除选中，避免工具行显示不可见路径 |
| 在显示出的忽略目录中新建 / 改名 / 移动 / 删除 | 沿用现有文件动作拒绝（目标被忽略规则隐藏）；读取与保存已有文件不受影响 |
| 目录读取失败 | 沿用既有错误反馈与「重新加载目录」 |

## 8. 测试计划

- 资源层 / 服务端（`apps/server/test/resources/file-manager.test.ts`、`apps/server/test/api/files.test.ts`）：
  - 默认列表排除默认名单与项目 `ignore`；
  - `showIgnored=true` 返回这些条目；
  - 开启后运行数据目录仍被排除、符号链接仍不出现；
  - 非法参数被 schema 拒绝。
- Web（`apps/server` 不涉及）：`apps/web/src/components/sections/FileTreePanel.test.tsx`
  - 工具栏按钮位置、`aria-pressed` 与文案；
  - 点击后 `listDirectory` 收到 `showIgnored=true` 并渲染忽略项；
  - 关闭时清除被隐藏的选中行；展开 / 折叠、右键菜单与打开文件行为不变。
- Agent 回归：沿用 092 的 `packages/agent/test/tools/fileService.test.ts` / `fileTools.test.ts`，确认 `list_files` / `search_code` 仍过滤（本切片不改实现，只作为反例证明）。
- 门禁：改动文件 `biome check`、`@larness/web` / `@larness/server` typecheck、`pnpm check`、`pnpm build`。

## 9. 完成定义

- [x] G-1～G-6 与验收场景由自动化测试覆盖；
- [x] 契约文档、`tasks.md`、`specs/README.md`、`ROADMAP.md`、`STATUS.md` 已更新；
- [x] `pnpm check` 退出码 0、`pnpm build` 通过；
- [x] 未跑项目（E2E、Windows / Ubuntu）在验收记录中如实写明。
