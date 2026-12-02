---
id: 113-git-history
title: Git 历史浏览：提交、合并与单文件修订
milestone: 发布后
status: done
depends_on: [030-dev-resources, 078-git-workflow]
owners: []
created: 2026-11-28
updated: 2026-12-02
---

# 113 Git 历史浏览：提交、合并与单文件修订

> 状态：`done`（2026-11-28 实现，2026-12-02 用户确认实机目视通过）。人类按推荐默认确认 Q-097～Q-101，见 §13。
> 图（提交泳道 / 分支拓扑）明确不在本切片：只做「列表 → 文件 → 那一次 diff」的只读链路。
> **入口形态已被 [114](../114-git-resource-tabs/spec.md) 取代（2026-11-28）**：历史提升为资源区同层分段「文件 / 更改 / 历史」，不再有 Git 面板内的第二层分段；R-14 的「分段」按同层 Tab 理解，其余数据、只读与 Diff 身份要求不变。
> 相关契约：[M2 资源契约](../../docs/contracts/m2-resources.md) §5 / §21 / §22、[资源视图契约](../../docs/contracts/resource-views.md) §2、[REST 摘要](../../docs/contracts/rest-api.md) §8。

## 1. 背景与问题

Git 资源区目前只能看工作区和暂存区：`GitPanel` 展示 status / diff / 提交 / 分支 / 推拉，Diff Tab 只能表达 `{ path, staged }`。历史能力留下的痕迹只有一个未接线的读接口：`GET /api/projects/:id/git/log`、`GitLogView` 与 `readGitLog` 已存在，但前端没有任何调用方，`parseLog` 也没有单元测试。

用户在真实使用中的诉求很具体：

1. 想看这个项目过去的提交和合并记录；
2. 点开一条记录，看它改了哪些文件；
3. 点开文件，看那一次的具体改动。

当前缺口：

- **列表字段不足**：`GitLogView` 只有 hash / 作者 / 时间 / subject，没有 `parents`，前端无法区分合并提交；也没有 ref 装饰，看不出哪条是 `HEAD -> main` 或某个 tag。
- **没有提交详情**：「某次提交改了哪些文件」没有接口。`diff` 只比较 index 与 worktree，没有「任意提交相对其父提交」的读路径。
- **排序与作用域未定义**：`manager.log` 使用默认顺序，也没有把项目是仓库子目录的情况纳入（`git log` 默认返回整个仓库历史，与项目根的授权范围不一致）。
- **Diff 身份冲突**：`git-diff` Tab 的 viewKey 是 `diff:<projectId>:<path>`，同一文件先后看两个提交会复用同一个 Tab 并互相覆盖，无法表达「a.ts 在 C1」和「a.ts 在 C2」。
- **合并提交语义未定义**：Git 对 merge 的默认 patch 是 combined diff，经常为空；不定义基准会得到「点开合并记录什么都没有」的错误印象。

不做会怎样：用户仍然只能看「现在有什么没提交」，要看历史必须切到终端敲 `git log` / `git show`，与「资源区不依赖模型、独立可用」的方向相反。

## 2. 目标

- G-1：Git 资源区提供「历史」视图，按当前分支列出提交（含合并提交），按拓扑顺序、分页加载。
- G-2：展开任一提交，看到该提交相对第一父提交、且位于项目目录内的文件变更列表。
- G-3：点开文件，看到该文件在该提交中的修订差异；同一文件的不同提交、以及工作区 Diff，是互不覆盖的独立视图。
- G-4：整条链路只读：不取项目写锁、不创建审批、不修改 HEAD / index / worktree、不写数据库。
- G-5：失败可恢复且可解释：提交失效、Git 不可用、非仓库、二进制、超限截断都有稳定表现，不影响「更改」分段和现有 Git 写操作。
- G-6：契约同步：REST 摘要、M2 Git 读接口、Diff Tab 身份、Web 布局持久化迁移一次写清，不留「代码和文档各说一套」。

## 3. 非目标

