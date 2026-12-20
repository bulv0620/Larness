# 154 设计变量映射（V3.2.1 → 正式项目）

> 日期：2026-12-20（独立审查意见修订）· 分支：`refactor/web-ui` · 阶段 0 基准：`0f6c0d2` · 规格基准：`3e500b4` · 对应规格：[spec.md](spec.md)<br>
> 数据来源：V3.2.1 冻结原型实际 CSS 级联（`core.css`、`mobile.css`、`desktop.css`、`v31.css`、`v31-workspace.css`、`v31-manage.css`、`v32.css`）与 Chromium 实时计算样式（`prototype.html?screen=login&embed=1`，390×844 与 1440×900，浅色/深色）；正式项目 `apps/web/src/styles/tokens.css`、`global.css`、`ThemeProvider.tsx`、`packages/ui`、Tailwind v4 `@theme inline`。不凭空新增颜色或尺寸；**本轮不修改任何 CSS 或原型文件**。<br>
> 状态：Q1–Q15 已于 2026-12-20 由项目负责人确认。§2.4 的辅助文字与交互边界颜色修正（含选中背景对比度修正）按 Q14 采用为正式值；冻结原型与旧 token 不修改。

## 1. 命名、层级与新旧隔离

### 1.1 为什么不能用原型原名直接覆盖

原型在 `css/v32.css` 使用 `--bg-page`、`--bg-content`、`--surface-2`、`--accent`、`--line`、`--danger` 等名字，并映射到 V3/V3.1 旧名。正式项目已有同名或近名旧变量且**值不同**：

- 正式 `--surface-2` 是 `#f7f7f9`（深色 `#29292d`），原型 `--surface-2` 是 `#f0f2f5`（深色 `#24272d`）。
- 正式 `--accent` 是 `#0a84ff`（深色 `#3d9bff`），原型 `--accent` 是 `#4769b2`（深色 `#a8c4ff`）。
- 正式 `--line` 是 `rgba(0,0,0,.075)`（深色 `rgba(255,255,255,.08)`），原型把 `--line` 映射到 `--border-control`，另有 `--divider`。
- 正式 `--success/--warning/--danger` 是系统高饱和色，原型是低饱和语义色；正式 `--r-sm/md/lg/xl` 是 6/10/14/18，原型是 `--r-icon/control/button/group/dialog/composer`。
- 正式 `--canvas` 是 `#f4f4f6`，原型 `--app-bg`/`--bg-page` 是 `#f5f6f8`；正式 `--ink-2` 是 `#65656b`，原型 `--text-secondary` 是 `#646972`。

因此（Q1 已于 2026-12-20 确认）：

- **正式新语义变量统一使用 `--ds-*` 前缀**；不把原型旧别名复制到正式运行时。不全局替换 `--accent`、`--surface*`、`--line`、`--ink*` 等旧变量。
- Tailwind v4 在 `global.css` 的 `@theme inline` 中**追加** `--color-ds-*`、`--radius-ds-*`、`--font-ds`、`--shadow-ds-*` 等映射；旧 `--color-canvas/...` 与 `--radius-*` 一律不动。
- 新变量声明在 `:root`（浅色）与 `:root[data-theme="dark"]`（深色）；`ThemeProvider` 继续只用 `document.documentElement.dataset.theme` 切换，不新增主题状态或存储键。Root 级变量使 Radix Dialog/Dropdown/Tooltip 与 body 级 Toast 的 Portal 正确继承主题。
- 新组件不得使用 Tailwind 默认 `dark:` 变体（正式项目当前未绑定 `[data-theme=dark]`，`dark:` 走 `@media (prefers-color-scheme: dark)`，手动切换会不一致）；深浅差异全部由语义变量承担。
- 共享组件默认保持 legacy 外观，只有显式 `appearance="v321"`/经过审查的等效方式才使用新外观；新增纯设计系统组件不需要兼容不存在的旧调用。

### 1.2 旧变量兼容与退出路径

| 旧变量类别 | 阶段 1 处理 | 退出路径 |
|---|---|---|
| 旧颜色/阴影/圆角/尺寸变量（`--canvas`、`--surface`、`--surface-2`、`--surface-3`、`--line`、`--line-strong`、`--ink*`、`--accent*`、`--success`、`--warning`、`--danger`、`--glass`、`--shadow-*`、`--r-sm/md/lg/xl`、`--topbar-h`、`--left-w`、`--right-w`） | **原值保留**；旧组件与未迁移页面继续使用；**禁止修改旧页面 token 来解决新组件对比度问题** | 各模块迁移到 `--ds-*` 与新组件后静态检查旧名引用；全部模块迁移完成阶段（阶段 6）先把旧名改为 `--ds-*` 别名并做完整视觉/回归，再删除旧名与旧 Tailwind 映射 |
| 原型旧别名（`--app-bg/--panel/--brand/--graphite/--ink/--line` 等） | **不进入正式代码**；仅在本文件记录来源 | 无运行时别名 |
| 旧组件 legacy 外观分支 | 共享组件默认保持 legacy；新页面显式 `appearance="v321"` 或新 variant | 所有业务调用迁移后删除 legacy 分支与对应旧 class 拼接 |
| 旧样式/全局 utility | `global.css` 旧 base、`.glass`、`.window-shadow`、`.pop-shadow`、滚动条、reduced-motion 规则保持 | 阶段 6 清点无引用依赖后再删；阶段 1 不删旧样式 |

## 2. 对比度审计方法、阈值与适用对象（P1-02 修订）

### 2.1 计算方法

- 使用 WCAG 2.x 相对亮度公式：每个 8-bit 通道先按 `s = c / 255` 归一化，再计算线性值 `s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055)^2.4`，再按 `0.2126R + 0.7152G + 0.0722B` 求亮度，`contrast = (L_light+0.05)/(L_dark+0.05)`。**不得向上取整**后冒充达标（如 4.49 不得写成 4.5）。
- 半透明颜色（`rgba(...)` 或 alpha 合成）必须先按实际父背景做 alpha 合成得到最终 sRGB，再计算对比度；不得直接把 alpha 值当不透明颜色或忽略背景。`text/border/bg` 层有半透明的组件需在浅/深主题分别对实际背景（content/page/secondary/hover/selected/emphasis surface）计算。
- 悬停、选中、焦点、错误、禁用与半透明状态分别计算；不能只测静态默认态。焦点环按 `outline-offset: 2px` 的相邻间隙外侧背景计算（若使用 inset/覆盖背景必须单独验证相邻两侧）。

### 2.2 用途分类与阈值（不得把所有边框/分割线一律强制 3:1）

