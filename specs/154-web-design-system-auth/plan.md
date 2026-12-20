# 154 实施计划：渐进式设计系统与认证页面

> 对应规格：[spec.md](spec.md)。本文件只说明“怎么做”，不改变需求；状态映射、安全约束、组件规格与人工审批范围以 spec 为准。<br>
> 视觉基准：[V3.2.1](../../docs/prototypes/ui-redesign/v3.2.1/design-freeze.md)；变量映射：[token-mapping.md](token-mapping.md)；组件审计：[component-inventory.md](component-inventory.md)；视觉验收：[visual-acceptance.md](visual-acceptance.md)。

## 1. 技术方案

### 1.1 总体思路

在**不改旧变量值、不改旧共享组件默认外观、不改认证协议**的前提下，分三层落地阶段 1：

1. **Token 层（DS-2）**：在 `apps/web/src/styles/design-tokens.css` 新增 `--ds-*` 语义变量，浅色在 `:root`、深色在 `:root[data-theme="dark"]`，全部与 V3.2.1 实际 CSS/计算值一致。`global.css` 通过 Tailwind v4 `@theme inline` 追加 `--color-ds-*`、`--radius-ds-*`、`--font-ds*`、`--shadow-ds-*` 映射，并追加少量带 `ds-` 前缀的新 utility/组件规则（焦点环等）。旧 `tokens.css`、旧 `@theme inline` 映射、旧 base/style 规则**一行不改**。`ThemeProvider` 逻辑不改，不增加存储键或第二套主题状态；新组件只读 `--ds-*`，因此 `html[data-theme]` 切换同时覆盖普通 DOM、Radix Portal 与 body 级 Toast。
2. **组件层（DS-3a/3b/4/5）**：保留现有导出与默认 legacy 外观；为被现有页面消费的共享组件增加显式 `appearance?: "legacy" | "v321"`（默认 `legacy`）和必要的尺寸/variant/loading/错误 props；新增 `Switch`、`Radio`、`LoadingIndicator`、`Field/FieldError`、`BottomSheet`、页面结构与分组组件。新组件直接按 `--ds-*` 与 spec §10 实现，不读业务 store、不发请求、不导入 `@/` 别名。
3. **认证页面（DS-6/DS-7）**：保留 `HomeRoute`/`useAuth`/`useSessionMonitor`/`AuthScreen` 全部业务状态机、API 调用、存储、防重与错误映射；把 `AuthScreen` 的 JSX 拆成 Auth 页面壳与按阶段渲染的呈现组件，使用 V3.2.1 居中开放块、Logo、主/次按钮、帮助折叠、输入/字段错误/状态面板/Toast v321。配对码错误的 `CODE_INVALID` 由全局 Toast 改为输入下方 `FieldError`（保留文案与输入内容），其余操作错误继续走统一 Toast。保留所有 `data-stage`/`data-auth-stage`/`data-request-id`/`#pair-code`/可访问名称。

### 1.2 Token 实现约束

- `design-tokens.css` 只声明变量，不写选择器样式；`@theme inline` 中的新键以 `ds-` 前缀隔离，避免与旧 `surface-2/accent/line` 冲突。建议映射：

