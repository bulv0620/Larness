# 154 任务卡 · Web 重构阶段 1（设计系统与认证）

[规格](spec.md) · [计划](plan.md) · [组件审计](component-inventory.md) · [变量映射](token-mapping.md) · [视觉验收](visual-acceptance.md) · [路线图](../ROADMAP.md)

> 状态：**`done`**（2026-12-20 项目负责人确认 Q1–Q15，阶段 1 实施中；2026-12-21 人类负责人最终审查通过并确认阶段 1 收口）。任务按依赖逐项实施、验证、提交。
> 路径除注明外相对 `apps/web/src` 或仓库根。一个任务一个提交；每项先写失败测试/采基线，再实现，单独回滚。**DS-5 拆分为 DS-5a/DS-5b** 已于 Q11 确认；若拆分后仍明显超过 0.5–2 天，按可验证技术边界拆分并记录原因，不改变已确认范围与验收标准。<br>
> **连续执行规则**：规格已于 2026-12-20 转为 `ready`。逐项执行，每项单独验证、提交。Review 1–3 由执行者检查实际渲染、测试结果和回归证据，记录结论，修复并复验通过后直接继续，无需等待人工回复。Review 4 在 DS-8 工程验证结束后集中提交人工签核。 未签核时保留 DS-8 验收记录，标明待签核，不进入阶段 2。

## 状态总表

| ID | 任务 | 技术依赖 | 状态 | 预计粒度 | 检查节点 |
|---|---|---|---|---:|---|
| DS-1 | 审计复核、旧页面/原型参考基线与视觉脚本骨架 | 153 done；spec ready | `done` | ≤2 天 | — |
| DS-2 | 设计变量、颜色、主题、字体、间距、圆角、阴影、动效、层级、安全区 | DS-1 | `done` | 1–2 天 | Review 1 后 |
| DS-3a | 按钮、输入、字段、字段错误、加载等基础控件 | DS-2 | `done` | 1–2 天 | Review 2 覆盖 |
| DS-3b | 选择、切换、单选、下拉及浮层触发控件 | DS-2、DS-3a | `done` | 1.5–2 天 | Review 2 覆盖 |
| DS-4 | Dialog、ConfirmDialog、BottomSheet、Toast 及统一反馈视觉 | DS-2、DS-3a | `done` | 1.5–2 天 | Review 2 覆盖 |
| DS-5a | 页面标题、紧凑导航、分组及列表结构组件 | DS-2、DS-3a | `done` | 1–2 天 | Review 2 覆盖 |
| DS-5b | 图标容器、状态指示、空状态、错误状态组件 | DS-2、DS-3a（核实无 DS-5a 技术依赖；若共用组件实施时调整避免循环） | `done` | 1–2 天 | Review 2 后 |
| DS-6 | 正式登录页面、认证壳及约定范围的服务异常状态 | DS-3a、DS-4、DS-5a、DS-5b | `done` | 1.5–2 天 | Review 3 后 |
| DS-7 | 正式注册、配对、恢复、访问提示与认证异常状态 | DS-6 | `done` | 1.5–2 天 | — |
| DS-8 | 全部视觉、交互、认证、安全、兼容性及回归验收 | DS-3b、DS-4、DS-5a、DS-5b、DS-6、DS-7 | `done`（2026-12-21 工程验证与收尾调整完成，人类负责人最终审查通过；真实设备未验证项保留至发布前补验） | 约 2 天（见备注进一步拆分建议） | Review 4 已确认 |

> DS-5 原为单任务实现 10 个结构/状态组件，经独立审查 P2-03 指出粒度偏大且部分组件阶段 1 尚无正式消费者；2026-12-20 确认拆分为 DS-5a / DS-5b 并保留完整阶段 1 公共组件范围。

## 任务卡

### DS-1 审计复核、旧页面/原型参考基线与视觉脚本骨架