| 类别 | 是否需要阈值 | 阈值 | 阶段 1 适用对象与边界 |
|---|---|---|---|
| 普通文字（必须阅读的信息）：正文、标题、辅助说明、状态文字、字段错误、链接/品牌文字、按钮文字、Toast 文字、输入值与 Placeholder、短编号/有效期等 | 必须 | 普通文字 ≥ **4.5:1** | 按实际所在背景（`bg-page/content/secondary/hover/selected/soft surfaces`）逐一验证浅/深主题；Placeholder 属于文字，不得低于 4.5:1 |
| 大字号文字（WCAG 大文本：≥24px 常规或 ≥18.66px 粗体；本切片登录标题 28/36/600 属大字号） | 必须 | ≥ **3:1** | 大文本可用 3:1；但主文字在方案中实际已达 15:1+，无需因此放宽普通文字检查。仍建议正文/普通辅助遵守 4.5:1 |
| 必须依赖颜色/边界识别的非文本交互元素：输入框边界、选择器触发边界、未选中开关轨道/复选框/单选圆边界、选择指示、焦点环 | 必须 | ≥ **3:1**（相对相邻背景） | 若控件另有充分可见识别依据（例如实心主按钮的形状+高对比文字、文字按钮的文字本身）可不强制边框 3:1；但输入/下拉/开关等需要边界识别控件或状态的必须达标。键盘焦点环必须 ≥3:1 且可见 |
| 具有信息含义的非交互图标（警告/错误/状态图标、辅助功能图标） | 必须 | ≥ **3:1** | 不依赖颜色单独传递信息，同时配文字/aria；图标若只装饰则按下类处理 |
| 非交互装饰图标、装饰性分割线、分组线、装饰性卡片描边 | 不强制 | 无 | 禁止为过检把浅灰装饰线统一改深；保留原型的轻量、简洁和低干扰。若某条线实际承担控件边界/交互识别职责，应改用交互边界 token 并达到 3:1 |
| 禁用状态（disabled） | 豁免阈值 | 豁免 WCAG 对比度但保持可读 | 不使用低于原型可读性的透明度叠灰；通过 `disabled`/`aria-disabled` 与文字可读表达；不得用禁用态隐藏必要说明 |
| 有充分其他视觉识别依据的控件（如实心主操作按钮、已有文字标签且区域边界不承担识别的文本按钮） | 不强制其装饰性边界 | 文字按普通/大文本；若背景/图标是唯一识别依据则按 3:1 | 在组件规格中逐项记录判断，避免机械把所有浅灰边框强制改深 |

### 2.3 对比度实测结果（标准公式，未取整）

**问题项（独立审查指出的冲突，已复核一致）：**

| 前景 | 背景 | 实际对比度 | 当前用途/原目标 | 结论与风险 |
|---|---|---:|---|---|
| `#727782`（原型 `--text-tertiary` 浅色） | `#FFFFFF`（`bg-content`） | **4.49:1** | 普通文字/辅助文字/Placeholder 目标 4.5:1 | **低于 4.5，不能通过**（不能四舍五入为 4.5） |
| `#727782`（原型 `--text-tertiary` 浅色） | `#F5F6F8`（`bg-page`） | **4.15:1** | 普通辅助文字 | **不通过 4.5** |
| `#727782`（原型 `--text-tertiary` 浅色） | `#F0F2F5`（`bg-secondary`） | **4.00:1** | 次级背景上辅助文字 | **不通过 4.5** |
| `#727782`（原型 `--text-tertiary` 浅色） | `#E5ECFC`（`bg-selected`） | **3.79:1** | 选中背景上辅助文字 | **不通过 4.5** |
| `#DDE0E6`（原型 `--border-control` 浅色） | `#FFFFFF`（`bg-content`） | **1.32:1** | 输入框/控件边界目标 3:1 | **不通过 3:1**，不能单独作为识别控件边界 |
| `#DDE0E6`（原型 `--border-control` 浅色） | `#F5F6F8`（`bg-page`） | **1.22:1** | 输入框/控件边界目标 3:1 | **不通过 3:1** |
| `#DDE0E6`（原型 `--border-control` 浅色） | `#F0F2F5`（`bg-secondary`） | **1.18:1** | 控件边界 | **不通过 3:1** |

**其他高风险组合（阶段 1 使用范围审计，全部按标准公式计算）：**

| 前景/背景（主题） | 对比度 | 分类与结论 |
|---|---:|---|
| `text-primary` `#1D1D1F` / `#F5F6F8`、`#FFFFFF`、`#F0F2F5`、`#E5ECFC`（浅） | 15.56 / 16.83 / 15.01 / 14.21 | 文字 ≥4.5，通过 |
| `text-primary` `#F5F5F7` / `#101114`、`#191B1F`、`#24272D`、`#22304C`（深） | 17.34 / 15.84 / 13.75 / 12.09 | 文字通过 |
| `text-secondary` `#646972` / `#F5F6F8`、`#FFFFFF`、`#F0F2F5`、`#E5ECFC`（浅） | 5.10 / 5.52 / 4.92 / 4.66 | 文字通过（四个背景最低 4.66） |
| `text-secondary` `#A3A8B2` / `#101114`、`#191B1F`、`#24272D`、`#22304C`（深） | 7.91 / 7.23 / 6.27 / 5.52 | 文字通过 |
| `text-tertiary` `#8B919C` / `#191B1F`、`#101114`、`#24272D`、`#22304C`（深） | 5.44 / 5.96 / 4.72 / **4.16** | content/page/secondary 通过 4.5；**深色 selected 不通过 4.5** |
| `brand-text` `#35508F` / `#F5F6F8`、`#FFFFFF`、`#E5ECFC`（浅） | 7.20 / 7.79 / 6.58 | 文字/链接通过 |
| `brand-text` `#B6CBFB` / `#101114`、`#191B1F`、`#22304C`（深） | 11.62 / 10.61 / 8.10 | 文字/链接通过 |
| `danger` `#B42328` / `#FFFFFF`、`#F5F6F8`、`#FCF1F2`（浅） | 6.54 / 6.05 / 5.92 | 操作失败/字段错误文字通过 |
| `danger` `#FF9292` / `#191B1F`、`#101114`、`#2B1D1F`（深） | 8.03 / 8.79 / 7.53 | 通过 |
| `warning` `#8A5A12` / `#FBF0DF`（浅）；`#F0BA70` / `#382B17`（深） | 5.25 / 7.84 | 警告文字通过；另 `warning` / content 5.91（浅）/ 9.82（深）通过 |
| `success` `#1E7A4B` / `#FFFFFF`（浅）；`#6ED3A1` / `#191B1F`（深） | 5.33 / 9.44 | 成功文字/图标通过 |
| `action-ink` `#FFFFFF` / `action` `#202124`（浅）；`#17191C` / `#EEF0F3`（深） | 16.10 / 15.43 | 主按钮文字通过 |
| `accent-ink` `#FFFFFF` / `accent` `#4769B2`（浅）；`#101B33` / `#A8C4FF`（深） | 5.34 / 9.79 | 强调按钮/选中图标文字通过 |
| `focus-ring` `#4769B2` / `content` `#FFFFFF`、`page` `#F5F6F8`、`secondary` `#F0F2F5`、`selected` `#E5ECFC`（浅） | 5.34 / 4.94 / 4.76 / 4.51 | 焦点环相对相邻背景 ≥3，通过；**若焦点环直接叠在 `action #202124` 上仅 3.01，仍需 offset 间隙对 page/content 测量** |
| `focus-ring` `#A8C4FF` / `content` `#191B1F`、`page` `#101114`、`secondary` `#24272D`、`selected` `#22304C`（深） | 9.86 / 10.79 / 8.56 / 7.53 | 焦点环相对相邻背景 ≥3，通过；**若直接叠在深色 action `#EEF0F3` 上仅 1.53，禁止无间隙/内嵌叠放** |
| `border-control` `#DDE0E6` / content、page、secondary（浅） | 1.32 / 1.22 / 1.18 | 仅可作装饰/非识别性浅描边；**识别性控件边界必须改用 `--ds-border-interactive`** |
| 深色 `border-control` `rgba(255,255,255,.12)` 合成 / content、page、secondary | 1.43 / 1.39 / 1.46 | 同上（半透明按实际合成计算，不通过 3） |
| 浅色 `divider #E9EBEF` / content、page、secondary | 1.19 / 1.10 / 1.06 | 装饰性分割线，**豁免 3:1，保留冻结浅灰风格** |
| 深色 `divider rgba(255,255,255,.075)` 合成 / content、page、secondary | 1.23 / 1.20 / 1.25 | 装饰性分割线，豁免，保留 |
| `border-strong` 浅 `rgba(29,31,35,.16)` 合成 / content、page；深 `rgba(255,255,255,.17)` 合成 / content、page | 1.38 / 1.37；1.71 / 1.64 | 仅用于 BottomSheet grabber 等装饰/非识别性元素；不承担交互识别职责 |
| `danger-border` 浅 `rgba(180,35,40,.22)` 合成 / content、danger-surface；深 `rgba(255,146,146,.25)` 合成 / content、danger-surface | 1.45 / 1.43；1.65 / 1.67 | 仅作错误区域的辅助描边；错误文字/图标已存在时豁免 3:1；**若某控件仅靠该边框识别错误状态则不达标**，需交互边界或图标/文字补充 |
| `text-disabled` `#A0A5AE` / content、page（浅）；`#626873` / content、page（深） | 2.47 / 2.29；3.08 / 3.37 | 禁用状态豁免 WCAG；保持原型禁用灰可读，不用低 opacity 叠加；不得把正文设为 disabled 色 |
| 所有 Toast/字段错误/操作反馈 | 使用 `content` 上的 `primary/secondary/danger/brand` 与 `action/additional` 实底 | 文字按 ≥4.5；错误边框/图标为辅助（有文字）；retry/close 操作按文字/焦点/触控要求；半透明背景需合成后复测 |

