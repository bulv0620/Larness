# 任务：文件树切换显示默认忽略项

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)，计划见 [plan](plan.md)。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| SI-1 | 目录列表显式忽略开关（服务端 + 用例） | — | `done` |
| SI-2 | 文件树工具栏切换按钮与视图偏好 | SI-1 | `done` |
| SI-3 | 契约、文档、门禁与状态回填 | SI-2 | `done` |

## 任务卡

### SI-1 目录列表显式忽略开关（服务端 + 用例）

- 状态：`done`
- 依赖：无
- 目标：让目录列表可以被显式要求返回默认忽略项，同时不改变 Agent 工具与快速打开。
- 交付物：
  - `FileListQuerySchema` 增加 `showIgnored`（`"true"` / `"false"`，默认关闭）；
  - `listDirectory` 增加 `includeIgnored`，`visibleEntry` 依此跳过 `isIgnoredFile`，`exclude` 与类型过滤保持；
  - `getDirectory` 透传；`findFiles`、`watchSnapshot` 不变；
  - 服务端用例：默认排除、开启返回、受保护目录仍隐藏、非法值拒绝。
- 验收：spec 的 A1～A3、A5 服务端部分；`list_files` / `search_code` 回归仍排除。
- 涉及路径：`packages/shared/src/files.ts`、`packages/resources/src/files/fileManager.ts`、`apps/server/src/modules/files/service.ts`、`apps/server/test/**`。

### SI-2 文件树工具栏切换按钮与视图偏好

- 状态：`done`
- 依赖：SI-1
- 目标：在「快速打开文件」与「全部折叠」之间提供切换，状态持久化在浏览器。
- 交付物：
  - `navigationStore.showIgnoredFiles` + `toggleIgnoredFiles`（persist）；
  - `listDirectory` 第 4 个参数与查询键；
  - 工具栏按钮：`Funnel` / `FunnelX`、`aria-pressed`、中文 `aria-label` / `title`；底色与相邻图标按钮一致，只用图标区分开 / 关（2026-12-04 用户追加：原先的 `Eye` / `EyeOff` 加 `bg-accent-soft` 按下态改为纯图标切换）；
  - 关闭时清除选中，避免工具行显示不可见路径；
  - 组件用例覆盖位置、请求参数、忽略项渲染与选中清理。
- 验收：spec 的 A1、A2、A4、A6；既有展开 / 打开 / 右键用例不回归。
- 涉及路径：`apps/web/src/features/files/api.ts`、`apps/web/src/stores/navigationStore.ts`、`apps/web/src/components/sections/FileTreePanel.tsx`、`apps/web/src/components/sections/FileTreePanel.test.tsx`。

### SI-3 契约、文档、门禁与状态回填

- 状态：`done`
- 依赖：SI-2
- 目标：把新参数写入契约，登记切片并记录验证结果。
- 交付物：
  - `docs/contracts/rest-api.md`、`docs/contracts/m2-resources.md`；
  - `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`（当时进行中 → 最近收口，超 10 项时把最旧一行移入 `docs/log/2026-12.md`）；
  - 本文件状态与验收记录。
- 验收：`pnpm check` 退出码 0、`pnpm build` 通过；未跑的检查如实记录。
- 涉及路径：上述文档与 `STATUS.md`、`docs/log/2026-12.md`。

## 验收记录

- 红：`apps/server/test/resources/file-manager.test.ts` 两例收到 `["src"]`（`includeIgnored` 尚不存在）；`FileTreePanel.test.tsx` 两例分别因工具栏没有「显示忽略项」与列表没有 `node_modules` 失败；失败原因均为功能缺失，不是 fixture 写错。
- 绿：`file-manager.test.ts` 6/6、`apps/server/test/api/files.test.ts` 14/14（含默认排除、`showIgnored=true` 返回默认名单 + 项目 `ignore`、受保护数据目录仍隐藏、非法值 400）、`FileTreePanel.test.tsx` 13/13（含按钮位置、`aria-pressed`、第 4 参数为 `true`、关闭后清除被隐藏的选中行）；Agent 回归 `fileService.test.ts` 26/26 + `fileTools.test.ts` 11/11 通过，证明 `list_files` / `search_code` 仍过滤。
- 门禁：`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 468 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。
- 未跑：Demo / auth / prod E2E、真实浏览器观感、Windows / Ubuntu；`node_modules` 之类大目录的列举耗时只在单元与临时目录验证，未做真实仓库压测。显示出的忽略路径中的写动作仍按现有文件动作规则拒绝（`Destination is hidden by the file tree settings`），只做了代码路径确认，未加新用例。

## 后续外观调整（2026-12-04）

- 用户追加：「图标换一个吧，然后不隐藏的状态图标不需要有背景色，就图标切换就行」。
- 改动：`Eye` / `EyeOff` → `Funnel` / `FunnelX`；删除按下态的 `bg-accent-soft text-ink`，按钮类名与相邻图标按钮完全相同，只用图标表示开 / 关。
- 红：把 `FileTreePanel.tsx` 暂存回 `4560888` 后单跑，`shows default-ignored entries only while the toolbar toggle is on` 因 `lucide lucide-eye` 不含 `lucide-funnel` 失败。
- 绿：`FileTreePanel.test.tsx` 13/13（新增断言：按钮类名等于「快速打开文件」、按下态类名不变、`lucide-funnel` / `lucide-funnel-x` 切换）。
- 行为、`aria-pressed`、`aria-label` / `title`、持久化与请求参数不变；真实浏览器观感待用户确认。

