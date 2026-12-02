---
id: 129-file-transfers
title: 文件上传下载与传输面板
milestone: 发布后
status: done
depends_on: [128-file-tree-deselect, 120-file-tree-scope-header]
owners: [human]
created: 2026-12-02
updated: 2026-12-02
---

# 129 文件上传下载与传输面板

> 状态：`done`（2026-12-02）。人类在会话中确认推荐方案，并要求拖拽按落点选目录；目录打包下载不做。新增文件树「上传 / 下载」入口、粘贴与拖拽上传（可落在指定目录）、底部传输摘要与可最小化到悬浮栏的传输窗口。目录打包下载不在本切片。**2026-12-02 由 [130](130-transfer-paste-footer/spec.md) 修订**：粘贴改为「最后一次按下在面板内」即可接管（空白点击清除选中后仍上传到根），底部摘要只保留上传 / 下载总数。

## 1. 背景与问题

文件树目前只能读 / 写 UTF-8 文本（`MAX_EDITABLE_FILE_BYTES = 512 KiB`），二进制文件在读取与保存两层都被 `FILE_NOT_EDITABLE` 拒绝，也没有任何原字节上传、下载接口。用户要把本机文件放进项目、或把项目文件取回本机时，只能跳出 Larness 用 Finder / 资源管理器操作，或让 Agent 代跑命令。

真实使用提出的具体诉求：

1. 文件夹右键「上传文件」，文件右键「下载文件」；
2. 选中文件夹后 `⌘V` / `Ctrl+V` 粘贴文件直接上传到该文件夹，选中文件则上传到它所在目录；
3. 拖拽文件到空白处上传到根目录，拖到指定目录行上传到该目录；
4. 文件栏下方显示上传 / 下载摘要，点击打开一个红绿灯窗口看详情，窗口可最小化到终端 / 服务悬浮栏。

## 2. 目标

- G-1：文件全部走原字节通道，不经过 UTF-8 文本编解码；下载保持原始字节与文件名，上传保持请求体字节。
- G-2：目录行右键有「上传文件…」，文件行右键有「下载文件」；上传支持一次选择多个文件。
- G-3：拖拽上传按落点决定目标目录：目录行 = 该目录，文件行 = 它所在目录，面板空白 = 当前工作区根目录。
- G-4：粘贴上传按当前选中决定目标目录：选中目录 = 该目录，选中文件 = 它所在目录，无选中 = 根目录；焦点在输入框 / 编辑器或面板外时不接管 `⌘V`。（2026-12-02 修订：无选中时只要最后一次按下在文件面板内就接管，见 130）
- G-5：上传默认不覆盖；目标已存在时该条传输进入「已存在」状态，用户显式确认后才以服务端返回的版本覆盖；确认前不写盘。
- G-6：文件面板下方显示传输摘要（进行中数量与百分比、失败 / 待确认数量），点击打开或聚焦传输窗口。（2026-12-02 修订：摘要只显示上传 / 下载总数，见 130）
- G-7：传输窗口使用现有红绿灯窗口外壳，黄色按钮最小化到项目窗口悬浮栏；红色关闭只隐藏窗口，不取消传输。
- G-8：上传完成写入 `file.changed` 资源事件与审计，文件树按现有监听刷新并定位到新文件。
- G-9：传输记录只存在客户端内存，刷新页面即清空；不新增数据库表或迁移。

## 3. 非目标

- NG-1：不做目录打包下载、zip / tar 导出、目录上传或递归上传。
- NG-2：不复用 `PUT /api/files` 的 JSON 文本协议，也不放宽 512 KiB 编辑上限；上传 / 下载使用独立原字节接口。
- NG-3：不把传输记录持久化到 SQLite、localStorage 或窗口布局。
- NG-4：不做断点续传、分片、暂停恢复、并发上限配置或全局传输中心（跨项目列表）。
- NG-5：不改变打开文件、编辑保存、新建 / 重命名 / 移动 / 删除、reload 与 reveal 的现有语义。
- NG-6：不支持从剪贴板读取「路径文本」再读盘；浏览器没有该权限，粘贴只处理 `clipboardData.files`。
- NG-7：不改 Demo（Mock）文件树的右键菜单，也不在 Demo 模式发起真实上传 / 下载。

## 4. 用户故事

- 作为在浏览器里工作的开发者，我希望把设计稿、图标、测试数据直接拖进某个目录，而不是先打开终端 `cp`。
- 作为 reviewing 的用户，我希望从项目里取回构建产物或日志时得到原始文件，而不是被 UTF-8 校验拒绝。
- 作为一次上传多张图片的用户，我希望看到每条传输的进度与失败原因，并能关掉窗口让它继续跑。
- 作为误拖到已存在文件的用户，我希望默认不覆盖，确认后才替换。

