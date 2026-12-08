# 任务：会话右侧消息导航条

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。本切片无独立 plan：改动集中在 Web 时间线。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| NV-1 | 导航数据与纯函数用例 | — | `done` |
| NV-2 | 导航条组件与时间线接线 | NV-1 | `done` |
| NV-3 | 文档、门禁与状态回填 | NV-2 | `done` |
| NV-4 | 刻度固定间距与垂直居中 | NV-3 | `done` |
| NV-5 | 大量轮次的区间合并与测量优化 | NV-4 | `done` |
| NV-6 | 刻度视觉弱化 | NV-5 | `done` |

## 任务卡

### NV-1 导航数据与纯函数用例

- 状态：`done`
- 依赖：无
- 目标：把“哪些轮次生成刻度、刻度多长、当前是第几轮”从组件里抽成可测纯函数。
- 交付物：
  - `navigatorTurns(groups)`：过滤没有用户消息的组，取首条用户提示；
  - `navigatorLabel(text)`：折叠空白、48 字截断、自动继续标签、空文本；
  - `navigatorTickWidth(textLength)`：12–30px，随长度的平方根增长；
  - `activeNavigatorIndex(tops, scrollTop, viewportHeight, atBottom)`。
- 验收：spec G-1～G-3 与测试计划中的纯函数项。
- 测试：`apps/web/src/features/chat/navigatorModel.test.ts`。
- 涉及路径：`apps/web/src/features/chat/navigatorModel.ts`、`navigatorModel.test.ts`。

### NV-2 导航条组件与时间线接线

- 状态：`done`
- 依赖：NV-1
- 目标：在时间线右侧渲染刻度，随滚动激活，点击 / 键盘跳转，并在不需要时隐藏。
- 交付物：
  - `MessageNavigator.tsx`：溢出判定、滚动与尺寸同步、激活项、跳转、`nav` / `aria-label` / `aria-current` / `title`；
  - `Timeline.tsx`：每个轮次容器加 `data-turn-anchor`，接入导航条，跳转时解除贴底跟随；
  - 集成用例覆盖刻度数量、顺序、当前项、点击、隐藏条件与跳转后不被流式输出拽回。
- 验收：spec G-1～G-7 与全部验收场景。
- 测试：`apps/web/src/features/chat/Timeline.test.tsx`。
- 涉及路径：`MessageNavigator.tsx`、`Timeline.tsx`、`Timeline.test.tsx`。

### NV-3 文档、门禁与状态回填

- 状态：`done`
- 依赖：NV-2
- 目标：登记切片并记录验证结果。
- 交付物：
  - `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`（进行中 → 最近收口，超 10 项时把最旧一行移入 `docs/log/2026-12.md`）；
  - 本文件状态与验收记录；spec 状态改 `done`。
- 验收：`pnpm check` 退出码 0、`pnpm build` 通过；未跑的检查如实记录。
- 涉及路径：上述文档与 `docs/log/2026-12.md`。

### NV-4 刻度固定间距与垂直居中

- 状态：`done`
- 依赖：NV-3
- 目标：用户反馈“现在的实现感觉很奇怪啊，一般都是固定间距上下居中的”。把刻度从整轨弹性均分改为固定行高 + 固定间距的居中刻度堆，轨道放不下时才压缩。
- 交付物：
  - `navigatorRailMetrics(count, availableHeight)`：默认 12px 行高 + 6px 间距；放不下时先缩间距（下限 2px）再缩行高（下限 2px）；未测量（高度 ≤ 0）时回退默认值；
  - `MessageNavigator`：`justify-center` + 指标驱动的行内 `gap` 与行高，轨道高度取时间线可视高度减上下各 24px；
  - 组件用例断言居中类与行内尺寸，纯函数用例覆盖放得下 / 未测量 / 压缩 / 下限。
