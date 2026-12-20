# 154 设计变量映射（V3.2.1 → 正式项目）

> 日期：2026-12-20 · 分支：`refactor/web-ui` · 基准提交：`0f6c0d2` · 对应规格：[spec.md](spec.md)<br>
> 数据来源：V3.2.1 冻结原型实际 CSS 级联（`core.css`、`mobile.css`、`desktop.css`、`v31.css`、`v31-workspace.css`、`v31-manage.css`、`v32.css`）与 Chromium 实时计算样式（`prototype.html?screen=login&embed=1`，390×844 与 1440×900，浅色/深色）；正式项目 `apps/web/src/styles/tokens.css`、`global.css`、`ThemeProvider.tsx`、`packages/ui`、Tailwind v4 `@theme inline`。不凭空新增颜色或尺寸。<br>
> 核心原则：**新语义变量与旧变量并存，不覆盖旧值**；所有新变量定义在 `:root` / `[data-theme="dark"]`，供普通 DOM 与 Radix/Toast Portal 共同继承；新组件显式使用新变量；旧页面继续消费旧变量直到所属模块迁移。

## 1. 命名与 Tailwind 映射方案

### 1.1 为什么不能用原型原名直接覆盖

原型在 `css/v32.css` 使用 `--bg-page`、`--bg-content`、`--surface-2`、`--accent`、`--line`、`--danger` 等名字，并映射到 V3/V3.1 旧名。正式项目已有同名或近名旧变量且**值不同**：

- 正式 `--surface-2` 是 `#f7f7f9`（深色 `#29292d`），原型 `--surface-2` 是 `#f0f2f5`（深色 `#24272d`）。
- 正式 `--accent` 是 `#0a84ff`（深色 `#3d9bff`），原型 `--accent` 是 `#4769b2`（深色 `#a8c4ff`）。
- 正式 `--line` 是 `rgba(0,0,0,.075)`（深色 `rgba(255,255,255,.08)`），原型把 `--line` 映射到 `--border-control`，另有 `--divider`。
- 正式 `--success/--warning/--danger` 是系统高饱和色，原型是低饱和语义色；正式 `--r-sm/md/lg/xl` 是 6/10/14/18，原型是 `--r-icon/control/button/group/dialog/composer`。
- 正式 `--canvas` 是 `#f4f4f6`，原型 `--app-bg`/`--bg-page` 是 `#f5f6f8`；正式 `--ink-2` 是 `#65656b`，原型 `--text-secondary` 是 `#646972`。

直接覆盖这些旧名会改变全部未迁移页面（工作区、对话、文件、终端、预览、旧管理弹窗），不符合阶段 1 的渐进迁移约束。因此：

- **正式新语义变量统一使用 `--ds-*` 前缀**；原型旧别名只作为映射来源记录在本文件，不复制到正式运行时。
- Tailwind v4 在 `apps/web/src/styles/global.css` 的 `@theme inline` 中**追加** `--color-ds-*`、`--radius-ds-*`、`--font-ds`、`--shadow-ds-*` 等映射；现有 `--color-canvas/...` 与 `--radius-*` 一律不动。
- 新变量声明在 `:root`（浅色）与 `:root[data-theme="dark"]`（深色）；`ThemeProvider` 继续只用 `document.documentElement.dataset.theme` 切换，不新增主题状态或存储键。
- 新组件不得使用 Tailwind 默认 `dark:` 变体（正式项目当前未绑定 `[data-theme=dark]`，`dark:` 走 `@media (prefers-color-scheme: dark)`，手动切换会不一致）；深浅差异全部由语义变量承担。

### 1.2 旧变量兼容状态

| 旧变量类别 | 阶段 1 处理 | 退出路径 |
|---|---|---|
| 旧颜色/阴影/圆角/尺寸变量（`--canvas`、`--surface`、`--surface-2`、`--surface-3`、`--line`、`--line-strong`、`--ink*`、`--accent*`、`--success`、`--warning`、`--danger`、`--glass`、`--shadow-*`、`--r-sm/md/lg/xl`、`--topbar-h`、`--left-w`、`--right-w`） | **原值保留**；旧组件与未迁移页面继续使用 | 各模块迁移到 `--ds-*` 与新组件后，静态检查旧名引用；全部模块迁移完成阶段（阶段 6）先把旧名改为 `--ds-*` 别名并做完整视觉/回归，再删除旧名与旧 Tailwind 映射 |
| 原型旧别名（原型内部的 `--app-bg/--panel/--brand/--graphite/--ink/--line` 等） | **不进入正式代码**；仅在本文档映射表中记录来源 | 无运行时别名 |
| 旧组件 legacy 外观分支 | 共享组件默认保持 legacy；新页面显式 `appearance="v321"` 或新 variant | 所有业务调用迁移后删除 legacy 分支与对应旧 class 拼接，避免长期双分支 |
| 旧样式/全局 utility | `global.css` 旧 base、`.glass`、`.window-shadow`、`.pop-shadow`、滚动条、scan/reduced-motion 规则保持 | 阶段 6 清点无引用依赖后再删；阶段 1 不删任何旧样式 |

> **受控样式作用域**：阶段 1 不把 `--ds-*` 定义在某一个页面容器下（否则 Portal 丢失变量），也不做全局元素重置；仅新增带明确类名的组件 utility（如 `.ds-focus-ring`）供新组件使用。若后续模块过渡需要局部 base，使用 `.ds-scope` 包裹但仅写子选择器，不覆盖旧 token。

## 2. 颜色映射

> 表格“原型实际值”为最终 CSS 级联/计算值（`light / dark`）；“正式已有变量”列保留旧名与旧值，说明冲突；“建议正式语义变量”为阶段 1 新增 `--ds-*`。除特别说明外，新变量用于新组件/新页面，旧页面不变。

