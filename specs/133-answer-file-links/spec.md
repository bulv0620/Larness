---
id: 133-answer-file-links
title: 答复中的文件链接改为应用内打开
milestone: 发布后
status: done
depends_on: [095, 129]
owners: [human]
created: 2026-12-02
updated: 2026-12-02
---

# 133 答复中的文件链接改为应用内打开

> 状态：`done`（2026-12-02）。用户按真实使用反馈：答复里的文件链接点开后会新开一个浏览器标签、重新建立连接，期望直接弹出应用内的文件窗口。方案（现有文件窗口普通 Tab、暂不跳行、失败用 Toast）已由用户在 2026-12-02 确认，按推荐项实现；同日晚间用户实机验收通过（真实答复中的文件链接点击即打开应用内文件窗口，观感与文件树打开一致）。

## 1. 背景与问题

`apps/web/src/features/chat/MarkdownText.tsx` 把所有 Markdown 链接渲染成 `target="_blank"`。Agent 常在最终答复里写工作区相对路径链接（如 `[TimelineItemView.tsx](apps/web/src/features/chat/TimelineItemView.tsx)`），点击后：

1. 浏览器按当前站点解析相对 URL，新开一个标签页；
2. 生产环境下未知路径回退到 `index.html`（`apps/server/src/api/static.ts` 的 SPA fallback），于是新页面重新加载整个 Larness 前端，而不是文件内容；
3. 文件窗口、草稿与当前会话上下文全部不在新页面里。

应用内已有完整的文件打开链路：`openFile(scope, path, source, { treeWidth })` 先经鉴权接口读取文件、再打开 `files` 窗口（`apps/web/src/features/files/actions.ts`）。本切片只把「识别链接」和「点击打开」接上。

## 2. 目标

- G-1：只把**当前工作区根相对路径**形式的链接识别为文件链接；`http(s)`、`mailto`、`javascript`、`file:`、站内锚点、绝对路径、`..` 越界路径保持原有链接行为。
- G-2：点击文件链接调用现有 `openFile()`，在当前工作区的 `files` 窗口中打开普通 Tab；不新开浏览器标签页，不刷新页面。
- G-3：识别 `./` 前缀、`%20` 等百分号编码、`path:12` / `path:12-18` / `path#L12` / `path?plain=1#L12` 的行号后缀；首版只打开文件，不跳转行号。
- G-4：读取失败（不存在、越界、非 UTF-8、过大、未登录）用现有顶部浮动 `Toast` 提示，不打开空窗口、不导航浏览器。
- G-5：外部链接、非项目内链接、附件预览中的 Markdown、Demo（`USE_MOCKS`）行为不变。
- G-6：无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。

## 3. 非目标

- NG-1：不实现打开后跳转到行号（保留后续切片；本切片只剥离行号后缀）。
- NG-2：不支持绝对路径、`file://`、项目外文件或跨项目文件；这些需要新的授权边界。
- NG-3：不把反引号中的路径自动变成链接，也不改模型提示词或要求模型改输出格式。
- NG-4：不新做文件预览器或居中弹窗；复用现有 `files` 窗口与文件树同一套打开路径。

## 4. 用户故事

- 作为使用者，我希望点击答复里的文件路径时直接看到应用内文件窗口，以便接着查看或编辑，而不是多出一个重复的 Larness 页面。
- 作为使用者，当链接指向的文件已移动或不可读时，我希望看到明确提示，而不是静默失败或打开空白页。

## 5. 验收场景

### A1 项目内相对路径在应用内打开

```gherkin
Given 当前会话属于项目 P，答复包含 [编辑器](apps/web/src/editor.tsx)
When 用户点击「编辑器」链接
Then 不打开新的浏览器标签页，页面 URL 不变
And files 窗口出现标题为 editor.tsx 的 Tab 并显示该文件
```

### A2 常见路径变体归一化

```gherkin
Given 答复链接分别为 ./README.md、docs/%E8%A7%84%E6%A0%BC.md、src/app.ts:12、src/app.ts#L12
When 用户点击任一链接
Then 分别按 README.md、docs/规格.md、src/app.ts、src/app.ts 读取并打开
```

### A3 外部与非工作区链接保持原行为

```gherkin
Given 答复包含 https://example.com/docs、mailto:dev@example.com 与 #section
When 用户点击这些链接
Then 仍按原有 target="_blank" 新标签页规则处理
And 不会调用工作区文件读取接口
```

### A4 文件不存在或不可读

```gherkin
Given 答复链接指向当前工作区中不存在的 gone.ts
When 用户点击该链接
Then 顶部浮动 Toast 提示文件不存在或已被移动
And 不打开空白文件窗口，页面不导航
```

### A5 未启用打开器时保持旧行为

