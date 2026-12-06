# STATUS

> 最后更新：2026-12-06
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-12.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

当前没有进行中任务。下一个切片由真实使用问题驱动，在 [路线图](specs/ROADMAP.md) 选 `todo` 且依赖已 `done` 的最小任务。

## 阻塞与待确认

- **Ubuntu 22.04 实机验证**：Ubuntu 24.04 x64 已于 2026-12-06 实机通过（M5-F2）；22.04 尚未实机，完成前不把 22.04 标为支持。支持矩阵由 M5-F3 更新。
- **产品决策类待决项**：遥测（Q-006）、备份保留与清理前置（Q-010 / Q-034）、artifacts 删除（Q-011）、多语言 / 内置 TLS / Passkey 恢复（Q-012 / Q-013 / Q-016）、正式服务 `secretRef` 注入（Q-029）、`agent_events` 等保留期（Q-033）、解析隔离与视觉 OCR（Q-077 / Q-078）、checkpoint 事实面（Q-111）、`RESOURCE_LOCKED` 的 Web 提示（Q-114）仍未决，属产品决策而非验证缺口，按真实使用问题驱动，不阻塞当前范围。见 [遗留问题](docs/open-questions.md#待决)。
- **证据口径（2026-12-02 用户确认）**：116–120、122–125、128–133 的观感 / 实机项与 082/083、Q-039、TR-3 / TR-4 已由用户确认真机目视通过并从本节移出；原记录中未复跑的检查（完整 auth 套件、`test:e2e:prod`、Windows / Ubuntu、真实 Provider 长任务）不再作为阻塞，也不据此宣称已验证，需要时另开验证切片。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-06 | M5-F2 Ubuntu 24.04 x64 实机验证与修复（U-1～U-4） | 在 Ubuntu 24.04.2 LTS / Node 24.23.0 完成安装、编译回退、PTY、TUI、命令、文件/Git、锁/IPC、PM2、预览与三套 E2E。修复两个真实问题：① pnpm 生命周期环境没有暴露内置 node-gyp，Linux 无 node-pty 预编译时 `pnpm install` 直接失败；根 devDependencies 显式声明 `node-gyp@^12.4.0`，全新安装与 `pnpm rebuild node-pty` 通过。② 管理面使用 `process.once` 处理 SIGTERM，TUI supervisor 在连接断开后再次发送 SIGTERM 时走默认动作，可能在 SQLite / 实例锁释放前杀死进程并留下 `larness.lock`；改为 `process.on` 且停止幂等，真实 PTY 的 `server-exit` 场景验证锁释放。同步修正 ADR-077 后的 `test:tui:pty` 入口与 144 命中带收窄后的 E2E 拖拽坐标。验证：全新 `pnpm install --frozen-lockfile`、`pnpm check`（web 69/513、agent 80 + 1 跳过、server 204/1173 + 21 跳过）、`pnpm build`、platform-smoke（Node 24/22）、verify-npm-pack --install（880 文件）、默认 npm 安装产物 PTY + start/status/stop + health/锁/端口、TUI PTY 15/15、Auth E2E 23/23、Prod E2E 23/23、Mock E2E 27/27（串行）、PM2 2/2、M3 POC 9 通过 / 3 跳过。Ubuntu 22.04 未实机，不标通过 | [M5-F2](specs/066-cross-platform/tasks.md#发布后跟踪-m5-f2linux-验证--修复不计入-m5-完成) |
| 2026-12-06 | 147 停止后残余进程强制结束（SS-1～SS-3） | 0.6.2 的 Windows 实例执行 `larness stop` 后锁已释放但 PID 25284 仍存活，`npm install` 因后台 CWD `apps/server` 持续 `EBUSY`；macOS 因 Unix 目录语义不同未暴露。136 的入口显式退出未覆盖该长驻实例。`stop` 现拆分为等锁与等 PID：锁未释放时不发信号；锁释放后给记录 PID 2 秒宽限，仍未退出则对该 PID `SIGKILL`（Windows 为 TerminateProcess），最多再等 3 秒确认，成功仍退出 0 并在 stderr 记录强制收尾，失败退出 1。新增 ADR-081 补充 ADR-077/Q-092；IPC 不可达语义不变。红：lifecycle 3 项失败（残余进程未 terminate、强制失败分支未 terminate、真实 lingering server 返回 1）；绿：`lifecycle.test.ts` 13/13（含真实 spawn lingering fixture；stop 后 PID 消失、Windows 临时服务根目录可重命名）、server typecheck、`pnpm check`（web 69 文件 / 513 项；agent 8 文件 / 80 通过 + 1 跳过；server 203 文件 / 1160 通过 / 34 跳过）、`pnpm build` 通过；Windows `node app.js start` → `stop` 正常路径复核。未跑 auth / prod / Demo E2E 与 Ubuntu；0.7.1 已发布（`gitHead=a7083e4`），残余句柄来源仍由 Q-118 跟踪 | [147](specs/147-stop-residual-process/tasks.md) |
| 2026-12-05 | 146 按实例区分 Passkey 注册名（PI-1） | 用户反馈两台设备上各自的 Larness 注册 Passkey 后，iPhone「密码」里两条记录都是 `localhost` / `operator`，无法区分。原因是注册选项把 `userName` / `userDisplayName` 写成固定值，而 `localhost` 是唯一可用的本机 RP ID（ADR-021、Q-019），用户名是唯一可区分字段。新增 `webauthn/identity.ts` 纯函数：`user.id` 保持 `sha256(instance_id)` 原字节，短码取同一哈希前 4 位十六进制，`user.name` 为 `operator@<主机名 slug>-<短码>`、`user.displayName` 为 `Larness · <主机名> · <短码>`；主机名复用 135 的 `serverHostInfo` 规范化并支持注入，读不到 / 非 ASCII 回退 `larness`，两者均不超过 64 字符。认证、凭据 / 设备表、会话、撤销与审计不变，无配置 / 接口结构 / 数据库变更。红：两个套件因缺少 `identity` 模块失败（旧值仍是 `operator`）；绿：identity 6/6 + service 13/13 + API 4/4（合计 23/23）；`pnpm check` 退出码 0（biome 885 文件；web 69 文件 / 513 项；server 206 文件 / 1176 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E、iPhone / iCloud 实机、Windows / Ubuntu；旧凭据名字不回写，需 TUI 撤销后重新配对并删除系统旧条目才能看到新名 | [146](specs/146-passkey-instance-identity/tasks.md) |
| 2026-12-05 | 145 执行过程展开限高与失败行统一折叠（PF-1） | 用户反馈「过程展开设置一个最大高度内部滚动」与「异常中断过程失败还是会展示出来，过程失败任何情况下结束都不用在外面特殊列出来」。`Timeline` 的 `visibleProcess` 收敛为 `expanded ? process : []`，删除「完成 / 中断但无答复」自动平铺失败工具行的分支，`completed` / `interrupted` / `failed` / `cancelled` 四终态都只在展开记录内显示过程失败；展开容器改为命名 `section`，加 `max-h-[min(50dvh,420px)]` 与 `overflow-y-auto overscroll-contain`，记录少时仍按内容自适应。摘要、步数、终态文案与轮次错误提示 / 重试不变。红：四种终态用例共 42 项中 3 失败——`completed` / `interrupted` 各在折叠态露出 2 条失败行、`执行过程详情` 区域不存在；绿：`Timeline.test.tsx` 42/42；`pnpm check` 退出码 0（biome 883 文件；web 69 文件 / 513 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E、真实浏览器滚动观感、Windows / Ubuntu；420px / 50dvh 上限与内部滚动手感待用户实机确认 | [145](specs/145-process-record-scroll/tasks.md) |
| 2026-12-05 | 144 侧栏拖手判定区域避让滚动条（RS-1） | 用户反馈「左右面板调整宽度的判定区域太宽了，影响了滚动条的正常使用」。`SidebarResizeHandle` 的不可见命中层用 `-left-2 -right-2` 向两侧各扩 8px，压住左右相邻滚动容器右侧 10px 滚动条槽的 8px；`::-webkit-scrollbar-thumb` 有 3px 透明边框，滑块只占槽内第 3–7px，落在被压住区域的指针先被拖手截获，表现为拖不动滑块 / 点不到轨道。命中层收到 `-left-0.5 -right-0.5`（每侧 2px、合计 5px），1px 分隔线、hover / focus 配色、双击复位、方向键与折叠时 `pointer-events-none w-0` 不变。红：新用例在旧命中层下失败——左侧拖手外侧 3px 命中的是 `separator` 而不是项目侧栏（两侧 1px 探针通过，其余 3px 探针被首条失败阻断）；绿：`e2e/panel-resize.spec.ts` 1/1（1px 仍命中拖手，3px 命中项目侧栏 / `<main>` / 资源侧栏）；`pnpm check` 退出码 0（biome 883 文件；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。未跑完整 auth E2E / `test:e2e:prod` / Windows / Ubuntu，5px 命中带手感待用户实机确认 | [144](specs/144-resize-hit-area/tasks.md) |
| 2026-12-05 | 143 会话边缘渐隐避让滚动条（EG-1） | 142 验收期间发现会话时间线上下的渐隐覆盖右侧滚动条滑块：渐隐用 `inset-inline: 0` 铺满整行并带 `backdrop-filter: blur(4px)` 与渐变 / mask，滑块经过上下 24px 时被额外模糊压暗。新增 `--scrollbar-size: 10px` 作为滚动条宽度唯一来源，`::-webkit-scrollbar` 与 `.conversation-scroll-edge` 共用，渐隐右边界改为停在滚动条槽左侧；模糊、渐变、层级与 `pointer-events: none` 不变。E2E 断言时间线槽宽 > 0 且渐隐右边界 ≤ 时间线右边界 − 槽宽。红：还原 CSS 后 2 项失败（939 > 929、320 > 310，槽宽 10px）；绿：`new-chat.spec.ts` 3/3，`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。未跑完整 auth / prod E2E、Windows / Ubuntu 与像素级比对；观感由用户实机验收确认 | [143](specs/143-conversation-edge-gutter/tasks.md) |
| 2026-12-05 | 142 会话右侧消息导航条（NV-1～NV-5） | 用户提供截图询问能否实现右侧消息导航。Web 时间线新增 `MessageNavigator` 与 `navigatorModel` 纯函数：每个可见用户轮次一条刻度，宽度按首条提示长度限制在 12–30px，当前轮次 2px → 3px 且 `bg-ink`；滚动按视口顶部参考线（16–24px）同步激活项，到底固定最后一轮；点击 / 键盘跳转到轮次顶部下方 12px（减少动效时即时），并同步解除贴底跟随，流式输出不会把视口拽回；`<2` 轮、内容未溢出 140px、加载中或 `lg` 以下不渲染；`nav[aria-label="消息导航"]`、每条“跳到消息：<摘录>”与 `aria-current="location"`、原生 `title`。纯 Web，无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。红：`navigatorModel` 模块缺失、4 项集成用例找不到导航；绿：`navigatorModel.test.ts` 9/9、`Timeline.test.tsx` 37/37（新增 6 项）；`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 499 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。首次全量 `m2-poc` native watcher 超时，单文件复跑 4/4、二次全量全绿。未跑 E2E、真实浏览器观感与 Windows / Ubuntu；平滑滚动、刻度位置与悬停观感待实机确认。2026-12-05 追加（NV-4）：用户反馈刻度被拉满整条轨道、观感奇怪，期望固定间距上下居中；新增 `navigatorRailMetrics(count, availableHeight)`，默认 12px 行高 + 6px 间距、整组 `justify-center`，放不下时先压间距（下限 2px）再压行高（下限 2px），未测量时回退默认值；红：纯函数 4 项 `ReferenceError`、组件缺 `justify-center` 与行内尺寸；绿：`navigatorModel.test.ts` 13/13、`Timeline.test.tsx` 37/37（定向 50/50），`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 503 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过；未跑 E2E 与实机观感，实际密度与居中位置待实机确认。2026-12-05 追加（NV-5）：用户追问“消息特别多会怎么样表现”；新增 `navigatorMaxTicks(availableHeight)`（14px 最小可读间距、最多 40 条）与 `navigatorTicks(turns, maxTicks)`（超出时按连续轮次合并，id / 点击取区间第一轮，标签带“第 a–b 轮”），`MessageNavigator` 每次刷新只做一次 `querySelectorAll` 并只为屏上刻度读布局，`Timeline` 的 `groups` / `messageTurns` 加 `useMemo`，消除每帧 O(n²) 测量与上百个 Tab 停靠点；红：两项纯函数未定义（5 项 `TypeError`）与 120 轮渲染出 120 个按钮；绿：`navigatorModel.test.ts` 18/18、`Timeline.test.tsx` 39/39（定向 57/57），`pnpm check` 退出码 0（biome 882 文件；web 69 文件 / 510 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过；未跑 E2E 与实机观感，40 / 18 条的实机密度与合并刻度落点待确认 | [142](specs/142-conversation-navigator/tasks.md) |
| 2026-12-04 | 141 文件树拖拽移动文件与目录（TM-1～TM-4） | 用户要求「文件、文件夹拖到某个文件夹」即完成移动，落点确认为「目录行 = 该目录、文件行 = 其父目录、树内空白 = 根」，并包含悬停自动展开与边缘滚动。Web 新增 `dragTargets` 纯函数与 `useFileDragMove` 指针拖拽状态机（4px 阈值、600ms 悬停展开、上下 24px 自动滚动、Esc / 面板外 / 窗口失焦取消、拖动后吞掉一次 click），行上补 `data-entry-version` 与来源 / 落点样式；移动逻辑从右键对话框抽成 `moveEntry` 供两者共用，仍走现有 `move` / `moveDirectory`（内容版本 / 条目版本、幂等、共同根锁、审计、事件、对账），成功后迁移 Tab 与草稿、重映射展开、失效目录与搜索并定位。无 REST / 共享 schema / 数据库 / 配置变更，不做同级排序、多选与原生拖影。红：`dragTargets` 模块缺失、6 项组件用例无请求；绿：`dragTargets` 7/7、`FileTreePanel.test.tsx` 21/21；`pnpm check` 退出码 0（biome 879 文件；web 68 文件 / 483 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E / 真机观感 / Windows / Ubuntu；自动滚动只有代码路径确认。2026-12-04 追加：用户反馈「拖动感受明显有问题」，按 Atlassian / Finder / react-arborist 的做法重做手感——跟随指针的拖影 + 结果小字、落点文件夹整行染色并以 `FolderInput` 替换图标、文件行细 ring、root 虚线边、拒绝态 danger ring + `no-drop`、全手势 `grabbing` 光标、500ms 弹簧展开、按距离渐进加速的自动滚动、逐帧重判落点（滚轮 / 展开不再错位）、`role=status` 播报、来源子树降透明度、拖后 250ms 吞掉 click / dblclick、触摸不启动拖动；落点规则与后端动作不变。同时把 web 测试 fork 池上限设为 4（本机满并发 4.5GB RSS 触发 worker SIGABRT，改动前也能复现）。绿：`dragTargets` 8/8、`FileTreePanel.test.tsx` 21/21；`pnpm check` 退出码 0（biome 879 文件；web 68 文件 / 484 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。2026-12-04 第三轮：拖影卡片改为仅图标 + 名称，去掉克隆整行带来的缩进与 `w-[11px]` 对齐占位留白 | [141](specs/141-file-tree-drag-move/tasks.md) |
| 2026-12-04 | 140 文件树切换显示默认忽略项（SI-1～SI-3） | 用户要求右侧文件树在「快速打开文件」与「全部折叠」之间增加切换按钮，控制是否显示默认忽略的隐藏目录（「显示所有」），并明确 Agent 工具不要改动。目录 GET 新增可选 `showIgnored=true`，只让 Web 文件树跳过 `DEFAULT_IGNORED` 与项目 `settings.ignore` 的枚举过滤；`list_files` / `search_code`、快速打开与监听快照仍按原规则过滤，受保护运行数据目录与符号链接过滤不受开关影响。按钮状态写入 `navigationStore` 并随浏览器持久化，关闭时清除被隐藏的选中行；显示出的忽略路径中的新建 / 改名 / 移动 / 删除仍按现有动作规则拒绝。红：resources 两例只返回 `src`、Web 两例找不到切换按钮；绿：`file-manager.test.ts` 6/6、`files.test.ts` 14/14、`FileTreePanel.test.tsx` 13/13、Agent `fileService` + `fileTools` 37/37；`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 468 项；server 205 文件 / 1169 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E、真实浏览器观感与 Windows / Ubuntu。2026-12-04 追加：用户要求换图标且「不隐藏的状态」不要底色，按钮改为 `Funnel` / `FunnelX` 纯图标切换，删除按下态 `bg-accent-soft`，类名与相邻图标按钮一致（`FileTreePanel.test.tsx` 13/13，新增类名与图标断言） | [140](specs/140-file-tree-show-ignored/tasks.md) |
| 2026-12-04 | 139 底部传输与 Git 工具栏改为进度环卡片（FC-1～FC-3） | 用户反馈两处底栏「有点丑」，要求改成底部圆角卡片。先做四套候选（进度环 / 双行 / 胶囊 / 素条）加 DEV 临时切换器实机对比，用户选定「进度环 + 当前文件」。传输摘要与 Git 工具栏统一为 `rounded-xl` + `border-line` + `bg-surface/90` + `shadow-[var(--shadow-card)]` 的 44px 卡片，左右与底部留白 12px，切「文件 / 更改」时分段底边不跳动；传输卡片为 SVG 进度环（按已传字节加权、空闲弱化）+ 当前文件名 / 「队列已空闲」+ 总数与方向计数 + 失败 / 冲突徽标；Git 卡片为分支图标 + 两行分支信息 + 同步胶囊 + 拉取 / 推送 / 刷新。点击行为、`aria-*`、`data-testid`、计数口径与禁用条件不变；候选开关已删除，无接口 / 数据库 / 配置 / 依赖变更。绿：`TransferWindow.test.tsx` 10/10、`gitChangesPanel.test.tsx` 10/10（新增 3 项）；`pnpm check` 退出码 0（biome 876 文件；web 67 文件 / 466 项；server 205 文件 / 1165 通过 / 15 跳过）、`pnpm build` 通过。未跑 E2E（选择器与几何断言未变）；观感在选型阶段由用户确认 | [139](specs/139-footer-cards/tasks.md) |
> 更早的收口记录（含 136、135、134、126、125、123、122、121、120、119、118、117、114、113、112、111 与同日其余 K-5、K-4、MC-* 与 FR-* 任务）见 [2026-12](docs/log/2026-12.md) 与 [2026-11](docs/log/2026-11.md) 历史状态日志，按原文顺序保留。

## 环境与验证基线

原记录（2026-11-11）为「本机没有独立 `node`，`node` 由 Electron 内置的 v24.21.0（ABI 149）充当」，完整 server 套件稳定为 **73 个失败 / 19 个文件**（部署、命令、脚本、终端、预览、服务等需要真实 `node` 子进程或 PTY 的用例）。

**该基线已作废（2026-11-16 修订）**：在装有独立 `node`（v24.19.0 / pnpm 10.34.9）的环境串行复跑，server 151 个文件全部执行，仅 1 处 `git/manager` 用例超时（单独复跑 15 秒通过，属既有脆用例），无环境性失败；`apps/web` 246 项、6 个包 `tsc --noEmit`、`biome ci` 全通过。**今后同类失败按真实回归排查，不再视为常态。**

## 基准与验证策略

- **2026-11-27 基准阶段收口**：6 个 fixture ×3 轮、Larness/opencode 各 18 次运行，双方 18/18 verify=0；Larness steps/toolCalls 38/55 vs 37/57，prompt tokens 202,232 vs 416,106，总耗时 106.9s vs 114.2s。结论是“这套合成任务的完成度/工具执行/速度已接近 opencode”，不宣称所有真实项目体验等同。
- **不再新增合成 benchmark 切片**，也不再做 108（外部仓库多轮）；保留 `pnpm bench:agent` / `pnpm bench:rounds` 作为回归工具，仅在有具体问题或改动需要验证时使用。
- 真实仓库仍有单轮差距（104 最佳 12 步/17 调用/248,490 input/53.5s vs opencode 8/10/157,152/43.1s），但继续扩基准的收益已低于真实使用反馈；后续由真实项目中的具体痛点驱动（如 formatter/LSP、读取范围、恢复），不再为体感造任务。

## 交付基线

- 当前 npm `latest` 为 `0.7.1`（registry 2026-12-06T06:02Z，tag `v0.7.1` → `a7083e4`，`gitHead=a7083e4`；880 文件 / 22.4 MB，stage id `4b8bc27f…`）。含 147 停止后残余进程强制结束：IPC 确认关闭且锁释放后，残余 PID 宽限 2 秒，仍未退出则强制终止并确认；IPC 不可达或锁未释放仍不发送信号。发布前 `pnpm check` / `pnpm build` / `platform-smoke` / `verify-npm-pack --install` 通过；仓库 `npm pack` 的 shasum / integrity / 文件数 / 解包大小与 registry 完全一致。
- 上一版本 `0.7.0`（2026-12-05T16:07Z，tag `v0.7.0` → `ba532cc`，`gitHead=ba532cc`；880 文件 / 22.4 MB，stage id `7c0c0d0e…`）。含 137–146 与 NV-1～NV-5：文件树拖拽移动、显示默认忽略项、会话消息导航、底栏进度环卡片、行状态统一、拖手与渐隐避让滚动条、执行过程限高、按实例区分 Passkey 名、每次登录重新获取 challenge。发布后从 registry 安装验证 `--version` 与空数据目录启动（`/api/health` 200、schema 39、`stop` 退出码 0）；仓库 `npm pack` 的 shasum / integrity / 文件数 / 解包大小与 registry 完全一致。
- 更早的 `0.6.2`（2026-12-03T05:34Z，tag `v0.6.2` → `236c4f1`）含 136 停止后进程退出与安装目录占用修复，是该仓库第一次由 registry 记录 `gitHead` 的发布。更早的 `0.6.1` 用预打 tarball 发布、无 `gitHead`；`0.6.0` 不是本仓库发布的，无 bump 提交，内容止于 132。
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
