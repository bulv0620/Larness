# 任务：成果文件卡使用 Material 类型图标

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。本切片无独立 plan：改动集中在 `ResultCard` 的图标槽与 `FileResultCard` 的接入。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| AF-1 | 成果文件卡的先行用例、Material 图标接入与门禁 | — | `done` |

## 任务卡

### AF-1 成果文件卡的先行用例、Material 图标接入与门禁

- 状态：`done`
- 依赖：无
- 目标：「本次成果」与工具卡的文件入口按路径显示 Material 类型图标；预览 / 终端结果卡保持原样。
- 交付物：
  - `apps/web/src/features/files/FileResultCard.test.tsx`
  - `apps/web/src/features/chat/ResultCard.tsx`
  - `apps/web/src/features/files/FileResultCard.tsx`
  - `apps/web/src/features/services/PreviewResultCard.tsx`
  - `apps/web/src/features/terminals/TerminalOpenButton.tsx`
  - `apps/web/src/features/chat/AttachmentStrip.test.tsx`
  - `specs/149-artifact-file-icons/*`
  - `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`
- 验收：spec A1～A4 与完成定义。
- 测试：`pnpm --filter @larness/web test:file src/features/files/FileResultCard.test.tsx`、`pnpm --filter @larness/web test:file src/features/chat/AttachmentStrip.test.tsx`、`pnpm --filter @larness/web typecheck`、`pnpm exec biome check` 定向文件、`pnpm check`、`pnpm build`。
- 涉及路径：上述文件。

## 验收记录

- 红：先给 `FileResultCard.test.tsx` 增加两条用例——成果文件卡必须渲染 `span[style*='--file-icon']` 且没有 `svg.lucide-file-text`；`.md` 与 `.ts` 两张卡的内联 `--file-icon` 不同。实现前运行 `pnpm --filter @larness/web test:file src/features/files/FileResultCard.test.tsx`：2 项失败（卡片只渲染 lucide `file-text`，找不到 `--file-icon`），既有 2 项通过。
- 绿：同命令 4/4 通过；`pnpm --filter @larness/web test:file src/features/chat/AttachmentStrip.test.tsx` 9/9 通过（共享 chip 形状用例未回归）；`pnpm --filter @larness/web typecheck`、定向 `biome check` 6 文件通过。
- 门禁：`pnpm check` 退出码 0（biome 890 文件；typecheck 6 包；web 70 文件 / 522 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）；`pnpm build` 通过。
- 过程记录：一次把 `pnpm build` 与 web 全量测试并行执行，web 套件退出 1，但 `tail` 截断后没有留下具体失败用例；随后单独复跑 web 全量 70 文件 / 522 项全绿，顺序执行的 `pnpm check` 也为 0。门禁结果以后者为准。
- 未跑：E2E、auth / prod E2E、Windows / Ubuntu；浅色 / 深色主题下彩色 Material 图标与 chip 的实际观感待用户实机确认。
- 设计取舍：`ResultCard` 不再依赖 `LucideIcon` 类型，`icon` 改为 `ReactNode` 并由卡片统一包 `text-accent` 图标槽；文件卡传 `FileTypeIcon`，预览 / 终端卡传既有 lucide 图标元素，避免出现两套图标 prop。