| 项目 | 原型变量（来源） | 原型实际值 浅 / 深 | 正式项目已有变量（浅 / 深） | 建议正式语义变量 | 建议浅色值 | 建议深色值 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|---|---|
| 页面背景 | `--bg-page` / `--app-bg`（`v32.css:9,73`） | `#F5F6F8` / `#101114` | `--canvas`：`#f4f4f6` / `#161618`；Tailwind `bg-canvas` | `--ds-bg-page`；Tailwind `bg-ds-page` | `#F5F6F8` | `#101114` | 认证页、管理空间、应用底色、移动一级页 | 新组件使用 `bg-ds-page`；旧 `--canvas` 值不改；认证页从旧 `bg-canvas` 变为新值（有意变更） |
| 内容背景 | `--bg-content` / `--panel`（`v32.css:10,74`） | `#FFFFFF` / `#191B1F` | `--surface`：`#ffffff` / `#222225`；`bg-surface` | `--ds-bg-content`；`bg-ds-content` | `#FFFFFF` | `#191B1F` | 分组列表、弹窗、输入框、侧栏、图标底板 | 旧 `surface` 不动；新 Dialog/BottomSheet/列表/输入使用新值；Portal 下由 `:root` 继承 |
| 次级背景 | `--bg-secondary` / `--surface-2`（`v32.css:11,75`） | `#F0F2F5` / `#24272D` | `--surface-2`：`#f7f7f9` / `#29292d`（**同名冲突**） | `--ds-bg-secondary`；`bg-ds-secondary` | `#F0F2F5` | `#24272D` | 图标容器、开关底、次级按钮、表单辅助块、静音控件底 | 禁止把旧 `--surface-2` 改别名；新组件显式 `bg-ds-secondary` |
| 悬浮背景 | `--bg-hover`（`v32.css:12,76`） | `#F3F4F7` / `#22252B` | 无专用变量；旧到处用 `hover:bg-black/[.045]`/`dark:hover:bg-white/[.06]` | `--ds-bg-hover`；`bg-ds-hover` | `#F3F4F7` | `#22252B` | 列表行/菜单项 hover、按钮 quiet hover | 新组件统一 hover；旧组件不改 alpha hover |
| 选中背景 | `--bg-selected` / `--brand-soft`（`v32.css:13,77`） | `#E5ECFC` / `#22304C` | `--accent-soft`：`rgba(10,132,255,.1)` / `rgba(61,155,255,.14)` | `--ds-bg-selected`；`bg-ds-selected` | `#E5ECFC` | `#22304C` | 导航选中、列表主从选中、Tab 选中、文本按钮 hover | 旧 `accent-soft` 不变；新选中态用新值 |
| 主文字 | `--text-primary` / `--ink`（`v32.css:14,78`） | `#1D1D1F` / `#F5F5F7` | `--ink`：`#1d1d1f` / `#f2f2f5` | `--ds-text-primary`；`text-ds-ink` | `#1D1D1F` | `#F5F5F7` | 一级标题、列表主文字、正文、输入值 | 旧 `text-ink` 不动；深色新主文字略亮（有意） |
| 次级文字 | `--text-secondary` / `--ink-2`（`v32.css:15,79`） | `#646972` / `#A3A8B2` | `--ink-2`：`#65656b` / `#a8a8b0` | `--ds-text-secondary`；`text-ds-subtle` | `#646972` | `#A3A8B2` | 辅助说明、分组标题、状态文字、次级操作 | 新组件用新变量；旧 `ink-2` 保持 |
| 辅助文字 | `--text-tertiary` / `--ink-3`（`v32.css:16,80`） | `#727782` / `#8B919C` | `--ink-3`：`#8a8a91` / `#7e7e87` | `--ds-text-tertiary`；`text-ds-muted` | `#727782` | `#8B919C` | 占位、弱化状态、次要图标、辅助元信息 | 旧 `ink-3` 不动；需在视觉验收中核对对比度 |
| 禁用文字 | `--text-disabled`（`v32.css:17,81`） | `#A0A5AE` / `#626873` | 无；旧用 `opacity-45`/`opacity-40` 降透明度 | `--ds-text-disabled`；`text-ds-disabled` | `#A0A5AE` | `#626873` | 禁用控件文字（不用于正文）；禁用按钮保持可读不用低 opacity 叠灰 | 新组件禁用态用 token；旧组件沿用 `opacity`，旧页面像素不变 |
| 分割线 | `--divider` / `--line-soft`（`v32.css:18,82`） | `#E9EBEF` / `rgba(255,255,255,.075)` | `--line`：`rgba(0,0,0,.075)` / `rgba(255,255,255,.08)`；`--line-strong`：`rgba(0,0,0,.14)` / `rgba(255,255,255,.16)` | `--ds-divider`；`border-ds-divider` | `#E9EBEF` | `rgba(255,255,255,.075)` | 列表内部分割、分组边界、弹窗分隔 | 旧 `line` 同时充当边框与分割，新系统拆分 divider/border；旧值不改 |
| 控件边框 | `--border-control` / `--line`（`v32.css:19,83`） | `#DDE0E6` / `rgba(255,255,255,.12)` | 旧 `--line` 较浅；`--line-strong` 更重 | `--ds-border-control`；`border-ds-control` | `#DDE0E6` | `rgba(255,255,255,.12)` | 输入框、按钮描边、次级控件、卡片边框（新组件） | 新控件使用新边框；旧 `border-line` 不变 |
| 强边框 / 拖动把手 | `--line-strong`（`core.css:31,101`） | `rgba(29,31,35,.16)` / `rgba(255,255,255,.17)` | `--line-strong`：`rgba(0,0,0,.14)` / `rgba(255,255,255,.16)` | `--ds-border-strong`；`bg-ds-border-strong` | `rgba(29,31,35,.16)` | `rgba(255,255,255,.17)` | BottomSheet grabber、局部强调分隔/控件边界 | 新组件使用；旧 `border-line-strong` 保持原值 |
| 主操作 | `--action-primary` / `--graphite`（`v32.css:21,85`；`core.css` `--graphite-ink`） | `#202124`（文字 `#FFFFFF`）/ `#EEF0F3`（文字 `#17191C`） | 无对应变量；旧 `Button primary` 为 `--accent` 蓝底白字 | `--ds-action-primary`、`--ds-action-primary-hover`、`--ds-action-primary-ink`；`bg-ds-action` | `#202124` / hover `#2C2F35` / ink `#FFFFFF` | `#EEF0F3` / hover `#FFFFFF` / ink `#17191C` | 登录主按钮、新建/重启等主要按钮、停止按钮、危险确认主按钮（危险用 danger） | 新 `appearance="v321"` 的 primary 使用石墨；旧 `Button primary` 仍蓝色，旧审批/主题测试不变 |
| 强调色 | `--accent` / `--brand`（`v32.css:22,86`） | `#4769B2` / `#A8C4FF` | `--accent`：`#0a84ff` / `#3d9bff`（**同名冲突**） | `--ds-accent`；`text/bg/border-ds-accent` | `#4769B2` | `#A8C4FF` | 发送、选择、链接、焦点强调、选中指示；低饱和雾蓝 | 新组件使用新强调；旧 `--accent` 不动；`conversation-theme.spec` 继续验证旧变量 |
| 强调辅助 | `--brand-hover`、`--brand-ink`、`--accent-soft`（`core.css`） | hover `#3C5DA4`/`#B9CFFF`；ink `#FFFFFF`/`#101B33`；soft 参见选中背景 | 旧 `--accent-ink`：`#ffffff`/`#ffffff` | `--ds-accent-hover`、`--ds-accent-ink`、`--ds-accent-soft` | hover `#3C5DA4`；ink `#FFFFFF`；soft `#E5ECFC` | hover `#B9CFFF`；ink `#101B33`；soft `#22304C` | 发送圆按钮 hover、选中文字/图标、软强调 | 新组件使用；旧 `accent-ink` 保持白 |
| 品牌文字 | `--brand-text`（`v32.css:38,91`） | `#35508F` / `#B6CBFB` | 无；旧链接/文本按钮直接用 `--accent` | `--ds-brand-text`；`text-ds-brand` | `#35508F` | `#B6CBFB` | 返回、文字按钮、认证次级按钮、链接 | 新组件使用；旧链接不变 |
| 成功色 | `--success-color` / `--success`（`v32.css:23,87`） | `#1E7A4B` / `#6ED3A1` | `--success`：`#30d158` / `#32d74b` | `--ds-success`；`text-ds-success`、`bg-ds-success` | `#1E7A4B` | `#6ED3A1` | 成功图标/小圆点/文字，不做大面积底色 | 旧 `success` 不动；新 `StatusIndicator` 用新值 |
| 成功软底 | `--success-soft`（`core.css:51,119`） | `#E4F2EA` / `#173326` | 无 | `--ds-success-soft` | `#E4F2EA` | `#173326` | 很小的成功提示底/胶囊（确有辨识必要时）；一般状态不需要底色 | 新组件按需使用 |
| 警告色 | `--warning-color` / `--warning`（`v32.css:24,88`） | `#8A5A12` / `#F0BA70` | `--warning`：`#ff9f0a` / `#ffd60a` | `--ds-warning`；`text-ds-warning` | `#8A5A12` | `#F0BA70` | 失败任务提示、风险确认、额度受限图标 | 旧 `warning` 不动 |
| 警告软底 / 边框 | `--warning-soft`（`core.css:53,121`） | `#FBF0DF` / `#382B17` | 无 | `--ds-warning-soft`（可选边框为 `--ds-warning-border` 从原风险） | `#FBF0DF` | `#382B17` | 警告横幅浅底 | 新组件使用；旧页面不用 |
| 危险色 | `--danger-color` / `--danger`（`v32.css:25,89`） | `#B42328` / `#FF9292` | `--danger`：`#ff453a` / `#ff6961` | `--ds-danger`；`text-ds-danger`、`bg-ds-danger` | `#B42328` | `#FF9292` | 异常、删除、停止确认、错误图标/文字/边框 | 旧 `danger` 不动；旧测试 `text-danger` 仍旧色 |
| 危险软底 | `--danger-soft`（`core.css:55,123`） | `#FBEAEB` / `#3C2225` | 无 | `--ds-danger-soft` | `#FBEAEB` | `#3C2225` | 小面积危险徽标/软提示 | 新组件按需使用 |
| 危险横幅底 / 边框 | `--danger-surface`、`--danger-border`（`v31.css:10-11,28-29`） | `#FCF1F2` / `rgba(180,35,40,.22)`；`#2B1D1F` / `rgba(255,146,146,.25)` | 无 | `--ds-danger-surface`、`--ds-danger-border` | `#FCF1F2` / `rgba(180,35,40,.22)` | `#2B1D1F` / `rgba(255,146,146,.25)` | `.mg-error-banner`、危险 Alert 错误区 | 新 `ErrorState`/`ConfirmDialog` v321 使用 |
| 用户气泡（参考） | `--user-bubble`（`core.css:58,126`） | `#EFF1F4` / `#24272D` | 旧气泡由对话组件自定 | 暂不进入阶段 1 token 集；阶段 3 对话迁移时新增 `--ds-user-bubble` | `#EFF1F4`（参考） | `#24272D`（参考） | 对话用户气泡（后续） | ADR-085 D1 已确认；阶段 1 不改对话 |
| 焦点环 | `--focus-ring` / `--focus`（`v32.css:20,84`）；`--focus-halo`（`core.css:44,112`） | `#4769B2` / `#A8C4FF`；halo `rgba(71,105,178,.09)` / `rgba(168,196,255,.11)` | 无专用变量；组件用旧 `ring-accent/50`、`outline:none` 全局基线 | `--ds-focus-ring`、`--ds-focus-halo`；新 utility `.ds-focus-ring` | `#4769B2` / `rgba(71,105,178,.09)` | `#A8C4FF` / `rgba(168,196,255,.11)` | 键盘焦点 2px 实线 offset 2px（行内可 -2px），输入 focus 外圈 halo | 新组件显式提供焦点环；**不修改** `global.css :focus-visible { outline:none }`，旧页面焦点保持原样 |
| 遮罩 | `--scrim`（`core.css:60,128`；`mobile.css` 抽屉） | `rgba(17,19,23,.34)` / `rgba(0,0,0,.58)` | 旧 Dialog 用 `bg-black/20 backdrop-blur-[2px]`；移动抽屉 `bg-black/30` | `--ds-scrim`；可选 `--ds-scrim-blur: 2px` | `rgba(17,19,23,.34)` | `rgba(0,0,0,.58)` | Dialog/BottomSheet/Alert/Drawer 遮罩、认证弹层 | 仅新外观/新组件使用；旧 Dialog 遮罩不改，既有嵌套层级断言不变 |
| 毛玻璃/边缘（参考） | `--surface-glass`（`core.css:28,96`） | `rgba(255,255,255,.78)` / `rgba(25,27,31,.8)` | `--glass`：`rgba(255,255,255,.78)` / `rgba(34,34,38,.82)` | 阶段 1 不新增常规 token；必要时 `--ds-surface-glass` 仅给新浮层 | 原值 | 原值 | 移动顶栏滚动后、浮层边缘（后续） | 避免把毛玻璃大面积铺底；新认证页不使用 |
| 代码/终端色（参考） | `--code-bg/head`、`--tok-*`、`--terminal-*`（`core.css`/`v31.css`） | 见 `core.css:63-72`、`v31.css:13-20` | 正式终端硬编码 `#0f1115` 等（`TerminalView.tsx`/`LiveTerminalView.tsx`） | 阶段 4 资源迁移再收敛 `--ds-code-*`/`--ds-terminal-*`；阶段 1 不动 | — | — | 代码、日志、Diff、终端 | 不改现有终端/编辑器/预览主题，避免破坏资源页 |