```css
@theme inline {
  --color-ds-page: var(--ds-bg-page);
  --color-ds-content: var(--ds-bg-content);
  --color-ds-secondary: var(--ds-bg-secondary);
  --color-ds-hover: var(--ds-bg-hover);
  --color-ds-selected: var(--ds-bg-selected);
  --color-ds-ink: var(--ds-text-primary);
  --color-ds-ink-2: var(--ds-text-secondary);
  --color-ds-ink-3: var(--ds-text-tertiary);
  --color-ds-ink-disabled: var(--ds-text-disabled);
  --color-ds-divider: var(--ds-divider);
  --color-ds-control: var(--ds-border-control);
  --color-ds-focus: var(--ds-focus-ring);
  --color-ds-action: var(--ds-action-primary);
  --color-ds-action-hover: var(--ds-action-primary-hover);
  --color-ds-action-ink: var(--ds-action-primary-ink);
  --color-ds-accent: var(--ds-accent);
  --color-ds-brand: var(--ds-brand-text);
  /* success / warning / danger / soft / surface 同理 */
  --radius-ds-icon: var(--ds-radius-icon);
  --radius-ds-control: var(--ds-radius-control);
  --radius-ds-button: var(--ds-radius-button);
  --radius-ds-group: var(--ds-radius-group);
  --radius-ds-dialog: var(--ds-radius-dialog);
  --font-ds: var(--ds-font-sans);
  --font-ds-mono: var(--ds-font-mono);
  --shadow-ds-soft: var(--ds-shadow-soft);
  --shadow-ds-float: var(--ds-shadow-float);
  --shadow-ds-card: var(--ds-shadow-card);
}
```

- 新组件一律使用 `--ds-*`/`ds-*` utility；禁止写死颜色、禁止使用 Tailwind 默认 `dark:` 变体。动效使用 `--ds-duration-*`/`--ds-ease-standard`；已有全局 `prefers-reduced-motion` 规则继续兜底，新组件另显式设 `animation: none`（不新增 `!important` 覆盖旧规则）。
- 焦点 utility：在 `global.css` 追加 `.ds-focus-ring`（`&:focus-visible { outline: 2px solid var(--ds-focus-ring); outline-offset: 2px; }`）与行内变体/组件自身 class，不修改旧 `:focus-visible { outline: none }`。
- 安全区变量 `--ds-safe-*: env(safe-area-inset-*, 0px)` 在 `:root` 声明；阶段 1 **不修改 `index.html` 的 viewport meta**（旧页未消费安全区）；Auth 壳使用安全区公式，组件/视觉测试通过覆盖 `--ds-safe-*` 验证非零值。`viewport-fit=cover` 留待全应用页面适配阶段（阶段 2/6）统一开启。
- 层级常量沿用正式现有带（窗口 40、顶栏 50、抽屉 150、Popover 200、Dialog 300/301、嵌套 310/311、Tooltip 320、附件预览 340、Toast 360），不引入原型单屏 z 值；新组件只使用已有 Radix Portal/层级约定，Token 文档记录语义映射。
- 旧页面零变化保障：新文件/新映射只新增变量与 `ds-*` 类；修改 `global.css` 只允许追加，不触碰旧 `@layer base`、旧 `body 13.5px`、旧 utility、旧阴影/滚动条/reduced-motion；不创建全局元素重置。

### 1.3 组件兼容实现方式

