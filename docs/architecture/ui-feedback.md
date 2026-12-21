# 统一消息反馈（Toast）

> 生效日期：2026-11-20。适用于 `apps/web` 与 `packages/ui` 的所有交互界面。
> 目标：成功、失败与中性提示只有一个组件、一种位置、一套视觉；提示不占用布局空间。

## 1. 强制规则

- 所有由用户动作触发的成功 / 失败 / 中性提示，必须使用 `@larness/ui` 导出的 `Toast`；唯一例外是输入框内的会话级轻量开关（见第 3 节）。
- `Toast` 固定在视口顶部居中、位于 V3.2.1 安全区下方（`calc(var(--ds-safe-top) + 10px)`；阶段 3 起工作区不再有 48px 全局顶栏），浮于窗口、弹窗与预览之上（`z-[360]`），不参与布局；禁止在按钮、表单、列表、卡片或弹窗内部新增“提示条 / 提示栏 / 结果行”。
- `Toast` 必须渲染进 body 级提示层（`data-larness-toast-layer`），不能就地渲染在调用点：输入区、结果卡片、窗口内容都处在各自的 `z-index` 堆叠上下文里（输入区 `z-10`、窗口层 `z-40`），就地渲染的提示会被顶栏（`z-50`）、窗口与弹窗（`z-[300]` / `z-[311]`）盖住。弹窗内的调用由 `DialogContent` 自带的 `ToastHost` 挂回弹窗内部，避免被 Radix 的 `aria-hidden` 与焦点陷阱隔离。
- 提示层每次挂载都重写 `TOAST_LAYER_CLASS`，不能只在创建节点时写一次：复用页面上已存在的 `data-larness-toast-layer` 节点时（热更新、旧版本残留），只复用节点不刷新类名会让过期的偏移与层级存活，症状是提示继续被顶栏挡住。位置与层级只允许定义在这一个常量里。
- 失败使用 `tone="error"`（或既有别名 `ErrorMessage`），成功使用 `tone="success"`，中性状态使用 `tone="info"`。
- 同一区域同一时刻只显示一条消息；新消息替换旧消息，不堆叠。
- 可恢复错误应当提供 `retry`；不可恢复错误保留“关闭”。
- 禁止 `window.alert` / `window.confirm`、自建固定定位消息组件、页面内成功提示行。
- 禁止把 API Key、Token、Cookie、配对码或异常原文放进提示文案。

## 2. 组件 API

```tsx
import { Toast } from "@larness/ui";

<Toast
  message={notice}              // null 隐藏；变化时重置关闭状态与计时器
  tone="success"                // success | info | error
  durationMs={3200}             // 可选；覆盖默认自动消失时间
  retry={{ label: "重试", run: () => void refetch() }}
  onDismiss={() => setNotice(null)}
/>
```

| 属性 | 说明 |
|---|---|
| `message` | `string \| null`；`null` 不渲染。 |
| `tone` | `success`（默认）、`info`、`error`。决定图标与边框颜色。 |
| `durationMs` | 可选。默认 `success` / `info` 为 3200ms 自动消失；`error` 为 0，保持到用户关闭。 |
| `retry` | 可选。显示重试按钮；通常与 `error` 搭配。 |
| `onDismiss` | 自动消失或用户关闭时回调；调用方应清空消息状态。 |

`ErrorMessage` 是 `Toast` 的 `error` 别名，保留给既有调用点；新代码直接使用 `Toast` 并显式指定 `tone`。

## 3. 例外：以下内容不使用 Toast

这些信息是控件或区域状态的一部分，留在原位更利于定位与可访问性：