- NG-1：不画提交泳道图 / 分支拓扑，不做 incoming / outgoing 标记，不做任意两提交比较。**（2026-11-28 由 [116](../116-git-lane-graph/spec.md) 部分取代：历史列表已增加装饰性泳道图；incoming / outgoing 与两提交比较仍不做。2026-12-02 由 [134](../134-git-graph-removal/spec.md) 移除泳道图，NG-1 恢复生效。）**
- NG-2：不提供历史搜索、按作者 / 路径 / 日期过滤，不做 `--all` 或分支选择器（只列当前分支 HEAD 可达的提交）。
- NG-3：不提供任何历史写操作：checkout / detached HEAD / revert / cherry-pick / reset / tag / 删除分支都不做。
- NG-4：不显示提交正文（body）、签名验证、blame、VSCode 风格的本地文件历史（Local History）。
- NG-5：不显示每文件增删行数，不提供「整个提交的合并 patch」，不做虚拟滚动。
- NG-6：不新增 Agent 工具、模型 schema、system prompt 或模型可见能力；不改变现有 `git_log` 类工具状态（082 K-4 已从 Profile 移除）。
- NG-7：不改认证、设备准入、项目授权、资源动作审批与项目锁语义；不新增监听端口或 IPC 方法。
- NG-8：不在 Mock / Demo 模式伪造历史数据（`DemoGitPanel` 保持现状，不用假提交冒充真实能力）。
- NG-9：不新增运行时或前端依赖；不加数据库表 / 列 / 迁移。

## 4. 用户故事

- 作为项目使用者，我希望不离开工作区就能回答「这个功能是哪次提交引入的、当时改了什么」。
- 作为排查线上问题的用户，我希望看到合并记录以及合并实际带进来的文件改动，而不是只有 `Merge branch ...` 一行。
- 作为审阅者，我希望同一个文件在不同提交的 diff 能并排比较，而不是互相覆盖。
- 作为安全负责人，我希望历史读取只读、不取写锁、不放过项目目录之外的路径或提交信息。
- 作为使用大仓库的用户，我希望历史列表能分页，单次读取有上限而不是卡住界面。

## 5. 验收场景

### A1 浏览当前分支的提交与合并记录

```gherkin
Given 真实临时仓库，main 上依次有 initial、feature 上的两个提交、merge 提交、后续提交
And 项目根等于仓库根
When 打开 Git 资源区并切到「历史」
Then 列表从 HEAD 向前按拓扑顺序展示，父子关系不会倒挂
And 合并提交带合并标记，位于该分支的合并位置
And 合并进来的侧支提交同样出现在列表内
And 每行显示 subject、作者、相对时间与短 hash
```

### A2 展开合并提交

```gherkin
Given 合并提交 M，第一父 P1、第二父 P2，M 相对 P1 只改了 src/a.ts
When 展开 M
Then 文件列表只有 src/a.ts，状态为修改
And 纯合并（相对第一父没有额外改动）展开后显示「该合并未引入额外文件改动」，不显示空表或错误
And 不切换到第二父或合并前状态去拼凑差异
```

### A3 根提交相对空树

```gherkin
Given 仓库只有一个根提交 R，包含 a.txt
When 展开 R 并点开 a.txt
Then 文件列表含 a.txt，状态为新增
And diff 显示相对空树的新增内容
```

### A4 单文件修订 diff 的状态覆盖

```gherkin
Given 提交 C 修改 a.ts、删除 b.ts、把 c.ts 重命名为 d.ts，另有二进制文件 logo.png
When 依次点开这些文件
Then 每项打开 Diff 窗口，标题包含文件路径与该提交的短 hash
And 删除项显示完整删除 patch，重命名项以旧路径为基准显示改动
And logo.png 显示为二进制文件，不渲染乱码
And 超过 1 MiB 的 patch 显示已截断，不返回半截内容当完整内容
```

### A5 视图身份隔离

```gherkin
Given 已打开 a.ts 在 C1 的修订 diff，且工作区对 a.ts 也有未提交改动
When 打开 a.ts 在 C2 的修订 diff，再打开 a.ts 的工作区 diff
Then 三个视图各自独立，Tab 不合并、不互相覆盖
And 关闭其中一个不影响其余视图
And 刷新页面后布局恢复，三个视图仍指向各自的修订
```

