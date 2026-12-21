# Review E · CONV-7 视觉全矩阵、前序回归与验收自检

- 日期：2026-12-21
- 分支：`refactor/web-ui`（基线 `7aa15527`；最终状态 `review`，等待独立审查整体验收）
- 证据：`.artifacts/visual/156/`（本地，不提交）：`screens/` 117 张、`prototype-side-by-side/` 6 张、`contact-sheets/` 4 张汇总、`manifest.json`、`geometry-contrast-report.json`、`regression.json`、`prototype-comparison.json`、`secret-scan.json`
- 脚本：`node scripts/visual-stage3.mjs`（支持 `--skip-build` / `--only <id-substring>` / `--list` / `--skip-composite` / `--scan-only`；production build + 隔离真实 `e2e-server`、固定 locale/timezone/DPR/时间/主题/禁用动画，双 SHA-256 稳定性校验）

## 1. 采集范围与结果

- **117 个状态**：正式 9 视口（320×568、375×812、390×844、430×932、768×1024、1024×768、1280×800、1440×900、1920×1080）浅/深 × 新会话/完整对话（36）；对话专项（审批、问答、停止、失败、长文本、展开过程、断线重连，1440/390 × 浅/深 = 28）；抽屉（6）；模型/策略/项目菜单（12）；拖放遮罩（2）；系统主题（6）；横屏 844×390（4）；短视口/软键盘模拟与 200% 缩放等效 720×450（6 + 6 含在 responsive-extra）；安全区 47/34/24/24（5）；64px 图标轨（3）；阶段 2 回归样本（8）。
- 每个状态独立浏览器上下文，连续采集两次：**117/117 SHA-256 一致**，0 页面异常；`geometry-contrast-report.json` 117/117 pass、几何失败 0；对比度 84/84 通过（alpha 合成 WCAG 公式；含文字、用户气泡、Composer 占位/禁用/焦点边框、主次/危险/警告/成功、侧栏/抽屉选中态、图标容器、禁用/装饰豁免记录）。
- 秘密扫描：文本 4 个 + PNG 元数据 127 张，9 类模式 0 命中（无 API Key、Bearer、CSRF、poll token、cookie、clientSessionId、secretRef、本地绝对路径）。
- 冻结原型并排 6 组（桌面/移动新会话、移动问答、移动完成、移动停止、1024 协作）：结构、几何、字号、圆角、间距与视觉层级逐张查看；与原型的内容差异来自真实夹具数据（见 §4 接受差异）。
- 阶段 2 回归 8 个样本（设置首页 1440 浅/390 深、外观移动 sheet、模型列表 1440 浅/390 深、记忆列表 390 浅、关于 390 浅、联网搜索 1440 浅）与 155 archive 基线逐像素比较 **8/8 零像素差**；仅登录页因包含真实会话时间戳/端口不纳入像素基线（仍由 auth E2E 认证路径覆盖）。

## 2. 实际查看方式

- 逐张打开关键截图：桌面/移动新会话浅深、系统主题、320×320/390×420/720×450 短视口、1440 图标轨与对话、1024/1440/1920 对话浅深、长文本与展开过程、审批/问答卡片（桌面/移动浅深）、停止/失败（移动/桌面）、断线重连、三类菜单、拖放遮罩、移动抽屉/安全区、阶段 2 回归样本。
- 使用 `contact-sheets/{new-chat-matrix,conversation-matrix,states-and-extras,regression}.png` 汇总核对 9 视口全矩阵，逐项放大核对发现项；并排图逐张对照后复核修正。

## 3. 发现与修正

