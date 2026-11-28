# 任务：非 Git 项目隐藏资源分区

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| CT-1 | 服务端 /git/presence 与只读测试 | 114 done | `done` |
| CT-2 | 前端红测试：三形态、回落、轮询出现 | CT-1 | `done` |
| CT-3 | useGitPresence 与侧栏条件渲染 | CT-2 | `done` |
| CT-4 | Demo E2E、契约同步与整仓验证 | CT-3 | `done` |

## 任务卡

### CT-1 服务端 /git/presence 与只读测试

- 状态：`done`
- 依赖：114 done
- 目标：给前端一个廉价的「是不是仓库」信号。
- 交付物：
  - `packages/shared/src/git.ts`：`GitPresenceView`；
  - `GitManager.presence`：一次 `gitPrefix`，失败时用 `available()` 区分未安装；
  - `GET /api/projects/:id/git/presence`；
  - `apps/server/test/git/presence.test.ts`。
- 验收：
  - 仓库 → `{ available: true, repository: true }`；非仓库 → `{ available: true, repository: false }`；
  - 仓库子目录 → `repository: true`；未知项目 404；未认证 401；
  - 探测前后 `resource_actions` 为空、HEAD 与 index 不变、响应不含 stderr。
- 测试：`pnpm --filter @larness/server test test/git/presence.test.ts`。
- 涉及路径：`packages/shared/src/git.ts`、`apps/server/src/modules/git/manager.ts`、`apps/server/src/api/git.ts`、`apps/server/test/git/presence.test.ts`。

### CT-2 前端红测试：三形态、回落、轮询出现

- 状态：`done`
- 依赖：CT-1
- 目标：先固定侧栏在仓库 / 非仓库 / 无项目三种形态下的可见结果。
- 交付物：
  - `ProjectResourceSidebar.test.tsx`：mock `useGitPresence`，断言有仓库三项、无仓库无 tablist 且文件区独占、无项目无 tablist；
  - `resourceTabs.test.tsx`：真实 fetch 路径下断言无仓库无分段、仓库消失回落到文件且 store 复位、presence 轮询后分段出现、presence 5xx 时隐藏且无 Toast。
- 验收：实现前新用例因找不到 / 多出 `tablist` 而红，既有 4 个按需读取用例转红后随实现转绿，断言不放宽。
- 测试：`pnpm --filter @larness/web test:file src/components/layout/ProjectResourceSidebar.test.tsx`、`… src/features/git/resourceTabs.test.tsx`。
- 涉及路径：`apps/web/src/components/layout/ProjectResourceSidebar.test.tsx`、`apps/web/src/features/git/resourceTabs.test.tsx`。

### CT-3 useGitPresence 与侧栏条件渲染

- 状态：`done`
- 依赖：CT-2
- 目标：非仓库项目只显示文件区；仓库出现后恢复三项。
- 交付物：
  - `readGitPresence`；`useGitPresence`（15s 轮询、聚焦刷新、Demo 走快照 `git` 字段）；
  - 侧栏条件渲染，非仓库分支不渲染 `Tabs`；
  - `repository` 转 false 时把 `resourceTab` 复位为 `files`。
- 验收：CT-2 全绿；114 的三项行为、共享状态查询与按需读取（`/git/status`、`/git/log`）不变；`/git/presence` 在「文件」分段是唯一 Git 请求。
- 测试：同 CT-2，另加 `pnpm --filter @larness/web typecheck`。
- 涉及路径：`apps/web/src/features/git/api.ts`、`apps/web/src/features/git/useGitPresence.ts`、`apps/web/src/components/layout/ProjectResourceSidebar.tsx`。

### CT-4 Demo E2E、契约同步与整仓验证

- 状态：`done`
- 依赖：CT-3
- 目标：对齐 Mock 演示与契约，跑完整门禁。
- 交付物：
  - `e2e/demo.spec.ts`：docs-site 项目断言「没有 tablist、文件空态可见」，larness-web 保留三项断言；
  - `docs/contracts/m2-resources.md` §21：presence 接口、侧栏规则、失败处理，并修订 114「停在文件 0 请求」的表述；
  - `docs/contracts/rest-api.md`：资源接口摘要加一行；
  - `docs/known-limitations.md`：自动恢复依赖 15s 轮询，非仓库项目无 UI 初始化入口。
- 验收：`pnpm check`（biome + typecheck + 全量测试）、`pnpm build`、`pnpm test:e2e` 通过；认证 E2E `git.spec.ts` 用非默认端口定向复跑，既有 Toast 断言失败仍按 Q-096 记录、不改断言。
- 测试：`pnpm check`、`pnpm build`、`pnpm test:e2e`、`LARNESS_E2E_PORT=3310 LARNESS_E2E_WEB_PORT=5273 pnpm test:e2e:auth git.spec.ts`。
- 涉及路径：`e2e/demo.spec.ts`、`docs/contracts/m2-resources.md`、`docs/contracts/rest-api.md`、`docs/known-limitations.md`。

## 验收记录

- **红测试**：
  - `apps/server/test/git/presence.test.ts` 3 项在路由缺失时 404（2 项失败）；
  - `ProjectResourceSidebar.test.tsx` 3 项失败（非仓库仍渲染 `tablist`、`resourceTab` 仍为 `history`）；
  - `resourceTabs.test.tsx` 4 项失败（缺少 presence 响应、加载中就被复位）。
- **实现偏差**：原计划只要 `repository === false` 就复位 `resourceTab`。实测发现首次探测未返回时会把用户已选的「更改 / 历史」清掉，因此引入 `confirmedAbsent`（仅成功应答「非仓库」才复位），加载中与失败只隐藏分段。spec R-8 与 §9 已同步。
- **组件 / 集成**：`ProjectResourceSidebar.test.tsx` 8/8（hook mock 控制仓库 / 非仓库 / 无项目、回落、键盘、store 同步）；`resourceTabs.test.tsx` 8/8（真实 fetch：按需读取回归、非仓库零状态读取、轮询后分段出现、仓库消失回落并复位、失败隐藏无 alert）。
- **服务端**：`apps/server/test/git/presence.test.ts` 2/2（仓库 / 普通目录 / 仓库子目录；只读：HEAD、`git status --porcelain=v2` 不变、`resource_actions` 为空；未知项目 404、未认证 401；项目目录被删后仍 200 且 `repository: false`）。
- **整仓门禁**：`pnpm check` 退出码 0（biome 830 文件；server 195 文件 / 1083 通过 / 15 跳过；web 全量）；`pnpm build` 通过。
- **E2E（Mock）**：`pnpm test:e2e` 26/26；`e2e/demo.spec.ts` 的「切换项目时资源栏与空态跟随」改为 docs-site 无 `tablist`，并断言切回 larness 项目后三项自动恢复。
- **E2E（认证）**：`LARNESS_E2E_PORT=3310 LARNESS_E2E_WEB_PORT=5273 pnpm test:e2e:auth git.spec.ts` —— 历史用例通过（真实仓库三项仍在、修订 Diff 仍可打开）；同文件另一用例仍止于 2026-11-20 起过期的 Toast `position: fixed` 断言（`git.spec.ts:131`，Q-096），本切片未修改或放宽该断言。本机 3210 端口的实例未被停止。
- **未覆盖**：真实主机「未安装 Git」分支只有代码路径（`available()` 回退），没有在缺 Git 环境实测；Windows / Ubuntu 未复跑。