### A6 项目是仓库子目录

```gherkin
Given 仓库根同时包含 apps/web 与 apps/server，项目根为 apps/web
When 查看历史并展开任意提交
Then 列表只包含触及 apps/web 的提交，文件路径相对项目根
And 不出现 apps/server 或仓库根相对路径，也不出现点不开的兄弟目录条目
And 合并提交不会因为路径限定被静默丢弃
```

### A7 未认证与越权

```gherkin
Given 未认证客户端，或已认证但会话不属于该项目的客户端
When 请求 git/log、git/commits/:hash、git/commits/:hash/diff
Then 前者 401、后者 FORBIDDEN
And 响应体不包含任何提交信息、文件路径或仓库内容
And 拒绝不写入 commit 正文、patch 或服务器绝对路径
```

### A8 失效或伪造的提交

```gherkin
Given 客户端传入非十六进制、长度不符或被篡改的 hash
When 请求详情或 diff
Then 返回 VALIDATION_ERROR，不执行 Git
Given 提交曾存在，但已被强制推送 / 变基 / GC 移除
When 请求详情或 diff
Then 返回 GIT_UNAVAILABLE，界面提示「该提交已不在本地仓库，请刷新历史」
And 不回传 stderr、内部路径或凭据
```

### A9 分页、去重与切换分支

```gherkin
Given 仓库有 120 个提交，默认每页 50 条
When 连续加载更多直到末尾
Then 每页不重复同一 hash，末尾显示「没有更多」
And 期间新增提交导致页偏移时，按 hash 去重后重新拉取，不出现重复行
When 切到另一分支再切回
Then 列表按新分支重建，不混入旧分支条目，展开状态与滚动位置不跨分支泄漏
```

### A10 历史不可用不影响现有 Git 功能

```gherkin
Given 主机没有 Git 二进制，或当前项目不是 Git 仓库
When 打开 Git 资源区
Then 历史分段显示能力不可用提示，不显示假数据
And 「更改」分段、暂存 / 提交 / 分支 / 推拉保持原有行为与错误提示
```

### A11 只读副作用