1. **新会话居中位置偏低**（Review B 留项）：初测桌面 hero 顶端 343px vs 原型 324px、移动 322px vs 269px。→ 桌面 `.ws321-dock.is-centered` 使用 `padding-bottom: calc(32px + 4vh)`；移动保留旧 `ResourceDock` 在下方，按原型 42% 垂直分布公式设置 `.ws321-newchat` `margin-top: max(52px, (100dvh - safe-top - 208px) * 0.42)`、`padding-top: var(--ds-safe-top)`。复测桌面 hero 顶端 325px、移动 272px（1–3px 误差），短视口/安全区不遮挡。
2. **抽屉关闭按钮只有 36px**：需求/原型为 44px 触控。→ `.ws321-drawer-panel .ws321-nav-head .ws321-icon-btn` 44×44、22px 圆角；视觉脚本断言 `drawer close button width/height ≈ 44` 通过。
3. **减少动态效果下过程状态文字变成黑条**：`.ws321-conv .process-status-shimmer` 只覆盖渐变未声明 `background-clip: text`，而全局 reduced-motion 的 `background: none` 重置裁剪，导致背景条显示为实心块。→ 补齐 `background-size`/`background-clip`/`-webkit-text-fill-color` 并在 `prefers-reduced-motion: reduce` 下显式关闭渐变与恢复 `currentColor`；复拍审批/问答/过程状态行正常。
4. **320px 工具栏重叠**：移动 Composer 工具栏在 320px 下模型按钮不收缩并与地球/策略重叠（`DeepSeek Chat` 与图标交叠）。→ `.ws321-comp-model` 允许收缩/裁剪并 `max-width:100%`（省略号），`<=389px` 隐藏策略旁文字（保留可访问名/44px 图标按钮），`<=359px` 进一步压缩模型内边距并隐藏下拉箭头；390/375 恢复完整 “DeepSeek Chat”，320 显示 `DeepSee…` 且无重叠。增加工具栏几何重叠断言，9 视口与 320×320 全通过。
5. **侧栏拖拽被过渡动画拖慢**：`.ws321-nav` 常驻 `transition: width/padding 220ms`，Mock E2E 拖拽后宽度仍在中途（284.5px，期望 >292）。→ 移除侧栏宽度过渡（图标轨切换由结构调整，拖拽即时跟随）；`pnpm test:e2e` 28/28 通过。
6. **采集稳定性**：真实资源树文件图标异步解码会令不同次截图出现图标缺失；改为等待资源行出现、等待所有 CSS 背景图完成解码并增加一帧 rAF；`e2e-server` 的 `retry once` 失败夹具改为 3 次相同 Provider 错误，避免视觉失败展示 `fake provider script is exhausted`；阶段 2 回归把默认端口对齐为 3220（登录页不纳入像素比较），最终 117/117 双哈希一致、回归 8/8 零像素差。

## 4. 接受差异（本阶段不迁移）

- 资源面板/窗口属阶段 4：≥1280px 仍显示现有右侧项目资源栏（新会话亦保留，阶段 3 以浮动的 `折叠/展开项目资源` 保留可达性）、新会话 Composer 下仍保留 `ResourceDock`（终端/服务）；1024px 不显示协作资源面板；移动顶栏胶囊只有“会话操作”（不新增工作区按钮）。原型中的资源/协作场景仅作外壳/时间线/Composer 参照。
- 移动端模型、策略、项目菜单沿用现有 ds 浮层/下拉菜单（保留两级模型/思考、键盘/焦点、可访问名称与点击外关闭），未改为原型底部面板；不新增 overlay 历史/返回语义，留阶段 4 后按真实反馈优化。
- 真实夹具内容（模型名、项目/会话名、审批命令、长文本）为合成验收数据，不复制原型演示假数据；原型演示文案与内容不进入生产代码。
- 未验证项沿用 Q13：真实 iOS Safari / Android Chrome、真实软键盘与输入法候选窗、系统返回手势、真实非零安全区、读屏、真实 200% 浏览器缩放、其他浏览器/平台；Chromium 视口/安全区/缩放等效模拟不冒充真机通过。

## 5. 工程验证

- 视觉：`node scripts/visual-stage3.mjs` → 117/117 稳定、0 几何失败、0 对比度失败、6 并排图、8/8 回归、0 秘密命中；`--scan-only` 0 命中。
- 门禁（最终候选）：`pnpm check`（Web 124 文件 822 项；Agent 8 文件 80+1 跳过；Server 229 文件 1383+15 跳过；biome/typecheck/artifacts 通过；首跑 1 次 `FileTreePanel.test.tsx` happy-dom worker OOM，单文件 21/21 与整仓复跑通过）；`pnpm build` 通过（server 四入口 + web）。
- E2E：`pnpm test:e2e` 28/28；`pnpm test:e2e:auth` 38/38；`pnpm test:e2e:prod` 首跑 37/38（`m1.spec.ts:198` 发送 `list` 后第二段答复的既有竞态，单跑通过），复跑 37/38（既有 `files.spec.ts:115` 目录滚动时序偶发，独立单跑通过）；两次失败用例隔离复跑 2/2 通过。阶段 2 验收记录已注明该两处偶发；未修改测试断言或降低标准。
- 回退演练：在隔离 worktree 从最终提交逆序 `git revert --no-commit` CONV-7→CONV-2（6 个提交），逐步工作树等于父提交，最终工作树等于 CONV-1（`938012be`，即阶段 2 基线 `7aa15527` + 阶段 3 规格文档）；无未跟踪文件、主工作区未动；后端/契约/依赖/冻结原型无改动。
- 范围核查：本阶段仅 `apps/web`、`packages/ui/src/toast.tsx`（安全区偏移）、`scripts/e2e-server.ts`（E2E/视觉夹具动作）、`scripts/visual-stage3.mjs`、E2E 测试与规格/文档；未修改服务端产品逻辑、数据库、契约、依赖、版本、tag、冻结原型；未 push、未合并 `main`、未发布。