## 3. 字体、字号、字重、行高

### 3.1 字体栈

| 项目 | 原型变量 | 原型实际值 | 正式已有 | 建议正式语义变量 | 浅/深 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|---|
| 无衬线字体 | `--font-sans`（`core.css:15-17`） | `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif` | `@theme --font-sans`：`-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Segoe UI", sans-serif`；`body` 使用 | `--ds-font-sans`；Tailwind `font-ds` | 同值（不随主题） | 新组件/认证页全部正文、标题、控件 | 旧 `body`/旧页面保持旧栈（少数字体回退差异）；新组件显式 `font-ds` |
| 等宽字体 | `--font-mono`（`core.css:18-19`） | `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace` | `@theme --font-mono`：`ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` | `--ds-font-mono`；`font-ds-mono` | 同值 | 代码、命令、日志、Diff、配对码/短编号 | 旧代码/终端样式不改；配对码输入使用新 mono |

### 3.2 字号 / 行高 / 字重层级

> 原型 CSS 的字号以角色分散定义；下表列出冻结规范与登录实际计算值。正式旧页面字号高度分散（`text-[9px]`–`text-[18px]` 等大量任意值，无统一 token），阶段 1 只为新组件建立角色 token，不全局改旧页面字体。

| 角色 | 原型选择器 / 来源 | 原型实际值（字号/行高/字重/字距） | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|
| 登录页标题 | `.login-title`（`mobile.css:202`） | `28px / 36px / 600 / -0.025em`；`margin-top:22px` | `--ds-type-auth-title-size:28px`、`--ds-type-auth-title-leading:36px`、`--ds-weight-semibold:600` | 登录/注册/Auth 异常页面主标题 | 仅 Auth 壳使用；旧页面标题不动 |
| 登录页域/实例副标题 | `.login-domain`（`mobile.css:210`） | `15px / 22px / 400 / 0.005em`；`margin-top:6px`；次级文字色 | `--ds-type-auth-domain-size:15px`、`--ds-type-auth-domain-leading:22px`、`--ds-weight-regular:400` | 登录页实例/来源域名显示 | 新增显示当前 origin host，不泄露服务器主机名（未认证时 `/api/system/host` 不可用） |
| 登录主按钮 | `.login-primary`（`mobile.css:224`） | `16px / 22px / 500 / 0.005em`；高 52、圆角 15 | `--ds-type-auth-action-size:16px`、`--ds-type-auth-action-leading:22px`、`--ds-weight-medium:500` | 认证主操作按钮 | 新 `Button` v321 组件使用；旧按钮不变 |
| 登录次按钮 | `.login-secondary`（`mobile.css:261`） | `15.5px / 22px / 500`；高 46、圆角 13 | `--ds-type-auth-secondary-size:15.5px`、`--ds-type-auth-secondary-leading:22px` | 注册/返回登录/次级文字操作 | 同上 |
| 帮助折叠按钮 | `.help-toggle`（`mobile.css:283`） | `14px / 20px / 500`；`min-height:44px`、圆角 10 | `--ds-type-help-size:14px`、`--ds-type-help-leading:20px` | “无法登录？”/帮助 disclosure | 新 Auth 组件使用；触控高度 ≥44 |
| 帮助面板正文 | `.login-help-panel p`（`mobile.css:311`） | `13.5px / 21px / 400` | `--ds-type-help-body-size:13.5px`、`--ds-type-help-body-leading:21px` | 帮助面板说明、注册提示 | 新 Auth 组件使用 |
| 移动一级页面标题 | `.mg-primary-title-row h1`（`<900px`，`v32.css`） | `32px / 38px / 600`，左对齐 | `--ds-type-page-title-mobile-size:32px`、`--ds-type-page-title-mobile-leading:38px` | 后续管理一级页（设置/自动化/运维） | DS-5 `PageHeader` 预置；阶段 1 不迁移旧页 |
| 桌面一级页面标题 | `.mg-primary-title-row h1`、`.mg-responsive-head .mg-page-title`（≥900px） | `26px / 32px / 600`，左对齐 | `--ds-type-page-title-desktop-size:26px`、`--ds-type-page-title-desktop-leading:32px` | 后续管理桌面页 | 同上 |
| 桌面详情标题 | `.mg-detail-page-head .mg-page-title`（≥900px） | `22px / 28px / 600`，左对齐 | `--ds-type-detail-desktop-size:22px`、`--ds-type-detail-desktop-leading:28px` | 后续连接/任务详情 | 同上 |
| 详情主标题 | `.mg-detail-head h1` | `20px / 26px / 600`（宽容器 22/28） | `--ds-type-detail-size:20px`、`--ds-type-detail-leading:26px` | 后续列表+详情分栏 | 同上 |
| 移动二级紧凑导航标题 | `.mg-compact-nav .detail-title` / `.mg-page-head .mg-page-title`（<900px） | `17px / 22px / 600`，居中 | `--ds-type-nav-title-mobile-size:17px`、`--ds-type-nav-title-mobile-leading:22px` | `CompactNavigation`/移动详情 | DS-5 组件使用 |
| 列表主文字 | `.mg-list-text strong`、`.set-title`、`.conn-name` | `16px / 22px / 450` | `--ds-type-list-size:16px`、`--ds-type-list-leading:22px`、`--ds-weight-list:450` | GroupedList/ListRow 主文字；允许换行不省略主标题 | 新组件；旧列表不动 |
| 正文/表单 | 设计系统 §3（`design-system.md:67-68`）；`.mg-field input`（`v32.css:1283`） | `15–16px`；输入 `16px / 22px`；字重 400–450；移动输入 `.composer-input` `16px / 26px / 400` | `--ds-type-body-size:15px`、`--ds-type-body-leading:22px`、`--ds-type-input-size:16px`、`--ds-type-input-leading:22px` | 表单、设置行、正文；移动输入 16px 防 iOS 自动缩放 | 新组件；旧 `body 13.5px` 不改 |
| 辅助/列表副文字 | `.mg-list-text small`、`.set-summary`、`.mg-detail-meta` | `13px / 18–20px / 400–450` | `--ds-type-caption-size:13px`、`--ds-type-caption-leading:18px` | 说明、状态文字、列表副标题 | 新组件；旧辅助文字保持 |
| 分组标题 | `.mg-group-label`、`.settings-label` | `13px / 18px / 500`；左缩进 4px；与列表间距 8px | `--ds-type-group-label-size:13px`、`--ds-type-group-label-leading:18px`、`--ds-weight-group:500` | `SectionHeader`/分组标题 | DS-5 组件 |
| 工具栏文字 | `.comp-btn`（Composer） | `13px / 18px / 400–500` | `--ds-type-toolbar-size:13px`、`--ds-type-toolbar-leading:18px` | 后续 Composer/工具栏 | 阶段 1 仅登记，不改旧 Composer |
| 代码/日志 | `.mg-log`、`.mg-code-inline`、`.rec-cmd` | `12–12.5px / 19–21px / 400–500`，mono | `--ds-type-code-size:12px`、`--ds-type-code-leading:19px`、`--ds-type-code-emphasis-size:12.5px` | 后续代码/日志/Diff；阶段 1 认证无需 | 旧代码/终端样式不改 |