> 注：以上数值为公式计算值；视觉验收脚本实施时必须用浏览器实际计算样式（包含半透明合成、字体缩放/颜色）再验证，不靠人工估算或取整。

### 2.4 对比度修正（Q14 已确认，2026-12-20）

为同时满足可读性与保留 V3.2.1 轻量视觉，**不把所有浅灰线变深、不改变旧页面 token**，只新增/调整以下语义。以下候选值已于 **2026-12-20 由项目负责人确认采用（Q14）**：

| 问题 | 冻结原型原始值 | 建议正式处理（候选） | 计算依据/影响 | 状态 |
|---|---|---|---|---|
| 辅助文字/占位文字在浅色多背景不达 4.5；深色 selected 4.16 | `--text-tertiary`: `#727782` / `#8B919C` | 保留 `--ds-text-tertiary` 原始记录，但**建议正式文字使用候选加深值**：浅 `#656A74`、深 `#949AA5`（或若坚持冻结原值，则只允许用于非文字装饰图标/非信息装饰，所有文字/Placeholder/状态改用 `--ds-text-secondary`）；两种方案由 Q14 确认 | 候选 `#656A74` 在 content/page/secondary/selected = 5.43 / 5.02 / 4.84 / 4.59；深 `#949AA5` = 6.10 / 6.68 / 5.29 / 4.65，全部 ≥4.5。视觉影响很轻，略深于原型；浅色候选接近 `text-secondary #646972`，层级主要由字号/字重维持；不得用放宽阈值解决 | 已确认（Q14，2026-12-20） |
| 输入框/选择器/开关/复选框需要识别的边界只有 1.2–1.4 | 原用 `--border-control`: `#DDE0E6` / `rgba(255,255,255,.12)` | 保留 `--ds-border-control` 原值作为**非识别性浅描边/装饰**；新增独立语义 `--ds-border-interactive` 候选值：浅 `#838B98`、深 `rgba(255,255,255,.34)`（或等效深色实色） | 候选浅 `#838B98` 对 content/page/secondary = 3.44 / 3.18 / 3.06；深 `rgba(255,255,255,.34)` 合成后 = 3.13 / 3.09 / 3.02（均 ≥3）。视觉影响：输入框/未选中控件边界比原型更深、更明确；避免把所有分割线加深；具体采用输入框/焦点/关键控件边界或更小范围需 Q14 确认 | 已确认（Q14，2026-12-20） |
| 选中背景上需要识别的控件边界 | 浅色 `#838B98`、深色白色 34% 在 selected 上均低于 3:1 | 在此背景使用对应主题强调色 `#4769B2` / `#A8C4FF`，不改变装饰线 | 相对 `#E5ECFC` / `#22304C` 约为 4.51 / 7.53。深色白色 34% 合成后仅约 2.89。逐状态复测实际相邻背景 | 已确认（Q14，2026-12-20） |
| 焦点环 | `--focus-ring`: `#4769B2` / `#A8C4FF` | 保留原值；规定 `outline-offset: 2px` 的焦点环相对相邻表面判定 ≥3:1；禁止直接把焦点环无间隙叠在深色主操作/浅色主操作上（深色叠 action 仅 1.53）；若需 inset 焦点环必须重新测量并记录 | 浅色对 content/page/secondary/selected = 5.34 / 4.94 / 4.76 / 4.51；深 = 9.86 / 10.79 / 8.56 / 7.53；在 `action` 表面直接叠放不满足，故采用 offset 间隙/外层表面测量 | 规格要求（无需偏离原色）；确认 Q14 一并记录 |
| 错误边框 | `--danger-border` 约 1.4–1.7 | 保留为错误区域辅助描边；错误必须同时有文字/图标，不靠边框单独识别；若某输入仅靠边框表示错误，改由 `FieldError` 文字 + `aria-invalid` + 交互边界/图标组合，不要求把 `danger-border` 提到 3:1 | 错误文字 danger 在 danger-surface 5.92（浅）/7.53（深）等通过；避免为装饰性错误包围线引入厚重色块 | 规格要求；不新增强制 3:1 边框 |
| 禁用状态 | `#A0A5AE` / `#626873` | 保留 token 值；禁用豁免对比度；确保控件可通过非颜色状态（disabled 属性/文案/可访问名称）识别；不将 `text-disabled` 用于正文 | 浅 2.29–2.47、深 3.08–3.37；按 WCAG 禁用豁免，仍保持可读且不与正文混淆 | 规格要求 |
| 装饰性分割线/卡片浅描边 | `#E9EBEF`、`rgba(255,255,255,.075)`、`#DDE0E6` | 保留原值，不要求 3:1；在 token 命名/组件文档中标注“非交互识别装饰”；若某分割线被用作可拖拽把手/交互识别必须换 `--ds-border-interactive` 或补足视觉依据 | 分割线保持轻量，不破坏冻结设计 | 规格要求；确认 Q14 一并记录 |
| 半透明状态/Toast/悬浮 | 现有原型多处 `rgba` | 任何半透明背景/边框/图标在浅/深、hover/selected/focus/error 状态按实际合成后计算；视觉脚本使用 `getComputedStyle` 实际颜色，不能只测单一静态态 | 如深色 `border-control/divider/danger-border` 合成值已在上表列出；新组件避免无必要的半透明正文/边框；Toast 若使用半透明背景必须验证合成后文字 ≥4.5 | 规格要求；验证写入 DS-2/DS-4/DS-8 |

**执行约束**：Q14 确认的修正只落于新的 `--ds-*` 语义变量；不得修改冻结原型；不得修改旧页面 token；不得通过放宽/跳过对比度测试掩盖真实失败；不得把所有浅灰分割线/装饰线统一改深。视觉验收需同时检查浅/深主题、hover/selected/focus/error 与半透明合成，阈值与适用对象按 §2.2 分类。

## 3. 颜色映射（冻结原型值 → 正式候选值）

> 下表“冻结原型值”为最终 CSS 级联/计算值（`light / dark`）；“建议正式变量/候选值”是阶段 1 新 `--ds-*` 的规划。**标有 Q14 修正的正式值已于 2026-12-20 确认；未标修正的默认与冻结原型值一致。** 所有新变量仅用于显式启用 V3.2.1 的新组件/新页面，旧页面沿用旧变量值不变。

