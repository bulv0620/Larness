# 计划：非 Git 项目隐藏资源分区

> 对应 [spec](spec.md)。实现顺序：服务端只读探测 → 前端 hook → 侧栏条件渲染 → 测试与契约。

## 1. 技术方案

### 1.1 服务端探测

```ts
// apps/server/src/modules/git/manager.ts
async presence(projectId: string): Promise<GitPresenceView> {
  const project = this.#project(projectId);
  try {
    await gitPrefix(project.realPath, { timeoutMs: 5_000 });
    return { available: true, repository: true };
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return { available: await this.available(), repository: false };
  }
}
```

- `gitPrefix` 已经存在（`rev-parse --show-prefix`），成功即「在工作树内」，同时天然覆盖仓库子目录。
- 失败分支才多跑一次 `git --version`：正常项目只付一次 `rev-parse`，非仓库项目付两次，且结果会被前端缓存 15s。
- 任何 `GitError`（超时、权限、非仓库、未安装）都收敛为 `repository: false`，避免侧栏轮询制造审计噪音；未知项目仍由 `#project` 抛 404。
- 路由加在 `registerGitRoutes`，走既有 `run()`，不新增鉴权分支。

### 1.2 前端

```ts
// apps/web/src/features/git/useGitPresence.ts
export function useGitPresence(projectId: string | null): GitPresence {
  const snapshot = useSnapshot();
  const query = useQuery({
    queryKey: ["git", "presence", projectId],
    queryFn: () => readGitPresence(projectId ?? ""),
    enabled: projectId !== null && !USE_MOCKS,
    refetchInterval: 15_000,
    retry: false,
  });
  if (USE_MOCKS) { /* 用 snapshot 项目的 git 字段 */ }
  // `confirmedAbsent` is only true after a successful "no repository" answer:
  // pending and failed probes hide the segments but keep the user's segment.
  return query.data ? { ...query.data, confirmedAbsent: query.isSuccess && !query.data.repository } : { ...ABSENT, confirmedAbsent: false };
}
```

- TanStack Query 默认 `refetchIntervalInBackground: false`，后台标签页不轮询；`refetchOnWindowFocus` 默认开启，已覆盖「切回窗口即刷」。
- 现有用例注入的 `git/status` 等 key 不受影响；presence 用独立 key，便于定向断言。
- 14 个既有组件测试通过 mock 该 hook 保持同步断言，真实 fetch 路径由 `resourceTabs.test.tsx` 覆盖。

### 1.3 侧栏

```tsx
const { repository } = useGitPresence(projectId);
const active = repository ? resourceTab : "files";
useEffect(() => {
  if (!repository && resourceTab !== "files") setResourceTab("files");
}, [repository, resourceTab, setResourceTab]);

return repository ? <Tabs>…三项…</Tabs> : <div data-file-tree-scroll>…FileTreePanel…</div>;
```

- 非仓库分支不渲染 `Tabs`，避免出现「有 tabpanel 没有 tab」的无效 ARIA。
- 代价：`repository` 从 false 变 true 时文件面板会重挂载一次（展开状态与滚动位置重置）。这是罕见迁移（`git init`），可接受；反向亦然。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 复用 `GET /git/status` 判断 | 零新接口 | 大仓库每 15s 扫一次索引；无法区分「没装 Git」；错误路径与真实故障混淆 | 不用 |
| 用快照里的 `gitDetected` | 零请求 | 只在添加项目与 Turn 边界刷新；终端里 `git init` 后长时间不更新 | 不用（Demo 模式除外） |
| 新增 `/git/presence`（选定） | 一次 `rev-parse`、可区分未安装、失败可收敛 | 一个新只读接口 + 契约 | 采用 |
| 服务端推送 Git 变更事件 | 零延迟 | 需要 inotify / 定时扫描仓库目录，成本远超收益 | 不做；作为后续可选 |
| 常驻显示三项但禁用非仓库项 | 无布局跳动 | 用户明确要求「直接去掉」 | 不做 |

## 3. 涉及文件

```text
packages/shared/src/git.ts                      # GitPresenceView
apps/server/src/modules/git/manager.ts          # presence()
apps/server/src/api/git.ts                      # GET /git/presence
apps/server/test/git/presence.test.ts           # 新增
apps/web/src/features/git/api.ts                # readGitPresence
apps/web/src/features/git/useGitPresence.ts     # 新增
apps/web/src/components/layout/ProjectResourceSidebar.tsx      # 条件渲染与回落
apps/web/src/components/layout/ProjectResourceSidebar.test.tsx # hook mock + 三种形态
apps/web/src/features/git/resourceTabs.test.tsx # 真实 fetch 路径
e2e/demo.spec.ts                                # docs-site 无分段
docs/contracts/m2-resources.md / rest-api.md / known-limitations.md
```

## 4. 实施步骤

1. **CT-1（服务端）**：先写 `presence.test.ts`（仓库、非仓库、子目录、未知项目、未认证、只读），确认 404/无路由是红的；再实现 `presence()` 与路由。
2. **CT-2（前端红测试）**：侧栏三种形态（有仓库 / 无仓库 / 无项目）与回落；`resourceTabs.test.tsx` 增加存在性、回落、轮询后出现、失败隐藏四例，先确认失败。
3. **CT-3（实现）**：`readGitPresence`、`useGitPresence`、侧栏条件渲染；跑定向测试。
4. **CT-4（E2E 与契约）**：改 `e2e/demo.spec.ts` 的 docs-site 用例；补三份契约；`pnpm check` / `pnpm build` / `pnpm test:e2e` 与定向认证 E2E。

## 5. 迁移与回滚

无迁移。回滚删除路由、hook 与侧栏分支即可；`GitPresenceView` 是纯增量类型。

## 6. 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| P-1 | 首次渲染无分段，探测返回后分段「弹出」 | 一次布局跳动 | 探测在挂载即发；文件区一并等待，跳动窗口很短；不先画后撤 |
| P-2 | 段落消失导致「更改」草稿丢失 | 用户输入丢失 | 仅在仓库真的消失时发生；契约注明；仓库存在时行为不变 |
| P-3 | 15s 延迟被当成缺陷 | 反馈「初始化了但没出现」 | 切换项目 / 聚焦窗口即刷；`known-limitations` 写明 |
| P-4 | 探测在高负载主机上超时 | 误判为非仓库、分段消失 | 5s 超时，失败沿用上次结果；最坏 15s 后自愈 |
| P-5 | 侧栏请求数与 114「停在文件 0 请求」的表述冲突 | 文档自相矛盾 | 同步修订 114 段落为「status / log 为 0，仅保留一次 presence 探测」 |
| P-6 | 非仓库项目失去 Git 入口 | 无法从界面初始化仓库 | 用户已确认；`known-limitations` 写明走终端 / Agent |
