# 任务：Git 历史浏览

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。
> 前置：Q-097～Q-101 已确认、`spec.md` 转 `ready`。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| GH-1 | 服务端历史列表与提交详情 | — | `done` |
| GH-2 | 单文件修订 diff | GH-1 | `done` |
| GH-3 | 历史面板与文件列表 | GH-1 | `done` |
| GH-4 | 修订 Diff 视图、持久化迁移与契约同步 | GH-2、GH-3 | `done` |

## 任务卡

### GH-1 服务端历史列表与提交详情

- 状态：`done`
- 依赖：无（spec 转 `ready`）
- 目标：让 `GET /git/log` 带 `parents` / `refs`，并新增 `GET /git/commits/:hash` 返回第一父基准的项目内文件列表。
- 交付物：
  - `GitLogView` 扩展与 `GitCommitView` 类型、hash schema（`packages/shared/src/git.ts`）；
  - `parseLog` 扩展、`parseCommitFiles`（`--name-status -z`，含重命名 / 复制 / 空格 / 中文）、空树 OID 获取与缓存（`packages/resources/src/git`）；
  - `GitManager.commit` 与路由 `apps/server/src/api/git.ts`；可达性校验（`rev-parse --verify` + `merge-base --is-ancestor`）；
  - 子目录项目的 `--relative` / `--full-history` 作用域；
  - 2000 文件上限与 `filesTruncated`。
- 验收：
  - spec A1、A2、A3、A6、A8（详情部分）、A11（不取锁、不产生资源动作）通过；
  - `--full-history` PoC 结论写入契约；若合并被路径简化吞掉，按 plan R-1 记录并处理，不静默通过；
  - REST 只增字段，既有 `/git/log` 消费方不受影响。
- 测试：
  - `packages/resources`：`parseLog` 0/1/2 父提交、refs、控制字符、空输入；`parseCommitFiles` 的 A/M/D/R/C/T、NUL、空格与中文路径、2000 上限；
  - `apps/server/test/git/history.test.ts`：真实临时仓库的线性 / 合并 / 纯合并 / 根提交 / 120 提交分页 / 空仓库 / 子目录项目 / 失效 hash / 非法 hash / 401 / `FORBIDDEN`；
  - 只读断言：读取前后 `git status --porcelain=v2` 与 HEAD 不变，`resource_actions` 无新增行。
- 涉及路径：
  - `packages/shared/src/git.ts`
  - `packages/resources/src/git/index.ts`、`packages/resources/src/index.ts`
  - `apps/server/src/modules/git/manager.ts`、`apps/server/src/api/git.ts`
  - `apps/server/test/git/history.test.ts`、`apps/server/test/git/manager.test.ts`
- 备注：本任务不接线 UI；`refs` 只作展示字段，不参与身份或过滤。
- 实施结果（2026-11-28）：`--full-history -- .` PoC 通过——子目录项目下列表排除仅触及兄弟目录的提交，且带入项目文件的合并提交仍出现；结论已写入 `m2-resources.md` §5。测试 8 项通过（含 2001 文件截断）。
- 偏差：产品当前没有「会话属于某项目」的授权模型（项目为单机共享资源），A7 的 `FORBIDDEN` 不适用；未认证返回 401，未知项目沿用既有 `NOT_FOUND`，与其它 Git 路由一致。未新增授权面。

### GH-2 单文件修订 diff

- 状态：`done`
- 依赖：GH-1
- 目标：新增 `GET /git/commits/:hash/diff?path=`，返回该提交相对 `base` 的单文件 patch。
- 交付物：
  - `GitCommitDiffView` 类型与查询 schema（`path`、可选 `origPath`）；
  - `GitManager.commitDiff`：`--literal-pathspecs`、`--no-ext-diff`、`--no-textconv`、`--no-color`、`--relative`、`--find-renames`，numstat 判二进制，1 MiB 上限转 `truncated`；
  - 路径校验复用 `validateGitPath`，`origPath` 同样校验。
- 验收：
  - spec A4、A8（diff 部分）通过；
  - 重命名条目按旧 + 新两个 pathspec 取 patch；删除条目返回完整删除 patch；跨项目重命名按新增处理；
  - 二进制返回 `binary=true` + 空 diff；超限返回 `truncated=true` + 空 diff，均不返回半截内容。
- 测试：
  - 真实仓库：修改 / 删除 / 重命名 / 复制 / 二进制 / 超 1 MiB / 路径越界 / `origPath` 越界 / 非法 hash / 失效提交；
  - 断言响应不含 stderr 与绝对路径。
- 涉及路径：
  - `packages/shared/src/git.ts`
  - `packages/resources/src/git/index.ts`
  - `apps/server/src/modules/git/manager.ts`、`apps/server/src/api/git.ts`
  - `apps/server/test/git/history.test.ts`
- 备注：不新增错误码；超限不走 `PAYLOAD_TOO_LARGE`，改用 `truncated` 标志。
- 实施结果（2026-11-28）：修改 / 删除 / 重命名（旧 + 新 pathspec）/ 二进制 / 1.2 MB 文本 / `path` 与 `origPath` 越界 / 非法 hash / 不可达提交全部按预期；二进制返回 `binary=true` + 空 `diff`。

### GH-3 历史面板与文件列表