- **显式外观切换**：共享组件内部用一个小型纯函数/映射（`appearance === "v321" ? v321Classes : legacyClasses`）选择 class 字符串，不复制业务逻辑、不复制两套组件树；`appearance` 默认 `"legacy"`。`DialogContent` 通过内部 context 将 appearance 传给 `DialogTitle`/`DialogDescription`；`DropdownMenuContent` 通过 context 传给 Item/RadioItem/Label/Separator；`FormSelect`/`Tabs` 同样显式传递。旧调用不传 `appearance` 时 class 输出保持逐字节等价，保证旧测试/视觉基线 0 差异。
- **Props 类型**：直接从现有 `ComponentPropsWithRef`/Radix 类型扩展；新增 props 均显式类型，不用 `any`/`@ts-ignore`。复杂组件（Field、ListRow、PageHeader、BottomSheet、Toast）在各自文件导出 Props 接口并通过 `packages/ui/src/index.ts` 导出类型。
- **新增组件位置**：`@larness/ui` 按文件组织（如 `field.tsx`、`switch.tsx`、`radio.tsx`、`loading-indicator.tsx`、`bottom-sheet.tsx`、`page-header.tsx`、`compact-navigation.tsx`、`section-header.tsx`、`grouped-list.tsx`、`list-row.tsx`、`detail-row.tsx`、`icon-container.tsx`、`status-indicator.tsx`、`empty-state.tsx`、`error-state.tsx`），类型与实现一起；`index.ts` 统一导出。`Select` 复用 `FormSelect`，`AlertDialog` 由 `ConfirmDialog` 的 v321 外观承担，不新增平行导出。
- **测试位置**：`@larness/web` 已承载 Vitest/happy-dom 与 `@larness/ui` 测试（现有 `Toast.test.tsx` 在 `apps/web`）；新增组件测试放 `apps/web/src/components/ui/*.test.tsx` 或既有 `components/common/*.test.tsx`，直接 import `@larness/ui`；`@larness/ui` 保持 `typecheck` 无测试依赖。组件测试覆盖 spec §10 共同基线与各组件差异项（焦点/键盘/触控 44/深色 token/长文本/ARIA/回调/防重/布局稳定）。
- **Toast 规则保留**：`TOAST_LAYER_CLASS`/`toastLayer()`/`ToastHost`/portal 逻辑不改；`appearance="v321"` 只改内部呈现与移动命中区（≥44px 的 retry/关闭），不创建第二提示层、不改 `top-14`/`z-[360]`、不改变单条替换/自动消失/error 持久/`ToastHost` 挂载位置。`ErrorMessage` 增加可选 `appearance` 透传，默认 legacy。
- **Dialog/BottomSheet**：`BottomSheet` 基于 Radix Dialog 原语实现响应式容器（<768px 底部 sheet，≥768px 居中 440px），复用 Portal/Overlay/焦点陷阱；`DialogContent` 的 v321 外观默认居中与 22px 圆角/遮罩 `--ds-scrim`，保留 `overlayClassName` 与 `z-[300]/[301]` 嵌套协议；`ConfirmDialog` v321 桌面 380px Alert，`role="alertdialog"`，初始焦点取消，pending 阻止 Esc/外部关闭，继续使用 `ToastHost` 内的错误 Toast（不新增行内错误条）。`Toast` 与 Dialog Portal 因 `:root` token 自动继承主题；`DialogContent` 仍自动包裹 `ToastHost`。
- **Switch/Checkbox/Radio**：优先原生 input + 可访问 label/自定义视觉或原生 button+ARIA（Switch `role="switch"` + `aria-checked`），不引入新 Radix 依赖；命中区用外层 label/行或伪元素扩展至 ≥44px；开关与整行点击区独立。
- **页面结构组件**：只做展示/组合，不内置路由、查询、业务状态；响应式断点按 V3.2.1 的 900 管理断点用 CSS 容器/媒体查询类（新组件可用 `@media (min-width:900px)` 新 CSS 或 Tailwind `min-[900px]:` 变体，不改变旧页面断点）；移动 BottomSheet 用 `min-width:768px`。`PageHeader` 返回动作由调用方提供，不自行操作 history。
- **不新增 `!important`/高特异性覆盖**：新样式靠 utility/明确 class；仅保留仓库已有的 reduced-motion/拖拽 cursor 规则；如果实现中需要提高优先级，优先拆分组件 class/参数，不叠加选择器。

### 1.4 认证页面呈现拆分

保留 `HomeRoute.tsx` 的查询顺序与门禁，`useAuth.ts`/`useSessionMonitor.ts` 不改。`AuthScreen.tsx` 仅重构呈现：

```text
features/auth/
  AuthScreen.tsx          // 业务状态机与回调（保留现有 hooks/API/storage/防重/错误映射）
  AuthShell.tsx           // 新：V3.2.1 居中壳、Logo、标题/域名、帮助区、滚动/安全区
  AuthViews.tsx           // 新：各状态的呈现组件（登录/注册/等待/配对码/enrollment/error/unsupported）
  AuthFrame.tsx           // 改：AuthErrorState 使用新 Auth 壳与稳定文案；AuthCard 可删除/并入
  AccessNotice.tsx        // 改：保留 accessNoticeFor 逻辑，渲染用新异常壳
  useAuth.ts              // 不改
  useSessionMonitor.ts    // 不改
```

