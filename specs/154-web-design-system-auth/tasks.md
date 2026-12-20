# 154 任务卡 · Web 重构阶段 1（设计系统与认证）

[规格](spec.md) · [计划](plan.md) · [组件审计](component-inventory.md) · [变量映射](token-mapping.md) · [视觉验收](visual-acceptance.md) · [路线图](../ROADMAP.md)

> 状态：本切片为 `draft`，**以下任务全部 `todo`，独立审查确认并转 `ready` 前不得开始实施**。任务状态以路线图为准。路径除注明外相对 `apps/web/src` 或仓库根。一个任务一个提交；每项先写失败测试/采基线，再实现，单独回滚；超过 2 天先按测试边界再拆。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| DS-1 | 审计基线与旧页面视觉基线固化 | 153 done（待 spec ready） | `todo` |
| DS-2 | 设计变量与浅/深/系统主题底座 | DS-1 | `todo` |
| DS-3a | 基础动作与输入控件 | DS-2 | `todo` |
| DS-3b | 选择、切换与浮层触发控件 | DS-2、DS-3a | `todo` |
| DS-4 | 弹窗、底部面板与统一反馈 | DS-2、DS-3a | `todo` |
| DS-5 | 公共页面结构与分组组件 | DS-2、DS-3a | `todo` |
| DS-6 | 登录页面正式重构 | DS-3a、DS-4、DS-5 | `todo` |
| DS-7 | 注册、配对与认证异常状态重构 | DS-6 | `todo` |
| DS-8 | 完整视觉、交互与认证回归验收 | DS-3b、DS-4、DS-5、DS-6、DS-7 | `todo` |

> DS-3a/3b 为原建议 DS-3 的可执行拆分；DS-4/DS-5 可在 DS-3a 后并行准备但按仓库规则一次只推进一个任务、一次一个提交。所有任务必须遵守 spec §12 安全约束与 token-mapping/visual-acceptance 规则。

## 任务卡

### DS-1 审计基线与旧页面视觉基线固化

- **状态**：`todo`
- **依赖**：153 done；154 spec 独立审查通过转 `ready`
- **目标**：把本轮已完成的审计/映射结论固化为可执行对照基线：确认实际调用范围与 token 冲突未变化；在未改界面的基准提交采集旧认证/旧工作区/资源页/旧共享组件截图；建立视觉脚本与 token/基线清单骨架，供 DS-2～DS-8 零污染对照。
- **交付物**：
  - 复核并（如工作树相对 `0f6c0d2` 有变化）更新 `component-inventory.md`、`token-mapping.md` 的调用点/路径记录（不改变规格范围）；
  - `specs/154-web-design-system-auth/evidence/baseline/` 基线截图与 `manifest.json`：旧默认工作区（390×844、1024×768、1440×900 × 浅/深 6 组）、旧认证默认（登录/注册/访问提示）、代表文件编辑器/终端/预览、旧 `Dialog`/`ConfirmDialog`/`Button`/`Input`/`Toast`/`ErrorMessage` 画面（使用合成/隔离测试数据，不触碰用户项目）；
  - `scripts/visual-auth.mjs` 骨架（可采集原型/正式截图、几何与基线清单；状态夹具和 DS-1 基线可跑，后续任务继续扩展 M1–M4 断言）；
  - `git` 基线记录：指定提交、命令、环境、旧页面像素对照方法。
- **前置依赖**：153；spec 的 Q-1～Q-13 已确认（若推荐变化先更新 spec）。
- **修改路径**：
  - `specs/154-web-design-system-auth/component-inventory.md`、`token-mapping.md`（如需更新事实）；
  - `specs/154-web-design-system-auth/evidence/baseline/*`、`manifest.json`；
  - `scripts/visual-auth.mjs`（新增）；
  - 不修改任何业务源码/旧测试/冻结原型。
- **保留能力**：不改产品行为、认证协议、token/组件/路由/主题键；基线仅供后续比较。
- **非目标**：不实现新 token/新组件/认证视觉；不修旧页面 bug；不新增产品入口或测试后门。
- **失败路径**：
  - 无法稳定采集某旧状态/资源画面时，记录具体原因与未覆盖项，不能拿近似画面冒充；必须覆盖的 6 组工作区与认证默认未齐全则阻塞 DS-1；
  - 夹具截图意外包含秘密/真实主机信息：立即删除重采并加合成 sentinel 扫描；不得把秘密留在 evidence。
- **测试计划**：脚本自身 smoke（基准状态截图、manifest 字段完整、路径存在）；对基线做确定性复跑（同环境两次对比哈希/像素稳定，允许字体渲染一致）；不运行产品单测不替代业务回归。
- **视觉验收标准**：基线状态、视口、主题、commit、环境、夹具类型写入 manifest；截图无原型 `demo-note` 混淆（旧认证记录当前旧卡片）；旧工作区 6 组与 153 基线同状态可用于逐像素比较；秘密扫描通过。
- **回滚方式**：仅文档/脚本/证据提交，`git revert` 移除即可；不影响产品与数据。
- **提交边界**：单一提交 `docs(web): capture phase 1 design-system baseline (DS-1)`；仅本任务基线/脚本/审计事实更新，不夹带 DS-2 代码。

### DS-2 设计变量与浅/深/系统主题底座

