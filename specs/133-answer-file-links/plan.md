# 实施计划：答复中的文件链接改为应用内打开

> 对应 spec：`spec.md`。本文件只讲“怎么做”，不改变需求。

## 1. 技术方案

在 Web 端加一条「Markdown 链接 → 工作区文件窗口」的旁路：

1. 新增纯函数 `parseFileHref(href)`：拒绝 scheme / `//` / `/` / `~` / `#`，剥离 `#fragment`、`?query` 与 `:行号` 后缀，`decodeURIComponent` 后归一化 `\`、`./` 与 `.` 段，最后交给 `@larness/shared` 的 `FilePathSchema` 校验。
2. 新增 `FileLinkProvider`（React context）承载 `(path) => void`；`MarkdownText` 通过 `useFileLinkOpener()` 读取，未提供时完全走旧渲染。
3. `AppShell` 用当前 `activeWorkspaceScope(projectId, sessionId, sessions)` 构造 opener：调用现有 `openFile(scope, path, "agent", { treeWidth })`；失败时派发既有 `larness:workspace-error`，由 `ErrorMessage`（内部是 `Toast`）呈现。
4. 文件链接渲染为带 `title` 的 `<a>`，`onClick` 阻止默认行为（含 ⌘/Ctrl 点击）后调用 opener；普通链接保持 `target="_blank" rel="noreferrer"`。
5. `AttachmentPreview` 传 `fileLinks={false}`，避免文档里的相对链接误开工作区文件；`USE_MOCKS` 下 Provider 传 `null`，Demo 行为不变。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| Context Provider（采用） | 不改 `Timeline` / `MessageBubble` 签名，所有 Markdown 出口统一生效 | 隐式依赖，需要在 AppShell 接线 | 采用 |
| 逐层传 `onFileLink` prop | 依赖显式 | 要改 `Timeline`、`TimelineItemView`、`MessageBubble`、`AttachmentPreview` 多个签名与测试 | 不采用 |
| 全局 zustand store 存 opener | 少一层 Provider | 增加可变全局状态，测试隔离差 | 不采用 |
| 直接渲染 `<button>` | 不会误触导航 | 失去链接语义、复制链接与右键菜单行为变化 | 不采用 |

## 3. 目录与文件变更

```text
新增：
apps/web/src/features/files/fileLinks.ts
apps/web/src/features/files/fileLinks.test.ts
apps/web/src/features/files/FileLinkProvider.tsx
e2e-auth/file-links.spec.ts
specs/133-answer-file-links/*

修改：
apps/web/src/features/chat/MarkdownText.tsx
apps/web/src/features/chat/MarkdownText.test.tsx
apps/web/src/features/chat/AttachmentPreview.tsx
apps/web/src/app/AppShell.tsx
scripts/e2e-server.ts
specs/ROADMAP.md
specs/README.md
STATUS.md

删除：无
```

## 4. 实施步骤

1. 先写失败测试：`fileLinks.test.ts` 的正反例；`MarkdownText.test.tsx` 的点击 / 外部链接 / 无 Provider 用例。
2. 实现 `parseFileHref` 与 `fileLinkError`，跑解析用例转绿。
3. 实现 `FileLinkProvider`，改 `MarkdownText`、`AttachmentPreview`、`AppShell` 接线，跑组件用例转绿。
4. 加 `scripts/e2e-server.ts` 的 `file link` 假分支与 `e2e-auth/file-links.spec.ts`。
5. 跑针对性检查、`pnpm check`、`pnpm build` 与 auth E2E。
6. 回填 `tasks.md` 验收记录、`ROADMAP.md`、`specs/README.md`、`STATUS.md`。

## 5. 数据与迁移

- schema：无。
- 兼容：无持久化结构变化；`windowStore` 布局格式不变。
- 回滚：移除 `FileLinkProvider` 包装即可恢复旧的 `_blank` 行为。

## 6. 回滚策略

纯前端渲染分支，无数据写入。异常时可单独回退 `MarkdownText` 的 `a` 渲染与 `AppShell` 接线，不影响文件接口与窗口存储。

## 7. 验证命令

```bash
pnpm --filter @larness/web test:file src/features/files/fileLinks.test.ts
pnpm --filter @larness/web test:file src/features/chat/MarkdownText.test.tsx
pnpm --filter @larness/web exec biome check src/features/files src/features/chat/MarkdownText.tsx src/app/AppShell.tsx
pnpm --filter @larness/web typecheck
pnpm check
pnpm build
pnpm test:e2e
pnpm test:e2e:auth -- file-links.spec.ts
```

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 相对网页链接被误判为文件 | 点击后 Toast「不存在」而非导航 | 只认根相对路径；危险协议 / 越界全部拒绝；失败提示明确 |
| 点击时页面导航导致 e2e 不稳定 | 新标签页 / URL 变化 | 文件链接强制 `preventDefault`；E2E 断言 URL 与页数不变 |
| Context 未接线时行为回退 | 链接仍开新标签页 | `MarkdownText` 无 Provider 时保持旧行为，组件用例覆盖 |
| 路径编码 / 行号解析错误 | 打不开或打开错误文件 | 解析器表驱动正反例；不猜项目外路径 |

## 9. 未决事项

- 行号跳转与项目外绝对路径按 spec 第 13 节留待后续切片。