| 项目 | 原型变量/来源 | 冻结原型值（浅 / 深） | 正式已有变量（浅 / 深） | 建议正式语义变量 | 正式候选值（浅 / 深） | 对比度 / 用途与阈值备注 | 迁移影响 |
|---|---|---|---|---|---|---|---|---|
| 页面背景 | `--bg-page` / `--app-bg`（`v32.css:9,73`） | `#F5F6F8` / `#101114` | `--canvas`：`#f4f4f6` / `#161618`；`bg-canvas` | `--ds-bg-page`；`bg-ds-page` | `#F5F6F8` / `#101114` | 文字按 §2；新页面底色 | 新组件使用；旧 `--canvas` 不改；认证页按新规格变化 |
| 内容背景 | `--bg-content` / `--panel`（`v32.css:10,74`） | `#FFFFFF` / `#191B1F` | `--surface`：`#ffffff` / `#222225` | `--ds-bg-content`；`bg-ds-content` | `#FFFFFF` / `#191B1F` | 主文字/辅助文字/错误/链接背景测试基准 | 旧 `surface` 不动；Portal 由 `:root` 继承 |
| 次级背景 | `--bg-secondary` / `--surface-2`（`v32.css:11,75`） | `#F0F2F5` / `#24272D` | `--surface-2`：`#f7f7f9` / `#29292d`（**同名冲突**） | `--ds-bg-secondary`；`bg-ds-secondary` | `#F0F2F5` / `#24272D` | 其上文字须 4.5；旧 `--surface-2` 不改名 | 禁止旧名别名化；新组件显式 `bg-ds-secondary` |
| 悬浮背景 | `--bg-hover`（`v32.css:12,76`） | `#F3F4F7` / `#22252B` | 无专用变量；旧用 alpha hover | `--ds-bg-hover`；`bg-ds-hover` | `#F3F4F7` / `#22252B` | 新组件 hover 状态文字须按实际背景复测 4.5 | 旧 alpha hover 不改 |
| 选中背景 | `--bg-selected` / `--brand-soft`（`v32.css:13,77`） | `#E5ECFC` / `#22304C` | `--accent-soft`：`rgba(10,132,255,.1)` / `rgba(61,155,255,.14)` | `--ds-bg-selected`；`bg-ds-selected` | `#E5ECFC` / `#22304C` | 其上主/次/品牌文字通过；原三级文字不足 4.5（候选§2.4） | 旧 `accent-soft` 不变 |
| 主文字 | `--text-primary` / `--ink`（`v32.css:14,78`） | `#1D1D1F` / `#F5F5F7` | `--ink`：`#1d1d1f` / `#f2f2f5` | `--ds-text-primary`；`text-ds-ink` | `#1D1D1F` / `#F5F5F7` | ≥15:1，通过 | 旧 `text-ink` 不动 |
| 次级文字 | `--text-secondary` / `--ink-2`（`v32.css:15,79`） | `#646972` / `#A3A8B2` | `--ink-2`：`#65656b` / `#a8a8b0` | `--ds-text-secondary`；`text-ds-subtle` | `#646972` / `#A3A8B2` | 全部背景 ≥4.5（浅最低 4.66、深最低 5.52）；普通辅助/占位可选 | 旧 `ink-2` 保持 |
| 辅助文字 | `--text-tertiary` / `--ink-3`（`v32.css:16,80`） | `#727782` / `#8B919C` | `--ink-3`：`#8a8a91` / `#7e7e87` | `--ds-text-tertiary`；`text-ds-muted` | 冻结原值保留记录；**正式文字值（Q14 确认）：`#656A74` / `#949AA5`；原型原值不得用于正文/占位文字** | 原值浅色 4.49/4.15/4.00/3.79 不达 4.5；深 selected 4.16 不达。候选值全部 ≥4.5；不得用于装饰以外误导；见 §2.4 | 旧 `ink-3` 不变；新组件文字使用前须由 Q14 确认候选或 secondary |
| 禁用文字 | `--text-disabled`（`v32.css:17,81`） | `#A0A5AE` / `#626873` | 无；旧用 `opacity-45` | `--ds-text-disabled`；`text-ds-disabled` | `#A0A5AE` / `#626873` | 禁用豁免；保持可读、不用于正文 | 新组件用 token；旧 opacity 不改 |
| 分割线 | `--divider` / `--line-soft`（`v32.css:18,82`） | `#E9EBEF` / `rgba(255,255,255,.075)` | `--line`：`rgba(0,0,0,.075)` / `rgba(255,255,255,.08)` | `--ds-divider`；`border-ds-divider` | 同原型值 | **装饰性**，不要求 3:1；若承担识别边界不得用此 token | 旧 `line` 不改；新分割线保持轻 |
| 控件边框（装饰/非识别） | `--border-control` / `--line`（`v32.css:19,83`） | `#DDE0E6` / `rgba(255,255,255,.12)` | `--line` 较浅；`--line-strong` 更重 | `--ds-border-control`；`border-ds-control` | 同原型值 | 1.18–1.46，**仅非交互识别装饰/有充分其他识别依据时**；不作为输入/开关唯一边界 | 旧 `border-line` 不动；新组件按边界语义选用 |
| 可识别控件边界（新增语义，Q14 确认） | 原型无独立 token（其 `--border-control` 不达 3）；`core.css` 拖动/强边 `--line-strong` 也仅约 1.37–1.71 仅装饰 | 原型 `--border-control`：`#DDE0E6` / `rgba(255,255,255,.12)`（不达 3） | 无 | `--ds-border-interactive`；`border-ds-interactive`（Q14 确认） | **`#838B98` / `rgba(255,255,255,.34)`** | 浅 3.44(content)/3.18(page)/3.06(secondary)；深合成 3.13/3.09/3.02，仅适用于上述三种背景，selected 见 §2.4；用于输入框、选择器、未选中开关/复选框/单选、需要边界的控件；视觉较原型更深 | 新组件边界使用；不改旧 token |
| 强边框 / 拖动把手 | `--line-strong`（`core.css:31,101`） | `rgba(29,31,35,.16)` / `rgba(255,255,255,.17)` | `--line-strong`：`rgba(0,0,0,.14)` / `rgba(255,255,255,.16)` | `--ds-border-strong`；`bg-ds-border-strong` | 同原型值 | 仅装饰/非识别（BottomSheet grabber 等）；不用于控件识别 | 旧 `border-line-strong` 不动 |
| 焦点环 | `--focus-ring` / `--focus`（`v32.css:20,84`）；`--focus-halo`（`core.css:44,112`） | `#4769B2` / `#A8C4FF`；halo `rgba(71,105,178,.09)` / `rgba(168,196,255,.11)` | 无专用；旧 ring-accent | `--ds-focus-ring`、`--ds-focus-halo` | 同原型值 | 相邻背景 ≥3（浅 4.51–5.34，深 7.53–10.79）；必须 2px outline + offset 2px（行内 -2 需按所在表面测）；不在 action 上直接叠放（深仅 1.53） | 新组件显式焦点环；不改全局 outline:none |
| 主操作 | `--action-primary` / `--graphite`（`v32.css:21,85`；`core.css` graphite-ink） | `#202124` / `#EEF0F3`；文字 `#FFFFFF` / `#17191C` | 无；旧 Button primary 用旧 accent | `--ds-action-primary`、`--ds-action-primary-hover`、`--ds-action-primary-ink`；`bg-ds-action` | `#202124`/hover `#2C2F35`/ink `#FFFFFF`；深 `#EEF0F3`/hover `#FFFFFF`/ink `#17191C` | 文字 16.10/15.43 通过；按钮形状/文字为主要识别，无需 3:1 边框 | 仅新外观；旧 Button primary 仍旧蓝 |
| 强调色 | `--accent` / `--brand`（`v32.css:22,86`） | `#4769B2` / `#A8C4FF` | `--accent`：`#0a84ff` / `#3d9bff`（**同名冲突**） | `--ds-accent`；`text/bg/border-ds-accent` | 同原型值 | 选中/发送/链接/焦点强调；与白/深文字 via `accent-ink` 5.34/9.79 通过 | 旧 `--accent` 不动；旧主题测试继续验证 |
| 强调辅助 | `--brand-hover`、`--brand-ink`、`--accent-soft`（`core.css`） | hover `#3C5DA4`/`#B9CFFF`；ink `#FFFFFF`/`#101B33`；soft 见选中背景 | 旧 `--accent-ink` 白/白 | `--ds-accent-hover`、`--ds-accent-ink`、`--ds-accent-soft` | 同原型值（soft 同 selected） | 通过；hover 状态仍需实测文字/图标 | 新组件用；旧 `accent-ink` 保持 |
| 品牌文字 | `--brand-text`（`v32.css:38,91`） | `#35508F` / `#B6CBFB` | 无；旧链接用旧 accent | `--ds-brand-text`；`text-ds-brand` | 同原型值 | 7.20/7.79/6.58 与深 11.62/10.61/8.10 通过 4.5 | 新组件用；旧链接不变 |
| 成功色 | `--success-color` / `--success`（`v32.css:23,87`） | `#1E7A4B` / `#6ED3A1` | `--success`：`#30d158` / `#32d74b` | `--ds-success` | 同原型值 | 文字/图标 ≥3（实际 5.33/9.44）；正常状态多用次级文字+6px 点 | 旧 `success` 不动 |
| 成功软底 | `--success-soft`（`core.css:51,119`） | `#E4F2EA` / `#173326` | 无 | `--ds-success-soft` | 同原型值 | 非必要不用色块；如用须复测其上文字 4.5 | 新组件按需 |
| 警告色 | `--warning-color` / `--warning`（`v32.css:24,88`） | `#8A5A12` / `#F0BA70` | `--warning`：`#ff9f0a` / `#ffd60a` | `--ds-warning` | 同原型值 | 文字 5.25/5.91 与 7.84/9.82 通过；图标 ≥3 | 旧 `warning` 不动 |
| 警告软底 | `--warning-soft`（`core.css:53,121`） | `#FBF0DF` / `#382B17` | 无 | `--ds-warning-soft` | 同原型值 | 与 warning 文字 5.25/7.84 通过；半透明/合成复测 | 新组件使用；旧页面不用 |
| 危险色 | `--danger-color` / `--danger`（`v32.css:25,89`） | `#B42328` / `#FF9292` | `--danger`：`#ff453a` / `#ff6961` | `--ds-danger` | 同原型值 | 文字/图标通过（content/page/danger-surface） | 旧 `danger` 不动；`text-danger` 测试仍旧色 |
| 危险软底 | `--danger-soft`（`core.css:55,123`） | `#FBEAEB` / `#3C2225` | 无 | `--ds-danger-soft` | 同原型值 | 小面积徽标/软提示；文字需复测 | 新组件按需 |
| 危险横幅底/边框 | `--danger-surface`、`--danger-border`（`v31.css:10-11,28-29`） | `#FCF1F2` / `rgba(180,35,40,.22)`；`#2B1D1F` / `rgba(255,146,146,.25)` | 无 | `--ds-danger-surface`、`--ds-danger-border` | 同原型值 | 文字 danger 5.92/7.53 通过；边框 1.43–1.67 仅辅助，错误须配文字/图标，不靠边框单独识别 | 新 ErrorState/ConfirmDialog v321 |
| 用户气泡（后续） | `--user-bubble`（`core.css:58,126`） | `#EFF1F4` / `#24272D` | 旧对话自定 | 阶段 3 再收敛 `--ds-user-bubble` | 参考同原型 | 阶段 1 不改对话 | ADR-085 D1 已确认；不进入本阶段实现 |
| 遮罩 | `--scrim`（`core.css:60,128`） | `rgba(17,19,23,.34)` / `rgba(0,0,0,.58)` | 旧 Dialog `bg-black/20`、抽屉 `bg-black/30` | `--ds-scrim` | 同原型值 | 非文字遮罩；必要时验证叠加后可读性；色值按合成 | 仅新外观/新组件；旧 Dialog 遮罩不改 |
| 毛玻璃（参考） | `--surface-glass`（`core.css:28,96`） | `rgba(255,255,255,.78)` / `rgba(25,27,31,.8)` | `--glass` 旧值 | 阶段 1 不新增常规 token；必要时 `--ds-surface-glass` | 同原型 | 不在认证页大面积使用；不得装饰性毛玻璃铺底；若用作背景文字须按合成后验证 4.5 | 仅后续浮层；旧 `.glass` 不改 |
| 代码/终端色（参考） | `--code-bg/head`、`--tok-*`、`--terminal-*`（`core.css`/`v31.css`） | 见 `core.css:63-72`、`v31.css:13-20` | 终端硬编码 `#0f1115` 等 | 阶段 4 资源迁移再收敛 `--ds-code-*`/`--ds-terminal-*` | 阶段 1 不动 | 不改现有终端/编辑器/预览主题 | 资源阶段处理 |

