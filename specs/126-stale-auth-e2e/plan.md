---
id: 126-stale-auth-e2e
title: 过期 auth E2E 修复
updated: 2026-12-02
---

# 126 计划

## 1. 夹具

`scripts/e2e-server.ts` 的 `startServer` 增加 `titleSummarizer: false`。该开关在 `bootstrap/start.ts` 已存在且注释即「E2E fixtures can disable the extra title-summary model call」，用它比让标题调用和 Turn 争同一个 FakeProvider 游标更确定：标题摘要是 fire-and-forget 且与 Turn 竞速，脚本步序在竞速下不可复现。

## 2. 断言重写

| 文件 | 改动 |
|---|---|
| `conversation.spec.ts` | 删除 Profile 切换（ADR-075：coding 含 `plan`），保留 `计划 · n/2`、重放、阅读位置、响应式断言 |
| `default-workspace.spec.ts` | 非仓库 → 无 `tablist`、无 Git 分段；保留空目录文案、折叠 / 展开与后续终端流程 |
| `files.spec.ts` | 非仓库 → 无 `tablist`；文件面板改用 `[data-file-tree-scroll]`（无仓库时没有 `tabpanel` 语义）；其余文件 / 图标 / 编辑器断言不动 |
| `git.spec.ts` | 失败提示改为断言固定层 `position: fixed` + `top: 56px` + alert 在其中，按钮位置不变；补一条仓库三个分段的断言，承接从非仓库用例撤掉的 tab 覆盖 |
| `m1.spec.ts` | `设置与模型` → `模型与凭据`（5 处）；资源栏按非仓库改写；附件草稿 / 已发送改为芯片，并在预览对话框里按真实字节校验 `naturalWidth` |

## 3. 顺序

1. 夹具开关 → 复跑 `commands.spec.ts` 单文件，确认审批链恢复。
2. 逐文件重写断言，先跑单文件再跑全量。
3. `test:e2e:auth` 21/21 → `test:e2e:prod` 21/21。
4. `pnpm check` / `pnpm build` 不回归。
5. 文档收口与提交（一个切片一个提交）。

## 4. 风险

- 关闭标题摘要会让 E2E 不再覆盖自动标题；该能力由 `apps/server/test/agent/titleSummarizer.test.ts` 覆盖，E2E 从无标题断言。
- 非仓库项目撤掉 Git 分段的断言后，`Git 暂不可用` 的 E2E 覆盖消失；已有 `gitChangesPanel.test.tsx` / `resourceTabs.test.tsx` 覆盖同一文案与面板状态，且 `git.spec.ts` 覆盖真实仓库路径。