字重 token：`--ds-weight-regular: 400`、`--ds-weight-list: 450`、`--ds-weight-medium: 500`、`--ds-weight-semibold: 600`。新组件不得随意引入 650/700；旧页面保留旧任意值。

排版约定：正文/辅助使用 `text-wrap: pretty; line-break: strict; word-break: normal; overflow-wrap: break-word`；标题 `text-wrap: balance`；长路径/命令/错误 `overflow-wrap: anywhere`。旧页面不追加全局规则；新组件通过自身排版 utility/类应用。

## 4. 间距、圆角与登录几何

### 4.1 间距

| 项目 | 原型变量 | 原型实际值 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 基础间距阶梯 | `--s-1`…`--s-12`（`v32.css:61-69`） | `4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48px`（4px 基准） | Tailwind v4 默认 4px spacing（`p-1`=4 等）；无自定义间距变量 | `--ds-space-1`…`--ds-space-12` 对应原值；Tailwind 标准 spacing utility 可直接用 | 所有新组件内边距/间距 | 追加 token；不改 Tailwind spacing；旧任意像素间距不改 |
| 认证页水平内边距 | `.login-inner`（`mobile.css:159`） | `24px` 左右 + `--safe-left/--safe-right` 由 `.login-scroll` 施加 | 旧 AuthScreen `px-4 py-8 sm:px-6 sm:py-10` | 组件常量/Spec：左右 `calc(var(--ds-safe-left) + 24px)` / `calc(var(--ds-safe-right) + 24px)` | Auth 页面手机/桌面 | 新 Auth 壳替代旧卡片 padding；旧页面不受影响 |
| 认证页顶部/底部留白 | `.login-inner` | 顶部 `calc(safe-top + 28px)`；底部 16px（正式无 demo note 时按安全区公式 `calc(safe-bottom + 16px)`） | 旧 `py-8`/`sm:py-10` | 组件常量/Spec | Auth 页滚动容器 | 同上 |
| 认证块与操作间距 | `.login-block` / `.login-title` / `.login-domain` / `.login-actions` / `.login-secondary` / `.login-help` | 块 `max-width:360px`；标题上 `22px`；域名上 `6px`；操作组上 `36px`；次按钮上 `8px`；帮助上 `10px`；帮助面板内 `14px 16px 15px` | 旧卡片 `max-w-[420px] p-5 sm:p-7`，按钮上下间距旧 `mt-5`/`mt-4` | 组件常量/Spec（`--ds-auth-*` 可放组件局部 CSS 变量） | Auth 壳几何验收 | 改变旧 Auth 布局（有意）；旧其他页面无影响 |
| 移动页面水平边距（后续） | `.manage-page` | `16px` | 旧管理弹窗 `p-4` 等 | `--ds-space-page-mobile:16px`（语义） | 后续管理一级页 | 阶段 1 仅登记 |
| 桌面内容区边距（后续） | `.manage-scroll` / 内容 | 左右 `32px`、顶部 `28px + 2px` 标题内边距；设置最大宽 800、自动化/运维 1120 | 旧弹窗 920 宽 | `--ds-space-page-desktop:32px` 等（后续） | 后续管理空间 | 阶段 1 不改旧弹窗 |
| 分组/行间距 | `v32.css` | 分组间 `24px`；分组标题与列表 `8px`；列表行水平 `14px`；图标与文字 `12px`；行最小高 54/68；桌面列表图标容器 30px | 旧列表行尺寸较紧凑（h-7/h-8） | 组件 Spec：`GroupedList` gap 24、`ListRow` min-height 54/68、padding 14、icon-gap 12 | DS-5 结构组件 | 新组件独立；旧列表不改 |

