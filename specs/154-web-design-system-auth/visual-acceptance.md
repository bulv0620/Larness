# 154 视觉验收方案（V3.2.1 对照）

> 日期：2026-12-20（独立审查意见修订）· 分支：`refactor/web-ui` · 阶段 0 基准：`0f6c0d2` · 规格基准：`3e500b4` · 对应规格：[spec.md](spec.md) · 变量来源：[token-mapping.md](token-mapping.md)<br>
> 唯一视觉基准：[V3.2.1 冻结原型](../../docs/prototypes/ui-redesign/v3.2.1/README.md)、[design-freeze.md](../../docs/prototypes/ui-redesign/v3.2.1/design-freeze.md)、[design-system.md](../../docs/prototypes/ui-redesign/v3.2.1/design-system.md)。本文件规定阶段 1 正式页面与原型/旧页面的截图对照机制、几何检查、主题与可访问性检查、证据分级及人工验收边界。<br>
> 当前状态：**规格已转 ready（2026-12-20 项目负责人确认 Q1–Q15）；DS 任务由 DS-1 起逐项实施，初始全部 todo。** DS-1 起按本方案采集正式视觉基线与脚本，不修改冻结原型。

## 1. 验收原则

1. **不以自动化测试正常运行代替视觉验收**：组件测试、E2E、几何断言和对比度脚本是必要条件；最终需人工在相同视口/主题/状态下并排查看原型与新页面并签核。没有人类签核时不能宣称人工视觉验收通过。
2. **先记录旧版基线再改界面**：DS-1 在未修改业务界面的确定提交上用 **production build** 采集旧版认证、默认工作区、资源页及旧共享组件基线；DS-2～DS-5b 后旧页面与旧组件 legacy 默认基线必须逐像素 0 差异；DS-6/7 只允许认证页面按新设计变化；DS-8 旧工作区/资源页及旧共享组件仍保持旧基线 0 差异。Vite 开发服务仅在调试/快速检查使用，**不能作为零像素回归基准**。
3. **原型仅作视觉语言参考**：不复制原型 `demo-note`、模拟登录按钮行为、假数据、`state=`/`embed=1`/`resume=1` 工具参数或 `js/app.js`；正式页必须展示真实业务状态（[spec.md §11](spec.md#11-登录注册与认证状态映射)），并以最新真实服务端状态为准。
4. **真实与合成分开标注**：视觉/组件展示夹具可使用测试期网络拦截生成确定性状态（只存在于测试/本地验收环境，不进入产品代码、不新增生产路由）；真实认证、Cookie、CSRF、TUI 审批/撤销与双来源边界由真实 Server + 虚拟认证器 + 真实来源边界测试验证。不得把 Playwright Chromium/虚拟认证器写成真实设备验证。
5. **秘密不入截图与快照**：截图/验收记录只使用合成短编号（如 `123456`）、合成配对码占位（`XXXXX-XXXXX`）、合成测试域名/隔离数据；禁止出现真实配对码、pollToken、Cookie、Token、CSRF、API Key、真实用户主机名/路径、真实用户项目数据。截图前遮蔽动态区域与秘密，遮罩规则预定义且不得事后扩大掩盖回归。
6. **对比度与可访问性按用途分类**：按 [token-mapping.md §2](token-mapping.md#2-对比度审计方法阈值与适用对象p1-02-修订) 的阈值：普通文字（含辅助/Placeholder/ Toast/字段错误/链接等）≥4.5:1；大字号按 WCAG；必须依赖颜色/边界的交互识别（输入/选择器/开关/复选框/单选/焦点环等）≥3:1；装饰性分割线/装饰图标/有充分其他识别依据的控件/禁用状态按分类规则，不机械把所有浅灰线改深。所有偏离原型的颜色修正均按 Q14 确认结果记录与验收。
7. **统一文案与信息层级（2026-12-21 确认，阶段 2–6 适用）**：默认不展示解释性副标题、列表描述小字或分组功能说明；优先准确标题、清晰操作名称、当前真实状态/设置值与布局层级；复杂说明默认折叠为用户主动展开的帮助（登录“无法登录？”，注册“如何注册？”），使用简短分段或有序步骤；删除冗余文案而不是缩小字号/降低透明度/变浅灰；真实业务状态、当前配置值、路径/资源信息、错误原因与恢复方法、字段校验反馈、剩余尝试次数、有效期、来源/域名、安全提示、高风险影响说明、必要操作指引和可访问名称/读屏信息必须保留；公共组件描述可选且未提供时布局自然收缩、不留空白占位（详见 [spec §9.1](spec.md#91-统一文案设计原则2026-12-21-收尾确认阶段-26-同样遵守)）。视觉验收除几何/对比度外必须检查删除文案后无空白占位、间距异常、视觉重心偏移、标题与按钮重复、帮助入口语义不准确或可访问性退化。

## 2. 视觉状态集合

> 状态与 [spec.md §11](spec.md#11-登录注册与认证状态映射) 一一对应；`data-stage`/`data-auth-stage` 保留现有测试钩子。原型没有的正式业务状态按冻结设计语言在正式壳内派生，不虚构原型对应页面。双来源/来源变化场景的证据要求另见 §4。

| 编号 | 状态 | 正式触发/条件 | 原型是否有直接画面 | 对照方式 |
|---|---|---|---|---|
| L1 | 登录默认（已有当前 RP 有效 Passkey） | `idle`，`hasCredentials=true`，`support=true`；标题“欢迎使用 Larness”、当前来源域名、主“使用 Passkey 登录”、次“注册 Passkey”、帮助“无法登录？”；首屏无解释小字 | **有**（`prototype.html?screen=login`：欢迎标题 + 登录主 + 注册次 + 帮助折叠） | 与原型登录页几何/主题对照；文案保留正式 Passkey 术语；Face ID/指纹/PIN 说明仅在帮助展开显示 |
| L2 | 登录中（Passkey 登录中） | `idle` 登录进行中：主按钮禁用“正在验证…”+ LoadingIndicator；次/帮助按既有 busy 语义 | 无 | 对照 L1 几何；尺寸不变、加载可见、可访问状态 |
| L3 | 登录取消/失败（可重试） | `NotAllowedError` / `PASSKEY_AUTH_FAILED` / `CHALLENGE_EXPIRED` / 其他错误；持久错误 Toast（error tone）+ 重试；按钮恢复；不自动注册 | 无（原型只有 mock toast） | 派生：Auth 壳 + 统一 Toast 顶部浮动/换行/操作与焦点；320 长文案 |
| L4 | 浏览器不支持 WebAuthn | `support=false`；标题“无法使用 Passkey”，两段说明；无主操作/无注册入口/无申请 | 无 | 派生：标题/正文层级/居中留白；验证不创建请求 |
| R1 | 首次注册默认（当前 RP 无有效凭据） | `idle`，`passkeyEnabled=true`、`passkeyRegistered=false` 且非候选；标题“注册 Passkey”、简短提示“注册需要在本机批准。”、主“注册 Passkey”、帮助“如何注册？”；不自动创建申请 | **结构参考**（原型默认登录；无该正式状态画面） | 与 L1 共用原型布局/按钮几何；不虚构原型 R1 截图 |
| R2 | 候选域名注册默认 | `pairingEnabled=true`、`passkeyEnabled=false`、未登记域名；仅注册主按钮，简短提示“此域名需要在本机确认。”、帮助“如何注册？”；不显示登录 | 无 | 派生：同 R1；长域名说明换行；不显示其他来源/凭据状态 |
| R3 | 显式发起注册（创建中） | idle 有凭据点击次“注册 Passkey”或 R1/R2 主按钮 → `creating`；主按钮禁用“正在创建申请…”+ LoadingIndicator | 无 | 派生：高度保持 52、加载稳定；失败回 idle + 错误 Toast |
| R4 | 等待本机批准 | `stage=waiting`，`request != null`；标题“等待本机批准”、指引“请在本机 TUI 中批准此次申请。”、合成短编号 `123456`（mono 大号居中）、有效期；刷新恢复不重复创建 | 无 | 派生：居中块/标题/说明层级；短编号不截断；320 不溢出 |
| R5 | 输入配对码 | `stage=code`；标题“输入配对码”，label“配对码”，输入 `XXXXX-XXXXX`，主“兑换配对码”空/忙禁用 | 无 | 派生：冻结表单规格 46–52px 高/圆角 12/16px+、完整宽度、焦点可见；键盘/移动 |
| R6 | 配对码错误（就地 FieldError） | `CODE_INVALID`（合成 attemptsLeft=4）；输入下方 FieldError“配对码不正确，剩余 4 次尝试”，输入 `aria-invalid=true`、`aria-describedby`，保留输入/可编辑/焦点；不弹阻塞 alert | 无 | 派生：错误在字段下方、不跳动布局；操作级错误才用 Toast |
| R7 | 创建 Passkey（准备/创建中/恢复 enrollment） | `stage=enrollment`；options 加载中“正在准备…”禁用；就绪“创建 Passkey”；点击后“正在创建…”+ LoadingIndicator；恢复窗口说明“已恢复同一注册申请的注册窗口。” | 无 | 派生：按钮 52 高稳定、加载不闪烁、双击防重；失败 Toast 重试取 options |
| R8 | 注册未完成（拒绝/过期/失效/一般错误） | `stage=error`；标题“注册未完成”，错误说明，主“重新申请”；有凭据次“返回登录”；不自动重申请 | 无 | 派生：帮助面板同款结构化错误区（白底圆角 16 柔和阴影/危险图标或文字），长文案 320 换行；重新申请必须用户点击 |
| R9 | 帮助展开/收起 | L1 点击“无法登录？”、R1 点击“如何注册？”；`aria-expanded`/`aria-controls`（`login-help`/`register-help`）；展开面板复用 `.login-help-panel`；关闭 `inert` + `aria-hidden` 不占高不可聚焦；内容为简短分段/有序步骤 | **有**（`state=help`） | 展开态与原型对照：面板 padding/圆角/阴影/正文 13.5/21；键盘顺序/焦点可见；帮助语义与内容简洁 |
| A1 | 访问提示：工作空间尚未初始化 | `bootstrap.initialized=false` → AccessNotice `uninitialized`；标题/触发 pnpm run tui 说明；无认证请求 | 无 | 派生：Auth 居中壳/标题/正文/等宽命令可换行；无登录/注册 |
| A2 | 访问提示：回环 IP | HTTP 且 hostname `127.*`/`[::1]`；标题“请使用 localhost 访问”，说明，可点击同端口 localhost 链接（品牌色/下划线/焦点） | 无 | 派生：标题/说明/链接层级；320 长端口链接可点击不溢出；不泄露其他状态 |
| A3 | 访问提示：需要 HTTPS 域名（局域网 HTTP） | HTTP 非回环；标题“需要 HTTPS 域名”，说明明文 HTTP 不提供配对/登录/工作区访问 | 无 | 派生：长标题/说明 320 换行；无自动跳转 |
| A4 | 访问提示：当前域名不可用 | HTTPS 且 `pairingEnabled=false`、`passkeyEnabled=false` 且已初始化（停用/未启用来源等） → `https-disabled`；标题“当前域名不可用”，联系 TUI 核对来源 | 无 | 派生：同上；无自动请求；候选域名不进入此提示（进入 R2） |
| S1 | 服务不可用（首次/无可用已认证状态） | **仅**首次/bootstrap 请求失败，或首次 session 查询失败且不存在可用已认证会话状态（data undefined），或明确认证失效后的重查网络失败（不得显示旧工作区）；**不**包括已登录后台刷新临时失败；标题“无法连接本机服务”、稳定安全说明“请确认 Larness 正在运行。”、主“重试” | 无 | 派生：Auth 壳/标题/正文/主按钮 52；不显示异常原文/堆栈；重试成功按真实结果进入 L1/R1/A1-A4 或工作区（若已登录恢复场景见 §2.1） |
| S2 | 已登录（工作区） | `HomeRoute` session 有效 → `WorkspaceHome`/`AppShell`；阶段 1 不重设计工作区 | 原型工作空间属于后续阶段 | **非认证视觉对照**：旧工作区基线 0 差异；已登录后台刷新临时失败不卸载工作区（不是独立认证页；视觉/连续性由 §2.1 与阶段 0 验收覆盖） |
| S3 | 会话失效/凭据撤销后的认证入口 | 已登录后明确 `UNAUTHENTICATED`/会话失效/凭据被 TUI 撤销；卸载工作区、清理监听，再按**最新** bootstrap 显示：仍有同 RP 其他凭据→L1；该 RP 无有效凭据→R1；来源禁用→A4；候选域名→R2；状态未确定→启动/安全检查流程 | 无 | 最终画面用 L1/R1/A4/R2 检查；真实 Server 验证撤销当前凭据仍留其他有效凭据/撤销最后一枚等矩阵见 §4；不显示旧私有内容 |

### 2.1 已登录后台刷新临时失败（P1-01 边界，非认证页面状态）

- 已登录时，30 秒 session 后台刷新或 bootstrap 后台刷新遇到**暂时性网络错误/临时 5xx**，不得卸载 `WorkspaceHome`，不得丢失草稿/附件/文件编辑/终端/预览生命周期；不以本地缓存作为服务端授权依据；明确 401/`UNAUTHENTICATED`、撤销、来源禁用仍立即走安全失效流程；网络恢复后重新查询真实认证状态。具体临时连接异常的 UI 呈现方式待人类确认（spec Q7/Q15），阶段 1 不借此扩大为整个工作区重构。
- 该场景不是新的认证页面截图状态：其验收属于连续性/组件/E2E 行为断言（与阶段 0 153 测试、AppShell 基线一起）以及是否显示/隐藏连接提示的待确认 UI 规范；不得为测试而卸载工作区截图。

## 3. 视口、主题与矩阵

### 3.1 正式必测视口（九个，全仓一致）

| 类别 | 视口 CSS 像素 |
|---|---|
| 移动端 | `320×568`、`375×812`、`390×844`、`430×932` |
| 平板 | `768×1024` |
| 桌面端 | `1024×768`、`1280×800`、`1440×900`、`1920×1080` |

**附加特殊测试尺寸**（独立列出，不作为正式九视口集合）：`390×420`/`320×320`（软键盘缩减高度模拟）、`844×390`（横屏）、`1280×800` 或 `1440×900` 的 200% 缩放/文本放大、非零安全区覆盖（390×844 与 844×390）。不得在其他文档维护冲突的正式视口集合；如需额外检查（如 1600px）必须明确标为“可选附加检查”，不得替代九个正式视口。

### 3.2 主题命名与解析（避免文件覆盖）

| 主题标识 | 设置 | `prefers-color-scheme` 模拟 | 期望解析 | 截图/清单命名 |
|---|---|---|---|---|
| `light` | `larness.theme="light"` | 任意（分别测 light/dark 系统偏好也可） | `data-theme="light"` | `*-light` |
| `dark` | `larness.theme="dark"` | 任意 | `data-theme="dark"` | `*-dark` |
| `system-light` | `larness.theme="system"` | `light` | `data-theme="light"`，token 与 `light` 一致 | `*-system-light` |
| `system-dark` | `larness.theme="system"` | `dark` | `data-theme="dark"`，token 与 `dark` 一致 | `*-system-dark` |

> 显式 light/dark 与 system-light/system-dark 分别保存，文件名和 manifest 明确区分，不能用同一路径互相覆盖；系统主题的浅/深必须与对应显式主题 token 完全一致且无 `dark:` 媒体错配。

### 3.3 矩阵范围

| 矩阵 | 视口 | 主题 | 覆盖状态 |
|---|---|---|---|
| M1 核心原型对照 | 九个正式视口 | `light`、`dark`、`system-light`、`system-dark` | **L1、R1、S1**；原型仅有 L1/R9（帮助展开 R9 在 L1 中对照）；R1/S1 属于正式派生状态，用原型壳几何 + 正式状态规格验收，不虚构原型页 |
| M2 全正式认证状态矩阵 | 九个正式视口 | 每状态至少 `light`、`dark`；另在 `390×844`、`1440×900` 逐一验证 `system-light`、`system-dark` | L2–L4、R2–R8、R9、A1–A4；S1 已含 M1（补充 320 长错误）；R1 含 M1 |
| M3 特殊环境/交互 | 正式中至少 `320×568`、`390×844`、`768×1024`、`1440×900` + 附加特殊尺寸 | `light`、`dark`（关键项可加 system） | 200% 缩放/文本放大、软键盘缩减高度、非零安全区、长域名/IPv6/端口、长错误、禁用/加载前后布局稳定、焦点环、Toast 重试/关闭、帮助展开收起 |
| M4 旧页面基线回归 | `390×844`、`1024×768`、`1440×900`（旧工作区/资源）；旧共享组件按 DS-1 清单视口 | `light`、`dark` | 旧默认工作区、新会话入口、已有会话代表状态、文件编辑器、文件树、终端、预览、Dialog、ConfirmDialog、Button、Input、Toast、ErrorMessage（旧认证在 DS-6 前为历史对照，DS-6/7 后按新规格变化） |
| C1 组件视觉展示（Review 2） | 至少桌面 `1440×900`、移动 `390×844`、窄屏 `320×568` | `light`、`dark` | §6 公共组件隔离展示：基础按钮状态、输入/字段/错误、选择/切换、Dialog/ConfirmDialog/BottomSheet、Toast、页面标题/紧凑导航、分组列表/列表行/详情行、图标容器/状态指示/空态/错误态；长文本与关键交互状态 |

## 4. 双来源与来源变化验证（P1-03 / P1-04）

> 正式契约与实现已核对：Origin 是协议+主机+端口；Host 是 HTTP Host（含端口）；Hostname 是主机名；RP ID 为当前入口 hostname（localhost 或外部 HTTPS 域名，不提升父域、不含端口）；`bootstrap.passkeyRegistered` 按当前 RP 的有效凭据集合计算，`passkeyEnabled` 按当前入口与 RP 可用性计算；会话绑定签发时完整 Origin；候选域名 `pairingEnabled=true`、`passkeyEnabled=false`；已停用来源为最小 bootstrap；未确认 candidate 与 disabled 不得混淆。**禁止把不同 Origin 与不同 RP 视为同一概念，禁止推断不同端口一定不同凭据或同一 hostname 不同来源一定共享会话；实际行为以契约/真实实现测试为准。**

### 4.1 双来源验收矩阵（证据级别见 §4.2）

| 场景 | 验收方向 | 必需证据级别 | 关联状态/界面 | 预期（按正式契约，不被 mock 替代） |
|---|---|---|---|---|
| 来源 A 已注册，来源 B 独立未注册 RP | A 有当前 RP 有效凭据，B 无当前 RP 有效凭据且为已启用来源 | L3 + L4（真实 Server + 真实来源边界 + 虚拟认证器） | A → L1；B → R1 | A 显示登录主操作；B 显示注册主操作；不泄露 A 的凭据到 B |
| 来源 A 已登录，访问来源 B | A 浏览器会话 Cookie/Origin 绑定 A；B 独立来源 | L3 + L4 | B → 按 B bootstrap/session 结果（L1/R1/A4/R2 等） | 不把 A 会话当 B 权限；B 未授权不挂载工作区/不请求受限业务；服务端按 B 来源校验 |
| 来源 B 为候选域名 | B 未本机确认；`https-candidate` 仅公开壳/最小 bootstrap/配对申请/注册 endpoint | L3 + L4 | B → R2（仅显式申请） | 不显示登录主操作；刷新/挂载不自动申请；TUI/配对码注册验证成功前不启用来源、不签发业务会话 |
| 来源 B 被禁用 | 来源已登记但 disabled，入口 `https-disabled` | L3 + L4 | B → A4 | 显示对应访问限制提示；不发起申请/挑战/会话；不按新域名绕过重新注册；旧会话失效 |
| 同一 hostname、不同端口 | 两个不同 Origin（协议/端口不同）；RP ID 按同一 hostname；来源审批按完整 Origin 独立；会话绑定完整 Origin；浏览器 Cookie 不按端口隔离但服务端校验来源 | L3 + L4 + 必要 L2 诊断 | 按最新入口 bootstrap/session 结果 | 分别按 Origin/RP/Cookie/服务端契约验证；新端口来源须独立批准；不得假设共享会话或不同凭据；由真实 Server 测试记录实际结果 |
| 凭据属于其他 RP | 认证携带其他 RP credential 或在当前 RP 无匹配 | L3 + L4（虚拟认证器构造） | 当前来源 → L3（统一安全提示） | 登录失败统一提示，不泄漏 credential 是否存在/归属其他 RP/撤销/签名原因；不自动转注册 |
| 来源 A 撤销最后一个有效凭据 | 当前 RP 的 `listActiveCredentialsByRpId` 变为 0；当前会话/连接失效 | L3 + L4 | A → R1（`passkeyRegistered=false`） | 回到注册主操作；旧工作区/资源释放；无自动配对请求 |
| 来源 A 撤销部分凭据（同 RP 仍有其他有效凭据） | 被撤销凭据会话失效，但同 RP 仍存在其他设备/凭据 | L3 + L4 | A → L1（`passkeyRegistered=true`） | 回到登录入口而非误显示注册；不显示/推测其他设备凭据数量或撤销原因；不自动注册/创建新凭据 |
| 来源状态发生变化 | 启用→禁用/停用→重新启用，或另一来源注册，或来源版本变化 | L3 + L4；真实 TUI/本机 IPC 改状态 | 新 bootstrap 对应画面（A4/R1/L1/R2） | 不使用旧来源数据误判当前注册/登录能力；停用即时失效旧会话；重新启用旧会话不复活、原凭据可再登录；状态不确定时不提前显示错误入口 |
| 未授权访问来源 | 未登录/无有效 session 或入口无 workspace 能力 | L1 + L2 + L3 | 对应 L1/R1/A4/S1 | 不提前挂载工作区，不发起受限业务请求，不创建 WS；`AppShell.baseline A8` 保持 |
| 来源 A 凭据撤销/会话失效发生在已登录工作区 | 已登录后 TUI 撤销当前凭据；同 RP 可能有其他有效凭据 | 阶段 1 必验 L3 + L4，L5 真机证据按 Q13 发布前补齐 | 最新 bootstrap：L1 或 R1（或 A4/R2 若来源同时变化） | 立即卸载私有工作区释放监听/资源；按最新服务端状态决定登录/注册入口；不显示旧数据/秘密；刷新无自动申请 |
| 来源 A 撤销凭据后刷新/撤销+来源停用 | 刷新页面或同时停用来源 | L3 + L4 | 最新 L1/R1/A4/R2；状态未定按启动/安全检查 | 刷新不重放旧入口判断；停用来源显示 A4；不自动注册/新凭据 |

### 4.2 验证证据分级

| 级别 | 定义 | 可以证明 | 不能证明/限制 |
|---|---|---|---|
| L1 组件级合成数据 | Vitest/happy-dom/mock `bootstrap`/session/WebAuthn 响应 | 状态分支、UI 文案、无自动请求、存储/DOM 安全断言、组件可访问性 | 不证明真实来源判定、服务端 RP/Cookie/数据库行为；不得称为真实双来源认证 |
| L2 浏览器 route mock | Playwright 在测试/本地验收页拦截 `page.route` 合成响应 | 视觉夹具状态、长文案/窄屏/加载/帮助等确定性截图与几何 | 不证明真实服务端/来源/RP/会话行为；不得作为双来源正式证据 |
| L3 真实 Server + 真实来源边界 | 真实启动 Server（临时数据目录）+ 真实 HTTP/TLS 反代来源分类（localhost + 外部 HTTPS 来源/候选/停用、同 hostname 不同端口），真实 API/Cookie/CSRF/Origin 与会话 | 真实 bootstrap/session/来源能力/会话绑定/停用/撤销/文件资源隔离 | 若没有真实浏览器 WebAuthn 则只能证明 HTTP/服务端链路，不能单独证明浏览器认证 UI |
| L4 虚拟 WebAuthn 认证器 | Playwright Chromium CDP `WebAuthn` 虚拟认证器 + 真实 Server 注册/登录/撤销 | 真实浏览器认证 UI、Passkey options/verify、多凭据/撤销/登录/RP 行为 | 不等同真实硬件/系统密码管理器/移动设备 |
| L5 人工真实浏览器及真实设备 | 真实手机/桌面浏览器、真实系统密码管理器/Passkey、人工操作与截图/记录 | 真机输入、安全区、软键盘、系统认证弹窗、人工视觉与 UX | 若未执行必须如实写“未验证”，不能由 Chromium/虚拟认证器替代 |
| L6 尚未具备条件的未验证项 | 缺少真实设备/环境/证书/Docker 等导致未执行的条目 | 记录依赖、责任阶段与阻塞原因 | 不得自动视为通过，不得擅自降级阶段 1 门禁 |

> **重要**：合成 bootstrap 响应（L1/L2）即使模拟了 `passkeyRegistered=false/true`，也不等于完成真实双来源认证验证。DS-8 的正式门禁必须包含 L3+L4 的真实双来源证据（见 tasks DS-8）；L5 真机按 Q13 分阶段记录未验证/发布前补齐。

### 4.3 双来源真实隔离环境方案（DS-8 实施，阶段 1 门禁）

- **环境与前置**：沿用仓库 151/152 已有隔离模式（`scripts/smoke-unified.ts` 的临时同机双 TLS 域名 + 本机 IPC/附加 TUI、`scripts/verify-cross-host-caddy.mjs` 的容器 `node:24-bookworm` + `caddy:2.11.9` 可选）；真实 Server 使用 `mkdtemp` 临时数据目录和随机空闲端口；两个外部测试来源使用一次性自签证书 + Chromium `--host-resolver-rules`/`--proxy-server=direct://`/`ignore-certificate-errors`（或真实 Docker/Caddy 隔离容器），不修改系统代理/证书信任；测试域名仅用保留示例域（如 `a.example.test`、`b.example.test`，同 hostname 不同端口场景用受控测试端口），不访问公网/用户环境。虚拟认证器用 CDP（每来源/凭据独立），真实 TUI/IPC 通过既有测试夹具（`scripts/e2e-ipc.ts` 或测试期扩展的本机 IPC 辅助）完成批准/撤销/停用；不得改服务端权限/生产配置/契约来降低难度。
- **测试数据**：合成项目/会话/工作区数据，固定测试文案；禁止真实凭据/Cookie/pollToken/配对码进入证据；日志/证据只显示脱敏状态（如 `passkeyEnabled/passkeyRegistered/authenticated` 布尔、页面角色/文本断言、HTTP 状态码），不记录原始 Cookie/Token/配对码/credential ID。
- **流程**：①启动真实 Server + 测试反代 + 临时目录；②浏览器上下文 C1 访问来源 A 候选 → 刷新不申请 → 显式申请 → IPC/TUI 批准/手输合成配对码（仅内存）→ 虚拟认证器 A 注册 → 验证 A 启用、`passkeyRegistered=true`、登录后工作区；③浏览器上下文 C2 访问来源 B（独立未注册 RP）→ 验证 R1 注册主操作、不请求 A 的 session/不挂载 A 工作区；④按矩阵依次验证候选仅申请、停用提示、同 hostname 不同端口、跨 RP 统一失败、TUI 撤销当前凭据仍有其他有效凭据（注册第二凭据/设备）→ L1、撤销最后一枚 → R1、来源停用 → A4、网络/来源变化后重新 bootstrap、未授权不挂载/无受限请求；⑤记录请求计数/无自动注册/无未授权业务请求/无秘密；⑥清理临时进程/容器/证书/数据目录并确认退出码 0。
- **失败处理与阻塞**：任何环境依赖缺失（Docker 未运行、OpenSSL/临时端口/Chromium CDP 不可用、宿主网络限制）必须在 `acceptance.md` 记录具体失败原因、命令输出与解决条件，DS-8 保持未完成/阻塞；**不得自动改为仅 L1/L2 mock 验收通过**。若真实环境存在契约无法支持的场景（例如同 hostname 不同端口行为与预期不符），停止并提交规格/实现差异，不修改生产契约或服务端来迁就测试。人工真实设备（L5）按 Q13 分阶段记录；阶段 1 工程收口门禁至少需 L3+L4 全矩阵通过。
- **对应状态**：双来源矩阵覆盖 L1/R1/R2/A4/L3/S1 及 S3 撤销路径；视觉截图如截取真实双来源页面，仅保存脱敏页面图与 manifest，不保存登录态 Cookie/存储值。

## 5. 截图与对照机制

### 5.1 采集方式与基线构建环境（P2-01 修订）

1. **正式旧页面基线**：必须基于 **production build**（`pnpm build` 后用构建产物与正式服务器/静态托管正常入口，或与 `test:e2e:prod` 相同的同源内置 dist 模式）采集。Vite 开发服务仅用于调试和开发过程中的快速检查，不能作为最终零像素回归基准。
2. **基准提交选择**：使用未修改业务界面的确定提交，可采用 `0f6c0d2`，或经审查后仍与其业务代码一致的规划提交；必须记录实际基准 commit SHA，不能只按提交时间推断；采集前验证 `apps/`、`packages/` 等与视觉相关的源码无差异（如 `git diff --stat 0f6c0d2..<baseline-commit> -- apps packages` 无业务源码差异，文档/规划提交不计）。DS-1 采集前若发现业务源码差异，停止并确认新基准，不直接继续。
3. **原型参考图**：Playwright Chromium 打开 `docs/prototypes/ui-redesign/v3.2.1/prototype.html?screen=login&embed=1&theme=<light|dark>`（帮助展开用 `state=help`），按九个正式视口与浅/深主题采集；不改冻结原型。**冻结原型仅有 L1 登录默认与 R9 帮助展开可对照，其它正式状态无原型画面，使用正式状态规格验收，不伪造原型图。**
4. **正式页面截图**：
   - 默认/真实流程状态优先由正式 production build + 真实 Server/虚拟认证器采集；真实双来源流程按 §4.3 单独验证。
   - L2–L4、R3–R8、A1–A4、S1 等中间/异常状态由验收脚本在独立测试/本地验收环境用 Playwright 请求拦截夹具固定（具体接口覆盖见 §5.2）；**不得**在生产代码增加 mock 分支、演示参数或测试后门；不得新增用户可见组件展示路由。
   - 截图前通过 `addInitScript` 设置 `larness.theme`；等待字体/布局稳定/动画结束（必要时 `reducedMotion:"reduce"` 或仅对截图夹具禁用动画 API）；固定 locale/timezone/日期控制（用夹具时间或固定 systemTime；不在 UI 中使用当前真实时间作为可变截图内容，短编号/有效期合成固定）；对动态内容按预定义 mask 区域遮蔽。
5. **输出目录与命名**：
   - 正式证据：`specs/154-web-design-system-auth/evidence/<round>/<state>-<width>x<height>-<theme-token>-<formal|proto>.png`；`theme-token` 为 `light`/`dark`/`system-light`/`system-dark`，避免覆盖。
   - 清单：`manifest.json` 记录日期、基准/候选 commit SHA、浏览器与 Chromium 版本、OS、Node 版本、pnpm 版本、字体/字体加载状态、viewport、deviceScaleFactor、locale、timezone、主题设置、解析后 `data-theme`、prefers-color-scheme、reduced-motion、日期/时间控制方式、夹具类型（real-server / local-prod-route-mock）、状态/预期请求计数、mask 规则、截图脚本版本或提交、图片路径与哈希、对比结果/人工签核；不含秘密。
   - 几何/对比度报告：`geometry-report.json` 记录每个元素的 actual/expected/tolerance、计算样式颜色（含合成）、对比度分类与结果；由实际浏览器计算样式采集。
6. **稳定性与确定性**：同一环境、同一 build、同一夹具下连续采集至少 **2 次**，两次截图需哈希/像素一致（动态预定义 mask 区域除外）；manifest 记录两次结果。环境确定性字段至少覆盖上述清单全部项；脚本版本/提交写入 manifest 并与图片关联。不得在出现差异后临时扩大 mask 掩盖回归；若确需改 mask，作为审查项记录原因并重新采集全部受影响状态。
7. **工具位置（实施时落地，本轮不创建）**：`scripts/visual-auth.mjs`（或同职责脚本，Playwright 从 `@playwright/test` 导入）负责状态夹具、正式/原型/组件隔离展示截图、几何/对比度采集、manifest 与旧基线比较；`e2e-auth/auth-layout.spec.ts` 与双来源测试 spec 负责真实 Server 几何/焦点/无溢出/双来源验证；Python Pillow 或可用只读图像比较工具可计算像素差异（环境依赖写入记录）；不引入 Storybook 或新生产依赖、不进入产品包。

### 5.2 视觉夹具请求拦截与会话模式（P2-02 修订）

> 不使用 `**/api/pairing/*`、`**/api/webauthn/*` 这类单星号 glob 描述作为实现依据（Playwright glob 的 `*` 不跨 `/`，无法覆盖 `/api/webauthn/registration/options` 等多级路径）。实现时必须对 URL **pathname** 使用精确字符串、正则（如 `^/api/webauthn/registration/(options|verify)$`）或路径分段判断，并校验 HTTP 方法；查询参数在 pathname 判断后单独记录/忽略；动态 `requestId` 使用明确模式（如 `^/api/pairing/requests/([A-Za-z0-9_-]+)$`，捕获并校验与当前合成申请一致）。Playwright 使用 `page.route((url) => predicate(url), handler)` 或正则匹配，不依赖脆弱 glob。

**视觉夹具接口覆盖表（只用于测试/本地验收，不进入生产代码）：**

| 路径（按 pathname） | 方法 | 动态参数 | 对应状态/场景 | 合成响应/行为 | 预期调用次数 | 未预期请求处理 | 允许真实网络访问 |
|---|---|---|---|---|---|---:|---|---|
| `/api/bootstrap` | GET | 无 | 各状态来源/初始化/凭据布尔组合 | 合成 `BootstrapData`（仅布尔/版本/测试来源，无秘密）；可按状态延迟 gate | 初始化至少 1 次；重试/失效按测试断言 | 记录并立即 abort/fail 测试；不得透传真实后端 | 否（route-mock 模式） |
| `/api/auth/session` | GET | 无 | 未登录/已登录/首次失败等 | `401 UNAUTHENTICATED` 或合成 `SessionData`（合成 csrf/sessionId，仅测试不真实）；首次失败返回 500/网络 abort | 未登录 1 次；已登录 1 次；首失败后重试按断言 | 记录并 abort/fail；不得透传 | 否（route-mock 模式） |
| `/api/pairing/requests` | POST | 无 | R3 创建中/R4 等待 | 201 合成 `{requestId: "req_fixture", shortCode:"123456", pollToken:"poll-fixture-only", expiresAt}`；仅测试占位，不用于真实会话 | 仅用户显式点击 1 次（双击仍 1 次） | 未点击时出现即 fail；异常 abort/fail | 否 |
| `/api/pairing/requests/:requestId` | GET | requestId（正则捕获，校验合成值） | R4 等待/停止轮询/拒绝/过期 | 合成 `{status:"pending"|"approved"|"enrollment_pending"|"denied"|"expired"|"redeemed", expiresAt}`；可 Promise gate 固定状态 | 进入等待后按 2s 轮询断言；页面切换/卸载停止 | 不匹配 requestId 或额外请求 fail | 否 |
| `/api/pairing/redeem` | POST | 无 | R5/R6/R7 | 200 `passkey_required` 合成 enrollmentExpiresAt，或 400 `CODE_INVALID`（合成 attemptsLeft=4）等指定错误 | 表单显式提交 1 次；错误后再次提交 1 次 | 相同路径错误方法/未提交请求 fail | 否 |
| `/api/webauthn/registration/options` | POST | 无 | R7 准备/options 成功/失败 | 合成 options（rp id `localhost`/测试域名、challenge 仅合成），可 gate | enrollment 恢复加载 1 次；重试触发新 1 次 | 额外请求 fail | 否 |
| `/api/webauthn/registration/verify` | POST | 无 | R7 创建中/失败/成功 | 201 合成 session 响应或指定错误（`CHALLENGE_EXPIRED`/`PASSKEY_REGISTRATION_FAILED`/`ENROLLMENT_EXPIRED`/`ORIGIN_INVALID`） | 点击创建 1 次；防重双击仅 1 次 | 未点击出现 fail | 否 |
| `/api/webauthn/authentication/options` | POST | 无 | L2/L3 登录 | 合成 options（合成 challenge）；失败时 500 指定 | 点击登录 1 次；重试新 options 1 次 | 额外请求 fail | 否 |
| `/api/webauthn/authentication/verify` | POST | 无 | L2/L3/L1 成功 | 200 合成 session 或 401 `PASSKEY_AUTH_FAILED` 或 410 `CHALLENGE_EXPIRED`（按共享错误码映射） | 点击登录 1 次；重试 1 次 | 未点击 fail | 否 |
| `/api/auth/logout` | POST | 无 | 可选独立状态（不用于认证主视觉除非测试） | 204 | 显式退出 1 次 | 意外请求 fail | 否 |
| `/ws`（WebSocket） | Upgrade | 无 | 仅确认认证页不建立连接 | 测试中阻止/记录连接；若出现 fail 断言 | 认证页 0 次 | 记录失败；不得连接真实服务器 | 否 |
| `/api/projects`、`/api/sessions`、`/api/models`、其他 `/api/*` | 任意 | 无 | 确认未授权/认证页不发起业务请求 | 不提供成功合成响应 | 认证页应为 0 次（除非明确测试已登录工作区状态） | 未声明即为 unexpected，abort/fail 测试；真实 Server 模式除外 | 否（认证页视觉夹具） |
| 静态资源（本地 JS/CSS/font/Monaco/xterm chunk、`/favicon.svg`） | GET | 资产哈希 | 正式构建加载 | 由本地 production build/静态服务提供 | 正常加载 | 只允许本地 build origin；外部域名/CDN 不允许 | 仅本地静态文件，不发外部网络请求 |

**强制规则：**

1. route-mock 模式下所有 `/api/*` 与 `/ws` 请求必须经过声明夹具；未声明请求记录、abort 并使验收失败，**不得静默透传真实认证服务**。
2. 视觉模拟模式与真实 Server E2E 模式严格分开：视觉 route mock 仅用于确定性截图；真实认证/双来源用 L3+L4 模式；生产构建/浏览器不得因测试进入 mock 分支。
3. 合成响应不得包含真实 pollToken/Cookie/凭据/配对码/主机信息/用户项目数据；配对码/短编号/pollToken 使用固定合成占位并在文档标注非真实；合成 session 不实际写入浏览器有效 Cookie 认证流程（认证页视觉无需真实 cookie）。
4. 夹具状态须声明并断言**请求次数、响应状态码、预期页面状态**；加载中/创建中/等待状态通过 Promise gate/未决请求控制，**禁止固定 `sleep` 伪造状态**；超时用测试框架显式等待 DOM 状态。
5. 发现页面发出未预期认证请求（如自动注册申请或自动 options）时，测试必须失败，不能把未预期响应补进夹具让其通过。

### 5.3 几何尺寸对照区域（硬约束）与动态内容处理

以下尺寸/间距/配色需在 M1/M2 用浏览器 `getBoundingClientRect`/`getComputedStyle` 断言，并作为人工对照重点（容差见 §5.4）：

1. **页面与居中块**：认证页 `--ds-bg-page`（浅 `rgb(245,246,248)` / 深 `rgb(16,17,20)`）；内容块 `width: min(100%, 360px)`，在 390 宽因左右 padding 24 得 `342px`，在 1440 宽 `360px`；块相对视口水平居中（±1px）。短内容（L1/R1/A1–A4/L3/L4/S1）垂直居中并应用 `translateY(-3vh)`，相对原型扣除已移除 `.demo-note` 后的中心位置容差 ±4px；**长内容/短视口不强制垂直居中**：允许从顶部安全区+28px 开始正常文档流滚动，内容宽度上限仍 360px，不裁切标题/操作、不横向溢出；不以固定高度裁切实现居中。
2. **Logo**：容器 `64×64px`、圆角 `19px`、背景 `--ds-bg-content`；内折叠页 SVG `34×34px`；浅/深阴影使用 token-mapping `--ds-shadow-auth-logo` 对应值。
3. **标题/域名**：标题 28/36、600、字距 `-0.025em`、与 Logo 上间距 22；域名 15/22 次级文字色、上间距 6；居中；`window.location.host`（含非默认端口/IPv6 方括号）长文本安全换行 `overflow-wrap:anywhere`，不横向超出块宽。标题长文本允许 balance 换行，不截断。
4. **操作组**：与域名区域上间距 36；主按钮宽 100%、高 52、圆角 15、文字 16/22/500、背景 `--ds-action-primary`、文字 `--ds-action-primary-ink`、阴影 `--ds-shadow-auth-primary`；次按钮宽 100%、高 46、圆角 13、透明底、文字 `--ds-brand-text` 15.5/22/500、与主按钮间距 8；图标（若）18–20、gap 8。长按钮文案（如“使用 Passkey 登录”）允许自然换行或完整显示，不裁切/不溢出不强制固定单行截断。
5. **悬停/按压/禁用/焦点**：主 hover `--ds-action-primary-hover`、active `scale(0.985)`（缩减动效无动画）；次 hover `--ds-bg-selected`；过渡用 `--ds-duration-*`；禁用保持 52/46 尺寸、文字可读、`cursor:not-allowed`、不触发点击；焦点环 2px `--ds-focus-ring` + offset 2px 对相邻背景 ≥3，不得被全局 `:focus-visible{outline:none}` 隐藏。
6. **帮助区**：toggle 最小高 44、圆角 10、14/20/500、次级文字色、图标 15、与次按钮上间距 10；`aria-expanded`/`aria-controls`；展开面板与 toggle 间距 2、padding `14px 16px 15px`、圆角 16、背景 `--ds-bg-content`、阴影 `--ds-shadow-soft`、正文 13.5/21/400 左对齐、`text-wrap:pretty`；收起 `grid-template-rows:0fr`/`inert`/`aria-hidden` 不占高、不可聚焦；展开高度导致内容超出视口时整页滚动而非裁切。
7. **派生状态区（正式新增，冻结 token 衍生）**：
   - 状态主标题沿用 Auth 标题 28/36/600；320 长标题可 balance 换行居中，不溢出；说明 13.5/21 次级文字色，最大宽度不超内容块；多段间距 8–12。
   - 配对码表单：label 13/18/500 次级文字色左对齐；输入宽 100%、高 52（触控 ≥44）、圆角 12、背景 `--ds-bg-content`、边框 1px **`--ds-border-interactive`（若 Q14 确认候选；未确认前按待定记录不实现旧原值冒充达标）**、mono 20/28、字距 `.12em`、padding 12/14；焦点边框/外圈 `--ds-focus-ring`/`--ds-focus-halo`；`aria-invalid=true` 边框 `--ds-danger` + FieldError 文字；错误紧贴输入下方 6、12.5/18、`--ds-danger`、左对齐、不改变输入/主按钮宽度；主按钮仍 52、与输入间距 16。
   - 结构化说明/错误面板：背景 `--ds-bg-content`、圆角 16、阴影 `--ds-shadow-soft`、padding `14px 16px 15px`、正文 13.5/21；错误图标/文字 `--ds-danger`；无新增装饰渐变/大横幅。
   - 加载指示器：按钮内 14–16、与文字 gap 8；宽/高与静态态一致无布局跳变；`role="status"` 或等价可访问文本；reduced motion 下不无限旋转/提供静态状态文字。
   - 状态切换（idle→creating→waiting→code→enrollment→error）不横向跳动；内容块水平居中、宽上限 360；长内容纵向增长整页滚动、不固定截断。
8. **Toast（错误/重试/取消）**：遵循 [ui-feedback.md](../../docs/architecture/ui-feedback.md) 与 `Toast.test`：body 级提示层、顶部浮动、不占布局、单条替换、`z-[360]`、`top-14`；新外观使用新 token/圆角/文字/阴影；error 保持到关闭；`retry`/关闭可键盘到达；移动端命中区 ≥44；320 长文案换行不越界；不遮挡当前主要操作到无法操作（可关闭/重试/滚动）。文字/操作对比度按 §2.2 分类。
9. **全屏异常页（AccessNotice / AuthErrorState / Unsupported）**：同一 Auth 居中块/标题/正文/操作体系；不显示旧白卡片边框/阴影；localhost 链接品牌色可点击可见焦点；命令提示等宽可换行；无横向滚动、无自动请求。
10. **滚动与边界**：任意视口 `document.documentElement.scrollWidth <= clientWidth + 1`；短内容居中，超过视口时从安全区顶部+28 开始可滚动、不裁切标题/操作；200% 缩放/文本放大所有操作可达；安全区覆盖时 padding 公式生效；软键盘缩减高度时输入与主操作可滚动可见。
11. **加载/启动**：认证加载不显示旧骨架/假数据；正式 `index.html` 启动层衔接不出现错误布局/白屏；S1 时启动层退出后展示错误页。
12. **焦点顺序与交互**：L1 键盘顺序按新设计：主登录 → 次注册 → 帮助 toggle → 帮助内部（仅展开时）；R1：注册主按钮 → 帮助；非 idle 有凭据时返回登录按次操作位置；焦点环可见；help 收起跳过内部；disabled 控件不接收 Tab/激活；错误后按钮恢复可用，焦点不丢到 body；每条变化需新的明确键盘路径验收（详见 Q12）。

### 5.4 允许差异、容差与禁止事项

**允许差异**（须在验收记录写明并确认不破坏层级/几何）：

- 正式文案与原型不同：使用“Passkey”而非原型“通行密钥”，说明按真实 TUI 批准与配对码流程；保留既有可访问名称（“使用 Passkey 登录”“注册 Passkey”“兑换配对码”“创建 Passkey”“重新申请”“返回登录”“重试”“配对码”）。登录标题采用原型已有的“欢迎使用 Larness”；按 2026-12-21 人类授权文案精简原则（§1.7/spec §9.1），移除首屏 Face ID 说明并移入“无法登录？”帮助，注册/候选/等待/配对码/创建 Passkey 使用简短提示与分步帮助，异常页去掉重复说明；不虚构能力、不泄露内部 RP/Origin/Challenge/Enrollment 术语，不删除真实状态、安全/恢复信息或可访问名称。
- 实例/域名副标题显示 `window.location.host`（含非默认端口/IPv6 表达）；原型固定 `larness.local`；实际字符串长度/换行不同，不改变 15/22 样式与居中层级；不用于授权判断。
- 原型底部 `.demo-note` 不迁移；无该说明导致垂直居中位置相对原型偏移，容差 ±4px 或按相对居中公式；正式不复制原型演示文案。
- 真实状态文案（短编号/有效期/错误原因/attemptsLeft/拒绝/过期）长度可变；长错误换行可滚动，不截断关键操作；真实内容增长不要求保持固定卡片高度或强制垂直居中（只要求宽度/几何硬约束/无溢出/操作可达）。
- 字体栅格化、抗锯齿、滚动条、浏览器原生光标/密码管理器提示等亚像素差异；不据此放开尺寸/间距硬容差。
- 原型工具条区域不比较；真实系统 Passkey 弹窗不在页面截图内，取消/失败结果在 L3/R7/R8 验证。
- 加载/悬停/按压/焦点态需确定性夹具固定，动画中间帧不作像素对照；系统主题浅/深与对应显式主题 token 一致，OS 原生控件高光允许差异但自有元素必须一致。
- 对比度候选值（Q14）确认前不得将未确认候选写成已实现；若人类选择不同达标方案，更新 token-mapping 与截图基准并保留可追溯记录。

**禁止**：不得因差异临时扩大 mask/放宽几何或对比度阈值/覆盖历史基线；任何需要接受的旧页面视觉变化必须先停止并请求独立审查与人类确认；不得在 Chromium 模拟未通过真机时声称真机通过；不得用修改旧页面 token 解决新组件对比度问题。

### 5.5 人工必须确认的区域

DS-8 人工审查需逐项在截图与原型/规范间确认并签名：Logo 尺寸/位置/圆角/投影；页面标题与实例域名层级/留白；主/次操作按钮尺寸/圆角/颜色/间距；帮助入口与展开面板；输入框/字段错误/短编号/创建/加载/禁用；注册与登录主次切换；A1–A4/S1 标题/说明/链接；320 窄屏换行与留白；深浅主题对比度；320/390/768/1024/1280/1440/1920 的视觉平衡；组件整体设计语言（Review 2）；双来源矩阵页面状态（人工真实浏览器证据）；旧页面未迁移区域无任何样式污染。只有人工确认 + 自动几何/可访问性/双来源/回归断言均通过才可完成 DS-8；未测项按 §7 标记。

## 6. 公共组件隔离视觉展示要求（P2-03）

后续实施需具备隔离的组件渲染与视觉验收能力（仅用于测试/本地验收环境，**不新增生产路由、不创建对用户开放的组件演示入口、不引入 Storybook 等新依赖、不改构建配置**；可复用测试夹具/Playwright 本地测试页并明确排除生产构建）：

- **必须能集中查看/截图**的组件组：基础按钮及默认/hover/active/disabled/loading/focus；输入、字段、帮助、错误（含 `FieldError`）；选择与切换（Checkbox/Radio/Switch/FormSelect/DropdownMenu/Hint/Tabs）；Dialog/ConfirmDialog/BottomSheet 与 Toast/确认交互；PageHeader/CompactNavigation；SectionHeader/GroupedList；ListRow/DetailRow；IconContainer；StatusIndicator；EmptyState；ErrorState。
- **展示条件**：浅色、深色、桌面端与移动端（至少 1440×900/390×844，窄屏 320×568 关键组件）、长文本/长域名/长错误、关键交互状态（hover/selected/focus/error/disabled/loading/展开）、减少动效；图标/状态/空/错误组件需同时展示语义文字确保不只靠颜色。
- **验收**：DS-5a/DS-5b 各组件独立状态、测试与视觉展示证据；Review 2 在 DS-2/3a/3b/4/5a/5b 完成后以隔离展示/截图证据统一评审整体设计语言；仅组件代码存在和单元测试通过不能宣布视觉验收完成。隔离展示不得替代正式页面 M1–M4 与双来源验证。

## 7. 旧页面视觉基线回归与 DS-1 必采清单（P2-01 统一口径）

### 7.1 DS-1 必采基线清单（所有必须项缺一不可；未采集阻塞 DS-1，不能标未覆盖后继续）

| 项目 | 必须采集 | 场景/代表状态 | 所需视口 | 所需主题 | 测试数据来源/夹具类型 | 进入 M4 零像素回归 | 允许视觉变化起始任务 | 无法采集时是否阻塞 DS-1 |
|---|---|---|---|---|---|---|---|---|
| 默认工作区 | 是 | 旧 `WorkspaceHome` 默认项目/会话、待处理面板/输入栏（合成 fixture） | 390×844、1024×768、1440×900 | light、dark | Mock/local production build 或隔离真实数据；固定合成 fixture | 是（到阶段 6 前 0 差异） | 否（阶段1不改） | **阻塞** |
| 新会话入口 | 是 | 旧新会话/空状态（默认工作区或项目新会话） | 390×844、1024×768、1440×900 | light、dark | 合成 fixture/隔离数据 | 是 | 否 | **阻塞** |
| 已有会话代表状态 | 是 | 旧已有会话（含消息/执行过程/用量行等固定状态） | 390×844、1024×768、1440×900 | light、dark | 合成 fixture/隔离数据 | 是 | 否 | **阻塞** |
| 文件编辑器 | 是 | 旧 `FileWindow` Monaco 打开固定文件、未修改态 | 390×844、1024×768、1440×900 | light、dark | 隔离临时项目/合成 fixture；不接触用户项目 | 是 | 否 | **阻塞** |
| 文件树 | 是 | 旧文件区目录展开/选中固定节点 | 390×844、1024×768、1440×900 | light、dark | 隔离临时项目/合成 fixture | 是 | 否 | **阻塞** |
| 终端 | 是 | 旧终端窗口固定合成输出/标签 | 390×844、1024×768、1440×900 | light、dark | 隔离临时 PTY/合成输出；不接真实用户 shell 历史 | 是 | 否 | **阻塞** |
| 预览 | 是 | 旧预览窗口固定本地占位/已登记服务画面；避免真实外网 | 390×844、1024×768、1440×900 | light、dark | 隔离临时本地静态服务或合成 fixture | 是 | 否 | **阻塞** |
| 旧认证登录入口 | 是 | 旧 `AuthScreen` idle 有凭据（旧白色卡片、右上注册入口） | 390×844、1440×900（可扩九视口） | light、dark | local production build + route mock 或真实 Server 虚拟认证器 | DS-2～DS-5b 期间是；DS-6 后转历史对照（新认证按 M1/M2） | **DS-6** | **阻塞 DS-1（作为历史基线）；DS-6 后不阻塞** |
| 旧认证注册入口 | 是 | 旧 `AuthScreen` idle 无凭据/候选域名 | 390×844、1440×900 | light、dark | 同上 | DS-2～DS-5b 期间是；DS-7 后历史对照 | **DS-7**（DS-6 若为保持旧注册阶段可用仅最小包装需记录，不视为目标） | 同上 |
| 旧访问提示 | 是 | 旧 `AccessNotice` 代表（如 https-disabled 或 loopback-ip，固定合成 bootstrap） | 390×844、1440×900 | light、dark | route mock/local prod | DS-2～DS-5b 期间是；DS-6/7 后历史对照（新提示按 A1–A4） | DS-6/7（按实现范围） | 同上 |
| Dialog | 是 | 旧 `Dialog` 默认代表（如重命名/项目弹窗，固定合成） | 390×844、1440×900 或 DS-1 记录的统一旧组件视口 | light、dark | 隔离测试夹具/本地构建旧路由固定场景 | 是（旧 legacy 默认直到阶段 6） | 否（仅新外观 opt-in） | **阻塞** |
| ConfirmDialog | 是 | 旧 `ConfirmDialog` 默认代表（普通/危险各一） | 同 Dialog | light、dark | 隔离测试夹具 | 是 | 否 | **阻塞** |
| Button | 是 | 旧 `Button` 各 legacy variants/sizes 代表（独立展示夹具） | 统一旧组件视口（至少 1440×900，可选 320） | light、dark | 隔离测试夹具，不进生产路由 | 是 | 否 | **阻塞** |
| Input | 是 | 旧 `Input` field/bare 代表（独立展示夹具） | 同上 | light、dark | 隔离测试夹具 | 是 | 否 | **阻塞** |
| Toast | 是 | 旧 `Toast` success/error/retry 代表（独立展示夹具或安全旧流程） | 同上 | light、dark | 隔离测试夹具，固定合成文案 | 是 | 否（v321 opt-in 不改旧默认） | **阻塞** |
| ErrorMessage | 是 | 旧 `ErrorMessage` 代表（Toast error 别名） | 同上 | light、dark | 隔离测试夹具 | 是 | 否 | **阻塞** |

> 旧必采项无法稳定采集时：先定位环境/夹具问题；必须列的项不得以“未覆盖”跳过 DS-1。仅当项本身被标为“可选”才可记录未采集且不影响门禁；当前必采表全部必须。旧组件隔离展示方式限定本地验收/测试夹具，不新增生产路由。

### 7.2 零像素差异前置条件与比较规则

- 适用条件：相同 production build 模式、相同浏览器/Chromium 版本、相同 OS/字体/字体加载状态、DPR/视口/主题/prefers-color-scheme/reduced-motion/locale/timezone/日期控制、相同合成内容与业务状态、相同预定义动态区域 mask、相同截图区域与对比度/像素比较参数；对比有效区域不得出现视觉变化。
- 基线提交、环境、manifest、两次采集稳定性按 §5.1 记录；Pillow/等效工具报告记录 `bbox`、`changed_pixels`、`max_channel_diff` 等。
- 如果环境不同导致截图不可直接比较：重新建立可比环境并重采双方基线（不覆盖历史基线，保留轮次）；或明确报告环境差异与原因，不能把不可比当 0 差异，也不能放宽阈值。
- 任何需要接受的旧页面视觉变化必须先停止并请求独立审查和人类确认；不得自行覆盖历史基线、不得直接放宽差异阈值。
- DS-2～DS-5b 后旧页面及旧组件 legacy 默认基线 **0 差异**；DS-6/7 后旧认证按新规格变化，旧工作区/资源/旧共享组件仍 **0 差异**；DS-8 汇总并记录 M4 结果及未验证项。

## 8. 主题、可访问性、触控与响应式检查清单

### 8.1 自动化检查

| 检查 | 方法 | 通过条件 |
|---|---|---|
| Token 解析 | 浅/深/系统设置下读取 `getComputedStyle(html).getPropertyValue('--ds-*')` 与 token-mapping 期望表比对 | 值一致（含 Q14 确认后的候选）；`data-theme`/`color-scheme` 正确；无第二套主题状态；Portal 继承正确 |
| 尺寸/间距几何 | Playwright 对 §5.3 元素 `getBoundingClientRect`/computed style；容差一般 ±1px（原型垂直基准扣除 demo-note 后 ±4px；长内容允许滚动增长） | 硬约束通过；无内容裁切/重叠/横向滚动 |
| 对比度 | 用浏览器实际计算样式解析前景/背景并按 alpha 合成；按 token-mapping §2.2 分类与阈值，覆盖 light/dark/system、hover/selected/focus/error 与半透明 | 普通文字 ≥4.5（大文本 ≥3）；需识别交互非文本 ≥3；装饰/禁用等按分类记录不强制；不得取整或放宽阈值 |
| 键盘与焦点 | 逐项 Tab、Enter/Space、帮助展开/收起、Toast 重试/关闭、错误状态焦点、焦点环 computed outline/ring；按新焦点路径断言 | L1 主登录→次注册→帮助（展开内部）, R1 注册→帮助；无焦点丢失/陷阱；disabled 不可聚焦；焦点环可见且相邻背景 ≥3；帮助关闭不可聚焦 |
| 可访问名称/语义 | `getByRole`/`getByLabel`、ARIA 属性、标题唯一 | 名称与 spec §11 一致；`aria-expanded/controls`、`aria-invalid/describedby`、`role=status/alert`；状态不只靠颜色；图标装饰 `aria-hidden` |
| 触控目标 | `pointer: coarse`/移动视口量测 bounding box/命中区 | 主按钮 52、次按钮 46、帮助 ≥44、输入 ≥44、图标按钮命中 ≥44、Toast 操作 ≥44；相邻不重叠 |
| 加载/禁用稳定 | Promise gate 固定 idle/busy，比较矩形/布局 | busy/disabled 不改变宽高与页面左右位置；属性正确；双击不重复请求（组件/E2E 断言） |
| 软键盘/安全区/缩放 | 附加视口高度 `390×420`/`320×320`；覆盖 `--ds-safe-*` 47/34/24/24 测 390×844 与 844×390；200% 缩放/模拟 | 输入/错误/主操作滚动可达不被遮挡；安全区公式生效；200% 无横向滚动可操作；真实设备未验证明确记录 |
| 旧页面基线 | DS-1 production build 基线 vs DS-2～DS-5b/DS-8 同环境截图 | M4 必采项逐像素有效区域 0 差异；任何无法解释差异阻塞并回退/审查；旧认证仅在 DS-6/7 后按新规格 |
| 组件隔离展示 | Review 2 的 C1 组件展示截图/清单 | 所有列出的组件组覆盖浅/深/桌面/移动/长文本/关键状态；无旧页面样式污染证据 |
| 双来源真实验证 | L3+L4 真实 Server+来源边界+虚拟认证器按 §4 矩阵 | DS-8 必须全部通过并记录脱敏证据；L1/L2 仅合成不能替代；失败/阻塞不降级门禁 |
| 秘密扫描 | 夹具响应、DOM、存储、截图元数据、manifest、验收记录 grep/测试断言 | 不含真实 Cookie/Token/配对码/pollToken/API Key/真实主机名/用户数据；合成占位固定白名单 |

### 8.2 人工/真机清单（未做不得标通过）

- **阶段 1 工程收口门槛（Q13 已于 2026-12-20 确认）**：Chromium 正式视觉矩阵（M1–M3）、浅/深/跟随系统、旧页面基线回归、组件交互/状态测试、真实 Server 认证流程、**正式双来源认证验证（L3+L4）**、现有三套 E2E、构建与项目质量检查、键盘/可访问性自动化、人工视觉并排评审、实际未验证项登记。
- **正式发布前补验门槛（Q13 已确认；未测不标通过）**：真实 iPhone Safari（动态地址栏/安全区/软键盘/文本放大/Passkey 系统弹窗取消/失败/返回刷新）、真实 Android Chrome（动态视口/软键盘/返回手势/密码管理器/横屏）、真实系统 Passkey 注册/登录/取消/恢复、横竖屏、刘海屏/底部安全区、VoiceOver/TalkBack/NVDA 读屏、200% 浏览器缩放/高对比度/色弱、Firefox/Safari 桌面及其他目标浏览器。若阶段 1 没有真实设备，保留明确未验证清单、后续责任阶段与验收条件；阶段 1 是否可在真实设备尚未全部验证时收口由 Q13 人类确认，禁止将模拟写成已通过。
- 记录必须写明浏览器/OS/版本、commit、视口/主题/状态、操作、预期、实际、证据路径与状态分类（已验证通过 / 自动化模拟通过 / 人工检查通过 / 尚未验证 / 验证失败 / 待人类接受的差异）。

## 9. 验收通过条件与记录模板

### 9.1 通过条件（DS-8 必须全部满足，否则保持未完成并记录阻塞）

- 运行 `pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`，结果/环境/未跑范围如实记录；
- 认证既有安全/行为测试全部保留通过（含真实 Server 虚拟认证器流程、阶段 0 153 连续性回归不被削弱）；新增组件/状态/键盘/错误/布局/连续性测试通过；
- M1/M2/M3 截图/几何/主题/对比度/ARIA/触控/缩放/软键盘模拟断言通过（对比度按用途分类与候选确认状态）；
- **双来源矩阵 L3+L4 真实 Server + 真实来源边界 + 虚拟认证器证据全部通过**，凭据撤销矩阵（部分/最后一枚/已登录/刷新/停用/无自动注册/无残留）通过；L1/L2 仅作为辅助不是正式门禁；
- M4 旧页面/旧共享组件必采项 production build 同环境逐像素有效区域 0 差异；旧认证按 DS-6/7 历史记录与新区对照；
- Review 1–3 自检通过并附证据；Review 4 人工视觉与并排评审完成并签核；接受的差异仅限 §5.4 允许内容且写明依据；无人类签核不得宣称人工视觉通过；
- 真实设备/读屏/跨浏览器未验证项按 §8.2 单列，不冒充通过；按 Q13 记录未验证项与发布前补验责任/条件；
- 规格状态、任务卡、ROADMAP、STATUS、验收记录同步更新；提交边界符合单任务粒度；回退演练与证据索引完整。

### 9.2 验收记录模板

```markdown
## 视觉与验收记录 · <轮次/日期>

- 分支/基准 commit/候选 commit/构建模式（production build）/OS/Node/pnpm/Playwright Chromium/字体与加载状态
- 视口（正式九个 + 附加特殊视口）/theme token（light/dark/system-light/system-dark）/DPR/locale/timezone/reduced-motion/日期控制/夹具类型
- 对照原型：docs/prototypes/ui-redesign/v3.2.1（未修改）；原型参考状态：登录默认 L1、帮助展开 R9；正式派生状态无原型图
- 截图与 manifest：见 evidence/<round>/manifest.json；连续两次采集稳定性结果
- 自动化命令与结果：pnpm check / build / test:e2e / test:e2e:auth / test:e2e:prod
- 几何与对比度报告：geometry-report.json（按用途分类；候选 Q14 确认状态）
- 旧页面基线：M4 必采项 production build 像素结果（bbox/changed_pixels/max_channel_diff）
- 双来源真实验证：L3+L4 矩阵逐项结果/证据路径/环境与清理；L1/L2 辅助说明
- 撤销与会话失效：部分/最后凭据、已登录撤销、刷新、停用、无自动请求、资源释放结果
- 连续性：已登录后台 session/bootstrap 临时失败不卸载工作区/草稿附件文件编辑终端预览保留/网络恢复复验/明确 401 清理结果
- 组件隔离展示 Review 2 证据与结论
- Review 1–3 自检结果、截图、差异与复验记录
- Review 4 人工签核结果、审核人及日期（未签核时填待签核）
- 接受的业务内容差异与 Q1–Q15 确认状态（2026-12-20 已确认）
- 未验证项与证据分级（已验证通过 / 自动化模拟通过 / 人工检查通过 / 尚未验证 / 验证失败 / 待人类接受）
- 秘密扫描结果 / 回退演练结果
```