- 验收：spec G-9 与新增的居中验收场景。
- 测试：`navigatorModel.test.ts`、`Timeline.test.tsx`。
- 涉及路径：`navigatorModel.ts`、`navigatorModel.test.ts`、`MessageNavigator.tsx`、`Timeline.test.tsx`。

### NV-5 大量轮次的区间合并与测量优化

- 状态：`done`
- 依赖：NV-4
- 目标：用户问“消息特别多会怎么样表现”。原实现把每条刻度压到 2px 行高、给每轮单独做 `querySelector` + 布局读取，几百轮时会出现刻度糊成竖线、命中区不可点、每帧 O(n²) 测量与上百个 Tab 停靠点。
- 交付物：
  - `navigatorMaxTicks(availableHeight)`：按 14px 最小可读间距推算上限，最多 40 条，未测量时取 40；
  - `navigatorTicks(turns, maxTicks)`：不超上限时一轮一条；超出时按连续轮次均分成桶，桶内至少一轮、首尾相接，id 与点击目标取桶内第一轮，标签为“第 a–b 轮 · <摘录>”；
  - `MessageNavigator`：刻度由上述纯函数生成；每次刷新只做一次 `querySelectorAll` 并只为屏上刻度读布局；`Timeline` 用 `useMemo` 固定 `groups` / `messageTurns` 引用；
  - 用例覆盖 120 轮 → 40 条、短轨道 252px → 18 条、首末区间标签与点击跳转。
- 验收：spec G-10 与新增验收场景。
- 测试：`navigatorModel.test.ts`、`Timeline.test.tsx`。
- 涉及路径：`navigatorModel.ts`、`navigatorModel.test.ts`、`MessageNavigator.tsx`、`Timeline.tsx`、`Timeline.test.tsx`。

### NV-6 刻度视觉弱化

- 状态：`done`
- 依赖：NV-5
- 目标：用户反馈“消息导航存在感太强了，稍微弱化一下”。刻度是阅读辅助，不是第二条滚动条：未激活刻度从 `bg-ink-3/35` 收到 `/25`、悬停从 `/70` 收到 `/60`，当前刻度由 `bg-ink` 改为 `bg-ink-2`，保留 3px 与 2px 的粗细差。
- 交付物：
  - `MessageNavigator`：只改刻度配色；`bg-accent` 键盘焦点、`aria-current`、跳转、宽度与行高 / 间距规则不变；
  - `Timeline.test.tsx`：断言未激活刻度用弱化色、当前刻度用 `ink-2`，并随滚动切换。
- 验收：spec G-2。
- 测试：`apps/web/src/features/chat/Timeline.test.tsx`。
- 涉及路径：`apps/web/src/features/chat/MessageNavigator.tsx`、`Timeline.test.tsx`。

## 验收记录