> 实现补充（2026-12-20，DS-2）：为保证 Q14 语义明确，新增 `--ds-border-interactive-selected`（浅 `#4769B2` / 深 `#A8C4FF`，即选中背景上的可识别边界，见 §2.4）与 `--ds-danger-ink`（原型 `--danger-solid-ink`：浅 `#FFFFFF` / 深 `#2B0B0D`，供危险主按钮文字）；不修改旧 token 与冻结原型。

## 4. 字体、字号、字重、行高

### 4.1 字体栈

| 项目 | 原型变量 | 冻结原型实际值 | 正式已有 | 建议正式语义变量 | 候选值 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 无衬线字体 | `--font-sans`（`core.css:15-17`） | `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif` | `@theme --font-sans`：`-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Segoe UI", sans-serif`；`body` 使用 | `--ds-font-sans`；`font-ds` | 同原型 | 新组件/认证页全部正文、标题、控件 | 旧 `body`/旧页面保持旧栈；新组件显式 `font-ds` |
| 等宽字体 | `--font-mono`（`core.css:18-19`） | `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace` | `@theme --font-mono`：`ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` | `--ds-font-mono`；`font-ds-mono` | 同原型 | 代码、命令、日志、Diff、配对码/短编号 | 旧代码/终端不改；认证配对码使用新 mono |

### 4.2 字号 / 行高 / 字重层级

> 原型 CSS 的字号以角色分散定义；正式旧页面字号高度分散（大量 `text-[9px]`–`text-[18px]` 任意值，无统一 token），阶段 1 只为新组件建立角色 token，不全局改旧页面字体。以下为冻结原型值与建议正式语义；字号/权重/行高不涉及偏离原型的调整。

