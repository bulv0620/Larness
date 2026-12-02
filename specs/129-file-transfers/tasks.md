# 任务：文件上传下载与传输面板

> 状态：`todo | in_progress | blocked | review | done`。一个切片一个提交。
> 开始前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| FT-1 | 原字节下载接口、菜单与测试 | 128 done | `done` |
| FT-2 | 原字节上传接口、冲突语义与测试 | FT-1 | `done` |
| FT-3 | 传输 store、状态条与传输窗口 | FT-2 | `done` |
| FT-4 | 粘贴、拖拽落点与覆盖确认 | FT-3 | `done` |
| FT-5 | 验证、契约与状态回填 | FT-4 | `done` |

## FT-1 原字节下载接口、菜单与测试

- 目标：`GET /api/files/raw` 返回原字节；文件行右键「下载文件」；客户端流式保存。
- 交付物：
  - `packages/shared/src/files.ts`：`MAX_DOWNLOAD_FILE_BYTES`、`FileRawQuerySchema`；
  - `packages/resources/src/files/fileManager.ts`：`readRawFile`；
  - `apps/server/src/modules/files/service.ts`：`downloadFile`；
  - `apps/server/src/api/files.ts`：GET 路由与响应头；
  - `apps/web/src/lib/api.ts`：`apiDownload`；`features/files/api.ts` 包装；
  - `FileTreeActions.tsx` / `FileTreePanel.tsx`：菜单项与下载动作；
  - `apps/server/test/api/files.test.ts` 新用例（先红）。
- 验收：spec A1、A7（下载部分）、A8；接口用例先红后绿。
- 测试：`pnpm --filter @larness/server test -- files.test.ts`（按实际脚本）。

## FT-2 原字节上传接口、冲突语义与测试

- 目标：`PUT /api/files/raw` 写入原始字节；默认不覆盖；锁 / 操作 / 审计 / 事件齐全。
- 交付物：
  - 共享 `MAX_UPLOAD_FILE_BYTES`、`FileUploadResultSchema`；
  - `writeUploadedFile`（临时文件、`link` / `wx` / `rename`、冲突分支）；
  - `uploadFile`、通用 replay / complete、`file.upload` 操作与事件；
  - 路由、octet-stream parser、bodyLimit、`If-Match`；
  - Web `apiUpload`（XHR 进度）与 `features/files/api.ts` 包装；
  - 服务端用例：创建 / 覆盖 / `CONFLICT` / `VERSION_CONFLICT` / 父目录缺失 / 目录目标 / 体积 / 未认证 / CSRF / 幂等 / 符号链接 / 凭据扫描。
- 验收：spec A5、A7、A8；服务端用例先红后绿。
- 测试：`apps/server/test/api/files.test.ts`、`packages/shared` 类型检查。

## FT-3 传输 store、状态条与传输窗口

- 目标：内存传输记录、文件栏底部摘要、红绿灯传输窗口与悬浮栏入口。
- 交付物：
  - `apps/web/src/features/transfers/store.ts`（串行上传、进度、冲突、取消、清理）；
  - `targets.ts`（目标目录解析）与单测；
  - `TransferStatusBar.tsx`、`TransferWindow.tsx`；
  - `WindowKind` / `WindowContent` / `WindowFrame` / `windowGeometry` / `windowStore` / `ResourceDock` 接线；
  - `ProjectResourceSidebar` 接入状态条。
- 验收：spec A6；store 与目标解析单测先红后绿。
- 测试：`pnpm --filter @larness/web test:file src/features/transfers/*.test.ts`。

## FT-4 粘贴、拖拽落点与覆盖确认

- 目标：拖拽到目录 / 文件 / 空白与 `⌘V` 按选中上传；冲突在窗口内显式覆盖。
- 交付物：
  - `useFileDrop` / `useFilePaste`（或同文件 hook）与 `FileTreePanel` 接线；
  - 目录行拖拽高亮、隐藏文件选择器、上传后 reveal；
  - 传输窗口「覆盖 / 重试 / 取消 / 移除」动作；
  - `e2e-auth/files.spec.ts` 追加下载 / 上传 / 冲突 / 拖拽 / 粘贴 / 窗口 / 最小化断言；
  - 更新既有菜单文本断言。
- 验收：spec A2、A3、A4、A5、A6。
- 测试：`pnpm test:e2e:auth -- files.spec.ts`。

## FT-5 验证、契约与状态回填

- 目标：整仓门禁、契约文档、路线图与状态收口。
- 交付物：
  - `docs/contracts/rest-api.md`、`docs/contracts/m2-resources.md` 新接口与上限；
  - `ROADMAP.md`、`specs/README.md`、`STATUS.md`、本表状态；
  - 验收记录（含未运行项）。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth -- files.spec.ts`。

## 验收记录

- **服务端**：`apps/server/test/api/files.test.ts` 12/12（新增 3 项：下载二进制 / 目录 / 符号链接 / 中文文件名 / 未认证，上传创建 / 幂等 / `CONFLICT` / `If-Match` / 空文件 / 父目录缺失 / 目录目标 / CSRF / 事件 / 审计 / 临时文件清理，超限 413）。首轮红为 2 项：`mkdir` 少建根目录、`Cache-Control` 被全局 API 钩子改写为 `no-store`、以及创建时目标不存在导致 `authorizeFileTarget` 404（改为授权父目录）。
- **Web 单元**：`targets.test.ts` 3/3（选中 / 落点 / 非法文件名）、`store.test.ts` 6/6（串行上传与进度、冲突 → 覆盖带 `If-Match`、413 文案、非法名不入队、下载完成、清理保留冲突）、`FileTreePanel.test.tsx` 9/9（新增菜单项与选择器入队；菜单用例在实现前先红）。
- **E2E**：`e2e-auth/files.spec.ts` 2/2（原用例更新目录菜单文案；新增 129 用例覆盖下载 → 摘要 / 红绿灯窗口 / 最小化 dock / 关闭、菜单上传、拖到空白冲突 → 显式覆盖、拖到目录行、拖到文件行、选中目录 / 选中文件粘贴）。首次发现 `expect.poll` 内 `readFileSync` 在文件出现前抛 ENOENT 会中止轮询，改为 `existsSync` 守卫；深滚动时行被 sticky 工具行遮挡导致 `click` 等待 120s，改为 `focus()` 选择行。连跑 3 次通过（22–24s）。demo `pnpm test:e2e` 26/26。
- **整仓**：`pnpm check` 退出码 0（biome 867 文件；web 65 文件 / 412 项；server 208 文件 / 1154 通过 / 15 跳过）。`pnpm build` 通过（server 四入口 + web）。
- **未运行 / 未覆盖**：完整 auth 21 项与 `test:e2e:prod`；Windows / Ubuntu 实机；上传 25 MiB / 下载 64 MiB 以上的真实交互；粘贴到输入框时附件路径的回归（只由既有 Composer 用例覆盖）；像素级 / 深浅色比对。E2E 曾两次在原 `M2 files` 用例的滚动断言遇到 0（机器 RAM 22.9/24 GB），随后连跑 3 次通过，按既有脆用例记录。
- **2026-12-02 由 130 修订**：底部摘要改为只显示上传 / 下载总数，`e2e-auth/files.spec.ts` 的摘要断言随之改为 `aria-label` 总数并追加「空白点击后粘贴到根」；粘贴接管条件放宽为「最后一次按下在面板内」。见 [130 tasks](../130-transfer-paste-footer/tasks.md#验收记录)。
