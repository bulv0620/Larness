# 154 视觉验收方案（V3.2.1 对照）

> 日期：2026-12-20 · 分支：`refactor/web-ui` · 基准提交：`0f6c0d2` · 对应规格：[spec.md](spec.md) · 变量来源：[token-mapping.md](token-mapping.md)<br>
> 唯一视觉基准：[V3.2.1 冻结原型](../../docs/prototypes/ui-redesign/v3.2.1/README.md)、[design-freeze.md](../../docs/prototypes/ui-redesign/v3.2.1/design-freeze.md)、[design-system.md](../../docs/prototypes/ui-redesign/v3.2.1/design-system.md)。本文件规定阶段 1 正式页面与原型/旧页面的截图对照机制、几何检查、主题与可访问性检查，以及人工验收边界。<br>
> 当前状态：本文件是 **规格与执行方案**，尚未在本轮规划提交中生成阶段 1 正式截图或宣称验收通过；实施任务按 [tasks.md](tasks.md) 在 DS-1 采集基线、DS-2～DS-7 分任务对照、DS-8 完成完整验收。

## 1. 验收原则

1. **不以自动化测试正常运行代替视觉验收**：组件测试、E2E、几何断言和对比度脚本是必要条件；最终需人工在相同视口/主题/状态下并排查看原型与新页面并签核。
2. **先记录旧版基线再改界面**：DS-1 在未修改界面的基准提交上采集旧版认证页、默认工作区与代表资源页、旧弹窗/Toast 基线；DS-2～DS-5 新 token/组件落地后旧页面与旧组件基线必须逐像素 0 差异；DS-6/7 只允许认证页面按新设计变化；DS-8 默认工作区与资源页仍保持旧基线 0 差异。
3. **原型仅作视觉语言参考**：不复制原型 `demo-note`、模拟登录按钮行为、假数据、`state=`/`embed=1`/`resume=1` 工具参数或 `js/app.js`；正式页必须展示真实业务状态（见 [spec.md §11](spec.md#11-登录注册与认证状态映射)）。
4. **真实与合成分开标注**：视觉截图夹具可用测试期网络拦截生成确定性状态（只存在于测试脚本，不进入产品代码）；真实认证、Cookie、CSRF、TUI 审批与撤销由 `e2e-auth` 真实 Server + 虚拟认证器验证。不得把 Playwright Chromium 结果写成真机验证。
5. **秘密不入截图与快照**：截图/验收记录只使用合成短编号（如 `123456`）、合成配对码占位（`XXXXX-XXXXX`）、合成真实 git mock 或临时数据；禁止出现真实配对码、pollToken、Cookie、Token、CSRF、API Key、真实用户主机名/路径。对比脚本在截图前遮蔽动态区域与秘密。

## 2. 视觉状态集合

> 状态与 [spec.md §11](spec.md#11-登录注册与认证状态映射) 一一对应；`data-stage`/`data-auth-stage` 为正式现有测试钩子，重构后必须保留。原型没有的正式业务状态按冻结设计语言在正式壳内派生，不另造风格。

| 编号 | 状态 | 正式触发/条件 | 原型是否有直接画面 | 对照方式 |
|---|---|---|---|---|
| L1 | 登录默认（已有 Passkey） | `idle`，`hasCredentials=true`，`support=true`；主按钮“使用 Passkey 登录”，次按钮“注册 Passkey”，帮助折叠“无法登录？” | **有**（`prototype.html?screen=login`：登录主按钮 + 注册次按钮 + 帮助折叠） | 与原型登录页 1:1 几何/主题对照；文案保留正式 Passkey 术语 |
| L2 | 登录中（Passkey 登录中） | `idle` 且登录进行中：主按钮禁用文案“正在验证…”，含 LoadingIndicator，次按钮/帮助按现有逻辑禁用 | 无 | 对照 L1 几何；尺寸不变、加载指示器可见、可访问状态 |
| L3 | 登录取消/失败（可重试） | `startAuthentication` 抛 `NotAllowedError` / `PASSKEY_AUTH_FAILED` / `CHALLENGE_EXPIRED` / 其他错误；持久错误 Toast（error tone）+ 重试；按钮恢复可用，不自动注册 | 无（原型有 mock toast，非正式错误语义） | 派生：保留 Auth 壳，检查 Toast 顶部浮动、换行、操作与焦点；320 窄屏长文案 |
| L4 | 浏览器不支持 WebAuthn | `support=false`（`browserSupportsWebAuthn()`）；标题“无法使用 Passkey”，两段说明；无主操作/无注册入口/无申请 | 无 | 派生：标题/正文层级、居中、留白；验证不创建请求 |
| R1 | 首次注册默认（当前 RP 无有效凭据） | `idle`，`passkeyEnabled=true`、`passkeyRegistered=false` 且非候选；主按钮“注册 Passkey”，说明“当前域名尚未登记 Passkey…”；不自动创建申请 | **结构有，状态无**（原型默认是登录态） | 结构与 L1 共用登录页几何；主操作/帮助布局按原型按钮体系对照；真实候选/首次差异只改说明文案 |
| R2 | 候选域名注册默认 | `pairingEnabled=true`、`passkeyEnabled=false`、未登记域名；仅注册主按钮，说明“该域名尚未在本机确认…”；不显示登录 | 无 | 派生：同 R1 布局；长域名说明换行；不提供登录或凭据状态暗示 |
| R3 | 显式发起注册（创建中） | `idle` 有凭据时点击“注册 Passkey”或 R1/R2 主按钮 → `creating`；主按钮禁用“正在创建申请…”+ LoadingIndicator | 无 | 派生：按钮高度保持 52，加载状态稳定；失败后回到 idle + 错误 Toast |
| R4 | 等待本机批准 | `stage=waiting`，`request != null`；标题“等待本机批准注册”，短编号（合成 `123456`，mono 大号），说明，申请有效期至时间（合成固定时间） | 无（原型只有模拟按钮） | 派生：沿用居中块/标题/说明层级；短编号为文本可读、不截断；无自动申请；320 宽不溢出 |
| R5 | 输入配对码 | `stage=code`；标题“输入配对码”，说明，表单 label“配对码”，输入 `XXXXX-XXXXX`（合成占位/值），主按钮“兑换配对码”禁用条件为空或忙 | 无 | 派生：按冻结表单输入规格（46–52px 高、圆角 12、16px+ 输入字号、完整宽度、可见焦点环）；键盘/移动验证 |
| R6 | 配对码错误（就地字段错误） | `stage=code`，兑换返回 `CODE_INVALID`（合成 `attemptsLeft`，如 4）；输入下方就地 FieldError 显示“配对码不正确，剩余 4 次尝试”（或通用文案），输入 `aria-invalid=true`、`aria-describedby`，保留输入与焦点/可编辑，可继续提交 | 无 | 派生：错误在字段下方、不弹阻塞 alert、不造成布局跳动；同时验证 Toast 仅用于非字段动作错误 |
| R7 | 创建 Passkey（准备/创建中） | `stage=enrollment`；标题“创建 Passkey”，说明；options 加载中按钮禁用“正在准备…”；就绪“创建 Passkey”；点击后“正在创建…”+ LoadingIndicator；恢复 enrollment 时显示已有说明“已恢复同一注册申请的注册窗口。” | 无 | 派生：主按钮 52 高保持稳定；加载不闪烁；`actionLock` 双击不重复；失败 Toast 带重试重新取 options |
| R8 | 注册未完成（拒绝/过期/失效/一般错误） | `stage=error`；标题“注册未完成”，错误说明（拒绝、申请过期、兑换过期、enrollment 过期、来源不可用、一般失败等），主按钮“重新申请”；有凭据时次按钮“返回登录”；不自动重申请 | 无 | 派生：错误说明用帮助面板同款白底圆角 16/柔和阴影/displays 危险图标 token（或清晰危险色文本），长文案 320 换行；每次重新申请必须用户点击 |
| R9 | 帮助面板展开/收起 | L1/R1 点击“无法登录？”；`aria-expanded=true/false`、`aria-controls`；展开面板用原型 `.login-help-panel` 视觉；关闭后内容 `inert` + `aria-hidden`、不可聚焦、不占高度 | **有**（`state=help` 原型） | 展开态与原型对照：面板左右对齐、padding、圆角、阴影、正文 13.5/21；键盘顺序/焦点可见 |
| A1 | 访问提示：工作空间尚未初始化 | `bootstrap.initialized=false`；`AccessNotice kind="uninitialized"`；标题“工作空间尚未初始化”，说明先在本机 `pnpm run tui`；无认证请求 | 无 | 派生：Auth 居中壳/标题/正文/次要等宽命令提示（可选 InlineCode 样式）；无主操作或仅说明；禁用任何自动请求 |
| A2 | 访问提示：回环 IP | HTTP 且 hostname 为 `127.*`/`[::1]`；标题“请使用 localhost 访问”，说明，可点击 `http://localhost:<port>` 链接（品牌文字色/下划线/focus） | 无 | 派生：标题/说明/链接层级；320 长端口链接可点击不溢出；不泄露其他状态 |
| A3 | 访问提示：需要 HTTPS 域名（局域网 HTTP） | HTTP 非回环；标题“需要 HTTPS 域名”，说明明文 HTTP 不提供配对/登录/工作区访问 | 无 | 派生：长标题/说明 320 换行；无链接自动跳转 |
| A4 | 访问提示：当前域名不可用 | HTTPS 且 `pairingEnabled=false`、`passkeyEnabled=false` 且已初始化；标题“当前域名不可用”，说明联系本机 TUI 核对来源状态 | 无 | 派生：同上；无自动请求 |
| S1 | 服务端不可用 | `/api/bootstrap` 失败；`AuthErrorState` 标题“无法连接本机服务”（保留 `startup.spec` 断言）、安全稳定说明、主按钮“重试”；若实施会话查询非 401 错误分支同样显示该状态 | 无 | 派生：Auth 壳/标题/正文/主按钮 52；错误不暴露异常原文/堆栈；重试后按真实结果进入 L1/R1 或访问提示 |
| S2 | 已登录（工作区） | `HomeRoute` session 有效 → `WorkspaceHome`/`AppShell`；阶段 1 不重设计工作区 | 原型 `home-desktop` 等是后续阶段，不是本切片对照 | **非认证视觉对照**：作为旧页面基线，验证阶段 1 不改工作区像素；不出现认证页闪屏 |
| S3 | 会话失效/凭据撤销后的认证入口 | 已登录后收到 `larness:unauthenticated` 或会话失效/凭据被 TUI 撤销；卸载工作区、清理监听，再按新 bootstrap 显示 L1（凭据仍在但会话失效）或 R1（凭据被撤销） | 无 | 功能/状态对照：从工作区回到认证页无私有内容残留；最终画面用 L1/R1 检查；E2E 真实 Server 验证 |

> 覆盖说明：原型缺少的全部正式业务状态（L2–L4、R2–R8、A1–A4、S1）在视觉验收中必须有正式页面截图与人工评审，不能只验证已有原型登录态。等待批准/配对码/创建 Passkey 等状态的标题与说明严格沿用现有正式文案映射或既有测试断言的可访问名称；只做视觉层级与布局调整。

## 3. 视口、主题与对照矩阵

### 3.1 必测视口

| 类别 | 视口 CSS 像素 | 用途 |
|---|---|---|
| 移动端 | `320×568` | 最窄屏、长文案换行、无横向溢出、触控 |
| 移动端 | `375×812` | 常见 iPhone 小屏 |
| 移动端 | `390×844` | 主流移动基准（与原型主稿/153 基线一致） |
| 移动端 | `430×932` | 大屏移动 |
| 平板 | `768×1024` | 平板竖屏；管理空间后续按 <900 处理，本切片认证页同移动布局 |
| 桌面端 | `1024×768` | 桌面最小基准 |
| 桌面端 | `1280×800` | 桌面常见投影/窗口 |
| 桌面端 | `1440×900` | 桌面主基准（与原型主稿/153 基线一致） |
| 桌面端 | `1920×1080` | 大屏居中留白 |

### 3.2 主题

- **浅色**：`localStorage["larness.theme"]="light"`，`html[data-theme="light"]`，`colorScheme=light`。
- **深色**：`localStorage["larness.theme"]="dark"`，`html[data-theme="dark"]`，`colorScheme=dark`。
- **跟随系统**：`localStorage["larness.theme"]="system"`；分别在 Playwright `emulateMedia({ colorScheme: "light" })` 与 `"dark"` 下捕获，期望与显式浅/深 token 值完全一致，且无媒体查询/`dark:` 造成的错配。
- 三种主题都检查：背景、内容、次级、选中、主文字/次级/辅助/禁用、边框/分割、主操作/强调/品牌文字、成功/警告/危险、焦点环、Toast、帮助面板、输入错误边框与错误文字；同时验证切换主题不改变 DOM 结构与布局尺寸（只改 token）。

### 3.3 矩阵范围

| 矩阵 | 视口 | 主题 | 覆盖状态 |
|---|---|---|---|
| M1 核心原型对照 | 全部 9 个视口 | 浅色、深色、跟随系统（=浅/深各一次） | **L1、R1（均包含 L1 展开帮助 R9 的对照）、S1**；与原型登录页同内容密度对照 |
| M2 全正式状态矩阵 | 全部 9 个视口 | 浅色、深色；另在 `390×844`、`1440×900` 逐一验证跟随系统 | L2、L3、L4、R2–R8、R9、A1–A4；S1 已含 M1（窄屏长错误补充 L3/R8） |
| M3 特殊环境/交互 | `320×568`、`390×844`、`390×420`（软键盘模拟高度）、`844×390`（横屏）、`768×1024`、`1440×900` | 浅色、深色 | 200% 缩放/文本放大、软键盘高度、安全区非零覆盖、长域名/长错误、禁用/加载前后布局稳定、焦点环、Toast 重试/关闭 |
| M4 旧页面回归 | `390×844`、`1024×768`、`1440×900` | 浅色、深色 | 旧默认工作区（153 基线同款）、文件编辑器、终端、预览、旧弹窗/Toast 代表性画面；DS-1 基线逐像素对比 |

> `prefers-reduced-motion: reduce` 下另跑 M3 的核心状态：动画/过渡被全局规则关闭，Loading 仍有可理解状态（文字/静态指示），不出现布局跳动。

## 4. 截图与对照机制

### 4.1 采集方式

1. **原型参考图**：用 Playwright Chromium 打开 `docs/prototypes/ui-redesign/v3.2.1/prototype.html?screen=login&embed=1&theme=<light|dark>`，按指定视口截图；需要帮助展开时使用 `state=help`。不改动冻结原型文件。
2. **正式页面截图**：
   - 默认/真实流程状态由真实构建产物（`pnpm build` + 静态服务或真实 Server + 虚拟认证器）打开正式 `/` 采集；真实认证回归由 `e2e-auth` 覆盖。
   - L2–L4、R3–R8、A1–A4、S1 等难以稳定复现的中间/异常状态，由验收脚本用 Playwright `page.route` 拦截 `/api/bootstrap`、`/api/auth/session`、`/api/pairing/*`、`/api/webauthn/*` 返回**合成且无秘密**的响应，并用可控延迟/Promise gate 固定加载中状态；**不得**在生产代码增加 mock 分支、原型 `state=` 参数或演示入口。
   - 截图前通过 `addInitScript` 写入 `larness.theme`；等待字体/布局稳定、动画完成（必要时 `reducedMotion:"reduce"` 或禁用动画 API 仅限截图夹具）；固定时间/时区/语言（如 `zh-CN`）以避免非确定性；对动态内容设置 mask。
3. **输出目录与命名**：
   - 正式证据：`specs/154-web-design-system-auth/evidence/<round>/<state>-<width>x<height>-<theme>-<formal|proto>.png`
   - 清单：`manifest.json` 记录日期、commit、浏览器/Node 版本、视口、主题、状态、夹具类型（real/mock-route）、截图路径、人工评审结果与接受差异；不记录任何秘密。
   - 对比结果与几何断言输出：`geometry-report.json`（每个元素的实际/期望/容差与通过状态）。
4. **工具位置（实施时落地）**：
   - `scripts/visual-auth.mjs`（或同职责脚本）：确定性状态夹具、正式/原型截图、几何收集、对比度采集、Pillow/像素对比或 Node 图像差异报告，支持 `--state`、`--viewport`、`--theme`、`--proto-only`、`--compare-baseline`；不进入产品包。
   - `e2e-auth/auth-layout.spec.ts`（或并入 `e2e-auth` 现有套件）：真实 Server 上的关键几何、焦点与无横向溢出断言；视觉截图/人工对比仍按本文件执行，不用 E2E 通过替代视觉签核。
   - 基线图：`specs/154-web-design-system-auth/evidence/baseline/`（DS-1 生成）；后续每轮追加，不覆盖历史轮次。

### 4.2 几何尺寸对照区域（硬约束）

以下尺寸/间距/配色需在 M1/M2 用浏览器 `getBoundingClientRect`/`getComputedStyle` 断言，并作为人工对照重点（容差见 §5）：

1. **页面与居中块**：认证页背景为 `--ds-bg-page`（浅 `rgb(245,246,248)` / 深 `rgb(16,17,20)`）；内容块 `width: min(100%, 360px)`，在 390 宽因左右 padding 24 得 `342px`（与原型一致），在 1440 宽 `360px`；块相对视口水平居中（±1px）；垂直为居中后应用 `translateY(-3vh)`，相对原型扣除已移除 `.demo-note` 后的中心位置容差 ±4px（见 §5）。
2. **Logo**：容器 `64×64px`，圆角 `19px`，背景 `--ds-bg-content`；内部折叠页 Logo SVG `34×34px`；浅/深阴影严格使用 §5 的 `--ds-shadow-auth-logo` 对应值。
3. **标题/域名**：标题 28/36、600、字距 `-0.025em`；与 Logo 上间距 `22px`；域名 15/22、次级文字色、上间距 `6px`；标题/域名居中；长域名不横向溢出（允许换行或 `overflow-wrap:anywhere`，文本宽度不超过块宽）。
4. **操作组**：与域名区域上间距 `36px`（即在原型 `.login-domain` 后与 `.login-actions` 的间距按块高测量一致）；主按钮宽度 100%、高 `52px`、圆角 `15px`、文字 16/22/500、背景 `--ds-action-primary`、文字 `--ds-action-primary-ink`、阴影 `--ds-shadow-auth-primary`；次按钮宽 100%、高 `46px`、圆角 `13px`、透明底、文字 `--ds-brand-text` 15.5/22/500、与主按钮间距 `8px`；按钮内图标（若有）18–20px、与文字间距 8px。
5. **悬停/按压/禁用/焦点**：主按钮 hover 使用 `--ds-action-primary-hover`、active scale `0.985`（缩减动效时无动画）；次按钮 hover 背景 `--ds-bg-selected`；过渡时间使用 `--ds-duration-*`；禁用态保持 52/46 尺寸不变、文字可读（不得低对比到不可辨）、`cursor:not-allowed`、不触发点击；键盘焦点环 2px `--ds-focus-ring`、offset 2px（不得依赖浏览器默认被全局 `:focus-visible{outline:none}` 隐藏）。
6. **帮助区**：toggle 最小高度 `44px`、圆角 `10px`、14/20/500、次级文字色、图标 15px、与次按钮上间距 `10px`；展开面板与 toggle 间距 `2px`、padding `14px 16px 15px`、圆角 `16px`、背景 `--ds-bg-content`、阴影 `--ds-shadow-soft`、正文 13.5/21/400、左对齐、`text-wrap:pretty`；收起时内容不占布局且不可聚焦。
7. **派生状态区（正式新增，沿用冻结 token）**：
   - 状态主标题沿用 Auth 标题层级（28/36/600）；较长标题允许在 320px 换行，居中且 `text-wrap:balance`，不溢出。
   - 说明正文 13.5/21、次级文字色，最大宽度不超过内容块；多段间距 8–12px。
   - 配对码表单：label 13/18/500 次级文字色、左对齐；输入宽 100%、高 `52px`（触控 ≥44）、圆角 `12px`、背景 `--ds-bg-content`、边框 1px `--ds-border-control`、mono 20/28、字距 `.12em`、内边距 12/14；焦点边框/外圈使用 `--ds-focus-ring`/`--ds-focus-halo`；`aria-invalid=true` 时边框 `--ds-danger`；字段错误紧贴输入下方 `6px`，12.5/18、`--ds-danger`、左对齐、不改变输入与主按钮宽度，不引起明显布局跳变；主按钮仍 52px，与输入间距 16px。
   - 结构化说明/错误面板（帮助面板同语言）：背景 `--ds-bg-content`、圆角 `16px`、阴影 `--ds-shadow-soft`、内边距 `14px 16px 15px`、正文 13.5/21；错误强调图标/文字使用 `--ds-danger`；不得新增彩色大横幅/装饰渐变。
   - 加载指示器：按钮内尺寸 14–16px，与文字间距 8px；按钮宽/高与静态态一致（无布局跳动）；`role="status"` 或等价可访问文本；reduced motion 下不无限旋转或提供静态状态文字。
   - 状态切换（idle → creating → waiting → code → enrollment → error）不应在页面间左右跳动：内容块保持水平居中，宽度以 360px 为上限，长内容纵向自然增长并整页滚动。
8. **Toast（错误/重试/取消）**：按 [ui-feedback.md](../../docs/architecture/ui-feedback.md) 与 `Toast.test` 保持 body 级提示层、顶部浮动、不占布局、单条替换、`z-[360]`、`top-14`；新外观使用 V3.2.1 语义变量；error 保持到关闭；`retry`/关闭可键盘到达；移动端命中区 ≥44px（新外观需适配）；320 宽长文案换行且不越出视口；不遮挡当前主要操作到无法点击（可通过滚动/关闭/重试处理）。
9. **全屏异常页（AccessNotice / AuthErrorState / Unsupported）**：使用同一 Auth 居中块与标题/正文/操作体系；不显示旧白色卡片边框/阴影（旧组件视觉仅保留在未迁移页面）；localhost 链接品牌色、可点击、可见焦点；命令提示可等宽但允许换行；无横向滚动。
10. **滚动与边界**：任何视口 `document.documentElement.scrollWidth <= clientWidth + 1`；短内容垂直居中，内容超过视口时从顶部安全区+28px 开始可滚动、不裁切标题或操作；200% 缩放/大字体下所有按钮与输入仍可到达。
11. **加载/启动**：`AuthScreen` 加载中不要显示旧骨架/假数据；正式 `index.html` 启动层与新页面衔接不出现错误布局或白屏（S1 时启动层退出后展示错误页）。

### 4.3 允许因真实业务内容产生的差异

以下差异**允许**，但必须在验收记录中写明并确认不破坏层级/几何：

- 正式文案与原型不同：使用“Passkey”而非原型“通行密钥”/“通行密钥登录”，说明按真实 TUI 批准与配对码流程；保留既有测试依赖的按钮名称（“使用 Passkey 登录”“注册 Passkey”“兑换配对码”“创建 Passkey”“重新申请”“返回登录”“配对码”）。
- 实例/域名副标题显示当前来源 host（由 `window.location.host`/规范 `passkeyOrigin` 推导；未认证不请求 `/api/system/host`），原型固定示例 `larness.local`；实际主机名/端口文字长度不同，允许换行，不改变 15/22 样式与居中层级。
- 原型底部 `.demo-note`（“原型演示 · 不连接真实认证”）**不迁移**；正式认证页无此说明，因此垂直居中基线相对原型允许减去该说明高度带来的偏移（容差 ±4px 或按相对居中公式）。
- 正式真实状态文案（短编号/有效期/错误原因/attemptsLeft/拒绝/过期）由真实接口与现有错误映射决定，文字长度可变；允许长错误换行，不允许截断关键操作。
- 字体渲染、抗锯齿、滚动条、浏览器原生表单光标/密码管理器提示、Playwright 与 macOS 字体栅格化导致的亚像素差异；不得据此放开尺寸/间距容差。
- 原型是原型工具条外的嵌入画面；正式是全屏应用。不比较工具条区域。
- 真实 Passkey 系统弹窗（Face ID/指纹/密码管理器）不在页面截图内；其取消/失败结果在页面 L3/R7/R8 验证。
- 加载中/悬停/按压/焦点态若因真实交互异步出现，截图需用确定性夹具固定状态；动画中间帧不作为像素对照依据，仅对照静态稳定态与布局稳定性。
- 跟随系统主题在 OS 偏好的浅/深下分别与对应显式主题完全一致，不要求 OS 原生控件高亮颜色完全一致（Chromium 控件外观允许差异，但自有元素必须一致）。

### 4.4 必须人工确认的对照区域

执行 DS-8 时，人工审查员需逐项在截图与原型/规范间确认并签名：

- Logo 尺寸/位置/圆角/投影；页面标题与实例域名的层级和留白；主/次操作按钮的尺寸、圆角、颜色、间距；帮助入口与展开面板；输入框、字段错误、等待短编号、创建/加载/禁用状态；注册与登录切换（主/次顺序与是否存在）；各 AccessNotice/AuthErrorState 标题/说明/链接；320 窄屏换行与留白；深色对照度；1600/1440/768/390/320 的视觉平衡；旧页面未迁移区域无任何样式污染。
- 只有人工确认 + 自动几何/可访问性/回归断言均通过，才可把 DS-8 标为完成；任何未测项（尤其真实 iOS/Android）按“未验证”记录，不得用 Chromium 截图替代。

## 5. 主题、可访问性、触控与响应式检查清单

### 5.1 自动化检查

| 检查 | 方法 | 通过条件 |
|---|---|---|
| Token 解析 | 在浅/深/跟随系统下读取 `getComputedStyle(html).getPropertyValue('--ds-*')` 并与 [token-mapping.md](token-mapping.md) 期望表比对 | 值完全一致；`data-theme`/`color-scheme` 正确；无第二套主题状态 |
| 尺寸/间距几何 | Playwright 对 §4.2 元素 `getBoundingClientRect`、圆角/边框/阴影 computed style；容差一般 ±1px（原型垂直基准扣除 demo-note 后 ±4px） | 所有硬约束通过；无内容裁切/重叠/横向滚动 |
| 对比度 | 用浏览器计算样式解析前景/背景颜色（含半透明合成），按 WCAG 2.2 AA：普通文字 ≥4.5:1、大字/图标/焦点/边框等非文本 ≥3:1；检查浅/深及 selected/hover 状态 | 正文/标题/按钮文字/错误/链接/focus ring 通过；禁用文字按规范保持可读并记录数值 |
| 键盘与焦点 | `page.keyboard.press("Tab")` 逐项记录焦点；Enter/Space 激活；Error/R8 重试；帮助展开/收起；Toast 关闭/重试；验证焦点环 computed outline/ring | 焦点顺序符合新设计（L1：主登录 → 次注册 → 帮助；R1：注册主按钮 → 帮助，具体以隐藏禁用项为准）；无焦点丢失/陷阱；可见焦点始终存在；帮助关闭内容不可聚焦 |
| 可访问名称/语义 | Playwright `getByRole` 与 ARIA 属性断言；`getByLabel("配对码")`、`aria-expanded/controls`、`aria-invalid`、`aria-describedby`、`role=status/alert`、标题唯一 | 名称与 [spec.md §11](spec.md#11-登录注册与认证状态映射) 一致；图标装饰性 `aria-hidden`；状态不仅靠颜色 |
| 触控目标 | 在 `pointer: coarse`/移动视口检查所有可点击项 bounding box 与伪元素命中区 | 可见按钮主 52/次 46、帮助 ≥44、输入 ≥44、图标按钮 ≥44（或命中区 ≥44）、Toast 操作 ≥44；相邻目标不重叠 |
| 加载/禁用稳定 | 通过 Promise gate 固定 idle/busy；比较按钮矩形与布局位置 | busy/disabled 不改变控件宽高与页面左右位置；`disabled` 属性/aria-disabled 正确；双击不产生重复请求（组件/E2E 断言） |
| 软键盘/安全区/缩放 | 缩小视口高度至 `390×420`/`320×320`；覆盖 `--ds-safe-top/bottom/left/right` 为 47/34/24/24 并测 390×844 与 844×390；`document.documentElement.style.zoom="2"` 或浏览器 200% 模拟；注入长中文/长错误/长域名 | 焦点输入框可滚动可见、主操作可达、无遮挡溢出；安全区公式生效；200% 无横向滚动、按钮可操作；记录真实设备未验证 |
| 旧页面基线 | DS-1 截图 vs DS-2～DS-5/DS-8 同状态截图，Pillow/像素差异 | M4 旧工作区/文件/终端/预览/旧弹窗/Toast：`changed_pixels=0`（或明确记录仅由非目标变更导致的差异并回退）；认证旧页仅在 DS-6/7 后按新规格对照 |
| 秘密扫描 | 对视觉夹具响应、DOM 文本、截图元数据、验收记录执行 grep/测试断言 | 不出现真实 Cookie/Token/配对码/pollToken/API Key/真实主机名；合成数据白名单固定 |

### 5.2 人工/真机清单（未做不得标通过）

- 真实 **iPhone Safari**：动态地址栏 `dvh`、安全区、软键盘弹出/收起、聚焦滚动、文本放大/200% 缩放、系统返回/刷新、Passkey 系统弹窗取消/失败。
- 真实 **Android Chrome**：动态视口、软键盘 resize/`visualViewport`、返回键/手势、系统密码管理器取消/失败、横屏。
- 读屏软件（VoiceOver/TalkBack/NVDA）：标题/按钮/输入/字段错误/Toast 播报、焦点顺序；200% 浏览器缩放与高对比度/色弱模式。
- Firefox/Safari 桌面渲染（当前自动化只跑 Chromium）。
- 视觉验收记录必须写明：浏览器/OS/版本、commit、视口/主题/状态、操作、预期、实际、证据路径；未测项保留“未验证”，不得用模拟代替。

## 6. 旧页面视觉基线回归要求

阶段 1 的核心兼容风险是设计系统影响未迁移页面，因此 M4 是发布门禁的一部分：

1. **DS-1 基线**：在实施新 token/组件前的 `0f6c0d2`（或审查通过后的当前提交）上，用正式构建采集：
   - 旧默认工作区（Mock 或隔离测试数据）：`390×844`、`1024×768`、`1440×900` × 浅/深共 6 组（与 153 基线同状态）；
   - 旧会话中的文件编辑器、终端、预览、文件树（合成数据/隔离测试实例，不操作真实用户项目）；
   - 旧认证默认登录/注册/访问提示（DS-6 前作为旧认证基线保留）；
   - 旧共享组件的代表画面：至少包含 `Dialog`、`ConfirmDialog`、`Button`/`Input`、`Toast`/`ErrorMessage`（可通过隔离测试页面或既有路由夹具，不新增产品入口）。
2. **DS-2～DS-5 后**：新增 `--ds-*` token、Tailwind 映射、`package:ui` 新外观/新组件后，对上述旧画面重新截图并逐像素对比：**必须 0 差异**。如出现差异，修复为严格 opt-in 或回退相应提交，不修改基线图掩盖。
3. **DS-6/DS-7 后**：旧认证页按新设计变化（与原型/新状态矩阵对照）；旧工作区、文件/终端/预览与旧弹窗/Toast 基线仍 **0 差异**；真实功能 E2E 全部通过。
4. **DS-8**：合并上述结果，记录环境、命令、截图清单、像素差异、人工确认与未验证项；任何旧页面变化若必须发生，须先停下向人类说明并更新基线与 ADR/范围，否则不得通过。

## 7. 验收通过条件与记录模板

### 7.1 通过条件（DS-8 必须全部满足，否则保持未完成）

- 运行 `pnpm check`（biome + 全包 typecheck + 单测）、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`，结果与命令输出如实记录；
- 认证既有安全/行为测试全部保留通过（含真实 Server 虚拟认证器流程）；新增组件/状态/键盘/错误/布局测试通过；
- M1/M2/M3 截图与几何/对比度/ARIA/触控/缩放断言全部通过；
- M4 旧页面基线逐像素 0 差异；
- 人工并排评审完成并签核，接受的差异写明原因与依据；
- 真实设备/读屏/跨浏览器未验证项按 `未验证` 列出，不冒充通过；
- 规格状态、任务卡、ROADMAP、STATUS、验收记录同步更新；提交边界符合单任务粒度。

### 7.2 验收记录模板（写入 DS-8 的 `acceptance.md` 或 `specs/154-web-design-system-auth/acceptance.md`）

```markdown
## 视觉验收记录 · <轮次/日期>

- Commit / 分支 / 环境（OS、Node、pnpm、Playwright/Chromium）
- 对照原型：docs/prototypes/ui-redesign/v3.2.1（未修改）
- 截图清单：见 evidence/<round>/manifest.json
- 自动化命令与结果：pnpm check / build / e2e / e2e:auth / e2e:prod
- 几何与对比度报告：evidence/<round>/geometry-report.json
- 人工评审结论：通过 | 有条件通过（列差异） | 未通过
- 接受的业务内容差异：<逐条，引用 spec §11/§12 或 token-mapping>
- 旧页面基线：<6+ 组像素结果>
- 未验证项：<iOS/Android/读屏/跨浏览器/200% 缩放等，逐条未验证>
- 秘密扫描：<结果>
- 回退演练：<临时 worktree revert 结果>
```