```gherkin
Given 仓库干净，且没有进行中的写操作
When 反复查看历史、展开提交、打开多个修订 diff
Then HEAD、index、worktree 与 status 快照均不变，不产生新提交
And 不创建资源动作记录、不获取项目写锁
And 与 Agent 的写 Turn 并发时，历史读取不阻塞写 Turn，写 Turn 也不使历史读取失败
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | `GET /api/projects/:id/git/log` 在原字段上追加 `parents: string[]` 与 `refs: string[]`，保持 `{ items }` 形状、`limit ≤ 100` 与 `cursor` 分页；只增字段，不改既有字段语义。 |
| R-2 | MUST | 日志必须按拓扑顺序从当前 HEAD 出发，合并提交必须出现在列表内；不得使用会因路径简化静默丢弃合并提交的实现而不加处理。 |
| R-3 | MUST | 项目根是仓库子目录时，列表只包含触及项目目录的提交；路径与文件名以项目根为基准。 |
| R-4 | MUST | 空仓库 / 没有 HEAD 时返回空列表，不返回错误、不显示假提交。 |
| R-5 | MUST | 新增 `GET /api/projects/:id/git/commits/:hash`：返回提交元数据、`base`（第一父；根提交为 `null`）与项目内文件列表。 |
| R-6 | MUST | 文件列表相对第一父提交计算；根提交相对空树；合并提交不做 combined diff，也不对第二父另出结果。 |
| R-7 | MUST | 文件条目包含 `path`、`origPath`、`status`（added / modified / deleted / renamed / copied / typechange / unknown），重命名与复制保留旧路径。 |
| R-8 | MUST | 文件列表有上限（2000 条），超出时返回 `filesTruncated=true` 并提示，不返回部分列表却自称完整。 |
| R-9 | MUST | 新增 `GET /api/projects/:id/git/commits/:hash/diff?path=`：返回 `{ path, commit, base, origPath, diff, binary, truncated }`，只比较该提交与其 `base` 中的该路径。 |
| R-10 | MUST | 重命名条目按旧路径与新路径一起构造 pathspec，patch 显示重命名与内容改动；删除条目仍返回完整删除 patch。 |
| R-11 | MUST | 修订 diff 沿用 1 MiB 上限、二进制标志与截断标志；超限返回 `truncated=true` 与空 diff，不截断后当完整内容展示。 |
| R-12 | MUST | `hash` 只接受完整 40 或 64 位小写十六进制；其余返回 `VALIDATION_ERROR`。提交不存在或不可达返回 `GIT_UNAVAILABLE`，使用稳定文案，不携带 Git stderr。 |
| R-13 | MUST | 所有历史读操作沿用现有鉴权、项目解析、`GIT_OPTIONAL_LOCKS=0`、`--no-ext-diff --no-textconv --no-color` 与路径校验；不取项目写锁、不创建资源动作、不新增审计成功事件。 |
| R-14 | MUST | Web Git 资源区增加「更改 / 历史」分段；历史分段展示提交列表（subject、作者、相对时间、短 hash、合并徽标、ref 徽标）。 |
| R-15 | MUST | 展开提交行懒加载文件列表，同一会话内重复展开不重复请求；多个提交可同时展开；切换项目重置全部展开状态。 |
| R-16 | MUST | 点开文件打开修订 Diff 视图；标题含路径与短 hash；同一提交同一文件复用同一视图，不同提交或工作区互不复用。 |
| R-17 | MUST | 历史列表支持「加载更多」与到底提示；提交成功、切换分支、pull / push 完成后刷新历史；按 hash 去重。 |
| R-18 | MUST | 失败与状态提示遵循[统一消息反馈](../../docs/architecture/ui-feedback.md)：动作结果用 `Toast`，区域级失败就地展示，字段校验留在原位；历史失败不得使「更改」分段不可用。 |
| R-19 | MUST | 不新增依赖、不新增数据库迁移；Web 布局持久化版本从 4 升到 5，旧 Diff Tab 迁移为工作区身份，旧布局不得丢失或指向不存在的修订。 |
| R-20 | MUST | 契约同步更新：`docs/contracts/m2-resources.md`（Git 读接口、提交详情、Diff Tab 身份）、`docs/contracts/rest-api.md`（资源接口摘要）、`docs/contracts/resource-views.md`（kind 与身份）。 |

## 7. 接口与契约变更

### 7.1 REST

| 方法 / 路径 | 输入 | 输出 |
|---|---|---|
| GET `/api/projects/:id/git/log` | `limit ≤ 100`（默认 50）、`cursor ≥ 0` | `{ items: GitLogView[] }`（字段扩展） |
| GET `/api/projects/:id/git/commits/:hash` | 完整 OID | `GitCommitView` |
| GET `/api/projects/:id/git/commits/:hash/diff` | `path`（必填）、`origPath`（可选，重命名源） | `GitCommitDiffView` |

全部为只读 GET，沿用现有会话 Cookie 鉴权与 CSRF 规则（GET 不要求 CSRF）；不新增 WS 事件、IPC 方法或配置键。

### 7.2 类型

```ts
interface GitLogView {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  timestamp: number;
  subject: string;
  parents: string[]; // 新增：完整 OID，按 Git 顺序；长度 > 1 即合并提交
  refs: string[];    // 新增：装饰短名（如 "HEAD -> main"、"tag: v0.5.0"），只作展示
}

interface GitCommitView {
  hash: string;
  shortHash: string;
  parents: string[];
  base: string | null; // 第一父；根提交为 null
  author: string;
  email: string;
  timestamp: number;
  subject: string;
  filesTruncated: boolean;
  files: {
    path: string;
    origPath: string | null;
    status: "added" | "modified" | "deleted" | "renamed" | "copied" | "typechange" | "unknown";
  }[];
}