- `AuthScreen` 保留 `Stage`、data 属性、所有 handlers；视图组件只接收状态与回调，不直接调用 `apiFetch`/`sessionStorage`/`useQueryClient`。
- 状态视图复用同一个 `AuthShell`（标题/域名/内容/帮助/次操作区），不同阶段仅切换内容块；`returnToLogin`、显式重新申请等操作保持原 handler。
- 帮助折叠新增在 Auth 壳的 idle 状态（对应 S-27）：本地 `useState` 控制 `aria-expanded`；关闭内容 `inert` + `aria-hidden="true"`，动画用 grid-template-rows 240ms，`prefers-reduced-motion` 下关闭；不新增任何网络请求。
- `#pair-code` 输入沿用 `Input` 的 v321 外观 + Auth 代码字段样式；REPL 错误由 `AuthViews` 用 `Field`/`FieldError` 显示 `notice` 中的 `CODE_INVALID` 文案（保留 attemptsLeft），`Input` 设 `aria-invalid` 与 `aria-describedby`；`RATE_LIMITED` 和其他兑换失败继续走既有 notice/Toast 逻辑；状态机仍按原逻辑清除/设置 notice，不在视图中重写错误码映射。
- 登录主/次顺序按 spec Q-5：L1 主登录 → 次注册 → 帮助；R1/R2 主注册 → 帮助；非 idle 且有凭据时次“返回登录”。相应更新旧 `auth.test.tsx` 中仅布局类/焦点顺序断言，并在任务卡记录。
- `HomeRoute` 建议增加 `session.isError` 非 401 安全错误分支（spec Q-7）并统一 `AuthErrorState` 稳定文案（Q-8）；改动仅呈现层错误处理，保留 `useSession` 对 `UNAUTHENTICATED` 归 null 的逻辑与未授权不挂工作区。
- 新 `LarnessLogo`（折叠页 SVG）放 `apps/web/src/components/common/LarnessLogo.tsx`（React 组件重写原型路径，不导入 `js/brand.js`），Auth 使用 64px 容器/34px 图标；旧 TopBar 旧 L 徽标暂不改（旧页面基线）。

### 1.5 视觉验收工具实现

- 新增 `scripts/visual-auth.mjs`（Playwright from `@playwright/test`）：
  - 构造确定性状态夹具：启动/复用 Vite 开发服务，`page.route` 拦截 `/api/bootstrap`、`/api/auth/session`、`/api/pairing/*`、`/api/webauthn/*` 返回合成数据（不含秘密），用 Promise gate 固定 creating/busy/enrollment/loading 状态；`sleep`/真实计时不作为状态控制；不修改产品代码。
  - 对原型打开 `file://.../prototype.html?screen=login&embed=1&theme=...`（或本地静态服务避免 file 限制）；对正式页面打开 `/`，通过 `addInitScript` 设置 `larness.theme` 与合成 origin；对 M3 特殊场景注入 `--ds-safe-*` 覆盖、缩小视口高度、长文案合成响应、200% zoom 模拟；`reducedMotion` 可配置。
  - 每个状态/视口/主题收集 `getBoundingClientRect` 与 computed styles，按 `token-mapping.md`/`visual-acceptance.md` 硬约束输出 `geometry-report.json`；用浏览器计算颜色计算对比度；截图保存到 `specs/154-web-design-system-auth/evidence/...` 并生成 `manifest.json`（含 commit/环境/哈希/夹具类型，不含秘密）。
  - `--compare-baseline` 对比 DS-1 旧页面基线（Pillow 或 npm 可用图像比较逻辑；不引入新运行依赖到生产包；若使用 Python Pillow 需在脚本说明前置条件/环境记录）。