| 角色 | 原型选择器 / 来源 | 冻结原型实际值（字号/行高/字重/字距） | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|
| 登录页标题 | `.login-title`（`mobile.css:202`） | `28px / 36px / 600 / -0.025em`；`margin-top:22px` | `--ds-type-auth-title-size:28px`、`--ds-type-auth-title-leading:36px`、`--ds-weight-semibold:600` | 登录/注册/Auth 异常页面主标题 | 仅 Auth 壳；旧标题不动；大文本阈值 3 但实际 15+ |
| 登录页域/实例副标题 | `.login-domain`（`mobile.css:210`） | `15px / 22px / 400 / 0.005em`；`margin-top:6px`；次级文字色 | `--ds-type-auth-domain-size:15px`、`--ds-type-auth-domain-leading:22px`、`--ds-weight-regular:400` | 当前 `window.location.host` 显示 | 长域名/IPv6/端口需安全换行，320 不溢出 |
| 登录主按钮 | `.login-primary`（`mobile.css:224`） | `16px / 22px / 500 / 0.005em`；高 52、圆角 15 | `--ds-type-auth-action-size:16px`、`--ds-type-auth-action-leading:22px`、`--ds-weight-medium:500` | Auth 主操作 | 新 Button v321；旧按钮不变 |
| 登录次按钮 | `.login-secondary`（`mobile.css:261`） | `15.5px / 22px / 500`；高 46、圆角 13 | `--ds-type-auth-secondary-size:15.5px`、`--ds-type-auth-secondary-leading:22px` | 注册/返回登录/次级文字操作 | 同上 |
| 帮助折叠按钮 | `.help-toggle`（`mobile.css:283`） | `14px / 20px / 500`；`min-height:44px`、圆角 10 | `--ds-type-help-size:14px`、`--ds-type-help-leading:20px` | “无法登录？”/帮助 disclosure | 触控 ≥44；键盘语义 |
| 帮助面板正文 | `.login-help-panel p`（`mobile.css:311`） | `13.5px / 21px / 400` | `--ds-type-help-body-size:13.5px`、`--ds-type-help-body-leading:21px` | 帮助面板说明、注册提示 | 新 Auth 组件；文字 ≥4.5 |
| 移动一级页面标题 | `.mg-primary-title-row h1`（`<900px`，`v32.css`） | `32px / 38px / 600`，左对齐 | `--ds-type-page-title-mobile-size:32px`、`--ds-type-page-title-mobile-leading:38px` | 后续管理一级页 | DS-5a `PageHeader` 预置；不迁移旧页 |
| 桌面一级页面标题 | `.mg-primary-title-row h1`、`.mg-responsive-head .mg-page-title`（≥900px） | `26px / 32px / 600`，左对齐 | `--ds-type-page-title-desktop-size:26px`、`--ds-type-page-title-desktop-leading:32px` | 后续管理桌面页 | 同上 |
| 桌面详情标题 | `.mg-detail-page-head .mg-page-title`（≥900px） | `22px / 28px / 600`，左对齐 | `--ds-type-detail-desktop-size:22px`、`--ds-type-detail-desktop-leading:28px` | 后续详情 | 同上 |
| 详情主标题 | `.mg-detail-head h1` | `20px / 26px / 600`（宽容器 22/28） | `--ds-type-detail-size:20px`、`--ds-type-detail-leading:26px` | 后续列表+详情分栏 | 同上 |
| 移动二级紧凑导航标题 | `.mg-compact-nav .detail-title` / `.mg-page-head .mg-page-title`（<900px） | `17px / 22px / 600`，居中 | `--ds-type-nav-title-mobile-size:17px`、`--ds-type-nav-title-mobile-leading:22px` | `CompactNavigation`/移动详情 | DS-5a 组件 |
| 列表主文字 | `.mg-list-text strong`、`.set-title`、`.conn-name` | `16px / 22px / 450` | `--ds-type-list-size:16px`、`--ds-type-list-leading:22px`、`--ds-weight-list:450` | GroupedList/ListRow 主文字；允许换行不省略主标题 | DS-5a；旧列表不动 |
| 正文/表单 | 设计系统 §3；`.mg-field input`（`v32.css:1283`） | `15–16px`；输入 `16px / 22px`；字重 400–450；移动输入 `.composer-input` `16px / 26px / 400` | `--ds-type-body-size:15px`、`--ds-type-body-leading:22px`、`--ds-type-input-size:16px`、`--ds-type-input-leading:22px` | 表单、正文、移动输入 16px 防缩放 | 新旧不冲突；旧 `body 13.5` 不改 |
| 辅助/列表副文字 | `.mg-list-text small`、`.set-summary`、`.mg-detail-meta` | `13px / 18–20px / 400–450` | `--ds-type-caption-size:13px`、`--ds-type-caption-leading:18px` | 说明、状态文字、列表副标题（颜色按 §2 候选，禁止用不达 4.5 的 tertiary 文字） | 新组件；旧辅助保持不变 |
| 分组标题 | `.mg-group-label`、`.settings-label` | `13px / 18px / 500`；左缩进 4px；与列表间距 8px | `--ds-type-group-label-size:13px`、`--ds-type-group-label-leading:18px`、`--ds-weight-group:500` | `SectionHeader`/分组标题 | DS-5a 组件 |
| 工具栏文字 | `.comp-btn`（Composer） | `13px / 18px / 400–500` | `--ds-type-toolbar-size:13px`、`--ds-type-toolbar-leading:18px` | 后续 Composer/工具栏 | 仅登记，不改旧 Composer |
| 代码/日志 | `.mg-log`、`.mg-code-inline`、`.rec-cmd` | `12–12.5px / 19–21px / 400–500`，mono | `--ds-type-code-size:12px`、`--ds-type-code-leading:19px`、`--ds-type-code-emphasis-size:12.5px` | 后续代码/日志/Diff；认证仅短编号/配对码用 mono 派生 | 旧代码/终端不改 |

字重 token：`--ds-weight-regular: 400`、`--ds-weight-list: 450`、`--ds-weight-medium: 500`、`--ds-weight-semibold: 600`。新组件不得随意引入 650/700。排版约定：正文/辅助 `text-wrap: pretty; line-break: strict; word-break: normal; overflow-wrap: break-word`；标题 `text-wrap: balance`；长路径/命令/错误/域名/IP `overflow-wrap: anywhere`；旧页面不追加全局规则。

## 5. 间距、圆角与登录几何

### 5.1 间距

| 项目 | 原型变量 | 冻结原型实际值 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 基础间距阶梯 | `--s-1`…`--s-12`（`v32.css:61-69`） | `4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48px`（4px 基准） | Tailwind v4 默认 4px spacing；无自定义间距变量 | `--ds-space-1`…`--ds-space-12` 对应原值；Tailwind spacing utility 可用 | 所有新组件内边距/间距 | 追加 token；不改旧间距 |
| 认证页水平内边距 | `.login-inner`（`mobile.css:159`） | `24px` 左右 + `.login-scroll` 的 `--safe-left/right` | 旧 AuthScreen `px-4 py-8 sm:px-6 sm:py-10` | Auth 壳常量：分别 `calc(var(--ds-safe-left) + 24px)` / `calc(var(--ds-safe-right) + 24px)` | Auth 手机/桌面 | 新 Auth 替代旧卡片；旧页面不影响 |
| 认证页顶部/底部留白 | `.login-inner` | 顶部 `calc(safe-top + 28px)`；底部按原型 demo note 去掉后使用 `calc(var(--ds-safe-bottom) + 16px)` | 旧 `py-8`/`sm:py-10` | Auth 壳常量 | Auth 滚动容器 | 无 demo note；短视口可滚动 |
| 认证块与操作间距 | `.login-block` / `.login-title` / `.login-domain` / `.login-actions` / `.login-secondary` / `.login-help` | 块 `max-width:360px`；标题上 `22px`；域名上 `6px`；操作组上 `36px`；次按钮上 `8px`；帮助上 `10px`；帮助面板 padding `14px 16px 15px` | 旧卡片 `max-w-[420px] p-5 sm:p-7` | 组件常量/Spec | Auth 几何验收（硬约束见 visual-acceptance） | 旧 Auth 有意变化；其他页面无影响 |
| 移动页面水平边距（后续） | `.manage-page` | `16px` | 旧弹窗 p-4 等 | `--ds-space-page-mobile:16px` | 后续管理一级页 | 仅登记 |
| 桌面内容区边距（后续） | `.manage-scroll` | 左右 32、顶部 28+2；设置最大宽 800、自动化/运维 1120 | 旧弹窗 920 | `--ds-space-page-desktop:32px` | 后续管理空间 | 不改旧弹窗 |
| 分组/行间距 | `v32.css` | 分组间 24；标题与列表 8；行水平 14；图标-文字 12；行最小高 54/68；图标容器 30 | 旧列表紧凑 | `GroupedList`/`ListRow` Spec | DS-5a | 新组件独立 |