### 4.2 圆角

| 项目 | 原型变量 | 原型实际值 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 图标容器 | `--r-icon` | `8px` | `--r-sm:6px`；旧常用 `rounded-md/lg` | `--ds-radius-icon`（Tailwind `rounded-ds-icon`） | 30×30 图标底、小标签 | 新组件；旧圆角不变 |
| 控件/菜单项 | `--r-control` | `10px` | `--r-md:10px`（值相同但语义不同） | `--ds-radius-control`（`rounded-ds-control`） | 菜单项、选择项、小控件 | 同上 |
| 按钮/输入框 | `--r-button` | `12px` | `--r-lg:14px`；旧 Input/Button 用 `rounded-lg`/`[9px]` | `--ds-radius-button`（`rounded-ds-button`） | 新 Button v321、Input/Textarea/Select、表单卡 | 新组件使用；旧按钮/输入不改 |
| 分组容器 | `--r-group` | `18px` | `--r-xl:18px`（值相同） | `--ds-radius-group`（`rounded-ds-group`） | GroupedList、信息分组 | DS-5 组件 |
| 弹窗/居中 Sheet/Alert | `--r-dialog` | `22px` | 旧 Dialog `rounded-2xl`=16px；ConfirmDialog 420 宽 | `--ds-radius-dialog`（`rounded-ds-dialog`） | 新 Dialog/ConfirmDialog/BottomSheet 桌面态 | 新外观显式使用；旧弹窗默认不改 |
| Composer 桌面 | `--r-composer` | `24px` | 旧 Composer 自定 | 阶段 3 再收敛到 `--ds-radius-composer`；阶段 1 仅登记 | 桌面 Composer | 不在阶段 1 改 Composer |
| Composer 移动 | `--r-composer-mobile` | `22px` | 旧 Composer 自定 | 同上 `--ds-radius-composer-mobile` | 移动 Composer | 同上 |
| 移动 Bottom Sheet 顶部 | 规则值（`design-system.md:111`） | `26px`（仅顶部贴底） | 旧无 BottomSheet | `--ds-radius-sheet-mobile`（`rounded-t-ds-sheet`） | 移动 BottomSheet | DS-4 新组件 |
| 登录专用圆角（派生） | `.login-logo` / `.login-primary` / `.login-secondary` / `.login-help-panel` | logo `19px`；主按钮 `15px`；次按钮 `13px`；帮助面板 `16px` | 旧 Auth L 徽标 `rounded-md`、按钮 `rounded-md`、卡片 `18px` | `--ds-radius-auth-logo:19px`、`--ds-radius-auth-primary:15px`、`--ds-radius-auth-secondary:13px`、`--ds-radius-auth-panel:16px` | 仅认证壳/状态面板，保持冻结原型几何 | 新 Auth 使用；不污染通用 Button/Input 默认（登录主/次按钮由 Auth 壳显式尺寸/圆角变体实现） |

