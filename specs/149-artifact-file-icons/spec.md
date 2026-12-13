---
id: 149-artifact-file-icons
title: 成果文件卡使用 Material 类型图标
milestone: 发布后
status: done
depends_on: [088-document-attachments]
owners: [human]
created: 2026-12-13
updated: 2026-12-13
---

# 149 成果文件卡使用 Material 类型图标

> 状态：`done`（2026-12-13）。用户直接要求「对话产物的文件图标也用material图标」。附件标签、文件树与窗口标签已复用 `features/files/FileTypeIcon`（Material Icon Theme）；「本次成果」的文件结果卡仍用 lucide `FileText`，同一个文件在两处显示不同图标。本切片只把成果文件卡接到同一套类型图标。纯 Web，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

088 把附件标签的通用 lucide 文件 / 图片图标换成了 `FileTypeIcon`，按扩展名取 Material Icon Theme 的彩色图标，与右侧文件目录、窗口标签一致；077 / 078 的文件链接与结果卡仍保留早期 lucide 图标。结果卡是「本次成果」与工具卡里的文件入口，和附件标签同样是对话内命名文件的地方，却还在用统一的 `FileText`：`.md`、`.ts`、`.png` 看起来完全一样，也与旁边刚上传的同名附件不一致。

## 2. 目标

- G-1：「本次成果」与工具卡文件入口（`FileResultCard`）左侧显示 `FileTypeIcon`，按文件路径与扩展名取 Material 图标，而不是 lucide `FileText`。
- G-2：图标尺寸与附件标签对齐（13px），chip 形状、交互、`aria-label`、打开文件与「文件已变化」提示不变。
- G-3：预览、终端结果卡继续使用各自的 lucide 图标，外观与行为不变。

## 3. 非目标

- NG-1：不改附件标签、文件树、窗口标签、快速打开与 Git 列表的图标；它们已是 Material 图标。
- NG-2：不改结果分类、临时文件折叠、成果数量上限与打开文件的授权 / 错误处理。
- NG-3：不新增图标主题、配置键、动态下载或第二套图标依赖。
- NG-4：不改浅 / 深主题切换机制；沿用 `FileTypeIcon` 现有的 light / dark 变体。

## 4. 用户故事

- 作为项目开发者，我希望成果区的文件卡按文件类型显示与文件树一致的图标，以便一眼区分 Markdown、代码、图片和压缩包。
- 作为在同一轮里既上传附件又产出文件的用户，我希望同一个文件名在两处长得一样，以便确认它们是同一个文件。

## 5. 验收场景

### A1 成果文件卡使用类型图标

```gherkin
Given 本轮产出了 docs/report.md
When 渲染「本次成果」
Then 文件卡左侧是 Material 文件类型图标（带 inline --file-icon 背景）
And 不再出现 lucide FileText 图标
And 卡片的 aria-label、点击打开与文件已变化提示保持原样
```

### A2 不同扩展名取各自的图标

```gherkin
Given 成果区同时有 docs/report.md 与 src/index.ts
When 渲染两张文件卡
Then 两张卡都渲染 FileTypeIcon
And .md 与 .ts 的图标分别来自 material-icon-theme 的对应定义，而不是同一个通用图标
```

### A3 其他结果卡不变

```gherkin
Given 成果区有预览与终端入口
When 渲染结果卡
Then 预览仍显示 Globe2，终端仍显示 SquareTerminal
And chip 形状与链接行为不变
```

### A4 未知扩展名与主题

```gherkin
Given 文件名为 LICENSE 或未知扩展名
Then 图标回退到 file.svg，不出现空白
And 浅色 / 深色主题分别使用 FileTypeIcon 的对应变体
```

## 6. 接口与数据

- REST / WebSocket / IPC / 数据库 / 配置 / 事件：**无变更**。
- Web：
  - `apps/web/src/features/chat/ResultCard.tsx`：`icon` 从 `LucideIcon` 改为 `ReactNode`，由卡片统一包裹 `shrink-0 text-accent` 图标槽；预览与终端调用方改为传入图标元素。
  - `apps/web/src/features/files/FileResultCard.tsx`：传入 `<FileTypeIcon path={target.path} size={13} />`。
  - `apps/web/src/features/services/PreviewResultCard.tsx`、`apps/web/src/features/terminals/TerminalOpenButton.tsx`：改传既有 lucide 图标元素，视觉不变。
- 无新依赖；继续使用既有 `material-icon-theme` 与 `FileTypeIcon`。

## 7. 安全、权限与审计

- 纯展示变更：文件路径仍来自既有 `FileResultTarget`，打开文件仍走既有 API、会话授权、项目锁与审计。
- 不新增可聚焦元素、日志、事件或网络请求；图标按已加载的 SVG 资源展示，不从文件名或网络地址动态拼接图标 URL。
- 不改变错误码与失败关闭行为；`FileTypeIcon` 的未知图标回退不暴露路径内容。

## 8. 失败与边界

| 情况 | 行为 |
|---|---|
| 未知扩展名 / 无扩展名 | `FileTypeIcon` 回退到 `file.svg`，卡片不空白 |
| Material 图标在浅 / 深主题下缺失 | 沿用现有 light / dark 回退，不阻塞渲染 |
| 文件名很长 | 标签仍单行截断，图标尺寸固定 13px |
| 打开文件失败 / 版本变化 | 沿用既有 Toast 与「文件已变化」提示 |
| 预览 / 终端结果 | 不进入 `FileTypeIcon`，保持原 lucide 图标 |

## 9. 测试计划

- 单元 / 组件（happy-dom）：
  - `FileResultCard.test.tsx`：断言文件卡内出现 `span[style*='--file-icon']` 且没有 `svg.lucide-file-text`；不同扩展名的 `--file-icon` 值不同。
  - `AttachmentStrip.test.tsx`：共享 chip 形状用例改用图标元素后仍通过。
- 门禁：定向 `test:file`、`biome check`、`pnpm --filter @larness/web typecheck`、`pnpm check`、`pnpm build`。
- 不新增 E2E；真实浏览器观感（浅 / 深主题下彩色图标与 chip 的对比度）由用户实机确认，未跑项在验收记录中如实写明。

## 10. 完成定义

- [x] A1～A4 由组件测试覆盖；
- [x] `tasks.md`、`specs/README.md`、`ROADMAP.md`、`STATUS.md` 已更新；
- [x] `pnpm check` 退出码 0、`pnpm build` 通过；
- [x] 未跑项在验收记录中如实写明。