## 5. 验收场景

### A1 下载原始字节

```gherkin
Given 项目 alpha-project 的 src/logo.png 是 1 KiB 的二进制文件
When 用户在 logo.png 行右键选择「下载文件」
Then 浏览器收到 200，Content-Disposition 为 attachment 且文件名为 logo.png
And 收到的字节与磁盘一致，大小与 Content-Length 一致
And 传输摘要与传输窗口都出现一条已完成的下载记录
```

### A2 目录右键上传

```gherkin
Given 用户已展开目录 assets
When 用户右键 assets 选择「上传文件…」并选择一个 3 KiB 的文件
Then 服务端写入 assets/<文件名>，字节与所选文件一致
And 文件树无需刷新即出现该文件，并选中它
And 传输窗口显示该条为已完成，大小为 3 KiB
```

### A3 拖拽按落点定目录

```gherkin
Given 文件树展开 assets 与 docs
When 用户把文件 a.txt 拖到 docs 目录行
Then docs/a.txt 被创建
When 用户把文件 b.txt 拖到任意文件行
Then 该文件所在目录/b.txt 被创建
When 用户把文件 c.txt 拖到文件树下方空白
Then 当前工作区根目录/c.txt 被创建
```

### A4 粘贴按选中定目录

```gherkin
Given 文件树选中目录 assets
When 焦点在文件树内，用户按 ⌘V 且剪贴板含 1 个文件
Then 文件上传到 assets/
Given 文件树选中文件 assets/a.txt
When 用户按 ⌘V
Then 文件上传到 assets/
Given 焦点在对话输入框
When 用户按 ⌘V 粘贴同一剪贴板内容
Then 由输入框现有附件逻辑处理，文件树不上传

Given 文件树没有选中行，但用户刚点击过面板空白
When 用户按 ⌘V（2026-12-02 由 130 追加）
Then 文件上传到当前工作区根目录
```

### A5 覆盖需显式确认

```gherkin
Given 工作区根目录已有 report.md
When 用户上传另一个 report.md
Then 响应为 409 CONFLICT，磁盘内容不变
And 传输窗口该条显示「已存在」与「覆盖」动作
When 用户点击「覆盖」
Then 请求带上一版本，磁盘内容被替换
And 若磁盘在确认前再次变化，则仍返回 VERSION_CONFLICT 且不写盘
```

### A6 传输摘要与窗口

```gherkin
Given 有 2 条传输进行中、1 条失败
Then 文件栏下方显示「上传 2 · 45%」与失败数量（2026-12-02 由 130 改为只显示「⬆ n ⬇ n」总数）
When 用户点击该摘要
Then 传输窗口打开并聚焦，列出每条的名称、路径、进度与失败原因
When 用户点击黄色最小化按钮
Then 窗口隐藏，悬浮栏出现「传输」入口，传输继续
When 用户点击悬浮栏入口
Then 窗口恢复且记录不丢
```

### A7 失败与拒绝

```gherkin
Given 上传目标父目录不存在
Then 该条传输失败并显示可恢复文案，磁盘无残留临时文件

Given 上传请求缺少 CSRF 或未认证
Then 返回 401 / CSRF_INVALID，且不创建文件

Given 上传 26 MiB 文件
Then 返回 PAYLOAD_TOO_LARGE，磁盘无变化，传输显示大小超限
```

### A8 加载与体积边界