- 新增 `e2e-auth/auth-layout.spec.ts`（真实 Server + 虚拟认证器）：在 `390×844`/`1440×900` 等检查关键几何（Logo 64、主按钮 52、次按钮 46、帮助 44、无横向溢出）、键盘焦点顺序、主题切换、令牌值、字段错误 aria；用虚拟认证器完成注册/登录/撤销主流程，不新增 mock 登录。`e2e-auth/startup.spec.ts` 保持。
- DS-1 先采旧版基线图（旧工作区 6 组、旧认证、文件/终端/预览、旧 Dialog/ConfirmDialog/Button/Input/Toast 代表画面）；DS-2～DS-5 后逐像素 0 差异；DS-8 重复并写入 `acceptance.md`。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A. 直接全局替换旧 `tokens.css` 为 V3.2.1 颜色/尺寸并统一升级共享组件默认样式 | 代码改动集中、最终视觉最快统一 | 立即改变 53 个旧调用文件与全部未迁移页面：旧工作区/工具栏/弹窗尺寸、审批/主题 E2E、暗色/状态色全部受影响；无法满足阶段 1 旧页面基线要求 | **拒绝**；不符合渐进迁移与单任务粒度 |
| B. 新建第二套 `packages/ui-v321` 组件库，旧库不动 | 零旧页面风险 | 长期两套完整组件库、重复可访问性/焦点/弹窗维护；迁移成本翻倍；违反“不要长期复制两套完整组件库” | **拒绝**；只允许组件内部临时 legacy 分支，不复制库 |
| C. `--ds-*` 独立 token 命名空间 + 旧变量原值保留 + 共享组件显式 `appearance="v321"` opt-in + 新组件直接 V3.2.1 + 阶段 6 清理 legacy | 旧页面零像素污染；Portal/单主题天然正确；新页面可立即用统一组件；退出一致且有机械检查点；改动可逐任务回退 | 过渡期共享组件内部存在 legacy/v321 两个 class 分支，需严格测试与阶段 6 清理纪律；新增 token 名字较长 | **采用**（spec Q-1/Q-2/Q-11 推荐） |
| D. 仅用页面 CSS 作用域覆盖旧组件样式，不新增 token/外观 props | 初期旧页面不动 | Portal/Dialog/Toast 逃出页面作用域导致主题/样式失效；逐页 CSS 覆盖和 `!important` 堆积失控；无法复用公共组件 | **拒绝** |
| E. 把原型 `js/app.js`/`data.js`/授权模拟脚本适配进正式应用 | 原型视觉/交互复用快 | 原型的认证/数据是模拟，迁移会引入假流程、固定时钟、工具参数和原型依赖；违反 constitution/迁移约束 | **拒绝** |
| F. `Select` 新增 Radix Select 依赖、`AlertDialog` 另建组件 | API 名字直观 | 重复现有 FormSelect/ConfirmDialog 行为，增加依赖与两套确认/选择维护；允许 `AlertDialog` 需求可由 ConfirmDialog 语义完整覆盖 | **拒绝**；复用 FormSelect/ConfirmDialog，仅保留未来另开 ADR/任务的可能 |

## 3. 目录与文件变更（规划）

> 本规划提交只新增 `specs/154-web-design-system-auth/*` 并更新索引/路线图/状态；以下为进入 `ready` 后各实施任务的预期路径，实际以任务卡为准。