## 5. 阴影

| 项目 | 原型变量 | 原型实际值（最终级联）浅 / 深 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 柔和阴影 | `--shadow-soft`（`v32.css:49, core.css` 深色） | `0 1px 2px rgba(16,24,40,.03), 0 4px 12px rgba(16,24,40,.04)` / `0 1px 2px rgba(0,0,0,.3), 0 6px 18px rgba(0,0,0,.3)` | `--shadow-card`：`0 1px 2px rgba(15,23,42,.04)` / `0 1px 2px rgba(0,0,0,.25)` | `--ds-shadow-soft`；Tailwind `shadow-ds-soft` | 登录帮助面板、轻量浮层/卡片；管理分组列表无阴影 | 新 Auth 面板使用；旧 `shadow-card` 不改 |
| 浮层阴影 | `--shadow-float`（`v31.css:7`；深色未覆盖，沿用） | `0 4px 12px rgba(16,24,40,.08), 0 16px 42px rgba(16,24,40,.13)` / 同左（原型级联未定义深色覆盖） | `--shadow-pop`：`0 18px 50px ... / 0 2px 8px`；`--shadow-window` | `--ds-shadow-float` | Dialog/BottomSheet/Alert/Popover | 新外观使用；旧 `shadow-pop` 不改 |
| 卡片阴影 | `--shadow-card`（`core.css:74,142`） | `0 1px 2px rgba(16,24,40,.04), 0 10px 32px rgba(16,24,40,.07)` / `0 1px 2px rgba(0,0,0,.35), 0 12px 36px rgba(0,0,0,.4)` | `--shadow-card` 旧较小 | `--ds-shadow-card`（命名不与旧 Tailwind `shadow-card` 冲突，使用 `shadow-ds-card`） | 极少数需要浮起的卡片，默认分组列表不用 | 明确规则：管理分组列表/普通内容卡不加阴影 |
| Composer 阴影 | `--shadow-composer`（`v32.css:48,95,1658,1661`） | `0 1px 2px rgba(16,24,40,.03), 0 6px 18px rgba(16,24,40,.045)` / `0 1px 2px rgba(0,0,0,.22), 0 8px 24px rgba(0,0,0,.3)` | 阶段 1 不改旧 Composer | `--ds-shadow-composer`（阶段 3 使用） | 后续 Composer | 仅登记 |
| 登录 Logo 阴影（派生） | `.login-logo`（`mobile.css:181-196`） | `0 1px 2px rgba(16,24,40,.05), 0 10px 28px rgba(16,24,40,.08)` / `0 1px 2px rgba(0,0,0,.3), 0 12px 30px rgba(0,0,0,.4)` | 无 | `--ds-shadow-auth-logo` | Auth Logo 64×64 容器 | Auth 专用；不影响旧 Logo |
| 登录主按钮阴影（派生） | `.login-primary`（`mobile.css:224-250`） | `0 1px 2px rgba(16,24,40,.12), 0 8px 20px rgba(16,24,40,.1)` / `0 1px 2px rgba(0,0,0,.4), 0 10px 26px rgba(0,0,0,.35)` | 旧 Button shadow `0 1px 2px rgba(0,0,0,.12)` | `--ds-shadow-auth-primary` | Auth 主按钮 | 仅 Auth 主操作；新通用主按钮不加浓阴影 |