- 状态：`done`
- 依赖：GH-1
- 目标：Git 资源区增加「更改 / 历史」分段，展示提交列表并可展开文件列表。
- 后续偏差：2026-11-28 [114](../114-git-resource-tabs/spec.md) 把入口改为资源区同层三项「文件 / 更改 / 历史」，删除 Git 面板内的第二层分段；`GitHistoryList` 与懒加载 / 缓存 / 分页行为不变，测试迁到 `gitHistoryPanel.test.tsx` 与 `resourceTabs.test.tsx`。
- 交付物：
  - `GitHistoryList` 组件：subject / 作者 / 相对时间 / 短 hash / 合并徽标 / ref 徽标；加载更多与到底提示；空仓库、非仓库、失败与重试；
  - `GitPanel` 分段接线，历史与更改互不影响；
  - `useInfiniteQuery` 分页 + hash 去重；展开懒加载与折叠缓存；切换项目重置；
  - `apps/web/src/features/git/api.ts` 读函数；Mock / Demo 模式不提供历史分段。
- 验收：
  - spec A1、A2、A6、A9、A10 的界面部分通过；
  - 历史接口失败时「更改」分段仍可用；
  - 提示遵循统一消息反馈：动作结果用 `Toast`，区域失败就地展示。
- 测试：
  - 组件测试：分段切换、合并徽标、ref 徽标、展开懒加载、折叠再展开不重复请求、加载更多、到底、空仓库、非仓库、请求失败、切项目重置；
  - 切换「更改 / 历史」不丢失已输入的提交信息。
- 涉及路径：
  - `apps/web/src/features/git/GitHistoryList.tsx`、`GitHistoryList.test.tsx`
  - `apps/web/src/features/git/api.ts`
  - `apps/web/src/components/sections/GitPanel.tsx`
  - `apps/web/src/components/layout/ProjectResourceSidebar.test.tsx`
- 备注：本任务文件行点击只占位或禁用，Diff 打开在 GH-4 接线，避免半个功能跨任务。

### GH-4 修订 Diff 视图、持久化迁移与契约同步

- 状态：`done`
- 依赖：GH-2、GH-3
- 目标：点开文件打开该提交的修订 Diff，并与工作区 Diff 身份隔离；同步契约与持久化迁移。
- 交付物：
  - `WindowTab.git` 改为 `worktree | commit` 判别联合；`windowStore.open` 与 viewKey（`diff:<projectId>:worktree:<path>` / `diff:<projectId>:<commit>:<path>`）；
  - 持久化版本 4 → 5 与迁移（补 `kind`、按 `tab.git` 重建 viewKey、丢弃未知 `git.kind`）；
  - `DiffView` 按 `kind` 分流，标题含 `@ <shortHash>`；`readGitCommitDiff`；
  - 历史面板文件行接线打开；提交 / 切分支 / 推拉后刷新历史；
  - 契约与文档：`m2-resources.md`、`rest-api.md`、`resource-views.md`、`known-limitations.md`、`078` 后续工作流状态。
- 验收：
  - spec A5、A7（前端表现）、A8（失效提交提示）、A9（切换分支后刷新）通过；
  - 同一文件两个提交 + 工作区 diff 三个视图并存，刷新后仍各自正确；
  - 旧布局迁移后仍可打开，不出现指向不存在修订的 Tab；
  - `pnpm check`、`pnpm build`、定向 `pnpm test:e2e` 通过，未运行项如实记录。
- 测试：
  - `windowStore`：v4 → v5 迁移、viewKey 重建、未知 `git.kind` 过滤、路径含 `:` 时不截断；
  - `DiffView`：kind 分流、标题、二进制 / 截断文案；
  - 认证 Chromium：打开历史 → 展开 → 点开文件 → 三视图并存 → 刷新恢复；
  - 契约检查：文档中的路径、字段、viewKey 与实现一致。
- 涉及路径：
  - `apps/web/src/lib/windowTypes.ts`、`apps/web/src/stores/windowStore.ts`
  - `apps/web/src/features/windows/DiffView.tsx`、`apps/web/src/features/git/api.ts`
  - `apps/web/src/components/sections/GitPanel.tsx`
  - `docs/contracts/m2-resources.md`、`docs/contracts/rest-api.md`、`docs/contracts/resource-views.md`
  - `docs/known-limitations.md`、`specs/078-git-workflow/spec.md`
- 备注：迁移只补字段、不解析旧 viewKey 字符串；失败时保留窗口、只丢弃无法识别的 Tab。
- 实施结果（2026-11-28）：`WindowTab.git` 已是 `worktree | commit` 判别联合；viewKey 为 `diff:<projectId>:worktree:<path>` / `diff:<projectId>:<commit>:<path>`；持久化版本 5，v4 迁移补 `kind` 并按 `git` 重建 key，未知 `kind` 只丢该 Tab（6 项 `windowLayout` 测试）。`DiffView` 按 kind 分流，修订标题显示 `@ <shortHash>`，二进制 / 截断 / 空改动文案独立，「打开工作区文件」只在工作区视图出现。
- 验证：`windowLayout` 6 项、`DiffView` 2 项、`GitHistoryList` 6 项、`gitPanel` 10 项、`ProjectResourceSidebar` 3 项通过；新增认证 Chromium 用例「打开历史 → 展开合并 / 普通提交 → 打开两个修订与工作区 Diff → 三个 Tab 并存 → 刷新恢复」通过（`git.spec.ts`，5.4 s）。同文件既有用例仍因 2026-11-20 起 Toast 改为固定宿主层、而断言 alert 自身 `position: fixed` 失败（既有问题，未改断言，见 Q-096）。
