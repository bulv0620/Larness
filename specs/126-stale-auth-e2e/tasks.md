---
id: 126-stale-auth-e2e
title: 过期 auth E2E 修复
status: done
created: 2026-12-02
updated: 2026-12-02
---

# 126 任务

- 状态：`done`（2026-12-02）
- 分支：`task/126-stale-auth-e2e`

## 126-1 夹具：标题摘要不再消耗脚本

- [x] `scripts/e2e-server.ts` 传 `titleSummarizer: false`
- [x] `commands.spec.ts` 复跑：出现 `待处理审批`，批准后命令只执行一次

## 126-2 断言重写

- [x] `conversation.spec.ts`：删除 Agent Profile 切换；`已停止` → `已中断`；`另有 2 步未完成` 改断言可访问名
- [x] `default-workspace.spec.ts`：非仓库资源栏无分段
- [x] `files.spec.ts`：非仓库资源栏 + `[data-file-tree-scroll]` + 工具行 `> 90%` + 去掉遗留 `Git` 点击 + 目录按钮改 locator 点击
- [x] `git.spec.ts`：固定提示层 + 仓库三段覆盖
- [x] `m1.spec.ts`：`模型与凭据` ×5、资源栏、附件芯片 + 预览、发送不再因纯文本模型禁用、`本轮请求输入：`
- [x] `sidebar.spec.ts`：先归档遗留默认工作区会话并断言为空

## 126-3 门禁

- [x] `pnpm test:e2e:auth` 21/21
- [x] `pnpm test:e2e:prod` 21/21
- [x] `pnpm check`、`pnpm build`

## 126-4 收口

- [x] `STATUS.md`、`specs/ROADMAP.md`、`specs/README.md`
- [x] `docs/open-questions.md` Q-096 / Q-108 → 已解决
- [x] 提交

## 验收记录（2026-12-02）

macOS arm64。

- `pnpm test:e2e:auth`：**21 passed (3.0m)**，端口 3310 / 5273 / 3311（本机 3210 实例未停）。
- `pnpm test:e2e:prod`：**21 passed (2.6m)**，真实 Server + 已构建 Web。
- `pnpm check` 退出码 0：biome 857 文件；typecheck 6 包；server 202 文件 / 1138 通过 / 15 跳过；web 63 文件 / 401 项。
- `pnpm build` 通过（server 5 入口 22 产物 + web）。
- 修复前后对比：21 项里 13 通过 → 21 通过；套件时长 6.2m → 3.0m（原有 2 处 30s/120s 的点击超时消失）。
- 逐项根因与断言映射见 [spec §1](spec.md#1-背景)。
- 未验证范围：未在 Windows / Ubuntu 复跑这两个套件；未做视觉比对（断言仍是结构、几何与可访问名级别）。
- 备注：`preview gateway unavailable`（3211 被占用）在 prod 运行里出现但与本切片无关，相关预览用例均通过。
