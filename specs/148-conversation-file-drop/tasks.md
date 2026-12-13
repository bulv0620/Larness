# 任务：会话文件拖入遮罩

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。本切片无独立 plan：改动集中在会话面板的拖放状态、遮罩组件与 Composer 的附件队列消费。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| FD-1 | 拖放状态 hook、遮罩组件与先行用例 | — | `done` |
| FD-2 | 会话面板接线与 Composer 队列消费 | FD-1 | `done` |
| FD-3 | E2E、文档、门禁与状态回填 | FD-2 | `done` |

## 任务卡

### FD-1 拖放状态 hook、遮罩组件与先行用例

- 状态：`done`
- 依赖：无
- 目标：只识别文件拖动，面板内进入 / 离开 / 窗口级取消都有确定状态；遮罩纯展示、不拦截指针。
- 交付物：
  - `apps/web/src/features/chat/useConversationFileDrop.ts`
  - `apps/web/src/features/chat/ConversationDropOverlay.tsx`
  - `apps/web/src/features/chat/conversation-drop.css`
  - `apps/web/src/features/chat/ConversationDrop.test.tsx`
- 验收：spec G-1、G-3、G-4 与对应验收场景。
- 测试：`pnpm --filter @larness/web test:file src/features/chat/ConversationDrop.test.tsx`。
- 涉及路径：上述文件。

### FD-2 会话面板接线与 Composer 队列消费

- 状态：`done`
- 依赖：FD-1
- 目标：整个会话面板成为落点，松手后的文件批次只进入 Composer 一次，沿用既有校验 / 上传 / 转写。
- 交付物：
  - `apps/web/src/stores/attachmentDropStore.ts`
  - `apps/web/src/features/chat/ConversationWorkspace.tsx`
  - `apps/web/src/features/chat/Composer.tsx`（消费队列，移除 `Textarea` 自有拖放）
  - `apps/web/src/features/chat/ConversationDrop.test.tsx` 的 Composer 接收用例
- 验收：spec G-2、G-5 与对应验收场景。
- 测试：同 FD-1。
- 涉及路径：上述文件。

### FD-3 E2E、文档、门禁与状态回填

- 状态：`done`
- 依赖：FD-2
- 目标：Mock E2E 验证遮罩出现 / 消失与 `pointer-events`；回填文档与状态。
- 交付物：
  - `e2e/new-chat.spec.ts`
  - `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`、本切片 `spec.md` / `tasks.md`
- 验收：spec 完成定义全部勾选。
- 测试：`pnpm --filter @larness/web test:file src/features/chat/ConversationDrop.test.tsx`、`pnpm test:e2e e2e/new-chat.spec.ts`、`pnpm check`、`pnpm build`。
- 涉及路径：上述文件。

## 验收记录

- 红：先写 `ConversationDrop.test.tsx`，实现前运行 `pnpm --filter @larness/web test:file src/features/chat/ConversationDrop.test.tsx` → 无法解析 `./ConversationDropOverlay`，0 项执行。首个实现版本中「移动经过子元素保持遮罩」1 项失败：happy-dom 不把 `DragEvent` init 里的 `relatedTarget` 保留到事件上；用例改为显式 `Object.defineProperty` 注入 `relatedTarget`（未放宽断言）后通过。
- 绿：同命令 6/6 通过（约 0.25s）：进入显示 `pointer-events-none` 遮罩；经过子元素不闪烁、离开面板后消失；在输入框松手只回调一次；文本拖动不拦截；禁用时不显示且仍阻止浏览器打开文件；队列批次只进入 Composer 一次（mock `uploadAttachment` 断言 `test` + 文件，附件栏只有一条 `notes.txt`，队列清空）。
- E2E（Mock + Chromium）：`pnpm test:e2e e2e/new-chat.spec.ts` 4/4（新增 1 项：`dragenter` 后遮罩可见且 `pointer-events: none`，`dragleave` 与 `drop` 后消失；既有 3 项未回归）。
- 门禁：`pnpm check` 退出码 0（biome 889 文件；typecheck 6 包；web 70 文件 / 519 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过；web 套件仍有既有的 `ECONNREFUSED 127.0.0.1:3000` 噪声，不影响退出码）；`pnpm build` 通过（server 22 文件 + web 构建）。
- 未跑：真实 OS 文件拖放与真实附件上传（Mock E2E 只验证遮罩出现 / 消失；上传路径由 mock 的组件用例覆盖）、auth / prod E2E、Windows / Ubuntu、真实浏览器观感。遮罩毛玻璃、虚线卡片与暗色主题的实际观感待用户实机确认。
- 设计取舍：文件拖动在无会话 / 执行中也 `preventDefault`，避免 Chrome / Safari 直接打开文件；只有启用时才显示遮罩并交付批次。`Textarea` 原有 `onDragOver` / `onDrop` 已移除，整个面板统一处理，避免冒泡导致同一批文件添加两次。