## 6. 动效时间与缓动

| 项目 | 原型变量 / 来源 | 原型实际值 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 标准缓动 | `--ease`（`core.css:21`） | `cubic-bezier(0.22, 1, 0.36, 1)` | `CollapsibleSidebar` 硬编码 `cubic-bezier(0.32,0,.8,1)`/`cubic-bezier(0.25,.65,.35,1)`；`Tabs` 硬编码 `cubic-bezier(.34,1.3,.44,1)` | `--ds-ease-standard` | 弹层/折叠/新组件过渡 | 不改旧侧栏/Tabs 曲线；新组件使用标准缓动 |
| 快速/悬停/按压 | `core.css`/`mobile.css`/`v32.css` | 按压 `110–120ms`；hover/颜色 `110–140ms`；控件过渡 `140ms` | 旧 Tailwind `transition-colors` 默认 150ms | `--ds-duration-press:110ms`、`--ds-duration-hover:120ms`、`--ds-duration-control:140ms` | 按钮、菜单、输入、开关 | 新组件使用；旧过渡时长不改 |
| 切换/遮罩/弹层 | 原型 CSS | 开关 `180ms`；遮罩/弹层 fade `180–200ms`；expander `240ms`；Bottom Sheet `280ms`；登录 hero fade-up `560ms`（actions 延迟 70ms、help 延迟 130ms） | 旧 `Toast` `200ms`；Dialog 无自定义/默认 Radix 动画；`CollapsibleSidebar` 160/200ms | `--ds-duration-toggle:180ms`、`--ds-duration-overlay:200ms`、`--ds-duration-expander:240ms`、`--ds-duration-sheet:280ms`、`--ds-duration-enter:560ms`、`--ds-duration-stagger-1:70ms`、`--ds-duration-stagger-2:130ms` | 新 Dialog/BottomSheet、帮助折叠、Auth 进入动画 | 新组件用 token；旧动画不改；`prefers-reduced-motion: reduce` 下依赖全局 `global.css` 将 animation/transition 压到 `0.01ms !important` 且 `animation-iteration-count:1`，另对新组件显式设 `animation:none`（不引入新 `!important` 覆盖旧规则） |

## 7. 层级（z-index）

> **不要把原型屏幕内的 z-index 数值直接搬到正式应用**。原型是单屏脚本，正式应用已有被 E2E/弹层测试依赖的层级体系（窗口层、顶栏、移动抽屉、Radix 弹层、预览、Toast）。

| 语义层 | 原型参考值（仅说明） | 正式现有层级/来源 | 建议正式层级 token / 约束 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|
| 基础内容 | `auto/0` | 普通文档流 | `--ds-z-base:0` | 页面内容 | 无 |
| 粘性工具/局部 | `1–30`（局部） | Tailwind `z-10`（Composer 容器、局部按钮等）、`z-30` 分隔条 | `--ds-z-sticky:10`、`--ds-z-resizer:30` | 工具条、局部浮标 | 新组件沿用与旧布局一致的语义层；不要随意超出父级 |
| 窗口层 | 原型无独立窗口浮层模型 | `WindowLayer z-40`（`components/windows/WindowLayer.tsx`） | `--ds-z-window:40` | 旧/后续资源窗口 | 阶段 1 不改 |
| 顶栏 | 原型 `.m-topbar z-20` | `TopBar z-50`（`TopBar.tsx`） | `--ds-z-topbar:50` | 旧顶栏；后续拆分顶栏 | 不改 |
| 移动抽屉/导航 | 原型 `.m-drawer`/`.drawer-scrim` 约 80 | `AppShell` 移动抽屉 `z-[150]` | `--ds-z-drawer:150` | 移动导航抽屉 | 不改 |
| 菜单/Popover/Dropdown | 原型 `.popover z-95`、`.toast z-150`（同一屏内） | `DropdownMenuContent z-[200]`；`ProjectSidebar` 右键菜单 `z-[220]`；`FormSelect` 内容 `z-[350]`（Dropdown 特殊可用高度场景） | `--ds-z-popover:200`；新菜单使用 200；保留既有调用点的特殊层级 | 菜单/选择器/提示菜单 | 新 `DropdownMenu` 外观不改默认 `z-[200]`；旧 `FormSelect` 保持 `z-[350]` 避免被弹窗盖住 |
| 对话框遮罩/内容 | 原型 `.overlay-root z-90` | `Dialog` 遮罩 `z-[300]`、内容 `z-[301]`（`dialog.tsx`） | `--ds-z-dialog-overlay:300`、`--ds-z-dialog:301` | 模态 Dialog/BottomSheet | 新外观沿用同一 Radix Dialog 结构，层级不变 |
| 嵌套对话框 | 原型无多层叠加（单层 `openOverlay` 关闭前层） | 嵌套遮罩 `z-[310]`、内容 `z-[311]`（调用方传 `overlayClassName`；`ModelSettingsDialog.test` 断言） | `--ds-z-dialog-nested-overlay:310`、`--ds-z-dialog-nested:311` | 旧管理弹窗内确认/子弹窗 | 禁止新组件默认超过/合并旧嵌套层；新页面避免多层弹窗叠加 |
| Tooltip/能力提示 | 原型 `title`/`data-tip` | `Hint` 默认 `z-[200]`；`ModelCapabilities` 覆写 `z-[320]` | `--ds-z-tooltip:320`（必要时） | 提示气泡 | 旧 ModelCapabilities 仍 320；新 Hint 默认保持 200 或显式传入 |
| 附件预览 | 原型无真实附件 | `AttachmentPreview z-[340]` | `--ds-z-preview:340` | 附件预览模态 | 不改 |
| Toast 提示层 | 原型 `.toast z-150`（单屏内） | `Toast` 全局层 `z-[360]`，位于顶栏下 `top-14`（`toast.tsx`/`ui-feedback.md`） | `--ds-z-toast:360`；必须保持全局唯一层与 `ToastHost` 弹窗内宿主 | 所有成功/失败/状态 Toast | 不采用原型 150；保留 `Toast.test.tsx` 的 `top-14`/`z-[360]` 断言；新外观不新建层 |