```text
新增：
  specs/154-web-design-system-auth/
    spec.md
    plan.md
    tasks.md
    component-inventory.md
    token-mapping.md
    visual-acceptance.md
    acceptance.md（DS-8）
    evidence/（DS-1 基线 + 各轮截图，按 manifest 管理）
  apps/web/src/styles/design-tokens.css
  apps/web/src/components/common/LarnessLogo.tsx
  apps/web/src/components/ui/*.test.tsx（Button/IconButton/Input/Textarea/Field/Switch/Checkbox/Radio/FormSelect/DropdownMenu/Hint/Tabs/Kbd/LoadingIndicator/PageHeader/CompactNavigation/SectionHeader/GroupedList/ListRow/DetailRow/IconContainer/StatusIndicator/EmptyState/ErrorState/Dialog/ConfirmDialog/BottomSheet/Toast v321 等组件测试）
  apps/web/src/features/auth/AuthShell.tsx
  apps/web/src/features/auth/AuthViews.tsx
  apps/web/src/features/auth/auth-layout.test.tsx（或并入 auth.test.tsx）
  e2e-auth/auth-layout.spec.ts
  scripts/visual-auth.mjs

修改：
  apps/web/src/styles/global.css（仅追加 @theme inline ds 映射与 ds 专用 utility）
  packages/ui/src/index.ts（导出新组件/类型）
  packages/ui/src/button.tsx、icon-button.tsx、form-controls.tsx、dropdown-menu.tsx、tooltip.tsx、tabs.tsx、kbd.tsx、toast.tsx、error-message.tsx、confirm-dialog.tsx、dialog.tsx（显式 appearance/新增 props；旧默认不变）
  packages/ui/src/（新增组件文件，见 §1.3）
  apps/web/src/features/auth/HomeRoute.tsx（仅呈现/建议 session 错误分支与稳定文案，按 Q-7/Q-8 确认）
  apps/web/src/features/auth/AuthScreen.tsx（呈现拆分/视图接线，业务状态机保留）
  apps/web/src/features/auth/AuthFrame.tsx、AccessNotice.tsx（新壳呈现；accessNoticeFor 不改）
  apps/web/src/features/auth/auth.test.tsx（仅布局类/焦点顺序断言有记录更新 + 新增断言）
  apps/web/src/app/ThemeProvider.test.tsx（新增 token/主题解析断言，如放此处；逻辑不改）
  specs/README.md、specs/ROADMAP.md、STATUS.md（阶段 1 状态同步，按实施任务收口时更新）

删除：
  无（阶段 1 不删除旧 token/旧组件/旧样式；legacy common 文件留待阶段 2+ 淘汰）
```

## 4. 实施步骤（与任务卡对应）

1. **DS-1 审计基线与兼容契约固化**：确认 `component-inventory.md`/`token-mapping.md` 与最新工作树一致；在未改界面的基准提交采集旧页面/旧认证/旧共享组件基线到 `evidence/baseline/`；建立 token/基线清单与验证脚本骨架；不修改业务代码。
2. **DS-2 Token/主题底座**：新增 `design-tokens.css`、`global.css` 追加映射与 `.ds-focus-ring`；新增 token 解析/浅深系统测试；验证旧页面基线与旧测试零变化；不新增 Tailwind config/不改旧 token。
3. **DS-3a 基础动作与输入控件**：实现 Button/IconButton/Input/Textarea/Field/FieldError/LoadingIndicator/Kbd 的 v321 显式外观与测试；保证旧默认 class 输出不变；先写测试再实现。
4. **DS-3b 选择与切换控件**：实现 Switch/Checkbox(v321)/Radio/FormSelect(v321)/DropdownMenu context appearance/Hint v321/Tabs v321 及键盘/触控/深色测试；不改旧调用方默认。
5. **DS-4 弹层与反馈**：实现 Dialog/ConfirmDialog v321、BottomSheet、Toast v321；保持 Radix Portal/焦点/层级/ToastHost/全局层不变；测试焦点/Esc/嵌套/主题继承/移动 44px；旧基线验证。
6. **DS-5 页面结构与分组组件**：实现 PageHeader/CompactNavigation/SectionHeader/GroupedList/ListRow/DetailRow/IconContainer/StatusIndicator/EmptyState/ErrorState 及测试；不接入旧页面；确认旧基线。
7. **DS-6 登录页面重构**：添加 LarnessLogo、AuthShell/AuthViews 登录与异常基础视图；重构 L1–L4/发送 S1 服务不可用/AccessNotice 壳（按任务拆分范围）；保留认证状态机/API/storage/data 属性/测试标签；更新登录相关旧布局断言；首次真实业务消费新组件；旧工作区基线保持。
8. **DS-7 注册、配对与异常状态重构**：完成 R1–R9、A1–A4、S-24/S-26/S-27/S-28 等注册/配对/enrollment/error/access notice 视图与配对码 FieldError；保留所有安全/调用次数/无自动注册断言；补全部状态组件测试；旧页面基线保持。
9. **DS-8 完整视觉、交互与认证回归验收**：运行完整门禁、构建、三套 E2E、真实 Server 布局/键盘断言；执行 `scripts/visual-auth.mjs` 生成正式/原型/旧基线截图、几何与对比度报告；人工并排签核；回退演练；写 `acceptance.md` 并更新 STATUS/ROADMAP/任务状态；处理/登记未验证项。