### 2026-12-13 视觉返工：磨砂玻璃卡片

用户反馈「感觉不是很现代感，参考 Apple 的设计」。旧遮罩是 `bg-canvas/70` + 2px 虚线边框 + 中性卡片的线框感样式；本次改为 macOS「拖到窗口上」的三层结构：全区域磨砂幕布（`blur(14px) saturate(180%)`）、内缩 8px 的 1px accent 细框（`border-radius: 20px`）、居中的半透明材质卡片（`blur(30px) saturate(180%)`、26px 圆角、1px 细边、顶部高光与柔和投影、深色主题单独配色），卡片内为 58px accent 圆形底 + 细描边回形针图标与两级文案。入场在 `prefers-reduced-motion: no-preference` 下为 160 / 320 / 420ms 的弹性缩放与淡入，减少动效时不注册动画。无交互、队列、文案与接口变更；新增 `conversation-drop.css`，遮罩组件改用语义类名。

- 红：新增结构用例先失败（找不到 `conversation-drop` 根类，实际收到旧遮罩类名）。
- 绿：`ConversationDrop.test.tsx` 7/7；E2E `new-chat.spec.ts` 4/4（新增卡片 `border-top-style: solid`、`border-radius: 26px`、`backdrop-filter: blur()` 与入场动画断言）。
- 门禁：`pnpm check` 退出码 0（biome 890 文件；web 70 文件 / 520 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）、`pnpm build` 通过。
- 未跑：真实 OS 拖放与上传、auth / prod E2E、Windows / Ubuntu；磨砂观感与动画节奏待用户实机确认。

### 2026-12-13 视觉返工：收敛为淡蒙版与单卡片

用户反馈「感觉太浮夸了，可以精简一点」。删除磨砂幕布（`backdrop-filter`）、内缩 accent 落点框、58px 渐变圆形图标底与顶部高光 / 多层投影；遮罩改为 `color-mix(canvas 62%)` 的淡蒙版 + 一张普通卡片：`--r-lg`（14px）圆角、1px `--line` 边框、`var(--shadow-pop)`、16px `ink-3` 回形针图标与左对齐两级文案。入场只保留 140ms 淡入，删除弹性缩放、图标入场与三段动画。交互、文案、`pointer-events-none`、`aria-hidden`、队列与无障碍行为不变；`conversation-drop-veil` / `-outline` / `-glyph` 类名删除。

- 红：结构用例改为断言无 `conversation-drop-veil` / `-outline` / `-glyph`，在旧实现上失败（收到 `conversation-drop-veil`）。
- 绿：`ConversationDrop.test.tsx` 7/7；E2E `new-chat.spec.ts` 4/4（断言卡片 `border-radius: 14px`、`backdrop-filter: none`、`animation-name: conversation-drop-in`）。
- 门禁：`pnpm check` 退出码 0（biome 890 文件；web 70 文件 / 520 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）、`pnpm build` 通过。
- 未跑：真实 OS 拖放与上传、auth / prod E2E、Windows / Ubuntu；淡蒙版透明度与卡片留白待实机确认。
