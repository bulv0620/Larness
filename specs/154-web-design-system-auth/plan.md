# 154 实施计划：渐进式设计系统与认证页面

> 对应规格：[spec.md](spec.md)。本文件只说明“怎么做”，不改变需求；状态映射、安全约束、组件规格与人工审批范围以 spec 为准。<br>
> 日期：2026-12-20（项目负责人确认 Q1–Q15 后启动）· 规格状态：**ready** · Q1–Q15 已于 2026-12-20 确认，以下技术方案按确认结果实施；全部 DS 任务初始保持 `todo`。<br>
> 视觉基准：[V3.2.1](../../docs/prototypes/ui-redesign/v3.2.1/design-freeze.md)；变量映射：[token-mapping.md](token-mapping.md)；组件审计：[component-inventory.md](component-inventory.md)；视觉验收：[visual-acceptance.md](visual-acceptance.md)。

## 1. 技术方案

### 1.1 总体思路

在**不改旧变量值、不改旧共享组件默认外观、不改认证协议、不破坏阶段 0 连续性**的前提下，分三层落地阶段 1：

1. **Token 层（DS-2）**：在 `apps/web/src/styles/design-tokens.css` 新增 `--ds-*` 语义变量，浅色在 `:root`、深色在 `:root[data-theme="dark"]`，与 V3.2.1 实际 CSS/计算值一致；`global.css` 通过 Tailwind v4 `@theme inline` 追加 `--color-ds-*`、`--radius-ds-*`、`--font-ds*`、`--shadow-ds-*` 映射与少量 `ds-` 前缀 utility（`.ds-focus-ring` 等）。旧 `tokens.css`、旧 `@theme inline` 映射、旧 base/style 规则**一行不改**。`ThemeProvider` 逻辑不改，不增加存储键或第二套主题状态；新组件只读 `--ds-*`，因此 `html[data-theme]` 切换同时覆盖普通 DOM、Radix Portal 与 body 级 Toast。
   - **可访问性候选值**：`--ds-text-tertiary` 的冻结原型值在浅色不达 4.5、深色 selected 4.16；`--ds-border-control` 不达交互识别 3:1。按 [token-mapping.md §2](token-mapping.md#2-对比度审计方法阈值与适用对象p1-02-修订) 保留原型原始值记录，建议正式候选 `--ds-text-tertiary`：`#656A74`/`#949AA5`（或仅非文字装饰用原值、文字改用 secondary）与独立 `--ds-border-interactive`：`#838B98`/`rgba(255,255,255,.34)`；两者均为**Q14 已确认采用的正式值**，未确认前不在实现中冒称达标，亦不修改冻结原型或旧页面 token。分割线保持原型浅灰装饰，不强制 3:1。
2. **组件层（DS-3a/3b/4/5a/5b）**：保留现有导出与默认 legacy 外观；为被现有页面消费的共享组件增加显式 `appearance?: "legacy" | "v321"`（默认 `legacy`）和必要的尺寸/variant/loading/错误 props；新增 `Switch`、`Radio`、`LoadingIndicator`、`Field/FieldError`、`BottomSheet`、页面结构与分组组件。新组件直接按 `--ds-*` 与 spec §10 实现，不读业务 store、不发请求、不导入 `@/` 别名。**DS-5 拆分为 DS-5a（页面结构与列表体系）与 DS-5b（图标、状态与反馈结构）**，均保留可验证近期使用场景，不预设复杂配置框架。
3. **认证页面（DS-6/DS-7）**：保留 `HomeRoute`/`useAuth`/`useSessionMonitor`/`AuthScreen` 全部业务状态机、API 调用、存储、防重与错误映射；把 `AuthScreen` 的 JSX 拆成 Auth 页面壳与按阶段渲染的呈现组件，使用 V3.2.1 居中开放块、Logo、主/次按钮、帮助折叠、输入/字段错误/状态面板/Toast v321。配对码错误的 `CODE_INVALID` 由全局 Toast 改为输入下方 `FieldError`（保留文案与输入内容），其余操作错误（如 `RATE_LIMITED`）继续走统一 Toast。保留所有 `data-stage`/`data-auth-stage`/`data-request-id`/`#pair-code`/可访问名称。

### 1.2 Token 实现约束

- `design-tokens.css` 只声明变量，不写选择器样式；`@theme inline` 新键以 `ds-` 前缀隔离，避免与旧 `surface-2/accent/line` 冲突。建议映射：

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
  --color-ds-interactive: var(--ds-border-interactive); /* Q14 已确认（浅 #838B98 / 深 rgba(255,255,255,.34)） */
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
- 焦点 utility：在 `global.css` 追加 `.ds-focus-ring`（`&:focus-visible { outline: 2px solid var(--ds-focus-ring); outline-offset: 2px; }`）与行内变体/组件自身 class，不修改旧 `:focus-visible { outline: none }`。焦点环相对相邻背景测量 ≥3:1；若改为 inset 必须重新测量，禁止直接叠在深色/浅色主操作表面（已知暗色 focus 叠 action 仅 1.53）。
- 安全区变量 `--ds-safe-*: env(safe-area-inset-*, 0px)` 在 `:root` 声明；阶段 1 **不修改 `index.html` 的 viewport meta**（旧页未消费安全区）；Auth 壳使用安全区公式，测试通过覆盖 `--ds-safe-*` 验证非零值。`viewport-fit=cover` 留待全应用页面适配阶段（阶段 2/6）统一评估开启。
- 层级沿用正式现有带（窗口 40、顶栏 50、抽屉 150、Popover 200、Dialog 300/301、嵌套 310/311、Tooltip 320、附件预览 340、Toast 360），不引入原型单屏 z 值；新组件只使用已有 Radix Portal/层级约定。
- 旧页面零变化保障：新文件/新映射只新增变量与 `ds-*` 类；修改 `global.css` 只允许追加，不触碰旧 `@layer base`、旧 `body 13.5px`、旧 utility、旧阴影/滚动条/reduced-motion；不创建全局元素重置；不改旧页面 token 解决新组件对比度问题。

### 1.3 组件兼容实现方式

- **显式外观切换**：共享组件内部用小型纯函数/映射（`appearance === "v321" ? v321Classes : legacyClasses`）选择 class 字符串，不复制业务逻辑、不复制组件树；`appearance` 默认 `"legacy"`。`DialogContent` 通过内部 context 将 appearance 传给 `DialogTitle`/`DialogDescription`；`DropdownMenuContent` 通过 context 传给 Item/RadioItem/Label/Separator；`FormSelect`/`Tabs` 同样显式传递。旧调用不传 `appearance` 时 class 输出保持逐字节等价，保证旧测试/视觉基线 0 差异。
- **Props 类型**：从现有 `ComponentPropsWithRef`/Radix 类型扩展；新增 props 显式类型，不用 `any`/`@ts-ignore`。复杂组件（Field、ListRow、PageHeader、BottomSheet、Toast）导出 Props 接口并通过 `packages/ui/src/index.ts` 导出类型；避免配置驱动的复杂 JSON 页面框架/过度抽象。
- **新增组件位置**：`@larness/ui` 按文件组织（`field.tsx`、`switch.tsx`、`radio.tsx`、`loading-indicator.tsx`、`bottom-sheet.tsx`、`page-header.tsx`、`compact-navigation.tsx`、`section-header.tsx`、`grouped-list.tsx`、`list-row.tsx`、`detail-row.tsx`、`icon-container.tsx`、`status-indicator.tsx`、`empty-state.tsx`、`error-state.tsx`），类型与实现一起；`index.ts` 统一导出。`Select` 复用 `FormSelect`，`AlertDialog` 由 `ConfirmDialog` v321 外观承担，不新增平行导出。
- **复用能力核实**：现有 `FormSelect` 基于 Radix DropdownMenu（菜单语义，非 ARIA listbox/native select）；v321 扩展需核实并验证键盘/aria 语义是否满足选择器要求，若存在真实能力缺口应记录差异与待确认事项，不用改名宣称已具备。现有 `ConfirmDialog` 基于 Radix Dialog（role dialog），v321 需支持 `role="alertdialog"` 并验证焦点/关闭行为。
- **测试位置**：`@larness/web` 承载 Vitest/happy-dom；新增组件测试放 `apps/web/src/components/ui/*.test.tsx`，直接 import `@larness/ui`；`@larness/ui` 保持 typecheck 无测试依赖。组件测试覆盖 spec §10 共同基线与差异项（焦点/键盘/触控 44/深色 token/长文本/ARIA/回调/防重/布局稳定）。
- **Toast 规则保留**：`TOAST_LAYER_CLASS`/`toastLayer()`/`ToastHost`/portal 逻辑不改；`appearance="v321"` 只改内部呈现与移动命中区（≥44px retry/关闭），不创建第二提示层、不改 `top-14`/`z-[360]`、不改变单条替换/自动消失/error 持久/`ToastHost` 位置。字段错误就地 `FieldError`；`RATE_LIMITED` 等操作错误统一 Toast；区域状态 `ErrorState`；不新增行内提示条/多个反馈宿主。
- **Dialog/BottomSheet**：`BottomSheet` 基于 Radix Dialog 原语实现响应式容器（<768px 底部 sheet、max-width 520、max-height 86%、padding 8/16/safe-bottom+16、grabber 36×4；≥768px 居中 440、圆角 22），复用 Portal/Overlay/焦点陷阱；`DialogContent` v321 外观保留 `overlayClassName` 与 z300/301 嵌套协议；`ConfirmDialog` v321 桌面 380px Alert、`role="alertdialog"`、初始焦点取消、pending 阻止 Esc/外部关闭、error 继续经 `ToastHost` 显示。Portal 因 `:root` token 继承主题。
- **Switch/Checkbox/Radio**：优先原生 input + 可访问 label/自定义视觉或原生 button+ARIA（Switch `role="switch"` + `aria-checked`），不引入新 Radix 依赖；命中区 label/行或伪元素扩至 ≥44px；开关与整行点击区独立；需要边界的控件按 Q14 确认后使用 `--ds-border-interactive` 达到 3:1（未确认前不冒称达标）。
- **页面结构组件**：只做展示/组合，不内置路由/查询/业务状态；遵循 900 管理断点（新 CSS/`min-[900px]:`，不改旧断点），BottomSheet 用 768；`PageHeader` 返回动作由调用方提供；`ListRow` 可点击/只读角色明确，不嵌套交互元素；`EmptyState`/`ErrorState` 不自动请求/不返回底层异常原文。
- **组件隔离视觉展示**：实施阶段提供测试/本地验收用隔离渲染能力（不新增生产路由、不创建用户组件展示入口、不引入 Storybook 等依赖），集中查看基础按钮状态、输入/字段/错误、选择/切换、Dialog/ConfirmDialog/BottomSheet/Toast、页面标题/导航、分组/列表/详情、图标容器、状态、空/错误；覆盖浅/深/桌面/移动/长文本/关键交互状态；独立测试与视觉证据分别保存。

### 1.4 认证会话失败与连续性边界（P1-01 修订，与真实代码核对）

**当前实现事实（`0f6c0d2` + 规划提交 `3e500b4`，均未改业务代码）：**

- `useBootstrap`：`GET /api/bootstrap`，`staleTime:5s`，`retry:false`，无固定 refetchInterval；被 `useUnauthorizedRedirect` 和 `useSessionMonitor` 的 WS close（opened 后）invalidate。
- `useSession`：`GET /api/auth/session`，`retry:false`，`staleTime:0`，`refetchInterval:30_000`；仅 `ApiError.code==="UNAUTHENTICATED"` 捕获为 `null` 并清 CSRF，其他错误抛出；后台 refetch 失败时 TanStack Query 保留已有 `data`（可能同时 `isError=true`）。
- `HomeRoute` 当前顺序：`bootstrap.isPending → null`；`bootstrap.isError || !bootstrap.data → AuthErrorState`（**后台 bootstrap refetch 失败即使有 `data` 也会卸载工作区，这是 P1-01 指出的风险**）；`notice` 提前返回 AccessNotice；`session.isPending → null`；`session.data` 有值 → WorkspaceHome；否则 AuthScreen（**首次 session 查询非 401 失败、data undefined 时会落入 AuthScreen，是 P1-01 的误导路径**）。
- `apiFetch` 对非 `/api/auth/session` 的 401 dispatch `larness:unauthenticated`；`useUnauthorizedRedirect` invalidate session/bootstrap；`useLogout` 清 CSRF/query cache 并 `location.replace("/")`；`useSessionMonitor` 仅在 `WorkspaceHome` 挂载，close 后进行 invalidate/bootstrap+session 后 1s 重连。
- `AuthScreen` 的 `stage`/handlers/API/storage/防重/错误映射与现有测试均保持。

**阶段 1 拟调整边界（呈现/查询错误处理，不改认证协议；所有范围待人类确认 Q7/Q15）：**

1. **首次 bootstrap 失败**（无 `bootstrap.data`）：显示安全稳定的服务不可用页 + 重试（不显示登录/注册、不请求 session/业务/WS）。
2. **首次 session 查询失败且无可用已认证状态**（`bootstrap` 成功、`session.data===undefined` 且 `!isPending` 且 `isError`）：显示安全错误页 + 重试，**不显示误导性登录/注册表单**，不挂载工作区；重试成功按结果进入登录页或工作区。
3. **已登录后的后台 session 刷新暂时性网络错误/临时 5xx**：**不得卸载 `WorkspaceHome`**，保留阶段 0 生命周期与内存状态（草稿/附件/文件编辑/终端屏幕/预览/订阅）；不得用缓存 data 绕过服务端授权（其他受保护请求仍按服务端 401/403 判定；401 触发既有未授权流程）。临时连接反馈的具体 UI 呈现方式不擅自扩大为工作区重构，列为 Q7/Q15 待确认；阶段 1 验收至少覆盖不卸载、不丢状态、不重复订阅/请求、网络恢复重新确认会话。
4. **已登录后的后台 bootstrap 刷新暂时性网络错误/5xx**：同 3，不得因 `bootstrap.isError` 卸载工作区；仅在没有可用 `bootstrap.data` 的首次加载失败时显示全屏服务错误页。需调整 `HomeRoute` 以区分初始/背景失败（具体实现由 DS-6/7 呈现改造按确认设计完成）。
5. **明确 `UNAUTHENTICATED`/401、会话正式失效、凭据撤销、来源禁用/权限失效**：安全失效优先于连续性：立即清理私有工作区/监听/查询，按最新服务端结果确定认证入口（见 P1-04）；不自动重放业务写操作。
6. **网络恢复**：重新查询真实 session/bootstrap 状态，根据正式结果决定继续工作或退出；不自动重放有副作用的业务写操作；不把私有草稿/附件/凭据持久化到 URL/日志/未经批准存储。bootstrap 无固定轮询，恢复时需有明确重验机制（如 `online`/重试/既有失效路径；具体实现保持最小，不扩展工作区）。
7. **检查与验收**：按 spec §11.1 区分当前行为与已确认的阶段 1 调整（Q7/Q15）；DS-6/7/8 写组件/E2E 测试：首次 bootstrap 失败、首次 session 失败重试、已登录后台 session/bootstrap 临时失败不卸载、草稿附件文件编辑资源生命周期符合 153、网络恢复复验、明确未授权清理、不重复请求/订阅/不自动重放写操作、现有 AppShell 连续性与权限测试不被削弱。
8. **2026-12-21 收尾实现**：`apiFetch` 仅对受保护业务接口的明确 `UNAUTHENTICATED` 401 / 来源访问 403 上报，排除认证流程路径并保留普通 403/认证失败局部处理；`useUnauthorizedRedirect` 立即清 CSRF/私有查询缓存并重置 session/bootstrap 后只重验一轮（代次校验忽略迟到旧结果，重复事件短路）；`useSession` 明确 401 转 null 时清理私有缓存并重验 bootstrap；`useSessionMonitor` 1008 认证关闭上报明确失效；`HomeRoute` pending 不再保留旧工作区、后续网络失败显示安全错误页+重试、online/重试合并复验、仅服务端确认有效会话后恢复。回归见 `auth-continuity.test.tsx` 与 spec §11.1。

### 1.5 认证页面呈现拆分

保留 `HomeRoute` 查询顺序（仅按 Q7 确认后调整初始/背景错误区分）与 `useAuth`/`useSessionMonitor` 业务逻辑。`AuthScreen.tsx` 仅重构呈现：

```text
features/auth/
  AuthScreen.tsx          // 业务状态机与回调（保留现有 hooks/API/storage/防重/错误映射）
  AuthShell.tsx           // 新：V3.2.1 居中壳、Logo、标题/域名、帮助区、滚动/安全区
  AuthViews.tsx           // 新：各状态呈现组件（登录/注册/等待/配对码/enrollment/error/unsupported）
  AuthFrame.tsx           // 改：AuthErrorState 使用新 Auth 壳与稳定安全文案；AuthCard 可删除/并入
  AccessNotice.tsx        // 改：保留 accessNoticeFor 逻辑，渲染用新异常壳
  useAuth.ts              // 最小修改：明确认证失效清缓存/代次校验/去重重验（保持 API/协议/缓存键）
  useSessionMonitor.ts    // 改：1008 认证关闭上报明确失效，普通断开保持重验重连
```

- `AuthScreen` 保留 `Stage`、data 属性、所有 handlers；视图组件只接收状态与回调，不直接调用 `apiFetch`/`sessionStorage`/`useQueryClient`。
- 状态视图复用同一 `AuthShell`；`returnToLogin`、显式重新申请等操作保持原 handler。
- 帮助折叠（S-27）本地 `useState` 控制 `aria-expanded`；关闭内容 `inert` + `aria-hidden="true"`，grid-row 240ms，`prefers-reduced-motion` 关闭；不新增网络请求。
- `#pair-code` 输入沿用 `Input` v321 + Auth 代码字段样式；`CODE_INVALID` 用 `Field`/`FieldError` 显示既有 attemptsLeft 文案（`Input` `aria-invalid`/`aria-describedby`）；`RATE_LIMITED` 等仍走既有 notice/Toast；状态机继续原逻辑。
- 登录主/次顺序按 Q5 推荐（L1 主登录→次注册→帮助；R1/R2 主注册→帮助；非 idle 且有凭据时次“返回登录”；候选/无登录能力不显示返回登录）；相应更新旧 `auth.test.tsx` 纯布局类/焦点顺序断言（有记录，Q12）。
- `HomeRoute` 增加首次 session 非 401 错误安全页/区分背景失败按 Q7；`AuthErrorState` 使用稳定文案（Q8），保留“无法连接本机服务”标题与“重试”按钮及 `startup.spec` 行为。
- `LarnessLogo` 折叠页 SVG 放 `apps/web/src/components/common/LarnessLogo.tsx`（React 重写路径，不导入 `js/brand.js`），Auth 使用 64px 容器/34px 图标；旧 TopBar 徽标不改。

### 1.6 双来源验证实施路径（P1-03）

- 正式契约核实：RP ID = 当前入口 hostname（localhost 或外部 HTTPS hostname，不含端口、不提升父域）；Origin 含协议/主机/端口；`passkeyRegistered` 查询当前 RP 活跃凭据集合；`passkeyEnabled` 依据入口能力/RP；会话绑定完整 Origin；候选/停用来源能力受限；`bootstrap` 只返回当前入口信息。
- 真实双来源证据采用 §4.3（visual-acceptance）方案：沿用仓库 151/152 已有隔离模式（临时数据目录、真实 Server、真实 TLS 反代来源分类、双测试域名/同 hostname 不同端口场景、`scripts/e2e-ipc.ts`/测试期本机 IPC 辅助或既有 smoke 夹具的批准/撤销/来源启停、Chromium CDP 虚拟认证器）；如需补充测试期 IPC 辅助（如查询/设置来源启停）仅改测试脚本，不改服务端权限/生产配置/契约；不访问真实用户环境，不写真实秘密；失败/环境阻塞如实记录且不得降级验收门禁。
- DS-8 必须交付 L3+L4 双来源矩阵证据；L1/L2 仅辅助；人工真实浏览器/设备（L5）按 Q13 记录未验证/发布前门槛。

### 1.7 视觉验收工具与旧基线实现（P2-01/P2-02）

- 新增 `scripts/visual-auth.mjs`（实施时，Playwright 从 `@playwright/test` 导入）：
  - 正式旧页面基线基于 **production build**（`pnpm build` 后同源内置 dist/正式服务），不基于 Vite 开发服务；基准 commit SHA 需验证业务源码与 `0f6c0d2` 无视觉相关差异并记录；所有环境字段、连续两次稳定性、mask 规则、脚本版本、manifest 与图像哈希写入（见 visual-acceptance §5.1）。
  - 确定性状态夹具使用 Playwright **pathname 精确/正则/谓词匹配 + HTTP 方法匹配**（不使用单星号 glob 跨多级路径），完整覆盖表见 visual-acceptance §5.2：`/api/bootstrap`、`/api/auth/session`、`/api/pairing/requests`、`/api/pairing/requests/:requestId`（正则捕获校验）、`/api/pairing/redeem`、`/api/webauthn/registration/options`、`/api/webauthn/registration/verify`、`/api/webauthn/authentication/options`、`/api/webauthn/authentication/verify`、`/api/auth/logout`、`/ws`、业务 API 与本地静态资源；区分方法/查询参数/pathname；未声明请求记录+abort+fail，不静默透传真实认证；route-mock 与真实 Server 模式分离；合成数据不含真实秘密；加载状态用 Promise gate，不固定 sleep。
  - 原型参考仅冻结 L1/R9（登录默认/帮助展开），按九视口 × 浅/深采集；正式派生状态不伪造原型图。
  - 采集几何/对比度/ARIA/触控/缩放/安全区模拟，按 token-mapping §2 分类阈值（含半透明合成/多状态）；输出 manifest/geometry 报告到 `specs/154-web-design-system-auth/evidence/...`；DS-1 必采清单全部项目缺一阻塞（见 visual-acceptance §7.1），与 M4 回归范围一一对应。
  - 组件隔离视觉展示仅测试/本地验收环境，不进生产构建/路由/依赖（见 visual-acceptance §6）。
- 新增 `e2e-auth/auth-layout.spec.ts`（真实 Server + 虚拟认证器）与双来源测试（按 §1.6）；保留 `auth.spec.ts` 主流程与 `startup.spec.ts`，新增连续性断言（见 §1.4）。
- **执行与验收**：启动前一次确认 Q1–Q15 并将规格转为 `ready`。启动后逐项执行，每项单独验证、提交。Review 1–3 由执行者检查实际渲染、测试结果和回归证据，记录结论，修复并复验通过后直接继续，无需等待人工回复。Review 4 在 DS-8 工程验证结束后集中提交人工签核。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| A. 直接全局替换旧 `tokens.css` 为 V3.2.1 颜色/尺寸并统一升级共享组件默认样式 | 代码集中、最终统一快 | 立即改变 53 个旧调用文件与未迁移页面：旧工作区/工具栏/弹窗尺寸/主题/审批 E2E 全部受影响；违反旧页面基线 | **拒绝**；不满足渐进迁移 |
| B. 新建第二套 `packages/ui-v321` 组件库，旧库不动 | 零旧页面风险 | 长期两套完整组件库、重复可访问性/焦点/弹窗维护；违背不要长期双库 | **拒绝**；只允许组件内临时 legacy 分支，不复制库 |
| C. `--ds-*` 独立 token 命名空间 + 旧变量原值保留 + 共享组件显式 `appearance="v321"` opt-in + 新组件直接 V3.2.1 + 阶段 6 清理 legacy | 旧页面零像素污染；Portal/单主题正确；新页面立即用统一组件；退出一致；可逐任务回退 | 过渡期共享组件内部有 legacy/v321 class 分支，需测试与阶段 6 清理纪律；新增变量名较长 | **采用（Q1/Q2/Q11 已于 2026-12-20 确认）** |
| D. 仅页面 CSS 作用域覆盖旧组件，不新增 token/外观 props | 初期旧页面不动 | Portal/Dialog/Toast 逃出作用域导致主题失效；逐页覆盖/`!important` 失控；无法复用 | **拒绝** |
| E. 把原型 `js/app.js`/`data.js`/模拟脚本适配进正式应用 | 原型视觉/交互复用快 | 引入模拟认证/假数据/固定时钟/工具参数，违反 contract/constitution | **拒绝** |
| F. 新增 Radix Select 依赖、另建 AlertDialog 组件 | API 名字直观 | 重复 FormSelect/ConfirmDialog 行为、增加依赖与双维护；现有能力缺口可按 Q3 核实记录 | **拒绝新增平行实现**；Q3 若发现真实能力缺口另记差异/决策 |
| G. 临时网络错误时让 `session.isError`/bootstrap 后台错误直接卸载工作区进入错误/登录页 | 实现一句话 | 破坏 153 连续性：丢草稿/附件/文件编辑/资源生命周期，重复订阅；与 P1-01 冲突 | **拒绝**；采用 §1.4 分场景边界 |

## 3. 目录与文件变更（规划）

> 本规划提交只修改 `specs/154-web-design-system-auth/*` 与索引/路线图/状态，不新增代码；以下为进入 `ready` 后实施预期路径，实际以任务卡为准。

```text
新增：
  specs/154-web-design-system-auth/
    spec.md plan.md tasks.md component-inventory.md token-mapping.md visual-acceptance.md
    acceptance.md（DS-8）
    evidence/（DS-1 基线 + 各轮截图/manifest，暂未创建）
  apps/web/src/styles/design-tokens.css
  apps/web/src/components/common/LarnessLogo.tsx
  apps/web/src/components/ui/*.test.tsx（Button/IconButton/Input/Textarea/Field/Switch/Checkbox/Radio/FormSelect/DropdownMenu/Hint/Tabs/Kbd/LoadingIndicator/PageHeader/CompactNavigation/SectionHeader/GroupedList/ListRow/DetailRow/IconContainer/StatusIndicator/EmptyState/ErrorState/Dialog/ConfirmDialog/BottomSheet/Toast v321 等）
  apps/web/src/features/auth/AuthShell.tsx
  apps/web/src/features/auth/AuthViews.tsx
  apps/web/src/features/auth/auth-layout.test.tsx（或并入 auth.test.tsx / auth-states.test.tsx）
  e2e-auth/auth-layout.spec.ts
  e2e-auth/ 双来源与撤销矩阵测试（按 DS-8 计划；复用/扩展现有隔离夹具与测试期 IPC 辅助）
  scripts/visual-auth.mjs

修改：
  apps/web/src/styles/global.css（仅追加 @theme inline ds 映射与 ds 专用 utility）
  packages/ui/src/index.ts（导出新组件/类型）
  packages/ui/src/button.tsx、icon-button.tsx、form-controls.tsx、dropdown-menu.tsx、tooltip.tsx、tabs.tsx、kbd.tsx、toast.tsx、error-message.tsx、confirm-dialog.tsx、dialog.tsx（显式 appearance/新增 props；旧默认不变）
  packages/ui/src/（新增组件文件，见 §1.3）
  apps/web/src/features/auth/HomeRoute.tsx（按 Q7/Q8 确认的初始/背景错误区分与稳定文案）
  apps/web/src/features/auth/AuthScreen.tsx（呈现拆分/视图接线，业务状态机保留）
  apps/web/src/features/auth/AuthFrame.tsx、AccessNotice.tsx（新壳呈现；accessNoticeFor 不改）
  apps/web/src/features/auth/auth.test.tsx（仅布局类/焦点顺序断言有记录更新 + 新增状态断言）
  apps/web/src/app/ThemeProvider.test.tsx（新增 token/主题解析断言，逻辑不改）
  specs/README.md、specs/ROADMAP.md、STATUS.md（实施任务收口时更新实际状态）
  （测试期辅助脚本按 DS-8 需求仅改测试脚本/夹具，不改服务端权限、生产配置、契约）

删除：
  无（阶段 1 不删除旧 token/旧组件/旧样式；legacy common 文件留待阶段 2+ 淘汰）
```

## 4. 实施步骤（与任务卡对应）

1. **DS-1 审计复核、旧页面/原型参考基线与脚本骨架**：核对审计/变量映射与真实代码一致；确认基线 commit 与业务源码与 `0f6c0d2` 一致；用 production build 采集 visual-acceptance §7.1 必采清单全部项目（缺一阻塞）；采集冻结原型 L1/R9 九视口×浅/深参考图；建立 `scripts/visual-auth.mjs` 骨架/接口覆盖表/list 及 manifest；不修改业务代码、不提前实施组件。
2. **DS-2 Token/主题底座**：新增 `design-tokens.css`、`global.css` 追加映射/`ds-focus-ring`；实现浅/深/系统 token、对比度候选待确认处理（不擅自改原型/旧 token）；测试 token/对比度公式/旧页面零变化；完成 **Review 1（待确认规则）**。
3. **DS-3a 基础动作与输入控件**：Button/IconButton/Input/Textarea/Field/FieldError/LoadingIndicator/Kbd 的 v321 显式外观与测试；按 Q14 确认边界/文字方案；先写测试再实现；旧默认 class 输出逐字节不变。
4. **DS-3b 选择、切换与浮层触发控件**：Switch/Checkbox(v321)/Radio/FormSelect(v321)/DropdownMenu context/Hint v321/Tabs v321 及键盘/触控/深色/对比度测试；核实 FormSelect 语义/能力缺口；不改旧默认。
5. **DS-4 弹窗、底部面板与统一反馈**：Dialog/ConfirmDialog v321、BottomSheet、Toast v321；保持 Radix Portal/焦点/层级/ToastHost/全局层；测试焦点/Esc/嵌套/主题继承/移动 44px/对比度；旧基线验证。
6. **DS-5a 页面结构与列表体系**：PageHeader/CompactNavigation/SectionHeader/GroupedList/ListRow/DetailRow 及测试、隔离组件视觉展示证据；不接入旧页面。
7. **DS-5b 图标、状态与反馈结构**：IconContainer/StatusIndicator/EmptyState/ErrorState 及测试/隔离视觉展示证据；不接入旧页面；完成 **Review 2（待确认规则，统一评审 DS-3a～DS-5b）** 后才进入 DS-6。
8. **DS-6 登录页面正式重构**：LarnessLogo/AuthShell/AuthViews 登录侧（L1–L4/S1/A1–A4 壳与首错/会话错误按 Q7/Q8 确认范围、帮助折叠）；保留状态机/API/storage/data 属性；更新有记录的旧布局断言；首次真实业务消费；旧工作区/资源基线保持；完成后 **Review 3**。
9. **DS-7 注册、配对与异常状态重构**：R1–R9、A1–A4（最终四类异常壳）、S-18/S-19/S-20/S-24/S-26/S-27/S-28、凭据撤销/L1-R1 分支（P1-04）等注册/配对/恢复/访问提示/异常视图与配对码 FieldError；保留全部安全/调用次数/无自动注册断言；补状态/撤销/来源边界组件测试；旧页面基线保持。
10. **DS-8 完整视觉、交互、认证、安全、兼容性及回归验收**：完整门禁/构建/三套 E2E；真实 Server 布局/键盘断言；**L3+L4 真实双来源与撤销矩阵**；M1–M4/C1 截图/几何/对比度/旧基线 production build；人工并排评审签核（Review 4）；回退演练；写 `acceptance.md` 更新状态；登记未验证项/环境阻塞。

每项先采基线或编写失败测试，再实现、验收、独立提交。Review 1–3 自检通过后继续，Review 4 集中人工签核。

## 5. 数据与迁移

- 数据库/schema/服务端/配置/依赖：无变更。
- 本地偏好：`larness.theme`、导航/窗口偏好键保持原格式；不新增设计偏好变量持久化；主题状态仍只由 `ThemeProvider` 管理。
- 认证存储：`sessionStorage["larness.pairing.request"]` 键与结构保持；不迁移旧会话材料；不新增秘密持久化；后台临时失败观察不持久化草稿/附件/会话数据到 URL/日志/新存储。
- 视觉迁移：旧 token/旧组件 legacy 默认在阶段 1 保留；阶段 2+ 各模块迁移时显式切换 `appearance="v321"`/新组件；阶段 6 先静态清点旧 token/旧分支消费者，全部迁移后把旧变量临时映射为 `--ds-*` 别名跑完整视觉回归，再删除旧映射与 legacy 分支。阶段 1 不执行全局别名切换。
- 旧文件退出：`components/common/EmptyState.tsx`、`InlineCode.tsx`（暂无调用）可在后续清理任务删除；`StatusDot`/`AdminDialogShell`/`AdminEmptyState` 待旧页面消费者全部迁移后再删，不在阶段 1 处理。

## 6. 回滚策略

- 每个任务提交只涉及前端 token/组件/认证呈现/测试/文档，可独立 `git revert`；DS-2 之后若旧基线意外变化，回退对应提交或修复为严格 opt-in，不改基线掩盖。
- 回退不清理用户 `localStorage`/`sessionStorage`（不删除主题/会话偏好）、不重放写操作、不回滚服务端会话/资源任务/数据库；回退后旧界面按浏览器实时状态重新认证，未授权仍走原认证门禁。
- 认证重构若出现自动请求、未授权挂载、会话失效残留、后台临时失败卸载工作区或秘密泄露，立即停止并回退对应前端提交/任务；旧认证界面/153 连续性仍可用（不改协议）。回退后旧界面重新认证，不强制刷新清草稿。
- 视觉证据/脚本不进入生产包；回退实现提交不影响历史证据。
- 各阶段回滚边界：DS-2 回退仅删新 token/映射；DS-3/4/5 回退组件/新外观不影响旧默认；DS-6/7 回退认证呈现恢复旧认证界面与新建模；DS-8 只验收/记录不引入业务功能，发现不通过不合并/不发布。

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

# 视觉对照/基线（DS-1 采集 production build 基线；DS-2～DS-5b 回归；DS-8 完整）
node scripts/visual-auth.mjs --help
node scripts/visual-auth.mjs --state all --viewport all --theme all --compare-baseline
# 真实设备/读屏/跨浏览器项按 visual-acceptance.md 手动记录，不用 Chromium 替代
# 双来源按 visual-acceptance §4.3 隔离方案执行，DS-8 必须 L3+L4 通过
```

> 说明：`pnpm check` 不接受文件参数；单文件测试只用 `test:file`；biome 用 `pnpm exec biome check <path>`/`biome ci`。实际运行结果与环境按任务卡与 `acceptance.md` 如实记录；不跳过、不删除、不放宽安全/对比度断言。本轮为文档修订，**不运行**这些产品命令。

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 旧 token/旧组件默认值被意外改动 | 未迁移页面视觉/布局污染，旧基线与 E2E 失败 | 旧变量原值不改、旧默认 class 逐字节保留；production build 基线 0 差异；独立提交/回退 |
| 后台 session/bootstrap 失败处理不当 | 已登录用户被卸工作区，阶段 0 连续性回归 | 按 §1.4 分场景；`HomeRoute` 区分首次/背景错误；DS-6/7/8 连续性测试；不把 `isError` 直接统一卸载 |
| 原型同名 token 覆盖 / Tailwind `dark:` 媒体查询 / Portal 丢主题 | 旧页面污染或新页面主题错配 | `--ds-*` 命名空间；新组件只用语义变量不依赖 `dark:`；Root token 供 Portal；light/dark/system 与 Portal 测试 |
| 对比度规则与冻结原型冲突 | 过度加粗装饰、破坏轻量视觉，或宣称不达标通过 | 按 token-mapping §2 分类阈值；候选调整 Q14 待确认；不机械改分割线/边框；半透明/多状态/深浅实测；不改旧 token/不放宽测试 |
| 共享组件默认尺寸/size 影响旧工具栏 | 旧工具栏溢出、窗口控制/弹窗布局破坏 | legacy 默认不变；新尺寸/variant 显式 opt-in；旧基线 + 旧 E2E |
| 认证状态机被呈现重构误改 | 自动注册、失败转注册、绕过 TUI、提前挂工作区、秘密泄露 | handlers/错误映射/存储/data 属性保留；§11/§12 对照；真实 E2E 与 `AppShell.baseline A7/A8` |
| 凭据撤销误判为 RP 无凭据 | 误显示注册入口、丢失登录能力或泄露其他设备状态 | P1-04 最新 bootstrap 驱动；同 RP 多凭据/最后一枚/停用/候选矩阵真实测试；UI 不数凭据/不暴露详情 |
| 双来源验证只做 mock | 未验证真实来源/RP/Cookie/会话隔离却宣称通过 | L1–L6 证据分级；DS-8 门禁必须 L3+L4；隔离环境方案与阻塞记录；不降级门禁 |
| 视觉基线口径不一致/不可复现 | DS-1 缺必采项或 M4 无法比较 | production build、确定基准 commit、环境字段、连续两次稳定性、预定义 mask、必采缺一阻塞、统一九视口、不覆盖历史 |
| 请求拦截 glob 失效/误真实请求 | 夹具状态不可控或误触真实认证 | pathname 精确/正则 + 方法匹配；明确覆盖表；未声明请求 abort+fail；route-mock/真实 Server 模式分离；不静默透传；不依赖 sleep |
| DS-5 粒度偏大/过度抽象 | 超出 0.5–2 天任务粒度、预设无消费者参数 | 拆分 DS-5a/5b；最小 Props/十问清单；禁止配置框架/第二库/阶段 2 迁移；隔离视觉展示不增生产入口 |
| 临时设备验证未完成被误报 | 宣称真机通过 | L5/L6 记录；Q13 分阶段门禁；未验证责任与条件；人类签核 |
| 过渡期 legacy/v321 分支长期残留 | 代码分叉/维护成本 | 临时 class 分支不复制组件树；模块迁移时切换；阶段 6 清理并检查 |

## 9. 未决事项与阶段审查节点

- Q1–Q15 已于 2026-12-20 由项目负责人统一确认（见 [spec.md §15](spec.md#15-开放问题与需人类确认的决策)）；按确认方案实施，若实施中需偏离确认范围先记录并请人类确认，不自行替代/扩大范围。
- 阶段自检与最终人工签核：
  1. **Review 1（DS-2 完成后）**：设计变量完整性/原型映射/新旧隔离/旧页面无污染/深浅与系统一致/Portal 主题/可访问性处理（Q14）/字体间距圆角阴影层级动效安全区/旧页面基线；通过后再进入公共组件大规模建设。
  2. **Review 2（DS-5b 完成后，即 DS-3a/3b/4/5a/5b 全部完成）**：通过隔离组件视觉展示检查设计语言统一、字号字重协调、密度轻量、间距圆角阴影克制、操作层级、无冗余卡片/描边/分割线/色块/控制台装饰、Apple × Codex 冻结方向、移动触控、可支撑后续设置/自动化/运维表达、无重复组件/过度抽象/旧样式污染；以 V3.2.1 为最终视觉依据，不重新发明风格；通过后再开始 DS-6 真实登录大规模接入。
  3. **Review 3（DS-6 完成后）**：正式登录 vs 冻结原型并排、Logo/标题/域名/按钮/帮助层级比例、视觉重心、主次大小交互、320–桌面适配、深色/跟随系统、加载/取消/失败/重试、服务不可用与 session 临时失败行为（Q7）、工作区连续性回归、认证流程未被原型替换；通过后再 DS-7。
  4. **Review 4（DS-8 完成后）**：全量设计系统交付、正式登录/注册/配对、28 状态映射、双来源/RP 边界/撤销/会话失效、错误恢复、旧页面与阶段0连续性、视觉矩阵/像素回归、人工签核、自动化与实际设备范围、未验证项、回滚、阶段2启动条件；无人类签核不得宣称人工视觉通过。
- 长期待决项仍见 [docs/open-questions.md](../../docs/open-questions.md)；本切片不新增服务端/协议/数据迁移事项。若核实发现需修改 ADR/正式契约/阶段范围才能解决的问题，记录新待确认事项，不自行实施。
