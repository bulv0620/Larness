# 任务：答复中的文件链接改为应用内打开

> 状态：`todo | in_progress | blocked | review | done`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| AFL-1 | 链接识别解析器与正反例 | — | `done` |
| AFL-2 | Provider、MarkdownText 与 AppShell 接线 | AFL-1 | `done` |
| AFL-3 | E2E、文档与状态回填 | AFL-2 | `done` |

## AFL-1 链接识别解析器与正反例

- 状态：`done`
- 依赖：无
- 目标：先锁定「什么是可打开的工作区文件链接」，包括编码、行号与危险协议边界。
- 交付物：
  - `apps/web/src/features/files/fileLinks.ts`：`parseFileHref`、`fileLinkError`；
  - `apps/web/src/features/files/fileLinks.test.ts`：11 条正例 + 20 条反例 + 3 条错误文案。
- 验收：spec A2、A6、R-1、R-2、R-4。
- 测试：`pnpm --filter @larness/web test:file src/features/files/fileLinks.test.ts`（34/34）。
- 涉及路径：`apps/web/src/features/files/`。
- 备注：解析器只返回归一化路径，行号在本切片丢弃。

## AFL-2 Provider、MarkdownText 与 AppShell 接线

- 状态：`done`
- 依赖：AFL-1
- 目标：文件链接点击走应用内 `openFile()`，其他链接与无 Provider 场景不变。
- 交付物：
  - `apps/web/src/features/files/FileLinkProvider.tsx`；
  - `apps/web/src/features/chat/MarkdownText.tsx` 的链接渲染与 `fileLinks` 开关；
  - `apps/web/src/features/chat/AttachmentPreview.tsx` 显式关闭；
  - `apps/web/src/app/AppShell.tsx` 的 opener 与 Provider（只包 `ConversationWorkspace`）；
  - `apps/web/src/features/chat/MarkdownText.test.tsx` 新增 4 项用例。
- 验收：spec A1、A3、A4、A5、R-3、R-5、R-6、R-7。
- 测试：`pnpm --filter @larness/web test:file src/features/chat/MarkdownText.test.tsx`（7/7）。
- 涉及路径：`apps/web/src/features/chat/`、`apps/web/src/app/AppShell.tsx`。

## AFL-3 E2E、文档与状态回填

- 状态：`done`
- 依赖：AFL-2
- 目标：真实项目会话中验证点击不新开标签页、文件窗口出现；完成门禁与状态更新。
- 交付物：
  - `scripts/e2e-server.ts` 的 `file link` 假分支；
  - `e2e-auth/file-links.spec.ts`（配对、添加临时项目、发送消息、点击 `linked.txt`）；
  - `specs/ROADMAP.md`、`specs/README.md`、`STATUS.md`、`docs/log/2026-11.md` 与本表状态。
- 验收：`pnpm check`、`pnpm build`、`pnpm test:e2e`、完整 auth E2E。
- 测试：同上。
- 涉及路径：`scripts/`、`e2e-auth/`、`specs/`。

## 验收记录

- **红状态**：`fileLinks.test.ts` 与 `MarkdownText.test.tsx` 均因缺少 `./fileLinks` / `@/features/files/FileLinkProvider` 无法解析，0 项执行。
- **单元 / 组件**：`fileLinks` 34/34；`MarkdownText` 7/7（文件链接阻止默认导航并调用 opener、外部链接保持 `_blank`、无 Provider 与 `fileLinks={false}` 保持旧行为）。
- **门禁**：`pnpm check` 退出码 0（biome 872 文件；web 67 文件 / 459 项；server 203 文件 / 1154 通过 / 15 跳过；shared / ui / resources / agent / server typecheck 通过）；`pnpm build` 通过。
- **E2E**：Demo 26/26（端口 5191，16.3s）；完整 auth 23/23（3.2m，端口 5192 / 3232 / 3233，含新增 `file-links.spec.ts`）；单跑新用例 1/1（5.1s，端口 5190 / 3230 / 3231）。补 `missing.txt` 的失败 Toast / 不开窗 / 不导航断言后单跑 1/1（5.5s，端口 5193 / 3234 / 3235），`biome` 复检通过。默认端口 3210 被本机运行的 dev server 占用，改用备用端口，未停该进程。
- **未验证**：`test:e2e:prod`、Windows / Ubuntu、真实 Provider；行号跳转与项目外 / `file://` 路径按 spec NG-1 / NG-2 不做。文件窗口观感与真实答复中的链接密度已由用户在 2026-12-02 实机验收通过（点击即打开应用内文件窗口，无新标签页）。