- **字段级校验**：表单未提交时的必填、格式、范围错误，贴着控件显示，并用 `aria-describedby` 关联；不要在提交前弹 Toast。
- **加载 / 空态 / 占位**：例如“正在读取…”“暂无日志”“终端不可用”“无法访问预览”。
- **数据内容**：任务运行 `errorMessage`、服务 `reasonCode`、文件冲突提示等属于记录或状态，不是操作反馈。
- **持久安全提示**：例如截图输入不被当前模型支持、审批已过期等需要持续可见的区域说明。
- **会话内轻量开关反馈**：输入框上方的模型切换、思考强度与联网搜索开关，沿用 Composer 上方的 10.5px 小字浮标（`absolute bottom-full`，4 秒后自动消失）。动作就发生在输入框内，视口顶部的 Toast 距离过远且会打断连续调整；不要迁到 Toast，也不要扩大成占位提示条。
- **时间线终态提示**：中断 / 失败 / 手动停止是 Turn 的结算记录（`apps/web/src/features/chat/SettleNotice.tsx`），渲染为左侧 `w-fit` 淡色小卡片，`role="alert"` 留在文档流内，重试是句中行内动作。不要改成 Toast（会消失、无法回看），也不要改成整行横幅或描边盒子；失败用 `bg-danger/[0.045]`，中断与停止用 `bg-surface-3`（用户按下的停止不是事故）。

判断标准：提示是否由一次用户动作产生、完成后即可消失？是则用 Toast；否则留在区域内。

## 4. 代码位置

- 组件：`packages/ui/src/toast.tsx`，由 `packages/ui/src/index.ts` 导出。
- 错误别名：`packages/ui/src/error-message.tsx`。
- 顶层提示层与层级常量：`packages/ui/src/toast.tsx` 的 `TOAST_LAYER_CLASS` / `toastLayer()`（body 单例，`calc(var(--ds-safe-top) + 10px)` + `z-[360]`）。
- 弹窗内提示宿主：`packages/ui/src/toast.tsx` 的 `ToastHost`，由 `packages/ui/src/dialog.tsx` 的 `DialogContent` 自动包裹。
- 顶部滑入动画：`apps/web/src/styles/global.css` 的 `.toast-slide-in`；全局 `prefers-reduced-motion` 会关闭动画。
- 组件测试：`apps/web/src/components/common/Toast.test.tsx`。
- 会话内轻量开关的小字浮标：`apps/web/src/features/chat/Composer.tsx` 的 `switchNotice`（`absolute bottom-full`，4 秒后自动消失）。

## 5. 新功能检查清单

- [ ] 成功 / 失败反馈使用 `Toast`，没有新增占位提示条；
- [ ] 错误具备关闭或重试路径；
- [ ] 提示不遮挡主要操作、不抢焦点、不堆叠；
- [ ] `role="status"` / `role="alert"` 与关闭按钮标签正确；
- [ ] 字段校验和区域状态留在原位；
- [ ] 输入框内的开关类反馈沿用 Composer 小字浮标，没有另起提示条；
- [ ] 文案简短、中文、无秘密。

## 6. 迁移记录

- 2026-11-20：把联网搜索弹窗的局部 `Toast` 与 `ErrorMessage` 合并为 `@larness/ui` 的单一 `Toast`；`ErrorMessage` 变为 `error` 别名。
- 同日把终端打开结果、文件结果变化、配对错误、移动目录错误与快速打开搜索错误从行内提示迁到顶部 Toast；按人工验收反馈，模型切换与联网搜索开关保留输入框上方小字。
- 2026-11-23：修复提示被顶栏遮挡（附件数量超限报错）。提示改为经 portal 渲染进 body 级提示层，层级提到 `z-[360]` 并下移到顶栏之下；弹窗内提示由 `DialogContent` 的 `ToastHost` 承载。回归用例：`apps/web/src/components/common/Toast.test.tsx` 的 `stacking` 用例。
- 2026-11-30：123 把时间线终态提示从 2px 左边框小字条改为 `Toast` 同款描边卡片；124 当日又按实机反馈收敛为 `SettleNotice` 的 `w-fit` 淡色小卡片（无边框、无图标、行内重试，失败淡红 / 中断与停止中性），并把该形态写入 §3 的区域状态清单。
- 2026-12-21（阶段 3 CONV-6）：工作区移除 48px 全局顶栏后，顶层提示层由 `top-14` 改为 `top-[calc(var(--ds-safe-top)+10px)]`，与 V3.2.1 安全区/原型一致；已有弹窗内 `ToastHost` 与堆叠层级不变，测试同步断言新偏移。