### 5.2 圆角

| 项目 | 原型变量 | 冻结原型实际值 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 图标容器 | `--r-icon` | `8px` | `--r-sm:6px`；旧 `rounded-md/lg` | `--ds-radius-icon`（`rounded-ds-icon`） | 30×30 图标底、标签 | 新组件；旧圆角不变 |
| 控件/菜单项 | `--r-control` | `10px` | `--r-md:10px` | `--ds-radius-control`（`rounded-ds-control`） | 菜单项、选择项、小控件 | 同上 |
| 按钮/输入框 | `--r-button` | `12px` | `--r-lg:14px`；旧 Input/Button `rounded-lg`/`[9px]` | `--ds-radius-button`（`rounded-ds-button`） | 新 Button/Input/Textarea/Select/表单卡 | 不改变旧组件 |
| 分组容器 | `--r-group` | `18px` | `--r-xl:18px` | `--ds-radius-group`（`rounded-ds-group`） | GroupedList/信息分组 | DS-5a |
| 弹窗/居中 Sheet/Alert | `--r-dialog` | `22px` | 旧 Dialog `rounded-2xl`=16px | `--ds-radius-dialog`（`rounded-ds-dialog`） | 新 Dialog/ConfirmDialog/BottomSheet 桌面 | 新外观显式；旧弹窗默认不改 |
| Composer 桌面 | `--r-composer` | `24px` | 旧 Composer 自定 | 阶段 3 收敛 `--ds-radius-composer` | 桌面 Composer | 阶段 1 不改 |
| Composer 移动 | `--r-composer-mobile` | `22px` | 旧 Composer 自定 | 同上 `--ds-radius-composer-mobile` | 移动 Composer | 同上 |
| 移动 Bottom Sheet 顶部 | 规则值（`design-system.md:111`） | `26px`（顶部；底部直角） | 无 | `--ds-radius-sheet-mobile`（`rounded-t-ds-sheet`） | 移动 BottomSheet | DS-4 |
| 登录专用圆角（派生） | `.login-logo` / `.login-primary` / `.login-secondary` / `.login-help-panel` | logo `19px`；主按钮 `15px`；次按钮 `13px`；帮助面板 `16px` | 旧 Auth 各不同 | `--ds-radius-auth-logo:19px`、`--ds-radius-auth-primary:15px`、`--ds-radius-auth-secondary:13px`、`--ds-radius-auth-panel:16px` | 仅认证壳/状态面板 | 新 Auth；不污染通用默认 |

## 6. 阴影

| 项目 | 原型变量 | 冻结原型实际值（最终级联）浅 / 深 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 柔和阴影 | `--shadow-soft`（`v32.css:49`；深色 `core.css`） | `0 1px 2px rgba(16,24,40,.03), 0 4px 12px rgba(16,24,40,.04)` / `0 1px 2px rgba(0,0,0,.3), 0 6px 18px rgba(0,0,0,.3)` | `--shadow-card` 旧较小 | `--ds-shadow-soft`；`shadow-ds-soft` | 登录帮助面板、轻量浮层；分组列表无阴影 | 新 Auth 面板；旧 `shadow-card` 不改 |
| 浮层阴影 | `--shadow-float`（`v31.css:7`；深色未覆盖，沿用） | `0 4px 12px rgba(16,24,40,.08), 0 16px 42px rgba(16,24,40,.13)` / 同左（原型级联实际值） | `--shadow-pop`/`--shadow-window` | `--ds-shadow-float` | Dialog/BottomSheet/Alert/Popover | 新外观；旧 `shadow-pop` 不改 |
| 卡片阴影 | `--shadow-card`（`core.css:74,142`） | `0 1px 2px rgba(16,24,40,.04), 0 10px 32px rgba(16,24,40,.07)` / `0 1px 2px rgba(0,0,0,.35), 0 12px 36px rgba(0,0,0,.4)` | `--shadow-card` 旧 | `--ds-shadow-card`（`shadow-ds-card`） | 极少数真需浮起卡片；管理分组列表无阴影 | 旧 shadow 不改 |
| Composer 阴影 | `--shadow-composer`（`v32.css` 多个重复定义最终值） | `0 1px 2px rgba(16,24,40,.03), 0 6px 18px rgba(16,24,40,.045)` / `0 1px 2px rgba(0,0,0,.22), 0 8px 24px rgba(0,0,0,.3)` | 阶段 1 不改旧 Composer | `--ds-shadow-composer`（阶段 3） | 后续 Composer | 仅登记 |
| 登录 Logo 阴影 | `.login-logo`（`mobile.css:181-196`） | `0 1px 2px rgba(16,24,40,.05), 0 10px 28px rgba(16,24,40,.08)` / `0 1px 2px rgba(0,0,0,.3), 0 12px 30px rgba(0,0,0,.4)` | 无 | `--ds-shadow-auth-logo` | Auth Logo 64×64 | Auth 专用 |
| 登录主按钮阴影 | `.login-primary`（`mobile.css:224-250`） | `0 1px 2px rgba(16,24,40,.12), 0 8px 20px rgba(16,24,40,.1)` / `0 1px 2px rgba(0,0,0,.4), 0 10px 26px rgba(0,0,0,.35)` | 旧 Button shadow `0 1px 2px rgba(0,0,0,.12)` | `--ds-shadow-auth-primary` | Auth 主按钮 | 仅 Auth 主操作 |

## 7. 动效时间与缓动

| 项目 | 原型变量 / 来源 | 冻结原型实际值 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 标准缓动 | `--ease`（`core.css:21`） | `cubic-bezier(0.22, 1, 0.36, 1)` | `CollapsibleSidebar`/`Tabs` 各自硬编码曲线 | `--ds-ease-standard` | 弹层/折叠/新组件过渡 | 不改旧侧栏/Tabs 曲线 |
| 快速/悬停/按压 | `core.css`/`mobile.css`/`v32.css` | 按压 `110–120ms`；hover/颜色 `110–140ms`；控件 `140ms` | 旧 Tailwind 默认 150ms | `--ds-duration-press:110ms`、`--ds-duration-hover:120ms`、`--ds-duration-control:140ms` | 按钮/菜单/输入/开关 | 新组件用；旧过渡不变 |
| 切换/遮罩/弹层 | 原型 CSS | 开关 `180ms`；遮罩/弹层 fade `180–200ms`；expander `240ms`；Bottom Sheet `280ms`；登录 hero fade-up `560ms`（actions 延迟 70ms、help 130ms） | 旧 `Toast` 200ms；旧 Dialog 无自定/Radix 默认 | `--ds-duration-toggle:180ms`、`--ds-duration-overlay:200ms`、`--ds-duration-expander:240ms`、`--ds-duration-sheet:280ms`、`--ds-duration-enter:560ms`、`--ds-duration-stagger-1:70ms`、`--ds-duration-stagger-2:130ms` | 新 Dialog/BottomSheet、帮助折叠、Auth 进入 | 新组件用；旧动画不改；`prefers-reduced-motion: reduce` 下全局压至 0.01ms 且新组件显式 `animation:none`（不新增 `!important`） |

## 8. 层级（z-index）

> 不把原型单屏 z-index 数值搬到正式应用；沿用正式现有层级带，保留旧层级测试与浮层语义。阶段 1 不改旧层级。

