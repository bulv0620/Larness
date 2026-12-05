# STATUS

> 最后更新：2026-12-05
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-12.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

当前没有进行中任务。下一个切片由真实使用问题驱动，在 [路线图](specs/ROADMAP.md) 选 `todo` 且依赖已 `done` 的最小任务。

## 阻塞与待确认

- **M5-F2 Ubuntu 实机验证**：Ubuntu 22.04 / 24.04 尚未实机验证；完成后由 M5-F3 更新支持矩阵，未验证前不标支持。
- **产品决策类待决项**：遥测（Q-006）、备份保留与清理前置（Q-010 / Q-034）、artifacts 删除（Q-011）、多语言 / 内置 TLS / Passkey 恢复（Q-012 / Q-013 / Q-016）、正式服务 `secretRef` 注入（Q-029）、`agent_events` 等保留期（Q-033）、解析隔离与视觉 OCR（Q-077 / Q-078）、checkpoint 事实面（Q-111）、`RESOURCE_LOCKED` 的 Web 提示（Q-114）仍未决，属产品决策而非验证缺口，按真实使用问题驱动，不阻塞当前范围。见 [遗留问题](docs/open-questions.md#待决)。
- **证据口径（2026-12-02 用户确认）**：116–120、122–125、128–133 的观感 / 实机项与 082/083、Q-039、TR-3 / TR-4 已由用户确认真机目视通过并从本节移出；原记录中未复跑的检查（完整 auth 套件、`test:e2e:prod`、Windows / Ubuntu、真实 Provider 长任务）不再作为阻塞，也不据此宣称已验证，需要时另开验证切片。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-05 | 142 会话右侧消息导航条（NV-1～NV-5） | 用户提供截图询问能否实现右侧消息导航。Web 时间线新增 `MessageNavigator` 与 `navigatorModel` 纯函数：每个可见用户轮次一条刻度，宽度按首条提示长度限制在 12–30px，当前轮次 2px → 3px 且 `bg-ink`；滚动按视口顶部参考线（16–24px）同步激活项，到底固定最后一轮；点击 / 键盘跳转到轮次顶部下方 12px（减少动效时即时），并同步解除贴底跟随，流式输出不会把视口拽回；`<2` 轮、内容未溢出 140px、加载中或 `lg` 以下不渲染；`nav[aria-label="消息导航"]`、每条“跳到消息：<摘录>”与 `aria-current="location"`、原生 `title`。纯 Web，无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。红：`navigatorModel` 模块缺失、4 项集成用例找不到导航；绿：`navigatorModel.test.ts` 9/9、`Timeline.test.tsx` 37/37（新增 6 项）；`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 499 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。首次全量 `m2-poc` native watcher 超时，单文件复跑 4/4、二次全量全绿。未跑 E2E、真实浏览器观感与 Windows / Ubuntu；平滑滚动、刻度位置与悬停观感待实机确认。2026-12-05 追加（NV-4）：用户反馈刻度被拉满整条轨道、观感奇怪，期望固定间距上下居中；新增 `navigatorRailMetrics(count, availableHeight)`，默认 12px 行高 + 6px 间距、整组 `justify-center`，放不下时先压间距（下限 2px）再压行高（下限 2px），未测量时回退默认值；红：纯函数 4 项 `ReferenceError`、组件缺 `justify-center` 与行内尺寸；绿：`navigatorModel.test.ts` 13/13、`Timeline.test.tsx` 37/37（定向 50/50），`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 503 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过；未跑 E2E 与实机观感，实际密度与居中位置待实机确认。2026-12-05 追加（NV-5）：用户追问“消息特别多会怎么样表现”；新增 `navigatorMaxTicks(availableHeight)`（14px 最小可读间距、最多 40 条）与 `navigatorTicks(turns, maxTicks)`（超出时按连续轮次合并，id / 点击取区间第一轮，标签带“第 a–b 轮”），`MessageNavigator` 每次刷新只做一次 `querySelectorAll` 并只为屏上刻度读布局，`Timeline` 的 `groups` / `messageTurns` 加 `useMemo`，消除每帧 O(n²) 测量与上百个 Tab 停靠点；红：两项纯函数未定义（5 项 `TypeError`）与 120 轮渲染出 120 个按钮；绿：`navigatorModel.test.ts` 18/18、`Timeline.test.tsx` 39/39（定向 57/57），`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过；未跑 E2E 与实机观感，40 / 18 条的实机密度与合并刻度落点待确认 | [142](specs/142-conversation-navigator/tasks.md) |
| 2026-12-04 | 141 文件树拖拽移动文件与目录（TM-1～TM-4） | 用户要求「文件、文件夹拖到某个文件夹」即完成移动，落点确认为「目录行 = 该目录、文件行 = 其父目录、树内空白 = 根」，并包含悬停自动展开与边缘滚动。Web 新增 `dragTargets` 纯函数与 `useFileDragMove` 指针拖拽状态机（4px 阈值、600ms 悬停展开、上下 24px 自动滚动、Esc / 面板外 / 窗口失焦取消、拖动后吞掉一次 click），行上补 `data-entry-version` 与来源 / 落点样式；移动逻辑从右键对话框抽成 `moveEntry` 供两者共用，仍走现有 `move` / `moveDirectory`（内容版本 / 条目版本、幂等、共同根锁、审计、事件、对账），成功后迁移 Tab 与草稿、重映射展开、失效目录与搜索并定位。无 REST / 共享 schema / 数据库 / 配置变更，不做同级排序、多选与原生拖影。红：`dragTargets` 模块缺失、6 项组件用例无请求；绿：`dragTargets` 7/7、`FileTreePanel.test.tsx` 21/21；`pnpm check` 退出码 0（biome 879 文件；web 68 文件 / 483 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E / 真机观感 / Windows / Ubuntu；自动滚动只有代码路径确认。2026-12-04 追加：用户反馈「拖动感受明显有问题」，按 Atlassian / Finder / react-arborist 的做法重做手感——跟随指针的拖影 + 结果小字、落点文件夹整行染色并以 `FolderInput` 替换图标、文件行细 ring、root 虚线边、拒绝态 danger ring + `no-drop`、全手势 `grabbing` 光标、500ms 弹簧展开、按距离渐进加速的自动滚动、逐帧重判落点（滚轮 / 展开不再错位）、`role=status` 播报、来源子树降透明度、拖后 250ms 吞掉 click / dblclick、触摸不启动拖动；落点规则与后端动作不变。同时把 web 测试 fork 池上限设为 4（本机满并发 4.5GB RSS 触发 worker SIGABRT，改动前也能复现）。绿：`dragTargets` 8/8、`FileTreePanel.test.tsx` 21/21；`pnpm check` 退出码 0（biome 879 文件；web 68 文件 / 484 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。2026-12-04 第三轮：拖影卡片改为仅图标 + 名称，去掉克隆整行带来的缩进与 `w-[11px]` 对齐占位留白 | [141](specs/141-file-tree-drag-move/tasks.md) |
| 2026-12-04 | 140 文件树切换显示默认忽略项（SI-1～SI-3） | 用户要求右侧文件树在「快速打开文件」与「全部折叠」之间增加切换按钮，控制是否显示默认忽略的隐藏目录（「显示所有」），并明确 Agent 工具不要改动。目录 GET 新增可选 `showIgnored=true`，只让 Web 文件树跳过 `DEFAULT_IGNORED` 与项目 `settings.ignore` 的枚举过滤；`list_files` / `search_code`、快速打开与监听快照仍按原规则过滤，受保护运行数据目录与符号链接过滤不受开关影响。按钮状态写入 `navigationStore` 并随浏览器持久化，关闭时清除被隐藏的选中行；显示出的忽略路径中的新建 / 改名 / 移动 / 删除仍按现有动作规则拒绝。红：resources 两例只返回 `src`、Web 两例找不到切换按钮；绿：`file-manager.test.ts` 6/6、`files.test.ts` 14/14、`FileTreePanel.test.tsx` 13/13、Agent `fileService` + `fileTools` 37/37；`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 468 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E、真实浏览器观感与 Windows / Ubuntu。2026-12-04 追加：用户要求换图标且「不隐藏的状态」不要底色，按钮改为 `Funnel` / `FunnelX` 纯图标切换，删除按下态 `bg-accent-soft`，类名与相邻图标按钮一致（`FileTreePanel.test.tsx` 13/13，新增类名与图标断言） | [140](specs/140-file-tree-show-ignored/tasks.md) |
| 2026-12-04 | 139 底部传输与 Git 工具栏改为进度环卡片（FC-1～FC-3） | 用户反馈两处底栏「有点丑」，要求改成底部圆角卡片。先做四套候选（进度环 / 双行 / 胶囊 / 素条）加 DEV 临时切换器实机对比，用户选定「进度环 + 当前文件」。传输摘要与 Git 工具栏统一为 `rounded-xl` + `border-line` + `bg-surface/90` + `shadow-[var(--shadow-card)]` 的 44px 卡片，左右与底部留白 12px，切「文件 / 更改」时分段底边不跳动；传输卡片为 SVG 进度环（按已传字节加权、空闲弱化）+ 当前文件名 / 「队列已空闲」+ 总数与方向计数 + 失败 / 冲突徽标；Git 卡片为分支图标 + 两行分支信息 + 同步胶囊 + 拉取 / 推送 / 刷新。点击行为、`aria-*`、`data-testid`、计数口径与禁用条件不变；候选开关已删除，无接口 / 数据库 / 配置 / 依赖变更。绿：`TransferWindow.test.tsx` 10/10、`gitChangesPanel.test.tsx` 10/10（新增 3 项）；`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 466 项；server 205 文件 / 1165 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E（选择器与几何断言未变）；观感在选型阶段由用户确认 | [139](specs/139-footer-cards/tasks.md) |
| 2026-12-04 | 138 统一文件列表与 Git 历史的行状态视觉（LR-1～LR-3） | 用户反馈文件列表与 Git 历史列表的 hover / 选中观感与左侧项目、会话不一致。左侧导航一直是 hover `black/[.035]`（暗色 `white/[.05]`）+ `text-ink`、选中 `bg-accent-soft` + `font-medium` + `rounded-md` + `transition-colors`；文件树 hover 直接用 `bg-accent-soft`、选中染 `text-accent`，历史 hover 用 `bg-surface-2`、展开靠 2px `bg-accent` 竖条。改为三处统一采用导航的行状态类：历史展开态删除竖条并把标题加粗，展开文件行与「加载更多」同 hover；行为、`aria-*` / `data-*`、拖放环、禁用态、Diff 打开与分页不变，无接口 / 数据库 / 配置 / 依赖变更。红：回归用例在改动前失败（文件行 hover 为 `bg-accent-soft`、选中带 `text-accent`；提交行 hover 为 `bg-surface-2`、展开仍有绝对定位竖条）。绿：`GitHistoryList.test.tsx` 13/13、`FileTreePanel.test.tsx` 11/11；`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 463 项；server 205 文件 / 1165 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E（纯类名与装饰竖条变更）；实机观感待用户确认 | [138](specs/138-list-row-states/tasks.md) |
| 2026-12-04 | 137 Passkey 登录页点击时获取新 challenge（PF-1～PF-3） | 用户反馈退出登录很久后、未刷新的登录页点 Passkey 登录会报「登录挑战已过期」，必须手动刷新。原因是登录页挂载即预取 authentication challenge 并在点击时复用，而服务端 challenge 只保留 5 分钟且验证前先消费。改为不预取、每次点击先请求新的 `authentication/options` 再调用 WebAuthn；失败后下一次点击自动换新，删除「重试准备」入口，`CHALLENGE_EXPIRED` 文案改为「请再次点击登录」。服务端 TTL / 一次性消费 / Origin / RP ID 校验与会话签发不变，无接口 / 数据库 / 配置 / 依赖变更。红：空闲 6 分钟后 410、失败后复用已消费 challenge、options 失败按钮卡在「正在准备…」。绿：`auth.test.tsx` 11/11；`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 461 项；server 205 文件 / 1165 通过 / 15 跳过）、`pnpm build` 通过。用户 2026-12-04 实机验收通过：登录页放置很久后点一次 Passkey 登录即成功，无需刷新。未跑完整 auth E2E（未覆盖 WebAuthn）、Windows / Ubuntu | [137](specs/137-passkey-login-freshness/tasks.md) |
| 2026-12-03 | 136 停止后进程退出与安装目录占用（SE-1～SE-3） | 用户已停止 Larness 后 `npm install -g larness` 仍报 `EBUSY rename ...\node_modules\larness\apps\server`。取证确认优雅关闭已完成（锁、IPC、数据库释放）但旧 Node 进程仍存活，且后台进程 CWD 就是安装包内 `apps/server`，Windows 因此拒绝重命名。新增 `completeShutdown`：shutdown resolve 后 disconnect 并显式 `process.exit(0)`，失败 `exit(1)`，覆盖入口正常停止与启动期间收到信号两条路径；`larness stop` 增加 PID 等待，锁已释放但进程仍存活时返回 1、输出 PID 且不发信号，IPC 不可达语义不变。红：`entry.test.ts` 导入失败、lifecycle 两项新用例失败（stop 在锁释放后提前报成功 / IPC 文案不匹配）；绿：entry 2/2、lifecycle 10/10；`pnpm check` 通过（biome 无违规；typecheck 全包；web 67 文件 / 458 项；agent 8 文件 / 80 通过 + 1 跳过；server 202 文件 / 1147 通过 + 33 跳过；首轮 2 项既有命令时序用例在并发下失败，单文件复跑 18/18 与 12/12 通过，二次全量全绿）、`pnpm build` 通过；Windows 仓库内 `node app.js start` → `node app.js stop` 实测 PID 已退出、锁已删除。未跑 auth / prod / Demo E2E 与 Ubuntu，未执行全局 npm 安装；残留句柄来源未定位 | [136](specs/136-shutdown-exit/tasks.md) |
| 2026-12-02 | 135 侧栏底部显示服务端主机身份（HL-1～HL-3） | 用户确认侧栏左下角的头像字母、`bulv` 与「本机操作者」都是写死的静态文本。新增已认证只读 `GET /api/system/host`（`hostname` / `platform` / `arch`；控制字符过滤、空白压缩、64 字符上限、读不到回退 `Larness`），`SystemApiDeps` 支持 `host` 注入；侧栏第一行显示去掉 `.local` 并把 `-` / `_` 转空格的美化主机名（`title` 保留原值），第二行显示 `macOS · arm64`，头像取首字母，删除常亮在线绿点，取不到时显示 `Larness 主机` 占位，Demo 用固定示例主机。主机名只对已认证会话返回，不进 `/api/bootstrap`、日志与审计；无数据库 / WS / 配置 / 依赖变更。红：`host.test.ts` 导入失败、`/api/system/host` 404、侧栏 3 项缺 testid；绿：host 6/6、api 2/2、`serverHost` 6/6、侧栏 15/15；`pnpm check` 退出码 0（biome 874 文件；web 67 文件 / 458 项；server 204 文件 / 1161 通过 / 15 跳过）、`pnpm build` 通过。未跑完整认证 E2E / `test:e2e:prod` / Demo E2E / Windows / Ubuntu，观感与真实主机名显示待实机确认；发现 `/api/system/info` 契约漂移记为 Q-117 | [135](specs/135-server-host-label/tasks.md) |
| 2026-12-02 | 134 移除 Git 历史泳道图（GR-1～GR-3） | 用户反馈「git历史显示的泳道图不对，直接把这个去掉吧」。删除 `gitGraph.ts`、`GitGraphCell.tsx` 与对应单测，`GitHistoryList` 不再计算图布局、不渲染单元格与展开区轨道，文件行缩进固定为 24px；行布局、合并图标、ref 折叠、Diff 打开与 `/git/log` 的 `parents` 不变，无接口 / 数据库变更。红：组件 4 项失败（仍渲染 `git-graph` / `git-graph-rail`、缩进 44px / 34px）；组件 12/12、web 66 文件 / 449 项、`pnpm check` 退出码 0（biome 869 文件；server 203 文件 / 1154 通过 / 15 跳过）、`pnpm build` 通过、认证 E2E `git.spec.ts` 2/2（端口 5210 / 3240 / 3241，18.5s）。未跑完整认证 E2E / `test:e2e:prod` / Demo E2E / Windows / Ubuntu，观感待实机确认 | [134](specs/134-git-graph-removal/tasks.md) |
| 2026-12-02 | 133 答复中的文件链接改为应用内打开（AFL-1～AFL-3） | 用户反馈答复里的文件路径链接点开后新开一个连接、落到重复的 Larness 页面。`MarkdownText` 所有 `<a>` 原本 `target="_blank"`；新增 `parseFileHref` 只识别当前工作区根相对路径（拒绝 scheme / `//` / 绝对路径 / `~` / 锚点 / `..`，支持 `./`、`%20`、`\` 与 `:12` / `#L12` 后缀并归一化），`FileLinkProvider` 在 `AppShell` 注入 opener，点击 `preventDefault` 后复用 `openFile(scope, path, "agent")` 打开现有 `files` 窗口，失败经既有 `larness:workspace-error` Toast（按 `NOT_FOUND` / 越界 / 非文本 / 过大 / 未登录分支，不回显服务端原文）；外部链接、附件预览（`fileLinks={false}`）、Demo（Provider 为 null）行为不变。无接口 / 事件 / 数据库 / 配置 / 依赖变更。红：解析器与组件测试均因缺少 `fileLinks` / `FileLinkProvider` 无法解析；`fileLinks` 34/34、`MarkdownText` 7/7；`pnpm check` 退出码 0（biome 872 文件；web 67 文件 / 459 项；server 203 文件 / 1154 通过 / 15 跳过）、`pnpm build` 通过、Demo E2E 26/26、完整 auth 23/23（3.2m，含新增 `file-links.spec.ts` 1/1；默认端口 3210 被本机 dev 占用，改用 5190 / 3230 / 3231 与 5192 / 3232 / 3233；单跑新用例 5.1s，补 `missing.txt` 失败 Toast / 不开窗断言后单跑 5.5s）。用户 2026-12-02 实机验收通过：真实答复中的文件链接点击即打开应用内文件窗口，观感与文件树打开一致。未跑 `test:e2e:prod` / Windows / Ubuntu，未做行号跳转与项目外路径（spec NG-1 / NG-2） | [133](specs/133-answer-file-links/tasks.md) |
> 更早的收口记录（含 126、125、123、122、121、120、119、118、117、114、113、112、111 与同日其余 K-5、K-4、MC-* 与 FR-* 任务）见 [2026-12](docs/log/2026-12.md) 与 [2026-11](docs/log/2026-11.md) 历史状态日志，按原文顺序保留。

## 环境与验证基线

原记录（2026-11-11）为「本机没有独立 `node`，`node` 由 Electron 内置的 v24.21.0（ABI 149）充当」，完整 server 套件稳定为 **73 个失败 / 19 个文件**（部署、命令、脚本、终端、预览、服务等需要真实 `node` 子进程或 PTY 的用例）。

**该基线已作废（2026-11-16 修订）**：在装有独立 `node`（v24.19.0 / pnpm 10.34.9）的环境串行复跑，server 151 个文件全部执行，仅 1 处 `git/manager` 用例超时（单独复跑 15 秒通过，属既有脆用例），无环境性失败；`apps/web` 246 项、6 个包 `tsc --noEmit`、`biome ci` 全通过。**今后同类失败按真实回归排查，不再视为常态。**

## 基准与验证策略

- **2026-11-27 基准阶段收口**：6 个 fixture ×3 轮、Larness/opencode 各 18 次运行，双方 18/18 verify=0；Larness steps/toolCalls 38/55 vs 37/57，prompt tokens 202,232 vs 416,106，总耗时 106.9s vs 114.2s。结论是“这套合成任务的完成度/工具执行/速度已接近 opencode”，不宣称所有真实项目体验等同。
- **不再新增合成 benchmark 切片**，也不再做 108（外部仓库多轮）；保留 `pnpm bench:agent` / `pnpm bench:rounds` 作为回归工具，仅在有具体问题或改动需要验证时使用。
- 真实仓库仍有单轮差距（104 最佳 12 步/17 调用/248,490 input/53.5s vs opencode 8/10/157,152/43.1s），但继续扩基准的收益已低于真实使用反馈；后续由真实项目中的具体痛点驱动（如 formatter/LSP、读取范围、恢复），不再为体感造任务。

## 交付基线

- 当前 npm `latest` 仍为 `0.6.1`（registry 2026-12-02T14:49Z，tag `v0.6.1` → `10d023b`；含 133 答复文件链接改为应用内打开、134 移除 Git 历史泳道图、135 侧栏底部显示服务端主机身份）。该版本用仓库根目录的预打 tarball 发布，registry 无 `gitHead`；已把已发布产物与该 tag 的全新打包逐文件比对（880 文件 sha256 全等）确认对应。上一版本 `0.6.0`（08:54Z）不是本仓库发布的，无 bump 提交，内容止于 132。
- `0.6.2`（2026-12-03）已完成发布准备：版本号已 bump、tag `v0.6.2` 指向发布提交，包含 136 停止后进程退出修复；实际 registry 发布、`latest` 与 `gitHead` 由维护者发布后确认。
- 迁移至 `0039`（schemaVersion 39，121 `input_requests`）。

## 维护记录（已收口）

- **依赖维护**：DEPS-1～DEPS-7 于 2026-11-09 完成（工具链升级、16 个直接依赖、pnpm 固定 10.34.9、Node 22 / 24 双线验证）。明细见归档。
- **文档整理**：DOCS-1～DOCS-4 于 2026-11-08～09 完成（规格导航、Node 支持口径、文档对齐、npm 更新安全）。明细见归档。

> 2026-11-28 的规格与文档对齐复核（070/071 状态、ROADMAP 漏登任务与门禁文案、091 索引、ADR 索引与实施状态、`architecture/overview.md` 工具表、`051` 契约条目、`data-model.md` 0037、`known-limitations.md` 图片输入、`m2-resources.md` / `services-preview.md` 修订段、README 终端描述、文档相对链接）只改文档，不新增任务 ID，明细见 [历史状态日志](docs/log/2026-11.md)。

## 里程碑

| 阶段 | 名称 | 状态 | 说明 |
|---|---|---|---|
| S0 | 视觉 Demo | `done` | G-S0 通过（2026-11-01）；`D0-1`–`D0-9` 完成 |
| M0 | 工程底座与可信启动 | `done` | 2026-11-01 G0 通过（macOS 范围）；M0-1 ~ M0-9 完成 |
| M1 | 项目、会话与最小 Agent | `done` | G1 通过（2026-11-01 人类验收）；M1-1 ~ M1-15 完成 |
| M2 | 开发资源与窗口层 | `done` | G2 于 2026-11-05 通过人类统一验收（macOS 范围） |
| M3 | 开发服务与隔离预览 | `done` | G3 人类验收通过（2026-11-05）；M3-0～M3-6 完成 |
| M4 | 持久运行与版本发布 | `done` | 2026-11-07 用户验收 G4 与 M4-R0～R4，见 [M4 收尾](specs/050-deploy/closure.md) |
| M5 | 多模型、自动化与更新 | `done` | M5-1a–e / M5-2 / M5-3 / M5-4 / M5-5 `done`；G5 条件通过（2026-11-08） |
| M6 | 运行时效率与 Turn 恢复 | `done` | 070（HX）与 071（TR）于 2026-11-12 收口；HX-12b 于 2026-11-18 按用户决定废弃 |
| 切片 | 068 / 072 / 073 / 074 / 076 / 077 / 078 / 081 / 082 / 083 / 084 / 088 / 089 / 090 / 091 / 092 / 093 / 094 / 095 / 096 / 097 / 098 / 099 / 100 / 101 / 102 / 104 / 107 / 109 / 110 / 111 / 112 / 125 | `done` | UI 修复、错误预算、上下文预算、成果呈现、文件浏览、模型连接、Git 工作流、Agent 内核、项目服务与 service-ops、Profile 收敛与用量、文档与图片附件、前缀缓存、Provider 重试、工具结果回放、搜索忽略、工具面、操作日志、单一模式、命令审批、流式读取、基准系列、项目外读取、审批默认、停止呈现、服务生命周期命令、写屏障结算与 `larness unlock`；103 / 105 / 106 为 `dropped`（实机回退，代码已撤销） |