- **状态**：`todo`
- **依赖**：DS-1
- **目标**：按 `token-mapping.md` 落地 `--ds-*` 语义变量、Tailwind v4 追加映射、浅/深/跟随系统 token 解析与焦点 utility；不改旧变量/旧 base，旧页面基线保持 0 差异。
- **交付物**：
  - 新增 `apps/web/src/styles/design-tokens.css`（`:root` 浅色与 `[data-theme="dark"]` 深色全部颜色/阴影/圆角/间距/字体/动效/安全区变量；值严格取自 V3.2.1 实际 CSS/计算值）；
  - `apps/web/src/styles/global.css` 追加 `@theme inline` 的 `--color-ds-*`/`--radius-ds-*`/`--font-ds*`/`--shadow-ds-*` 与 `.ds-focus-ring` 等新 utility；**不修改**旧 token/base/旧 shadow/滚动条/reduced-motion 规则；
  - 主题/token 测试（`apps/web/src/app/ThemeProvider.test.tsx` 增补或新 `designTokens.test.ts`）：light/dark/system token 值、`data-theme`/`colorScheme`、旧 token 值未变、禁 `dark:` 静态检查（可选 biome/grep 测试）；
  - 若需要 `@source` 覆盖新增 `packages/ui` 文件已包含在现有路径，无需改配置。
- **前置依赖**：DS-1；Q-1/Q-2/Q-10 已确认。
- **修改路径**：
  - 新增 `apps/web/src/styles/design-tokens.css`；
  - 修改 `apps/web/src/styles/global.css`（仅追加）；
  - 相关测试（`apps/web/src/app/ThemeProvider.test.tsx` 或 `apps/web/src/styles/designTokens.test.ts`）；
  - `specs/154-web-design-system-auth/evidence/` 追加本轮旧基线复拍与结果（如有脚本配置更新）。
- **保留能力**：旧 `--canvas/--surface*/--line*/--ink*/--accent*/--success/--warning/--danger/--glass/--shadow*/--r-*` 原值、旧 Tailwind 映射、旧 body 字体 13.5/1.45、旧组件样式与主题键 `larness.theme` 全部不变。
- **非目标**：不改 `ThemeProvider` 逻辑/默认/存储；不新增 `viewport-fit=cover`；不新增 Tailwind config；不改 `index.html` startup 颜色；不实现组件。
- **失败路径**：
  - 新旧 token 同名覆盖/旧映射被误改：立即回退并改用 `ds-` 前缀；
  - 暗色值缺失/系统主题不匹配：补全 `[data-theme="dark"]` 并测试 `emulateMedia`；
  - 旧页面出现任何像素差异：回退本次改动或移除非新增规则，不得更新基线；保留旧页面 0 差异证据。
- **测试计划**：token 值浅/深/系统断言；旧 token 值不变断言；`public` 组件扫描不误报新 utility；运行 `pnpm --filter @larness/web typecheck`、相关 new test、全量旧组件/E2E 中受 CSS 影响的核心（至少 `pnpm check` 与 DS-1 基线对照）；如浏览器构建可用运行视觉脚本基线对比。
- **视觉验收标准**：新 token 计算值与 `token-mapping.md` 一致；`html[data-theme]` 切换普通 DOM/Portal（可用临时测试组件渲染到 body 断言）均继承；旧基线截图（旧工作区 6 组 + 资源/认证/共享组件）逐像素 0 差异；无新增 `!important`/全局 base 修改。
- **回滚方式**：回退该提交删除新 CSS/追加映射/测试；无数据迁移，旧主题键不受影响。
- **提交边界**：单一提交 `feat(web): add V3.2.1 design tokens and theme mappings (DS-2)`；不含组件实现/认证改动。

### DS-3a 基础动作与输入控件

- **状态**：`todo`
- **依赖**：DS-2
- **目标**：在 `@larness/ui` 实现/扩展 Button、IconButton、Input、Textarea、Field/FieldError、LoadingIndicator、Kbd 的 V3.2.1 能力与显式 `appearance="v321"` 外观；旧默认保持逐字节视觉不变；补齐独立组件测试。
- **交付物**：
  - `packages/ui/src/button.tsx`：保留 legacy 默认 5 variants/2 sizes/旧样式；新增显式 v321 appearance、石墨主操作/quiet/text/danger 等 variants、`loading`/`loadingLabel`/`aria-busy`、尺寸（通用 44；Auth 可用的扩展尺寸或 Auth 壳样式约定见 spec/plan）、disabled token 可读；
  - `icon-button.tsx`：legacy 28px 默认保持；v321 appearance/size、44 命中、aria-label/title/aria-pressed/disabled/focus；
  - `form-controls.tsx`：Input/Textarea v321 appearance（46px 最小高/圆角 12/背景内容/边框控制/16px 移动/aria-invalid/focus ring）、`invalid?`；legacy 默认不变；
  - 新增 `packages/ui/src/field.tsx`（Field/FieldError，id/aria-describedby/aria-invalid 关联、就地错误）与 `loading-indicator.tsx`（role/status、inline、reduced motion）、`kbd.tsx` 扩展（v321 appearance）；
  - `packages/ui/src/index.ts` 导出新组件与类型；
  - 组件测试 `apps/web/src/components/ui/Button.test.tsx`、`IconButton.test.tsx`、`Input.test.tsx`、`Textarea.test.tsx`、`Field.test.tsx`、`LoadingIndicator.test.tsx`、`Kbd.test.tsx`（或按 plan 命名）；
  - 旧默认基线复核记录。