```gherkin
Given MarkdownText 未处于文件链接 Provider 中（附件预览、Demo 或独立渲染）
When 渲染 [note.txt](note.txt)
Then 链接仍是 target="_blank"，点击不触发工作区文件打开
```

### A6 越界与危险协议一律不识别

```gherkin
Given 链接为 ../secret、/etc/passwd、file:///etc/passwd、javascript:alert(1)、C:\Users\a.ts
When 渲染并点击
Then 不发起工作区文件读取，保持普通链接
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 仅当链接为当前工作区根相对路径、且通过 `FilePathSchema` 校验时识别为文件链接。 |
| R-2 | MUST | 识别前剥离 query / fragment 与 `:行号` / `:起-止` 后缀，解码百分号编码，归一化 `\` 与 `.` 段。 |
| R-3 | MUST | 识别后的点击必须阻止默认导航，并调用与文件树相同的 `openFile()`。 |
| R-4 | MUST | 失败经 `larness:workspace-error` 事件进入既有 `Toast`（`ErrorMessage`）通道，文案面向用户、不含异常原文。 |
| R-5 | MUST | 无 Provider 时 `MarkdownText` 渲染结果与改动前一致。 |
| R-6 | MUST | 附件预览显式关闭文件链接识别，避免文档内相对链接误开工作区文件。 |
| R-7 | SHOULD | 文件链接 `title` 提示「在 Larness 中打开 <path>」，帮助用户预期行为。 |

## 7. 接口与契约变更

- REST：无。
- WebSocket / 事件：无新增；仅复用前端 `larness:workspace-error` 自定义事件。
- IPC：无。
- 配置：无。
- 事件 / 错误码：无新增；沿用 `NOT_FOUND`、`FORBIDDEN`、`PATH_OUTSIDE_PROJECT`、`FILE_NOT_EDITABLE`、`PAYLOAD_TOO_LARGE`、`UNAUTHENTICATED`。

`docs/contracts/*` 无需更新（无服务端可见契约变化）。

## 8. 数据与迁移

- 新表 / 新列：无。
- 索引 / 约束：无。
- 迁移与回滚：无；回滚只需移除 Provider 接线，链接回到外链行为。

## 9. 安全、权限与审计

- 身份与授权：仍由 `GET /api/files` 按当前 `FileScope` 鉴权；前端识别不授予任何读取权限。
- 审批级别：只读，无审批。
- 秘密处理：不新增日志；错误提示不包含服务端异常原文或路径外的敏感信息。
- 审计事件：沿用既有文件读取（如已记录）。
- 失败关闭：无法解析、越界、危险协议一律不识别为文件链接。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 链接文件不存在 | 不打开窗口 | 「链接的文件不存在或已被移动。」 |
| 路径越界 / 无权限 | 不打开窗口 | 「该文件不在当前工作区可访问范围内。」 |
| 非 UTF-8 / 目录 | 不打开窗口 | 「该文件不是可直接打开的 UTF-8 文本。」 |
| 超过 512 KiB | 不打开窗口 | 「文件过大，无法在窗口中打开。」 |
| 登录过期 | 不打开窗口 | 「登录已过期，请重新登录。」 |
| 其他失败 | 不打开窗口 | 「无法打开链接的文件，请稍后重试。」 |
| 外部 / 危险协议 | 保持普通链接 | 无额外提示 |

## 11. 可观测性

- 日志：无新增。
- 指标 / 状态：无。
- 诊断入口：既有 Toast；必要时浏览器 Network 可见 `GET /api/files`。

## 12. 测试计划

- 单元：`parseFileHref` 正反例表（前缀、编码、行号、危险协议、越界、目录、坏转义）。
- 组件：`MarkdownText.test.tsx`——Provider 下点击文件链接调用 opener、外部链接保持 `_blank`、无 Provider / `fileLinks={false}` 保持旧行为。
- E2E：新增 `e2e-auth/file-links.spec.ts` + 假 Provider 分支，真实项目会话中点击答复链接，断言文件 Tab 出现、页面 URL 不变、浏览器页数不变。
- 手动 / 视觉：文件窗口外观与文件树打开一致，无新增样式。

## 13. 开放问题

| 问题 | 默认 | 需要谁决策 |
|---|---|---|
| 是否打开后跳到行号 | 本切片不做，后续按真实使用反馈决定 | 用户 |
| 是否支持项目外绝对路径 | 不做，需新的授权边界 | 用户 / 安全 |

## 14. 完成定义

- [x] 验收场景全部通过（A4 的失败 Toast 由 E2E 覆盖）；
- [x] 测试与检查通过；
- [x] 契约 / 文档 / STATUS 已更新；
- [x] 成功 / 失败 / 状态提示遵循 [统一消息反馈](../../docs/architecture/ui-feedback.md)，没有新增行内提示条；
- [x] 人类评审通过（如需要）：2026-12-02 用户实机验收通过。
