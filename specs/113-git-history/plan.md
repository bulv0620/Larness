# 实施计划：Git 历史浏览

> 对应 spec：`spec.md`。本文件只讲「怎么做」，不改需求。
> 前置已满足：Q-097～Q-101 于 2026-11-28 按推荐默认确认，spec 已转 `ready`。步骤按 [tasks.md](tasks.md) 的 GH-1 → GH-4 推进，一个任务一个提交。

## 1. 技术方案

整条链路是三步懒加载：列表（分页）→ 提交详情（展开时取）→ 单文件 patch（点开时取）。每次只读一个粒度，避免一次性返回整提交 patch。

**命令与解析**

| 用途 | 命令（cwd = 项目根，全部 `readOnly`） |
|---|---|
| 列表 | `git --literal-pathspecs log -z --topo-order --decorate=short --max-count=<limit> --skip=<cursor> --format=%H%x1f%h%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s`；项目是子目录时追加 `--full-history -- .`。用 `-z` 让记录以 NUL 分隔，`%D` 放在 `%s` 之前，subject 含字段分隔符时不串位。 |
| 校验提交 | `git rev-parse --verify <hash>^{commit}` + `git merge-base --is-ancestor <oid> HEAD` |
| 父提交 | `git rev-list --parents -n 1 <oid>` |
| 空树 | `git hash-object -t tree --stdin`（空输入；按仓库对象格式返回 SHA-1 / SHA-256 空树 OID，按 realPath 缓存） |
| 文件列表 | `git diff --name-status -z --find-renames --relative <base> <oid>` |
| 单文件 patch | `git diff --numstat …` 判二进制，再 `git diff -p --no-color --no-ext-diff --no-textconv --relative --find-renames <base> <oid> -- <origPath?> <path>`，`maxBuffer` 1 MiB |

要点：

- **不用 `git show`**：它对 merge 是 combined diff，对 root 的语义也不同；统一走 `git diff <base> <oid>` 只有一条代码路径。
- `%P` 提供全部父提交，`parents.length > 1` 即合并提交；`%D` 拆分用 `", "`，ref 名不允许空格（`git check-ref-format`），因此分隔无歧义。`refs` 只作展示。
- **合并提交**：`base` 恒为第一父；纯合并得到空 `files`，前端显示说明文案。
- **根提交**：`base = null`，实际 diff 用运行时取得的空树 OID，不再硬编码 `4b825dc…`（SHA-256 仓库同样正确）。
- **子目录项目**：`--relative` 让 `git diff` 以 cwd 为界并输出项目相对路径；列表用 `--full-history -- .`，既排除兄弟目录又尽量保留合并提交。2026-11-28 PoC 结论：真实仓库中带入项目文件的合并提交保留，仅触及兄弟目录的提交被排除；结论已写入 `docs/contracts/m2-resources.md` §5，不需要退回「不带 pathspec」的方案。
- **可达性**：只用完整 OID，且要求是 HEAD 祖先，避免用 hash 探测仓库里任意（包括不可达）对象。
- **只读**：不取 `ProjectWriteLock`；`GIT_OPTIONAL_LOCKS=0` 已在 `runGit` 环境里设置，读取不会刷新 index。

**前端**

- `GitPanel` 增加 `mode: "changes" | "history"` 本地状态；面板已按 `key={projectId}` 重建，切项目天然重置。
- 列表用 TanStack Query `useInfiniteQuery`：`getNextPageParam` 依据「本页条数 === limit」推导；合并页时按 hash 去重。
- 展开的提交各自 `useQuery(["git","commit",projectId,hash])`，`enabled` 由展开集合控制；折叠不删缓存，会话内不重复请求。
- 点文件调用现有 `windowStore.open`，`git` 传 `{ kind: "commit", path, commit, base, origPath }`。
- `DiffView` 按 `tab.git.kind` 分流：`worktree` 走现有 `/git/diff`，`commit` 走 `/git/commits/:hash/diff`；标题后缀 `@ <shortHash>`。
- 刷新时机：提交成功、切换分支、pull / push 完成后 `invalidateQueries(["git","history",projectId])`；沿用现有 query key 前缀。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 面板内「更改 / 历史」分段（选定） | 复用项目身份、空态、错误反馈；不新增窗口类型与持久化 | 侧栏 280–460px，文件列表较窄 | 采用 |
| 独立「历史」窗口 + 双栏 | 空间大、接近 VSCode Graph | 新增 window kind、布局迁移、跨窗口状态同步 | 不做；作为后续可选 |
| `git show <hash>` 直接取详情与 patch | 一次命令 | merge 为 combined diff、大提交一次性返回、截断粒度粗 | 不用 |
| 提交详情一次返回整段 patch | 前端更简单 | 大提交几十 MB、1 MiB 截断后文件列表也不完整 | 不用 |
| 新增 `git-commit-diff` kind | 不动旧 viewKey | 两套 Diff 渲染与两套测试；长期分叉 | 不用，改为 `worktree` / `commit` 判别联合 |
| 硬编码空树 OID | 少一次命令 | SHA-256 仓库错误 | 不用 |

## 3. 目录与文件变更

