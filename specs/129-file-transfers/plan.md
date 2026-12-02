# 129 实施计划

> 约束：先测试后实现；每个 FT 任务一个可验证增量，最终一个切片一个提交。
> 详细需求见 [spec.md](spec.md)，勾选记录见 [tasks.md](tasks.md)。

## 1. 分层与改动面

```text
packages/shared/src/files.ts          MAX_UPLOAD/DOWNLOAD_FILE_BYTES、FileRawQuerySchema、FileUploadResultSchema
packages/resources/src/files/fileManager.ts
                                      readRawFile（二进制只读、上限参数化）
                                      writeUploadedFile（临时文件 + fsync + 冲突检查 + rename/link）
apps/server/src/modules/files/service.ts
                                      downloadFile、uploadFile、通用 replay/complete
apps/server/src/api/files.ts          GET/PUT /api/files/raw、octet-stream parser、bodyLimit
apps/web/src/lib/api.ts               apiDownload（fetch 流 + 进度）、apiUpload（XHR + CSRF）
apps/web/src/features/files/api.ts    downloadFile / uploadFile 包装与错误映射
apps/web/src/features/transfers/*     store、目标目录纯函数、状态条、窗口内容
apps/web/src/features/files/FileTreeActions.tsx   上传 / 下载菜单项
apps/web/src/components/sections/FileTreePanel.tsx
                                      文件选择器、拖拽、粘贴、目标目录高亮
apps/web/src/components/layout/ProjectResourceSidebar.tsx  文件分段底部状态条
apps/web/src/components/windows/*     WindowKind "transfers"、无 Tab 栏、dock 入口、持久化排除
```

## 2. 服务端流程

### 2.1 下载

1. `FileRawQuerySchema` 解析 query，`resolveFileScope` 解析授权根。
2. `authorizeFileTarget` 归一化并拒绝符号链接 / 保护目录。
3. `readRawFile(root, path, 64 MiB)`：`O_NOFOLLOW` 打开、`stat` 校验常规文件、读取、比较 inode / dev / size / mtime，返回字节与 sha256。
4. ≤1 MiB 且 UTF-8 无 NUL 时执行 `assertContent`；二进制跳过。
5. 重新校验客户端会话与 scope 元数据，返回字节与头。

### 2.2 上传

1. 解析 query、`Idempotency-Key`、`If-Match`；`request.body` 必须是 Buffer。
2. 归一化路径并要求文件名合法（拒绝 `.`、目录路径、`/`、`\`、`:`、控制字符）。
3. 计算 `targetVersion` 与 `paramsHash`（scope + path + expectedVersion + targetVersion），命中幂等记录直接重放。
4. 取 `ProjectWriteLock`，同一事务写 `resource_operations`（`file.upload`，`PREPARED`）与审计 `file.write.prepared`。
5. 标记 `WRITING`；`writeUploadedFile`：
   - 目标存在 → 校验 `expectedVersion`（缺失 `CONFLICT`、不符 `VERSION_CONFLICT`）；
   - 写同目录临时文件 `.larness-save-<opId>`，`0600`，`fsync`；
   - 新建：`link(temp, target)`（`EEXIST` → `CONFLICT`），失败平台回退 `open(target, "wx")`；
   - 覆盖：提交前重读目标版本与 inode，再 `rename`。
6. 成功事务：写版本缓存、`file.changed`（created / modified）、`COMPLETED`、审计 `file.uploaded`；广播事件。
7. 失败：记录 `FAILED` 或 `RECONCILIATION_REQUIRED` 与 `file.write.failed`，释放或保留锁（结果不确定时保留）。

## 3. 客户端流程

### 3.1 传输 store

- 状态：`idle | queued | running | done | failed | conflict | cancelled`。
- `enqueueUploads(scope, directory, files)`：为每个文件建记录，按 scope 串行链执行。
- 单条上传：`apiUpload` → 成功则刷新目标目录并 `revealFile`；`CONFLICT` / `VERSION_CONFLICT` → `conflict` 并保存 `currentVersion`。
- `overwrite(id)`：用保存的版本重跑；再次冲突则保持 `conflict`。
- `enqueueDownload(scope, path)`：`apiDownload` 流式读取，完成后 `<a download>` 保存。
- `cancel(id)` / `dismiss(id)` / `clearFinished()`。
- 记录上限 40，超出丢弃最早的已结束项。

### 3.2 入口

- 菜单：`FileRowActions` 增加 `upload` / `download`。
- 文件选择器：`<input type="file" multiple hidden>`；目录上传记住目标目录。
- 拖拽：在 `[data-file-tree-scroll]` 上监听 `dragover` / `dragleave` / `drop`；落点按 `[data-file-path]` + `aria-expanded` 解析；目录行高亮。
- 粘贴：`document` paste 监听；仅当 `activeElement` 在文件面板内且不是输入框 / 编辑器时接管。
- 目标解析纯函数 `directoryForDrop(target, row)` 与 `directoryForSelection(path, isDirectory)`，单测覆盖。

### 3.3 展示

- `TransferStatusBar`：文件分段底部，有记录才渲染；显示方向、进行中数量、平均百分比、失败 / 待确认数量；点击打开窗口。
- `ResourceDock`：有传输记录时增加常驻「传输」入口，带进行中 / 失败徽标。
- 传输窗口：无 Tab 栏、无文件关闭确认；红色关闭 = 隐藏，黄色 = 最小化到 dock。

## 4. 验证顺序

1. 服务端接口用例先红（路由不存在 404）→ 实现 → 目标用例绿。
2. 传输 store 与目标解析纯函数先红 → 实现 → 单测绿。
3. `FileTreePanel.test.tsx` 菜单用例先红 → 实现 → 绿。
4. E2E：下载 → 上传 → 冲突 → 拖拽 → 粘贴 → 摘要 / 窗口 / 最小化。
5. `pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth -- files.spec.ts`。

## 5. 风险与对策

| 风险 | 对策 |
|---|---|
| 上传与 Agent 写入争锁 | 客户端同 scope 串行 + 服务端 `RESOURCE_LOCKED` 明确文案 |
| `rename` 覆盖竞态 | 覆盖前重读版本与 inode；新建使用 `link` / `wx` 原子失败 |
| 临时文件残留 | 失败时按 inode / dev 校验后删除；不确定则 `RECONCILIATION_REQUIRED` |
| 内存放大 | 25 / 64 MiB 上限；下载分块读入 Blob，不上传 base64 |
| 传输窗口写入持久布局 | `partialize` 与 `migrateWindowLayout` 排除 `transfers` |
| 粘贴抢 Composer | 只在焦点位于文件面板时接管；输入框内直接返回 |
| 二进制误做凭据扫描 | 仅 ≤1 MiB 且 UTF-8 无 NUL 文本扫描 |