| 语义层 | 原型参考值（仅说明） | 正式现有层级/来源 | 建议正式层级约束 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|
| 基础内容 / 粘性 / 分隔 | `auto/0`、局部 `1–30` | Tailwind `z-10`（Composer 等）、`z-30` 分隔条 | `--ds-z-base:0`、`--ds-z-sticky:10`、`--ds-z-resizer:30` | 页面内容、局部浮标 | 不随意超父级 |
| 窗口层 | 原型无独立窗口模型 | `WindowLayer z-40` | `--ds-z-window:40` | 旧/后续资源窗口 | 不改 |
| 顶栏 | 原型 `.m-topbar z-20` | `TopBar z-50` | `--ds-z-topbar:50` | 旧顶栏 | 不改 |
| 移动抽屉/导航 | 原型约 80 | `AppShell` 移动抽屉 `z-[150]` | `--ds-z-drawer:150` | 移动导航 | 不改 |
| 菜单/Popover/Dropdown | 原型 `.popover z-95` | `DropdownMenuContent z-[200]`；项目右键 `z-[220]`；FormSelect 内容 `z-[350]` | `--ds-z-popover:200`；新菜单 200；保留既有特殊层级 | 菜单/选择器 | 不改默认 `z-[200]`/`z-[350]` |
| 对话框遮罩/内容 | 原型 `.overlay-root z-90` | `Dialog` 遮罩 `z-[300]`、内容 `z-[301]` | `--ds-z-dialog-overlay:300`、`--ds-z-dialog:301` | Dialog/BottomSheet | 新外观沿用 Radix Dialog 结构 |
| 嵌套对话框 | 原型单层叠加 | 嵌套遮罩 `z-[310]`、内容 `z-[311]`（`ModelSettingsDialog.test` 断言） | `--ds-z-dialog-nested-overlay:310`、`--ds-z-dialog-nested:311` | 旧管理弹窗内确认/子弹窗 | 禁止默认改层级；新页面避免多层叠加 |
| Tooltip/能力提示 | `title`/`data-tip` | `Hint z-[200]`；`ModelCapabilities z-[320]` | `--ds-z-tooltip:320`（按需） | 提示气泡 | 旧调用保持 |
| 附件预览 | 原型无真实附件 | `AttachmentPreview z-[340]` | `--ds-z-preview:340` | 附件预览 | 不改 |
| Toast 提示层 | 原型 `.toast z-150` | `Toast` 全局层 `z-[360]`、`top-14`（`toast.tsx`/`ui-feedback.md`） | `--ds-z-toast:360`；保持全局唯一层与 `ToastHost` | 所有操作反馈 Toast | 不采用 150；保留旧 `Toast.test` 断言 |

## 9. 移动端安全区域、视口与软键盘

| 项目 | 原型变量 | 冻结原型实际值 | 正式已有 | 建议正式语义变量 | 使用场景 | 迁移影响 |
|---|---|---|---|---|---|---|
| 安全区变量 | `--safe-top/bottom/left/right`（`core.css:83-86`） | `env(safe-area-inset-*, 0px)`；测试类 `html.sim-safe` 模拟 47/34 | 无；`index.html` 当前无 `viewport-fit=cover`；旧页未使用 env | `--ds-safe-top/bottom/left/right` = `env(safe-area-inset-*, 0px)` | 新认证壳、后续布局 | **阶段 1 不全局添加 `viewport-fit=cover`**：旧顶栏/底部未适配，贸然开启会使旧页面贴刘海；阶段 1 Auth 在默认 viewport 下由浏览器安全区避让，变量/公式就绪并用模拟非零值验证；阶段 2/6 全部页面适配后评估开启 |
| 动态视口 | 原型 `100vh` + `@supports (height:100dvh)` | 支持 `100dvh`；移动工作空间底部净空 `calc(58+8+safe-bottom+28)` | 旧 AppShell `h-screen`；Auth `min-h-screen` | 新组件用 `min-h-dvh` + `min-h-screen` 回退；阶段 1 不改旧 AppShell | 新 Auth 全高滚动、后续 BottomSheet/Composer | 不改旧工作区 |
| 认证安全区公式 | `mobile.css:149-172` | 横向 safe-left/right + 24；顶部 safe-top+28；底部按正式无 demo note 使用 safe-bottom+16 | 无 | Auth 壳常量 `--ds-auth-pad-inline:24px`、`--ds-auth-pad-top:28px`、`--ds-auth-pad-bottom:16px` + safe tokens | Auth 页安全区/横屏/窄屏 | 测试可覆盖 `--ds-safe-*` 验证非零；真实 iOS/Android 列未验证 |
| 软键盘/文本缩放 | 原型仅模拟 keyboard；`-webkit-text-size-adjust:100%` | viewport 缩短、输入 16px；无真实移动验证 | 无统一 | Auth `min-h-dvh` + `overflow-y:auto` + `scroll-padding-bottom`；输入 16/22；按钮/帮助 44px；不阻止系统放大；200% 缩放不横向溢出 | 移动认证 | 仅 CSS/Chromium 模拟与真机未验证记录；不全局改 viewport/缩放 |

## 10. 原型登录页计算样式实测（视觉验收基准）

在 Chromium（390×844 与 1440×900，浅色/深色）实测 `prototype.html?screen=login&embed=1`：

| 元素 | 390×844 实测 | 1440×900 实测 | 深浅差异 |
|---|---|---|---|
| `.login-block` | 宽 342（390−48），x=24，高 346；`max-width:360px` | 宽 360，x=540，高 346 | 无几何差异 |
| `.login-logo` | 64×64，背景 `#FFFFFF`/`#191B1F`，圆角 19px，内 SVG 34×34 | 同左 | 背景与阴影 token 切换 |
| `.login-title` | 28/36，600，字距 −0.7px，`margin-top:22px`，颜色 `#1D1D1F`/`#F5F5F7` | 同左 | 颜色 token |
| `.login-domain` | 15/22，`margin-top:6px`，颜色 `#646972`/`#A3A8B2` | 同左 | 颜色 token |
| `.login-actions` | `margin-top:36px`，宽 342，高 106（52+8+46） | 宽 360 | 无 |
| `.login-primary` | 高 52，圆角 15，背景 `#202124`/`#EEF0F3`，文字 `#FFFFFF`/`#17191C`，16/22 500 | 同左，宽 360 | 颜色与阴影 token |
| `.login-secondary` | 高 46，`margin-top:8px`，圆角 13，透明底，文字 `#35508F`/`#B6CBFB`，15.5/22 500 | 同左 | 颜色 token |
| `.help-toggle` | `min-height:44px`，圆角 10，文字 `#646972`/`#A3A8B2`，14/20 500，图标 15px | 同左 | 颜色 token |
| `.login-help-panel` | `margin-top:2px`，padding `14px 16px 15px`，圆角 16，背景 `--panel`，阴影 `--shadow-soft`；正文 13.5/21 400 | 同左 | 背景/阴影/文字 token |
| 页面背景 | `#F5F6F8` / `#101114` | 同左 | token |

> 正式 Auth 页无原型底部 `.demo-note`（“原型演示 · 不连接真实认证”），垂直居中位置扣除该说明后有约十几像素差异；几何验收以元素尺寸/间距/相对居中公式为准，允许差异见 [visual-acceptance.md](visual-acceptance.md)。正式页不复制 `demo-note`。登录页对比度基准：标题/主文字/域/按钮/帮助/面板正文/链接等均按 §2.2 的 4.5:1 检查，Logo/按钮阴影/装饰不强制 3:1；输入框边界若采用 `--ds-border-interactive` 候选需满足 3:1（Q14 待确认）。