每个任务先写失败测试（或先采失败/基线证据），再实现，单独提交；任务未完成不开始下一任务。

## 5. 数据与迁移

- 数据库/schema：无。服务端/配置/依赖：无变更。
- 本地偏好：`larness.theme`、导航/窗口偏好键保持原格式；不新增设计偏好变量持久化；主题状态仍只由 `ThemeProvider` 管理。
- 认证存储：`sessionStorage["larness.pairing.request"]` 键与结构保持；不迁移旧会话材料；不新增秘密持久化。
- 视觉迁移：旧 token/旧组件 legacy 默认在阶段 1 保留；阶段 2+ 各模块迁移时显式切换 `appearance="v321"`/新组件；阶段 6 先静态清点旧 token/旧分支消费者，全部迁移后把旧变量临时映射为 `--ds-*` 别名跑完整视觉回归，再删除旧映射与 legacy 分支。阶段 1 不执行全局别名切换。
- 旧文件退出：`components/common/EmptyState.tsx`、`InlineCode.tsx`（暂无调用）允许在后续清理任务删除；`StatusDot`/`AdminDialogShell`/`AdminEmptyState` 等旧页面消费者全部迁移后再删，不在阶段 1 处理。

## 6. 回滚策略

- 每个任务的提交只涉及前端 token/组件/认证呈现/测试/文档，可独立 `git revert`；DS-2 之后若旧基线意外变化，直接回退对应提交或修复为严格 opt-in，不通过改基线掩盖。
- 回退不清理用户 `localStorage`/`sessionStorage`（不删除主题或会话偏好）、不重放写操作、不回滚服务端会话/资源任务/数据库；回退后旧界面按浏览器实时状态重新认证，未授权仍走原认证门禁。
- 认证重构若出现自动请求、未授权挂载、会话失效残留或秘密泄露，立即停止该批并回退对应前端提交/任务，恢复旧认证界面（旧 `AuthScreen`/`HomeRoute` 逻辑未被协议改动，回退可直接恢复）。
- 视觉验收脚本/证据属于测试与文档，不进入生产包；回退实现提交不影响证据历史。

## 7. 验证命令

```bash
# 组件/单测（改动文件验证）
pnpm --filter @larness/web test:file src/features/auth/auth.test.tsx
pnpm --filter @larness/web test:file src/components/ui/Button.test.tsx
pnpm --filter @larness/web typecheck

# 整仓门禁（每任务收口/DS-8）
pnpm check
pnpm build
pnpm test:e2e
pnpm test:e2e:auth
pnpm test:e2e:prod

# 视觉对照/基线（DS-1 采基线、DS-2～DS-5 回归、DS-8 完整）
node scripts/visual-auth.mjs --help
node scripts/visual-auth.mjs --state all --viewport all --theme all --compare-baseline
# 真实设备/读屏/跨浏览器项按 visual-acceptance.md 手动记录，不用 Chromium 替代
```

