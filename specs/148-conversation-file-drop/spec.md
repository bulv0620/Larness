---
id: 148-conversation-file-drop
title: 会话文件拖入遮罩
milestone: 发布后
status: done
depends_on: []
owners: [human]
created: 2026-12-06
updated: 2026-12-13
---

# 148 会话文件拖入遮罩

> 用户直接要求：「文件拖进会话的时候，有一个 drop 遮罩」。当前只有输入框本体接收文件拖放，且没有任何全区域的落点提示。本切片把整个会话面板作为拖放落点，拖动文件进入时显示遮罩，松手后文件进入 Composer 附件栏。纯 Web，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖。

> 状态：`done`（2026-12-06）。用户直接要求「文件拖进会话的时候，有一个 drop 遮罩」。整个会话面板现在是文件落点：拖入显示遮罩，松手后文件进入 Composer 附件栏并复用既有校验 / 上传 / 转写。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

Composer 的 `Textarea` 上有 `onDragOver` / `onDrop`：把文件拖到输入框正上方时能加入附件，但拖到时间线、标题栏或输入框以外的任何位置都没有反馈，浏览器默认行为还会尝试打开文件。会话面板没有任何「这里可以放下」的提示，用户只能反复对准输入框。

现有附件链路已经完整：`addFiles` 负责数量上限、`attachmentRejection` 校验（代码 / 配置 / 文档 / 图片，单个 20 MiB）、上传、图片转写与失败重试。本切片只补拖放入口与视觉反馈，不改变附件校验、上传和发送语义。

## 2. 目标

- G-1：文件拖入会话面板（标题栏、时间线、输入区任意位置）时，面板上出现明确的 drop 遮罩，提示松手后会添加附件；遮罩不拦截指针与拖放事件。
- G-2：在会话面板任意位置松手，文件都进入 Composer 附件栏，与粘贴、文件选择走同一条 `addFiles` 校验 / 上传 / 转写路径。
- G-3：拖离面板、取消拖动、在面板外松手后遮罩消失；拖动文本或页面内元素不触发遮罩。
- G-4：无会话、正在执行或附件入口不可用时，遮罩不出现，也不产生附件批次；浏览器不因文件拖放而跳转。
- G-5：既有输入框拖放行为由会话面板统一接管，不重复添加同一批文件。

## 3. 非目标

- NG-1：不改附件类型、大小、数量上限、上传接口、OCR / 视觉转写与发送协议。
- NG-2：不支持把文件拖到左侧项目 / 会话列表、右侧资源侧栏或窗口层；这些区域既有行为不变。
- NG-3：不做文件夹递归上传、多选排序或拖拽预览缩略图。
- NG-4：不为触屏新增拖放手势，不改变 Composer 布局与附件栏样式。

## 4. 验收场景

```gherkin
Given 已选中一个会话，附件入口可用
When 把本地文件拖到会话面板的时间线区域
Then 面板出现「松开以添加附件」遮罩，覆盖标题栏、时间线与输入区
And 遮罩 pointer-events 为 none，不阻塞继续拖动
When 把指针移到输入框上方
Then 遮罩保持显示，不闪烁消失
When 在输入框上方松手
Then 遮罩消失，文件出现在 Composer 附件栏且只出现一次
And 输入框的既有粘贴与文件选择行为不变

Given 遮罩显示中
When 把文件拖离会话面板到侧栏，或在面板外松手
Then 遮罩消失，不产生附件

Given 拖动的是文本选区或页面内元素
Then 不出现遮罩，文本拖放保持浏览器默认行为

Given 没有选中的会话，或 Agent 正在执行
When 把文件拖入会话面板
Then 不出现遮罩，不产生附件，浏览器也不打开该文件

Given 拖入超过 8 个附件或单个超过 20 MiB 的文件
Then 沿用 Composer 既有上限与错误 Toast，不新增行内提示
```

## 5. 接口与数据

- REST / WebSocket / IPC / 数据库 / 配置 / 事件：**无变更**。
- Web：
  - `apps/web/src/features/chat/useConversationFileDrop.ts`：拖放状态与事件处理（仅识别 `DataTransfer.types` 含 `Files` 的拖动；`dragenter` / `dragover` 激活，`dragleave` 离开面板或窗口 `drop` / `dragend` / `blur` 关闭）。
  - `apps/web/src/features/chat/ConversationDropOverlay.tsx` + `conversation-drop.css`：纯展示遮罩，`pointer-events-none`、`aria-hidden`，文案「松开以添加附件」；淡蒙版 + 单张朴素卡片（1px `--line` 边框、`--r-lg` 圆角、`--shadow-pop`、16px 回形针图标），减少动效时只有静态呈现。
  - `apps/web/src/stores/attachmentDropStore.ts`：会话面板把文件批次交给 Composer 的队列（`enqueue` / `take`）。
  - `apps/web/src/features/chat/ConversationWorkspace.tsx`：`main` 变为相对定位并承载拖放处理与遮罩；有会话且非执行中才启用。
  - `apps/web/src/features/chat/Composer.tsx`：消费附件队列并调用既有 `addFiles`；移除 `Textarea` 自己的 `onDragOver` / `onDrop`，避免同一批文件添加两次。

## 6. 安全、权限与审计

- 纯前端拖放入口，不新增读取路径：文件仍由既有 `POST` 附件接口上传，沿用会话授权、项目锁、写屏障与审计。
- 队列只保存在内存中，不写日志、不持久化；上传失败沿用既有 Toast 与重试。
- 遮罩不改变 DOM 焦点、不新增可聚焦元素；文件类型与大小校验仍由 `addFiles` / `attachmentRejection` 执行，前端不宣称沙箱。

## 7. 失败与边界

| 情况 | 行为 |
|---|---|
| 拖动经过子元素导致 `dragleave` | 以 `relatedTarget` 是否仍在面板内判断，并用短延时合并离开事件，遮罩不闪烁 |
| 在遮罩显示时切换会话 / 开始执行 | `enabled` 变为 false 时立即重置遮罩，未消费的批次不跨会话应用 |
| 没有会话 | 面板不显示遮罩；`dragover` / `drop` 仍阻止浏览器打开文件 |
| 正在执行或附件达到上限 | 遮罩不出现；已在队列中的批次交给 `addFiles` 后按既有规则丢弃并 Toast |
| 面板外松手 | 窗口级 `drop` 清理遮罩；不产生附件 |
| 拖动文本 / 链接 | 不识别为文件拖动，不 preventDefault |

## 8. 测试计划

- 单元 / 组件（happy-dom）：
  - 拖入文件显示遮罩，拖离、窗口 `drop`、取消后消失；文本拖动不显示；`enabled=false` 不显示且不回调。
  - 在遮罩覆盖的输入区松手只回调一次，文件批次进入 Composer 附件栏（mock `uploadAttachment`）。
- E2E（Mock + Chromium）：`new-chat.spec.ts` 用 `DataTransfer` 派发 `dragenter` / `drop`，断言遮罩出现 / 消失与 `pointer-events`。
- 门禁：定向 `test:file`、`biome check`、`pnpm --filter @larness/web typecheck`、`pnpm check`、`pnpm build`。
- 未跑项在验收记录中如实写明（真实 OS 文件拖放、auth / prod E2E、Windows / Ubuntu）。

## 9. 完成定义

- [x] G-1～G-5 由组件测试与 E2E 覆盖；
- [x] `tasks.md`、`specs/README.md`、`ROADMAP.md`、`STATUS.md` 已更新；
- [x] `pnpm check` 退出码 0、`pnpm build` 通过；
- [x] 未跑项目在验收记录中如实写明。