- **前置依赖**：DS-2；spec §10.1/§10.2；Q-2/Q-9 已确认。
- **修改路径**：`packages/ui/src/button.tsx`、`icon-button.tsx`、`form-controls.tsx`、`kbd.tsx`、新增 `field.tsx`/`loading-indicator.tsx`、`index.ts`；新增 `apps/web/src/components/ui/` 下测试；DS-2 的 `global.css` 若需 `.ds-focus-ring` 变体仅通过新 utility 类，不改旧规则。
- **保留能力**：旧 `Button`/`IconButton`/`Input`/`Textarea`/`Kbd` 的导出、默认 props、class 输出、尺寸、旧焦点/主题视觉；旧调用方（17 个 Button、14 个 Input、4 个 Textarea、TopBar/Window/Composer 等 IconButton、ProjectSidebar Kbd）行为与像素不变；`@larness/ui` 不引入业务依赖/API。
- **非目标**：不改旧调用点改用 v321；不实现 Switch/Radio/Select/Dropdown/Tooltip/Tabs（DS-3b）；不实现弹窗/Toast/页面结构；不改认证页面（DS-6/7）；不改旧 token/全局 base。
- **失败路径**：
  - 旧调用方默认像素/尺寸变化：对比旧基线并回退 class 改动，确保 legacy 分支与修改前逐字节一致；
  - loading 禁用/双击仍触发回调：测试 `loading` 时 click/keydown 不调用 `onClick` 或明确由原生 disabled 阻止；`aria-busy`/label 正确；
  - Field 关联重复/缺失 id、错误未播报：用 `useId`/render-prop 测试；修正后 error 清除即移除 invalid/describedby；
  - Input/Textarea Enter/IME/readOnly 行为改变：保留原生 props 与行为；
  - 新组件使用写死色/`dark:`：静态 review/测试 token 类断言。
- **测试计划**：新增组件测试覆盖 spec §10 共同基线 + 各自差异：variants/sizes/appearance、hover/active/disabled/loading、focus-visible、键盘 Enter/Space、触控 44、深色 token、长文本/窄屏、ARIA、回调；旧默认回归可增加快照式 class 断言/旧调用方测试（`AuthScreen`、`JobsDialog`、`MemoryDialog`、`ModelSettingsDialog`、`WebSearchSettingsDialog`、`ProjectDialog`、`ProjectSidebar`、`Composer` 等）与 DS-1 旧基线 0 差异；`pnpm --filter @larness/web typecheck`/`pnpm check`。
- **视觉验收标准**：DS-1 旧页面与旧共享组件基线仍逐像素 0 差异；组件测试夹具在浅色/深色下显示 token 正确、焦点环可见、44px 触控；loading/disabled 不改变控件尺寸；不使用 `!important`/旧变量覆盖。
- **回滚方式**：单提交回退，删除新增组件/测试并恢复共享组件文件；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 core action and input controls (DS-3a)`；只含本组组件/测试/索引与必要基线证据。

### DS-3b 选择、切换与浮层触发控件

- **状态**：`todo`
- **依赖**：DS-2、DS-3a
- **目标**：实现/扩展 Switch、Checkbox(v321)、Radio/RadioGroup、FormSelect（唯一 Select，v321 appearance）、DropdownMenu 家族(v321 via context)、Tooltip/Hint(v321)、Tabs(v321) 的组件能力与测试；保留旧默认与旧交互。
- **交付物**：
  - 新增 `packages/ui/src/switch.tsx`（role=switch/aria-checked、可见轨道 46×28/命中 46×44、独立点击区、键盘、disabled/focus）；
  - 新增 `packages/ui/src/radio.tsx`（RadioGroup/Radio，原生语义、方向键/roving/受控、label/说明）；
  - `form-controls.tsx` Checkbox v321 appearance/label/indeterminate、FormSelect v321 appearance/invalid/size/ARIA/keyboard/菜单项 44 与可用高度；
  - `dropdown-menu.tsx` v321 appearance context、Content/Item/RadioItem/Label/Separator token 化、hover/selected/disabled/danger、焦点归还、保留 z 层；
  - `tooltip.tsx` Hint v321 appearance/Token/最大宽换行/Esc/aria；`tabs.tsx` v321 appearance/size/token 选中/无 ResizeObserver fallback/保留旧测量逻辑；
  - `packages/ui/src/index.ts` 导出；新增组件测试 `Switch`/`Radio`/`FormSelect`（原可能无独立测试）/`DropdownMenu`/`Hint`/`Tabs`/`Checkbox` 及类型导出断言。
- **前置依赖**：DS-3a；spec §10.2。
- **修改路径**：`packages/ui/src/switch.tsx`、`radio.tsx`、`form-controls.tsx`、`dropdown-menu.tsx`、`tooltip.tsx`、`tabs.tsx`、`index.ts`；`apps/web/src/components/ui/` 测试；不改旧调用点与旧页面结构。
- **保留能力**：旧 Checkbox/FormSelect/DropdownMenu/Hint/Tabs 的默认视觉、尺寸、`modal={false}`/`z-[200]`/`z-[350]` 可用高度、旧 Tabs 测量/动画、Focus 行为与现有调用方（5 个管理弹窗/侧栏/Git/Composer/TopBar/项目对话框/资源侧栏等）行为。
- **非目标**：不新增 `Select` 平行导出或 Radix Select 依赖；不新增 `AlertDialog`；不把旧菜单/旧 Tabs 改为 v321；不实现弹层 Dialog/BottomSheet/Toast（DS-4）；不改认证页面相关逻辑（Auth 不需要选择控件，后续阶段使用）。
- **失败路径**：
  - 菜单键盘/焦点归还/可用高度/层级回归：按 Radix 行为测试并保留旧 `overlayClassName`/特殊 z；
  - Switch 点击冒泡误触整行、命中区不足/相邻重叠：渲染行级用例 + bounding box 断言；
  - Radio 受控值不一致/方向键不可用：受控测试与键盘用例；
  - FormSelect 选择后焦点/菜单关闭异常：可访问/回调测试；
  - Tabs 无 ResizeObserver、禁用项、键盘失效：fallback 与键盘测试；
  - 旧调用方默认视觉变化：旧基线与现有测试拦截并回退。
- **测试计划**：新组件测试覆盖 spec §10.1 基线与各差异项（键盘模型、触控 44、深色 token、ARIA、回调、长选项/文案、Portal 主题继承、Remove ResizeObserver、disabled、选中非仅颜色）；现有 `ProjectResourceSidebar.test`、`JobsDialog`/`MemoryDialog`/`ModelSettingsDialog`/`WebSearchSettingsDialog`/`GitChangesPanel`、`TopBar`/`Composer` 相关测试；DS-1 旧基线 0 差异；`pnpm check`。
- **视觉验收标准**：旧页面/旧组件基线仍逐像素 0 差异；新组件夹具浅/深 token 与几何（Switch 46×44 命中/28 轨道、菜单项高、Tabs 选中）通过；不使用 `!important`；Portal 菜单继承主题。
- **回滚方式**：单提交回退新增/修改组件与测试，恢复旧默认；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 selection and toggle controls (DS-3b)`；不夹带 DS-4/5/6/7。