- 红：`navigatorModel` 模块不存在（纯函数用例整文件无法导入）；`Timeline.test.tsx` 4 项失败——找不到 `navigation` / “消息导航”，且 `data-turn-anchor` 尚未渲染，`vi.spyOn` 拿不到锚点。隐藏条件两项在实现前即通过（没有导航自然不渲染），实现后作为反例继续通过。
- 绿：`navigatorModel.test.ts` 9/9（摘录折叠 / 48 字截断 / 自动继续 / 空文本；宽度 12–30；激活索引含底部、缺失锚点、无匹配）；`Timeline.test.tsx` 37/37（含 6 项新增：三 tick 顺序与底部激活、滚动切换激活项、点击 `scrollTo` 到 288px 且立即标记、跳转后流式输出不拽回、内容未溢出隐藏、单轮隐藏）。合计 46/46。
- 门禁：`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 499 项；server 205 文件 / 1169 通过 / 15 跳过；agent 等其余包通过），`pnpm build` 通过（server 四入口 + web Vite）。
- 首次全量 `pnpm check` 在 `test/resources/m2-poc.test.ts` 的“native watcher change”超时；单文件复跑 4/4 通过，二次全量全绿，按既有脆用例记录（见项目记忆 `test.flaky-m2-poc-watcher`），不据此宣称实现无误。
- 未跑：E2E（无后端 / 契约变化，未新增用例）、真实浏览器观感、Windows / Ubuntu。`happy-dom` 无布局几何，测试用显式 `scrollHeight` / `clientHeight` / `getBoundingClientRect` 覆盖逻辑；平滑滚动、刻度在真实视口中的位置、悬停 `title` 与窄屏 `lg` 隐藏需实机确认。
- 设计取舍：刻度在轨道内弹性均分而不是按内容高度定位，避免一条长答复把其他轮次压成一点；宽度只做粗略长度提示（`12 + round(sqrt(len) × 1.8)`，上限 30px），当前项用 2px → 3px 与 `bg-ink` 区分。跳转目标为本轮顶部下方 12px，并同步把 `pinnedRef` 置 false，避免流式 token 把视口拉回底部。**NV-4 已把“弹性均分”改为固定行高 + 固定间距的居中刻度堆**（见下条），宽度规则与跳转语义不变。
- 2026-12-05 追加（NV-4）：用户反馈刻度被拉满整条轨道、观感奇怪，期望固定间距并上下居中。红：`navigatorRailMetrics` 未导入（4 项 `ReferenceError`）、导航容器缺 `justify-center` 与行内尺寸。绿：`navigatorModel.test.ts` 13/13（新增 4 项布局指标）、`Timeline.test.tsx` 37/37，定向 50/50；`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 503 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。默认 12px 行高 + 6px 间距，整组垂直居中；轮次多到放不下时先压间距（下限 2px）再压行高（下限 2px）。未跑 E2E、真实浏览器观感与 Windows / Ubuntu；实际密度与居中位置待实机确认。
- 2026-12-05 追加（NV-5）：用户追问“消息特别多会怎么样表现”。原实现的问题：几百轮时行高压到 2px、间距 0，刻度糊成竖线且命中区只剩 24×2px；每次 `refresh` 对每一轮单独 `querySelector` + `getBoundingClientRect`，滚动帧 O(n²)；每个刻度一个 `<button>`，Tab 停靠点无上限。改为：上限按轨道高度 / 14px 与 40 条取小，超出时按连续区间合并，标签与读屏名称带“第 a–b 轮”；刷新只做一次 `querySelectorAll` 并只为屏上刻度读布局；`Timeline` 的 `groups` / `messageTurns` 加 `useMemo`。红：`navigatorMaxTicks` / `navigatorTicks` 未定义（5 项 `TypeError`），120 轮渲染出 120 个按钮（2 项断言失败）。绿：`navigatorModel.test.ts` 18/18（新增 5 项）、`Timeline.test.tsx` 39/39（新增 2 项），定向 57/57；`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E、真实浏览器观感与 Windows / Ubuntu；40 / 18 条的实机密度、合并刻度的悬停提示与点击落点需实机确认。
- 2026-12-05 追加（NV-6）：用户反馈“消息导航存在感太强了，稍微弱化一下”。刻度对比度整体下调一档：未激活 `bg-ink-3/35` → `/25`、悬停 `group-hover:bg-ink-3/70` → `/60`，当前刻度 `bg-ink` → `bg-ink-2`；3px 与 2px 的粗细差、`aria-current`、`bg-accent` 键盘焦点、宽度 12–30px、行高 / 间距、跳转与隐藏条件都不变。红：新增配色断言在旧类名上失败（收到 `bg-ink-3/35`）；中间一次尝试把“当前项”断言放在全零锚点的帧上（`happy-dom` 里最后一条成为当前项），改到「滚动切换激活项」用例后通过。绿：`Timeline.test.tsx` 42/42；`pnpm check` 退出码 0（biome 885 文件；web 69 文件 / 513 项；server 206 文件 / 1176 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E、真实浏览器观感与 Windows / Ubuntu；浅色 / 深色主题的实际弱化程度待用户实机确认。
