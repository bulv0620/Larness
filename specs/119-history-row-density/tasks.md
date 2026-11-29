# 任务：历史行信息密度重排

> 状态：`todo | in_progress | blocked | review | done | dropped`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| HD-1 | ref 默认名额收紧到 1 与纯函数用例 | 117 done | `done` |
| HD-2 | 行结构重排：合并图标、标题提级、元信息、展开态与偏移 | HD-1 | `done` |
| HD-3 | 组件测试与认证 E2E 查询同步 | HD-2 | `done` |
| HD-4 | 契约同步与整仓验证 | HD-3 | `done` |

## 任务卡

### HD-1 ref 默认名额收紧到 1

- 状态：`done`
- 依赖：117 done
- 目标：把唯一的名额留给 `HEAD -> …`，其余折叠。
- 交付物：`historyRefs.ts` 的 `MAX_HISTORY_REFS = 1` 与注释；`historyRefs.test.ts` 更新默认样本期望，`dedupes` 用例显式传 `2` 以继续验证多名额路径。
- 验收：7 项纯函数用例通过；`> 1` 个 ref 时 `shown` 只有 1 个、其余进入 `hidden`。
- 测试：`pnpm --filter @larness/web test:file src/features/git/historyRefs.test.ts`。

### HD-2 行结构重排

- 状态：`done`
- 依赖：HD-1
- 目标：标题优先，合并标记不占标题槽位，展开行可辨认。
- 交付物：
  - 合并提交：标题前 10px `GitMerge` 图标，`data-testid="commit-merge"`、`title="合并提交"`、`aria-hidden` 图标 + `sr-only` 文本；元信息行删除合并文字。
  - 标题：`text-[11px] text-ink` + `title={subject}`。
  - 元信息：`text-[10.5px]`，`shortHash` · 作者 + `ml-auto tabular-nums` 时间。
  - 展开态：`bg-accent-soft` + 左缘 2px `bg-accent` 色条（`aria-hidden`）。
  - 箭头 10px、`gap-1`、`SUBJECT_OFFSET = 24`；胶囊最宽 88px，`+N` 去边框。
- 验收：泳道图与轨道列、`aria-hidden`、展开 / 收起、文件行点击行为不变。
- 测试：组件测试 + 认证 E2E 定向复跑。

### HD-3 测试同步

- 状态：`done`
- 依赖：HD-2
- 交付物：`GitHistoryList.test.tsx` 改为查询 `commit-merge` 的 title、断言 `+N` 折叠、标题 `title`、元信息不含合并文字、缩进 `lanes × 10 + 24`；`e2e-auth/git.spec.ts` 改为 `getByTestId("commit-merge")` 并保留几何断言。
- 验收：13 项组件用例全部通过；认证 E2E 历史用例通过。
- 测试：组件定向 + 认证 E2E。

### HD-4 契约同步与整仓验证

- 状态：`done`
- 依赖：HD-3
- 交付物：
  - `docs/contracts/m2-resources.md`：行布局改为单胶囊、合并图标、展开态与 24px 偏移；
  - `docs/known-limitations.md`：ref 上限改为 1、胶囊最宽 88px；
  - `specs/117-history-row-layout/spec.md`：注明 R-4 / R-5 由 119 取代；
  - `docs/open-questions.md` Q-106、`ROADMAP.md` 8.43、`specs/README.md`、`STATUS.md`。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 验收记录

- **流程偏差**：本切片由试版转正。用户 2026-11-29 要求「先按这版提交」，实现与测试在同一次改动内完成，**没有单独记录红状态**；行为由 13 项组件用例、7 项纯函数用例与认证 E2E 覆盖，但不等同于测试先行记录。
- **组件**：`GitHistoryList.test.tsx` 13/13；`historyRefs.test.ts` 7/7。
- **认证 E2E**：`git.spec.ts -g "history"` 通过（5.6s）；合并标记按 `data-testid="commit-merge"` 与 `title="合并提交"` 断言，行高 24–48px、圆点居中、相邻行相接、轨道 2 列等几何断言保留。用 `LARNESS_E2E_PORT=3340` / `LARNESS_E2E_WEB_PORT=5276`，未停本机 3210 实例；日志中 3211 预览网关 `EADDRINUSE` 为既有占用，不影响该用例。
- **整仓**：`pnpm check` 退出码 0（biome 835 文件；server 195 文件 / 1083 通过 / 15 跳过；web 60 文件全绿）；提交前一次较早的全量里 `m2-poc` 原生 watcher 用例超时，单文件复跑 4/4 通过、末次全量亦全绿，属既有脆用例。`pnpm build` 通过。`pnpm test:e2e` 26/26。
- **未覆盖**：未做像素级 / 截图比对；深浅色、280px 窄侧栏与多分支下的观感待人工确认。未在 Windows / Ubuntu 复跑。