### DS-4 弹窗、底部面板与统一反馈

- **状态**：`todo`
- **依赖**：DS-2、DS-3a
- **目标**：实现 Dialog/ConfirmDialog v321 外观、BottomSheet、Toast v321 外观与 Alert 语义统一；保留 Radix Portal/焦点/嵌套层级/ToastHost/全局 Toast 单实例行为与旧默认像素。
- **交付物**：
  - `packages/ui/src/dialog.tsx`：`DialogContent` v321 appearance（背景内容、圆角 22、`--ds-shadow-float`、`--ds-scrim`、尺寸/滚动/标题描述层级），通过 context 传递 appearance 到 Title/Description；保留旧默认、`overlayClassName`、z-[300]/[301]、`ToastHost`；
  - `packages/ui/src/confirm-dialog.tsx`：`appearance="v321"`，桌面 380px Alert/圆角 22/危险主按钮 `--ds-danger`/quiet 取消、初始焦点取消、pending 阻止关闭、error 继续经 ToastHost 显示；承载 AlertDialog 语义（不新增平行导出）；
  - 新增 `packages/ui/src/bottom-sheet.tsx`：基于 Radix Dialog，移动底部 sheet 圆角 26/grabber/安全区/最大高滚动，≥768px 居中 440px/圆角 22/无 grabber；焦点陷阱/初始焦点/Esc/遮罩/焦点归还/关闭 44px；
  - `toast.tsx`/`error-message.tsx`：新增 `appearance?: "legacy" | "v321"`（默认 legacy），v321 token 化视觉与移动操作 ≥44px 命中；保留 `TOAST_LAYER_CLASS`/`top-14 z-[360]`/`toastLayer`/`ToastHost`/自动消失/error 持久/retry/关闭/热修复类名重写；`ErrorMessage` 透传 appearance；
  - `packages/ui/src/index.ts` 导出 BottomSheet 等；新增测试 `Dialog.test.tsx`、`ConfirmDialog.test.tsx`、`BottomSheet.test.tsx`、扩展 `Toast.test.tsx` v321 用例（保留旧用例）。
- **前置依赖**：DS-3a；spec §10.4；Q-3/Q-9 已确认。
- **修改路径**：`packages/ui/src/dialog.tsx`、`confirm-dialog.tsx`、`toast.tsx`、`error-message.tsx`、新增 `bottom-sheet.tsx`、`index.ts`；组件测试；不改旧 `components/common/AdminDialogShell` 默认与旧弹窗调用；不改 `docs/architecture/ui-feedback.md` 强制规则（仅在需要时同步外观过渡说明，属文档）。
- **保留能力**：旧 Dialog/ConfirmDialog/Toast/ErrorMessage 默认外观与行为、嵌套层级（`z-[310]/[311]`）、焦点初始取消、pending 防关闭、`ToastHost` 位置、body 全局单条 Toast/`top-14`/`z-[360]`、旧 `Toast.test` 全部断言、旧管理/项目/文件确认流程。
- **非目标**：不新增第二套 Modal/AlertDialog/Toast；不改旧调用点启用 v321（DS-6 才在认证用 Toast v321）；不新增 `window.alert/confirm`；不改 Radix Dialog 依赖版本；不改旧层级数值。
- **失败路径**：
  - 焦点陷阱/初始焦点/关闭后归还/嵌套弹窗层级回归：测试嵌套 `overlayClassName` 场景与 `ModelSettingsDialog` 层级断言；
  - pending 时 Esc/外部关闭/关闭按钮仍关闭：阻止并保持 pending，完成后允许；
  - Toast 被 Portal/堆叠上下文遮挡或脱离 dialog：保留全局层/`ToastHost` 测试与热修复测试；v321 不新层；
  - BottomSheet 移动键盘/安全区/长内容裁切：测试高度滚动/安全区变量/关闭可点击；
  - 旧默认 class 改动：旧基线/旧测试失败即回退 legacy 分支。