interface GitCommitDiffView {
  path: string;
  commit: string;
  base: string | null;
  origPath: string | null;
  diff: string;
  binary: boolean;
  truncated: boolean;
}
```

`refs` 只用于展示文案，不构成资源身份、不可点击过滤；`email` 沿用现有字段，不新增暴露面。查询 schema 与视图类型放在 `packages/shared/src/git.ts`，解析与命令构造放在 `packages/resources/src/git`，编排放在 `GitManager`，与现有分层一致。

### 7.3 Diff Tab 身份与持久化迁移

当前契约（`m2-resources.md` §21）：`kind=git-diff` + `{ path, staged }`，按 `projectId + path` 复用。本切片改为：

```ts
type GitTabTarget =
  | { kind: "worktree"; path: string; staged: boolean }   // 现有工作区 / 暂存 diff
  | { kind: "commit"; path: string; commit: string; base: string | null; origPath: string | null };

// viewKey
// worktree: diff:<projectId>:worktree:<path>
// commit:   diff:<projectId>:<commit>:<path>
```

- `WindowTab.git` 改为上述判别联合；`windowStore.open` 的 `git` 入参与 viewKey 同步。
- `windowStore` 持久化版本 4 → 5；迁移把旧 `{ path, staged }` 补成 `{ kind: "worktree", ... }`，并用 `tab.git` 重建 viewKey（不解析旧字符串，避免路径含 `:` 时截断错误）。
- 缺少 `git` 元数据的旧 Tab 仍按现有规则丢弃；迁移不得让旧布局指向不存在的修订。
- 工作区 Diff 的既有去重语义不变：`staged` / worktree 仍共享同一文件身份。

### 7.4 错误码

不新增错误码，复用：

| 情况 | 码 | 说明 |
|---|---|---|
| hash 格式非法、path 越界或非法 | `VALIDATION_ERROR` | 400；不执行 Git |
| 提交不存在 / 不可达 / 浅克隆缺失 | `GIT_UNAVAILABLE` | 稳定文案；UI 提示刷新历史 |
| 非仓库、Git 未安装、项目不可读 | `GIT_UNAVAILABLE` | 沿用现有映射 |
| 输出超限 | `truncated` 标志 | 不返回 `PAYLOAD_TOO_LARGE` 给历史 diff，改为空 diff + 标志 |
| 超时 | `GIT_CONFLICT` | 沿用现有 classify；UI 提示重试 |

### 7.5 文档

必须同步：

- `docs/contracts/m2-resources.md`：§5 Git 读接口表补两个新路径与字段；§21 Diff Tab 身份段落改写；新增一小节记录合并 / 根提交的基准语义。
- `docs/contracts/rest-api.md` §8：资源接口摘要补历史读取条目。
- `docs/contracts/resource-views.md` §2：`WindowTab.git` 判别联合与 viewKey 规则。
- `docs/known-limitations.md`：明确无泳道图、无历史写操作、无 blame / 本地历史、无增删行数。
- `specs/078-git-workflow/spec.md` §后续工作流中的「历史」由本切片承接（只改状态说明，不改需求）。

## 8. 数据与迁移

- 无数据库表 / 列 / 索引变更，`schemaVersion` 不变，无服务端迁移。
- 客户端 `localStorage` 键仍为 `larness.windows.v2`，持久化版本 4 → 5；迁移是纯本地数据，可回退：旧版本读到高版本布局时按现有 `migrateWindowLayout` 行为处理，不得崩溃。
- 降级：新版本写的 `git.kind = commit` 旧版本不认识时，最坏情况是丢弃该 Tab；不得导致整个布局丢失或渲染异常（迁移函数需要过滤未知 `git.kind`）。
- 备份 / 恢复 / 更新流程不变。

## 9. 安全、权限与审计

- **身份与授权**：三个读接口必须先解析活会话（现有 `resolveActiveSession`），再经 `GitManager.#project` 解析项目根；未授权项目返回 `FORBIDDEN`，不因「只是只读」放宽。
- **路径边界**：`path` / `origPath` 走现有 `validateGitPath`（拒绝绝对路径、NUL、`.` / `..`、`.git`、越界）；文件列表由 `--relative` 限制在项目目录，不把仓库兄弟目录内容带进响应。
- **提交边界**：只接受完整 OID，且只接受 HEAD 可达的提交（`rev-parse --verify <hash>^{commit}` + `merge-base --is-ancestor` 或等价检查），避免用 hash 探测仓库内任意对象。
- **只读不取锁**：历史读取不获取 `ProjectWriteLock` / `ProjectLease`，避免「看历史」阻塞 Agent 写 Turn；反过来写 Turn 也不影响读取。
- **不执行外部代码**：沿用 `--no-ext-diff` / `--no-textconv`；不运行 hooks、不执行 `.gitattributes` 中的外部 diff 驱动；`shell:false`，不拼命令字符串。
- **秘密与输出**：响应只含提交元数据与 patch；patch 与 subject 都按不可信文本渲染为纯文本（不使用 `dangerouslySetInnerHTML`）；日志不记录 patch 正文、提交正文或完整路径列表；不返回 stderr 原文。
- **审计**：沿用现有「失败即 `git.denied`」路径（`VALIDATION_ERROR` 不写），不新增成功审计事件，避免翻历史刷满审计表。
- **失败关闭**：提交无法验证为可达时按不可用处理，不猜测父提交、不回退到工作区 diff。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 空仓库 / 无 HEAD | 返回空列表 | 「还没有提交」；不显示加载失败 |
| 非 Git 仓库 / 无 Git | 历史分段不可用，其他分段照常 | 「Git 暂不可用」；不显示假数据 |
| 提交被 force-push / 变基移除 | `GIT_UNAVAILABLE`，不重试 | 「该提交已不在本地仓库，请刷新历史」 |
| hash 非法或 path 越界 | `VALIDATION_ERROR`，不执行 Git | 通用参数错误文案；不回显输入原文 |
| 纯合并提交 | 返回空 `files` | 「该合并未引入额外文件改动」 |
| 根提交 | `base=null`，相对空树 | 文件列表正常，diff 为新增 |
| 重命名 / 复制 | 保留 `origPath`，按两路径取 patch | 文件行显示 `旧 → 新` |
| 重命名源在项目外 | 按新增处理（`--relative` 语义） | 显示为新增，不报错 |
| 二进制文件 | `binary=true`、`diff=""` | 「二进制文件」提示 |
| patch 超 1 MiB | `truncated=true`、`diff=""` | 「差异过大，已截断」 |
| 提交文件数超 2000 | `filesTruncated=true` | 「仅显示前 2000 个文件」 |
| Git 超时（30s） | `GIT_CONFLICT` | 「读取超时，请重试」 |
| 加载更多失败 | 保留已加载内容 | 就地错误 + 重试；不清空列表 |
| 切分支后页码失效 | 列表重建、按 hash 去重 | 不出现重复行或混入旧分支条目 |
| 布局版本升级 | 迁移为工作区身份 | 旧 Diff Tab 仍可打开，指向工作区 |
| 历史请求与写 Turn 并发 | 读取不取锁；写操作照常 | 双方都不因对方失败 |
| 会话在请求过程中过期 | 现有 `run()` 二次校验拒绝 | 401；前端回到登录态 |
| Mock / Demo 模式 | 不提供历史分段 | 不显示伪造提交 |