> 说明：`pnpm check` 不接受文件参数；单文件测试只用 `test:file`；biome 用 `pnpm exec biome check <path>`/`biome ci`。实际运行结果与环境（含既有偶发超时/重跑）按任务卡与 `acceptance.md` 如实记录；不跳过、不删除、不放宽安全断言。

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 旧 token/旧组件默认值被意外改动 | 未迁移工作区/资源/弹窗视觉与布局污染，旧基线与 E2E 失败 | 旧变量原值不改、旧默认 class 逐字节保留；DS-1 基线逐像素 0 差异；每个任务独立提交，发现差异即回退 |
| `--surface-2`/`--accent`/`--line` 等原型同名覆盖 | 全局颜色变化、旧测试失败 | 使用 `--ds-*` 唯一命名空间；`@theme inline` 只追加 `ds` 前缀；代码评审禁止新增对旧名的覆盖 |
| Tailwind `dark:` 默认是媒体查询而非 `data-theme` | 手动切换主题时新组件暗色错误/混用 | 新组件只用 `--ds-*` CSS 变量；测试 light/dark/system 三种状态；不添加全局 dark variant（会改旧页面） |
| Radix Portal/Toast 在 body 丢失页面作用域样式 | 弹窗/菜单/Toast 主题不一致或不可见 | 新 token 全在 `:root`；不用依赖 `.ds-scope` 的 token 定义；保留 `ToastHost` 与测试；Portal 主题继承测试 |
| 共享组件默认尺寸/size 扩展影响旧工具栏 | 工具栏溢出、窗口控制/弹窗布局破除 | legacy 默认不变；新尺寸/variant 显式 opt-in；旧页面基线 + 旧 E2E 回归；大改前先确认不兼容点 |
| 认证状态机被呈现重构误改 | 自动注册、登录失败转注册、绕过 TUI 批准、提前挂工作区、秘密进入 DOM/日志 | 认证业务函数/handlers/错误映射/存储/data 属性原样保留；逐条对照 §11/§12 验收；真实 Server E2E 与 `AppShell.baseline A7/A8` 必须通过 |
| 原型与正式流程差异被硬套 | 假登录/假 TUI/固定短编号进入正式代码 | 按 §12.4 差异表以正式契约为准；原型仅视觉基准；禁止导入原型脚本/模拟 action |
| 视觉验收只做自动化或截图含秘密 | 误判通过/泄露凭据 | 人工并排签核 + 几何/对比度/ARIA 自动断言；截图/夹具只用合成数据并 secrets 扫描；真机未测试标未验证 |
| 200% 缩放/软键盘/安全区只测 Chromium | 真机不可用/遮挡 | 模拟检查 + 明确真机未验证清单；不宣称已通过；阶段 2/6 统一 `viewport-fit=cover` 后再复核 |
| 过渡期 legacy/v321 分支长期残留 | 代码分叉、维护成本 | 每个共享组件只保留临时 class 分支，不复制组件树；各模块迁移时切换；阶段 6 静态清点并删除退出路径 |
| 新增结构组件被过度抽象或无消费者 | 维护空组件/API 不贴业务 | 组件只做最小通用 props，不内置路由/查询/业务状态；按 spec Q-11 范围实现并测试；后续阶段按需再增 props |
| 旧测试布局断言更新不当 | 安全/行为回归被遗漏 | 只允许替换视觉布局断言，逐条在任务卡/验收记录写明原因；保留所有安全、调用次数、无自动注册/存储/API 断言；禁止删除/放宽测试 |

## 9. 未决事项

- 进入 `ready` 前需人类确认的技术/产品决策见 [spec.md §15](spec.md#15-开放问题与需人类确认的决策) Q-1～Q-13（推荐方案已列）；若确认结果与推荐不同，先更新 spec/开放问题再开始 DS-1。
- 与本切片无直接冲突的长期发布后待决项仍以 [docs/open-questions.md](../../docs/open-questions.md) 为准；本切片不新增服务端/协议/数据迁移事项。