```text
新增：
  specs/113-git-history/spec.md / plan.md / tasks.md
  packages/resources/src/git/commitHistory.test.ts（或并入现有 resources 测试目录）
  apps/server/test/git/history.test.ts
  apps/web/src/features/git/GitHistoryList.tsx
  apps/web/src/features/git/GitHistoryList.test.tsx
修改：
  packages/shared/src/git.ts                      # 类型、查询 schema
  packages/resources/src/git/index.ts             # 解析与命令构造
  packages/resources/src/index.ts                 # 导出
  apps/server/src/modules/git/manager.ts          # log 扩展 + commit / commitDiff
  apps/server/src/api/git.ts                      # 两个新路由
  apps/server/test/git/manager.test.ts            # log 字段与只读回归
  apps/web/src/features/git/api.ts                # 新读函数
  apps/web/src/components/sections/GitPanel.tsx   # 分段与列表接线
  apps/web/src/features/windows/DiffView.tsx      # 按 kind 分流
  apps/web/src/lib/windowTypes.ts                 # git 判别联合
  apps/web/src/stores/windowStore.ts              # viewKey、persist v5、迁移
  apps/web/src/components/layout/ProjectResourceSidebar.test.tsx（如分段影响结构）
  docs/contracts/m2-resources.md / rest-api.md / resource-views.md
  docs/known-limitations.md
  specs/078-git-workflow/spec.md                  # 「后续工作流」状态说明
删除：无
```

## 4. 实施步骤

1. **GH-1（服务端列表与详情）**：先在 `apps/server/test/git/history.test.ts` 写失败测试（合并、纯合并、根提交、分页、子目录、空仓库、失效 hash、只读断言），再实现 `parseLog` 扩展、`parseCommitFiles`、`GitManager.commit` 与路由；跑 PoC 锁定 `--full-history` 的合并可见性。
2. **GH-2（单文件修订 diff）**：先写重命名 / 删除 / 二进制 / 1 MiB 截断 / `origPath` 越界测试，再实现 `GitManager.commitDiff` 与路由。
3. **GH-3（历史面板）**：先写组件测试（分段、列表、合并徽标、展开缓存、加载更多、空态、失败），再实现 `GitHistoryList` 并接入 `GitPanel`；此步不点开 diff。
4. **GH-4（修订 Diff 与契约）**：先写 `windowStore` 迁移测试与 `DiffView` 分流测试，再改类型 / store / 渲染，最后同步契约与文档，跑 `pnpm check` / `pnpm build` / 定向 E2E。

## 5. 数据与迁移

- schema：无。服务端零迁移。
- 兼容：REST 只增字段；`GitLogView` 旧消费方（当前只有 Web）不受影响。
- 客户端：`larness.windows.v2` 持久化版本 4 → 5；迁移函数把 `tab.git` 缺失 `kind` 的旧记录补为 `{ kind: "worktree" }` 并按 `tab.git` 重建 viewKey；未知 `git.kind` 的 Tab 丢弃而不是整窗丢弃。
- 回滚：删掉历史入口即可停止使用新接口；已写出的 v5 布局被旧版本读取时，`migrateWindowLayout` 会过滤不认识的 Tab，最坏丢失历史 Diff Tab，不影响其他窗口。

## 6. 回滚策略

纯增量：前端入口移除后，新接口无人调用；服务端保留也不改变任何既有行为。持久化升级不可逆，但迁移只补字段，旧 Tab 仍可用；不需要数据回滚。

## 7. 验证命令

```bash
# 定向
pnpm --filter @larness/server test -- test/git/history.test.ts
pnpm --filter @larness/server test -- test/git/manager.test.ts
pnpm --filter @larness/web test:file src/features/git/GitHistoryList.test.tsx
pnpm --filter @larness/web test:file src/stores/windowStore.test.ts
pnpm --filter @larness/web typecheck

# 跨包门禁
pnpm check
pnpm build
pnpm test:e2e
```

`pnpm check` 不接受文件路径；单文件只用 `test:file` / `pnpm exec biome check <file>`。

## 8. 风险

| ID | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R-1 | `git log -- <prefix>` 的路径简化会吞掉合并提交 | 子目录项目看不到合并记录 | GH-1 先写真仓库测试锁定行为；被吞则退回不带 pathspec 的列表并在契约注明 |
| R-2 | 大仓库 `--skip` 深分页变慢 | 加载更多卡顿 | 首版接受；`limit ≤ 100`、30s 超时；实测超过 1000 条再评估游标 |
| R-3 | 新提交插入导致页偏移重复 | 列表重复行 | 前端按 hash 去重，重复时重拉当前页 |
| R-4 | 提交在查看后被 force-push / GC | 详情 404 式失败 | `GIT_UNAVAILABLE` + 「请刷新历史」，不自动重试 |
| R-5 | 迁移解析旧 viewKey 出错（路径含 `:`） | Tab 指向错误文件 | 不解析旧字符串，只用 `tab.git` 重建 |
| R-6 | `--relative` 下跨项目重命名退化为新增 | 用户看到的状态与 `git show` 不同 | 契约写明该语义；测试锁定 |
| R-7 | 大提交 patch 超 1 MiB | 用户以为没改动 | `truncated` 标志 + 明确文案；不放宽上限 |
| R-8 | Demo / Mock 模式与真实模式行为分叉 | 演示与真实不一致 | Demo 不提供历史分段，不用假数据 |

## 9. 未决事项

- Q-097～Q-101（见 spec §13）已于 2026-11-28 确认，无剩余未决。
- R-1 的 PoC 结论需要回写到 `docs/contracts/m2-resources.md`，若与 spec R-2 / R-3 冲突则先停下来问人。