## 8. 移动端安全区域、视口与软键盘

| 项目 | 原型变量 | 原型实际值 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 安全区变量 | `--safe-top/bottom/left/right`（`core.css:83-86`） | `env(safe-area-inset-top, 0px)`、`env(safe-area-inset-bottom, 0px)`、`env(safe-area-inset-left, 0px)`、`env(safe-area-inset-right, 0px)`；测试类 `html.sim-safe` 模拟 `47px/34px` | 无；`index.html` 当前无 `viewport-fit=cover`；旧页面未使用 env | `--ds-safe-top`、`--ds-safe-bottom`、`--ds-safe-left`、`--ds-safe-right`，均为 `env(safe-area-inset-*, 0px)` | 新认证壳、后续工作空间底栏/Composer/BottomSheet | 头文件 `viewport-fit=cover` **不在阶段 1 全局添加**：旧页面未消费安全区，贸然开启会使旧顶栏/底部贴到刘海/home 指示条。阶段 1 新 Auth 在默认 viewport 下由浏览器自动避让，变量就绪；阶段 2/6 全部页面适配后再统一开启并复核旧页面 |
| 动态视口 | 原型 `.screen`/`100vh` + `@supports (height:100dvh)` 等 | 使用 `100dvh` 支持时替代 `100vh`；移动工作空间底部净空 `calc(58px + 8px + safe-bottom + 28px)`（`v32.css:1902-1905`） | 旧 `AppShell` `h-screen`（100vh）；Auth `min-h-screen` | `--ds-viewport-height: 100dvh` 约定（组件用 `min-h-dvh` + `min-h-screen` 回退）；阶段 1 不改旧 AppShell | 新 Auth 页面全高滚动容器、后续 BottomSheet/Composer | 仅新组件使用 `dvh`；旧工作区不改；软键盘时 Auth 滚动内容可滚动到输入框，不依赖固定高度 |
| 认证安全区公式 | `mobile.css:149-172`（`.login-scroll` + `.login-inner`） | 横向 `safe-left/right` + 24px；顶部 `safe-top + 28px`；底部 `safe-bottom + 16px`（由原型 demo note 对齐改写） | 无 | Auth 壳常量：`--ds-auth-pad-inline:24px`、`--ds-auth-pad-top:28px`、`--ds-auth-pad-bottom:16px` + safe tokens | Auth 页安全区/横屏/窄屏 | 新 Auth 使用；组件测试通过覆盖 `--ds-safe-*` 验证；真实 iOS/Android 标未验证前不得宣称通过 |
| 软键盘/文本缩放 | 原型仅模拟 `keyboard` 状态；`-webkit-text-size-adjust:100%` | `viewport` 缩短、输入框 16px、`overscroll`；原型没有真实 iOS 验证 | 无统一 | 规则：Auth 页 `min-h-dvh` + `overflow-y:auto` + `scroll-padding-bottom`；输入 16/22；按钮/帮助 44px；`text-size-adjust` 不阻止系统放大；200% 浏览器缩放不横向溢出 | 移动认证 | 阶段 1 只做 CSS/Chromium 模拟与真机未验证记录；不修改全局 viewport/禁用缩放 |

## 9. 额外：原型登录页计算样式实测（用于视觉验收）

在 Chromium（390×844 与 1440×900，浅色/深色）实测 `prototype.html?screen=login&embed=1`：

| 元素 | 390×844 实测 | 1440×900 实测 | 深浅差异 |
|---|---|---|---|
| `.login-block` | 宽 342（390−48），x=24，高 346；`max-width:360px` | 宽 360，x=540，高 346 | 无几何差异 |
| `.login-logo` | 64×64，背景 `#FFFFFF`/`#191B1F`，圆角 19px，内 SVG 34×34；浅色阴影见 §5 | 同左 | 背景与阴影 token 切换 |
| `.login-title` | 28/36，600，字距 −0.7px，`margin-top:22px`，颜色 `#1D1D1F`/`#F5F5F7` | 同左 | 颜色 token |
| `.login-domain` | 15/22，`margin-top:6px`，颜色 `#646972`/`#A3A8B2` | 同左 | 颜色 token |
| `.login-actions` | `margin-top:36px`，宽 342，高 106（52+8+46） | 宽 360 | 无 |
| `.login-primary` | 高 52，圆角 15，背景 `#202124`/`#EEF0F3`，文字 `#FFFFFF`/`#17191C`，16/22 500；阴影见 §5 | 同左，宽 360 | 颜色与阴影 token |
| `.login-secondary` | 高 46，`margin-top:8px`，圆角 13，透明底，文字 `#35508F`/`#B6CBFB`，15.5/22 500 | 同左 | 颜色 token |
| `.help-toggle` | `min-height:44px`，圆角 10，文字 `#646972`/`#A3A8B2`，14/20 500，图标 15px | 同左 | 颜色 token |
| `.login-help-panel` | `margin-top:2px`，padding `14px 16px 15px`，圆角 16，背景 `--panel`，阴影 `--shadow-soft`；正文 13.5/21 400 | 同左 | 背景/阴影/文字 token |
| 页面背景 | `#F5F6F8` / `#101114` | 同左 | token |

> 正式 Auth 页无原型底部 `.demo-note`（“原型演示 · 不连接真实认证”），因此垂直居中位置相对原型会因去掉该条说明而偏移约十几像素；几何对照以元素自身尺寸、间距与相对居中方为准，详见 [visual-acceptance.md](visual-acceptance.md)。正式页不复制 `demo-note` 文案。