```gherkin
Given 下载 65 MiB 文件
Then 返回 PAYLOAD_TOO_LARGE，不返回部分内容

Given 下载二进制 60 MiB 文件
Then 返回完整字节，不执行文本凭据扫描

Given 文件包含已保存的模型 API Key 且是 1 KiB 以内的 UTF-8 文本
When 用户下载该文件
Then 返回 FILE_NOT_EDITABLE，正文不进入响应
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 新增 `GET /api/files/raw` 与 `PUT /api/files/raw`，只接受 `projectId` / `sessionId` / `workspace=default` 之一 + 相对 `path`；下载上限 64 MiB，上传上限 25 MiB。 |
| R-2 | MUST | 下载只允许授权根内的常规文件，不跟随符号链接；响应固定 `application/octet-stream` + `attachment` + `nosniff` + `private, no-store`。 |
| R-3 | MUST | 上传请求体为 `application/octet-stream` 原始字节，必须带 `Idempotency-Key`；格式为 `If-Match: <sha256>` 才允许覆盖。 |
| R-4 | MUST | 上传在共同根写锁内完成，持久化 `resource_operations`（kind `file.upload`）、成功事件与审计；中断按现有写屏障处理，启动不自动清理文件写入。 |
| R-5 | MUST | 目标已存在且无 `If-Match` 返回 `CONFLICT`（details 带 `currentVersion`、`size`）；`If-Match` 不匹配返回 `VERSION_CONFLICT`；两者都不写盘。 |
| R-6 | MUST | 目标父目录必须已存在且为目录；不自动创建多级目录；目标是目录时拒绝。 |
| R-7 | MUST | 文本凭据扫描只对 ≤1 MiB 且为 UTF-8 无 NUL 的正文执行；二进制跳过。路径本身始终参与扫描。 |
| R-8 | MUST | 文件树目录行菜单增加「上传文件…」，文件行菜单增加「下载文件」；Demo 菜单不变。 |
| R-9 | MUST | 拖拽与粘贴按落点 / 选中解析目标目录：目录 = 自身，文件 = 父目录，空白或未选中 = 根目录。 |
| R-10 | MUST | 同一工作区内的上传串行执行，避免争抢项目写锁；不同工作区互不阻塞。 |
| R-11 | MUST | 传输记录保存在客户端内存 store，不持久化；窗口最小化不丢记录，刷新即清空。 |
| R-12 | MUST | 传输窗口复用 `WindowFrame`，不渲染 Tab 栏，关闭走隐藏；不进入窗口布局持久化。 |
| R-13 | MUST | 传输摘要与悬浮栏入口在全部分段下都能打开传输窗口；无传输时摘要不占位。 |
| R-14 | MUST | 上传成功后按服务端返回路径刷新目录查询并定位新文件；失败不修改本地草稿与打开中的文件。 |
| R-15 | MUST | 失败文案使用稳定错误码映射，不回显服务端异常原文、磁盘路径或凭据。 |

## 7. 接口与数据变更

### 7.1 下载

`GET /api/files/raw?projectId=…&path=…`（或 `sessionId` / `workspace=default`）

- 200：原字节，`Content-Type: application/octet-stream`，`Content-Length`，`Content-Disposition: attachment; filename*=UTF-8''…`，`X-Content-Type-Options: nosniff`，`Cache-Control: private, no-store`，`X-Larness-File-Version: <sha256>`。
- 401 `UNAUTHENTICATED`、403 `FORBIDDEN` / `PATH_OUTSIDE_PROJECT`、404 `NOT_FOUND`、413 `PAYLOAD_TOO_LARGE`（>64 MiB）、422 `FILE_NOT_EDITABLE`（命中凭据扫描）。

### 7.2 上传

`PUT /api/files/raw?projectId=…&path=<目标文件相对路径>`

- 请求头：`Content-Type: application/octet-stream`、`Idempotency-Key`（必填，≤128）、可选 `If-Match: <sha256>`；鉴权沿用 Cookie 会话、Origin 与 CSRF。
- 200：`{ path, realPath, version, size, created, previousVersion? }`。
- 409 `CONFLICT`：目标已存在且未提供 `If-Match`，details `{ currentVersion, size }`。
- 409 `VERSION_CONFLICT`：`If-Match` 与当前内容不符，details `{ currentVersion }`。
- 400 `VALIDATION_ERROR`：路径为根 / 目录、文件名无效、body 不是二进制、缺少 `Idempotency-Key`。
- 404 `NOT_FOUND`：父目录不存在或不是目录。
- 413 `PAYLOAD_TOO_LARGE`：超过 25 MiB。
- 422 `FILE_NOT_EDITABLE`：文本正文命中已保存凭据。

共享 schema（`packages/shared/src/files.ts`）：`MAX_UPLOAD_FILE_BYTES`、`MAX_DOWNLOAD_FILE_BYTES`、`FileRawQuerySchema`、`FileUploadResultSchema`。

### 7.3 数据与事件

- 新 `resource_operations.kind = "file.upload"`，不新增表、不迁移。
- 成功：`file.changed` 事件（`changeType: created | modified`，只含路径与版本）+ 审计 `file.uploaded`。
- 失败：审计 `file.write.failed`；结果不确定时保留 `RECONCILIATION_REQUIRED` 与写屏障。

### 7.4 客户端

- 传输 store（Zustand，非持久）：`{ id, direction, scope, path, name, size, loaded, status, error, currentVersion }`。
- 新窗口种类 `transfers`：`resourceId = "transfers"`，标题「传输」，默认尺寸 560×420；从布局持久化中排除。
- 悬浮栏增加常驻「传输」入口（有记录时），并排除通用最小化窗口列表中的重复项。

## 8. 安全与权限

- 两个新接口都在后端鉴权；上传还要求 Origin / CSRF 与幂等键，前端隐藏入口不构成授权。
- 路径仍由 `FilePathSchema` + `normalizeFilePath` + `resolveFilePath`（逐段拒绝符号链接）约束在授权根内；项目 scope 继续排除 Larness 运行数据目录。
- 上传沿用 `ProjectWriteLock`、`resource_operations`、fencing、审计与写屏障；不使用临时布尔标记。
- 下载不内联渲染任何内容（固定 `attachment` + `nosniff`），不返回 `dataDir` 或绝对路径给页面。
- 传输记录不写日志、不含凭据；错误只回传稳定错误码。
- 25 / 64 MiB 上限与 1 MiB 文本扫描阈值共同限制内存放大与解密开销。

## 9. 失败与边界

| 情形 | 期望 |
|---|---|
| 上传超 25 MiB | 413 `PAYLOAD_TOO_LARGE`，不落盘 |
| 下载超 64 MiB | 413，不返回部分内容 |
| 目标已存在 | 409 `CONFLICT`，传输进入「已存在」，等待确认 |
| 确认覆盖前文件被外部修改 | 409 `VERSION_CONFLICT`，不写盘，重新进入「已存在」 |
| 父目录不存在 / 不是目录 | 404 `NOT_FOUND` |
| 目标是目录 | 400 `VALIDATION_ERROR` |
| 路径含 `..` / 绝对路径 / 符号链接 / 盘符 | 400 或 403，沿用现有路径错误 |
| 文件名含 `/`、`\`、`:`、NUL、`.`、`..` | 客户端先拒绝并提示；服务端二次校验 |
| 未登录 / CSRF 失效 | 401 / 403 `CSRF_INVALID`，不写盘 |
| 项目已有 Agent 写入 | 409 `RESOURCE_LOCKED`，传输失败并提示稍后重试 |
| 浏览器取消上传 | 请求 abort，条目标记「已取消」；服务端按未完成请求处理 |
| 页面刷新 / 关闭 | 内存记录清空；已提交的上传以事件与磁盘为准 |
| 传输窗口最小化 / 关闭 | 传输继续；悬浮栏可恢复 |
| 文本命中凭据扫描 | 422 `FILE_NOT_EDITABLE`，传输失败并提示受保护 |
| 二进制含 NUL / 非 UTF-8 | 正常传输，不做文本扫描 |
| 上传 0 字节文件 | 允许创建空文件 |
| 拖拽多个文件 | 逐个入队，按顺序上传 |

## 10. 测试计划

- **服务端接口**（`apps/server/test/api/files.test.ts`）：下载二进制与文件名头、上传创建 / 覆盖 / 冲突 / `If-Match` / 父目录缺失 / 目录目标 / 体积上限 / 未认证 / CSRF / 幂等重放 / 符号链接 / 凭据扫描；断言事件只含路径与版本、审计存在、磁盘字节一致。
- **服务端资源**（如需要）：`readRawFile` / `writeUploadedFile` 的临时文件清理与冲突分支。
- **Web 单元**：传输 store 的入队串行、进度、冲突 → 覆盖、取消、失败文案；目标目录解析（目录行 / 文件行 / 空白）纯函数。
- **Web 组件**：`FileTreePanel.test.tsx` 覆盖菜单项出现与上传入口调用。
- **E2E**：`e2e-auth/files.spec.ts` 追加下载 → 上传 → 冲突确认 → 拖拽到目录与空白 → 粘贴（`DataTransfer` 注入）→ 摘要打开窗口 → 最小化到悬浮栏。
- **门禁**：目标用例、`pnpm check`、`pnpm build`、`pnpm test:e2e`（Demo）、`pnpm test:e2e:auth -- files.spec.ts`。

## 11. 迁移与回滚

无数据库迁移。回滚 = 移除两个路由、共享 schema、传输 store / 窗口 / 状态条 / 菜单项与拖拽粘贴接线；`resource_operations` 中历史 `file.upload` 行不影响其他 kind，布局里的 `transfers` 窗口在旧版本迁移时按未知种类丢弃。

## 12. 开放问题

- Q-115（记录于 `docs/open-questions.md`）：下载是否需要在 macOS / Windows 实机上验证保存对话框文件名与 64 MiB 以上文件的实际体验；本轮只验证 Chromium。
- 目录打包下载、断点续传与跨项目传输中心按非目标留待后续切片。