- **状态**：`done`（2026-12-20）
- **预计实施粒度**：≤2 天（审计复核 + production build 旧基线采集 + 原型参考图 + 脚本骨架/接口覆盖表；不实现产品功能）
- **依赖**：153 done；154 已于 2026-12-20 完成确认，规格 `ready`。
- **目标**：核对审计/变量映射/认证状态描述与真实代码一致；在未修改业务界面的确定提交上用 **production build** 采集旧页面与旧共享组件必选基线；采集冻结原型 L1/R9 参考基线；建立视觉脚本骨架（含 P2-02 请求拦截覆盖/失败策略）；固化后续 M4 对照范围及 DS-1 必采缺一阻塞机制。
- **交付物**：
  - 复核并（如必要时）更新 `component-inventory.md`/`token-mapping.md` 的事实记录（不改变 draft 规格范围）；确认真实认证/会话/撤销/来源行为与 context 描述（P1-01/P1-03/P1-04）；
  - `specs/154-web-design-system-auth/evidence/baseline/` 与 `manifest.json`：
    - 按 [visual-acceptance.md §7.1](visual-acceptance.md#71-ds-1-必采基线清单所有必须项缺一不可未采集阻塞-ds-1不能标未覆盖后继续) 采集**全部必采项**：默认工作区、新会话入口、已有会话代表状态、文件编辑器、文件树、终端、预览、旧认证登录入口、旧认证注册入口、旧访问提示、Dialog、ConfirmDialog、Button、Input、Toast、ErrorMessage；每项按表定视口/主题/测试数据/夹具类型采集；
    - 对应视口：旧工作区/资源类 `390×844`、`1024×768`、`1440×900` × `light`/`dark`；旧认证 390×844、1440×900 × light/dark；旧共享组件按统一旧组件视口至少 `1440×900` × light/dark（关键项可加 320/390 记录）；
    - 必采项缺一即阻塞 DS-1，不得仅记未覆盖继续；旧共享组件隔离展示用本地测试夹具（不新增生产路由/依赖）；
  - 原型参考基线：冻结原型 `prototype.html?screen=login&embed=1` 的 L1 登录默认与 `state=help` R9 帮助展开，按**九个正式视口** × `light`/`dark` 采集并记录；不虚构原型 R1–R8/A1–A4 等不存在状态；
  - `scripts/visual-auth.mjs` 骨架（不完成 DS-2+ 全矩阵断言）：生产构建启动/URL、截图/manifest、环境字段、连续两次稳定性检查、原型参考/旧基线比较入口；实现/记录 P2-02 接口覆盖表（pathname 精确/正则 + 方法；动态 requestId；未预期请求 abort+fail；不静默透传真实网络；无固定 sleep）；
  - 基准记录：确认实际 baseline commit SHA 且视觉相关源码相对 `0f6c0d2` 无差异（`git diff --stat 0f6c0d2..HEAD -- apps packages` 核查，文档/规划提交差异记录）；Node/pnpm/Chromium/OS/字体/viewport/DPR/locale/timezone/主题/prefers-color-scheme/reduced-motion/日期控制/mask/脚本版本写入 manifest；
  - 记录当前文档与真实代码的核对结果（特别 P1-01 的 HomeRoute/useBootstrap/useSession 现状、P1-03 来源/RP/bootstrap、P1-04 凭据集合查询）。
- **前置依赖**：核对上述启动条件及基准提交，记录实际 SHA。
- **修改路径**：
  - `specs/154-web-design-system-auth/component-inventory.md`、`token-mapping.md`（仅事实校正，必要时）；
  - `specs/154-web-design-system-auth/evidence/baseline/*`、`manifest.json`（实施时新增）；
  - `scripts/visual-auth.mjs`（实施时新增）；
  - 不修改任何业务源码、旧测试、依赖、构建配置、冻结原型。
- **必须保留的能力**：不改产品行为、认证协议、token/组件/路由/主题键；所有旧页面/旧共享组件保持既有视觉与功能；不新增生产路由/演示入口/依赖；不泄露秘密。
- **非目标**：不实现新 token/新组件/认证视觉；不修旧页面 bug；不修改规范/契约/ADR；不采集正式视觉验收最终截图或人工签核。
- **失败路径**：
  - 任一必采基线无法采集：记录具体原因/命令输出/依赖并阻塞 DS-1，不能拿近似画面、mock 页面或“未覆盖项”替代；解决后重采；
  - 基准 commit 与 `0f6c0d2` 存在影响视觉的业务源码差异：停止并确认新基线/回退，不直接沿用旧预期；
  - 环境不同导致连续两次截图不一致：记录并建立可复现环境（同 build/浏览器/字体/DPR/时间/mask），不修改基线掩盖；
  - 夹具截图意外包含秘密/真实主机/用户项目：删除重采，合成 sentinel 扫描失败即阻塞；不把秘密留在仓库；
  - `scripts/visual-auth.mjs` 拦截规则误用单星号 glob/未声明请求透传：修正为 pathname 正则/谓词 + 方法并 abort；不得静默依赖真实网络。
- **测试计划**：脚本自身 smoke（基线状态/原型参考截图、manifest 全部环境字段与图片哈希、连续两次稳定、路径存在、未声明请求会 abort+fail 的单测/检查）；只读文档一致性/相对链接/基准源码 diff 验证；不运行产品单测不替代旧基线。
- **视觉验收要求**：旧基线使用 production build 与固定环境；manifest 记录实际 baseline SHA/所有 §visual-acceptance 5.1 环境项/两次稳定性/mask 规则/脚本版本；旧认证/旧组件截图注明历史或 legacy 默认；旧工作区/资源 6 组与 153 基线同状态可比较；原型参考仅 L1/R9，九个视口×浅/深；秘密扫描通过。
- **旧页面兼容性验证**：建立 DS-1 production build 基线本身作为后续 DS-2～DS-8 的 0 像素回归依据；不修改旧页面元素/样式；记录旧基线可复现命令。
- **回滚方式**：文档/脚本/证据提交可 `git revert`；无产品/数据影响；不覆盖历史证据（轮次目录/manifest 可追溯）。
- **提交边界**：单一提交 `docs(web): solidifying phase 1 baselines and visual harness (DS-1)`（或仓库约定文档/测试脚本提交）；仅本任务审计事实基线/脚本骨架/证据，不夹带 DS-2 代码；本轮规划提交不含这些变更。
- **完成条件**：spec ready 且相关人类决策已确认；视觉相关源码与基准一致/已记录基准 SHA；全部必采项有效采集、连续两次稳定、manifest/秘密扫描通过；原型参考 L1/R9 九视口×浅深采集；脚本骨架与 P2-02 拦截策略/失败测试 available；未修改生产代码/原型/依赖/测试。

**DS-1 执行记录（2026-12-20）**：基线采集时工作树 HEAD 为 `6f71609`（`refactor/web-ui`）；`git diff --stat 0f6c0d2..HEAD -- apps packages` 为空，视觉相关业务源码与基准 `0f6c0d2` 一致。复核确认 `HomeRoute`/`useAuth`/`AuthScreen` 当前行为与规格 §11.1 一致；服务端 `bootstrap.ts` 的 `passkeyRegistered` 经 `listActiveCredentialsByRpId(runtime.rpId).length > 0` 计算（P1-04 事实）。新增测试专用 `apps/web/visual.html` + `apps/web/src/test/visualFixture.tsx` + `apps/web/vite.visual.config.ts`（不进入生产构建）与 `scripts/visual-auth.mjs`（pathname 精确/正则 + 方法拦截、未声明请求 abort+fail、固定时间/环境、连续两次截图哈希、Pillow 对照、self-test）。生产构建（普通 + `VITE_USE_MOCKS=1` mock 生产构建 + 旧组件隔离 fixture 构建）采集证据至 `specs/154-web-design-system-auth/evidence/baseline/`：`manifest.json` 记录 106 张稳定截图（旧页面 42 + 旧认证/提示 12 + 旧组件 16 + 冻结原型 L1/R9 九视口×浅深 36），全部两次哈希一致；`--compare-baseline --skip-build` 对 58 项旧页面/旧组件复拍 0 差异；`--self-test` 验证 manifest 106/106、哈希、环境字段、未声明请求 abort 与错误方法失败；manifest/路径/PNG 元数据无敏感信息（终端基线改用 cwd=`~` 的合成终端）。环境：macOS 27.0.1 arm64、Node v24.22.2、pnpm 10.34.9、Playwright Chromium 1.65（`--disable-gpu --disable-partial-raster --force-color-profile=srgb` 固定抗锯齿）、fixed time 2026-12-20T10:00:00Z。复现命令：`node scripts/visual-auth.mjs --capture-baseline` / `node scripts/visual-auth.mjs --compare-baseline --skip-build` / `node scripts/visual-auth.mjs --self-test`。未修改业务源码、旧测试、依赖、构建配置或冻结原型。

### DS-2 设计变量、颜色、主题、字体、间距、圆角、阴影、动效、层级、安全区

- **状态**：`done`（2026-12-20）
- **预计实施粒度**：1–2 天（token 定义/映射 + 测试 + 旧基线复核；不含组件实现）
- **依赖**：DS-1；人类确认 Q1（命名空间/兼容）、Q2（共享组件 opt-in 原则）、Q10（viewport-fit/安全区策略）、Q14（对比度候选颜色处理；至少确认候选或替代达标方案）
- **目标**：按 token-mapping 实现 `--ds-*` 语义变量、Tailwind v4 映射、浅/深/跟随系统 token、焦点 utility、字体/间距/圆角/阴影/动效/层级/安全区 token；保持旧变量/旧 base 不动，旧页面 production build 基线 0 差异；按 §2 分类阈值处理可访问性冲突，不擅自修改原型或旧 token。
- **交付物**：
  - 新增 `apps/web/src/styles/design-tokens.css`（`:root` 浅色 + `:root[data-theme="dark"]` 深色全部 token；含人类确认后的 Q14 候选/替代值及原型原始记录注释，不改变旧 CSS）；
  - `apps/web/src/styles/global.css` 仅追加 `@theme inline` `ds` 映射与 `.ds-focus-ring`/新 utility；不修改旧 token/base/旧 shadow/滚动条/reduced-motion；
  - 主题/token 测试：浅/深/系统解析与期望值、旧 token 值未变、`data-theme`/`colorScheme`、Portal 继承、无第二套状态、禁止新组件使用 `dark:` 的静态检查（按需）；对比度计算辅助/测试覆盖 §2.2 分类与浅/深高风险组合（只读计算逻辑/断言；不新增产品依赖）。
  - Review 1 材料：token 完整性/映射/隔离/Portal/旧页面 0 差异/可访问性处理/安全区/基线结果。
- **前置依赖**：DS-1；Q1/Q2/Q10/Q14 人类确认（若拒绝候选值，按确认方案更新 token-mapping 后再实现，不擅自采用其他方案）。
- **修改路径**：`apps/web/src/styles/design-tokens.css`（新）、`apps/web/src/styles/global.css`（仅追加）、相关 token/主题测试（`apps/web/src/app/ThemeProvider.test.tsx` 或新 `designTokens.test.ts`）、`specs/154-web-design-system-auth/evidence/` 记录本轮旧基线复拍与 Review 1 材料；不改旧 tokens.css、ThemeProvider 逻辑、index.html viewport、业务组件。
- **必须保留的能力**：旧 `--canvas/--surface*/--line*/--ink*/--accent*/--success/--warning/--danger/--glass/--shadow*/--r-*` 原值、旧 Tailwind 映射、旧 body 13.5/1.45、旧组件/旧页面视觉、`larness.theme` 单主题机制；Portal/Toast 正确继承；不改旧页面 token 解决新组件对比度。
- **非目标**：不改 `ThemeProvider` 逻辑/默认/存储；不全局添加 `viewport-fit=cover`；不新增 Tailwind config；不改 startup 颜色；不实现组件或认证页面；不更改原型/旧视觉。
- **失败路径**：
  - 旧 token 同名覆盖/旧映射误改：回退并改用 `ds-` 前缀；
  - 暗色值缺失/系统主题不匹配：补全并测试 `emulateMedia`；
  - 旧页面基线任何像素差：回退本次改动/移除新增非预期规则，不更新基线；
  - 对比度候选未获 Q14 确认/仍不达阈值：保持 draft/阻塞 DS-2 相关实现，记录未决并请人类确认；不得放宽阈值或悄悄改旧 token；
  - 半透明颜色计算未合成/只测静态默认：补齐实际合成与多状态测试，不通过不合并。
- **测试计划**：token 浅/深/系统值断言；旧 token 不变断言；Portal/Toast body 继承（临时测试组件断言）；对比度计算测试覆盖分类阈值/深浅/hover-selected-focus-error/半透明（验证计算而非只打印）；旧 production build 基线复拍 0 差异；`pnpm --filter @larness/web typecheck`/相关测试、`pnpm check`。
- **视觉验收要求**：新 token 计算值/候选确认状态与 token-mapping 一致；普通文字 ≥4.5、需识别交互非文本 ≥3、装饰/禁用分类记录；旧基线 0 差异；无新增 `!important`/全局 base 修改；Review 1 通过后才进入公共组件大规模建设。
- **旧页面兼容性验证**：旧工作区/资源/旧共享组件 production build 必采项与 DS-1 基线逐像素有效区域 0 差异；旧主题/旧 Tailwind 映射未改；旧 `Toast`/Portal 行为不变。
- **回滚方式**：单提交回退删除新 token/追加映射/测试；无数据迁移，旧主题键不受影响。
- **提交边界**：单一提交 `feat(web): add V3.2.1 design tokens and theme mappings (DS-2)`；不含组件/认证实现。
- **完成条件**：token/主题/对比度/旧基线/Portal 测试通过；Review 1 自检结论与证据；未修改旧变量/业务代码/原型；完成 Q14 确认方案的实现并记录。

**DS-2 执行记录（2026-12-20）**：新增 `apps/web/src/styles/design-tokens.css`（浅/深 `--ds-*` 语义变量，含 Q14 确认的 `#656A74`/`#949AA5` 辅助文字、`#838B98`/`rgba(255,255,255,.34)` 交互边界与 `--ds-border-interactive-selected` 选中背景强调色边界；字体/字号/行高/字重/字距、4px 间距、圆角、阴影、动效、层级带、安全区与 Auth 几何常量完整）；`global.css` 仅追加 `design-tokens.css` import、`@theme inline` `ds` 映射与 `.ds-*` utility（旧 token/base/旧映射/`focus-visible`/reduced-motion 未改，无新增 `!important`）；`ThemeProvider` 逻辑未改。新增 `apps/web/src/test/contrast.ts` 与 `designTokens.test.ts`（token 值/完整性/新旧隔离/对比度分类与半透明合成/旧 `tokens.css` 不变），扩展 `ThemeProvider.test.tsx`（light/dark/system、`data-theme`/`colorScheme`、单存储键、Radix Dialog/Toast Portal 主题继承）。`node scripts/visual-auth.mjs --review-tokens` 在 Chromium 验证 light/dark/system-light/system-dark 四主题 computed token、Portal/Toast 继承、安全区公式 `47px+28px=75px`，0 mismatch，证据 `evidence/review-1/browser-token-report.md` 与 4 张截图；`--compare-baseline` 重拍 58 项旧页面/旧组件 `changed_pixels=0`/`max_channel_diff=0`。定向 Web 测试 9/9 通过；`pnpm check` Web 83 文件/626 项、Agent 80+1 跳过、Server 1382+1 失败（既有 `m2-poc.test.ts` watcher 15s 超时，单文件复跑 4/4 通过）/15 跳过；`pnpm build` 通过。Review 1 自检通过（执行者自检，非人工签核），见 `evidence/review-1.md`；无旧业务源码/旧测试/依赖/冻结原型改动。

### DS-3a 基础动作与输入控件

- **状态**：`done`（2026-12-20）
- **预计实施粒度**：1–2 天（Button/IconButton/Input/Textarea/Field/FieldError/LoadingIndicator/Kbd + 测试/旧基线复核）
- **依赖**：DS-2 完成且 Review 1 自检通过。
- **目标**：在 `@larness/ui` 实现/扩展 Button、IconButton、Input、Textarea、Field/FieldError、LoadingIndicator、Kbd 的 V3.2.1 能力与显式 `appearance="v321"` 外观；旧默认保持视觉逐字节不变；补齐独立组件测试与对比度验收。
- **交付物**：
  - `packages/ui/src/button.tsx`：保留 legacy 5 variants/2 sizes/旧样式；显式 v321 appearance、石墨主操作/quiet/text/danger variants、`loading`/`loadingLabel`/`aria-busy`、通用 44px/Auth 扩展尺寸或 Auth 壳样式约定、disabled token 可读；
  - `icon-button.tsx`：legacy 28px 保持；v321 appearance/size、44 命中、aria-label/title/aria-pressed/disabled/focus；
  - `form-controls.tsx`：Input/Textarea v321 appearance（46px 最小高/圆角 12/背景内容/边框控制或人类确认后的 `--ds-border-interactive`/16px 移动/aria-invalid/focus ring）、`invalid?`；legacy 默认不变；
  - 新增 `field.tsx`（Field/FieldError，id/aria-describedby/aria-invalid 关联、错误就地、无需 change 触发时清除规则）、`loading-indicator.tsx`（role/status、inline、reduced motion）、`kbd.tsx` 扩展 v321 appearance；
  - `packages/ui/src/index.ts` 导出新组件/类型；
  - 组件测试 `apps/web/src/components/ui/Button.test.tsx`/`IconButton.test.tsx`/`Input.test.tsx`/`Textarea.test.tsx`/`Field.test.tsx`/`LoadingIndicator.test.tsx`/`Kbd.test.tsx`（含键盘/焦点/禁用/loading/ON/深色/触控/对比度类断言/长文本）；旧默认基线复核。
- **前置依赖**：DS-2（Review 1 自检通过）；spec §10.1/§10.2；Q1/Q2/Q14 已确认；Q9 若影响 Toast 不在此任务。
- **修改路径**：`packages/ui/src/button.tsx`、`icon-button.tsx`、`form-controls.tsx`、`kbd.tsx`、新增 `field.tsx`/`loading-indicator.tsx`、`index.ts`；`apps/web/src/components/ui/` 新增测试；新样式仅使用 DS-2 与人类确认后的 token/utility，不改旧规则。
- **必须保留的能力**：旧 Button/IconButton/Input/Textarea/Kbd 导出、默认 props/class/尺寸/焦点/视觉；全部旧调用方（17 Button、14 Input、4 Textarea、TopBar/Window/Composer 等 IconButton、ProjectSidebar Kbd）行为与像素不变；不引入业务依赖/API。
- **非目标**：不把旧调用点改为 v321；不实现 Switch/Radio/Select/Dropdown/Tooltip/Tabs（DS-3b）、弹窗/Toast/页面结构（DS-4/5）；不改认证页面；不改旧 token/global base；不为未确认组件预设复杂配置参数。
- **失败路径**：
  - 旧调用默认像素/尺寸变化：对比 DS-1 基线并回退 class 改动，legacy 输出与修改前一致；
  - loading 仍触发回调/双击：禁用/阻止与 aria-busy 测试；Field id 重复/错误不关联/修正不清除：render-prop/useId/清除测试；readOnly/IME/Enter 行为改变：原生行为保留；
  - 对比度未按分类达标（如 Input 边框候选未确认/未达到 3、错误色不足）：停止并记录/回到 Q14 确认方案，不改旧 token/不放宽断言；
  - 新组件写死色/用 `dark:`：静态 review/test 拦截。
- **测试计划**：新增组件测试覆盖 spec §10 共同基线及差异（variants/sizes/appearance、hover/active/disabled/loading、focus-visible、键盘 Enter/Space、触控 44、深色 token、长文本/窄屏、ARIA、回调、对比度分类）；旧默认 class/视觉回归与旧调用方测试（AuthScreen、JobsDialog、MemoryDialog、ModelSettingsDialog、WebSearchSettingsDialog、ProjectDialog、ProjectSidebar、Composer 等）；DS-1 基线 0 差异；`pnpm check`。
- **视觉验收要求**：旧页面/旧组件基线仍 0 差异；新组件隔离夹具浅/深 token/焦点可见/44 触控/loading 不改变尺寸；对比度按 token-mapping §2 分类通过并记录（候选 Q14 须人类确认）；无 `!important`/旧变量覆盖；组件隔离展示证据纳入 Review 2。
- **旧页面兼容性验证**：DS-1 旧基线必采项（工作区/资源/旧 Button/Input/Toast/ErrorMessage 关联）0 差异；旧调用方测试/E2E 不回归。
- **回滚方式**：单提交回退新增/修改组件/测试，恢复旧默认；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 core action and input controls (DS-3a)`；不夹带 DS-3b/4/5/6/7。
- **完成条件**：所有新组件测试与对比度分类断言通过；旧默认/旧基线 0 差异；类型检查/`pnpm check` 通过；Review 2 后续通过前不进入 DS-6（按确认规则）。

**DS-3a 执行记录（2026-12-20）**：在 `@larness/ui` 扩展/新增 V3.2.1 基础动作与输入控件：`Button` 增加 `appearance="v321"`、primary/secondary/ghost/soft/text/danger、sm/md/auth-primary/auth-secondary（52/46 几何）、`loading`/`loadingLabel`/`aria-busy` 与禁用可读 token（legacy 5 variants/2 sizes 输出不变）；`IconButton` 增加 v321 外观、sm/md/lg 与 `ds-tap-44` 命中/active/danger/focus；`Input`/`Textarea` 增加 v321 外观、46/92 几何、交互边界 token、invalid/aria-invalid、focus ring+halo、disabled/readOnly 与 16px 输入字号；新增 `Field`/`FieldError`（render-prop 或 clone 关联 id/description/error、`aria-invalid`/`aria-describedby`、`aria-required`、无抢焦点）与 `LoadingIndicator`（12/16/20、role=status/aria-live、decorative aria-hidden、reduced-motion）；`Kbd` 增加 v321 外观；`index.ts` 导出新组件与类型。新增 `apps/web/src/components/ui/*.test.tsx` 19 项（variants/sizes/loading 防重/键盘/焦点/44 命中/ARIA/invalid/深色 token/长错误）；旧调用方默认未改。验证：定向组件+token 测试 24/24；`pnpm check` 通过（Web 89 文件 / 645 项、Agent 80+1 跳过、Server 1383+15 跳过）；`--compare-baseline` 58 项旧页面/组件 `changed_pixels=0`/`max_channel_diff=0`；`pnpm build` 随 compare 的 production 构建通过；无旧业务页面/旧测试/依赖/冻结原型改动。隔离视觉展示纳入 DS-5b / Review 2 统一截图评审。

### DS-3b 选择、切换与浮层触发控件

- **状态**：`done`（2026-12-20）
- **预计实施粒度**：1.5–2 天（Switch/Checkbox/Radio/FormSelect/DropdownMenu/Hint/Tabs + 测试；若实际超出 2 天提前拆分并请确认）
- **依赖**：DS-2、DS-3a（Review 1 自检通过；Review 2 后续覆盖）
- **目标**：实现/扩展 Switch、Checkbox(v321)、Radio/RadioGroup、FormSelect（唯一 Select，v321 appearance）、DropdownMenu 家族(v321 context)、Tooltip/Hint(v321)、Tabs(v321) 的组件能力、对比度与键盘/触控测试；保留旧默认与旧交互；核实 FormSelect 语义能力差异。
- **交付物**：
  - 新增 `switch.tsx`（role=switch/aria-checked、轨道 46×28/命中 46×44、独立点击区、键盘、disabled/focus、需要边界时使用确认后的交互边界 token 达 3:1）；
  - 新增 `radio.tsx`（RadioGroup/Radio，原生语义/方向键 roving/受控、label/说明）；
  - `form-controls.tsx` Checkbox v321 appearance/label/indeterminate、FormSelect v321 appearance/invalid/size/ARIA/键盘/菜单项 44/可用高度；记录现有 DropdownMenu 语义与能力核实（Q3）；
  - `dropdown-menu.tsx` v321 appearance context（Content/Item/RadioItem/Label/Separator token 化、hover/selected/disabled/danger、焦点归还、保留 z 层）；
  - `tooltip.tsx` Hint v321 appearance/token/最大宽换行/Esc/aria；`tabs.tsx` v321 appearance/size/token 选中/无 ResizeObserver fallback/保留旧测量逻辑；
  - `index.ts` 导出；新增组件测试 `Switch`/`Radio`/`FormSelect`/`DropdownMenu`/`Hint`/`Tabs`/`Checkbox` 与类型导出断言；隔离组件视觉展示证据。
- **前置依赖**：DS-3a；spec §10.2；Q2/Q3/Q14 已确认（FormSelect 若发现能力缺口记录差异，不擅自新增依赖）。
- **修改路径**：`packages/ui/src/switch.tsx`、`radio.tsx`、`form-controls.tsx`、`dropdown-menu.tsx`、`tooltip.tsx`、`tabs.tsx`、`index.ts`；`apps/web/src/components/ui/` 测试；不改旧调用点/旧页面结构。
- **必须保留的能力**：旧 Checkbox/FormSelect/DropdownMenu/Hint/Tabs 默认视觉/尺寸、`modal={false}`/`z-[200]`/`z-[350]` 可用高度、旧 Tabs 测量/动画、焦点行为与现有调用方（5 个管理弹窗/侧栏/Git/Composer/TopBar/项目对话框/资源侧栏等）行为。
- **非目标**：不新增 `Select` 平行导出或 Radix Select 依赖；不新增 `AlertDialog`；不把旧菜单/Tabs 改 v321；不实现弹层 Dialog/BottomSheet/Toast（DS-4）；不改认证页面；不预设复杂配置框架。
- **失败路径**：
  - 菜单键盘/焦点归还/可用高度/层级回归：Radix 行为测试与旧特殊 z/overlayClassName 保留；
  - Switch 点击冒泡误触行/命中区不足/相邻重叠：行级 + bounding box 测试；
  - Radio 受控不一致/方向键失效；FormSelect 选择/焦点/ARIA 语义不符或能力缺口：测试并记录缺口，不简单改名；
  - Tabs 无 ResizeObserver/禁用/键盘回退；旧调用默认视觉变化：基线/旧测试拦截并回退；
  - 对比度/焦点环未按分类达标：停止并按 Q14 确认方案/记录，不改旧 token/不放宽阈值。
- **测试计划**：新组件测试覆盖 spec §10.1 基线及差异（键盘模型、触控 44、深色 token、ARIA、回调、长选项/文案、Portal 主题继承、无 ResizeObserver、disabled、选中非仅颜色、对比度分类）；现有 `ProjectResourceSidebar.test`、管理弹窗/`GitChangesPanel`/`TopBar`/`Composer` 测试；DS-1 基线 0 差异；`pnpm check`。
- **视觉验收要求**：旧页面/旧组件基线仍 0 差异；新组件隔离夹具浅/深 token/几何/对比度分类/焦点可见/触控通过；无 `!important`；Portal 菜单继承主题；隔离展示证据纳入 Review 2。
- **旧页面兼容性验证**：旧菜单/Tabs/FormSelect/Checkbox/Hint 默认行为与旧页面基线 0 差异；现有调用方测试/E2E 通过。
- **回滚方式**：单提交回退新增/修改组件/测试，恢复旧默认；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 selection and toggle controls (DS-3b)`；不夹带 DS-4/5/6/7。
- **完成条件**：组件测试/键盘/触控/深色/对比度/旧基线通过；FormSelect 能力核实记录；`pnpm check` 通过；隔离展示证据齐备，待 Review 2 统一评审。

**DS-3b 执行记录（2026-12-20）**：新增 `Switch`（role=switch/aria-checked、46×44 命中、46×28 轨道、未选中使用 Q14 交互边界 token、独立点击不冒泡、Space/Enter/disabled）；`RadioGroup`/`Radio`（radiogroup、受控选择、原生 radio、label/description、44 行、disabled、Q14 边界）；`Checkbox` v321（18px、44px label 行、indeterminate、Q14 边界、disabled）；`FormSelect` v321（唯一 Select；46px trigger、交互边界/invalid/aria-describedby/id、Chevron、v321 菜单项 44 触控、z-[350] 容量与触发器宽度约束保留）；`DropdownMenu` v321 Context（Content/Label/Item/RadioItem/Separator token 化、danger/leading、Check 指示、disabled/hover/selected、z-[200] 与 Portal 保留，legacy class 不变）；`Hint` v321（`--ds-action-primary` 反转气泡、240px 换行、Esc/ARIA 由 Radix 提供）；`Tabs` v321（Tabs Context、secondary 列表/selected thumb、trigger 32/移动 44、无 ResizeObserver 回退保留）；`index.ts` 导出新组件/类型。**FormSelect 语义核实（Q3）**：仍基于 Radix DropdownMenu（role=menu / menuitemradio，非 native select/ARIA listbox），提供 Arrow/Home/End/Enter/Esc/typeahead 菜单键盘模型与焦点归还；不新增平行 Select 或 `@radix-ui/react-select` 依赖，差异记录供阶段 2 需要时再评估。新增 `apps/web/src/components/ui/` 7 个测试文件 13 项（共组件测试 32 项）；验证：`pnpm check` 通过（Web 96 文件 / 658 项、Agent 80+1 跳过、Server 1383+15 跳过）、`pnpm --filter @larness/web typecheck` 通过、`--compare-baseline` 58 项旧页面/旧组件 0 像素差异、production 构建通过；无旧默认/旧页面/旧测试/依赖/冻结原型改动。隔离视觉展示纳入 DS-5b / Review 2。

### DS-4 弹窗、底部面板与统一反馈

- **状态**：`done`（2026-12-20）
- **预计实施粒度**：1.5–2 天（Dialog/ConfirmDialog/BottomSheet/Toast v321 + 测试/旧基线复核；若实际超出 2 天提前拆分并请确认）
- **依赖**：DS-2、DS-3a（Review 1 自检通过；Review 2 后续覆盖）
- **目标**：实现 Dialog/ConfirmDialog v321 外观、BottomSheet、Toast v321 外观与 Alert 语义统一；保留 Radix Portal/焦点/嵌套层级/ToastHost/全局 Toast 单实例行为与旧默认像素；验证对比度与移动触控。
- **交付物**：
  - `dialog.tsx`：`DialogContent` v321 appearance（背景内容/圆角 22/`--ds-shadow-float`/`--ds-scrim`/尺寸滚动/标题描述层级），context 传 appearance 给 Title/Description；保留旧默认/`overlayClassName`/z300/301/`ToastHost`；
  - `confirm-dialog.tsx`：`appearance="v321"` 桌面 380px Alert/圆角 22/危险主按钮 `--ds-danger`/quiet 取消/初始焦点取消/pending 阻止关闭/error 经 ToastHost；`role="alertdialog"`；承载 AlertDialog 语义（不新增平行导出）；核实现有 role/能力缺口；
  - 新增 `bottom-sheet.tsx`：基于 Radix Dialog；移动贴底宽 100% max-width 520/max-height 86%/顶部圆角 26/底部直角/padding 8 16 safe-bottom+16/grabber 36×4（装饰 aria-hidden，非交互识别则保留浅色）/head 最小高 40/标题 17/22/关闭 44/desc；≥768px 居中 440/圆角 22/阴影/无 grabber/head 32/标题 17/23；焦点陷阱/初始焦点/Esc/遮罩/归还；不自动叠多层；
  - `toast.tsx`/`error-message.tsx`：新增 `appearance?: "legacy"|"v321"`（默认 legacy），v321 保留正式卡片/图标/retry/关闭结构仅 token 化（不改成原型模拟深色胶囊），移动 retry/关闭命中区 ≥44；保留 `TOAST_LAYER_CLASS`/`top-14 z-[360]`/`toastLayer`/`ToastHost`/自动消失/error 持久/retry/关闭/热修复类名重写；`ErrorMessage` 透传 appearance；不新增第二消息组件/宿主；
  - `index.ts` 导出 BottomSheet；新增 `Dialog.test.tsx`/`ConfirmDialog.test.tsx`/`BottomSheet.test.tsx`、扩展 `Toast.test.tsx` v321（保留旧用例）；隔离组件展示证据。
- **前置依赖**：DS-3a；spec §10.4；Q2/Q3/Q9/Q14 已确认（Toast 分类/opt-in 范围按 Q9）。
- **修改路径**：`packages/ui/src/dialog.tsx`、`confirm-dialog.tsx`、`toast.tsx`、`error-message.tsx`、新增 `bottom-sheet.tsx`、`index.ts`；组件测试；不改旧 `AdminDialogShell`/旧弹窗调用默认；不改 `docs/architecture/ui-feedback.md` 强制规则（如需同步外观过渡说明仅文档，且按 Q9）。
- **必须保留的能力**：旧 Dialog/ConfirmDialog/Toast/ErrorMessage 默认外观/行为、嵌套层级 z310/311、初始取消焦点、pending 防关闭、ToastHost 位置、body 全局单条 Toast/top-14/z-[360]、全部 `Toast.test` 断言、旧管理/项目/文件确认流程；只新增显式外观不改变旧默认。
- **非目标**：不新增第二套 Modal/AlertDialog/Toast/反馈宿主；不改旧调用点启用 v321（Auth 在 DS-6 显式使用）；不新增 `window.alert/confirm`；不改 Radix 依赖版本/旧层级数值；不改业务状态/工作区。
- **失败路径**：
  - 焦点陷阱/初始焦点/归还/嵌套层级回归：测试嵌套 overlayClassName 场景与 `ModelSettingsDialog` 断言；
  - pending 时 Esc/外部关闭/关闭按钮仍关闭：阻止并保持，完成后允许；
  - Toast 被 Portal/堆叠遮挡/脱离 dialog 或出现多个宿主：保留全局层/ToastHost/热修复测试；v321 不新建层；
  - BottomSheet 移动安全区/长内容/键盘裁切：测试高度滚动/安全区变量/关闭可点击；对比度/焦点环不达标按分类/确认方案修复；
  - 旧默认 class 改动：旧基线/旧测试失败即回退 legacy 分支。
- **测试计划**：新组件测试覆盖焦点陷阱/初始焦点/归还、Esc/遮罩/pending、role=alertdialog、危险/quiet 颜色、移动/桌面几何/安全区、Portal 主题、长内容滚动、Toast v321 移动 44/长文案/深浅色/不新层/对比度分类；保留全部 `Toast.test`/旧 ConfirmDialog 调用/`ModelSettingsDialog` 嵌套层级/`ServiceOpsDialog` 等；DS-1 旧基线 0 差异；`pnpm check`。
- **视觉验收要求**：旧共享组件/旧页面基线仍 0 差异；新组件隔离夹具浅/深 token/圆角/遮罩/焦点/移动 44/对比度分类通过；旧弹窗视觉/层级未变；隔离展示证据纳入 Review 2。
- **旧页面兼容性验证**：旧 Dialog/ConfirmDialog/Toast/ErrorMessage 必采基线与旧弹窗调用方行为/像素 0 差异；旧 E2E 回归。
- **回滚方式**：单提交回退新外观/BottomSheet/Toast v321 与测试，旧默认不变；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 dialogs, bottom sheet and feedback (DS-4)`；不夹带认证页面/其他组件。
- **完成条件**：组件测试/焦点/层级/主题/对比度/旧基线通过；`pnpm check` 通过；隔离展示证据齐备待 Review 2。

**DS-4 执行记录（2026-12-20）**：`Dialog` 新增 `appearance="v321"`/`size`（sm/md/lg=380/440/560）与 context 传递 Title/Description（内容 bg-content、圆角 22、`--ds-shadow-float`、滚动最大高 `min(82vh,720px)`、遮罩 `--ds-scrim`、嵌套 overlay z 协议保留、ToastHost 保留）；`ConfirmDialog` v321（`role="alertdialog"`、380px Alert、圆角 22、`px/pt/pb 22/22/18`、居中标题+左对齐说明、初始焦点取消、pending 阻止 Esc/外部关闭、error 继续经 ToastHost、DOM 确认在前/取消在后 + 桌面 row-reverse/移动纵向、危险主按钮 `--ds-danger`、取消 quiet；legacy 默认完全保留）；新增 `BottomSheet`（Radix Dialog Portal/焦点陷阱/归还；移动贴底 520/86%/顶圆角 26/底部直角/padding 8 16 safe-bottom+16/grabber 36×4/标题 17/22/关闭 44；≥768 居中 440/圆角 22/无 grabber/max-height min(82vh,720px)/padding 18 20 20；支持 initialFocusRef/onOpenAutoFocus/footer/closeLabel）；`Toast`/`ErrorMessage` 新增 `appearance="v321"`（保留唯一 body 提示层 `top-14 z-[360]`/ToastHost/单条替换/error 持久/retry/关闭语义，token 卡片/阴影/图标与移动操作 44 命中；legacy class 不变）。新增 `Dialog/ConfirmDialog/BottomSheet/ToastV321` 测试 9 项；验证：`pnpm check` 通过（Web 100 文件 / 667 项、Agent 80+1 跳过、Server 1383+15 跳过）、`--compare-baseline` 58 项旧页面/旧组件 0 像素差异、production 构建通过；无旧默认/旧页面/旧测试/依赖/冻结原型改动。隔离组件展示纳入 DS-5b / Review 2。

### DS-5a 页面结构与列表体系

- **状态**：`done`（2026-12-20）
- **预计实施粒度**：1–2 天（6 个结构组件 + 测试/隔离视觉证据）
- **依赖**：DS-2、DS-3a（核实无 DS-3b/4 技术依赖；Review 2 后续统一评审）
- **目标**：在 `@larness/ui` 落地 PageHeader、CompactNavigation、SectionHeader、GroupedList、ListRow、DetailRow 与测试/隔离视觉展示；服务后续管理/工作空间模块，不接入旧页面；最小 Props、不预设复杂配置框架。
- **交付物**：
  - 新增 `page-header.tsx`（900 断点 primary/detail/responsive、移动 32/38 600 左对齐+44px 返回行/桌面 26/32 600；detail 移动紧凑 17/22+桌面 22/28+左返回；返回由调用方提供）；
  - `compact-navigation.tsx`（三列 108/minmax(0,1fr)/108、高 52、左返回 44、居中 17/22 600、右操作 44、长标题处理）；
  - `section-header.tsx`（13/18 500 次文字、左缩进 4、与列表 8/组间 24、可选右侧操作 44）；
  - `grouped-list.tsx`（白底内容/圆角 18/无阴影/overflow hidden/ul 或 div 语义/选中裁切）；
  - `list-row.tsx`（最小高 54/68/自然增长、padding 14、图标 30 与文字 gap 12、主 16/22 450 可换行不省略、副 13/18、trailing 不重叠、分割线缩进 58/44、selected/hover/focus 三层、aria-current、button/a/div/li 语义、开关与行独立点击）；
  - `detail-row.tsx`（最小高 54、左右 16、label 次文字/value 主文字 450 右对齐、dt/dd 语义、长值换行、窄屏堆叠）；
  - `index.ts` 导出；组件测试 `apps/web/src/components/ui/PageHeader.test.tsx` 等；隔离视觉展示截图/证据（浅深/桌面移动/长文本/关键状态）。
- **前置依赖**：DS-2、DS-3a；Q11（DS-5 拆分/范围）与 Q14（对比度修正）已确认；组件不依赖 DS-5b（如实施中发现共用 IconContainer/状态组件，调整依赖为共享前置或避免循环，并记录）。
- **修改路径**：`packages/ui/src/` 上述 6 个新组件文件 + `index.ts`；必要时 `apps/web/src/styles/` 追加 `ds-` 专用样式；组件测试；不改 `apps/web/src/components/common/*` 旧文件/旧页面调用。
- **必须保留的能力**：旧页面布局/字号/列表/空态/弹窗外壳/旧 `StatusDot`/旧 common 文件像素与行为不变；新组件不访问路由/查询/认证 store、不新增生产展示路由/依赖。
- **非目标**：不迁移旧管理/侧栏/对话/资源页；不替换旧 common 文件；不实现业务数据推导/配置驱动页面框架；不新增 `!important`/全局 reset；不实现 DS-5b 的 IconContainer/StatusIndicator/EmptyState/ErrorState（除非确认依赖调整并单列，不夹带）。
- **失败路径**：
  - 900/768 断点/移动桌面结构与规范不符：组件测试 + DS-8 浏览器断言修正；
  - ListRow 嵌套交互/开关与行冲突/主标题被省略/长文本溢出：独立点击区、自然增长、语义测试；
  - PageHeader 返回无真实标签/层级重复/标题唯一性：调用方 test/ARIA；
  - 旧页面视觉变化（误触旧样式）：基线 0 差异回退；对比度（辅助文字颜色/焦点/行选中）不达标按分类/Q14 方案修复。
- **测试计划**：每组件独立测试覆盖 spec §10.1 共同基线与 §10.3 差异（尺寸/间距/token/浅深、长文本换行、ARIA/角色、交互槽/selected/disabled、响应式 class/断点、焦点可见、对比度分类）；不接入旧页面的隔离视觉展示；旧基线 0 差异；`pnpm check`。
- **视觉验收要求**：组件隔离夹具浅/深符合 token-mapping 几何/间距/圆角/无装饰阴影/对比度分类；长文本/窄屏/移动/桌面/关键状态截图证据齐全；旧页面基线 0 差异；无 `!important`。
- **旧页面兼容性验证**：DS-1 旧页面与旧共享组件基线 0 差异；旧页面不引用新结构组件（阶段 1 无正式迁移）；现有旧测试/E2E 全通过。
- **回滚方式**：单提交回退新增组件/导出/测试；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 page structure and list components (DS-5a)`；不夹带 DS-5b/认证实现。
- **完成条件**：组件测试/隔离视觉证据/对比度/旧基线通过；`pnpm check` 通过；Review 2 后续通过前不进入 DS-6（按确认规则）。

**DS-5a 执行记录（2026-12-20）**：新增 `PageHeader`（primary/detail/responsive 三变体，移动 32/38、桌面 26/32、详情 22/28、900 断点、可访问返回 button/a、标题级别、actions/description、长标题 balance）、`CompactNavigation`（三列 `108px minmax(0,1fr) 108px`/52 高/44 返回/居中 17/22/操作槽）、`SectionHeader`（13/18 500 次文字/4px 缩进/与列表 8 间距/可选操作 44）、`GroupedList`（内容底/18 圆角/溢出裁切/无阴影/ul 或 div 语义、具名区域）、`ListRow`（54/68/自然增长、14 内边距、12 间距、主 16/22 450 可换行、副 13/18、leading/meta/trailing、selected 覆盖 hover、aria-current、button/a/div/li 语义、disabled、Switch 独立点击、分割线缩进 58/44 与选中隐藏规则）、`DetailRow`（dt/dd、54 高、16 边距、次文字标签/主文字 450 右对齐、长值 anywhere）；`global.css` 仅追加 `.ds-page-title-primary` 响应式与 `.ds-list-row` 分割线规则；`index.ts` 导出组件/类型。新增 `PageHeader/CompactNavigation/SectionHeader/GroupedList/ListRow/DetailRow` 测试 11 项；隔离展示扩展 `visual.html?suite=v321&section=structure`，采集浅/深色 × 1440/390/320 共 6 张稳定截图（`evidence/ds-5a/`、`manifest.json`）。验证：`pnpm check` 通过（Web 106 文件 / 678 项、Agent 80+1 跳过、Server 1383+15 跳过）；`--compare-baseline` 58 项旧页面/旧组件 0 像素差异；production 构建通过；无旧页面/旧默认/旧测试/依赖/冻结原型改动。

### DS-5b 图标、状态与反馈结构

- **状态**：`done`（2026-12-20）
- **预计实施粒度**：1–2 天（4 个组件 + 测试/隔离视觉证据）
- **依赖**：DS-2、DS-3a（核实无 DS-5a 技术依赖；若 IconContainer 被 DS-5a 共用，实施时调整前置避免循环并记录）；Q11（拆分/范围）与 Q14（对比度修正）已确认
- **目标**：落地 IconContainer、StatusIndicator、EmptyState、ErrorState 与测试/隔离视觉展示；不依赖颜色单独传递重要信息；明确区域错误与 Toast 边界；不接入旧页面。
- **交付物**：
  - 新增 `icon-container.tsx`（30/40/52 尺寸与圆角 8/12/16、tone 低饱和浅底/深色暗底，具体 tone 值从原型 CSS 提取不猜；图标 aria-hidden/父级语义）；
  - `status-indicator.tsx`（ok/idle/warn/danger/info，文字 13/18 450 + 可选 6px 点/14px 图标；正常次级文字+成功点；warn/danger 文字/图标可读原因不叠加；label 必有可读文本/aria；不自动从业务状态推导）；
  - `empty-state.tsx`（52 中性图标容器/圆角 16 + 标题 17/23 600 + 说明 13/20 次文字 max300 + 单一操作 44 间距 8；compact 供窄区；无阴影/渐变；兼容旧 common 不删除旧文件）；
  - `error-state.tsx`（danger/warning banner/block：14px 圆角、危险 surface/警告软底、图标 17 + 标题 13.5/20 600 + 原因 13/19 次文字 `overflow-wrap:anywhere`；不返回底层异常原文；区域状态不抢焦点，role 由场景/调用方决定避免与 Toast 重复播报；action 重试/关闭由调用方）；
  - `index.ts` 导出；组件测试 `IconContainer.test.tsx`/`StatusIndicator.test.tsx`/`EmptyState.test.tsx`/`ErrorState.test.tsx`；隔离视觉展示证据。
- **前置依赖**：DS-2、DS-3a；Q11/Q14 已确认；不强制添加 DS-5a 无技术依据依赖（见状态总表备注）。
- **修改路径**：`packages/ui/src/` 上述 4 个新组件 + `index.ts`；必要时 `apps/web/src/styles/` 追加 `ds-` 专用样式；测试；不改旧 `components/common/StatusDot`/`EmptyState`/`AdminEmptyState`/旧页面调用。
- **必须保留的能力**：旧页面状态/空态/错误/弹窗外壳像素与行为不变；新组件不访问路由/查询/认证 store；不新增生产展示路由/依赖。
- **非目标**：不迁移旧页面/不替换旧 `StatusDot`/旧 common 文件；不新增第二 Toast/全局反馈宿主；不实现业务状态推导/配置驱动；不新增 `!important`。
- **失败路径**：
  - 状态仅靠颜色/重复叠加图标+点+文案：组件测试/人工视觉修正；
  - EmptyState 多主操作/过长文案溢出/图标比例错误；ErrorState 泄漏异常原文/与 Toast 重复播报/警告/危险对比度不足：测试/约束修复（按分类/Q14 方案，不改旧 token）；
  - Icon tone 颜色凭空猜/深色不适配：从原型 CSS 提取并在浅深测试，无法确认记录；
  - 旧页面视觉变化：基线 0 差异回退。
- **测试计划**：每组件独立测试覆盖 spec §10.1 基线与 §10.3 差异（tone/尺寸/圆角/浅深/长文本/窄屏/ARIA/不自动叠加/单一 action/无异常格式化/对比度分类）；隔离视觉展示（浅深/桌面移动/长文本/关键状态）；旧基线 0 差异；`pnpm check`。
- **视觉验收要求**：组件隔离夹具浅/深符合 token/几何/对比度分类；状态/空/错误层级清晰轻量；旧页面基线 0 差异；无 `!important`。
- **旧页面兼容性验证**：DS-1 旧页面/旧 StatusDot/EmptyState/Dialog 等基线 0 差异；旧测试/E2E 全通过。
- **回滚方式**：单提交回退新增组件/测试；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 icons, status and feedback states (DS-5b)`；不夹带 DS-6/7 认证实现。
- **完成条件**：组件测试/隔离视觉/对比度/旧基线通过；`pnpm check` 通过；Review 2 统一自检通过后才进入 DS-6。

**DS-5b 执行记录（2026-12-20）**：新增 `IconContainer`（30/40/52 与圆角 8/12/16，六组低饱和 tone 取自原型 CSS 并加入 `--ds-tone-*-bg/fg` 浅深 token，aria-hidden 纯展示）、`StatusIndicator`（ok/idle/warn/danger/info、文字必读、可选 6px 圆点/14px 图标，状态不只靠颜色、长文案可换行）、`EmptyState`（52 中性图标容器/17-23 标题/13-20 说明 max300/单一操作/compact；无阴影渐变）、`ErrorState`（danger/warning banner/block，14 圆角、危险 surface/警告软底、17 图标+13.5-20 600 标题+13-19 原因 anywhere 换行、不自动 role/不抢焦点、action 由调用方）；`index.ts` 导出组件/类型。新增 4 个组件测试文件 6 项。**Review 2 自检**：扩展隔离展示 `visual.html?suite=v321` 覆盖 structure/actions/inputs/selection/feedback/status/overlay-dialog/overlay-confirm/overlay-sheet 共 9 分区，production fixture build 采集 54 张稳定截图（1440/390/320 × light/dark，两次 SHA-256 一致）至 `evidence/review-2/`，实际查看各分区截图并记录 `evidence/review-2.md`（执行者自检，非人工签核）；发现项仅调整展示 selected 状态，无阻塞审美偏差。验证：`pnpm check` 通过（Web 110 文件 / 684 项、Agent 80+1 跳过、Server 1383+15 跳过）、`--compare-baseline` 58 项旧页面/旧组件 0 像素差异、production 构建通过；无旧默认/旧页面/旧测试/依赖/冻结原型改动。

### DS-6 登录页面、认证壳及约定范围的服务异常状态

- **状态**：`done`（2026-12-21）
- **预计实施粒度**：1.5–2 天（Auth 壳/发布前登录视图/AccessNotice/AuthErrorState/连续性错误分支与测试；若超出 2 天提前拆分并请确认）
- **依赖**：DS-3a、DS-4、DS-5a、DS-5b；Review 2 自检通过；人类确认 Q1–Q12、Q14/Q15（特别是 Q4–Q9、Q12 文案/主次/来源域名/错误/旧测试断言规则）
- **目标**：以 V3.2.1 登录原型重构真实认证入口的页面壳与约定范围状态：Larness Logo、居中开放块、标题/域名、主次按钮、帮助折叠、L1 登录默认、L2 登录中、L3 取消失败、L4 WebAuthn 不支持、S1 首次服务不可用/首次 session 查询失败、AccessNotice 四类异常壳；按 Q7 明确初始/后台错误边界，保留认证逻辑与阶段 0 连续性。
- **交付物**：
  - `apps/web/src/components/common/LarnessLogo.tsx`（折叠页 SVG，React 重写，不导入原型脚本）；
  - `features/auth/AuthShell.tsx`（V3.2.1 居中壳、Logo 64/19、标题 28/36、域名 `window.location.host` 含非默认端口/IPv6、安全区/`min-h-dvh`/滚动、帮助折叠 44+面板 inert/aria-expanded/controls、主/次/返回操作槽）；
  - `features/auth/AuthViews.tsx` 登录侧与基础异常视图（L1–L4、S1、AuthErrorState、AccessNotice 壳及后续 DS-7 复用的面板/字段组件外壳）；
  - 修改 `AuthScreen.tsx` 呈现接线（**不改变** `Stage`/handlers/API/storage/防重/错误映射/data 属性/显式申请逻辑；仅拆出展示层/帮助本地状态/接线 v321 props；登录主次按 Q5；若 DS-7 状态临时保留旧 DSL 需在备注说明并在 DS-7 替换）；
  - 修改 `AuthFrame.tsx`（`AuthErrorState` 新壳 + 稳定安全文案，按 Q8 去掉 `bootstrap.error.message`/异常原文；保留“无法连接本机服务”标题与“重试”按钮及 `startup.spec` 行为）；`HomeRoute.tsx` 按 Q7 确认结果区分：首次 bootstrap/session 查询失败显示安全错误页+重试；已登录后台 session/bootstrap 临时失败不卸载工作区（保留 153 连续性，最小查询错误处理，不扩大工作区重构）；明确未授权仍走原流程；AccessNotice 壳渲染；
  - `AccessNotice.tsx` 新 V3.2.1 提示壳（`accessNoticeFor` 逻辑/四类文案语义/不请求边界不变）；
  - 连续性/错误测试与有记录旧布局断言更新：L1–L4/S1/帮助折叠/AccessNotice；首次 session 失败不挂载工作区、重试成功进入登录/工作区；已登录后台 session/bootstrap 临时失败不卸载工作区且保留状态；明确未授权清理（现有 AppShell/WorkspaceRuntime 测试加强）；旧 `auth.test.tsx` 仅替换有记录布局类/焦点顺序断言（Q12），全部安全/调用次数/无自动注册断言保留；新增 `auth-layout.test.tsx`（或测试）；
  - 首次真实业务消费新组件；旧工作区/资源基线保持。
- **前置依赖**：DS-3a、DS-4、DS-5a、DS-5b；Review 2 自检通过；Q4–Q9/Q12/Q14/Q15 人类确认（Q7 临时反馈呈现若未定，DS-6 至少实现不卸载/错误页边界并保留待确认 UI 呈现，按确认范围记录）。
- **修改路径**：`features/auth/AuthShell.tsx`（新）、`AuthViews.tsx`（新）、`AuthScreen.tsx`、`AuthFrame.tsx`、`HomeRoute.tsx`（仅 Q7/Q8 确认的错误/呈现分支）、`AccessNotice.tsx`、`auth.test.tsx` 及新测试；`components/common/LarnessLogo.tsx`；`useAuth.ts`/`useSessionMonitor.ts` 默认不改（若 Q7 确认需最小恢复重验逻辑，单独说明并保持缓存/协议边界）；不改服务端/依赖/冻结原型。
- **必须保留的能力**：全部认证协议与安全边界（spec §12.1）；未授权不查询 session/不挂工作区/不建 WS；访问提示不请求认证；登录成功/失败/取消/重试、no-match 不自动注册、显式注册入口仍在（DS-7 完善注册视觉）；首次 session/bootstrap 失败不进入误导登录表单；**已登录后台刷新临时失败不卸载工作区**并保留草稿/附件/文件编辑/终端/预览/订阅生命周期；明确 401/`UNAUTHENTICATED` 立即清理私有工作区；旧路由 `/login`/`/pair` 重定向/有效会话进入工作区；旧工作区/资源/旧共享组件 legacy 基线 0 差异；`startup.spec` 标题/重试/暗色/减少动效。
- **非目标**：不完成 DS-7 注册/配对/enrollment/error 全部新视觉（但不得破坏现有功能，允许暂时旧 DSL 状态内可用并在 DS-7 替换）；不修改认证协议/API/存储/依赖/服务端；不复制原型模拟逻辑；不改旧 TopBar 徽标；不全局开启 `viewport-fit=cover`；不借 Q7 重构整个工作区/新增第二套连接提示体系。
- **失败路径**：
  - 呈现拆分导致状态/API/防重/错误映射改变：保留 handlers；`auth.test` 全部安全/调用次数断言 + 真实 E2E 拦截；行为变化立即回退；
  - 首次 session 查询失败落入 AuthScreen 或首次 bootstrap 错误显示登录：测试断言并提供重试，成功按真实结果继续；
  - 已登录后台 session/bootstrap 临时网络/5xx 触发 `isError` 导致卸载工作区：按 Q7 分场景修复为不卸载，保留 153 状态并加回归测试；不得以缓存作为授权绕过（受保护请求仍由服务端 401 触发未授权清理）；
  - 明确 UNAUTHENTICATED/401/撤销后仍显示私有工作区或旧数据：立即清理测试与真实 E2E 回归；
  - 帮助折叠关闭仍可聚焦/触发：`inert`/aria/无请求测试；
  - 错误页仍展示 `error.message`/堆栈/异常原文：稳定文案测试；`startup.spec` 标题/重试保持；
  - AccessNotice 时查询 session/申请：`HomeRoute` 条件/`AppShell.baseline A8` 必过；
  - 旧布局断言更新不当削弱安全：逐条记录替换原因，安全/请求次数/无自动注册/storage/URL/Cookie 断言全部保留，不 skip/only/放宽等待。
- **测试计划**：组件测试覆盖 L1/L2/L3/L4/S1、帮助折叠、AccessNotice 四类（分类+仅提示）、域名显示（含长域名/IPv6/端口）、焦点顺序/可见焦点（新路径）/触控 44/模拟安全区/320 长文案/深浅/系统/对比度分类；连续性测试：首次 session 失败不挂载工作区、首次失败重试成功进登录/工作区、已登录后台 session/bootstrap 临时失败不卸载且保留状态、网络恢复重查会话、明确未授权清理、不重复请求/订阅/不自动重放写操作、现有 153 连续性/AppShell 测试与安全断言不削弱；`auth.test.tsx` 全部保留（仅记录式布局断言替换）；真实 `e2e-auth/auth.spec.ts` 与 `startup.spec.ts` 通过；旧工作区/资源 production build 基线 0 差异；`pnpm check`/相关 E2E；Review 3 视觉材料（L1 与原型并排、320–桌面、深浅/系统、加载/取消/失败/重试、服务不可用/S1、连续性回归）。
- **视觉验收要求**：L1 与原型登录页几何硬约束（Logo 64/19、标题 28/36/600、域名 15/22、主 52/15 石墨、次 46/13 品牌文字、帮助 44/面板 16/14-16-15）通过；L2–L4/S1/AccessNotice 派生状态符合同 token/留白/无横向溢出/对比度分类；320/390/768/1024/1280/1440/1920 与浅/深/系统截图；旧工作区/资源基线 0 差异；Review 3 通过（按确认规则）后才 DS-7。
- **旧页面兼容性验证**：DS-1 旧工作区/新会话/已有会话/文件/终端/预览/旧共享组件 production build 基线 0 差异；旧认证基线转为历史对照；旧测试/E2E 不回归。
- **回滚方式**：单提交回退 AuthShell/AuthViews/AuthScreen/AuthFrame/HomeRoute/AccessNotice/Logo/测试恢复旧认证界面与旧查询渲染；认证协议/存储未改，无数据迁移；回退后旧界面读取实时认证状态，不强制刷新清草稿；若 Q7 引入查询错误分支一并回退不丢阶段 0 功能。
- **提交边界**：单一提交 `feat(web): rebuild login page with V3.2.1 design system (DS-6)`；不夹带 DS-7 注册/配对状态最终重构（临时保留旧状须备注并在 DS-7 替换，不顺手扩展）。
- **完成条件**：本任务视图/连续性/错误/可访问性/对比度/旧基线测试通过；真实 E2E 保持；`pnpm check`/相关 E2E 通过；Review 3 视觉与连续性自检通过；未验证项/待确认项记录。

**DS-6 执行记录（2026-12-21）**：新增 `components/common/LarnessLogo.tsx`（折叠页 SVG React 重写、唯一 mask id、aria-hidden）；新增 `features/auth/AuthShell.tsx`（V3.2.1 居中开放块 `min-h-dvh`/页面底/安全区 `calc(safe + pad)`/3vh 居中偏移/Logo 64/19/标题 28-36-600 mt22/域名 15-22 mt6 `window.location.host` 含端口 IPv6 安全换行/actions 36 gap8/帮助 toggle 44+面板 padding 14-16-15 圆角16 soft shadow + grid 展开 + `aria-expanded`/`aria-controls="login-help"`/收起 `inert`+`aria-hidden`/reduced-motion）；新增 `AuthViews.tsx`（`LoginActions` L1/L2 主登录 52/次注册 46、`UnsupportedPasskeyDescription` L4、`LOGIN_HELP_TEXT` 适配 TUI+配对码、`AuthPanel`/`AuthParagraph` 供 DS-7 复用）；`AuthFrame.tsx` 的 `AuthErrorState` 改为 AuthShell + 稳定文案“无法连接本机服务 / 请确认 Larness 正在运行后重试。”+ 52px 重试/retrying 状态，移除 `bootstrap.error.message` 原文与旧 `AuthCard`；`AccessNotice.tsx` 保留 `accessNoticeFor` 分类与四类文案语义，改为共享异常壳（A1 内联 mono `pnpm run tui`、A2 同端口 localhost 链接品牌色下划线+焦点环）；`AuthScreen.tsx` 保留全部 `Stage`/handlers/API/storage/防重/错误映射/`data-stage`/`data-auth-stage`/`data-request-id`/`#pair-code`/可访问名称，仅拆出展示接线到 AuthShell/AuthViews、Toast `appearance="v321"`、帮助本地状态、主次层级按 Q5（移除旧右上注册入口，非 idle 有凭据显示次“返回登录”），并加登录失败后恢复焦点；R1–R8/S-28 暂用共享壳+基础 v321 按钮/输入/面板（DS-7 完成全部注册/配对/enrollment/error 新视觉与 `CODE_INVALID` 就地 FieldError）。`HomeRoute.tsx` 按 Q7/Q8/Q15：首次 bootstrap/session 查询失败（无可用数据）显示安全错误页+重试、不查询 session/不挂载工作区/不创建 WS；首次失败重试中保持错误页 loading；已登录后台 session/bootstrap 临时失败不卸载 WorkspaceHome，连续两次失败复用单条 v321 Toast 去重提示（稳定文案，不展示异常原文），恢复清除；监听 `online` 以 `cancelRefetch:false` 合并重验 bootstrap/session，无新轮询；明确 `UNAUTHENTICATED`/401 仍走既有清理（`useAuth`/`useSessionMonitor` 协议与 30s session 轮询/缓存键不变）。`global.css` 仅修正新 `.ds-focus-ring:focus-visible` transition-property 排除 outline-color，避免聚焦时焦点环颜色从 currentColor 过渡。**Q12 旧布局断言替换记录**：`auth.test.tsx` ①“小注册入口”测试名改为显式注册操作，原 `registerLink.className` 含 `text-xs` 替换为 `min-h-[46px]` + `rounded-ds-auth-secondary`（原因：Q5 移除右上小入口改 46px 品牌次按钮；新等效验收：可访问名称“注册 Passkey”+auth-secondary 46/13 几何；安全/调用次数/无自动注册/storage 断言全部保留）；②键盘测试原断言 `main px-4/sm:px-6`、`section max-w-[420px]`、`register text-xs` 与 Tab 顺序 register→login 替换为 `main min-h-dvh/bg-ds-page`、`[data-auth-block] w-full/max-w-[360px]`、login 52/register 46 几何与 Tab 顺序 login→register→help→Shift+Tab 返回 login 后 Enter 触发 options（原因：Q5/Q12 与 AuthShell 几何；新等效验收：几何类断言+真实键盘路径；其余断言未删除/未放宽/无 skip）。**验证**：`pnpm check` 通过（Web 112 文件 / 699 项、Agent 80+1 跳过、Server 1383+15 跳过；期间一次全量运行出现既有 Server previews 到期用例偶发失败，重跑全量通过）；`pnpm test:e2e:auth` 27/27 通过（4.8m，含真实 Server+虚拟认证器 `auth.spec.ts`、`startup.spec.ts`）；`node scripts/visual-auth.mjs --review-auth` 72 项生产构建认证视觉/几何状态全部两次哈希稳定、0 几何失败（L1 七视口浅深 + 390/1440 系统浅深、R9、L2–L4、S1、A1–A4 320/390/1440 浅深），辅助浏览器检查键盘焦点顺序/2px 品牌焦点环/收起 inert/模拟安全区公式通过；`review-3.md` 记录自检与并排图（`evidence/review-3/side-by-side/`）；`--compare-baseline` 58 项旧页面/旧组件 0 像素差异（旧认证转历史基线不参与比较）；production 构建通过；未修改冻结原型/旧 token/旧默认/依赖/服务端/认证协议。**Review 3 自检通过**（执行者自检，非人工签核）；未验证项按 Q13 记录：真实设备/读屏/跨浏览器/真实软键盘待发布前补验，Review 4 留待 DS-8 后人工签核。

### DS-7 注册、配对、恢复、访问提示与认证异常状态重构

- **状态**：`done`（2026-12-21）
- **预计实施粒度**：1.5–2 天（R1–R9/A1–A4/来源与凭据撤销入口全部视图 + 状态/撤销组件测试；若超出提前拆分并请确认）
- **依赖**：DS-6；Review 3 自检通过；Q4/Q5/Q8/Q9/Q12/Q13/Q14/Q15 人类确认
- **目标**：完成 R1–R9（首次/候选/显式申请/创建中/等待本机批准/输入配对码/配对码错误就地 FieldError/创建 Passkey 准备与创建中/注册未完成/恢复 enrollment/帮助）、A1–A4 最终四类访问提示、S-18/S-19/S-20/S-24/S-26/S-27/S-28 等注册与异常全部视觉映射；按 P1-04 精确区分凭据撤销后的最新服务端状态；增加真实/组件覆盖双来源、撤销、来源变化和 153 连续性要求的测试计划执行（真实双来源主矩阵可在 DS-8 汇总，但本任务必须补全/验证组件与所需真实辅助测试）。
- **交付物**：
  - `AuthViews.tsx` 完成注册/等待/配对码/enrollment/error/恢复/帮助全部视图，复用 AuthShell 与 DS-3a/3b/4/5a/5b 组件与 token；R4 短编号 mono 大号居中；R5 配对码表单 + R6 字段错误就地 FieldError（aria-invalid/describedby/保留输入/焦点）；R8 结构化错误面板/重新申请/返回登录；R7 准备/创建中 LoadingIndicator/按钮稳定；
  - `AuthScreen.tsx` 接线完善：`CODE_INVALID` 从全局 Toast 改为局部字段错误（保留 `attemptsLeft` 文案与输入/提交逻辑；`RATE_LIMITED` 等操作错误仍统一 Toast）；保留 `stage`/data 属性/handlers/防重/storage/错误映射/显式申请逻辑；按 P1-04 不自行推测 RP 凭据数量/不显示其他设备/来源状态；
  - `AccessNotice.tsx` A1–A4/S-28 最终视觉；S1 若 DS-6 已完成则复核一致；
  - 状态/撤销/来源测试：
    - 组件/状态测试每个 R1–R9/A1–A4/S-18–S-20/S-24/S-26–S-28：渲染、ARIA、键盘焦点、错误文案、动作调用、无自动 pairing/webauthn 请求、无秘密 DOM/storage；凭据撤销 P1-04：同 RP 仍有其他有效凭据→L1、最后一枚→R1、来源禁用→A4、候选→R2、状态未定→不提前错误入口；不自动注册/新凭据；不显示其他设备/来源详情；
    - 双来源/状态变化测试（L1/L2 组件/route mock 可在此补；真实 L3+L4 隔离测试骨架按 visual-acceptance §4.3 建立并在 DS-8 完成全矩阵证据；如环境依赖在本任务未具备，记录具体阻塞，不得降级门禁/冒称通过）；
    - 更新旧 `auth.test.tsx` 仅记录式布局断言替换，保留全部安全/调用次数/无自动注册/storage/URL/Cookie 断言；
  - 旧工作区/资源 production build 基线保持 0 差异。
- **前置依赖**：DS-6；Review 3 自检通过；Q 相关人类确认；真实双来源隔离方案前置环境在 DS-7/8 前确认（缺环境记录阻塞）。
- **修改路径**：`features/auth/AuthViews.tsx`、`AuthScreen.tsx`、`AuthShell.tsx`（如需扩展）、`AccessNotice.tsx`、`auth.test.tsx`/新状态/撤销/来源测试、`e2e-auth/auth-layout.spec.ts`、双来源测试 spec/夹具（按 DS-8 计划，仅测试脚本/夹具）、必要时复核 `AuthFrame.tsx`；不改 `useAuth.ts`/`useSessionMonitor.ts`/服务端/依赖/原型/生产配置。
- **必须保留的能力**：spec §12.1 全部认证逻辑（显式申请、轮询 2s、短编号仅核对、配对码 TTL/次数/原子消费、enrollment、Passkey 创建/登录 options/verify、actionLock/optionsInFlight 防重、refreshSession、错误码映射、`larness.pairing.request` 存储）；四类 AccessNotice 分类/文案语义/不请求；不同来源/RP/端口边界；不自动注册/自动重试申请/登录失败转注册/取消当成功；凭据撤销按最新服务端状态（不误判 RP）；阶段 0 连续性与后台临时失败不卸载工作区等边界（如 DS-6 实现）；旧工作区/资源/旧共享组件 legacy 基线 0 差异。
- **非目标**：不修改认证协议/服务端/数据库/配置/依赖；不迁移其他业务页面；不把真实 TUI 短编号/配对码/pollToken 写入 fixture/截图/日志；不在产品代码加 mock 分支/测试后门；不复制原型模拟逻辑；不推断不同端口凭据/会话关系超出契约；不修改生产配置降低双来源测试难度。
- **失败路径**：
  - `CODE_INVALID` 改字段错误后输入/notice/重试状态不一致：保留原状态映射或等价局部字段错误，提交成功清除错误，测试输入保留/aria/可继续提交；
  - 拒绝/过期/无效兑换自动重新申请或未清 sessionStorage：请求次数与 `pairingRequestCalls` 断言（用户显式点击前为 0）；
  - enrollment options 失败/重试/`CHALLENGE_EXPIRED`/`PASSKEY_REGISTRATION_FAILED` 行为改变：复用原 handlers 测试 Toast retry/重新取 options；取消创建可重试不新增请求；
  - 帮助折叠/返回登录焦点/无请求；AccessNotice 四类任何提前查询 session/申请：`AppShell.baseline A8` + auth 测试拦截；
  - P1-04 撤销错误：同 RP 多凭据时误回注册/最后凭据仍显示登录/来源停用时未显示限制/状态未定显示错误入口：组件与真实 Server 测试逐项拦截；
  - 双来源测试环境未具备/只跑 mock：记录 L3/L4 依赖与阻塞，DS-7/8 不通过，不降级门禁；真实行为与预期冲突停止记录，不改契约迁就测试；
  - 真实 E2E 选择器变化：保留按钮名/`getByLabel("配对码")`/data-stage/data-request-id；若不可避免变更记录原因并优先兼容；
  - 截图/夹具混入真实秘密：合成占位/sentinel 扫描，发现删除重采。
- **测试计划**：逐个状态/场景组件测试（渲染/ARIA/键盘焦点/错误文案/动作调用/无自动请求/无秘密 DOM/storage/对比度分类）；`auth.test.tsx` 全部保留（仅记录布局断言替换）；P1-01 连续性测试在 DS-6 基础上复核；新 `e2e-auth/auth-layout.spec.ts` 真实 Server 几何/焦点/主题/无溢出/字段错误；双来源/撤销真实隔离测试（L3+L4 全量在 DS-8 完成，DS-7 列实现与阶段结果，环境阻塞如实记录）；故事/组件与旧基线；`pnpm check`/构建/相关 E2E。
- **视觉验收要求**：R1/R9 与原型 L1/R9 结构/几何对照；R2–R8/A1–A4 派生状态符合 V3.2.1 居中壳/token/圆角/间距/焦点/对比度分类/长文案 320 换行；配对码表单高度/圆角/输入字号/mono/字段错误位置几何断言；所有状态 390×844/1440×900 × 浅/深、系统抽查无溢出/遮挡；旧工作区/资源基线 0 差异；无新增行内提示条（字段错误除外，操作反馈仍唯一 Toast）。
- **旧页面兼容性验证**：DS-1 旧工作区/资源/旧共享组件 production build 基线 0 差异；旧认证基线历史记录；旧测试/E2E 不回归；阶段 0 153 连续性/权限测试不削弱。
- **回滚方式**：单提交回退认证视图/接线/测试到 DS-6 状态；认证协议/存储未改，无数据迁移；回退后认证界面按实时状态工作；不清理用户偏好/不强制刷新草稿。
- **提交边界**：单一提交 `feat(web): rebuild registration, pairing and auth exception states (DS-7)`；不夹带 DS-8 最终验收/发布文档/全量证据整理（可带本任务必要测试）。
- **完成条件**：R1–R9/A1–A4/来源与撤销/异常状态测试与视觉材料通过；P1-04 撤销矩阵组件/辅助真实测试覆盖并记录；P1-01 连续性/错误边界相关测试通过；旧基线 0 差异；`pnpm check`/相关 E2E 通过；真实双来源主门禁与最终人工签核留待 DS-8（DS-7 不得冒称完成 DS-8）。

**DS-7 执行记录（2026-12-21）**：`AuthViews.tsx` 完成注册侧视图：`WaitingCode`（短编号 13/18 label + mono 32/40 code + 有效期）、`PairCodeForm`（`Field` label 13/18/500 + `Input` v321 52px/12 圆角/mono 20/28/大写/one-time-code + `FieldError` 12.5/18 danger 距输入 6px + 错误后聚焦输入）、`RegistrationErrorPanel`（内容底/16 圆角/14-16-15 padding/soft shadow/danger 图标 + role=status）、`REGISTRATION_HELP_TEXT` 与面板复用；`AuthScreen.tsx` 保留全部 `Stage`/handlers/API 顺序/storage/防重/轮询/`data-stage`/`data-auth-stage`/`data-request-id`/`#pair-code`/关键可访问名称；`CODE_INVALID` 改为局部 `codeError` 字段错误（保留输入/可编辑/焦点、`aria-invalid`/`aria-describedby`，编辑清除错误，不再弹 Toast）；`RATE_LIMITED` 等操作错误继续唯一 v321 Toast；R1/R2 单注册 52px + 帮助；R3 52px loading；R4 短编号/有效期；R5/R6 表单与就地错误；R7 准备/就绪/创建中（52px、disabled/aria-busy、取消后可直接重试不新增 pairing 请求、options/CHALLENGE_EXPIRED 仅显式 Toast 重试并成功后清 Toast、恢复 enrollment 说明）；R8 结构化错误面板 + 显式重新申请/返回登录；S-28 无操作异常壳；A1–A4 保留分类/文案语义/link 语义/无认证请求。`AuthScreen` enrollment options effect 调整为进入 enrollment 阶段才自动加载（challenge 失败置空 registration 不再自动重拉），成功加载清 notice。**发现并修正**：①Field/FormSelect v321 label 因 `.ds-type-caption` 权重覆盖 computed 400，改用 `.ds-type-group-label` 13/18/500；②配对码输入因 `.ds-type-input` 覆盖字号且 padding+border 高 54，追加 `.ds-auth-code-input` mono 20/28 并固定 h/min-h 52 + py-0 px-3.5（真实 E2E 断言 52/12/20/28/mono）；③Input/Textarea v321 invalid 聚焦时边框被 focus 覆盖，补 `focus-visible:border-ds-danger` 保持红边 + 外焦点环；④新增 `data-auth-short-code`/`data-auth-error-panel` 供几何断言。新增 `auth-states.test.tsx` 12 项（R1/R2/帮助、R3/R4、R5/R6 字段错误/焦点/无 Toast、RATE_LIMITED Toast、R7 准备/就绪/创建中/取消重试、options/CHALLENGE_EXPIRED 显式重试、R8 面板/清 storage/显式重新申请、ENROLLMENT_EXPIRED→R8、HTTPS_REQUIRED Toast、S-28、P1-04 最新 bootstrap 多凭据/最后凭据/跨 RP/候选与无其他设备/数量/撤销详情、session pending 不提前显示入口/错误）；`e2e-auth/auth-layout.spec.ts` 新增真实 Server + 虚拟认证器 1 项（R1/R5/R6/L1 几何、焦点顺序/焦点环、显式深色/系统深色、真实 CODE_INVALID 就地错误、真实注册/登出、320/390/1440 无溢出、秘密扫描、IPC 清理）；未改动 `auth.test.tsx`（DS-6 Q12 记录沿用，无新增旧断言替换）。**验证**：`pnpm check` 通过（Web 113 文件 / 711 项、Agent 80+1 跳过、Server 1383+15 跳过；期间一次 Server 既有 `m2-poc` watcher 超时偶发失败，重跑全量通过）；`pnpm test:e2e:auth` 28/28 通过（5.0m，含 `auth-layout.spec.ts`、`auth.spec.ts`、`startup.spec.ts`）；`node scripts/visual-auth.mjs --review-registration` 76 项生产构建状态全部两次哈希稳定、0 几何失败（R1 320/390/1440 浅深 + 390/1440 系统浅深、R1 帮助 R9、R2–R6/R8 320/390/1440 浅深、R7 准备 390/1440 浅深与就绪/创建中 390 浅深、A1–A4 390/1440 浅深），并生成 R1/R9 与原型并排图；辅助检查焦点顺序/2px 品牌焦点环/闭合 inert/模拟安全区通过；`--compare-baseline` 58 项旧页面/旧组件 0 像素差异；`evidence/ds-7.md` 记录自检；无旧 token/旧默认/冻结原型/依赖/服务端/认证协议改动；旧 auth 基线保持历史。**未验证/留待 DS-8**：真实双来源 L3+L4 全矩阵、真实设备/读屏/跨浏览器/软键盘按 Q13 发布前补验、mock/prod E2E、全量 `pnpm build`、回退演练、最终 M1–M3/C1 证据与 Review 4 人工签核；DS-7 不冒称 DS-8 完成。

### DS-8 完整视觉、交互、认证、安全、兼容性及回归验收

- **状态**：`done`（2026-12-21 最终确认；工程验证与独立审查后收尾调整完成，人类负责人确认阶段 1 最终审查通过）
- **预计实施粒度**：约 2 天；若真实双来源环境搭建 + 全量 M1–M4/C1 截图 + 人工评审/回退/文档需要时，可按技术边界拆分并记录原因，不改变已确认范围与验收标准。
- **依赖**：DS-3b、DS-4、DS-5a、DS-5b、DS-6、DS-7 全部 done；Review 1–3 自检通过；人类确认 Q1–Q15 及阶段 1 收口口径（Q13）；真实双来源隔离环境前置满足（否则记录阻塞，不降级门禁）
- **目标**：在最终候选提交完成全量自动化/构建/三套 E2E、真实 Server 认证/布局回归、**L3+L4 真实双来源与凭据撤销矩阵**、M1–M4/C1 production build 截图与人工并排签核、旧页面/资源共享组件像素基线、组件隔离视觉审查、安全/秘密扫描、阶段 0 连续性回归、回退演练与文档/状态同步；不新增超出范围内的业务功能代码。
- **交付物**：
  - 运行并记录 `pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`（环境/命令/通过数/偶发失败复跑/未跑项如实记录）；
  - 实施/运行 `scripts/visual-auth.mjs`：production build 旧基线 M4（必采清单全部项目）、原型参考 L1/R9 九视口×浅深、正式状态 M1–M3（九视口、light/dark/system-light/system-dark 命名区分不覆盖）、组件隔离 C1 展示、几何/对比度分类报告/连续两次稳定性/环境字段/manifest；旧基线有效区域逐像素 0 差异；任何差异排查/回退，不更新基线掩盖；
  - 真实 Server 测试：`e2e-auth/auth-layout.spec.ts` 几何/焦点/主题/无溢出/字段错误/秘密扫描；`e2e-auth/auth.spec.ts`/`startup.spec.ts` 保留；**双来源隔离测试 L3+L4 全矩阵**（visual-acceptance §4 十个场景 + 撤销矩阵 + 同 hostname 不同端口 + 跨 RP + 候选/停用/重新启用 + 未授权不挂载/无受限请求/无自动注册/无秘密；环境依赖清理退出码 0）；如环境缺失记录具体阻塞，DS-8 保持未完成，不用 L1/L2 代替；
  - 阶段 0 连续性回归：首次 bootstrap/session 失败不挂工作区/重试成功；已登录后台 session/bootstrap 临时失败不卸载工作区、草稿/附件/文件编辑/终端/预览/订阅保留；网络恢复重验；明确未授权清理；不重复请求/订阅/不自动重放写操作；现有 AppShell/WorkspaceRuntime/153 验收测试不被削弱；原有三套 E2E 通过；
  - `specs/154-web-design-system-auth/acceptance.md`：环境/commit/命令结果、A1–A9 与 S-01–S-28 证据矩阵、P1-01 连续性结果、P1-03 双来源 L1–L6 证据分级与 L3+L4 结果、P1-04 撤销矩阵、对比度分类/Q14 确认状态、M1–M4/C1 截图清单与人工 Review 1–4 签核（无签核不宣称通过）、接受差异（仅允许项）、未验证项（真实设备/读屏/跨浏览器/未跑检查与责任阶段/验收条件）、秘密扫描、旧基线结果、回退演练、Review 1–4 记录；
  - 更新 `specs/154-web-design-system-auth/tasks.md` 勾选、`specs/ROADMAP.md`、`specs/STATUS.md`（当前快照/最近收口，不追加变更日志）、必要时 `component-inventory.md` 实施事实/差异记录（不改变需求）；确认冻结原型未修改、`main` 未改、未推送；执行最终 Git diff 范围核对。
- **前置依赖**：所有前置任务 done；Q 人类确认；Review 1–3 自检通过；真实双来源环境具备；Q13 人类确认阶段 1 收口是否允许真机未全部验证。
- **修改路径**：`specs/154-web-design-system-auth/acceptance.md`（新）、`evidence/<round>/*`、`tasks.md`、`ROADMAP.md`、`STATUS.md`、测试/视觉脚本必要时最终小幅修正（仅测试/验收范围，不改业务行为）；双来源测试脚本/夹具仅测试期；不修改冻结原型/`main`/服务端/生产配置。
- **必须保留的能力**：所有既有业务功能、安全边界、旧页面布局与认证协议保持不变；本任务不得以放宽/删除测试、改基线/阈值、跳过双来源、扩大 mask、改旧 token 来通过。
- **非目标**：不新增业务功能、不迁移阶段 2 页面、不清理阶段 1 之外旧兼容（阶段 6 才统一清旧变量/legacy 分支）、不发布/不合 main/不推送、不宣称未测真机已通过、不将文档审查/测试通过写成人工视觉通过。
- **失败路径**：
  - 任一全量门禁/三套 E2E/连续性回归失败：定位真实回归，不跳过/放宽/删除测试；修复后重跑；重大问题回退相关提交；
  - 旧页面 production build 基线差异：归因并修复；不能解释/需接受新差异则停止请求独立审查与人类确认，不更新历史基线/不放宽阈值；
  - 双来源 L3+L4 失败/环境依赖缺失/只 mock 可跑：记录具体失败与阻塞条件，DS-8 保持未完成，不自动降级门禁；不改服务端/契约/生产配置迁就测试；
  - 视觉几何/对比度分类/ARIA/键盘/焦点/触控/缩放失败或 Review 1–4/人工未通过：返回相应组件/认证任务修复后重跑全部受影响矩阵；无人类签核不得完成；
  - 后台 session/bootstrap 临时失败导致工作区卸载/丢状态/重复订阅：作为阻塞级回归修复并补测试；
  - 秘密扫描发现敏感数据：清除证据/夹具/日志、轮换测试数据重采、检查产品路径并如实记录；
  - 真实设备/读屏/跨浏览器未完成：按 Q13 记录未验证/责任阶段/条件；若 Q13 要求真机门禁则保持未完成；
  - 验收期间若发现任务粒度超 2 天，停止并按人类确认的 DS-8a/8b 拆分建议执行，不擅自扩大。
- **测试计划**：完整门禁 + 三套 E2E；新增组件/状态/布局测试全量；视觉脚本 M1–M4/C1 自动断言与 production build 基线；真实 Server 布局/认证/撤销/双来源 L3+L4 全矩阵（含 no auto registration/no workspace mount/no secrets/storage/URL）；连续性测试（P1-01 全套）+ 153/AppShell 既有；对比度分类/半透明/多状态/浅深/系统；旧基线像素比较；临时 worktree 回退演练（各任务/关键范围回退验证树一致、不清理用户偏好数据、不重放写操作、服务端资源不受影响）；人工并排评审与 Review 1–4 签核；秘密扫描；最终 diff 范围检查。
- **视觉验收要求**：visual-acceptance §9.1 全部通过：M1–M3 九视口/四种主题标识（不覆盖）/对比度用途分类/触控/键盘/ARIA/缩放/软键盘/安全区模拟通过；C1 组件隔离展示 Review 2 通过；M4 旧页面/旧共享组件 production build 必采项有效区域逐像素 0 差异；双来源/撤销 L3+L4 通过；人工 Review 4 并排签核且接受差异仅允许项；未验证项明确列出/不给通过标记；证据清单/manifest/geometry 完整可复现。
- **旧页面兼容性验证**：DS-1 全部必采项与 DS-8 production build 同环境有效区域 0 差异（旧认证按 DS-6/7 历史对照只在新旧分区比较）；旧功能/资源生命周期/阶段 0 连续性 E2E/测试通过；不修改旧 token/layout/默认组件；任何旧视觉变化需独立审查与人类确认。
- **回滚方式**：本任务不改业务行为；若验收不通过不合并/不发布，按失败项回退对应实现提交并重跑；临时 worktree 回退演练验证各任务可独立回退且不丢用户偏好/数据、不重放写操作、服务端资源不受影响；回退后旧界面按实时状态重新认证。
- **提交边界**：单一提交 `test(web): complete phase 1 visual and auth acceptance (DS-8)`（或仓库约定文档/验收提交）；仅验收记录/证据/状态与必要测试验收修正，不夹带新功能；发布准备（版本号/tag）不在本切片；若按人类确认拆分为 DS-8a/8b，则各自独立提交边界。
- **完成条件**：所有自动化/构建/三套 E2E、P1-01 连续性、双来源/撤销 L3+L4、M1–M4/C1 视觉与旧基线、对比度分类、秘密扫描、回退演练通过；Review 1–4 与人类签核记录齐全（无签核不宣称通过）；未验证项按 Q13 与真实情况记录；文档/ROADMAP/STATUS/任务状态同步；无越界修改、冻结原型未改、main 未合、未推送。

**DS-8 执行记录（2026-12-21，工程验证完成；状态 `review`，待 Review 4 人工签核）**：最终候选（实现提交 `8760bc7`；验收提交为本记录所在提交）上完成全量工程验收。门禁：`pnpm build` 通过（server 四入口 + web）；`pnpm check` 通过（biome；Web 113 文件 / 711 项、Agent 80+1 跳过、Server 1383+15 跳过；期间仅既有时间敏感用例偶发，重跑通过）；`pnpm test:e2e` 28/28（16.6s）；`pnpm test:e2e:auth` 28/28（5.0m，含真实 `auth-layout.spec.ts`、`auth.spec.ts`、`startup.spec.ts`）；`pnpm test:e2e:prod` 28/28（3.1m）。视觉：`--review-final` 采集 508/508 状态（M1 108 = L1/R1/S1×九视口×四主题；M2 374 = L2–L4/R2–R8（R7 三变体）/R9/A1–A4 九视口 light/dark + 390/1440 system-light/system-dark；M3 26 = 390×420/320×320/844×390 短视口/横屏、640×400 模拟 200% 布局、390×844/844×390 非零安全区模拟）全部两次 SHA-256 一致、0 几何失败/无未声明请求或 WS；`evidence/final/geometry-report.json` 508 状态 + 62 项按用途分类对比度检查（Q14 值、alpha 合成、禁用/装饰豁免）0 失败；`--capture-showcase --round c1` 54/54（9 分区×3 视口×浅深）、`--round m3 --sections auth-m3` 6/6 稳定；`--compare-baseline` 58 项旧页面/旧组件 `changed_pixels=0`/`max_channel_diff=0`；原型参考 36 张仅 L1/R9；原型未修改。真实双来源 L3+L4：`pnpm --filter @larness/server exec tsx ../../scripts/verify-dual-source.ts` 15/15 通过（真实 `startServer`+临时数据目录+三套一次性 TLS 反代来源 `https://a.example.test:<portA>`/`https://b.example.test:<portB>`/同 host 不同端口 AP；Chromium CDP 虚拟认证器；覆盖 A/B 独立 RP、候选仅显式申请且刷新不申请、A 已登录访问 B 无跨源权限/无工作区/无受限请求/无 WS、同 hostname 不同端口仅候选且 A cookie 不授权、B 停用→A4+旧会话失效+重启用旧会话不复活原 Passkey 可登录、跨 RP/错误凭据键统一安全 Toast 不泄漏不自动注册、B 撤销最后凭据→R1、A 第二设备凭据、部分撤销→L1、最后撤销→R1、撤销+停用→A4、无自动注册/旧数据/受限请求；报告脱敏、临时目录删除、退出码 0）。连续性：`auth-continuity` 6 项与 `AppShell.baseline`/`WorkspaceRuntime` 等随全量门禁和三套 E2E 通过，覆盖首次 bootstrap/session 失败安全页与重试、后台 session/bootstrap 临时失败不卸载且保留 DOM/草稿/附件/文件草稿/窗口/WS、Q15 连续失败单条去重 Toast 与 online 合并重验、明确 `UNAUTHENTICATED` 清理。回退演练：临时 detached worktree 逆序 `git revert --no-commit` 10 个提交（DS-7→DS-1 及规格确认）每步工作树精确等于父提交、无未跟踪文件、HEAD 不动、worktree 已删；仅前端代码/测试/文档/证据，不触碰服务端资源、数据库、用户偏好或写操作。秘密扫描：16 个文本证据与 900 张 PNG 元数据 0 命中；真实 E2E 秘密断言与双来源脱敏输出通过；旧基线/冻结原型无秘密。文档：`acceptance.md` 汇总环境/命令/A1–A9/S-01–S-28/P1-01/P1-03 L1–L6/P1-04 撤销/对比度/矩阵索引/接受差异/Q13 未验证清单/秘密扫描/回退演练/Review 1–4；`component-inventory.md` 追加 DS-2～DS-8 实施事实与差异。范围：无生产依赖/路由/Storybook/业务功能/服务端/契约/数据库/配置变更；`docs/prototypes/ui-redesign/v3.2.1` 与 `main`（`e7418f0`）未改、未 push、未发布；未进入阶段 2。**人工签核状态**：Review 1–3 执行者自检通过；Review 4 待人类审核人签核（无签核不宣称人工视觉验收通过，DS-8 保持 `review` 而非 `done`，阶段 1 不宣称完成）。

**DS-8 收尾调整（2026-12-21，独立审查后；仍 `review`，待阶段 1 最终确认）**：提交 `52afa37 fix(web): invalidate private workspace on explicit authentication loss (154)` + `refactor(web): simplify auth copy and establish concise UI content guidelines (154)`（本记录所在提交）。认证失效：先以回归测试复现“业务明确 401 → session/bootstrap 重查网络失败 → 旧缓存工作区仍显示”，再修复 `api.ts`/`useAuth.ts`/`useSessionMonitor.ts`/`HomeRoute.tsx`：仅受保护业务接口明确 `UNAUTHENTICATED` 401 或来源访问 403 触发全局失效（排除认证流程错误/普通 403），立即清 CSRF/私有查询缓存/旧认证缓存并只重验一次，代次隔离迟到结果、重复事件短路，WS 1008 认证关闭按明确失效处理，后续网络失败显示安全错误页+重试，仅服务端确认有效会话后恢复；保留普通临时网络异常的工作区连续性。新增 `auth-continuity.test.tsx` 10 项（6→16）+ 组件无描述测试 6 项；认证/工作区/连续性断言未削弱。文案：登录标题“欢迎使用 Larness”、删除首屏 Face ID 说明并移入分段帮助；注册/候选/等待/配对码/创建 Passkey 使用简短提示与“如何注册？”分步帮助；异常页精简重复说明；公共组件 `description`/`subtitle` 可选且无空白占位；统一文案原则写入 `docs/architecture/web-ui-migration.md`、`spec.md` §9.1、`visual-acceptance.md` §1.7；冻结原型未修改。验证：`pnpm check` 通过（Web 113 文件 / 728 项、Agent 80+1 跳过、Server 1383+15 跳过；首次 Server 既有 `m2-poc` watcher 偶发超时重跑通过）、`pnpm build` 通过、`pnpm test:e2e` 28/28、`pnpm test:e2e:auth` 28/28、`pnpm test:e2e:prod` 首跑与完整复跑均 27/28（既有 `files.spec.ts` 滚动断言偶发超时，单文件复跑 2/2 通过；见 acceptance §13.5）、双来源 L3+L4 通过、`--review-final` 508/508 稳定 0 几何失败 + geometry/contrast 报告 0 失败、`--review-registration` 76/76、C1 54/54、旧基线 58/58 0 像素、`--self-test` 通过；实际查看 320/390/1440 浅深 L1/R1/R2/R4/R5/R6/R7/R8/R9/A4/S1/L4 与 C1 关键截图。证据与对照见 `acceptance.md §13`。

## 阶段检查与最终签核

| 节点 | 时点 | 重点审查 | 通过条件 |
|---|---|---|---|
| Review 1 | DS-2 完成后 | 设计变量完整性/原型映射/新旧隔离/旧页面无污染/深浅与跟随系统/Portal 主题/可访问性冲突处理（Q14）/字体间距圆角阴影层级动效安全区/旧页面基线 | 自检通过后继续 DS-3a |
| Review 2 | DS-5b 完成后（DS-3a、DS-3b、DS-4、DS-5a、DS-5b 全部完成） | 通过隔离组件视觉展示/截图检查整体设计语言统一、字体字号字重协调、组件密度简约、间距圆角阴影克制、主次危险层级、无冗余卡片/描边/分割线/色块/控制台装饰、保持 Apple/Google/Codex 中已冻结简洁自然清晰方向、移动触控、可支撑设置/自动化/运维统一表达、无重复组件/过度抽象/不必要 API、无旧页面样式污染；以 V3.2.1 为最终视觉依据，不重新发明风格 | 组件视觉自检通过后继续 DS-6 |
| Review 3 | DS-6 完成后 | 正式登录 vs 冻结原型并排、Logo/标题/域名/按钮/帮助层级比例/视觉重心/主次大小交互/320 到桌面/深色与跟随系统/加载取消失败重试/服务不可用与 session 临时失败行为（Q7）/工作区连续性回归/认证流程未被原型逻辑替换 | 自检通过后继续 DS-7 |
| Review 4 | DS-8 完成后 | 全量设计系统交付、正式登录注册配对、28 状态映射、双来源及 RP 边界、凭据撤销/会话失效、错误恢复、旧页面与阶段 0 连续性、视觉矩阵/像素回归、人工签核、自动化与实际设备范围、剩余未验证项、可回滚能力、阶段 2 启动条件 | 提交并排截图、证据索引和未验证项，等待人工签核，禁止自行开始阶段 2 |

## 任务执行通用备注

- 开始任一任务前：确认 spec 状态 `ready` 且相关 Q 决策已确认（Q1–Q15 于 2026-12-20 确认）；在 `STATUS.md` 登记任务/分支/开始时间/计划改动；一次只做当前最小任务，不跨界实现下一个任务。
- 测试先行：新增/更新组件、状态、布局断言先失败并确认原因正确，再实现；旧 production build 基线先采后比；禁止删除/跳过/放宽安全或对比度断言；旧测试布局断言替换须记录原始内容/原因/新等效验收方式，不得删除安全/请求次数/无自动注册/挑战刷新/TUI/隔离/storage/URL/Cookie/无授权不挂工作区断言。
- 契约与安全：本切片不改 REST/WS/IPC/配置/数据库/依赖；认证任何行为断言以 spec §12.1 为准；发现原型/契约冲突按 §12.4 记录，不自行发明产品行为。
- 检查记录：Review 1–3 记录执行者、证据、偏差及复验结果。Review 4 单列人工签核人、日期和结论，不得以自检代签。
- UI 反馈：统一按 [ui-feedback.md](../../docs/architecture/ui-feedback.md)，认证只允许字段错误就地 `FieldError`（含 CODE_INVALID），操作级错误（含 RATE_LIMITED）用唯一 `Toast`，区域状态用 `ErrorState`/原位，禁止新增行内提示条/`window.alert/confirm`；建立分类避免重复提示。
- 文档：每个任务收口检查任务卡/验收证据/ROADMAP/STATUS 是否为当前快照；偏差与新增问题写入任务备注/验收记录；不新增 ADR，除非决策超出本切片（需人类确认）。
