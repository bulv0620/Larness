---
id: 154-web-design-system-auth
title: Web 重构阶段 1：设计系统、公共组件与认证页面
milestone: 发布后 Web 重构
status: active
depends_on: [153-web-shell-continuity]
owners: [human]
created: 2026-12-20
updated: 2026-12-21
---

# 154 · Web 重构阶段 1：设计系统、公共组件与认证页面

[总方案](../../docs/architecture/web-ui-migration.md) · [技术方案](plan.md) · [任务卡](tasks.md) · [组件审计](component-inventory.md) · [变量映射](token-mapping.md) · [视觉验收](visual-acceptance.md)<br>
视觉基准：[V3.2.1 Design Frozen](../../docs/prototypes/ui-redesign/v3.2.1/design-freeze.md) · 当前阶段基线：[153 验收](../153-web-shell-continuity/acceptance.md)（`0f6c0d2`）<br>
冻结决策：[ADR-085 Web 呈现](../../docs/adr/ADR-085-web-presentation.md)<br>
状态：**active**（2026-12-20 项目负责人统一确认 Q1–Q15；2026-12-21 DS-8 工程验证完成，状态 `review`，等待 Review 4 人工签核；Review 1–3 自检通过；2026-12-21 独立审查后完成认证失效与统一文案收尾调整，仍待阶段 1 最终确认）。

## 修订记录（2026-12-20 独立审查意见修订）

| 审查项 | 修订摘要 | 主要落点 |
|---|---|---|
| P1-01 会话查询失败连续性 | 区分首次 bootstrap/session 失败与已登录后台临时失败/5xx；明确当前实现事实与阶段 1 拟调整边界（需人类确认 Q7/Q15）；保护 153 工作区生命周期；明确未授权/撤销/来源禁用优先安全失效；网络恢复重验；补充 DS-6/7/8 验收测试计划 | spec §11.1、§11 S-01/S-21/S-22/S-23/S-25、§12、§13、§14、Q7/Q15；plan §1.4/§1.5；tasks DS-6/7/8；component-inventory；visual-acceptance §2.1；token-mapping 无（§1.1 引用） |
| P1-02 设计变量与对比度冲突 | 用标准相对亮度复核实测（未取整）；区分文字/大文本/交互识别/装饰/禁用等阈值分类；保留原型原始值并记录候选修正（`--ds-text-tertiary`、新增 `--ds-border-interactive`，待确认 Q14）；半透明按实际合成；不把所有浅灰线强制改深；不改旧 token/不放宽验收；同步 DS-2～DS-8 | token-mapping §2/§3/§4/§10、visual-acceptance §1/§8、spec §9/§10/§14/Q14、plan §1.1/§1.2/§8、tasks DS-2/3a/3b/4/5a/5b/6/8 |
| P1-03 双来源认证验收 | 区分 Origin/Host/Hostname/RP/端口/域名/候选/启用/停用/当前来源会话/当前 RP 凭据；新增 10 场景双来源矩阵、L1–L6 证据分级、可行真实隔离环境方案、失败处理与阻塞；明确 L1/L2 合成不能替代正式双来源；DS-8 门禁须 L3+L4 | spec §11.2、§11 S-03/04/05/18/22/23/24、§14、Q13；plan §1.6/§1.7；tasks DS-7/8；visual-acceptance §4/§8/§9；component-inventory 认证审计 |
| P1-04 凭据撤销状态 | 修正 S-23 及所有同类描述：按最新 bootstrap 区分同 RP 仍有其他有效凭据→登录入口、该 RP 最后一枚→注册入口、来源禁用→访问限制、候选→候选注册、状态未定→启动/安全检查；不推测凭据数量/不暴露其他设备或来源；不自动注册；补撤销测试计划 | spec §11 S-23/S-25、§11.3、§13、§14；plan §1.4/§6/§8；tasks DS-6/7/8；visual-acceptance §2/§4；component-inventory 认证审计 |
| P2-01 视觉基线口径 | 统一 production build 基线（开发服务仅调试）；基准 commit SHA/源码核对；DS-1 全部必采项缺一阻塞且与 M4 对应；原型参考仅 L1/R9；环境确定性字段/连续两次稳定/预定义 mask/不事后扩大；零像素比较前置条件；统一九视口并单独列附加尺寸；四种主题命名区分不覆盖；移除与九视口冲突的 1600px 正式引用 | plan §1.7/§7；tasks DS-1/2～8；visual-acceptance §3/§5/§7；spec §5 A5/A6；token-mapping §10 |
| P2-02 请求拦截规则 | 不以单星号 glob 描述多级路径；按 pathname 精确/正则/谓词 + HTTP 方法 + 动态 requestId 规则；补完整视觉夹具接口覆盖表（路径/方法/动态参数/状态/响应/调用次数/未预期处理/真实网络）；未声明请求 abort+fail，不静默透传；区分 route-mock 与真实 Server；禁止 sleep 造状态；合成无秘密 | plan §1.7；tasks DS-1/6/7/8；visual-acceptance §5.2；spec §14.1/§14.2 |
| P2-03 公共组件与粒度 | 将 DS-5 拆分为 DS-5a（PageHeader/CompactNavigation/SectionHeader/GroupedList/ListRow/DetailRow）与 DS-5b（IconContainer/StatusIndicator/EmptyState/ErrorState），保留完整目标与待确认状态；组件十问/最小 Props/禁止配置框架/第二库/阶段越界；新增隔离组件视觉展示要求（无生产入口/Storybook/新依赖）；同步任务依赖/路线/提交边界/验收 | spec §10、§16；plan §1.1/§1.3/§1.7/§3/§4/§9；tasks 状态表/DS-5a/5b/DS-6/7/8/审查节点；ROADMAP；component-inventory §2.2/§6；visual-acceptance §3.3/§6 |
| 2026-12-21 收尾调整 | 修复明确认证失效后旧工作区缓存残留：明确失效立即清 CSRF、旧认证/私有查询缓存并只重验一次，安全失效优先连续性，迟到结果/重复事件/认证流程错误隔离，网络失败显示安全可恢复状态；新增统一文案设计原则（阶段 2–6 适用），精简认证页面与公共组件默认说明、保留真实状态/安全/恢复信息；冻结原型不变 | spec §5 A1/A2/A8、§9.1、§10.1、§11 S-04/05/07/08/12/21/22/27、§11.1、§12.4；web-ui-migration §1；visual-acceptance；tasks DS-8 补充记录；acceptance §13 |

> 2026-12-20 项目负责人统一确认 Q1–Q15 推荐方案并将规格转为 `ready`。启动后逐项执行，每项单独验证、提交。Review 1–3 由执行者检查实际渲染、测试结果和回归证据，记录结论，修复并复验通过后直接继续，无需等待人工回复。Review 4 在 DS-8 工程验证结束后集中提交人工签核。

## 1. 背景与问题

阶段 0（153）已经保护了 Web 会话、草稿、文件监听、终端缓存与认证门禁的连续性，并允许后续页面在不破坏运行层的前提下切换呈现。按照 [ADR-085](../../docs/adr/ADR-085-web-presentation.md) 与 [Web UI 迁移方案 §5](../../docs/architecture/web-ui-migration.md)，阶段 1 要建立一套**可被整个 Larness Web 共享使用的设计系统与公共组件**，并以**真实登录/注册/认证页面**作为第一批业务落地场景。

当前正式前端的问题：

1. **品牌视觉与冻结原型不一致**：`apps/web/src/styles/tokens.css` 仍是旧蓝色主操作（`#0a84ff`）、系统高饱和状态色与旧底色；V3.2.1 要求石墨主操作、低饱和雾蓝强调、浅/深一一对应的语义变量、统一字体层级、4px 间距、圆角阶梯与可见焦点环。
2. **共享组件尺寸与能力不足**：`packages/ui` 只有 15 个左右的紧凑型组件，按钮默认 28–32px、输入框 28px、无统一加载/字段错误/开关/单选/底部面板/页面分组结构；53 个业务文件直接引用 `@larness/ui`，默认样式或尺寸突变会污染未迁移页面。
3. **认证页面视觉仍是旧卡片**：`features/auth/AuthScreen.tsx` 使用 420px 白色卡片 + 旧色按钮，缺少冻结原型的居中品牌壳、Logo、主次操作层级、帮助折叠与完整状态视觉；同时正式业务已经拥有比原型多得多的状态（访问提示、本机批准、配对码、enrollment、Passkey 创建/登录、取消/拒绝/过期/重试、来源/RP 边界等），必须全部映射，不能遗漏或改成模拟登录。
4. **渐进迁移缺少规则**：新旧 token 存在同名冲突（`--surface-2`、`--accent`、`--line` 等），全局替换会大面积改变旧页面；Radix `Portal`/Toast 需要 Root 级主题继承；必须在不复制两套完整组件库的前提下给出可执行兼容层与退出路径。
5. **视觉验收缺机制**：没有正式页面与 V3.2.1 的截图对照、几何尺寸断言、主题/可访问性/旧页面基线回归规则，不能仅以“测试通过”判定视觉验收通过。

## 2. 目标

- **G-1 设计变量体系**：按 V3.2.1 实际 CSS/计算值建立浅色、深色一一对应的正式语义变量（`--ds-*`）、Tailwind v4 映射、字体/排版、4px 间距、圆角、阴影、动效、层级与安全区 token；不凭空重设计颜色与尺寸。
- **G-2 浅/深主题与跟随系统**：继续使用现有 `ThemeProvider` 与 `larness.theme`（`light | dark | system`），新 token 只随 `html[data-theme]` 切换；不引入第二套主题状态。
- **G-3 统一字体和排版**：新组件/认证页使用 V3.2.1 字体栈与角色层级（登录标题 28/36/600、正文/输入、列表 16/22/450、辅助 13/18 等）；旧页面保持旧栈与旧字号。
- **G-4 基础交互组件**：在 `@larness/ui` 落地/扩展 Button、IconButton、Input、Textarea、Switch、Checkbox、Radio、Select（由现有 FormSelect 承担）、DropdownMenu、Tooltip、Tabs、Kbd、LoadingIndicator、Field/FieldError。
- **G-5 公共页面结构与分组组件**：落地 PageHeader、CompactNavigation、SectionHeader、GroupedList、ListRow、DetailRow、IconContainer、StatusIndicator、EmptyState、ErrorState，服务后续管理/工作空间模块，不在 `@larness/ui` 放业务逻辑。
- **G-6 弹窗与反馈组件**：落地/扩展 Dialog、ConfirmDialog（覆盖危险 Alert 语义）、BottomSheet、Toast 与 FieldError；保留统一消息反馈规范、焦点陷阱/Esc/焦点归还/Portal 主题继承与层级体系。
- **G-7 登录与注册页面**：以 V3.2.1 登录页视觉重构真实认证入口（Logo、标题、实例/来源域名、主次操作、帮助折叠、开关切换）；完成真实登录/注册/配对/异常/访问提示/服务不可用状态的全量视觉映射。
- **G-8 移动端与桌面端适配**：覆盖 320–1920 全视口、动态高度 `dvh`、安全区公式、软键盘可滚动、触控 ≥44px、长文案换行、200% 缩放与减少动效。
- **G-9 可访问性与视觉验收**：提供键盘顺序/焦点可见/ARIA/对比度/触控检查；建立原型截图对照矩阵、几何硬约束、允许差异清单、旧页面像素基线与人工签核门槛。
- **G-10 渐进兼容**：新设计系统独立落地；未迁移页面保持既有功能和像素基线；不全局改旧 token/共享默认样式；Radix Portal 与 Toast 正确继承主题；给出旧变量/旧组件/兼容样式的退出路径，避免长期两套组件库、避免堆叠 `!important`/高优先级覆盖。

## 3. 非目标

- **NG-1** 不修改认证协议、服务端代码、数据库、REST/WS/IPC 契约、Cookie/CSRF/Origin 校验、限流、Passkey 验证、enrollment、TUI 审批/撤销逻辑或依赖。
- **NG-2** 不修改冻结原型目录 `docs/prototypes/ui-redesign/v3.2.1/`；不把原型 `js/app.js`、`js/data.js`、`capture.mjs`、模拟登录、假数据或工具条参数搬入生产代码。
- **NG-3** 不引入第二套 UI 框架、CSS-in-JS、状态库或新图标体系；沿用 Tailwind、CSS 自定义属性、`@larness/ui`、Radix UI、Lucide React、现有 ThemeProvider。
- **NG-4** 不在阶段 1 迁移工作空间/管理空间/导航/对话/资源/自动化/运维页面；仅落地设计系统、公共组件、认证页面与兼容基线。旧页面保持旧视觉与功能。
- **NG-5** 不实现新的认证方式、管理员/多用户、密码登录、Web 端自动注册/自动批准、刷新令牌或设备 Token；不改变按来源/RP 注册凭据归属。
- **NG-6** 不把凭据、配对码、pollToken、Cookie、Token、CSRF、API Key 或异常原文写入 URL/history、日志、测试快照、截图或 Toast。
- **NG-7** 不宣称沙箱；不以静态 Demo/Mock 证明真实认证能力；不把 Chromium 模拟写成真实 iOS/Android 验证。
- **NG-8** 本切片不发布、不合并 `main`、不推送远端；本轮规划只提交规格文档，不修改业务代码。

## 4. 用户故事

- 作为首次在手机打开 Larness 的用户，我希望看到与官方设计一致的品牌登录页、清晰的来源/实例提示和单一主操作，以便知道当前访问的是哪台实例以及下一步要做什么。
- 作为已注册 Passkey 的用户，我希望登录主按钮、取消/失败反馈和重试路径明确，且不会因为登录失败或取消而自动发起注册申请。
- 作为需要新设备的用户，我希望通过显式“注册 Passkey”发起本机批准申请，等待期间看到短编号，批准后输入配对码并创建 Passkey；拒绝、过期或来源变化时能理解原因并安全地重新申请。
- 作为站在不可用入口（回环 IP、局域网 HTTP、已停用域名、未初始化或服务不可用）的用户，我希望只看到明确、可恢复/可操作的提示，不被误导到登录页或触发无意义请求。
- 作为使用深色/系统主题或键盘/读屏/小屏设备的用户，我希望主题、焦点顺序、错误提示、触控尺寸和窄屏换行都可靠可用。
- 作为维护旧页面的开发者，我希望新增设计系统不改变未迁移页面的布局、颜色、弹窗层级和组件行为，并能按模块逐步迁移、最终删除旧兼容代码。

## 5. 验收场景