## 11. 可观测性

- **日志**：沿用 pino + `requestId`；历史读取失败记录 `code` 与 `projectId`，不记录 patch、提交正文或文件清单。
- **指标 / 状态**：不新增指标；列表与详情的 `truncated` / `filesTruncated` / `binary` 通过响应字段暴露，前端必须展示而不是静默。
- **诊断**：`larness logs` / TUI 日志继续可用；错误码与 UI 文案一一对应，便于用户报告复现。

## 12. 测试计划

- **单元（`packages/resources`）**：
  - `parseLog` 的 parents / refs 解析：0 / 1 / 2 个父提交、带 tag 的 refs、subject 含 `\x1f` 与控制字符、空输入；
  - `--name-status -z` 解析：新增 / 修改 / 删除 / 重命名 / 复制 / 类型变化、含空格与中文的路径、NUL 分隔的多路径记录；
  - 路径作用域：`--relative` 过滤项目外文件、重命名跨项目边界退化为新增。
- **集成（`apps/server/test/git`，真实临时仓库）**：
  - 线性历史、侧支合并、纯合并、普通双父合并（octopus 合并不在范围）、根提交；
  - 分页边界（120 提交、page 50）、空仓库、浅克隆缺失提交；
  - 提交被 `git reset --hard` 后再次请求：`GIT_UNAVAILABLE`；
  - 二进制、超 1 MiB patch、超 2000 文件；
  - 项目为仓库子目录：列表与文件列表都不含兄弟目录；
  - 鉴权：401 / 非成员项目 `FORBIDDEN`；非法 hash 400 且不调用 Git；
  - 只读：读取前后 `git status --porcelain=v2`、HEAD、index mtime 不变；读取期间不产生 `resource_actions` 行。