- **测试计划**：新组件测试覆盖焦点陷阱/初始焦点/归还、Esc/遮罩、pending、`role=alertdialog`、危险/quiet 颜色 token、移动/桌面几何类、Portal 主题继承、长内容滚动、安全区、Toast v321 移动 44px/长文案/深浅色/不新层；保留全部 `Toast.test`/旧 ConfirmDialog 调用方/`ModelSettingsDialog` 嵌套层级/`ServiceOpsDialog` 等测试；DS-1 旧基线 0 差异；`pnpm check`。
- **视觉验收标准**：旧共享组件/旧页面基线仍逐像素 0 差异；新组件夹具浅/深 token/圆角/遮罩/焦点可见/移动 44px 通过；旧弹窗视觉与层级未被改变。
- **回滚方式**：单提交回退新外观/新增 BottomSheet/Toast v321 与测试，旧默认不变；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 dialogs, bottom sheet and feedback (DS-4)`；不夹带认证页面。

### DS-5 公共页面结构与分组组件

- **状态**：`todo`
- **依赖**：DS-2、DS-3a
- **目标**：在 `@larness/ui` 落地 PageHeader、CompactNavigation、SectionHeader、GroupedList、ListRow、DetailRow、IconContainer、StatusIndicator、EmptyState、ErrorState 与测试；服务后续管理/工作空间模块，不接入旧页面。
- **交付物**：
  - 新增组件文件（见 plan §1.3）：PageHeader（900 断点移动/桌面语义，返回由调用方提供）、CompactNavigation（三列 52px）、SectionHeader（13/18 500 间距 8/24）、GroupedList（18px/无阴影/分割）、ListRow（54/68 高/30 图标/分割线缩进/选中+hover+focus 三层）、DetailRow（dt/dd ≥54）、IconContainer（30/40/52、圆角/tone 浅深）、StatusIndicator（ok/idle/warn/danger/info 文字+点/图标不重复）、EmptyState（52 图标+标题+说明+单一操作）、ErrorState（danger/warning 横幅/块、不返回异常原文）；
  - `packages/ui/src/index.ts` 导出类型与组件；
  - 组件测试 `apps/web/src/components/ui/` 下对应文件；
  - 若组件需要新 CSS（900/768 断点、list 分割线等）以 token/新 class 加入新文件或 `global.css` 仅追加，不改旧规则。
- **前置依赖**：DS-2、DS-3a；spec §10.3；Q-11 实现范围已确认。
- **修改路径**：`packages/ui/src/` 新组件文件 + `index.ts`；必要时 `apps/web/src/styles/` 追加 `ds-` 专用样式；组件测试；不改 `apps/web/src/components/common/*` 旧文件，不改旧布局/页面调用。
- **保留能力**：旧页面布局/字号/列表/状态/空态/弹窗外壳（`AdminDialogShell`/`AdminEmptyState`/旧 `StatusDot`/旧 `EmptyState` 文件）像素与行为不变；本任务组件不访问路由/查询/认证 store。
- **非目标**：不迁移旧管理页面/侧栏/对话/资源页；不替换旧 `components/common` 文件；不实现业务数据状态推导；不新增全局 reset/`!important`。
- **失败路径**：
  - 响应式断点（900/768）与 V3.2.1 不一致：用组件测试验证移动/桌面 class 与渲染结构（必要浏览器断点由 DS-8 视觉验证）；
  - 列表行嵌套交互/开关与行点击冲突、长文本省略主标题：测试独立点击区、换行/自然增长、无障碍角色（button/a/div、dt/dd、aria-current）；
  - 空/错误态返回底层异常/多主操作：测试 props 约束（单一 action 槽由调用方决定）与 ErrorState 不做异常格式化；
  - 旧页面视觉变化（误改 `global.css` 旧规则）：基线 0 差异回退。
- **测试计划**：每个组件独立测试覆盖 spec §10.1 共同基线与 §10.3 差异（尺寸/间距/token/浅深、长文本换行、关键语义/ARIA、交互槽、禁用/选中、响应式 class/断点、ErrorState 不回显异常由使用约束测试）；不接入旧页面的可访问/布局测试；旧基线 0 差异；`pnpm check`。
- **视觉验收标准**：组件夹具在浅/深下符合 token-mapping 的几何/间距/圆角/无装饰阴影规则；旧页面基线仍逐像素 0 差异；无 `!important`。
- **回滚方式**：单提交回退新增组件/导出/测试；无数据/协议影响。
- **提交边界**：单一提交 `feat(ui): add V3.2.1 page structure and grouped list components (DS-5)`；不夹带认证实现。

### DS-6 登录页面正式重构

- **状态**：`todo`
- **依赖**：DS-3a、DS-4、DS-5
- **目标**：以 V3.2.1 登录原型重构真实认证入口的页面壳与登录侧状态：Larness Logo/居中开放块/标题与域名/主次按钮/帮助折叠、已有凭据登录（L1）、登录中（L2）、取消失败（L3）、WebAuthn 不支持（L4）、服务不可用（S1）与访问提示壳；保留全部认证逻辑并对接新公共组件（Toast v321/Button/Input/Field/LoadingIndicator 等）。
- **交付物**：
  - 新增 `apps/web/src/components/common/LarnessLogo.tsx`（折叠页 SVG，不导入原型脚本）；
  - `features/auth/AuthShell.tsx`（V3.2.1 居中壳、Logo 64/圆角 19、标题 28/36、域名 15/22、安全区/dvh/滚动、帮助折叠 44px + 面板 inert/aria-expanded/controls、主/次/返回操作槽）；
  - `features/auth/AuthViews.tsx` 起始部分（登录/登录中/失败提示/不支持/服务不可用视图，及后续 DS-7 复用的基础状态面板/字段组件外壳）；
  - 修改 `AuthScreen.tsx` 呈现接线（**不改** `Stage`/handlers/API/storage/防重/错误映射/data 属性等；仅拆出展示层与接线 v321 props；帮助折叠本地状态不触发请求；配对码错误字段处理可留给 DS-7 或本任务完成时确保兼容——以任务卡执行为准，本任务先做登录/异常视图且保持注册旧阶段可用）；
  - 修改 `AuthFrame.tsx`（`AuthErrorState` 使用新壳；按 Q-7/Q-8 确认增加 `HomeRoute` session 非 401 安全错误分支/稳定文案；保留“无法连接本机服务”标题与“重试”按钮及 `startup.spec` 行为）；
  - 修改 `AccessNotice.tsx` 渲染新 V3.2.1 提示壳（`accessNoticeFor` 逻辑/四类文案语义不变）；
  - 更新 `auth.test.tsx` 仅登录相关布局类/焦点顺序断言（保留全部安全/调用次数/无自动注册断言），新增 AuthShell/帮助折叠/L1–L4/S1 组件测试；必要时新增 `auth-layout.test.tsx`；
  - L1 首次真实消费 v321 Button/Toast/Input/LoadingIndicator；旧工作区/旧资源页基线不变。
- **前置依赖**：DS-3a、DS-4、DS-5；spec §11 的 S-01/S-02/S-04/S-17/S-18/S-21/S-27（登录/异常/帮助部分）、§12；Q-4～Q-10 已确认。
- **修改路径**：`apps/web/src/features/auth/AuthShell.tsx`（新）、`AuthViews.tsx`（新）、`AuthScreen.tsx`、`AuthFrame.tsx`、`HomeRoute.tsx`（仅 Q-7/Q-8 呈现错误分支）、`AccessNotice.tsx`、`auth.test.tsx` 及新测试；`apps/web/src/components/common/LarnessLogo.tsx`；`e2e-auth/auth.spec.ts` 如需更新只改必要选择器（优先不改，保留按钮名/data 属性）；不改 `useAuth.ts`/`useSessionMonitor.ts`/服务端/原型。
- **保留能力**：全部认证协议与安全边界（§12.1）；未授权不查询 session/不挂工作区/不建 WS；访问提示不请求认证；登录成功/失败/取消/重试行为、no-match 不自动注册、显式注册入口仍在（DS-7 完善注册视觉）；旧路由 `/login`/`/pair` 重定向与有效会话进入工作区；旧工作区/资源/弹窗/Toast legacy 基线 0 差异。
- **非目标**：不完成 DS-7 注册/配对/enrollment/error 全部视觉（但不得破坏其现有功能，允许暂时旧 DSL 阶段内可用并在 DS-7 完成）；不修改认证状态机/API/存储；不复制原型模拟逻辑；不改旧 TopBar 徽标；不全局开启 `viewport-fit=cover`。
- **失败路径**：
  - 拆分呈现层导致状态/API/防重/错误映射改变：逐条保留 handlers，用 `auth.test` 原安全/调用次数断言和真实 Server E2E 拦截；发现行为变化立即回退对应改动；
  - 帮助折叠关闭仍可聚焦/触发？：`inert`+`aria-hidden`+测试；不触发请求；
  - 服务不可用原始 `error.message` 泄漏：固定安全文案测试；`startup.spec` 保留标题/重试；
  - AccessNotice 在 notice 时发起 session 请求：检查 `HomeRoute` 条件，`AppShell.baseline A8` 必过；
  - 新壳/Logo 影响旧页面：旧工作区基线 0 差异；若修改共享 `global.css` 误触旧规则回退；
  - 旧布局断言更新不当削弱安全：只替换视觉布局断言并记录，不删除/放宽安全断言。
- **测试计划**：组件测试覆盖 L1/L2/L3/L4/S1、帮助折叠、AccessNotice 四类（分类+仅提示）、焦点顺序/可见焦点/触控 44/安全区模拟/320 长文案/深浅/系统、Toast v321 与关闭/重试；`auth.test.tsx` 全部 14 项保留（除有记录布局断言更新）；`AppShell.baseline.test` A7/A8；真实 `e2e-auth/auth.spec.ts` 主流程与 `startup.spec.ts` 必须通过；DS-1 旧工作区/资源基线 0 差异；`pnpm check`/`build`/三套 E2E 本任务相关跑通；视觉脚本 M1 L1、M2 L2–L4/S1、M3 认证部分截图与人工初检（DS-8 完整签核）。
- **视觉验收标准**：L1 与原型登录页几何硬约束（Logo 64/19、标题 28/36/600、域名 15/22、主 52/15 石墨、次 46/13 品牌文字、帮助 44/面板 16/14-16-15）通过；L2–L4/S1 派生状态遵守同一 token/留白/无横向溢出；320/390/768/1024/1440/1920 关键视口与浅/深/系统截图人工对照无重大偏差；旧工作区/资源页基线逐像素 0 差异。
- **回滚方式**：单提交回退 `AuthShell`/`AuthViews`/`AuthScreen`/`AuthFrame`/`HomeRoute`/`AccessNotice` 呈现改动与新增 Logo/测试，恢复旧认证界面；认证协议/存储未被改，无数据迁移；回退后旧界面读取实时认证状态。
- **提交边界**：单一提交 `feat(web): rebuild login page with V3.2.1 design system (DS-6)`；不包含 DS-7 的注册/配对状态重构（若为保持旧注册阶段可用做了最小样式包装，须在任务备注说明并在 DS-7 移除/替换，不顺手扩展）。

### DS-7 注册、配对与认证异常状态重构

- **状态**：`todo`
- **依赖**：DS-6
- **目标**：完成 R1–R9（首次/候选/显式申请/创建中/等待本机批准/输入配对码/配对码错误就地 FieldError/创建 Passkey 准备与创建中/注册未完成/恢复 enrollment/帮助）、A1–A4 AccessNotice 四类、S-18/S-19/S-20/S-24/S-26/S-27/S-28 等注册与异常全部视觉映射；保留所有认证安全行为与真实 E2E 流程。
- **交付物**：
  - `AuthViews.tsx` 完成注册/等待/配对码/enrollment/error 全部状态视图，复用 `AuthShell`/DS-3a/3b/4/5 组件与 token；R4 短编号 mono 大号居中；R5 配对码表单与 R6 字段错误就地 FieldError（aria-invalid/describedby、保留输入/焦点）；R8 结构化错误面板/重新申请/返回登录；R7 准备/创建中 LoadingIndicator/按钮稳定；
  - `AuthScreen.tsx` 接线完善：将 `CODE_INVALID` 从全局 Toast 改为字段错误状态（保留 `attemptsLeft` 文案映射与现有输入/提交逻辑；`RATE_LIMITED` 等操作错误仍 Toast）；保留 `stage`/data 属性/所有 handlers/防重/存储/错误映射/显式申请逻辑；
  - `AccessNotice.tsx` 四类提示与 `AuthScreen` 兜底“当前来源不可用”最终视觉（A1–A4/S-28）；S-21 若 DS-6 已完成则复核一致；
  - 新状态组件测试：`auth.test.tsx` 扩展或 `auth-states.test.tsx` 覆盖每个状态渲染/文案/按钮/aria/无自动请求/无秘密；更新旧 `auth.test.tsx` 中仅布局类/焦点顺序断言（有记录）；
  - 真实 E2E：保留 `e2e-auth/auth.spec.ts` 全部流程/选择器与 `startup.spec.ts`，按需增加/更新 `e2e-auth/auth-layout.spec.ts`（真实 Server 几何/焦点/主题/无溢出；若 DS-8 才完整验收可先建骨架在本任务跑通）。
- **前置依赖**：DS-6；spec §11 全部状态；§10/§12；Q-4～Q-9 已确认。
- **修改路径**：`apps/web/src/features/auth/AuthViews.tsx`、`AuthScreen.tsx`、`AuthShell.tsx`（若需扩展）、`AccessNotice.tsx`、`auth.test.tsx`/新状态测试、`e2e-auth/auth-layout.spec.ts`（若新增）、必要时 `AuthFrame.tsx` 错误分支复核；不改 `useAuth.ts`/`useSessionMonitor.ts`/服务端/依赖/原型。
- **保留能力**：§12.1 全部认证逻辑（显式申请、TUI 批准轮询 2s、短编号仅核对、配对码 TTL/尝试次数/原子消费、enrollment、Passkey 创建/登录 options/verify、actionLock/optionsInFlight 防重、会话刷新、错误码映射、`larness.pairing.request` 存储）；四类 AccessNotice 分类/文案语义/不请求；不同 RP/来源边界；不自动注册/不自动重试申请/登录失败不转注册/取消不成功；旧工作区/资源/旧组件 legacy 基线 0 差异。
- **非目标**：不修改任何认证协议/服务端/数据库/配置/依赖；不迁移其他业务页面；不把真实 TUI 短编号/配对码/pollToken 写入 fixture/截图/日志；不在代码内加入测试旁路。
- **失败路径**：
  - `CODE_INVALID` 改字段错误后输入/notice/重试状态不一致：保留原 `setNotice`/`setStage` 逻辑或等价局部字段错误状态，提交成功清除错误；用组件测试断言输入保留、aria、可继续提交；
  - 拒绝/过期/无效兑换自动重新申请或未清 sessionStorage：测试请求次数与 `pairingRequestCalls` 为 0 直到显式点击；
  - enrollment options 加载失败/重试/`CHALLENGE_EXPIRED`/`PASSKEY_REGISTRATION_FAILED` 行为改变：复用既有 handlers 并按状态测试 Toast retry/重新取 options；
  - 帮助折叠/返回登录丢失焦点或触发请求：测试键盘/inert/无请求；
  - AccessNotice 四类任何一类提前查询 session/提交申请：`AppShell.baseline A8` + auth access notice 测试拦截；
  - 真实 E2E 选择器变化：保留按钮可访问名称/`getByLabel("配对码")`/data-stage/data-request-id，若不可避免变更需在任务备注说明并优先保持兼容；
  - 截图/夹具混入真实短编号/配对码/pollToken：使用合成 `123456`/`XXXXX-XXXXX`/sentinel 扫描，发现即删除重采。
- **测试计划**：逐个 R1–R9/A1–A4/S-18–S-20/S-24/S-26–S-28 组件测试：渲染、ARIA、键盘焦点、错误文案、动作调用、无自动 pairing/webauthn 请求、无秘密 DOM/storage；`auth.test.tsx` 全部 14 项（除记录替换布局断言）；`e2e-auth/auth.spec.ts` 真实注册/登录/登出/撤销流程 + `startup.spec.ts`；`pnpm check`/`build`/三套 E2E（本任务或 DS-8 完整复跑）；视觉脚本 M2 全状态截图/几何报告（DS-8 完整人工签核）。
- **视觉验收标准**：R1/R9 与原型登录结构与几何对照；R2–R8、A1–A4 派生状态符合 V3.2.1 居中壳/token/圆角/间距/焦点/长文案 320 换行；配对码表单高度/圆角/输入字号/mono/字段错误位置通过几何断言；所有状态在 390×844/1440×900 × 浅/深、系统抽查无横向溢出/遮挡；旧工作区/资源页基线逐像素 0 差异；无新增行内提示条（字段错误除外，操作反馈仍唯一 Toast）。
- **回滚方式**：单提交回退认证视图/接线/测试到 DS-6 状态；认证协议与存储未改，无数据迁移；回退后旧/DS-6 认证界面按实时状态工作。
- **提交边界**：单一提交 `feat(web): rebuild registration, pairing and auth exception states (DS-7)`；不夹带 DS-8 的最终验收/基线清理/发布文档（除非任务卡明确需小范围更新测试）。

### DS-8 完整视觉、交互与认证回归验收

- **状态**：`todo`
- **依赖**：DS-3b、DS-4、DS-5、DS-6、DS-7
- **目标**：在最终候选提交完成全量自动化/构建/三套 E2E、真实 Server 认证/布局回归、M1–M4 视觉截图与人工并排签核、旧页面像素基线、安全/秘密扫描与回退演练；同步验收记录/状态/路线图任务卡；不新增超出范围内的功能代码。
- **交付物**：
  - 运行并记录 `pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`（环境、命令、通过数、偶发失败复跑与未跑项如实记录）；
  - 扩展/运行 `scripts/visual-auth.mjs` 生成 M1/M2/M3 正式/原型截图、`geometry-report.json`（几何/对比度/触控/ARIA 等）、`manifest.json`，保存到 `specs/154-web-design-system-auth/evidence/<round>/`；
  - M4 旧页面基线复拍与逐像素比较（旧工作区 6 组、文件/终端/预览、旧 Dialog/ConfirmDialog/Button/Input/Toast）：结果写入验收记录；认证旧基线仅作历史（DS-6/7 已按新规格替换）；
  - `e2e-auth/auth-layout.spec.ts` 完善并通过真实 Server（几何/焦点/主题/无溢出/字段错误/秘密扫描）；保留 `auth.spec`/`startup.spec`；
  - `specs/154-web-design-system-auth/acceptance.md`：环境/commit/命令结果、A1–A7 与 S-01–S-28 证据矩阵、M1–M4 截图清单与人工签核、接受差异、未验证项（真实设备/读屏/跨浏览器/未跑检查）、秘密扫描、旧基线结果、回退演练；
  - 更新 `specs/154-web-design-system-auth/tasks.md` 勾选、`specs/ROADMAP.md`（状态/任务行）、`specs/STATUS.md`（当前快照与最近收口，不追加变更日志）、必要时 `component-inventory.md` 的实现事实/差异记录（不改变规格需求）；确认冻结原型未被修改、`main` 未改、未推送。
- **前置依赖**：DS-3b、DS-4、DS-5、DS-6、DS-7 全部 done；spec Q-1～Q-13 已确认；审查发现的问题已按任务修正。
- **修改路径**：`specs/154-web-design-system-auth/acceptance.md`（新）、`evidence/<round>/*`、`tasks.md`、`specs/ROADMAP.md`、`STATUS.md`、测试/视觉脚本如需最终小幅修正（仅在测试/验收范围，不改业务行为）；不修改冻结原型/`main`/服务端。
- **保留能力**：所有既有业务功能、安全边界、旧页面布局与认证协议保持不变；本任务不得以放宽/删除测试、改基线掩盖差异来通过。
- **非目标**：不新增业务功能、不移交阶段 2 页面、不清阶段 1 之外的旧兼容代码（阶段 6 才清理旧变量/legacy 分支）、不发布/不合 main/不推送、不宣称未测真机已通过。
- **失败路径**：
  - 任一全量门禁/三套 E2E 失败：定位真实回归，不得跳过/放宽测试；修复后在对应任务或本任务小范围测试修正，重大问题回退相关提交；
  - 旧页面基线出现差异：必须归因并修复为 legacy 默认不变；不得以更新基线或声明“设计系统预期”掩盖；无法解释则回退对应提交；
  - 视觉几何/对比度/ARIA/键盘失败或人工评审未通过：返回对应组件/认证任务修复后重跑全部受影响的矩阵；
  - 真实 Server E2E 偶发失败：记录首次失败与单测复跑证据，完整复跑通过，按既有仓库口径处理，不改安全断言；
  - 成功/失败/状态提示违反复要约：修复为唯一 Toast/字段原地；
  - 秘密扫描发现敏感数据：清除证据/夹具/日志，轮换测试数据重采，检查是否进入产品路径并如实记录；
  - 无法完成真实设备验证：在验收记录明确标“未验证”，不阻止以当前已确认口径完成的结论（若 Q-13 要求真机门禁则保持未完成）。
- **测试计划**：完整门禁 + 三套 E2E；新增组件/状态/布局测试全量；视觉脚本 M1–M4 自动断言；真实 Server 认证流程（注册/登录/登出/撤销、无自动注册、无未授权 WS/资源请求、storage/URL 无秘密）与 `AppShell.baseline A7/A8`；旧页面基线像素比较；临时 worktree 回退演练（如回退 DS-6/7 或各任务提交回到上一任务提交，验证代码树一致、不清理用户偏好/数据）；人工并排签核所有必看区域；秘密扫描。
- **视觉验收标准**：visual-acceptance.md §7.1 全部通过：M1/M2/M3 几何/主题/对比度/触控/键盘/ARIA/缩放/软键盘模拟通过；M4 旧页面基线逐像素 0 差异；人工签核记录的接受差异仅限允许业务差异；所有原型对照图与正式图可复现；未验证项明确列出；验收记录与状态同步。
- **回滚方式**：本任务不改业务行为；若验收结论不通过，不合并/不发布，按失败项回退对应实现提交并重跑；临时 worktree 回退演练证明各任务提交可独立回退且不丢用户偏好/数据、不重放写操作、服务端资源不受影响。
- **提交边界**：单一提交 `test(web): complete phase 1 visual and auth acceptance (DS-8)`（或按仓库约定文档/验收提交信息）；仅包含验收记录/证据/状态与必要测试验收修正，不夹带新功能；发布准备（版本号/tag）不在本切片执行。

## 任务执行通用备注

- 开始任一任务前：确认 spec 状态 `ready`，在 `STATUS.md` 登记任务/分支/开始时间/计划改动；一次只做当前最小任务，不跨界实现下一个任务。
- 测试先行：新增/更新的组件、状态、布局断言先跑失败并确认原因正确，再实现；旧页面基线先采后比；禁止删除/跳过/放宽安全断言。
- 契约与安全：本切片不改 REST/WS/IPC/配置/数据库/依赖；涉及认证的任何行为断言以 spec §12.1 为准；发现原型/契约冲突按 §12.4 记录，不自行发明产品行为。
- UI 反馈：统一按 [ui-feedback.md](../../docs/architecture/ui-feedback.md)，认证只允许字段错误就地 `FieldError`，其余操作反馈用唯一 `Toast`，禁止新增行内提示条/`window.alert/confirm`。
- 文档：每个任务收口检查任务卡/验收证据/ROADMAP/STATUS 是否为当前快照；偏差与新增问题写入任务备注/验收记录；不新增 ADR，除非决策超出本切片（通常不需）。