> 失败/权限/边界场景不少于三分之一；详细状态与视觉矩阵见 [§11](#11-登录注册与认证状态映射) 与 [visual-acceptance.md](visual-acceptance.md)。

### A1 已登录与登录主流程

```gherkin
Given 当前入口的 /api/bootstrap 返回 initialized=true、passkeyEnabled=true、passkeyOrigin 与当前 origin 一致、passkeyRegistered=true，且 /api/auth/session 返回未认证
When 用户打开 /
Then 显示 V3.2.1 认证壳与标题“欢迎使用 Larness”、“使用 Passkey 登录”主操作、“注册 Passkey”次操作和“无法登录？”帮助
And 首屏不默认显示“通过 Face ID、指纹或设备 PIN 验证身份。”说明，该信息仅在用户主动展开的帮助中查看
And 页面加载与刷新不自动调用 /api/pairing/requests、不自动触发 Passkey options/verify
When 用户点击“使用 Passkey 登录”并完成系统认证器验证
Then 调用已有 authentication options/verify（携带新 challenge），刷新 session/bootstrap，进入既有 WorkspaceHome，认证视图卸载
```

```gherkin
Given 登录按钮处于可点击状态，用户已触发登录验证
When /api/webauthn/authentication/verify 返回 PASSKEY_AUTH_FAILED、CHALLENGE_EXPIRED、ORIGIN_INVALID 或系统取消 NotAllowedError
Then 主操作恢复可用，显示对应的既有安全错误文案（不暴露底层异常/Cookie/Token），提供重试/关闭
And 不自动发起注册申请；用户再次点击使用新 challenge 重试；只有用户显式点击“注册 Passkey”才进入注册流程
```

### A2 真实注册、配对与 enroll 流程

```gherkin
Given 当前 RP 无有效凭据（首次注册）或候选 HTTPS 域名（pairingEnabled=true、passkeyEnabled=false）
When 用户打开 /
Then 只显示“注册 Passkey”主操作与简短说明（首次注册“注册需要在本机批准。”；候选域名“此域名需要在本机确认。”）和“如何注册？”帮助，不显示登录主按钮，不自动创建申请
When 用户点击“注册 Passkey”
Then 仅发起一次 POST /api/pairing/requests，进入等待本机批准：展示短编号、说明、申请有效期；刷新页面如有有效 sessionStorage 申请只恢复等待轮询，不重复创建
When 本机 TUI 批准后轮询返回 approved，用户输入正确配对码并兑换
Then 调用 POST /api/pairing/redeem（携带 pollToken 与准确 Origin），进入 enrollment/“创建 Passkey”状态，再加载 registration options 并由用户显式点击创建 Passkey
And 创建验证成功后才进入既有工作区；失败时按错误类型重试 options 或进入“注册未完成”显式重新申请，不自动重申请
```

```gherkin
Given 申请处于等待/配对码/enrollment 阶段
When 本机拒绝、申请过期、配对码错误、配对码过期、enrollment 过期或来源失效
Then 配对码错误在输入框下方就地显示 FieldError（含 attemptsLeft，输入 aria-invalid，保留可编辑与焦点）
And 拒绝/过期/失效进入“注册未完成”说明与“重新申请”操作（有凭据时提供“返回登录”），不会自动再次请求；每次重新申请必须用户显式点击
```

### A3 访问提示、服务不可用与异常入口

```gherkin
Given /api/bootstrap 返回未初始化、或当前访问是回环 IP/局域网 HTTP/已停用域名（accessNoticeFor 分类非空）
When 用户打开 /
Then 只显示对应 AccessNotice 的 V3.2.1 异常提示（不查询 session、不请求 pairing/webauthn、不挂载工作区）
And 回环 IP 提供当前端口的 localhost 链接，其余不自动跳转；页面浏览器控制台无未处理异常
```

```gherkin
Given /api/bootstrap 请求失败或返回 5xx
When 用户打开 /
Then 启动层退出后显示“无法连接本机服务”错误页与“重试”主操作（不显示登录表单、不创建认证请求），文案不包含异常堆栈/Cookie/Token
When 用户点击“重试”
Then 重新请求 bootstrap；成功则按实际状态进入 L1/R1/访问提示，仍失败则保持错误页可再次重试
```

### A4 主题、设计变量与公共组件

```gherkin
Given localStorage 的 larness.theme 分别为 light、dark、system（系统 prefers-color-scheme 分别为浅/深）
When 打开认证页面与公共组件测试夹具
Then html[data-theme] 与 color-scheme 正确，浅/深/系统解析的 --ds-* 值与 token-mapping.md 完全一致，组件结构不因主题改变
And Radix Dialog/Dropdown/Tooltip 与 Toast（含 Portal 到 body 或 Dialog 内 ToastHost）均继承同一主题变量，无第二套 theme store/持久化键
```

```gherkin
Given 新增/扩展的公共组件（Button、IconButton、Input、Textarea、Switch、Checkbox、Radio、Select/FormSelect、DropdownMenu、Tooltip、Tabs、Kbd、LoadingIndicator、FieldError、页面结构、Dialog/ConfirmDialog/BottomSheet/Toast）
When 通过组件测试与键盘操作验证默认/悬停/激活/禁用/加载/错误/焦点/深色/响应式
Then 所有组件的尺寸、状态、可访问名称、焦点环、44px 触控、错误就地显示和键盘操作满足 §10 与 token-mapping；组件不包含业务 API、会话或权限逻辑
And `Toast` 仍是唯一顶部浮动全局提示，字段错误与区域状态留在原位，无新增行内提示条
```

### A5 渐进兼容与旧页面基线

```gherkin
Given DS-1 已在未修改业务界面的确定 commit 上用 production build 记录 visual-acceptance §7.1 全部必采旧页面/旧共享组件基线（缺一阻塞 DS-1）
When 依次落地 DS-2～DS-5b 的新 token、共享组件显式新外观与新组件（不改旧默认值）
Then 旧页面与旧共享组件 legacy 默认基线在相同构建/环境/内容/预定义 mask 下有效区域逐像素 0 差异；旧 token 值与旧 Tailwind 映射未被改写；无全局元素重置或 `!important` 新增覆盖
And 旧调用方继续使用 legacy 默认外观/尺寸（按钮工具栏不溢出、Dialog 层级与焦点不变）；任何不可解释差异先排查/回退，不覆盖历史基线或放宽阈值
```

```gherkin
Given DS-6/DS-7 完成认证页面重构
When 重新打开默认工作区、新会话入口、已有会话代表状态、文件编辑器、文件树、终端、预览，并运行既有全量测试/E2E 与阶段 0 连续性回归
Then 旧工作区、资源页与旧共享组件 legacy 必采项仍与 DS-1 production build 基线有效区域逐像素 0 差异，旧功能、审批、文件保存、终端生命周期、预览与单测/E2E 全部通过，阶段 0 连续性/权限测试未被削弱
And 旧认证页面仅在认证路由按新设计变化（DS-6/7 后转历史对照）；任何旧共享组件默认意外变化都视为回归并修复，不得改基线/扩大 mask/放宽阈值掩盖
```

### A6 可访问性、键盘、移动与视觉验收

```gherkin
Given 认证页面处于登录、注册、等待、配对码、enrollment 或错误状态
When 在九个正式视口（320×568、375×812、390×844、430×932、768×1024、1024×768、1280×800、1440×900、1920×1080）与 light/dark/system-light/system-dark 主题下检查，并按 visual-acceptance 检查附加软键盘/安全区/缩放尺寸
Then 设计变量、字体、间距、圆角、Logo、标题、按钮、输入、帮助面板、状态面板、Toast、锚点与滚动符合 visual-acceptance 的几何/触控/ARIA 断言，无横向溢出、遮挡或布局跳动；禁用/加载不改变控件尺寸
And 对比度按 token-mapping §2 的用途分类与阈值验收：普通文字（含辅助/Placeholder/Toast/字段错误/链接等）≥4.5:1，大字号按 WCAG，必须依赖颜色/边界识别的交互元素 ≥3:1，装饰性分割线/图标、有充分其他识别依据的控件、禁用状态按分类处理；半透明按实际合成计算；浅/深、hover/selected/focus/error 分别验证；未确认的候选色不得写成已批准
And 键盘 Tab 顺序符合新组件规范且焦点环可见（焦点环相对相邻表面 ≥3:1）；帮助关闭时内容不可聚焦；字段错误用 aria-invalid/aria-describedby 关联；状态不只靠颜色
```

```gherkin
Given 软键盘使视口高度缩短、或模拟安全区非零、或浏览器 200% 缩放/B 字号放大
When 聚焦配对码输入或点击主操作
Then 输入、错误提示与主操作仍可通过滚动到达，不被遮挡，不出现横向滚动；缩短高度与安全区变量按公式生效
And 验收记录将真实 iOS Safari/Android Chrome/读屏/跨浏览器未验证项明确标为“未验证”，不得用 Chromium 模拟宣称通过；视觉验收必须有自动几何/对比度断言与人工并排签核
```

### A7 安全边界、无秘密与失败关闭

```gherkin
Given 任意认证状态（含失败/拒绝/过期/服务不可用/凭据撤销/不同 RP）
When 页面渲染、切换状态、打开视觉夹具或执行测试
Then 不修改 Passkey 验证逻辑、不绕过设备批准、不自动发起注册、不把登录失败转换为注册、不修改配对码生命周期/Cookie/CSRF/Origin/按 RP 凭据归属；未授权不查询 session/不挂载 WorkspaceHome/不创建 WebSocket
And URL、history、localStorage（除既有 theme 键）、截图、日志与错误文案不含 Cookie、Token、配对码、pollToken、CSRF、API Key 或异常原文；错误码映射稳定且失败关闭
```

### A8 会话查询失败、后台刷新与阶段 0 连续性边界（P1-01）

```gherkin
Given 用户首次打开应用，/api/bootstrap 请求失败
When 界面结束启动检查
Then 显示安全稳定的服务不可用页与重试（不显示登录/注册表单、不请求 session/业务/WS）；点击重试成功后按真实结果进入 L1/R1/A1-A4
```

```gherkin
Given /api/bootstrap 成功但首次 /api/auth/session 查询因网络或非 401 5xx 失败，且不存在可用已认证会话状态
When 用户等待查询结果或点击重试
Then 显示安全稳定的服务不可用页与重试，不落入误导性的登录/注册表单、不挂载工作区；重试成功若已认证进入工作区，若明确未认证进入认证页
```

```gherkin
Given 用户已登录并处于 WorkspaceHome，有未发送草稿/附件、文件编辑状态、终端/预览连接或活跃订阅
When 30 秒后台 session 刷新或 bootstrap 后台刷新发生暂时性网络错误或临时 5xx
Then 不卸载 WorkspaceHome；草稿、附件、文件编辑状态、终端屏幕、预览与既有订阅保留，不重复创建订阅/监听；提供适当的连接异常反馈（具体 UI 呈现方式待人类确认 Q7/Q15），不以本地缓存 data 绕过服务端授权；若网络请求仍返回 401/明确权限失效则走安全失效流程
When 网络恢复后重新查询 session/bootstrap
Then 按最新真实结果继续工作或退出；不自动重放有副作用的业务写操作，不把私有草稿/附件/凭据写入 URL/日志/未经批准存储
```

```gherkin
Given 已登录用户收到明确 UNAUTHENTICATED/401、会话正式失效、凭据被撤销或当前来源被禁用
When 失效被确认
Then 立即卸载私有工作区、清除 CSRF 与旧 session/bootstrap/私有查询缓存、关闭监听与连接，并回到安全可恢复状态；不依赖后续重查成功才隐藏私有工作区；后续 session/bootstrap 查询网络失败时显示安全错误页与重试，不显示缓存旧工作区
And 只有在服务端重新确认有效会话后才允许恢复工作区；迟到的旧查询结果不能恢复已失效会话；重复失效事件不触发重复请求或循环刷新；不自动重放业务写操作
And 登录挑战失败、普通 Passkey 登录失败、配对码错误等认证流程自身错误以及普通 403 权限/CSRF 错误不得被当作已登录业务会话失效
And 连续性要求不得覆盖明确认证失效；既有 AppShell 连续性/权限测试不被削弱
```

### A9 双来源、RP 边界与凭据撤销（P1-03 / P1-04）

```gherkin
Given 真实隔离环境（临时数据目录、真实 Server、真实 TLS 反代来源边界、测试域名与虚拟认证器）配置来源 A（已注册）与来源 B（独立未注册 RP）
When 分别打开 A、B，检查 bootstrap 能力与页面入口
Then A 显示使用 Passkey 登录主操作且可真实注册/登录；B 显示注册 Passkey 主操作且不显示登录、不沿用 A 的会话/工作区；未授权不请求受限业务。验证结果按 L1–L6 证据分级记录，route mock 不被当作真实双来源证据
```

```gherkin
Given 来源 B 为候选域名/被禁用，或两个来源使用同一 hostname 不同端口，或存在不同 RP 凭据、来源状态变化
When 访问各来源并执行正式批准/停用/凭据操作
Then 候选仅显式申请注册；禁用显示访问限制；同 hostname 不同端口分别依据 Origin/RP/会话/Cookie/服务端契约验证且不擅自推断共享/不同；跨 RP 失败采用统一安全提示不暴露凭据归属；状态变化后按最新 bootstrap 判断，不使用旧来源数据；未授权来源不挂载工作区
```

```gherkin
Given 当前 RP 存在多个有效凭据或仅剩最后一枚凭据，用户在已登录工作区中被 TUI 撤销当前凭据（或撤销后刷新/同时停用来源）
When 最新 bootstrap/session 返回
Then 当前会话立即失效并清理私有工作区/资源；同 RP 仍有其他有效凭据时回到登录入口（L1），该 RP 已无有效凭据时回到注册入口（R1），来源禁用显示访问限制（A4），候选来源进入候选注册流程（R2）；UI 不自行推测凭据数量、不显示其他设备或来源详情/撤销原因、不自动申请注册或创建新凭据；状态未确定时遵循启动/安全检查不提前显示错误入口
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 新增 `--ds-*` 语义变量与 Tailwind v4 映射，浅/深一一对应，值来自 V3.2.1 实际 CSS/计算样式；旧变量原值保留不改；不新增命名冲突的旧名覆盖 |
| R-2 | MUST | 使用现有 ThemeProvider 与 `larness.theme`；新 token 在 `:root`/`[data-theme="dark"]` 定义；`light/dark/system` 三态正确；不新增主题 store/持久化键；新组件不依赖 `dark:` 媒体类 |
| R-3 | MUST | 建立 V3.2.1 字体/排版、4px 间距、圆角、阴影、焦点、遮罩、动效时间、层级与安全区 token，并记录原值与使用场景；不修改旧全局 base/字体/按钮重置 |
| R-4 | MUST | `@larness/ui` 提供/扩展 §10 全部基础控件的 Props/Types、variants、尺寸、状态、键盘、触控、深色、可访问与测试；组件不包含业务逻辑 |
| R-5 | MUST | `@larness/ui` 按 DS-5a（PageHeader/CompactNavigation/SectionHeader/GroupedList/ListRow/DetailRow）与 DS-5b（IconContainer/StatusIndicator/EmptyState/ErrorState）提供 §10 页面结构与分组/状态组件；组件十问约束、最小 Props、无过度抽象/配置驱动框架；结构组件不依赖路由/查询/认证 store |
| R-6 | MUST | 弹层与反馈组件满足 Dialog/ConfirmDialog(Alert)/BottomSheet/Toast/FieldError 规范：Portal、焦点陷阱/初始焦点/Esc/遮罩/焦点归还、嵌套层级兼容、Toast 唯一顶部浮动与 ToastHost |
| R-7 | MUST | 新旧兼容采用“新命名空间 token + 显式 opt-in 外观/variant + legacy 默认不变”方案；不长期复制完整组件库；不新增 `!important`/高优先级全局覆盖；提供旧变量/旧组件/兼容层退出路径 |
| R-8 | MUST | 登录注册页以 V3.2.1 冻结设计重构真实认证入口：品牌 Logo、居中 360px 块、标题 28/36/600、域名 15/22、主按钮 52/石墨、次按钮 46/品牌文字、帮助 44/展开面板；保留全部正式业务状态 |
| R-9 | MUST | 建立 §11 状态映射，覆盖所有列出的正式业务状态不遗漏；原型缺少的状态用冻结 token/组件派生；保留现有 `data-stage`/`data-auth-stage`/`data-request-id`/`#pair-code`/关键可访问名称与现有文案语义 |
| R-10 | MUST | 认证逻辑（HomeRoute 查询顺序、useAuth、useSessionMonitor、AuthScreen 状态机/API/storage/防重/错误映射）原样复用；只改呈现层；不提前挂载工作区；不自动注册/批准/申请；登录失败不转注册 |
| R-11 | MUST | 字段错误就地显示（配对码错误含 attemptsLeft、aria-invalid/describedby、保留输入/焦点、修正后清除）；操作成功/失败/中性反馈使用唯一 Toast；不新增行内提示条；不泄漏异常原文/秘密 |
| R-12 | MUST | 访问提示四类（未初始化/回环 IP/局域网 HTTP/当前域名不可用）与服务不可用错误页按 V3.2.1 认证壳派生；未授权/来源无效不查询 session/不发起认证请求/不创建 WebSocket；回环 localhost 链接保留 |
| R-13 | MUST | 移动/桌面适配：9 个规定视口、light/dark/system、`dvh` 回退、安全区公式、软键盘可滚动、触控 ≥44px、16px 输入防缩放、长文案/长域名换行、200% 缩放可用、减少动效 |
| R-14 | MUST | 可访问性：语义标题/role/aria、键盘顺序与可见焦点、禁用/加载/错误状态、状态不只靠颜色、对比度达到 visual-acceptance 门槛；图标装饰 `aria-hidden`，按钮/图标按钮有可访问名称 |
| R-15 | MUST | 视觉验收机制：状态截图矩阵、原型/正式对照、几何硬约束、允许差异、旧页面零像素基线、人工并排签核；不得仅凭自动化运行判定通过；真实设备未测标未验证 |
| R-16 | MUST | 回归与安全：保留现有认证安全/行为测试和 E2E 流程；新组件/状态/键盘/布局/连续性/双来源/撤销/对比度测试；旧页面 production build 基线 0 差异；全量 `pnpm check`/`pnpm build`/三套 E2E 通过；不修改服务端、数据库、配置、契约或依赖 |
| R-17 | MUST | 文档与状态：更新 `tasks.md`/`acceptance.md`（如新增）、`specs/README.md`、`ROADMAP.md`、`STATUS.md`；记录原型/正式差异、开放决策（含人类确认/留空）、验证范围、未验证项、证据分级、Review 1–4 与回退演练 |
| R-18 | SHOULD | 在阶段 1 不迁移旧页面；若发现旧共享组件必须改默认才能完成认证，应停止并在 spec/开放问题记录，改用显式新外观或新组件 |
| R-19 | MUST | 连续性边界（P1-01）：首次 bootstrap 失败显示安全服务不可用页；首次 session 查询失败且无可用已认证状态显示安全错误页+重试（不显示登录/注册）；已登录后台 session/bootstrap 暂时性网络错误/5xx 不卸载工作区、保留阶段 0 生命周期与内存状态，不重复订阅/请求/不自动重放写操作；明确 `UNAUTHENTICATED`/401/撤销/来源禁用/权限失效立即执行既有安全失效、清理私有状态；网络恢复重新确认真实认证状态；本地缓存不成为授权绕过；临时反馈 UI 呈现方式待确认 Q7/Q15；不得擅自扩大工作区重构 |
| R-20 | MUST | 对比度与可访问性（P1-02）：按 token-mapping §2 用途分类与阈值验收（普通文字 ≥4.5、大文本 WCAG、需识别交互非文本 ≥3、装饰/禁用等按分类）；半透明按实际合成；浅/深与 hover/selected/focus/error 状态分别验证；不把所有浅灰线强制改深；可能偏离原型的候选色（`--ds-text-tertiary` 可读候选/`--ds-border-interactive`）作为建议值待人类确认 Q14；不得修改旧页面 token 或放宽测试阈值掩盖失败；保持冻结设计轻量 |
| R-21 | MUST | 双来源验收（P1-03）：明确区分 Origin/Host/Hostname/RP ID/端口/域名/候选/启用/停用/当前来源会话/当前 RP 凭据；按 §11.2 双来源矩阵覆盖独立来源、候选、停用、同 hostname 不同端口、跨 RP、来源变化、未授权访问；证据分为 L1 合成组件、L2 route mock、L3 真实 Server+来源边界、L4 虚拟认证器、L5 人工真实浏览器/设备、L6 未验证；DS-8 正式门禁必须 L3+L4 全矩阵通过，L1/L2 不替代；提供可行隔离环境/前置/测试数据/预期/失败阻塞且不降级门禁/不改契约或生产配置 |
| R-22 | MUST | 凭据撤销状态（P1-04）：按最新服务端 bootstrap/session 区分同 RP 仍有其他有效凭据（L1 登录）、该 RP 最后一枚被撤销（R1 注册）、来源禁用（A4）、候选来源（R2）、状态未确定（启动/安全流程）；UI 不推测当前 RP 凭据数量、不显示其他设备/来源详情或内部撤销原因、不泄露其他来源/RP 注册状态、不自动申请注册或创建新凭据；不把单凭据失效等同 RP 全部失效 |
| R-23 | MUST | 视觉基线与证据一致性（P2-01）：旧页面基线基于 production build 与确定基准 commit SHA（验证视觉业务源码与 `0f6c0d2` 一致）；DS-1 全部必采项缺一阻塞且与 M4 回归一一对应；原型参考仅冻结存在的 L1/R9；记录环境确定性/连续两次稳定/预定义 mask/脚本版本；零像素比较按同构建/环境/内容/mask 有效区域，不覆盖历史基线/不放宽阈值/不事后扩大 mask；统一九个正式视口并单独定义附加特殊尺寸；主题命名区分 light/dark/system-light/system-dark 不覆盖文件；临时网络反馈不作为独立认证页面截图 |
| R-24 | MUST | 请求拦截与组件建设边界（P2-02/P2-03）：视觉夹具按 pathname 精确/正则/谓词 + HTTP 方法 + 动态 requestId 规则匹配，补完整接口覆盖表，未声明请求 abort+fail，不静默透传真实认证，route-mock 与真实 Server 模式分离，合成数据无秘密，加载状态用请求控制不靠 sleep；DS-5 按 DS-5a/5b 拆分（独立审查建议待确认），组件十问/最小 Props，禁止配置驱动框架/第二组件库/阶段越界/新依赖/生产展示路由/Storybook；提供隔离组件渲染与视觉验收能力（浅/深/桌面/移动/长文本/关键状态） |

## 7. 接口与契约变更

- REST：无变更。继续使用 `/api/bootstrap`、`/api/auth/session`、`/api/auth/logout`、`/api/pairing/requests`、`/api/pairing/requests/:id`、`/api/pairing/redeem`、`/api/webauthn/registration/*`、`/api/webauthn/authentication/*`（见 [REST 契约](../../docs/contracts/rest-api.md) 与 [管理面访问契约](../../docs/contracts/management-access.md)）。
- WebSocket：无变更。`useSessionMonitor` 仍在认证成功后的 `WorkspaceHome` 挂载。
- IPC：无变更；TUI 审批/拒绝/撤销流程原样。
- 配置：无变更；不新增配置键/环境变量。
- 事件 / 错误码：无新增/修改；稳定错误码映射保留，UI 不展示底层异常原文。
- 数据库 / 持久化：无变更；不新增表、列、迁移或本地存储键。现有键 `larness.theme`、`larness.pairing.request` 与窗口/布局偏好键保持。
- 依赖：不新增 UI 框架、状态库或 Radix 包；沿用已有 React、React Router、TanStack Query、Zustand、Tailwind v4、Radix、Lucide、SimpleWebAuthn、Monaco、xterm。
- 文档：新增本切片设计/审计/验收文档；实现时若补充 Toast 外观说明，可在不改变 `docs/architecture/ui-feedback.md` 强制规则的前提下更新其位置/视觉描述；`docs/contracts/*` 无需变更。

## 8. 数据与迁移

- 新表 / 新列 / 索引 / 约束：无。
- 本地存储迁移：无。`ThemeProvider` 默认值、键名与行为保持；不复制主题状态到新 store；不新增设计偏好键。
- 认证存储：`sessionStorage["larness.pairing.request"]` 格式与续用逻辑不变；`pollToken` 仍按既有实现只用于轮换/兑换请求，不改写、不扩展持久化。
- 迁移策略：纯前端渐进迁移；新旧 token 并存，旧页面继续旧变量与旧组件默认；各未来模块迁移时显式 opt-in，阶段 6 清理旧兼容。
- 兼容与回滚：每个任务单一前端提交，可独立 revert；回退不清理用户主题/localStorage/会话，不重放写操作，不重启服务端资源；旧界面读取实时认证状态（未授权仍走原流程）。

## 9. 设计变量与主题要求

完整映射、原值、冲突与迁移影响见 [token-mapping.md](token-mapping.md)。强制要点：

1. 新 token 统一 `--ds-*` 前缀；在 `:root` 定义浅色、`:root[data-theme="dark"]` 定义深色；旧变量（`--canvas/--surface*/--line*/--ink*/--accent*/--success/--warning/--danger/--shadow-*/--r-*`）原值不动。
2. Tailwind v4 仅追加 `--color-ds-*`/`--radius-ds-*`/`--font-ds*`/`--shadow-ds-*` 映射；旧映射不改；不引入 Tailwind config 文件或第二套 CSS 体系。
3. 冻结原型关键值作为视觉基准记录：页面 `#F5F6F8/#101114`、内容 `#FFFFFF/#191B1F`、次级 `#F0F2F5/#24272D`、悬浮 `#F3F4F7/#22252B`、选中 `#E5ECFC/#22304C`、主文字 `#1D1D1F/#F5F5F7`、次文字 `#646972/#A3A8B2`、辅助原型 `#727782/#8B919C`（可访问性候选见第 4 条）、禁用 `#A0A5AE/#626873`、分割 `#E9EBEF/rgba(255,255,255,.075)`、原型控件边框 `#DDE0E6/rgba(255,255,255,.12)`、焦点 `#4769B2/#A8C4FF`、操作 `#202124/#EEF0F3`（深色字 `#17191C`）、强调 `#4769B2/#A8C4FF`、品牌文字 `#35508F/#B6CBFB`、成功 `#1E7A4B/#6ED3A1`、警告 `#8A5A12/#F0BA70`、危险 `#B42328/#FF9292`；圆角 8/10/12/18/22/24（移动 Composer 22、Bottom Sheet 顶 26）；间距 4/8/12/16/20/24/32/40/48；字体栈与登录实际计算值见 token-mapping。
4. **对比度与可访问性（P1-02，Q14 待确认）**：普通文字（正文、辅助说明、Placeholder、状态/错误/链接/Toast/按钮标签、输入值、短编号/有效期等）≥4.5:1（不得向上取整）；大字号按 WCAG（≥24px 常规或 ≥18.66px 粗体）≥3:1；必须依赖颜色/边界识别的非文本交互元素（输入/选择器/未选中开关/复选框/单选/选择指示/焦点环）≥3:1（相对相邻背景，焦点环按 offset 2px 的相邻表面）；有信息含义的非交互图标 ≥3:1；装饰性分割线/装饰图标、有充分其他视觉识别依据的控件、禁用状态按其分类规则（不机械要求 3:1，不把所有浅灰线改深；禁用豁免但保持可读）。半透明背景/边框/图标必须按实际父背景 alpha 合成后计算，浅/深、hover/selected/focus/error 分别验证。冻结原型 `--text-tertiary #727782/#8B919C` 在浅色 content 4.49/page 4.15/secondary 4.00/selected 3.79 与深色 selected 4.16 不达 4.5；原型 `--border-control #DDE0E6` 1.32/1.22 与深色合成约 1.43 不达 3。**候选修正（仅建议，待人类确认 Q14，未确认前不得冒称已达标/不得改冻结原型或旧页面 token）**：`--ds-text-tertiary` 文字候选 `#656A74/#949AA5`（全支持背景 ≥4.5，或文字改用 `--ds-text-secondary`、原值仅用于非文字装饰/SVG 等），新增 `--ds-border-interactive` 候选 `#838B98/rgba(255,255,255,.34)`（对 content/page/secondary 3.44/3.18/3.06 与 3.13/3.09/3.02）用于需识别控件边界；分割线 `--ds-divider` 保持原型浅灰装饰不强制 3:1；`danger-border` 仅辅助，错误须有文字/图标；焦点环保留原色但必须按相邻表面测量且禁止无间隙叠在 `action` 表面（暗色叠 action 仅 1.53）。任何为通过对比度而调整冻结原型的建议必须记录为候选并等待确认。详细实测见 [token-mapping.md §2](token-mapping.md#2-对比度审计方法阈值与适用对象p1-02-修订)。
5. 焦点：新组件可见焦点环 2px 实线 + offset 2px（行内可 -2px 时按所在表面重新测量），色值 `--ds-focus-ring`；不修改 `global.css` 的全局 `:focus-visible { outline:none }`，由组件自身提供焦点样式。
6. 安全区：`--ds-safe-* = env(safe-area-inset-*, 0px)`；阶段 1 不全局改 `index.html` viewport（避免旧页贴刘海），认证页使用安全区公式并模拟测试；真实设备验证单列。
7. 层级：沿用正式现有层级带（窗口 40、顶栏 50、抽屉 150、Popover 200、Dialog 300/301、嵌套 310/311、Tooltip 320、附件预览 340、Toast 360），不照搬原型单屏 z 值；Dialog/BottomSheet 复用 Radix Dialog 语义。
8. Portal：新 token 在 `:root`，Radix Portal 与 body 级 Toast 自然继承；不在页面容器内定义主题变量；新旧弹窗不共享覆盖层样式，显式 opt-in。

### 9.1 统一文案设计原则（2026-12-21 收尾确认，阶段 2–6 同样遵守）

界面简洁、自然、克制，让用户通过准确的标题、操作名称、图标、布局与当前真实状态理解页面。默认不显示解释性小字；只有存在明确信息价值与实际使用必要性时才保留。信息优先级：准确的短标题 → 清晰的操作名称 → 当前真实状态/当前设置值 → 合理的布局与信息层级 → 用户主动展开的帮助 → 必要时才使用的额外说明。**禁止通过缩小字号、降低透明度或使用更浅灰色隐藏冗余文案；冗余文案直接删除。**

1. 默认不展示解释性副标题。
2. 默认不为每个列表项增加描述小字。
3. 默认不为每个分组增加功能说明。
4. 操作名称不需要附近文案重复解释。
5. 当前值与真实状态优先于用途介绍（设置项默认图标/名称 + 当前值、状态、开关或进入箭头）。
6. 复杂说明按需折叠展开（帮助内容使用简短分段或有序步骤，不把首屏删除的长文案简单拼成一大段）。
7. 安全、权限、异常及恢复信息必须保留；真实业务状态、当前配置值、路径/资源信息、字段校验反馈、剩余尝试次数、配对码/注册窗口有效期、来源/域名识别、高风险或不可逆操作影响说明、完成下一步所必需的操作指引、可访问名称与读屏信息不得机械删除。
8. 无描述时布局必须自然收缩：公共组件 `description`/`subtitle` 等属性保持可选，未提供时不渲染对应节点、不留 margin/gap/固定高度/空白占位，也不在组件内部自动生成解释性默认文案。
9. 禁止通过降低可读性掩盖冗余文案。
10. 页面信息密度来自真实业务内容；帮助入口语义按场景命名（登录“无法登录？”，注册“如何注册？”）并保持键盘、焦点、`aria-expanded`/`aria-controls` 与收起不可聚焦。

本原则为人类明确授权的正式实现调整；冻结原型 `docs/prototypes/ui-redesign/v3.2.1/` 保持不变。认证页面与原型差异（欢迎标题、移除首屏 Face ID 说明并移入帮助、精简注册/等待/配对码/创建 Passkey 文案、消息与操作不重复）记录于 [acceptance.md §9.2](acceptance.md#92-接受的差异仅-54-允许范围)。

## 10. 公共组件边界与规格

### 10.1 边界决策与共同基线

- **保留并显式扩展的现有组件**：Button、IconButton、Input、Textarea、Checkbox、FormSelect（唯一 Select 实现）、DropdownMenu 家族、Tooltip/Hint、Tabs、Kbd、Toast/ErrorMessage/ToastHost、Dialog 家族、ConfirmDialog。它们的默认导出名/默认外观/旧尺寸在阶段 1 保持不变；新增 `appearance="v321"`（或经审查的等效 variant/size，见 plan.md）供新页面 opt-in；不复制两套组件树/不重复 Radix 行为。纯新增组件无需为不存在的旧调用增加 legacy 模式。
- **新增组件（按 DS-5a / DS-5b 拆分，已于 2026-12-20 确认）**：
  - **DS-5a 页面结构与列表体系**：PageHeader、CompactNavigation、SectionHeader、GroupedList、ListRow、DetailRow。
  - **DS-5b 图标、状态与反馈结构**：IconContainer、StatusIndicator、EmptyState、ErrorState。
  - 其他新增：Switch、Radio、LoadingIndicator、Field/FieldError、BottomSheet。无旧页面消费者，直接实现 V3.2.1。
- **不新增平行组件（Q3 待确认）**：`Select` 复用 `FormSelect`、`AlertDialog` 复用 `ConfirmDialog` 的 V3.2.1 外观/语义，不新增第二套重复实现/不新增依赖；核实现有 `FormSelect`（Radix DropdownMenu 菜单语义）与 `ConfirmDialog`（当前 Radix Dialog role dialog）的键盘/aria/能力缺口，若不能仅扩展满足需记录真实差异与后续决策，不能简单改名宣称具备。不新增第三套 Modal/Dialog/Toast 实现。
- **不使用但只定义边界的旧项**：旧 `components/common/EmptyState`、`InlineCode`、`StatusDot`、`AdminDialogShell`、`AdminEmptyState` 阶段 1 不删除/不改默认；未来模块迁移后按 plan/阶段 6 退出路径淘汰。
- **业务逻辑边界**：`@larness/ui` 组件只接收 props/children/事件、渲染可访问 UI；禁止导入 `@/lib/*`、TanStack Query、Zustand 业务 store、认证 API、文件/终端/服务逻辑；不能发请求或读写业务存储；不构建复杂 JSON 配置驱动页面框架/第二套完整组件库；不新增无必要依赖；不扩大到阶段 2+页面正式迁移；不新增生产组件展示路由/用户演示入口/Storybook。
- **每个新增公共组件十问（实施前设计评审记录，PR/任务备注）**：①对应冻结原型哪个具体场景/选择器？②当前离线或后续已规划模块有哪些真实近期使用场景？③已有共享组件可否扩展/复用？④需要哪些最小 Props？⑤哪些能力明确不属于组件职责？⑥状态、交互与可访问性要求？⑦如何独立验证视觉效果？⑧如何避免影响未迁移页面？⑨是否存在与现有组件重复建设？⑩后续阶段如何实际接入并清理临时兼容能力？
- **隔离组件视觉展示（DS-5a/5b/Review 2）**：提供测试期或本地验收环境的集中渲染/截图能力（不新增生产路由/用户演示入口/不引入 Storybook 或新依赖/不改构建配置），能查看基础按钮及状态、输入/字段/错误、选择/切换、Dialog/ConfirmDialog/BottomSheet/Toast、页面标题/紧凑导航、分组列表/列表行/详情行、IconContainer、StatusIndicator、EmptyState、ErrorState；覆盖浅/深、桌面/移动、长文本/长错误与关键状态；仅组件代码存在和单元测试通过不能代替视觉验收；展示证据供 Review 2 与 DS-8 使用。
- **文案精简与可选描述（2026-12-21 收尾确认，详见 §9.1）**：PageHeader、SectionHeader、ListRow、EmptyState、ErrorState、Dialog、ConfirmDialog、BottomSheet、Field 等组件的 `description`/`subtitle` 均为可选；未提供时不渲染节点且不留 margin/gap/固定高度/空白占位，不自动生成解释性默认文案。页面/分组标题默认只有标题与必要操作；设置列表默认名称 + 当前值/状态/开关/箭头；弹窗默认标题 + 内容 + 操作，危险操作保留必要影响范围与不可逆后果，必要的读屏说明可使用语义隐藏；表单 label 说明用途时不增加帮助小字、Placeholder 不重复 label，校验错误与输入边界必须保留；空状态默认简短标题（“暂无会话”“暂无任务”“暂无文件”）与必要操作。不得为了精简删除可访问名称/描述关联或削弱安全/恢复信息。

**所有新/扩展组件共同基线（适用于 §10.2–§10.4，未特别说明处均必须满足）**：

| 维度 | 统一要求 |
|---|---|
| 默认/Hover/Active | 默认不依赖悬停表达信息；hover 使用语义 token（`--ds-bg-hover`/`--ds-bg-selected`/`--ds-accent-hover`/`--ds-action-primary-hover`）；active 可用 `scale(0.985)`/`scale(0.94)` 或明确按下颜色，过渡用 `--ds-duration-*`；`prefers-reduced-motion` 下不强制动效。 |
| Disabled / Loading | 禁用使用 `--ds-text-disabled`/`--ds-bg-secondary` 等 token 保持文字可读，不使用低于可读阈值的 `opacity` 叠灰（新组件；禁用豁免对比度阈值但仍可读）；`disabled`/`aria-disabled` 正确，不可被点击/激活/读取错误状态；loading 不改变控件尺寸、保留可访问标签（如 `aria-busy`/状态文本）、防止重复提交，必要时显示 `LoadingIndicator`；无 loading 语义的组件标 N/A。 |
| 错误状态 | 表单控件通过 `aria-invalid="true"` + `aria-describedby` 关联 `FieldError`（就地显示在下方，危险色 token/文字），错误清除后移除 invalid 与错误文案；非表单区域用 `ErrorState` 或 Toast，不混用；不返回底层异常原文；错误文字/图标按普通/图标阈值≥4.5/3，危险边框仅辅助不靠它单独识别。 |
| Focus-visible | 所有可交互组件必须显式提供 2px `--ds-focus-ring` 焦点环、offset 2px（行内 `offset:-2px` 可按组件但须对所在表面重新测量），不得被全局 `:focus-visible { outline:none }` 关闭；焦点环相对相邻背景 ≥3:1，禁止无间隙叠在 action 表面未验证；焦点不得被 hover 样式盖住；关闭浮层后归还触发元素。 |
| 键盘 | 使用原生 button/input/a11y 语义（或 Radix 原语）；Enter/Space 激活按钮；Radio/Checkbox 用 Space/方向键；Select/DropdownMenu/Tabs/Tooltip 遵循 Radix/ARIA 键盘模型（Arrow/Home/End/Enter/Esc/typeahead）；Esc 在浮层内可关闭（非 pending 状态），焦点陷阱与归还由 Radix 处理；Toast 操作可 Tab 到达，不抢焦点。 |
| 触控区域 | 所有可点击目标在粗指针/移动环境命中区 ≥44×44px；可见尺寸可小于命中区但必须通过内层/伪元素扩展且不相邻重叠；列表开关与整行点击区独立；输入在移动 16px 字号防止 iOS 自动缩放。 |
| 深色模式 | 只用 `--ds-*` 语义变量，不写死 `#...`、不依赖 Tailwind `dark:` 媒体类；浅/深及 hover/selected/focus/error 状态按用途分类验证对比度；禁用文字保持可读；暗色阴影使用对应 token；半透明按实际合成；Portal 继承 root 变量。 |
| 响应式 | 不写死视口宽高；容器不足时折行/紧凑，不横向溢出；Dialog/BottomSheet 在窄屏不超出视口且可滚动；移动基准 320/375/390/430，平板 768 按 <900 移动规则（后续管理），桌面 900/1024/1280/1440/1920 按组件规范；文本 `pretty`/`balance`，长路径/域名/IPv6/错误 `anywhere`；长内容可滚动自然增长，不强制固定高度/截断关键操作。 |
| 测试 | 每个组件至少独立组件测试覆盖默认/变体/尺寸、hover/active/disabled/loading/error（适用时）、focus-visible、键盘、触控 44、深色 token、对比度分类（含半透明/多状态）、响应式/长文本、ARIA 名称/角色、事件回调；隔离组件视觉展示证据（浅/深/桌面/移动/长文本/关键状态）；页面接入后再补调用方与视觉/E2E。 |

### 10.2 基础交互控件

| 组件 / 交付 | Props 与类型 | Variants、尺寸与间距 | 交互与状态（差异项） | 键盘 / 触控 / 可访问 / 深色 / 响应式 | 测试方案 |
|---|---|---|---|---|---|
| `Button`（DS-3a，扩展现有） | 现有 `ButtonProps extends ComponentPropsWithRef<"button">` + `variant?: ButtonVariant`、`size?: ButtonSize`、`leading?: ReactNode`；新增 `appearance?: "legacy" \| "v321"`（默认 legacy）、`loading?: boolean`、`loadingLabel?: string`；V3.2.1 variants：`primary`（石墨 action）、`secondary`（quiet 次操作）、`ghost`、`soft`、`text`（品牌文字）、`danger`；sizes：`sm`（38px，移动 44）、`md`（44px 实际/触控）、`auth-primary`/`auth-secondary` 或 Auth 壳样式尺寸（52/46、圆角 15/13）见 plan | legacy 保持现有 5 variants/2 sizes；v321 通用按钮默认 44px 高、圆角 12（`--ds-radius-button`）、内边距 18px、文字 13/18 500（或 14/20），图标 16–18px、gap 8；`text` 透明底、`secondary` 次级背景/边框按规范，`danger` `--ds-danger` 底/深色 ink；Auth 专用尺寸由 Auth 壳显式类/变体控制 | hover 使用对应 token；active 不位移布局（scale/颜色）；disabled 用 token 可读且 `cursor:not-allowed`；loading 显示 14–16px `LoadingIndicator` + `aria-busy`/保留宽度，禁用重复点击；错误不内置（由外部/FieldError/Toast 负责） | 原生 button type 默认 `button`（可传 submit）；Enter/Space 触发；焦点环显式；触控 ≥44（sm 移动将可见高升到 44 或命中区扩至 44）；深色 token；长文案可换行或由调用方 `whitespace` 控制，不撑破容器 | 新 `Button.test.tsx`（全 variants/sizes/appearance、loading 防重、键盘、焦点、disabled、深色 token、触控、布局稳定）；旧调用方组件测试零回归；Auth 用按钮无障碍名 |
| `IconButton`（DS-3a，扩展） | 现有 `IconButtonProps extends ButtonHTMLAttributes`：`label: string`（必填）、`active?`、`tone?: "default"\|"danger"`、`children: ReactNode`；新增 `appearance?`、`size?: "sm"\|"md"\|"lg"`（默认保持 legacy 28px；v321 sm 32/md 36/lg 44） | legacy 28×28 圆角 8；v321 命中区 44×44（可见容器可 36/44 圆角 10/圆形按场景），图标 16–20px；列表/工具栏紧凑可 32/36 可见但命中区 ≥44（伪元素扩展） | hover `--ds-bg-hover`/danger tone `--ds-danger` 软底；active `aria-pressed` + `--ds-bg-selected`/`--ds-accent`；disabled token；无 loading（如需由调用方传 spinner 或新增 `loading?`，默认 N/A） | 原生 button 默认 type button；必须有 `aria-label`（由 label 生成）与 `title`；键盘 Enter/Space；focus 环；图标 `aria-hidden`；深色 token；不因图标尺寸改变触控区 | 新 `IconButton.test.tsx`（label/title/aria-pressed、active、danger、disabled、focus、键盘、44 命中、深色）；现有 TopBar/Window/Browser/Service/WebSearch 调用方测试 |
| `Input`（DS-3a，扩展） | 现有 `ComponentPropsWithRef<"input"> & { variant?: "field"\|"bare" }`；新增 `appearance?: "legacy"\|"v321"`（默认 legacy）、`invalid?: boolean`（同时支持传入原生 aria-invalid 并合并）；与 `Field`/`FieldError` id/aria 关联由 Field 或调用方完成 | legacy h-8/圆角 10/旧 surface-2；v321 最小高 46px（Auth 配对码可 52 由认证字段变体/常数）、圆角 12、背景 `--ds-bg-content`、内边距 10/12、文字 16/22；**需要边界识别时使用人类确认后的交互边界 token（候选 `--ds-border-interactive`，Q14 待确认）；`--ds-border-control` 原值仅非识别装饰**；占位文字用可读 `--ds-text-secondary` 或人类确认后的可读三级候选（不得用不达 4.5 的原三级色）；图标槽/清除按钮调用方控制；与 Field 间距 6 | hover 边框可用交互边界/轻微强调；focus 边框 `--ds-focus-ring` + halo `--ds-focus-halo`；invalid 边框 `--ds-danger` + `aria-invalid`；disabled 用次级背景/禁用文字保持可读；readOnly 保持内容可选、无禁用样式；loading N/A | 原生 input；移动 16px 字号；触控高 ≥44；键盘输入/选区/IME 原生；`aria-label` 或关联 label；focus 环相对背景 ≥3；深色 token；宽度 100% 由容器约束，窄屏不溢出 | 新 `Input.test.tsx`（focus/invalid/aria-describedby/disabled/readOnly/深色/16px/配对标单关联/placeholder 对比度/边界 3:1 确认状态）；现有 Auth、Jobs、Memory、ModelSettings、Project 等测试回归 |
| `Textarea`（DS-3a，扩展） | 现有 `ComponentPropsWithRef<"textarea"> & { variant?: "field"\|"bare" }`；新增 `appearance?`、`invalid?`；Field 集成同 Input；`autoResize` 不纳入（由 Composer 自己控制，避免改变业务） | legacy 保持；v321 表单最小高 92px/圆角 12/背景内容/交互边界按 Q14 确认方案（原 `--ds-border-control` 仅装饰）/16px 或 mono 13/21（代码类调用方可指定字体），内边距 10/12；Composer 专用 `bare` 几何仍由 Composer 旧样式管理；占位文字可读 | hover/focus/invalid/disabled/readOnly 同 Input；可调整大小默认 `resize: vertical`（v321 表单）；loading N/A | 原生 textarea；触控高 ≥44；键盘/IME 原生；label/aria-describedby；深色 token；可长文本滚动/换行，不横向溢出；对比度分类 | 新 `Textarea.test.tsx` + 现有 Composer/Jobs/Memory/GitChanges 回归 |
| `Field` / `FieldError`（DS-3a，新增） | `Field`：`label: ReactNode`、`htmlFor?`/`id?`、`description?`、`error?: string \| null`、`required?`、`children: ReactElement`（或 render prop 传 `id`/`aria-describedby`/`aria-invalid`，plan 定稿）；`FieldError`：`id?`、`message?: string \| null`、`icon?`；纯展示，带 `role="alert"` 或由关联描述决定避免重复播报 | 垂直排列，label/控件/help/error 间距 6px；label 13/18 500 次文字色；help 12.5/18 次/三级文字；error 12.5/18 `--ds-danger`，紧贴控件下方；无边框/无卡片 | error 出现时控件 `aria-invalid=true`、`aria-describedby` 指向；修正后调用方清除错误即消失，不用 Toast/alert；没有 loading 状态 | 生成稳定 id（`useId`）关联 label/help/error；错误出现不抢焦点除非提交后聚焦首错（由表单逻辑/调用方决定，组件不自动抢）；触控由子控件保证；深色 token；窄屏错误可换行不推动横向溢出 | 新 `Field.test.tsx`（id 关联、aria-describedby、error 显示/清除、label 点击聚焦、深色、长错误换行、无重复 live 播报） |
| `Switch`（DS-3b，新增） | `SwitchProps`：`checked: boolean`、`onCheckedChange?: (checked: boolean) => void`、`label?: ReactNode`、`aria-label?: string`（无可见 label 时必填）、`disabled?`、`appearance?: "v321"`（唯一）; 可支持受控 only（首版不需要非受控/name 表单，若需要由 plan 定） | 可见轨道 46×28（跟随/紧凑变体 38×23）、圆 `24px`、选中轨道 `--ds-accent`、未选中轨道需边界识别时使用确认后的 `--ds-border-interactive`（候选 Q14，不能仅用原 `border-control` 1.2 倍）、thumb 内容色/深色 `--ds-bg-content`；命中区 46×44，行右侧留白规范 14px；与箭头间距 ≥8（实际 12） | 默认关闭；hover 轨道轻微加深/背景（状态对比度分别验证）；active 不移动布局；toggle 动画 `--ds-duration-toggle`；disabled token；loading N/A；error 不内置（由 Field 关联） | `role="switch"` + `aria-checked`；Enter/Space 切换（原生 button 或 Radix 等价）；命中区独立不触发整行点击；focus 环相对相邻背景 ≥3；触控 44；`aria-label`/关联 label；深色 token；长文案换行 | 新 `Switch.test.tsx`（role/aria-checked、点击/Space 切换、disabled 不触发、独立命中区、44px、深色、对比度/轨道边界确认状态、不冒泡触发父行） |
| `Checkbox`（DS-3b，扩展） | 现有原生 input props 去 `type`；新增 `appearance?: "legacy"\|"v321"`、`label?: ReactNode`（可选 wrapper）、`indeterminate?: boolean`（视觉效果/ref） | legacy size-4 保持；v321 可见 18–20px 圆角 6，命中/标签行 ≥44px，label 16/22 或 14/20，间距 10；需要控件边界识别时未选中边框按确认后的交互边界 token（Q14）；错误由 Field 关联 | checked/indeterminate/unchecked token；hover 边框强调；disabled token；loading N/A；focus-visible 2px focus ring（不要依赖默认 outline） | 原生 input checkbox；Space 切换；label 点击聚焦/切换；触控行 ≥44；`aria-label` 或 label；深色 token；长 label 换行；状态/边框对比度按分类 | 新 `Checkbox.test.tsx` + 现有 JobsDialog 测试 |
| `Radio` / `RadioGroup`（DS-3b，新增最小原语） | `RadioGroup`：`name: string`、`value: string`、`onValueChange?: (value: string) => void`、`disabled?`、`orientation?: "vertical"\|"horizontal"`、`children`；`Radio`：`value: string`、`label: ReactNode`、`disabled?`、`description?`; 类型从 props 推导，不引入新依赖 | 可见圆 18–20px、选中内点 `--ds-accent`、未选中边框按确认后的交互边界 token（Q14 候选，不能仅用低对比原 border-control）；行最小高 44/54、间距 10–12；label 16/22 450，说明 13/18 次文字 | hover 行/边框；active；disabled token；loading N/A；error 由 Field 关联；受控状态与原生键盘同步 | 原生 radio input 或同语义 button 组；`role="radiogroup"`、方向键切换、Space 选中、roving tab 或原生 radio 语义；label 点击；触控 ≥44；深色 token；换行；对比度分类 | 新 `Radio.test.tsx`（role/方向键/受控、disabled、label 点击、focus、44px、深色、对比度/边界确认状态） |
| `Select`（DS-3b，由 `FormSelect` 承担） | 现有 `FormSelectProps<Value extends string>`：`label`、`showLabel?`、`value`、`options: readonly {value,label}[]`、`onValueChange`、`placeholder?`、`disabled?`、`className?`；新增 `appearance?`、`invalid?`、`size?: "sm"\|"md"`、`aria-describedby?`、`id?`；不新增 `Select` 导出别名以免双入口，文档标注 FormSelect=Select；核实现有 Radix DropdownMenu 菜单语义与 ARIA select/listbox 能力差异（Q3） | legacy trigger 28px/圆角 8 保持；v321 trigger 最小高 46px、圆角 12、背景内容、需识别边界按确认后的交互边界 token（Q14）、文字 16/22、右图标 16、菜单项最小高 44（原 38 桌面按需）、圆角 10、选中 `--ds-bg-selected` + 品牌文字、菜单 padding 6、宽度跟随 trigger/可用空间；z 层遵循现有 200/350 约束；占位文字可读 | hover trigger 边框/背景；focus/open ring；disabled token；选中项图标/文本不只靠颜色；菜单打开不触发外部点击；loading N/A；invalid 边框 `--ds-danger` 仅辅助+文字 | 键盘：Enter/Space/ArrowDown 打开、Arrow Up/Down 移动、Home/End、Enter 选择、Esc 关闭并归还焦点、typeahead；触控项 ≥44；`aria-label`/label、`aria-expanded`、`aria-controls`、`aria-activedescendant` 由 Radix DropdownMenu 提供/验证（若语义能力缺口记录）；深色 token；菜单最大宽/高不溢出，移动可用 BottomSheet 替代在后续业务（组件本身弹出遵循 viewport） | 新 `FormSelect.test.tsx`（键盘全键位、选择回调、disabled、invalid/aria、选中视觉不只颜色、菜单宽高限制、焦点归还、深色、对比度/边界确认状态） + 现有 5 个管理弹窗测试 |
| `DropdownMenu` 家族（DS-3b，扩展） | 现有 `DropdownMenu*` 直接/转发 Radix 类型；新增 `appearance?: "legacy"\|"v321"` 经 Content 提供 Context 给 Item/RadioItem/Label/Separator，Content props `sideOffset`/`align` 保持；`DropdownMenuItem` 保留 `inset?` 并新增可选 `danger?`、`leading?`（如有需要）；`DropdownMenuLabel` 支持说明/分组标题样式 | legacy 外观不变；v321 Content 背景 `--ds-bg-content`、边框/分割线、圆角 15/10、padding 6、`--ds-shadow-float`，Item 最小高 38/44、padding 8/10、文字 14/20 主文字、hover/highlighted `--ds-bg-hover`/选中 `--ds-bg-selected`；图标 16；separator 1px divider | hover/highlight `--ds-bg-hover`；选中 radio item 勾选/品牌色/`--ds-bg-selected`；disabled 中性可读不可点击；loading N/A；error 不内置；open/close 动画按 radix/规范（reduced motion 关闭） | Radix 键盘：trigger Enter/Space/Arrow、菜单 Arrow/Home/End/typeahead、Enter 选择、Esc 关闭、焦点归还；触控项 ≥44 需在新 v321 变体或样式保证；`aria-haspopup`/`role=menu`/选中状态由 Radix；深色 token；Portal 继承 root 变量；长项可换行不横向溢出 | 新 `DropdownMenu.test.tsx`（键盘、选择、复选/单选、disabled、danger、焦点归还、Portal 主题继承、长项、移动/深色）；现有调用方测试 |
| `Tooltip` / `Hint`（DS-3b，扩展） | 现有 `HintProps {label:string; children:ReactElement; side?; className?}`；`TooltipProvider`/`Tooltip` 保持；新增 `appearance?: "legacy"\|"v321"`、`delayMs?`（默认沿用 Provider 250）可选；触发元素必须可聚焦 | legacy 保持硬编码旧色；v321 气泡背景 `--ds-bg-content`/深色反色按 token（可用 `--ds-action-primary` 反转：浅色深底浅字、深色浅底深字）、文字 12/18、padding 6/8、圆角 8、`--ds-shadow-float`、箭头颜色匹配、最大宽 240 可换行、`z` 遵守 Tooltip 层不遮挡审批/预览 | hover/focus 显示（桌面），pointer coarse/移动不依赖 Tooltip（图标按钮有 title/aria-label）；Esc 收起；disabled 触发元素不显示（由调用方处理）；loading N/A | Radix Tooltip 键盘可聚焦触发、`aria-describedby` 关联（Radix 提供）；不将关键信息只放 Tooltip；触控不由 Tooltip 提供操作；深色 token；位置不越出视口 | 新 `Hint.test.tsx`（hover/focus/Esc、aria、深色 token、最大宽换行、无悬停触屏不阻断）；现有 SessionUsageLine/ModelCapabilities 回归 |
| `Tabs`（DS-3b，扩展） | 现有 Radix Tabs 导出 + `TabsList`/`TabsTrigger`/`TabsContent`；新增 `appearance?: "legacy"\|"v321"`（Content/List 或 Context 传递）、`size?: "sm"\|"md"`；`TabsList` 保留动画 thumb 测量逻辑 | legacy 保持 h-6/11.5/旧底/旧动画；v321 列表背景 `--ds-bg-secondary`/圆角 10、padding 2、trigger 最小高 32（移动 44）、padding 8–12、文字 13/18 500、选中背景 `--ds-bg-selected`/品牌文字或内容背景 + border，按设计规范；图标 14；不保留旧弹性过冲或改为标准 ease（reduced motion 关闭） | hover 文本/背景；active/selected 由 `data-state=active` + `aria-selected`；disabled token（Radix disabled）；loading N/A；error N/A | Radix Tabs：ArrowLeft/Right（水平）、Home/End、Enter/Space 激活、roving tabIndex；触控 ≥44 移动；`aria-label` 于 TabsList 或调用方；面板 `role=tabpanel`/aria-labelledby；深色 token；窄容器横向滚动或溢出处理不撑破；无 ResizeObserver 回退可用 | 新 `Tabs.test.tsx`（键盘、激活、disabled、无 ResizeObserver、焦点、深色、选中非仅颜色）；现有 `ProjectResourceSidebar.test` |
| `Kbd`（DS-3b，扩展） | 现有 `{children: ReactNode; className?: string}` + 新增 `appearance?` | legacy 18px 高/10px/圆角 5；v321 高 20、min-w 20、圆角 6、背景次级、边框控制/分割、文字 11/16 500 次文字，字距适度 | 默认无交互（纯展示）；无 hover/active/disabled/loading/error；深色 token；不因平台组合键改变内容宽度策略（可换行/nowrap 由调用方） | 非交互 `kbd` 语义；装饰性键位；触控 N/A；可访问文本可读；深色 token | 新 `Kbd.test.tsx`（渲染/深色/外观）；旧调用回归 |
| `LoadingIndicator`（DS-3a，新增） | `LoadingIndicatorProps`：`size?: "sm"\|"md"\|"lg"`（12/16/20px）、`label?: string`（可见或 `aria-label`；无 label 时若纯装饰由调用方 `aria-hidden`）、`inline?: boolean`、`tone?: "accent"\|"current"\|"danger"`、`className?`；不自动发请求 | 默认 16px 圆环/旋转，`inline` 与文字 gap 8px、垂直居中；按钮内使用随按钮字号；不改变父布局尺寸；无外边距默认 | 旋转动画使用 `--ds-duration-*`/线性；`prefers-reduced-motion: reduce` 停转并以静态圆环/文字状态表示；无 hover/active/disabled/error；tone 用 token | `role="status"`/`aria-live="polite"`（有可见/隐藏 label 时），装饰实例 `aria-hidden="true"`；不抢焦点；深色 token；尺寸固定不抖动 | 新 `LoadingIndicator.test.tsx`（role/label、inline 对齐、reduced motion、深色、尺寸、aria-hidden 装饰模式） |

### 10.3 页面结构与分组组件

| 组件 / 交付 | Props 与类型 | Variants、尺寸与间距 | 状态与交互 | 键盘 / 触控 / 可访问 / 深色 / 响应式 | 测试方案 |
|---|---|---|---|---|---|
| `PageHeader`（DS-5a，新增） | `PageHeaderProps`：`title: ReactNode`、`level?: 1\|2\|3`（默认 1）、`variant?: "primary" \| "detail" \| "responsive"`、`back?: { label: string; onClick?: () => void; href?: string }`、`actions?: ReactNode`、`description?: ReactNode`、`className?`；不拥有路由/历史 | 依据 V3.2.1：primary 移动 32/38 600 左对齐 + 44px 返回行，桌面 ≥900 26/32 600 左对齐并隐藏返回；detail 移动紧凑导航 17/22 + 桌面 22/28 左返回；responsive 移动紧凑/桌面 26/32；与首组内容 24px，桌面内容左右 32 由页面容器负责；标题 `text-wrap:balance` | 默认只读展示；无 hover/active/disabled/loading/error；返回按钮 hover 背景 `--ds-bg-hover`、active、focus、触控 44；`back` 为可选真实动作/链接 | 返回为 button 或 link（有 href 用 a 语义），`aria-label` 含真实来源文案；标题唯一 h1/h2 由 level 控制；不重复正文标题；深色 token；容器查询/媒体 900 断点由 CSS 类处理，768 保持移动导航 | 新 `PageHeader.test.tsx`（移动/桌面类/900 断点逻辑可通过渲染 class 或浏览器测试、返回语义、标题层级、长标题换行、深色） |
| `CompactNavigation`（DS-5a，新增） | `CompactNavigationProps`：`title: ReactNode`、`back: { label: string; onClick?: () => void; href?: string }`、`actions?: ReactNode`、`className?` | 三列网格 `108px minmax(0,1fr) 108px`，高 52px，左右内边距 12/10；左返回 44px 命中区、图标 22；中标题 17/22 600 居中截断/换行按规则；右操作 44px；桌面页面由 `PageHeader` 切换，不单独用于桌面一级页 | 返回/操作按钮 hover/active/focus/disabled 由子组件；自身无 loading/error；标题太长中间省略或 `text-wrap:pretty` 不撑破网格 | 返回 button/a 语义、label 完整；右侧操作保持可访问名称；标题 `aria-label`/heading；触控 ≥44；深色 token；320 宽三列不挤压溢出 | 新 `CompactNavigation.test.tsx`（三列、返回语义、长标题、操作槽、44px、深色） |
| `SectionHeader`（DS-5a，新增） | `SectionHeaderProps`：`title: ReactNode`、`description?: ReactNode`、`action?: ReactNode`、`as?: "h2"\|"h3"`、`className?` | 分组标题 13/18 500 次文字、左缩进 4px、与分组列表间距 8px、组间由容器给 24px；可选右侧文字操作（最小高 44，文字 13/18）；标题/操作同一行可换行 | 链接受 action 子元素控制；默认无交互；无 loading/error；hover/focus 由 action 按钮承担 | 标题用 h 元素；描述/操作可访问；深色 token；窄屏标题与操作可折行不溢出 | 新 `SectionHeader.test.tsx`（层级、间距 class、长标题/操作换行、深色） |
| `GroupedList`（DS-5a，新增） | `GroupedListProps`：`children: ReactNode`、`className?`、`aria-label?`；通常作为 `ul`/`div`，提供 `as?: "ul"\|"div"`；不内置数据查询 | 背景 `--ds-bg-content`、圆角 18（`--ds-radius-group`）、无阴影、`overflow:hidden`、宽度 100%、可选 gap；内部行由 ListRow 管理分割线；不嵌套卡片 | 无自身交互；选中/hover 由 ListRow；loading/error 由外部 EmptyState/ErrorState/Skeleton 占位；不内置 Toast | 可选 list 语义；`aria-label` 供区域命名；深色 token；窄屏内容换行，不横向滚动；支持选中行圆角裁切 | 新 `GroupedList.test.tsx`（圆角/无阴影/token class、ul/div 语义、选中裁切、深色） |
| `ListRow`（DS-5a，新增） | `ListRowProps`：`leading?: ReactNode`（IconContainer/图标）、`title: ReactNode`、`subtitle?: ReactNode`、`meta?: ReactNode`、`trailing?: ReactNode`（状态/开关/箭头）、`selected?: boolean`、`disabled?: boolean`、`as?: "button"\|"a"\|"div"\|"li"` 或 `onClick?`/`href?`、`current?: boolean`、`className?`；不包含业务动作/确认逻辑 | 最小高单行 54 / 双行 68 / 多行自然增长；左右 padding 14（开关行右侧规范 14）；图标容器 30×30 与文字 gap 12；主文字 16/22 450 可换行不省略主标题；副文字 13/18 次文字；meta/trailing 右侧不重叠；列表分割线 1px `--ds-divider`，缩进带图标 58 / 纯文字 44，选中行及下一行隐藏；选中背景 `--ds-bg-selected`、hover `--ds-bg-hover`、selected 覆盖 hover、无左粗条/描边/阴影 | default/hover/active/focus 明确；`disabled` token 可读/不响应；`selected` 提供 `aria-current="true"`；loading 由调用方替换内容/骨架，不内置；error 由外部 ErrorState/FieldError；开关行与整行点击区分 | 交互时用 button/a 语义（不嵌交互元素套交互）；非交互 div/li 不加 tabIndex；键盘 Enter/Space（button 原生）或链接 Enter；触控整行 ≥54、开关独立 ≥44；主标题可换行无省略；图标装饰 `aria-hidden`；深色 token；响应式长内容增长 | 新 `ListRow.test.tsx`（选择/hover/focus 分离、aria-current、开关与行独立点击、多行换行、分割线 class、disabled、button/a/div 语义、深色） |
| `DetailRow`（DS-5a，新增） | `DetailRowProps`：`label: ReactNode`、`value: ReactNode`、`align?: "right"\|"left"`（默认右）、`className?`；通常放在 `<dl>` 内使用 `dt`/`dd`（组件提供 `as` 或 `DetailList` 辅助，plan 定稿） | 最小高 54、左右 16、label 次级文字 13/18（或 15/22 按场景）、value 主文字 450 右对齐、间距 8/16；无独立统计卡片；双列不拆卡片 | 默认只读；无 hover/active/disabled/loading/error；值为空可传 `—`；深色 token；长 label/value 可换行不重叠 | 语义 `dt/dd`（或 role）；长值 `overflow-wrap:anywhere`；触控 N/A；深色 token；窄屏可堆叠（label 上/value 下）或两端对齐不溢出 | 新 `DetailRow.test.tsx`（dt/dd 语义、右对齐、长值换行、空值、深色） |
| `IconContainer`（DS-5b，新增） | `IconContainerProps`：`children: ReactNode`（图标元素）、`tone?: "amber"\|"blue"\|"teal"\|"violet"\|"slate"\|"gray"`（低饱和浅底；旧映射色取自原型 `.tone-*`，实现前从原型 CSS 提取具体值，不猜）、`size?: "sm"\|"md"\|"lg"`（30/40/52）、`className?` | 默认 30×30、圆角 8（`--ds-radius-icon`）；大尺寸按 40/52 与对应圆角（12/16）按设计系统空态 52；图标 17/20/24；背景/图标色使用 tone token（深色对应暗底）；无阴影 | 纯展示；无交互/disabled/loading/error；装饰性容器不设 role | 图标 `aria-hidden`（若承载唯一语义由父级文本或 `aria-label`）；深色 token；不拉伸变形 | 新 `IconContainer.test.tsx`（尺寸/圆角/tone 浅深、aria-hidden、不渲染交互） |
| `StatusIndicator`（DS-5b，新增） | `StatusIndicatorProps`：`tone: "ok"\|"idle"\|"warn"\|"danger"\|"info"`、`label: ReactNode`、`icon?: ReactNode`、`dot?: boolean`（默认 none/allowed 按场景）、`className?`；不自动从业务状态推导 | 文字 13/18 450；可选 6px 圆点（ok 成功点）或 14px 图标；正常次级文字 + 成功点；warn/danger 使用对应文字/图标 + 可读原因，不叠加多个彩色点/胶囊；`idle` 中性可读 | 纯展示，不交互；无 hover/active/disabled/loading/error；状态不只靠颜色（label 必有可读文字或提供 `aria-label`）；同状态不重复表达 | 文本可读/可选 `role="status"` 由调用方；图标装饰 aria-hidden；深色 token；长文案可换行；不与已有说明重复堆叠 | 新 `StatusIndicator.test.tsx`（各 tone 文字+图标/点、非仅颜色、长文案换行、深色、不自动叠加） |
| `EmptyState`（DS-5b，新增 `@larness/ui`） | `EmptyStateProps`：`icon?: ReactNode`、`title: ReactNode`、`description?: ReactNode`、`action?: ReactNode`、`size?: "compact"\|"default"`、`className?` | 默认：52×52 中性图标容器（`--ds-bg-secondary`/次文字色，圆角 16）+ 标题一句 17/23 600 + 用途说明 13/20 次文字 max 300 + 单一操作（44px）间距 8；容器上下留白 52/24；无阴影/装饰渐变；compact 供弹窗/窄区域用（尺寸 40 等，plan 定稿） | 纯状态展示；action 内部可交互；无 hover/自身 disabled/loading/error；空态文案不能替代加载/错误态 | 图标装饰 aria-hidden；标题/说明可访问；操作按钮可访问与触控 ≥44；深色 token；窄屏换行居中，不横向溢出 | 新 `EmptyState.test.tsx`（结构、单一操作、长文案、深色、compact、A11y） |
| `ErrorState`（DS-5b，新增） | `ErrorStateProps`：`tone?: "danger"\|"warning"`、`title: ReactNode`、`description?: ReactNode`、`icon?: ReactNode`、`action?: ReactNode`、`banner?: boolean`（横幅 vs 区域块，第一版实现对象）、`className?` | 原型错误/警告横幅：14px 圆角、浅底 `--ds-danger-surface`/`--ds-warning-soft`、边框 danger-border（有则）、图标 17px + 标题 13.5/20 600 + 原因 13/19 次文字 `overflow-wrap:anywhere`；非横幅模式无强制底色时按认证/空态语言用正文/面板组合；不返回底层异常原文 | 纯状态展示；action 可交互；无自身 loading；重试/关闭由 action Toast 或按钮；不自动重试；错误与警告视觉有图标 + 文字不只靠颜色 | 图标装饰 aria-hidden；区域状态不抢焦点（除非表单首错由逻辑聚焦）；`role="alert"` 可按场景由调用方/组件决定避免与 Toast 重复播报；深色 token；长原因换行、窄屏不溢出 | 新 `ErrorState.test.tsx`（tone、banner/block、图标+文字、长原因、action、深色、无异常原文约束由调用方测试） |

### 10.4 弹层与反馈组件

| 组件 / 交付 | Props 与类型 | Variants、尺寸与间距 | 状态与交互 | 键盘 / 触控 / 可访问 / 深色 / 响应式 | 测试方案 |
|---|---|---|---|---|---|
| `Dialog` / `DialogContent` / `DialogTitle` / `DialogDescription` / `DialogClose` / `DialogTrigger`（DS-4，扩展现有） | 保留 Radix 类型；`DialogContent` 现有 props + 新增 `appearance?: "legacy" \| "v321"`（默认 legacy）、`size?: "sm" \| "md"`（v321 默认桌面 440，计划可支持 380/440/560 语义）、现有 `overlayClassName` 保留；`DialogTitle`/`Description` 可通过 Context/继承读取 appearance（或显式 prop，plan 定稿）；`ToastHost` 继续包裹 children | legacy 保持 z300/301、560 宽、圆角 16、p-5、旧遮罩/阴影；v321 遮罩 `--ds-scrim` + 2px 轻微 blur 可选、内容 `--ds-bg-content`、圆角 22（`--ds-radius-dialog`）、`--ds-shadow-float`、padding 18/20/22、标题 17/23 600、描述 13/19 次文字、最大高/滚动 `min(82vh,720px)`、移动不溢出不超出视口；嵌套层仍由调用方 `overlayClassName` 310/311 | 打开/关闭聚焦陷阱、初始焦点默认内容首个可聚焦元素、关闭按钮 44px；Esc/遮罩关闭由 Radix（`pending`/阻止时由调用方 preventDefault）；`disabled` 不适用（由触发与内容控制），loading 由内容/Confirm 处理；错误由内容内 FieldError/Toast；不自动关闭 | Radix Dialog：`role=dialog`/`aria-modal`/Title/Description；Tab 焦点循环、Esc、关闭后焦点归还；触控关闭 ≥44；Portal 继承 `:root` 主题；深色 token；窄屏全宽安全边距/可滚动，桌面居中；不叠加新浮层除非业务需要 | 新 `Dialog.v321.test.tsx`（焦点陷阱/归还、Esc/遮罩、ToastHost 在内容内、嵌套层级、Portal 主题、移动宽度、长内容滚动、深色）；旧弹窗测试与 `Toast.test` 零回归 |
| `ConfirmDialog` / `AlertDialog`（DS-4，扩展现有） | 现有 `ConfirmDialogProps` 全部保留；新增 `appearance?: "legacy" \| "v321"`（默认 legacy）、v321 使用 `role="alertdialog"`；**不新增单独 `AlertDialog` 导出**（AlertDialog 语义由该组件承担） | legacy 保持；v321 桌面宽 `min(380px, calc(100vw-40px))`、圆角 22、padding 22/22/18、标题 17/23 600、正文 13.5/20 次文字、`--ds-shadow-float`；按钮区桌面 `row-reverse`（DOM 确认在前/取消在最后，视觉取消左、确认右，与原型 CSS 一致），移动纵向全宽按原型 DOM 顺序（确认在上、取消在下），按钮最小高 42/44、圆角 14；危险主按钮 `--ds-danger` 底 + 深色可读 ink，取消 quiet；新增/统一 `--ds-danger` token 不改变旧 legacy 红 | 初始焦点取消按钮（破坏性默认安全）；pending 时阻止 Esc/外部关闭/重复确认，`aria-busy`/pending label；`confirmDisabled`；error 在弹窗内继续经 `ToastHost` 显示（不新增行内错误条）；danger 视觉、hover/active/focus | Radix Dialog（`role=alertdialog` 由 v321 设置）；Tab 焦点陷阱、Esc（非 pending）、焦点归还、关闭按钮/取消可访问；触控 44 移动；深色 token；长描述可滚动/换行；Portal 主题；嵌套层级由调用方覆盖不变 | 新 `ConfirmDialog.v321.test.tsx`（焦点初始取消、Tab 循环、Esc/遮罩 pending/非 pending、danger/quiet 颜色、移动纵向/桌面横排、长描述、ToastHost/error、嵌套 z 层级、深色）；现有 10 个调用方测试与 `ModelSettingsDialog` 嵌套层级回归 |
| `BottomSheet`（DS-4，新增） | `BottomSheetProps`：`open: boolean`、`onOpenChange?: (open: boolean) => void`、`title: ReactNode`、`description?: ReactNode`、`children: ReactNode`、`footer?: ReactNode`、`closeLabel?: string`（默认“关闭”）、`initialFocusRef?`/`onOpenAutoFocus?`（可选）、`className?`、`contentClassName?`；基于 Radix Dialog Root/Portal/Overlay/Content（不新建焦点陷阱） | 移动 `<768px`：贴底、宽 100%、`max-width:520px`（与原型 `.bottom-sheet` 一致；窄屏满宽）、`max-height:86%`、顶部圆角 26（`--ds-radius-sheet-mobile`，底部直角）、padding `8px 16px calc(var(--ds-safe-bottom) + 16px)`、grabber `36×4px`/圆角 999/背景 `--ds-border-strong`/`margin:0 auto 10px`（装饰 `aria-hidden`）、head 最小高 40/下间距 4、标题 17/22 600 `-0.015em`、关闭按钮 44×44、desc padding `2px 4px 14px` 14/21、sub 13/19；桌面 `≥768px`：居中 440px、圆角 22、`--ds-shadow-float`、padding `18px 20px 20px`、head 最小高 32/下间距 8、标题 17/23、无 grabber、`max-height:min(82vh,720px)`；遮罩 `--ds-scrim`；内容超出可滚动 | open 动画 `--ds-duration-sheet`/280ms（reduced motion 关闭）、Esc/遮罩关闭（onOpenChange false）、关闭按钮；加载/错误由内容/footer 负责；不支持多层叠放（打开前由业务关闭当前层，组件不自动叠多层） | Radix Dialog：role dialog、aria-modal、Title/Description 关联、初始焦点默认关闭按钮或首个可聚焦项（可通过 `onOpenAutoFocus` 覆盖）、Tab 陷阱、Esc、焦点归还；关闭 44px；触控内容滚动；Portal 继承 root；深色 token；响应式切换底部/居中不重建状态 | 新 `BottomSheet.test.tsx`（移动/桌面几何 class、grabber 仅移动显示、焦点陷阱/归还、Esc/遮罩、关闭按钮 label、长内容滚动、安全区公式、深色、Portal 主题） |
| `Toast` / `ErrorMessage`（DS-4，扩展现有） | 现有 `ToastProps`：`message: string \| null`、`tone?: "success"\|"info"\|"error"`、`durationMs?`、`retry?: {label; run}`、`onDismiss?`；`ErrorMessage` 保持 error 别名；新增 `appearance?: "legacy" \| "v321"`（默认 legacy），`ErrorMessageProps` 透传 appearance；不新增第二套消息组件/API | legacy 保持现有 28px 操作按钮与旧外观；v321 保留正式统一 Toast 的卡片/图标/retry/关闭结构（design-freeze 明确统一为 `@larness/ui` 顶部浮动、不占布局，不改为原型模拟的不可操作深色胶囊），颜色/边框/阴影/文字/圆角迁移到 `--ds-*` token（如错误边框 `--ds-danger` 软色、内容 `--ds-bg-content`、阴影 `--ds-shadow-float`）；操作按钮/关闭在移动命中区 ≥44（可见可紧凑，命中扩展）；位置保持 `TOAST_LAYER_CLASS` 位于 48px 顶栏下 `top-14`、`z-[360]`，弹窗内经 `ToastHost`；长文案 max-width 换行 | success/info 默认 3200ms 自动消失，error 默认保持；新消息替换旧消息并重置计时/关闭；hover/active/focus 在 retry/关闭按钮上；disabled 不适用（按钮可禁用由调用方状态）；无 error 状态（tone 自身选择图标/颜色/role），不抢焦点、不堆叠；不把秘密/异常原文放入 message（调用方约束） | role=status（success/info，aria-live polite）/role=alert（error，assertive）；retry/关闭可 Tab 到达且标签明确（“关闭错误消息”）；触控 ≥44；Portal 主题继承 root、dialog 内 ToastHost 不被 aria-hidden/焦点陷阱遮挡；长文案 `overflow-wrap:anywhere`；深色 token | 现有 `Toast.test.tsx` 全部保留（层节点/位置/自动消失/持久错误/retry/隐藏/dialog host/堆叠/热修复）；新增 v321 外观测试（token、移动 44px 操作、长文案、深浅色、不新建层） |
| `FieldError`（DS-3a，见 §10.2 Field） | 见 Field 行；不另起第二个错误组件；配对码错误等字段级校验就地显示，不用 Toast | 见 §10.2；颜色 `--ds-danger`、字体 12.5/18、位置紧贴控件下方 | 显示/隐藏由 message prop 控制；无 hover/active/disabled/loading；与 invalid/aria-describedby 联动；修正后立即清除；不阻塞 alert | 作为关联描述被读屏在字段处播报；避免与 Toast 重复打断（字段错误不弹 Toast）；深色 token；窄屏可换行 | 新 `Field.test.tsx` 覆盖；Auth 配对码错误测试断言 text 与 aria |

## 11. 登录注册与认证状态映射

> 本节覆盖正式业务存在的全部状态（含原型未展示的状态）。现有 `AuthScreen` 的 `Stage = idle|creating|waiting|code|enrollment|error`、`data-stage`/`data-auth-stage`/`data-request-id`、`#pair-code`、`localStorage/sessionStorage` 行为与错误映射必须保留。原型缺失状态全部在 V3.2.1 Auth 居中壳内用既有 token/组件派生，不新建视觉风格。

| 编号 | 状态（与用户清单对应） | 正式触发 / 条件（现有代码或契约） | 现有入口 | 新视觉页面 / 组件要点 | 用户操作 / 失败与权限路径 | 自动化断言 / 视觉证据 |
|---|---|---|---|---|---|---|
| S-01 | **已登录** | `useSession` 返回有效 `SessionData`（Cookie 有效、来源匹配）；**后台 session/bootstrap 刷新暂时性网络错误或临时 5xx 不等同于认证失效**，保留既有工作区生命周期与内存状态（详见 §11.1） | `HomeRoute.tsx` → `WorkspaceHome` → `AppShell` | 不显示认证页；直接既有 WorkspaceHome；阶段 1 不改工作区视觉；后台临时失败不卸载 WorkspaceHome/不丢草稿/附件/文件编辑/终端/预览/订阅；临时连接反馈具体 UI 待确认 Q7/Q15；明确 401/撤销/来源禁用立即走 §12 安全失效 | 已登录访问 `/`、`/login`、`/pair` 均进入工作区；登出到既有流程；不提前/重复请求认证；不把缓存 data 当授权绕过；网络恢复重新确认 session/bootstrap；不自动重放写操作 | `AppShell.baseline.test`、`auth.test`（旧路由有效会话）、`e2e-auth/auth.spec` 登录后进入、M4 旧工作区基线；新增连续性测试见 §14 |
| S-02 | **未登录** | bootstrap 成功且无访问提示；`/api/auth/session` 返回明确 `UNAUTHENTICATED`（useSession 归 null，**区别于首次网络/5xx 失败 S-21**） | `HomeRoute` → `AuthScreen`，初始 `idle` | V3.2.1 Auth 居中壳（`min-h-dvh` 页面背景 + Logo 64 + 标题 + `window.location.host` 域名含端口 + 操作/帮助）；按 S-03/S-04 决定主操作；不显示旧卡片 | 不自动请求 options/pairing；不挂载工作区/WS；点击主/次显式操作才进入对应流程 | `auth.test` 初始不自动申请；`startup.spec` 启动层退出后可见认证主按钮；M1/M2 截图 |
| S-03 | **当前来源无有效凭据** | 以**最新** `/api/bootstrap` 为准：`initialized=true` 且 `pairingEnabled` 或 `passkeyEnabled` 可用；`hasCredentials=false`（`passkeyEnabled=false`，或 `originMatches=false`，或 `passkeyRegistered=false`）；候选/停用来源由 §11.2 独立处理 | `AuthScreen` `idle` 分支 `!hasCredentials` | 主操作“注册 Passkey”（52px 石墨主按钮），标题“注册 Passkey”，说明区分候选/首次；无登录主按钮、无空状态假登录；若同 RP 仍有其他有效凭据则 `passkeyRegistered=true` 应进入 S-04 而非此状态（P1-04） | 只有用户点击才 `POST /api/pairing/requests`；不自动创建；不展示其他 RP/来源凭据信息/数量 | `auth.test` 空 RP/候选/撤销后主操作；`e2e-auth/auth.spec` 空 RP；§11.2 真实双来源矩阵；M2 R1/R2 |
| S-04 | **当前来源已有 Passkey** | 最新 bootstrap `passkeyEnabled=true` 且 `window.location.origin === passkeyOrigin` 且 `passkeyRegistered=true`（当前 RP 存在≥1 有效凭据；不代表仅当前设备）；`support` 可用 | `AuthScreen` `idle` 分支 `hasCredentials` | L1：标题“欢迎使用 Larness”，域名副标题，首屏无说明小字；主按钮“使用 Passkey 登录”（52px）；次按钮“注册 Passkey”（46px 品牌文字）；帮助“无法登录？”展开包含 Face ID/指纹/PIN 与换设备说明；不显示其他设备/凭据数量 | 点击登录才请求 options + `startAuthentication` + verify；不自动 options；注册仅用户显式点击次按钮；取消/失败不自动注册；源 A 已登录访问源 B 按 B 最新 bootstrap/session 决定，不沿用 A 权限 | `auth.test` 登录主操作/取消不注册、no-match、challenge 失败；`startup.spec`；§11.2 双来源矩阵；M1 L1 + 焦点/键盘 |
| S-05 | **首次注册** | 当前来源已启用（最新 bootstrap `passkeyEnabled=true`）、当前 RP 无有效凭据（`passkeyRegistered=false`）、`pairingEnabled=true`、非候选域名；`idle` | `AuthScreen` `idle` `pairingEnabled` 分支（`candidate=false`） | R1：标题“注册 Passkey”，简短提示“注册需要在本机批准。”；单主按钮 52px；帮助入口“如何注册？”展开为有序步骤说明本机批准、配对码、创建 Passkey 与设备使用（不暴露内部 RP/Origin/Challenge/Enrollment 术语）；候选域名 R2 提示“此域名需要在本机确认。” | 显式点击后 `creating` → `waiting`；不自动申请；申请失败回 `idle` + 错误 Toast；不显示登录主操作；不同来源/RP 各自按最新 bootstrap 判断 | `auth.test` 空 RP 主操作/刷新不申请；组件/视觉 R1；`e2e-auth/auth.spec` 流程；§11.2 真实双来源矩阵 |
| S-06 | **显式申请注册** | `hasCredentials=true` 且在 `idle` 点击次按钮“注册 Passkey”，或 S-03/S-05/S-07 主按钮点击；进入 `creating` | `requestRegistration()` 既有逻辑 | 点击后主/当前按钮切换 disabled 文案“正在创建申请…”+ LoadingIndicator，保持 52px 高度；顶部/次位置不再出现可重复点击入口；成功后进入 R4 | 一次点击一次请求（`actionLock` 防重）；失败 Toast error（持久/可重试/关闭）+ 回到 idle；不自动重试/自动申请 | `auth.test` 双击只创建 1 次、失败可重试；新增请求失败视觉测试；M2 R3 |
| S-07 | **等待本机批准** | `stage=waiting` 且 `request != null`（创建成功或刷新恢复有效 sessionStorage 申请）；短编号只用于核对、不是凭据；有效期 `request.expiresAt` | `AuthScreen` `waiting` + 2s 轮询 `GET /api/pairing/requests/:id`（`x-pairing-token`） | R4：标题“等待本机批准”；一句可执行指引“请在本机 TUI 中批准此次申请。”；短编号 label“短编号”+ 合成 mono 大号 `123456`（不截断、居中）；有效期文案；不使用卡片，保持居中层级；有凭据显示次按钮“返回登录”（可选） | 轮询 `approved` → `code`；`enrollment_pending` → `enrollment`；`denied`/`expired` → `error` 并清除申请；`redeemed` → 提示已完成并 refresh；`NOT_FOUND` → error；`RATE_LIMITED` → 错误 Toast；刷新不重复创建；不得把短编号/pollToken 当凭据展示在 URL/日志 | `auth.test` 等待/刷新恢复/过期拒绝/TUI 语义不自动；M2 R4 320 窄屏与深色；E2E 等待 `[data-request-id][data-stage='waiting']` |
| S-08 | **输入配对码** | 轮询返回 `approved` → `stage=code`；`request != null` | `AuthScreen` `code` 表单；`redeem()` 调 `POST /api/pairing/redeem` | R5：标题“输入配对码”；必要说明“请输入本机显示的配对码。”；label“配对码”（`htmlFor="pair-code"`）；输入 52px、圆角 12、mono 20/28、大写转换、`autoComplete="one-time-code"`、placeholder `XXXXX-XXXXX`；主按钮“兑换配对码”52px（空/忙禁用）；不提前解释兑换后的后续流程 | 提交时携带 `pollToken` 与 `requestId`；错误 `CODE_INVALID` → 就地 FieldError；`RATE_LIMITED` → Toast；`PAIRING_DENIED/EXPIRED/NOT_FOUND/ENROLLMENT_EXPIRED` → error 并清申请；成功进入 `enrollment`（`enrollmentExpiresAt`） | `auth.test` 错误/正确兑换/过期；组件键盘/输入单独测试；M2 R5 + R9 焦点顺序 |
| S-09 | **配对码错误** | `redeem` 返回 `CODE_INVALID`（`details.attemptsLeft` 可选） | `registrationError()` 既有文案：有次数时“配对码不正确，剩余 N 次尝试”，否则“配对码不正确” | R6：错误显示在输入下方 `FieldError`（`--ds-danger`，12.5/18，距输入 6px），输入边框 danger、`aria-invalid=true`、`aria-describedby` 指向错误；不改变表单宽度/按钮位置；保留已输入内容与可编辑 | 用户修改后再次提交；`actionLock` 防重；错误清晰可读且读屏可关联；**不使用 Toast 代替字段错误**（若同时有全局限制则 Toast 仅用于 RATE_LIMITED） | `auth.test` 断言“配对码不正确，剩余 4 次尝试”仍可见且输入保留；新增 aria-invalid/describedby/不跳动断言；M2 R6 |
| S-10 | **配对码过期** | `redeem` 返回 `PAIRING_EXPIRED`/`ENROLLMENT_EXPIRED`/`NOT_FOUND`，或轮询 `expired`；错误映射到既有文案（如“注册申请或配对码已过期，请重新申请。”/“注册窗口已过期或来源已变化，请重新申请。”） | `AuthScreen` 转 `error` 并清除 stored request | R8：标题“注册未完成”；错误说明用帮助面板同款结构化区域（白底圆角 16 阴影 soft，错误图标/强调 `--ds-danger`，正文 13.5/21 次文字，可换行）；主按钮“重新申请”52px；有凭据时次按钮“返回登录”46px | 旧申请/码不可逆恢复，不自动重新申请；用户显式点击“重新申请”才发新请求；返回登录清本地申请并回 idle；不暴露原始错误/Cookie/Token | `auth.test` 拒绝/过期/兑换过期显式重新申请与返回登录；E2E 真实过期/撤销场景在 DS-8 记录未自动化边界；M2 R8/R9 |
| S-11 | **注册被拒绝** | 轮询 `status=denied` 或 `redeem` 返回 `PAIRING_DENIED` | `AuthScreen` 设置“本机已拒绝该注册申请，可重新申请。”并 `stage=error` | R8 同结构，说明文案为拒绝原因；主“重新申请”；有凭据“返回登录”；无登录自动回退 | 不自动重试/申请；用户显式重新申请或返回登录；不显示其他来源/设备信息 | `auth.test` 拒绝/过期分支；视觉 R8 合成拒绝状态；E2E TUI deny 可扩展验收记录 |
| S-12 | **Passkey 创建中** | `stage=enrollment`，已加载 `registration`（options）且用户点击“创建 Passkey”，`startRegistration`/verify 进行中；或 options 加载中 `registration===null` | `loadRegistrationOptions()`/`createPasskey()` + `actionLock` | R7：标题“创建 Passkey”，移除“创建 Passkey 后才能进入工作台”等重复解释；有有效期时仅展示“有效期至 …”，恢复窗口时仅展示“已恢复同一注册申请的注册窗口。”；按钮状态“正在准备…”（options 加载/disabled）→“创建 Passkey”→“正在创建…”禁用 + LoadingIndicator；保持 52px | options 失败（非 `ENROLLMENT_EXPIRED`/`ORIGIN_INVALID`）用错误 Toast + 重试重新加载，按钮可重试；`ENROLLMENT_EXPIRED`/`ORIGIN_INVALID` → error 清申请；`CHALLENGE_EXPIRED`/`PASSKEY_REGISTRATION_FAILED` → 错误 Toast + 重试重新取 options，`registration=null`；双击仅一次；成功才清状态 refreshSession 进入工作区 | `auth.test` 显式注册/双击保护/verify 调用；新增 options loading/创建中/失败重试视觉与组件断言；M2 R7 |
| S-13 | **Passkey 登录中** | `hasCredentials` 且 `idle`，点击“使用 Passkey 登录”，请求 options/`startAuthentication`/verify 进行中 | `login()` + `actionLock` + `busy` | L2：主按钮 disabled 文案“正在验证…”+ LoadingIndicator；次按钮/帮助禁用或不可重复触发（按现有 `disabled={busy}` 语义）；布局不变；取消/失败后回 L1/L3 | options 失败/verify 失败/取消都恢复按钮可点击，Toast error（持久/可重试/关闭），下一次重试重新请求新 challenge；不自动注册；不重复并发登录 | `auth.test` challenge 失败后重试新 challenge、取消不注册；新增 loading 期间双击与布局稳定断言；M2 L2 |
| S-14 | **用户主动取消认证** | 登录：`startAuthentication` 抛 `DOMException.name="NotAllowedError"`；注册：`startRegistration` 抛同名异常 | `loginError` → “已取消 Passkey 登录，可重试或使用「注册 Passkey」主动申请。”；`registrationError` → “已取消创建 Passkey，可重试。” | L3/R7/R8 错误 Toast（error 持久，提供重试）或保持当前阶段原地提示；不把取消当作拒绝/成功；不自动进入注册 | 登录取消保持 `idle` 主登录可用、次注册仍显式；注册取消可重试（当前实现回到 enrollment/可重试，需确保 options/registration 状态可重试，不重新自动申请）；不产生新的 pairing request | `auth.test` 登录取消不注册；新增注册取消测试（可重试且不新增请求）；视觉 L3/R7 取消文案 |
| S-15 | **登录失败与重试** | 登录 options/verify 错误：`CHALLENGE_EXPIRED`→“登录挑战已过期，请再次点击登录”；`PASSKEY_AUTH_FAILED`→统一无可用 Passkey 指引；`WEBAUTHN_NOT_CONFIGURED`/`ORIGIN_INVALID`→来源不能使用 Passkey；其他→`operationError(error,"登录失败，请重试。")`；网络/取消类似 | `loginError()`/`login()` catch 设置带 `retry` 的 error Toast | L3：错误 Toast（error tone、保持到关闭/重试、retry 按钮“重试”调用 `login()` 新 challenge、关闭清 notice、不抢焦点）；按钮恢复可用；错误文案长时在 320 换行；不暴露底层异常原文 | 可重试、可关闭、可改点“注册 Passkey”显式进入注册；每次重试新 options/challenge；失败不转换注册、不清 CSRF/不挂载工作区；同一时刻单请求 | `auth.test` no-match 重试新 challenge、challenge 失败可用、不自动注册；新增 Toast retry 调用与关闭后按钮恢复断言；M2 L3 |
| S-16 | **凭据不存在** | 用户密码管理器无匹配/选错凭据导致 `PASSKEY_AUTH_FAILED`（服务端统一错误不泄漏 credential 是否存在/撤销/签名原因） | `loginError` 的 `PASSKEY_AUTH_FAILED` 文案：“登录失败：没有找到可用 Passkey。可在密码管理器中选用已有凭据，或在系统支持时选择「使用其他设备」；也可以重试，或使用「注册 Passkey」主动申请。” | L3 错误 Toast + retry；主登录按钮可用；次“注册 Passkey”仍显式存在；不显示“凭据不存在”诊断细节或其他 RP 提示 | 重试/显式注册两路径；不自动注册；不得泄露是否存在其他 RP/已撤销凭据；文案保持统一安全表述 | `auth.test` no-match guidance 包含密码管理器/使用其他设备/显式注册且 pairing requests=0；视觉 L3 长文案 320 换行 |
| S-17 | **浏览器不支持 WebAuthn** | `browserSupportsWebAuthn()` 返回 false（`support=false`），初始 `idle` | `AuthScreen` `!support` 分支；不显示注册入口、不发起 pairing | L4：标题“无法使用 Passkey”，两段说明“当前浏览器不支持 WebAuthn / Passkey，无法登录或注册。”“请更换支持 Passkey 的浏览器或系统密码管理器后再访问本机工作空间。”；无主操作/无注册/无帮助或帮助不可操作；仍使用 Auth 壳居中留白 | 不调用 options/verify/pairing；不显示登录按钮；不能绕过为其他认证方式；`showRegisterEntry` 为 false；`showReturnLogin` 由 hasCredentials/stage 控制（idle 不显示） | `auth.test` WebAuthn 不支持不创建请求且无注册按钮；视觉 L4；M1/M2 全视口 |
| S-18 | **当前访问来源不允许** | `accessNoticeFor` 返回 `lan-http` 或 `https-disabled`（已初始化、非回环 HTTP LAN、HTTPS 但未启用/停用来源等）；AuthScreen fallback 若 `pairingEnabled=false` 显示“当前来源不可用”但通常已被 AccessNotice 拦截 | `AccessNotice.tsx` / `HomeRoute` 提前返回；`AuthScreen` 兜底 | A3/A4：Auth 壳居中异常页；标题“需要 HTTPS 域名”/“当前域名不可用”；正文说明不提供配对/登录/工作区访问、联系本机 TUI；A4 不显示其他来源信息；无登录按钮/无自动跳转 | 分类命中时不查询 session、不请求 pairing/webauthn、不挂载工作区；AuthScreen fallback 提示在本机 TUI 核对来源；不暴露域名启用细节/其他来源 | `auth.test` access notice 4 类分类与仅提示；`AppShell.baseline` A8；视觉 A3/A4；真实 Server 来源测试（151/152 已有契约）不改 |
| S-19 | **HTTPS 环境不满足** | 入口为 `http:`（非 localhost 且可能局域网）：`accessNoticeFor` → `lan-http`；或在注册 API 返回 `HTTPS_REQUIRED` 时 `registrationError` →“当前连接不是 HTTPS；请通过已部署的 HTTPS 域名访问，本机请使用 localhost” | AccessNotice（入口层拦截）或 AuthScreen 错误映射 | A3（lan-http）单独视觉；HTTPS_REQUIRED 错误 Toast 文案（若在可请求阶段出现，显示真实 HTTP 协议说明，不伪装有 HTTPS）；localhost 本机合法路径保持正常 | 入口层分类时不发起任何认证请求；若运行中来源变化/服务端返回 `HTTPS_REQUIRED`，显示错误并保持安全（不降级绕过）；不把 `http://` 远程访问渲染成登录表单 | `auth.test` accessNoticeFor LAN HTTP 分类与仅提示；`registrationError` 单元测试（已有映射保留）；M2 A3 |
| S-20 | **实例未初始化** | `bootstrap.initialized=false`（通常 `auth` 三项 false） | `accessNoticeFor` 最先返回 `uninitialized` → `AccessNotice` | A1：标题“工作空间尚未初始化”；正文“请先在本机运行 pnpm run tui 完成初始化。”；无登录/注册/自动跳转；Logo/标题/正文沿用 Auth 壳；命令提示可用 mono 但可换行 | 不查询 session、不请求 pairing/webauthn、不挂载工作区/WS；提示仅指向本机 TUI 初始化（不是 Web 创建管理员）；错误不暴露数据目录/版本/路径 | `auth.test` access notice 分类与仅提示；`AppShell.baseline A8`；视觉 A1；`startup.spec` 启动层与错误页不冲突 |
| S-21 | **服务端不可用（首次/无可用已认证状态）** | **仅限**首次 `/api/bootstrap` 网络/5xx 失败（`bootstrap.data` 不存在），或首次 `/api/auth/session` 非 `UNAUTHENTICATED` 网络/5xx 失败且不存在可用已认证会话状态（`session.data===undefined` 且非 pending）；**不包含**已登录后台刷新暂时性失败（§11.1）；当前 `HomeRoute` 对后台 bootstrap `isError` 有卸载工作区风险、首次 session 失败会落入 AuthScreen，阶段 1 拟按 Q7 修正（待确认） | `AuthErrorState`（`AuthFrame.tsx`）当前传入 `bootstrap.error.message`；新规格使用稳定安全文案 + `onRetry`（Q8 待确认）；`HomeRoute` 区分首次/背景失败 | S1：标题“无法连接本机服务”；正文安全稳定说明“请确认 Larness 正在运行。”，不与“重试”按钮重复；不直接暴露 `error.message`/堆栈/内部 URL/路径；主按钮“重试”52px 重试对应 bootstrap/session；无登录/注册表、不挂载工作区 | 失败关闭：不显示假认证操作、不请求业务/WS；重试成功按真实结果进入 S-01/S-02/S-18/S-20 等（session 成功且 SessionData→工作区；明确 UNAUTHENTICATED→登录页）；重试失败保持错误页；已登录后台临时失败不作为本状态卸载工作区 | `e2e-auth/startup.spec.ts` bootstrap retry 标题/按钮；新增 AuthErrorState/首次 session 失败组件测试（安全文案/不渲染异常原文/重试调用/不挂工作区/长文案 320）；视觉 S1 仅首次/无状态场景；§14 连续性测试 |
| S-22 | **当前认证会话失效** | 已登录后**明确** `UNAUTHENTICATED`/401 或明确来源访问失效（`ORIGIN_INVALID`/`HTTPS_REQUIRED` 403）；`larness:unauthenticated` 事件（业务请求/WS 认证关闭/会话发起）或 `/api/auth/session` 返回 `UNAUTHENTICATED` 归 null；会话过期/正式失效；来源禁用/权限失效按既有安全契约处理；**不把后台临时网络/5xx、普通 Passkey 登录失败、挑战/配对码错误或普通 403 权限/CSRF 错误当本状态**（§11.1） | `useUnauthorizedRedirect`/`useSession`/`HomeRoute` 条件渲染；`useSessionMonitor` 随 WorkspaceHome 卸载关闭并在 1008 认证关闭时上报明确失效；`apiFetch` 仅对受保护业务接口的明确 `UNAUTHENTICATED` 401 或来源访问 403 事件（排除 `/api/auth/*`、`/api/pairing/*`、`/api/webauthn/*`）dispatch 事件；明确失效立即清 CSRF、移除私有查询缓存、重置 session/bootstrap 并只重验一次；代次校验忽略迟到旧结果 | 不依赖后续重查成功即卸载私有工作区/清理监听/私有查询；不显示旧缓存内容；后续查询网络失败显示安全错误页+重试；仅服务端重新确认有效会话后恢复工作区；重复事件不重复请求/循环；按最新 bootstrap 回到 S-04/L1、S-03/R1、A4、R2 等；错误不清除主题/偏好键；无新增历史记录/自动申请；`AuthScreen` 不凭旧缓存误判入口 | 监听与私有查询释放，未授权不挂载工作区/WS；不自动 options/pairing；不重放写操作；迟到旧会话结果不能恢复失效状态；会话 Cookie 清理由服务端/既有 API 行为保持；不展示旧数据/秘密；明确认证失效优先于连续性 | `AppShell.baseline` A7 未授权广播卸载/清理；`auth-continuity` 显式失效/网络失败/迟到结果/去重/认证流程隔离/WS 认证关闭回归；`auth.test` 撤销状态；真实 E2E 登出/撤销；§11.1 连续性测试；视觉从 S-01 返回对应 L1/R1/A4 的状态验证 |
| S-23 | **凭据撤销（P1-04 修正）** | TUI 通过 IPC `devices.revoke` 撤销当前设备/凭据，关联会话/WS/HMR 失效；**当前会话失效 ≠ 当前 RP 无有效凭据**：`bootstrap.passkeyRegistered` 按当前 RP 全部活跃凭据集合计算；同 RP 可能有其他设备/凭据。最新服务端状态：①当前凭据已撤销，当前会话失效，但同 RP 仍有其他有效凭据 → 回 L1“使用 Passkey 登录”主操作；②当前 RP 已无有效凭据 → 回 R1“注册 Passkey”主操作；③当前来源已禁用 → A4 访问限制；④当前来源为候选域名 → R2 候选注册流程；⑤最新认证状态尚未确定 → 遵循启动/安全检查不提前显示错误入口 | 服务端既有撤销 + `useAuth`/`useSession` 重新查询；最新 `bootstrap.passkeyRegistered`/`passkeyEnabled`/session 结果决定入口；`HomeRoute` → `AccessNotice`/`AuthScreen`；当前有/无有效 session 分开判定 | 旧会话立即不可用、卸载工作区、不显示旧数据；按上述最新状态显示 L1 或 R1/A4/R2；UI 不自行推测当前 RP 凭据数量、不显示其他设备的凭据详情/内部撤销原因、不泄露其他来源/RP 注册状态；不显示“凭据已撤销”之外的敏感细节 | 不保留私有视图、不显示旧会话数据；旧 cookie 失效；需用户显式点击“注册 Passkey”或登录；“不自动申请注册/不自动创建新凭据”；不把一个凭据失效当整个 RP 全部失效；撤销后刷新/撤销发生在已登录工作区/撤销+来源停用均按最新服务端结果处理；其他有效来源/实例行为不改 | `auth.test` 最新 bootstrap 分别覆盖同 RP 仍有其他有效凭据→L1 与最后一枚→R1（当前旧测试仅覆盖最后一枚，需新增多凭据组合）；`e2e-auth/auth.spec` 保留最后凭据撤销→R1 断言并扩展多凭据/撤销后刷新/停用矩阵（DS-7/8）；`AppShell.baseline A7`；视觉 L1/R1/A4/R2；§11.3 矩阵与 §14 测试计划 |
| S-24 | **不同 RP 的认证与注册边界** | 正式契约与实现已核对：Origin = 协议+主机+端口；Host = Host 头部（含端口）；Hostname = 主机名；RP ID = 当前入口 hostname（localhost 或外部 HTTPS 域名，不提升父域、不含端口）；`passkeyEnabled/passkeyRegistered` 按当前入口/RP 计算（注册凭据集合按 RP）；候选域名仅 `pairingEnabled=true`、`passkeyEnabled=false`；已启用新来源无当前 RP 凭据时首次注册；**同一 hostname 不同端口是不同 Origin、需独立来源批准，RP ID 同为 hostname；会话绑定完整 Origin；不得擅自推断不同端口一定不同凭据或同一 hostname 不同来源一定共享会话**，实际按契约/真实测试验证；跨实例/RP 凭据拒绝 | `AuthScreen` 顶部 `originMatches`/`hasCredentials`/`candidate`；`useAuth` 查询当前入口；服务端 WebAuthn 校验/`bootstrap.ts` `listActiveCredentialsByRpId`/`sessions.ts` origin 校验不变 | 页面域名副标题显示当前浏览器来源 `window.location.host`（含非默认端口，IPv6 方括号安全表达；不请求服务器主机名接口、不显示其他来源名称/配置）；候选域名显示 R2 注册说明；有凭据但当前 RP 不同则显示 R1 而非 L1；不在 UI 暗示其他 RP/实例有/无凭据；展示字符串不用于权限判定 | 登录失败统一 `PASSKEY_AUTH_FAILED`，不泄露 credential 是否存在/归属其他 RP/撤销/签名原因；不跨域名共享 storage/cookie/会话；不自动把登录失败转注册；不把旧 RP 凭据迁移/回填；重试/显式注册与 S-15/S-16 一致；来源变化后按最新 bootstrap 判断；未授权不挂工作区 | `auth.test` 候选域名注册-only、origin mismatch 不显示登录、no-match 不泄露；服务端 151/152 契约测试与 `e2e-auth/auth.spec` 仍通过；**§11.2 双来源矩阵，DS-8 需 L3+L4 真实 Server+来源边界+虚拟认证器证据**；视觉 R1/R2/L3 |
| S-25 | **启动/初始化检查中 / 最新认证状态未确定** | `bootstrap.isPending` 为真（初始加载）或 session 查询 pending；`index.html` Startup 层覆盖 `#root:empty`；撤销/来源变化后最新 bootstrap/session 尚未确定的过渡也遵循启动/安全检查，**不凭旧缓存提前显示错误/过时认证入口** | `main.tsx`/`startup.ts` + `HomeRoute` 返回 null/加载边界；`startup.spec`；`AuthScreen` 不在状态未定时凭旧 props 推断其他来源/凭据 | 不显示未决定状态的登录表单/假骨架/错误入口；启动层 `LARNESS` 字样与既有 `data-theme`/reduced-motion 行为保持；启动层退出时平滑进入 S-02/S-21（首次）或最新认证入口（失效后） | 不提前创建请求/连接；`startup.spec` 中 scripts/bootstrap/session gate 顺序保持（先 bootstrap 后 session）；主题暗色/系统遵守；明确 UNAUTHENTICATED 清理优先 | `e2e-auth/startup.spec.ts` 首项与暗色/reduced motion；新增状态未定不提前显示错误入口测试（组件/辅助真实测试）；视觉记录启动层不改 |
| S-26 | **注册窗口恢复（enrollment pending）** | 轮询返回 `enrollment_pending` 或页面刷新后状态恢复进入 `stage=enrollment` 且 `enrollment===null` | `AuthScreen` `stage=enrollment` 显示“已恢复同一注册申请的注册窗口。”并加载 `registration/options` | R7 状态变体：保留标题/说明/恢复说明；按钮“正在准备…”→“创建 Passkey”；不要求重新输入配对码/重新申请；布局与 R7 相同，仅多一行说明 | 需要现有 enrollment Cookie（可能 5 分钟有效）；options 失败按 S-12 重试；`ENROLLMENT_EXPIRED`/`ORIGIN_INVALID` 转 R8；不自动重新请求 pairing；不把恢复当作已成功登录 | `auth.test` 恢复等待/兑换/`enrollment` 流程；新增恢复 enrollment 视觉与状态测试；M2 R7 变体 |
| S-27 | **帮助说明展开/收起** | 登录/注册 idle 页点击帮助 toggle（登录“无法登录？”，注册“如何注册？”）；`aria-expanded` 状态 | 当前旧 AuthScreen 无该折叠（新增呈现，沿用原型行为）；帮助内容按 §9.1 精简为简短分段/有序步骤，适配正式 TUI+配对码+设备使用信息，不虚构同步密码管理器要求 | R9：toggle 44px 高、`aria-controls` 指向对应面板（登录 `login-help`/注册 `register-help`）、chevron 旋转；展开面板复用原型 `.login-help-panel`（白底圆角 16 阴影 soft、padding 14/16/15、正文 13.5/21 次文字、左对齐）；收起 `grid-template-rows:0fr`/`inert`/`aria-hidden`，不占高度、不聚焦 | 键盘 Enter/Space 切换、Tab 顺序进入/离开面板（收起跳过内部）；帮助不包含秘密/凭据/真实主机名；收起动画 reduced motion 关闭；不触发任何网络请求 | 新增 Auth 组件测试（aria-expanded/controls、inert、键盘、无请求）；视觉 R9 对照原型 `state=help`；M1 L1/R1 含帮助展开对照 |
| S-28 | **当前来源不可用（AuthScreen 兜底）** | bootstrap 已初始化且非 access notice 分类，但 `pairingEnabled=false` 且 `passkeyEnabled=false` 等异常组合（例如未来入口变动/服务端最小响应） | `AuthScreen` `idle` 最后 else 分支“当前来源不可用 / 请在本机 TUI 中核对访问来源。” | 与 A4 相同异常壳语言：标题“当前来源不可用”，说明在本机 TUI 核对；无操作/无自动请求 | 只显示提示，不查询业务、不创建申请；不得绕过为注册或登录；不显示其他来源状态/数量 | 新增分支组件测试（可构造 bootstrap 经 route mock/单测）；视觉访问提示变体；安全 fail closed |

### 11.1 会话查询失败、后台刷新与阶段 0 连续性矩阵（P1-01）

> 核实对象：`features/auth/HomeRoute.tsx`、`useAuth.ts`、`lib/api.ts`、`features/workspace/WorkspaceHome.tsx`、`useSessionMonitor.ts`、`lib/queries.ts`、`app/AppShell.tsx` 与 153/当前测试。**下列“当前行为”是 `0f6c0d2`/`3e500b4` 真实代码事实；“阶段 1 拟调整”是 Q7/Q15 已于 2026-12-20 确认的方案，实施前仍以当前代码为准。**

| 场景 | 当前实现行为（已核实） | 阶段 1 拟调整行为（Q7/Q15 已于 2026-12-20 确认） | 验收/证据要求 |
|---|---|---|---|
| 首次 bootstrap 请求失败 | `HomeRoute` `bootstrap.isError || !bootstrap.data` 返回 `AuthErrorState`（显示 `bootstrap.error.message` 原文 + 重试）；不请求 session/业务 | 保留全屏安全稳定服务不可用页 + 重试（Q8 去掉异常原文）；不显示登录/注册；不请求 session/业务/WS | 组件测试/`startup.spec`；重试成功按真实结果进入 L1/R1/A1-A4；失败保持 |
| 首次 session 查询失败（无可用已认证状态） | `useSession` 非 `UNAUTHENTICATED` 抛出；`session.data` undefined、`isPending=false`、`isError=true` → `HomeRoute` 当前落入 `AuthScreen`（误导为未登录）；不挂载工作区 | 识别为无可用已认证状态，显示同一安全服务错误页 + 重试（不显示登录/注册）；不挂载工作区；重试成功 `SessionData`→工作区，`null`（明确 401/UNAUTHENTICATED）→认证页 | 组件测试：首次失败不挂载工作区/不显示 AuthScreen；重试成功两分支；无重复请求/WS |
| 已登录，后台 session 刷新暂时性网络错误/临时 5xx | `useSession` 30s refetch；TanStack Query 保留已有 `data` 且可能 `isError=true`；当前 `HomeRoute` 先判 `session.data` 仍返回 `WorkspaceHome`（当前不会因该 isError 卸载）；无专门连接反馈 | **必须不卸载 WorkspaceHome**，保留 153 生命周期/内存状态；不得把 `session.isError` 统一渲染为错误页/登录页；临时连接异常反馈呈现方式待确认（Q7/Q15），不扩大工作区重构；仍以服务端授权为准 | 连续测试：挂载后模拟后台 session 失败，工作区/DOM/草稿/附件/文件编辑/终端/预览/订阅保持；不重复请求/订阅；现有 153/AppShell 测试不削弱 |
| 已登录，后台 bootstrap 刷新暂时性网络错误/临时 5xx | `useBootstrap` 被 `useUnauthorizedRedirect`/WS close invalidate；当前 `HomeRoute` 的 `if (bootstrap.isError || !bootstrap.data)` **即使有缓存 data 也会返回 AuthErrorState 卸载工作区**（真实风险） | 区分首次无 data 失败 vs 已登录有可用工作区的后台刷新失败：后者不得卸载 WorkspaceHome；仅首次无 data 失败显示全屏服务错误页；同样避免把背景失败当认证失效；Q7 确认范围 | 连续测试：已登录时模拟 bootstrap 后台失败，工作区不卸载/不丢状态；首次无 data 仍显示错误页；恢复后重新查询 |
| 明确返回 `UNAUTHENTICATED`/401 | `/api/auth/session` 遇 `UNAUTHENTICATED` 捕获返回 `null` 并清 CSRF；其他接口 401 dispatch `larness:unauthenticated`；`useUnauthorizedRedirect` invalidate session/bootstrap；data 变 null/卸载 WorkSpace；`useLogout` 清 cache/CSRF 并 `location.replace("/")` | 保留：明确未授权立即遵循既有流程退出私有工作区、清理监听/私有查询/资源视口按 153；安全失效优先于连续性；不用旧缓存绕过；最新 bootstrap 决定入口 | `AppShell.baseline A7`、真实 E2E 登出/撤销、明确 401 不残留旧数据/监听 |
| 凭据被撤销/会话正式失效/来源禁用/权限明确失效 | 服务端会话/来源状态失效；`bootstrap.passkeyRegistered` 按当前 RP 有效凭据集合重新计算；客户端 invalidate 后按最新结果；现测试覆盖最后凭据撤销→注册主操作 | 保留并修正为 P1-04 矩阵：同 RP 仍有其他有效凭据→L1、最后一枚→R1、来源禁用→A4、候选→R2、未定→安全检查；清理私有工作区与资源（153） | 见 §11.3 与 §4 双来源/撤销矩阵；真实 Server+虚拟认证器 L3+L4；刷新/停用组合；无自动注册/无残留 |
| 网络恢复 | `useSession` 每 30s refetch 可能重试；bootstrap 无固定轮询（仅失效/WS 断开后重连）；WS close 后 1s 重连并在 opened 后 close 触发 invalidate；恢复后未有专门统一重验保证 | 网络恢复后重新查询真实认证状态（session/bootstrap），按正式结果继续工作或退出；不自动重放有副作用的业务写操作；不持久化私有草稿/附件/凭据到 URL/日志/未批准存储；具体最低重验机制待 Q7/Q15 确认，保持最小不改协议/不扩大工作区 | 连续测试：模拟断网/恢复，断言重新查询 session/bootstrap、按真实结果继续/退出、无业务写重放、无敏感持久化；不重复订阅/请求 |
| 后台临时失败 vs 认证失效区分 | 目前 `session.isError`/`bootstrap.isError` 被部分 UI 消费，未系统区分首次/背景与 401 vs 网络 | **禁止统一用 `session.isError`/`bootstrap.isError` 直接卸载所有工作区**；必须区分无 data 的首次失败、有 data 的后台临时失败、明确 401/UNAUTHENTICATED/撤销/来源失效；后台临时失败不改变认证权限判断，明确失效仍立即清理；`useAuth`/`useSessionMonitor` 协议逻辑尽量原样复用，若需最小恢复重验按确认范围修改并测试 | 代码评审 + 组件/真实回归；记录当前行为/阶段 1 拟调整/待确认；现有连续性与权限测试不得削弱 |

**2026-12-21 收尾实现（独立审查后修复）**：`apiFetch` 仅对受保护业务接口的明确 `UNAUTHENTICATED` 401 或当前来源访问失效 `ORIGIN_INVALID`/`HTTPS_REQUIRED` 403 触发 `larness:unauthenticated`，排除 `/api/auth/*`、`/api/pairing/*`、`/api/webauthn/*` 流程路径，普通 403（`FORBIDDEN`/`CSRF_INVALID`）、`PASSKEY_AUTH_FAILED`、`CODE_INVALID` 等不触发全局清理。`useUnauthorizedRedirect` 在明确失效时立即清 CSRF、取消并移除私有查询缓存、重置 `session`/`bootstrap` 缓存为无数据状态并只发起一轮重验；代次校验阻止迟到旧 `session`/`bootstrap` 结果写回；`useSession` 返回明确 `UNAUTHENTICATED` 且此前已登录时同样清私有缓存/重验 bootstrap；`useSessionMonitor` 与 timeline WS 的 1008 认证关闭触发明确失效而非普通重连。`HomeRoute` 在重验 pending 时不再显示旧工作区，后续 session/bootstrap 网络失败显示“无法连接本机服务”+重试，只有服务端重新确认有效会话后才恢复工作区；`online`/重试合并重验且不重放业务写操作。测试见 `auth-continuity.test.tsx` 新增 10 项（显式业务 401 后 session/bootstrap 网络失败、pending 立即隐藏与去重、迟到旧会话结果、网络恢复重验、来源访问失效、普通 403 不误判、Passkey/auth-flow 错误不误判、WS 认证关闭等）并保留全部阶段 0 连续性回归。

**P1-01 后续实施验收计划（写入 DS-6/DS-7/DS-8，本轮不编写测试代码）：**

1. 首次 session 查询失败时不挂载私有工作区、不显示误导性登录/注册表单，显示安全错误页与重试。
2. 首次查询失败后重试成功，正确进入登录页或工作区（分别覆盖 `UNAUTHENTICATED` 与有效 SessionData）。
3. 已登录用户后台 session 刷新临时网络失败/临时 5xx，不导致工作区无条件卸载。
4. 已登录状态下草稿、附件、文件编辑状态、终端/预览资源与订阅生命周期符合阶段 0 约束（保留状态、不重复创建/释放）。
5. 网络恢复后重新查询真实 session/bootstrap 状态，按正式结果继续工作或退出；不自动重放业务写操作。
6. 明确未授权（401/UNAUTHENTICATED）/会话正式失效/凭据撤销/来源禁用后立即清理私有工作区与监听，按最新 bootstrap 入口。
7. 不重复请求、不重复订阅、不自动重放写操作；后台 session/bootstrap 临时失败不产生新的业务/认证初始化请求。
8. bootstrap 后台刷新临时失败具有明确处理与验证要求（不因 `bootstrap.isError` 无 data 区分而卸载已登录工作区）。
9. 现有 `AppShell.baseline.test`、`WorkspaceRuntime.test`、153 连续性及权限测试不得被削弱；新增测试使用可控延迟/网络错误夹具而非固定 sleep。
10. 临时连接异常 UI 按已确认 Q15 采用轻量 Toast 去重反馈：短暂波动不打扰，连续刷新失败时复用既有 Toast 并恢复后清除；复用既有查询刷新/重连与 online 恢复重验，不新增轮询、不扩大工作区重构。

### 11.2 双来源、来源/RP 边界矩阵与证据分级（P1-03）

**定义（按正式契约与真实实现核对，禁止混用）：**

- **Origin**：协议 + 主机 + 有效端口（默认端口省略）；会话绑定签发时完整 Origin；`passkeyOrigin` 返回当前入口规范来源或空串。
- **Host**：HTTP `Host` 头部（可含非默认端口）；**Hostname**：主机名（不含端口）。**RP ID**：当前入口 hostname（localhost 或外部 HTTPS 域名；不提升父域、不含端口；IP/停用/候选不可用）；同名不同端口共享 RP 范围，但来源审批按完整 Origin 独立；**Cookie** 为 host 级作用域（非按端口隔离）由浏览器发送，服务端通过 Origin/会话绑定校验拒绝跨来源使用——不得推断同 hostname 不同来源共享认证会话，也不得推断不同端口一定不同凭据。
- **候选域名**：未登记外部 HTTPS 来源，`https-candidate`：仅页面壳/最小 bootstrap/配对申请/受限注册，`pairingEnabled=true`、`passkeyEnabled=false`、`passkeyRegistered=false`、无 workspace/登录能力。**已启用来源**：按当前 RP 能力与凭据状态显示 L1/R1。**已停用来源**：`https-disabled`：仅公开壳/最小 bootstrap，`pairingEnabled/passkeyEnabled/passkeyRegistered` 均 false，不能按新域名重新注册绕过，入口提示访问限制（A4）。
- **当前来源真实会话**：`/api/auth/session` 按当前来源 Cookie+Origin 解析有效 passkey 会话的结果（未认证 401）；不等于其他来源的会话。**当前 RP 有效凭据**：`bootstrap.passkeyRegistered` 查询当前入口 RP 的已启用来源能力及活跃凭据集合的结果（仅布尔，不返回数量/标签/其他 RP）。
- **来源状态变化**：启用/停用/重新启用、候选注册完成、来源版本变化、其他来源注册、代理地址变化不改变来源、外部端口变化按新来源处理；UI 永远以最新 `bootstrap`/`session` 结果判断，不沿用旧来源数据。

**双来源验收矩阵（证据级别见 §11.2.1；DS-8 正式门禁要求 L3+L4）：**

| 场景 | 验收方向 | 必需证据级别 | 状态/入口与预期 |
|---|---|---|---|
| 来源 A 已注册，来源 B 独立未注册 RP | A 当前 RP 有有效凭据；B 已启用且当前 RP 无凭据 | L3+L4（真实 Server+真实来源边界+虚拟认证器） | A→L1 登录主操作；B→R1 注册主操作；不泄露 A 凭据到 B |
| 来源 A 已登录，访问来源 B | 会话绑定 A Origin；B 独立来源 | L3+L4 | B 按自身最新 bootstrap/session 处理（L1/R1/A4/R2）；不沿用 A 会话/权限；未授权不挂工作区/不请求受限业务 |
| 来源 B 为候选域名 | B `https-candidate` 仅申请/注册 | L3+L4 | B→R2（仅显式申请）；刷新不自动申请；注册验证成功前不启用来源/不签发业务会话 |
| 来源 B 被禁用 | 已登记但 disabled → `https-disabled` | L3+L4 | B→A4 访问限制；不发申请/挑战/会话；不按新域名绕过；旧会话失效；重新启用旧会话不复活、原凭据可登录 |
| 同一 hostname、不同端口 | 不同 Origin、同 RP ID 范围、独立来源审批/会话 Origin 绑定；验证实际 Cookie/服务端行为 | L3+L4（加 L2 诊断不替代） | 分别按 Origin/RP/Cookie/服务端契约验证；新端口须独立批准；不得假设共享会话或不同凭据，记录真实结果 |
| 凭据属于其他 RP | 虚拟认证器构造跨 RP credential 或在当前 RP 无匹配 | L3+L4 | 登录失败统一安全提示（L3），不暴露 credential 是否存在/归属/撤销/签名；不自动转注册 |
| 来源 A 撤销最后一个有效凭据 | 当前 RP 活跃凭据变为 0；当前会话失效 | L3+L4 | A→R1 注册主操作；私有工作区/资源释放；无自动申请 |
| 来源 A 撤销部分凭据（同 RP 仍有其他有效凭据） | 撤销当前凭据后同 RP 仍有其他有效设备/凭据 | L3+L4 | A→L1 登录入口（不是 R1）；不显示其他设备/凭据数量/撤销原因；不自动注册/创建新凭据 |
| 来源状态变化 | 启用→停用/停用→重新启用、另一来源注册、版本变化 | L3+L4（真实本机 IPC/TUI 状态变更） | 最新 bootstrap 对应 A4/L1/R1/R2；停用立即失效旧会话；重新启用旧会话不复活/原凭据可登录；不误判当前注册/登录能力 |
| 未授权访问来源 | 未登录/无 session/入口无 workspace 能力 | L1+L2+L3 | 不提前挂载工作区、不请求受限业务、不创建 WS；`AppShell.baseline A8` 保持 |
| 已登录工作区中撤销当前凭据（同 RP 有/无其他有效凭据） | TUI 撤销当前凭据/设备，当前会话失效；同 RP 可能仍有其他有效凭据 | 阶段 1 必验 L3+L4，L5 真机证据按 Q13 发布前补齐 | 立即卸载私有工作区/清理监听/资源；按最新 bootstrap 显示 L1 或 R1（或 A4/R2 若来源同时变化）；不显示旧数据/秘密；刷新无自动申请 |
| 撤销后刷新 / 撤销+来源停用 / 网络恢复 | 刷新页面或同时停用来源；临时网络失败后恢复 | L3+L4 | 刷新不重放旧入口判断；停用→A4；最新状态未定遵循启动/安全检查；网络恢复后重新查询真实状态，按结果继续/退出，不自动重放写操作 |

**§11.2.1 验证证据分级：** L1 组件级合成数据、L2 浏览器 route mock、L3 真实 Server + 真实来源边界、L4 虚拟 WebAuthn 认证器、L5 人工真实浏览器及真实设备、L6 尚未具备条件的未验证项（定义/限制详见 [visual-acceptance.md §4.2](visual-acceptance.md#42-验证证据分级)）。**L1/L2 合成 bootstrap 不能视为完成真实双来源认证**；DS-8 必须 L3+L4 全矩阵通过并记录脱敏证据。真实隔离环境方案/前置/测试数据/清理/失败阻塞见 [visual-acceptance.md §4.3](visual-acceptance.md#43-双来源真实隔离环境方案ds-8-实施阶段-1-门禁)。如需测试期 IPC 辅助仅改测试脚本，不改服务端权限/生产配置/契约；环境依赖缺失记录具体阻塞并保持 DS-8 未完成，不自动降级门禁；真实设备 L5 按 Q13 记录未验证/发布前门槛。

### 11.3 凭据撤销后的认证状态判定（P1-04）

| 最新服务端状态 | UI 预期 | 禁止行为/边界 |
|---|---|---|
| 当前凭据已撤销，当前会话失效，但同一 RP 仍有其他有效凭据 | 回到使用 Passkey 登录入口（S-04/L1）：`passkeyRegistered=true`，主“使用 Passkey 登录”、次“注册 Passkey” | 不得误显示注册主操作；不得自行推测凭据数量；不显示其他设备的凭据详情/撤销原因 |
| 当前凭据已撤销，当前 RP 已无有效凭据 | 回到注册 Passkey 入口（S-03/S-05/R1）：`passkeyRegistered=false`，主“注册 Passkey” | 不自动申请注册/不自动创建新凭据；不显示“凭据已撤销”之外的敏感细节 |
| 当前来源已禁用 | 显示访问限制提示（A4/S-18） | 不发起申请/挑战/会话；不按新域名绕过；不显示其他来源状态 |
| 当前来源为候选域名 | 按候选域名正式注册流程（R2/S-05 变体）仅显式申请 | 不显示登录主操作；刷新不自动申请 |
| 最新认证状态尚未确定 | 遵循启动与安全检查流程（S-25），不凭旧缓存提前显示错误/过时入口 | 不提前挂载工作区/不凭旧凭据状态误判；明确未授权仍清理 |
| 当前来源/其他来源/其他 RP 状态 | 仅依据当前来源最新 bootstrap 与正式 session 结果 | 不泄露其他来源或 RP 的注册状态；不跨域共享会话/存储；UI 不自行计数当前 RP 凭据 |

**明确要求：** ①会话失效后不能继续展示未经授权的私有工作区；②UI 不自行推测当前 RP 凭据数量；③UI 不显示其他设备凭据详情和内部撤销原因；④不泄露其他来源/其他 RP 注册状态；⑤不自动申请注册；⑥不自动创建新凭据；⑦不将某个凭据失效等同于整个 RP 全部失效；⑧认证入口依据最新有效 bootstrap 与正式会话结果决定。**后续实施验收计划：** 撤销当前凭据后同 RP 仍有其他有效凭据；撤销当前 RP 最后一枚有效凭据；撤销发生在已登录工作区中；撤销后刷新页面；撤销后来源同时禁用；撤销后无自动注册请求；撤销后未授权工作区/资源正确释放（组件/真实 Server 虚拟认证器证据，见 §14）。

## 12. 认证安全约束与原型差异

### 12.1 必须原样复用的认证逻辑（禁止改写）

- `HomeRoute` 判定顺序与显示边界：先 `useBootstrap` → `accessNoticeFor` → 仅 notice 为空时启用 `useSession` → `WorkspaceHome` 仅在有效 session data 后挂载。未授权/来源无效不查询 session、不创建 WebSocket、不请求项目/会话/模型/终端或文件监听。**明确区分首次 bootstrap/session 失败（无可用 data → 安全服务错误页+重试，不显示登录/注册）与已登录后台刷新临时网络/5xx（不卸载 WorkspaceHome、保留 153 状态，具体临时反馈 UI 待 Q7/Q15）；明确 401/`UNAUTHENTICATED`/撤销/来源禁用优先走安全失效与最新 bootstrap。不得统一用 `session.isError`/`bootstrap.isError` 直接卸载工作区。**（详细当前事实/拟调整见 §11.1）
- `useAuth.ts`：缓存键 `bootstrap`/`session`、`staleTime`、30s refetch、`UNAUTHENTICATED` 归 null 并清 CSRF、其他错误抛出、`useUnauthorizedRedirect` 监听 `larness:unauthenticated` 失效 query、`useLogout` POST CSRF/清 CSRF/清 cache/`location.replace("/")`。若 Q7 确认需最小后台恢复重验/错误区分，保持现有缓存/协议边界并补测试，不新增协议/第二主题/持久化秘密。
- `useSessionMonitor.ts`：只在 `WorkspaceHome` 挂载、`/ws` 订阅 `system`、连接关闭/卸载清理逻辑与 1s 重连；不在认证页提前建立。
- `AuthScreen.tsx` 的业务状态机与网络逻辑：`Stage` 取值、`support`、`originMatches`、`hasCredentials`、`candidate`、`pairingEnabled` 条件；`actionLock`/`optionsInFlight` 防重；`requestRegistration`/`loadRegistrationOptions`/`redeem`/`createPasskey`/`login`/`returnToLogin` 的请求路径、方法、headers（`x-pairing-token`）、body（`clientLabel`、`requestId`、`code`、`challengeId`、`response`）、调用时机（只在显式点击后）、错误码映射与状态转换；`sessionStorage["larness.pairing.request"]` 读写/校验/清除；2s 轮询；成功后 `refreshSession`（invalidate/refetch session 与 bootstrap）；`data-stage`/`data-auth-stage`/`data-request-id` 测试钩子。
- 服务端与契约：Passkey options/verify 验证、RP/origin/UV/challenge、`@simplewebauthn/browser` 调用方式、device 批准、配对码 TTL/尝试次数/原子消费、enrollment Cookie、Cookie/CSRF/Origin/限流、按来源与 RP 凭据归属均不改。
- 既有错误映射与安全文案：`registrationError`/`loginError`/`operationError` 的错误码到文案映射保持稳定；`PASSKEY_AUTH_FAILED` 统一表述不泄漏凭据是否存在/其他 RP/撤销/签名/UV 原因；不显示服务端异常原文。
- `AccessNotice` 分类 `accessNoticeFor` 的协议/hostname/initialized/flag 判断与四类文案语义。

### 12.2 仅属于组件呈现调整（阶段 1 允许）

- 新 `--ds-*` token、Tailwind 映射、圆角/间距/阴影/字体/动效 token；旧 token 不改。
- Auth 页面壳、Logo、标题/域名层级、主/次按钮视觉与帮助折叠；状态块/表单/输入/FieldError/Toast v321 外观；LoadingIndicator/禁用视觉；焦点环；安全区/`dvh`/滚动/响应式布局。
- 将 `AuthScreen` JSX 拆为内部呈现组件（不移动业务请求逻辑，或仅做等价的 props 传递）；保留所有可访问名称/data 属性/状态机。
- 将配对码错误从全局 Toast 改为字段下方就地 FieldError（仍用既有文案映射，安全语义不变）；`RATE_LIMITED` 等操作类错误仍用统一 Toast；区域错误用 `ErrorState`/原位，不混用/不重复提示。
- 按人类确认 Q7：在 `HomeRoute` 区分首次 bootstrap/session 查询失败（安全错误页+重试、不显示误导登录表单）与已登录后台 session/bootstrap 临时网络/5xx（不卸载 WorkspaceHome、保留 153 状态；临时反馈 UI 呈现待 Q7/Q15）；保留明确 401/未授权清理；不得擅自扩大工作区重构。
- 按人类确认 Q8：停止在认证页面直接展示 `bootstrap.error.message`/底层异常原文，保留稳定安全错误标题与重试；`registrationError/loginError/operationError` 继续只映射稳定错误码/用户可理解文案，保留登录/注册/撤销/来源/配对错误必要语义并可恢复（不简单隐藏导致无法恢复）。
- 更新因新布局而失效的旧测试选择器/类名/焦点顺序断言（仅替换布局断言，须记录原始断言/原因/新等效验收方式；安全、调用次数、无自动注册、挑战刷新、凭据请求、TUI 批准、来源隔离、storage/URL/Cookie/敏感数据/无授权不挂工作区断言全部保留，不 skip/only/放宽等待）。
- 可访问性候选调整（仅当 Q14 确认后）：`--ds-text-tertiary` 可读候选/文字改用 secondary、`--ds-border-interactive` 候选；不修改冻结原型/旧页面 token，不把未确认候选写成已批准。

### 12.3 禁止事项

- 禁止修改 Passkey 验证逻辑、RP/challenge/UV/attestation/counter 校验、enrollment Cookie、Pairing 状态机、配对码 TTL/次数/原子消费、TUI 批准/拒绝/撤销、Cookie/CSRF/Origin/限流、按域名注册的凭据归属。
- 禁止绕过设备批准、自动发起注册申请、自动轮询创建新申请、将登录失败自动转换为注册流程、自动重试危险操作、把取消/拒绝/过期当作成功。
- 禁止把已登录后台临时网络错误/临时 5xx 当作认证失效卸载工作区；禁止统一用 `session.isError`/`bootstrap.isError` 无条件卸载所有工作区；禁止把本地缓存 data 当作绕过服务端授权的依据；禁止借临时失败反馈扩大为整个工作区重构/新增第二连接提示体系。
- 禁止把某个凭据撤销等同于整个 RP 全部凭据失效；禁止 UI 自行推测 RP 凭据数量/显示其他设备或来源详情/内部撤销原因；禁止泄露其他来源/其他 RP 注册状态；禁止自动申请注册/自动创建新凭据。
- 禁止用合成 bootstrap/route mock 声称完成真实双来源认证；禁止修改服务端权限/生产配置/契约降低双来源测试难度；禁止在不具备真实环境时自动降级 DS-8 门禁。
- 禁止把所有浅灰分割线/装饰边框机械改为深灰以求 3:1；禁止修改旧页面 token 解决新组件对比度问题；禁止向上取整/放宽阈值/跳过对比度测试掩盖失败；禁止把未确认候选色写成已批准/已冻结。
- 禁止修改/清空用户主题偏好键或会话偏好以“修 UI”；禁止双主题 state；禁止在 URL/history/localStorage/sessionStorage 扩展秘密；禁止在日志/截图/测试快照/Toast 写凭据、配对码、pollToken、Cookie、Token、CSRF、API Key或异常原文。
- 禁止用原型模拟登录/假数据/固定短编号/`mock-login`/`mock-register` 替代真实认证；禁止生产包导入原型脚本；禁止为视觉测试添加产品 `USE_MOCKS` 认证旁路或隐藏入口；禁止为组件展示新增生产路由/对用户开放的演示入口/Storybook 等新依赖。
- 禁止未授权提前挂载工作区运行层（`WorkspaceRuntime`/`useSessionMonitor`/WS/文件监听/终端）。
- 禁止修改服务端、数据库、配置、依赖或 `docs/contracts/*` 来适配 UI。

### 12.4 原型与正式业务差异及处理建议

| 差异/风险 | 原型现状 | 正式业务要求 | 处理建议（以正式契约为准） |
|---|---|---|---|
| 认证流程 | 登录页只有 `mock-login`/`mock-register` 两个 Toast 按钮，无真实调用 | 必须走 bootstrap 来源分类、Passkey options/verify、配对申请/TUI 批准/配对码/enrollment；未授权不挂工作区 | 保留正式状态全部逻辑，只采用原型视觉语言；两个按钮映射为真实登录/注册主次操作；不迁移模拟 action |
| 术语与文案 | “通行密钥登录”“注册通行密钥” | 现有正式/测试使用 Passkey、配对码、TUI、enrollment 语义；普通认证页面不应直接展示 RP、Origin、Challenge、Enrollment 等内部技术概念（必要性解释可放帮助区域/TUI） | 正式文案保留“Passkey”“配对码”“TUI”及关键可访问名称（“使用 Passkey 登录”“注册 Passkey”“兑换配对码”“创建 Passkey”“重新申请”“返回登录”“重试”），说明文案可按 Q4 方向更自然简洁；不改变接口语义、不虚构认证方式、不削弱安全/配对说明准确性（Q4 待确认） |
| 文案精简与信息层级 | 原型有完整交互演示，登录标题已是“欢迎使用 Larness”；部分缺失状态曾以较长说明填充 | 2026-12-21 人类明确授权统一文案原则（§9.1）：默认不显示解释性副标题/小字，优先标题、操作、真实状态与布局；复杂说明按需展开；安全/错误/恢复/真实业务信息保留；公共组件描述可选且不占位 | 认证首屏使用“欢迎使用 Larness”且移除默认 Face ID 说明（移入“无法登录？”帮助），注册/候选/等待/配对码/创建 Passkey 使用简短提示与分步帮助；冻结原型文件不变，接受差异记录于 acceptance §9.2；阶段 2–6 继续遵守 §9.1 |
| 登录/注册主次 | 原型固定同时展示登录主按钮与注册次按钮 | 无有效凭据/候选域名时注册才是主操作、登录不可用；已有凭据登录主注册次；登录失败不得自动转注册 | 按 S-03/S-04/S-05/S-16 分流：主次顺序随真实状态改变，候选/首次不显示登录主按钮；显式注册入口始终可发现 |
| 状态数量 | 原型只有默认登录 + 帮助展开；无等待/配对码/错误/加载/访问提示/服务不可用 | 正式存在 28 个业务/呈现状态，含拒绝、过期、来源失效、不同 RP、撤销等 | 按 §11 全部映射并在视觉验收中逐个截图；缺失状态用冻结 token/组件派生，不自行发明风格 |
| 实例/域名显示 | 原型固定显示 `larness.local` | 未认证 bootstrap 不提供服务器主机名；`/api/system/host` 仅认证后返回；当前浏览器来源 host/Origin 已知 | 显示当前浏览器访问来源 `window.location.host`（含非默认端口；IPv6 方括号安全表达）；不请求未认证服务器主机信息/不显示服务器内部机器名/其他来源名称/敏感配置；展示字符串不用于身份认证判定（判定仍按正式来源/RP 契约）；长域名/端口/IPv6 允许安全换行、320 不横向溢出（Q6 待确认） |
| 错误反馈 | 原型只有模拟 Toast，无字段错误/持久错误/重试 | 字段错误就地显示，操作反馈唯一 Toast，error 持久可重试/关闭；错误码稳定且不返回原始异常 | 配对码错误用 FieldError；登录/注册通用失败用 Toast error + retry/关闭；不新增行内提示条/阻塞 alert；不显示底层异常文本 |
| 视觉 token 命名 | 原型在全局用 `--bg-page/--surface-2/--accent/--line/--danger` 并覆盖旧值 | 正式旧页面消费同名旧值（值不同），直接覆盖污染全局 | 采用 `--ds-*` 独立命名空间 + 旧 token 原值保留；共享组件 legacy 默认不变，新外观 opt-in；不能长期维护双套库，阶段 6 清理 |
| 字体/字号 | 原型全局 16px 基础、多角色字号 | 正式旧 `body` 13.5px/1.45，旧组件紧凑 10–13px | 新 token/组件显式设定字体与角色字号；不全局改 body/旧组件，避免旧页面回流/溢出 |
| 焦点/主题类 | 原型 `html[data-modality=keyboard] :focus-visible`，`data-theme` 切换 | 正式 `ThemeProvider` 设置 `data-theme`；`global.css` 全局 outline none；Tailwind `dark:` 走媒体查询 | 新组件显式 token 焦点环并保留 ThemeProvider 单状态；禁止新组件用 `dark:`；不修改全局 outline/旧主题断言 |
| 层级/弹层 | 原型单屏 z-index（toast150、overlay90 等）与单层 `openOverlay` | 正式已有窗口 40、顶栏 50、抽屉 150、菜单 200、Dialog 300/301、嵌套 310/311、附件预览 340、Toast 360，且被测试依赖 | 新组件沿用正式层级带；Dialog/BottomSheet 复用 Radix Dialog 与 ToastHost；不迁移原型 z 值 |
| 登录页卡片 | 正式旧 AuthScreen 是 420px 白卡片 + 旧色 | 原型登录是页面背景上的居中开放块（无卡片） | DS-6 改为原型开放块；旧卡片仅留在未迁移页面；视觉基线只在认证路由变化 |
| 帮助内容与安全 | 原型 help 提及同步设备/主机批准，未涉及配对码与来源 | 正式需说明本机 TUI 批准后手输配对码、来源/RP 边界与 Passkey 由系统密码管理器管理，不得教用户共享秘密 | 保留折叠交互与视觉；文案改为简短准确的正式流程说明，避免“自动同步即授权”等安全误导；不写轮询 token/凭据信息 |
| 会话查询失败与后台刷新 | 原型无真实 30s 会话刷新/后台网络失败；登录页模拟状态 | 正式已登录用户的后台 session/bootstrap 临时网络/5xx 不得卸载工作区/破坏 153 连续性；首次 bootstrap/首次 session 无可用状态显示安全错误页+重试；明确 401/撤销/来源禁用立即清理；具体后台临时反馈 UI 待 Q7/Q15 | 区分首次/背景/明确未授权场景；`HomeRoute` 不因 `isError` 统一卸载；保留 `useAuth`/状态机协议逻辑；补充连续性/重试/恢复测试（§11.1）；不扩大工作区重构 |
| 双来源与来源变化 | 原型单一 `larness.local` 模拟登录 | 正式支持 localhost、多个已启用外部 HTTPS 域名、候选域名、停用来源；Origin/Host/Hostname/RP ID/端口/Cookie/会话/凭据归属按正式契约与真实实现（不把不同 Origin/RP 混同、不推断端口凭据/会话关系） | 按 §11.2 双来源矩阵与 L1–L6 证据分级；DS-8 必须 L3+L4 真实 Server+真实来源边界+虚拟认证器全矩阵，不把 route mock 当真实双来源；环境缺失记录阻塞不降级门禁；不改契约/生产配置 |
| 凭据撤销 | 原型无真实设备批准/撤销/多凭据 | 当前 RP 可有多枚有效凭据；`passkeyRegistered` 按当前 RP 活跃凭据集合；撤销当前凭据使当前会话失效，不代表 RP 无凭据；同 RP 其他有效凭据仍可登录；来源禁用/候选/状态未定各自处理 | 按 §11.3 以最新 bootstrap/session 决定 L1/R1/A4/R2/启动安全检查；不推测数量/不显示其他设备或来源详情/不自动注册；补同 RP 多凭据/最后一枚/已登录撤销/刷新/停用矩阵测试（P1-04） |
| 对比度与可访问性 | 原型部分浅灰文字/边框在浅色或选中背景低于 4.5/3（如辅助文字 4.49/4.15/4.00/3.79；浅色控件边框 1.32/1.22） | 正式必须区分普通文字 ≥4.5、大字号、需识别交互非文本 ≥3、装饰/禁用等；半透明按合成；浅/深/交互状态分别验证；不得为了过检把浅灰装饰线全改深或改旧 token/放宽阈值；保持轻量设计 | 依据 token-mapping §2 分类与实测；候选修正 `--ds-text-tertiary`/新增 `--ds-border-interactive` 作为建议值待人类确认 Q14；分割线保持装饰；焦点环保留但按相邻表面测量且不无间隙叠 action；实现/验收按确认方案执行 |
| 视觉验收/测试 | 原型有 `capture.mjs` 431 项检查；正式旧测试断言一些旧视觉类 | 正式不能只用自动化运行代替视觉验收；旧测试含 `max-w-[420px]`/`text-xs`/焦点顺序等布局断言；基线需 production build 可复现；视觉夹具路径需准确拦截；组件范围避免过粗/过度抽象 | DS-1 production build 必采缺一阻塞；视觉验收九视口/浅深/四主题命名/环境确定性/连续两次稳定；请求拦截 pathname 精确/正则+方法+覆盖表+未声明 abort+fail；DS-5 拆 DS-5a/5b；旧布局断言按 Q12 有记录替换、安全/行为断言全保留；真实设备 L5 未测标未验证（Q13） |

## 13. 失败、边界与恢复总表

| 场景 | 行为 | 用户可见信息（稳定、无秘密） | 恢复路径 |
|---|---|---|---|
| 首次 bootstrap 请求失败 | 失败关闭，不显示假登录/不请求业务/不挂载工作区 | “无法连接本机服务”+ 安全稳定文案 + 重试（S1，不显示异常原文 Q8） | 重试 bootstrap，成功按真实状态进入 L1/R1/A1-A4/S-02 等 |
| 首次 session 查询失败（无可用已认证状态） | 不显示误导性登录/注册、不挂载工作区、不请求业务/WS | 同一安全服务错误页 + 重试（S1） | 重试 session；成功 SessionData→工作区，明确 UNAUTHENTICATED→认证页；失败保持错误页 |
| 已登录，后台 session/bootstrap 刷新临时网络错误或临时 5xx | 不卸载 WorkspaceHome、保留 153 生命周期/内存状态、不重复订阅/请求；后台临时失败不等同认证失效；不把缓存当授权绕过；临时连接反馈 UI 待 Q7/Q15 | 保留当前工作内容；适当连接异常反馈（呈现方式待确认，不扩大工作区重构）；不展示异常原文 | 网络恢复后重新查询真实 session/bootstrap 状态，按结果继续工作或走安全失效；不自动重放业务写操作；不持久化私有草稿/附件/凭据 |
| 明确 `UNAUTHENTICATED`/401 / 会话正式失效 / 撤销 / 来源禁用 | 立即清理私有工作区/监听/查询（153 边界；登出按原流程）；按最新 bootstrap 决定入口；安全失效优先连续性 | 按最新结果 L1/R1/A4/R2 或启动/安全检查；旧私有数据不残留；不显示其他设备/来源详情 | 用户按最新状态登录/显式申请；被撤销凭据需显式重新申请+TUI 批准；不自动申请/创建新凭据 |
| 双来源访问/候选/停用/同 hostname 不同端口/跨 RP | 按当前来源最新 bootstrap/session；候选仅显式申请；停用仅访问限制；未授权不挂工作区/不请求受限业务；不推断端口共享会话或凭据；跨 RP 统一失败提示 | 对应 L1/R1/R2/A4/L3；不泄露其他来源/RP 状态/凭据归属 | 用户按当前来源状态登录/显式申请/本机处理；来源停用需本机重新启用；DS-8 真实 L3+L4 验证，不降级门禁 |
| 来源无效/未初始化/回环 IP/局域网 HTTP/已停用 | 只显示对应 AccessNotice，不查询 session/不申请 | 四类既有标题/说明/回环 localhost 链接 | 用户按提示换 localhost/HTTPS 域名或本机 TUI 处理；重新加载后按真实状态 |
| 浏览器不支持 WebAuthn | 阻止注册与登录 options 调用 | “无法使用 Passkey”+ 更换浏览器/系统说明 | 换支持浏览器/密码管理器；不绕过为其他登录 |
| 配对申请创建失败/限流 | 保持 `idle`，不自动重复 | 错误 Toast（可重试/关闭，`RATE_LIMITED`“尝试过于频繁，请稍后再试”） | 用户显式再点“注册 Passkey”或按提示稍后再试 |
| 等待本机批准时拒绝/过期/申请失效 | 清 sessionStorage 申请，进入 `error` | “注册未完成”+ 对应拒绝/过期/失效说明 | 显式“重新申请”；有凭据可“返回登录”；不自动新申请 |
| 配对码错误 | 保持 `code` 阶段，字段就地错误 | 输入下方“配对码不正确，剩余 N 次尝试”（aria-invalid/describedby） | 修改配对码重新提交；空则按钮禁用；不自动重试 |
| 配对码过期/enrollment 过期/来源变化 | 清本地申请，进入 `error` | “注册未完成”+ 过期/来源变化说明 | 显式重新申请；有凭据返回登录；需重新 TUI 批准/配对 |
| Passkey registration options 失败（非 enrollment/origin 失效） | 保持 enrollment，Toast error + 重试重新取 options | 注册操作失败提示（无原始异常），可重试/关闭 | 用户点 Toast“重试”或重新打开流程；`CHALLENGE_EXPIRED`/`PASSKEY_REGISTRATION_FAILED` 重新取 options |
| 用户取消创建 Passkey | 不当作成功，不自动重申请；保持可重试 | “已取消创建 Passkey，可重试。” | 用户再次点击创建或按需返回登录/重新申请 |
| 登录校验失败/challenge 过期/取消 | 保持 `idle`，按钮恢复可用，Toast error 带重试 | 既有 `loginError` 安全文案 + 重试/关闭；不自动注册 | 用户再次点击登录获取新 challenge；或显式点击“注册 Passkey” |
| 凭据不存在/跨 RP 选错凭据 | 服务端统一 `PASSKEY_AUTH_FAILED`；UI 不区分原因 | 统一“没有找到可用 Passkey”指引（不泄露其他 RP/撤销/签名原因） | 密码管理器选用已有凭据/使用其他设备/重试/显式注册 |
| 主题存储不可用（隐私模式） | `ThemeProvider` 忽略 storage 错误，使用内存默认 light/system 解析 | 主题仍可切换，仅不持久化 | 无需恢复；不写 Cookie/秘密 |
| 对比度不达阈值/候选色未确认 | 按 token-mapping §2 分类实测；普通文字 <4.5/需识别交互非文本 <3 的候选不能冒称达标；不改旧 token/不放宽阈值/不把所有浅灰装饰线改深 | 记录具体前景/背景/合成方式/阈值/候选确认状态；Q14 未确认保持未决 | 人类确认候选或替代达标方案后更新 token-mapping/测试再实现；未确认阻塞相关验收 |
| 双来源真实环境缺失/失败 | 记录具体失败/依赖/遗留环境并保持 DS-8 未完成，不用 L1/L2 mock 自动替代 L3+L4 门禁；不改契约/生产配置迁就测试 | 验收记录明确阻塞条件/证据分级/后续解决要求 | 解决环境后重跑完整 L3+L4 矩阵；必要时登记开放/待确认事项 |
| 视觉基线不可复现/旧页面差异/夹具拦截异常 | 停止并排查；不覆盖历史基线/不放宽阈值/不事后扩大 mask；未声明请求 abort+fail；不用 sleep 造状态；任何需接受旧视觉变化请求审查/人类确认 | 记录环境/commit/差异/失败原因/脚本拦截日志 | 建立可比 production build 环境、修正路径正则/方法/夹具/回退实现后重采/重跑；真实设备不可用标未验证并阻塞按 Q13 |

## 14. 可观测性与测试计划

### 14.1 可观测性

- 不新增服务端日志字段/审计动作/指标；不修改认证审计与脱敏规则。
- 前端不新增秘密日志；状态机不打印配对码/pollToken/Cookie/Token/响应正文；视觉夹具/截图 manifest 只记录合成状态名、视口、主题、commit、哈希/差异、环境确定性信息，不记录秘密；双来源证据只保存脱敏状态/页面断言，不保存 Cookie/Token/配对码/credential ID/真实主机或用户数据。
- 测试中进行秘密扫描：URL、history.state、DOM 文本、localStorage/sessionStorage（仅允许既有 `larness.theme` 与既有 `larness.pairing.request` 测试断言）、截图/图像元数据、manifest、验收记录与测试快照不得出现真实/合成敏感标记（可注入合成 sentinel 验证不泄露）。

### 14.2 测试计划

- **单元/组件**：每个新增/扩展组件（§10，含 DS-5a/5b）独立组件测试；token 解析/主题浅深/系统/对比度分类（含半透明/多状态）测试；Auth 28 状态与错误路径组件测试；焦点新路径/ARIA/FieldError/Toast v321/触控 44/深色/长文本/域名换行；`AccessNotice` 四类（含回环 IP localhost 链接/未初始化/来源受限/HTTPS 不满足/候选区分）与 `AuthErrorState` 安全文案；布局稳定性（loading/disabled 尺寸不变）与防重；组件隔离展示视觉证据（DS-5a/5b/Review 2）。
- **连续性/会话查询边界（P1-01）**：按 §11.1 验收计划新增测试：首次 session 查询失败不挂载私有工作区/显示安全错误页+重试；首次失败重试成功分别进入登录页/工作区；已登录后台 session 刷新临时网络失败/临时 5xx 不卸载工作区；已登录后台 bootstrap 刷新临时失败不卸载工作区；保留草稿/附件/文件编辑状态/终端/预览/订阅生命周期符合阶段 0 约束；网络恢复重新确认 session/bootstrap、按正式结果继续/退出、不自动重放写操作、不持久化敏感内容；明确未授权/401/撤销/来源禁用立即清理私有工作区/监听；不重复请求、不重复订阅；现有 `AppShell.baseline.test`/`WorkspaceRuntime.test`/153 连续性与权限测试不得削弱；可控延迟/错误门控不依赖固定 sleep。
- **双来源/来源变化/撤销矩阵（P1-03/P1-04）**：组件/route mock 覆盖候选/来源受限/跨 RP 统一失败/撤销分支 UI；**真实隔离测试 L3+L4**（真实 Server+真实 TLS 反代来源边界/临时数据目录/测试域名/虚拟认证器/本机 IPC/TUI 辅助；方案见 visual-acceptance §4.3）覆盖 §11.2 全表与 §11.3 撤销矩阵：A/B 独立 RP、A 登录访问 B、候选仅显式申请、B 停用、同 hostname 不同端口实际行为、跨 RP 统一失败、撤销当前凭据仍有其他有效凭据→L1、撤销最后一枚→R1、已登录撤销、撤销后刷新、撤销+来源停用、来源状态变化、未授权不挂工作区/无受限请求、无自动注册/新凭据/无秘密/资源释放/清理退出；L1/L2 只作辅助，**不得替代 L3+L4 门禁**；环境阻塞记录具体依赖/失败、不降级门禁、不改契约/生产配置。
- **已有测试迁移**：保留 `auth.test.tsx` 所有安全语义/调用次数/无自动注册/挑战刷新/凭据请求/TUI 批准/来源隔离/storage/URL/Cookie/敏感数据/无授权不挂工作区断言；仅按 Q12 替换有记录纯布局断言（原始内容/原因/新等效验收方式，例如旧 `max-w-[420px]`/`text-xs`/旧焦点顺序改为新主次顺序几何/键盘路径断言）；不得删除/放宽/skip/only/调整等待掩盖问题。保留 `Toast.test`、`ThemeProvider.test`、`AppShell.baseline.test`、`WorkspaceRuntime.test`、`ProjectSidebar`/`ProjectResourceSidebar`/`CollapsibleSidebar`/`HostMetricsIndicator` 等全部现有测试。
- **真实 Server E2E**：保留 `e2e-auth/auth.spec.ts` 主流程与选择器（`getByRole` 按钮名、`getByLabel("配对码")`、`[data-request-id][data-stage="waiting"]`、`workspace-home`、`logout-button`）与 `startup.spec.ts`（启动层/暗色/reduced-motion/bootstrap retry/模块失败）；新增 `e2e-auth/auth-layout.spec.ts`（真实 Server+虚拟认证器）关键视口几何、键盘焦点、无横向溢出、主题切换、字段错误/ARIA、无自动请求/秘密；DS-7/8 双来源/撤销真实隔离测试 spec 与测试期脚本。
- **视觉验收（P2-01/P2-02/P2-03）**：按 [visual-acceptance.md](visual-acceptance.md) 执行：DS-1 用 production build 采全部必采旧基线（缺一阻塞）与冻结原型 L1/R9 九视口×浅深；DS-2～DS-5b 后旧基线 0 差异；DS-8 M1–M4/C1 完整矩阵、四主题命名不覆盖、production build 旧基线像素 0 差异、几何/对比度分类/半透明/多状态/触控/键盘/ARIA/缩放/安全区模拟/连续两次稳定/manifest/人工 Review 1–4 签核；视觉夹具按 pathname 精确/正则/谓词+方法覆盖表与未预期请求 abort+fail，不依赖单星号 glob/固定 sleep/真实网络透传；组件隔离展示仅本地验收/测试环境，不新增生产路由/Storybook/依赖；不以 E2E 或自动化通过代替人工视觉签核。
- **整仓门禁**：`pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`；结果、环境、未跑范围如实写入 `acceptance.md`；旧页面/资源/认证真实流程与阶段 0 连续性不得回归。
- **手动/真机（必须单列未验证项并按 Q13）**：真实 iOS Safari/Android Chrome 安全区/软键盘/动态高度/IME/返回手势/真实系统 Passkey 弹窗注册登录取消恢复/横竖屏/后台恢复；读屏 VoiceOver/TalkBack/NVDA、200% 缩放、高对比度/色弱；Firefox/Safari 桌面；未验证项记录责任阶段/验收条件，不用 Chromium 模拟冒充真机；阶段 1 工程收口建议门槛包含正式双来源 L3+L4（Q13 待人类确认）。

## 15. 开放问题与需人类确认的决策

> **确认记录（2026-12-20）：项目负责人（人类负责人）统一确认 Q1–Q15 独立审查推荐方案并批准规格由 `draft` 转为 `ready`。** 同时确认：DS-5 拆分为 DS-5a / DS-5b；采用完整公共组件建设方案并限制过度抽象；Q14 采用推荐辅助文字与交互边界颜色修正（含选中背景对比度修正）；Q15 采用轻量连接异常反馈并保护现有工作区生命周期；Review 1–3 由执行者自检通过后继续，Review 4 在 DS-8 工程验证结束后集中人工签核；真实设备暂不具备验证条件时按 Q13 记录未验证项与发布前补验要求。

| 编号 | 决策事项 | 原始 draft 方案 | 独立审查推荐方案（待人类确认） | 推荐理由与影响范围 | 拒绝推荐后的调整方向 | 当前状态 / 最终决定 / 确认人及日期 |
|---|---|---|---|---|---|---|
| Q1 | 设计变量命名空间与旧变量隔离 | 采用 `--ds-*` 独立命名空间 + Tailwind `ds` 映射；旧变量保留原值；共享组件默认 legacy/显式 opt-in | 采用独立 `--ds-*` 语义变量与明确 Tailwind 前缀；保留旧变量及当前值；不全局替换 `--accent/--surface/--line/--ink`；旧页面/旧共享组件保持既有默认外观；Root 级变量支持 Portal/Dialog/Dropdown/Toast 继承；新组件不依赖与显式主题冲突的系统深色样式；阶段 6 统一清理旧变量/别名/旧样式退出；补充可访问性修正原则但不直接改冻结色值或实际 CSS（候选见 Q14） | 避免 53+ 旧调用文件/未迁移页面被全局污染，保证 Portal/单主题正确与可逐任务回退；过渡期有临时 legacy 分支与较长变量名，阶段 6 须清理 | 若要求全局替换旧变量，需重排阶段、暂停旧页零像素要求并全面重基线；若改用其他命名/映射前缀，更新 token-mapping/plan/组件与测试引用 | **已确认（2026-12-20）**<br>最终决定：采用独立 --ds-* 语义变量与 Tailwind ds 前缀；旧变量与旧默认原样保留；Root 级变量支持 Portal/Toast 继承；新组件不依赖 dark: 媒体类；阶段 6 清理旧兼容。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q2 | 共享组件兼容方式 | 旧共享组件默认 legacy；新增显式 `appearance="v321"`/variant（阶段 6 移除）；新增纯组件无需 legacy | 保留 legacy 默认 + 显式 `appearance="v321"` 或经审查等效方式启用 V3.2.1；共享交互/业务逻辑，不复制完整组件树、不重复 Radix 行为；不影响旧工具栏/弹窗/布局；各阶段迁移并阶段 6 清理 legacy；新增纯设计系统组件无需为不存在旧调用加 legacy 模式 | 兼容旧页面 0 差异与低风险渐进升级；过渡期组件内双 class 分支需测试与清理纪律 | 若直接升级所有调用方为新样式，需接受旧工具栏/弹窗/主题视觉变化并重新基线/调整阶段范围；若使用其他等效 opt-in（如 data 属性）需全组件/文档一致评审 | **已确认（2026-12-20）**<br>最终决定：共享组件保留 legacy 默认，经显式 appearance="v321" 启用新外观；不复制组件树/Radix 行为；纯新增组件直接 V3.2.1。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q3 | Select 与 AlertDialog 组件边界 | 复用 `FormSelect` 作为唯一 Select、`ConfirmDialog` 承担 AlertDialog；不新增平行实现/依赖；核实语义能力 | 复用现有 `FormSelect` 与 `ConfirmDialog` 扩展外观/状态/可访问性，不增加第二套重复 Select/AlertDialog；核实现有实现语义与键盘行为（当前 FormSelect 基于 Radix DropdownMenu 菜单语义、ConfirmDialog 当前 role dialog；v321 需验证 alertdialog 与选择器 ARIA/键盘能力），若存在无法满足的明确能力缺口记录真实差异与后续决策，不能简单改名宣称具备 | 减少重复实现/依赖与行为分叉，保持最小设计系统；若现有能力不足需在对应任务记录缺口并可阻塞/另立任务 | 若确认需新增独立实现，另开任务/ADR/契约与依赖评审，不在阶段 1 静默新增；若只允许现有组件需明确接受的能力/语义边界并调整验收 | **已确认（2026-12-20）**<br>最终决定：FormSelect 为唯一 Select、ConfirmDialog 承担 AlertDialog 语义；核实并记录能力缺口，不新增平行实现或依赖。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q4 | 认证术语与按钮文案 | 保留正式 Passkey/配对码/TUI 与现有可访问名称；说明文案可按原型方向优化 | 保留正式术语（Passkey、配对码、TUI）与关键可访问名称（使用 Passkey 登录、注册 Passkey、兑换配对码、创建 Passkey、重新申请、返回登录、重试）；说明文案更自然简洁（如“通过 Face ID、指纹或设备 PIN 验证身份。”、“首次使用此设备？请在本机批准注册申请，完成配对后即可使用。”，仅为方向需匹配真实流程/浏览器能力）；普通认证页面避免直接显示 RP/Origin/Challenge/Enrollment 等内部概念，必要 TUI 解释放帮助区域；不改变接口语义、不虚构认证方式、不降低安全提示/配对/本机批准说明准确性 | 保持测试/用户一致性并减少技术术语负担；文案调整可能需同步组件/e2e 选择器与说明区域 | 若跟随原型“通行密钥”等术语或不同按钮名，需同步全部组件/E2E/用户文档与验收；若文案简化影响配对/安全提示，需回退保留必要说明并评审 | **已确认（2026-12-20）**<br>最终决定：保留 Passkey/配对码/TUI 术语与关键可访问名称；说明文案自然简洁，不暴露内部 RP/Origin/Challenge/Enrollment 概念，不虚构能力。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q5 | 登录操作层级和帮助布局 | 遵循原型主次层级：有凭据主登录+次注册+帮助折叠；无凭据/候选仅注册；非 idle 返回登录次操作；移除旧右上角小注册入口 | 采用冻结原型主次层级：已有当前 RP 有效凭据时主“使用 Passkey 登录”、次“注册 Passkey”、帮助“无法登录？”，移除旧右上角小入口；当前 RP 无有效凭据且允许配对：仅注册 Passkey 主操作，无虚假登录主按钮、不自动发起注册；候选域名仅允许的注册申请入口；其他注册阶段按正式状态显示返回登录等次操作，无登录能力时不显示无效返回登录；主次层级明确不堆叠同等主操作；帮助展开/收起键盘与可访问语义正确；无自动登录/申请/登录失败自动转注册；更新焦点顺序验收确保真实交互顺序合理 | 符合冻结原型、减少窄屏拥挤与误导性操作；旧 `auth.test` 中布局类/焦点顺序断言需按 Q12 有记录替换 | 若保留旧右上角小注册入口/不同主次顺序，需更新原型/视觉规格并说明与冻结基准差异，更新相应焦点/几何验收；若元件能力不足否定登录，需保留相应业务状态并调整页面映射 | **已确认（2026-12-20）**<br>最终决定：采用冻结原型主次层级：有凭据主登录/次注册/帮助折叠；无凭据或候选仅注册；非 idle 有凭据显示返回登录；移除旧右上角注册入口。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q6 | 认证页来源域名副标题 | 显示当前来源 host（原 draft 写 `window.location.host`/规范 passkeyOrigin hostname） | 显示当前浏览器访问来源 host，优先使用 `window.location.host`，保留非默认端口；不请求未认证服务器系统主机信息、不显示服务器内部机器名、不显示其他来源/RP 名称/敏感配置；显示内容与当前浏览器来源一致；支持长域名、IPv6 表达、非默认端口安全换行，320px 不横向溢出；身份/来源认证判定继续依据正式来源和 RP 契约，不能仅由展示字符串判断权限 | 用户可辨认多域名/端口方便使用；不增加未认证信息暴露/不用于授权；长文本影响已纳入视觉换行验收 | 若隐藏副标题需更新原型对照与视觉验收；若仅显示 hostname 会丢端口信息；若要求服务器机器名需认证后接口并另行评估信息暴露，不在认证页擅自请求 | **已确认（2026-12-20）**<br>最终决定：显示 window.location.host（含非默认端口、IPv6 安全换行）；不请求未认证服务器主机名，不显示其他来源信息，不用于授权判定。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q7 | session 查询非认证失效错误的处理（含 bootstrap 后台刷新同类风险） | 原 draft 建议 session 非 401 失败进入服务错误页；未充分区分首次/已登录后台刷新与 bootstrap 后台失败 | 采用 P1-01 分场景策略：首次 bootstrap 失败→安全服务不可用页+重试；首次 session 查询失败且无可用已认证状态→安全错误页+重试、不显示误导登录/注册；已登录后台 session 刷新暂时性网络失败或临时 5xx→保留工作区生命周期/内存状态、不卸载、不把缓存作为授权绕过；已登录后台 bootstrap 刷新临时失败同样不得因 `isError` 无条件卸载工作区；明确 `UNAUTHENTICATED`/401、会话正式失效、凭据撤销、来源禁用/权限明确失效→立即遵循既有安全失效流程清理私有状态/资源；网络恢复重新查询真实 session/bootstrap 后按结果继续或退出，不自动重放业务写操作；不得统一用 `session.isError` 直接卸载所有工作区；临时连接异常具体 UI 呈现方式待 Q15；业务生命周期/失败恢复/安全边界/测试要求同步至规格/任务卡 | 直接关系阶段 0 连续性（草稿/附件/文件编辑/终端/预览/订阅不可因网络抖动丢失）与安全优先；需改 HomeRoute 错误区分与 `useAuth`/测试最小范围但不改认证协议，需确认具体反馈呈现 | 若选择在后台临时失败时也卸载工作区，将回退阶段 0 连续性目标，需单独评审/重排阶段/接受丢状态风险，不推荐；若只修首次 session 而不修 bootstrap 后台 `isError`，不能通过 P1-01 验收；具体临时反馈/重验实现按 Q15 调整 | **已确认（2026-12-20）**<br>最终决定：采用 P1-01 分场景策略：首次 bootstrap/首次 session 无可用状态显示安全错误页+重试；已登录后台临时网络/5xx 不卸载工作区、保留 153 状态；明确 401/撤销/来源禁用立即安全失效；恢复后重新确认，不重放写操作。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q8 | 认证错误文案与底层异常信息 | 原 draft 提出不显示 `bootstrap.error.message` 的稳定安全文案，需核实所有错误映射 | 停止在认证页面直接展示底层异常原文；保留稳定安全错误标题及操作（如“无法连接本机服务”“请确认 Larness 正在运行后重试。”“重试”）；不直接显示 `error.message`、堆栈、内部 URL、系统路径及敏感错误内容；核实并保留 `registrationError/loginError/operationError` 安全边界与稳定错误码→可理解文案；保留登录/注册/撤销/来源/配对错误必要语义，不因隐藏错误导致无法恢复；错误详情日志遵守既有安全契约 | 避免内部信息暴露/文案不稳定；需同步 startup 测试（不依赖具体 message 文本）与错误页/Toast 组件测试；不改变错误码映射/恢复路径 | 若允许显示更多诊断，需明确安全边界/脱敏/用户范围并评审，不得直接回显原始异常；若文案过度隐藏导致用户无法恢复，需补充可恢复动作/说明并更新测试验收 | **已确认（2026-12-20）**<br>最终决定：认证页停止展示底层异常原文；保留稳定安全标题/说明与重试；保留既有错误码映射与必要恢复语义。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q9 | Toast 与 ConfirmDialog 新视觉接入范围 | 阶段 1 新外观仅显式 opt-in 给认证使用，旧默认像素不变 | 阶段 1 仅显式 opt-in V3.2.1 外观，旧页面默认保持、后续模块迁移逐步启用；继续遵循 `docs/architecture/ui-feedback.md`：操作级反馈统一已有 Toast 体系、保持统一顶部反馈层/单条替换/关闭/错误重试语义、不新增竞争反馈宿主；字段校验错误就地（CODE_INVALID 用字段 FieldError），RATE_LIMITED 等操作错误用统一 Toast，区域加载失败/不可用留所属区域 ErrorState/原位，全屏异常页单独分类避免重复提示；保留旧页面视觉基线/Portal 层级行为 | 保持单一反馈体系与旧页面基线，降低大范围视觉变化；过渡期需明确分类与旧/新外观分支；认证错误呈现分类清晰 | 若借统一反馈立即全局替换旧 Toast/ConfirmDialog，会扩大旧页面基线与阶段范围，需更新基线/验收/旧测试预期；若改变反馈分类需确保不新增多个全局宿主/不违反 ui-feedback 规则并同步组件验收 | **已确认（2026-12-20）**<br>最终决定：阶段 1 Toast/ConfirmDialog/ErrorMessage 新视觉仅显式 opt-in；保持唯一 Toast 层/ToastHost 与分类规则；字段错误就地 FieldError，操作错误统一 Toast，区域错误 ErrorState。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q10 | `viewport-fit=cover` 与移动端安全区 | 阶段 1 不全局开启 `viewport-fit=cover`，定义安全区变量/公式并模拟验收 | 阶段 1 不全局开启 `viewport-fit=cover`（旧工作区/顶栏/底部尚未全部安全区适配）；定义安全区语义变量/env fallback、dvh/短视口/横屏/软键盘适配原则；认证页实行安全区检查并用模拟非零安全区验证布局，保留真实设备验证记录；后续全局布局适配完成后独立评估开启时机；不为局部原型视觉全局改旧应用 viewport 行为 | 避免旧页面贴刘海/底部遮挡回归，保障安全区方案可验证；真实设备未测得单独记录，阶段 1 认证页默认由浏览器避让并测试模拟值 | 若阶段 1 立即全局开启，需同时完成旧工作区/顶栏/底部安全区适配并扩大阶段范围/重基线，且真机验证；不推荐 | **已确认（2026-12-20）**<br>最终决定：阶段 1 不全局开启 viewport-fit=cover；定义安全区变量/公式并用模拟非零值验证；真实设备未验证按 Q13 记录，后续全局适配后评估开启。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q11 | 公共组件建设范围与任务拆分 | 保留完整阶段 1 公共组件目标；DS-5 单任务实现 10 个组件；无消费者组件可仅规格 | 保留完整阶段 1 公共组件建设目标（认证直接使用 + 阶段 2 设置/导航/管理即将使用的结构组件）；采用 DS-5 拆分：DS-5a 页面结构与列表体系（PageHeader/CompactNavigation/SectionHeader/GroupedList/ListRow/DetailRow）、DS-5b 图标/状态/反馈结构（IconContainer/StatusIndicator/EmptyState/ErrorState），拆分作为独立审查建议待确认；每组件具明确冻结原型依据/近期真实使用场景/已有组件复用核实/最小 Props/非职责/状态交互可访问性/独立视觉验证/避免旧页面污染/避重复/后续接入清理；不提前建立未来产品配置框架/不扩大到阶段2/3页面正式迁移/不新增不必要依赖；组件测试通过后仍需独立人工视觉检查；提供隔离组件展示能力（不新增生产路由/用户入口/Storybook/新依赖） | 解决单任务粒度过大与无消费者组件过度抽象风险，保持设计语言统一可验证；拆分影响任务依赖/提交边界/验收与 Review 2 时点，需确认 | 若拒绝完整范围：明确哪些组件延后（如仅保留认证直接使用组件/阶段2再实现结构组件）、哪些任务与验收范围重新调整并记录，不自行做出最终范围决定；若拒绝拆分需评审 DS-5 粒度并可能进一步拆分/延长排期 | **已确认（2026-12-20）**<br>最终决定：确认完整阶段 1 公共组件目标并拆分为 DS-5a（页面结构与列表体系）与 DS-5b（图标/状态/反馈结构）；最小 Props、组件十问、禁止配置框架/第二组件库/新依赖/生产展示路由。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q12 | 允许调整旧测试中的纯布局断言 | 允许 DS-6/7 有记录地替换与冻结原型冲突的纯视觉/焦点断言 | 后续 DS-6/7 允许有记录更新与冻结原型冲突的纯布局/外观断言（如 `max-w-[420px]`、`text-xs`、旧注册入口位置、旧卡片结构、旧布局焦点顺序）；每项记录原始内容/修改原因/新等效验收方式；不得删除/放宽安全断言、网络请求次数、无自动注册、挑战刷新、凭据请求、TUI 批准、认证状态/来源隔离、storage/URL/Cookie/敏感数据断言，不移除无授权不挂工作区验收；不得 skip/only/调整等待时间/弱化断言掩盖问题；焦点顺序变化需新明确键盘路径验收，不简单删除焦点测试；优先可访问名称/语义角色/真实交互/几何断言；本轮不修改任何测试文件 | 支撑按冻结原型改进布局而不削弱安全回归；需严格审查每条测试变更与记录 | 若不允许任何旧断言变化，需调整原型/视觉规格以匹配旧布局或接受旧测试永久绑定功能选择器，否则 DS-6/7 无法按新设计实施；需人类重新评审冲突 | **已确认（2026-12-20）**<br>最终决定：允许 DS-6/7 有记录替换与冻结原型冲突的纯布局/外观/焦点断言；安全、请求次数、无自动注册、挑战刷新、来源隔离、storage/URL/Cookie 与未授权不挂工作区断言全部保留，不 skip/only/放宽等待。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q13 | 真实设备、跨浏览器和人工视觉验收范围 | 原 draft 建议阶段 1 以 Chromium 矩阵/旧基线/人工并排签核收口，真机列未验证 | 采用分阶段验收：**阶段 1 工程收口建议门槛**=Chromium 正式视觉矩阵、浅/深/跟随系统、旧页面基线、组件交互/状态测试、真实 Server 认证流程、**正式双来源认证验证（L3+L4）**、现有三套 E2E、构建与质量检查、键盘/可访问性自动化、人工视觉并排评审、实际未验证项登记；**正式发布前建议补充门槛**=真实 iOS Safari、Android Chrome、真实软键盘、刘海屏/底部安全区、横竖屏切换、真实系统 Passkey 弹窗、真实设备注册/登录/取消/恢复、必要读屏（VoiceOver/TalkBack/NVDA）、其他目标浏览器；区分已验证通过/自动化模拟通过/人工检查通过/尚未验证/验证失败/待人类接受差异；禁止把 Chromium 模拟、虚拟认证器、视口模拟标记为真实设备通过；无真实设备保留未验证清单/责任阶段/验收条件；阶段 1 是否允许在真机未全部验证时收口仍由人类确认 | 平衡阶段 1 可工程收口与发布前真机责任；双来源 L3+L4 为阶段 1 必要门禁不因设备缺失降级；真机门槛若作为前置将阻塞完成并需安排设备/时间 | 若要求真机全部完成为阶段 1 门禁，需提供设备与环境并阻塞/调整排期；若环境无法提供，保留未验证清单与发布前门禁，不得以模拟冒充通过或擅自降级双来源/旧基线等阶段 1 门禁 | **已确认（2026-12-20）**<br>最终决定：分阶段验收：阶段 1 工程门禁含 Chromium 九视口×四主题、旧基线、自动化与真实 Server、真实双来源 L3+L4、三套 E2E、自检与人工并排签核；真实设备/读屏/跨浏览器未具备时列未验证项与发布前补验责任/条件，不冒充通过。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q14（新增） | 对比度问题候选颜色/用途修正（P1-02） | 原 draft 将原型色值作为正式映射，同时要求普通文字 4.5/需识别交互 3；存在不可同时满足项（如 text-tertiary 浅 4.49/4.15/4.00/3.79、深 selected 4.16；border-control 1.32/1.22/深约1.43） | 按 token-mapping §2 分类与建议：普通文字/Placeholder/Toast/字段错误等 ≥4.5（不取整）；大字号 WCAG；需识别交互非文本 ≥3；装饰分割线/装饰图标/有充分其他识别依据的控件/禁用按分类不强制（不把所有浅灰线改深）。建议候选（**待人类确认，本轮不改 CSS/原型/旧 token**）：`--ds-text-tertiary` 文字候选浅 `#656A74`/深 `#949AA5`（对 content/page/secondary/selected 5.43/5.02/4.84/4.59、6.10/6.68/5.29/4.65；或文字改用 `--ds-text-secondary`、原值仅用于非文字装饰）、新增 `--ds-border-interactive` 候选浅 `#838B98`/深 `rgba(255,255,255,.34)`（3.44/3.18/3.06、3.13/3.09/3.02）用于输入/选择/未选中开关等识别边界；`--ds-divider` 保持原型浅灰装饰不强制 3:1；`danger-border` 仅辅助错误需文字/图标；焦点环保留原值按 offset 相邻表面 ≥3 且禁止无间隙叠 action；选中背景上需要识别的边界采用对应主题强调色（见 token-mapping §2.4），半透明按实际合成，浅/深与 hover/selected/focus/error 分别验证 | 同时满足真实可读性/交互识别与冻结轻量风格，避免机械加粗所有浅灰边框/分割线破坏设计；候选会轻微加深文字/控件边界且浅色三级接近二级需人类权衡；需更新 token-mapping/visual-acceptance/tasks/测试预期 | 若人类拒绝候选，可改为“文字全部用 `--ds-text-secondary`，原型三级仅装饰图标”或选择其他经实测达标的候选值；不得放宽阈值、不得取整、不得改旧页面 token 解决新组件问题；非达标候选未确认前阻塞相关 DS-2/组件实现，不能冒称达标 | **已确认（2026-12-20）**<br>最终决定：采用推荐修正：--ds-text-tertiary 文字浅 #656A74 / 深 #949AA5；新增 --ds-border-interactive 浅 #838B98 / 深 rgba(255,255,255,.34)；selected 背景上需识别边界使用对应主题强调色 #4769B2 / #A8C4FF；--ds-divider 保持装饰浅灰；焦点环 2px + offset 2px；旧 token 与冻结原型不改。<br>确认人：项目负责人<br>日期：2026-12-20 |
| Q15（新增） | 已登录后台临时连接异常的 UI 呈现与恢复重验细节（Q7 子项） | 原 draft 未定义已登录后台 session/bootstrap 临时失败反馈，只笼统提议错误页；Q7 要求保护工作区连续性 | 推荐：仅在不卸载 WorkspaceHome、不丢阶段 0 状态、不扩大为整个工作区重构、不遮挡审批/预览/主要操作的前提下，提供适当连接异常反馈；短暂波动不打扰，连续刷新失败时复用现有 Toast 去重提示，恢复后清除该提示。复用既有查询刷新与重连机制，恢复联网时重新核实 bootstrap 和 session，合并重复触发，不新增轮询；测试至少必测保持工作区/草稿附件文件编辑终端预览订阅、网络恢复重验、不重复请求/订阅、明确 401 清理 | 既保护用户上下文与数据，又避免阶段 1 擅自改工作区外观/增加第二提示体系；实现与视觉验收范围需明确 | 若要求立即新增明确连接提示，需确定呈现规范/位置/无障碍/视觉验收与是否影响旧页面基线；若不新增 UI，需记录保留现状反馈并确保不丢状态；未确认前按最小不破坏连续性实现并待确认，不默认扩大范围 | **已确认（2026-12-20）**<br>最终决定：采用轻量连接异常反馈：短暂波动不打扰，连续刷新失败时复用既有 Toast 去重提示，恢复后清除；复用既有查询刷新/重连与 online 恢复重验，合并重复触发，不新增轮询；不卸载 WorkspaceHome、不丢草稿/附件/编辑/终端/预览/订阅，明确 401 仍安全失效。<br>确认人：项目负责人<br>日期：2026-12-20 |

## 16. 完成定义

- [ ] 验收场景 A1–A9 全部通过并附证据（自动化 + 人工视觉签核 + 未验证项/证据分级）；Q1–Q15 已由人类确认（2026-12-20）且 spec 状态按流程更新；
- [x] 设计变量、主题、字体、间距、圆角、阴影、动效、层级、安全区按 token-mapping 落地且浅/深/跟随系统一致；对比度按用途分类/实测阈值/半透明合成/多状态通过，Q14 候选或替代方案已由人类确认并记录，未修改旧页面 token/未放宽阈值；旧页面 production build 基线 0 差异；
- [x] §10 全部新增/扩展组件（含 DS-5a/5b 拆分范围）Props/状态/键盘/触控/可访问/深色/响应式/对比度/测试与隔离组件视觉展示完成；旧组件 legacy 默认与旧基线 0 差异；组件十问/最小 Props/无过度抽象/无新依赖/无生产展示路由；Review 2 通过；
- [x] 认证 28 状态映射全部覆盖，保留全部认证协议、TUI 批准、配对码、来源/RP、安全边界与错误映射；P1-01 首次/后台/明确未授权连续性边界与全部验收测试通过（后台临时失败不卸载工作区/不丢状态/恢复重查/不重放写操作）；无自动注册/无提前工作区/无秘密泄漏；
- [x] P1-03 双来源 L3+L4 真实矩阵与 P1-04 撤销/部分凭据/最后一枚/刷新/停用矩阵全部通过并附脱敏证据；L1/L2 仅辅助，不替代正式门禁；环境阻塞如实记录不降级；
- [x] P2-01/P2-02 视觉基线与夹具机制落实：DS-1 production build 必采清单缺一阻塞且与 M4 对应、原型参考仅 L1/R9、九视口+附加特殊尺寸、四种主题命名不覆盖、环境确定性/连续两次稳定/预定义 mask/历史基线不覆盖/阈值不放宽；夹具 pathname 精确/正则+方法/覆盖表/动态 requestId/未声明请求 abort+fail/无 sleep 造状态/无秘密/route-mock 与真实模式分离；
- [ ] 登录/注册/配对/异常页面符合 V3.2.1 原型视觉与几何约束，九视口 × light/dark/system-light/system-dark 矩阵与人工签核通过；Review 1–4 按人类确认规则执行并记录；
- [x] `pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod` 通过并记录；旧页面与资源真实流程回归、阶段 0 153 连续性与权限测试不被削弱；
- [x] 契约/文档/ROADMAP/STATUS/任务卡/验收记录同步更新；无超出 spec 范围的改动；每个任务独立提交可回退；回退演练完成；未验证项（真机/读屏/跨浏览器等）按 Q13 与事实记录，不冒充通过；
- [x] 成功 / 失败 / 状态提示遵循 [统一消息反馈](../../docs/architecture/ui-feedback.md)，没有新增行内提示条；字段错误（CODE_INVALID）与区域状态（ErrorState/原位）留原位，操作反馈（RATE_LIMITED 等）/全屏异常分类明确不重复；不泄露秘密；
- [ ] 人类评审通过（独立复审后确认 spec `ready` 后开始实施；各 Review 节点与最终验收按确认规则人工签核）。