- **组件（`apps/web`）**：
  - 分段切换、列表渲染、合并徽标、ref 徽标、展开懒加载与缓存、加载更多、到底提示；
  - 空仓库、非仓库、失效提交、加载更多失败；
  - 折叠再展开不重复请求；切换项目重置。
- **E2E（认证 Chromium，真实 Server + 临时仓库）**：
  - 打开历史 → 展开合并提交 → 点开文件 → Diff 窗口显示该提交内容；
  - 同一文件两个提交 + 工作区 diff 三个 Tab 并存，刷新后仍各自正确；
  - 历史接口返回 401 / `GIT_UNAVAILABLE` 时的界面表现。
- **手动 / 视觉**：
  - 浅色 / 深色主题、280px 最窄侧栏、超长 subject 截断、中文与 emoji 提交信息、合并徽标与 ref 徽标不挤压时间列；
  - 真实大仓库（本仓库）打开历史的前 100 条与一次合并提交。
- **门禁**：
  - 每个任务用 `pnpm --filter @larness/web test:file …` / `pnpm --filter @larness/server test -- …` 等定向命令；
  - 跨包（shared / resources / server / web）完成后跑 `pnpm check` 与 `pnpm build`；
  - E2E 按任务范围执行 `pnpm test:e2e`；未运行的检查如实记录，不冒充全量通过。

## 13. 开放问题

| 问题 | 推荐默认 | 需要谁决策 |
|---|---|---|
| Q-097 历史入口放在哪里？ | 现有 Git 资源区增加「更改 / 历史」分段，历史列表在面板内展开文件；不新增窗口类型、不改侧栏宽度 | 已确认 2026-11-28 |
| Q-098 合并提交的基准与空合并呈现？ | 一律相对第一父；纯合并显示「未引入额外文件改动」；不提供对第二父 / 合并前的切换 | 已确认 2026-11-28 |
| Q-099 提交范围与 ref 展示？ | 只列当前分支 HEAD 可达提交，`--topo-order`；`refs` 只作徽标展示，不提供分支切换或 `--all`；项目子目录按项目路径限定 | 已确认 2026-11-28 |
| Q-100 修订 Diff 的 Tab 身份？ | 沿用 `kind=git-diff`，`git` 改为 `worktree` / `commit` 判别联合；viewKey 带 commit；持久化版本 5，旧 Tab 迁移为 worktree | 已确认 2026-11-28 |
| Q-101 首版显示范围？ | 不显示提交正文、增删行数、blame、本地历史、任意两提交比较；不做虚拟滚动 | 已确认 2026-11-28 |

**实现门禁**：Q-097～Q-101 已于 2026-11-28 按推荐默认确认，本 spec 转 `ready`。任务拆分见 [tasks.md](tasks.md)，技术方案见 [plan.md](plan.md)。

## 14. 完成定义

- [x] Q-097～Q-101 已确认，spec 转 `ready`；
- [x] A1～A11 验收场景全部通过（A7 的 `FORBIDDEN` 按现有单机授权模型改为 401 + 未知项目 `NOT_FOUND`，见 [tasks](tasks.md#gh-1-服务端历史列表与提交详情)）；
- [x] 单元 / 集成 / 组件 / E2E 按范围通过；`pnpm check` 与 `pnpm build` 通过；未运行项如实记录；
- [x] `m2-resources`、`rest-api`、`resource-views`、`known-limitations` 已同步；
- [x] `tasks.md`、`ROADMAP.md`、`STATUS.md` 与本切片状态一致；
- [x] 无新增未授权入口、无写副作用、无依赖与数据库迁移；
- [ ] 人类评审通过。
