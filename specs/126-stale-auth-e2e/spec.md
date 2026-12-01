---
id: 126-stale-auth-e2e
title: 过期 auth E2E 修复
milestone: 发布后
status: accepted
depends_on: [088-document-attachments, 114-file-tree-scope-header, 115-file-tree-toolbar-tabs, 120-file-tree-scope-header, 121-agent-user-input]
owners: [human]
created: 2026-12-02
updated: 2026-12-02
---

# 126 过期 auth E2E 修复

> 状态：`accepted`（2026-12-02）。用户要求「先全部验收通过」后，8 项失败逐项取证：6 项是选择器过期，1 项是 `titleSummarizer` 与 Turn 共用 `ResolvedProvider` 的夹具缺陷，1 项是跨用例共享数据目录导致的会话分页串扰。未改产品行为。实现在 [tasks](tasks.md)，顺序与风险见 [plan](plan.md)。

## 1. 背景

`pnpm test:e2e:auth` 与 `pnpm test:e2e:prod` 长期停在 13/21，8 项失败在 STATUS 中以「过期断言（Q-096）」笼统登记。2026-12-02 复跑逐项取证后，失败原因分为三类：

| # | 用例 | 失败点 | 真实原因 |
|---|---|---|---|
| 1 | `commands.spec.ts:7` | 等 `批准执行` 5s 超时 | 标题摘要抢走脚本首步，指令工具调用根本没发生（夹具缺陷） |
| 2 | `conversation.spec.ts:6` | 等 `Agent Profile：Coding` | 该选择器已按 ADR-075 下线；coding 已含 `plan` 包 |
| 3 | `default-workspace.spec.ts:7` | `tablist` 期望 1 实测 0 | 114/115 后非 Git 仓库不再有分段行 |
| 4 | `files.spec.ts:17` | 同上，另加工具行宽度、遗留 `Git` 页签点击、坐标点击 | 同上 + 120 的铺满设计 + 脆弱的 `page.mouse.click` |
| 5 | `git.spec.ts:41` | `role=alert` 期望 `position: fixed` 实测 `static` | 提示改挂固定层 `[data-larness-toast-layer]`，alert 本体是流内元素 |
| 6 | `m1.spec.ts:119 / 176 / 234` | `设置与模型`、`img[fixture.png]`、`tab 文件`、`发送消息` 禁用、`单次输入：` | 入口改名、附件改标签芯片、非仓库无分段、088 改转录而非禁用发送、用量文案更新 |
| 7 | `conversation.spec.ts:121` | 计划步骤期望 `已停止`，实测 `已中断`；`另有 2 步未完成` 只在可访问名里 | 123/124 后的文案与结构 |
| 8 | `sidebar.spec.ts:64` | 等 `收起` 30s 超时 | 所有 auth 用例共用一个数据目录，前面用例在默认工作区留下的会话让「一页 5 条」的分页假设失效 |

`commands.spec.ts` 的取证链：`agent_events` 只有一条 `model.usage`（`durationMs:1`）与第二步文案，没有 `tool.requested` / `approval.requested`，`command_executions` 为空；服务端日志在同一次转向开始前打出 `title summary produced no usable text`。`titleSummarizer` 与 Turn 共用同一个 `ResolvedProvider`（`turnRunner.ts:1427`），FakeProvider 的脚本游标由此被标题调用消耗一步。

## 2. 目标

1. 让 `pnpm test:e2e:auth` 与 `pnpm test:e2e:prod` 21/21 通过。
2. 只修测试与夹具：不改产品行为、不改接口、不改数据库、不放宽断言。
3. 每处过期断言按当前 UI 重写为等价或更强的覆盖；确实随产品收敛而消失的能力，把覆盖迁到仍然存在的入口。

## 3. 非目标

- 不恢复 Agent Profile 选择器，不恢复非仓库项目的 Git 分段。
- 不把标题摘要改成同步或移除（产品行为不变），只让 E2E 夹具不再依赖它。
- 不新增 E2E 用例文件，不重构 `support.ts`。
- 不触碰 `test:e2e`（Mock）套件与 `test:e2e:prod` 的配置。

## 4. 验收场景

**S1 指令审批**

- Given `e2e-server.ts` 关闭标题摘要
- When 会话首轮请求 `run_command`
- Then 出现 `待处理审批` 与 `批准执行`，批准前 `command-effect` 不存在，命令只执行一次

**S2 计划工具**

- Given 默认 coding profile 已含 `plan` 包
- When 发送 `conversation plan`
- Then 无需切换 Profile 就出现 `计划 · n/2`，重载后仍在；取消后未完成步骤读 `已中断`

**S3 非仓库资源栏**

- Given 项目目录不是 Git 仓库
- When 打开会话
- Then 资源栏只有文件树（无 `tablist`、无 `更改` / `历史`），折叠 / 展开仍可用

**S4 Git 仓库资源栏**

- Given 项目目录是 Git 仓库
- When 打开会话
- Then 资源栏有 `文件` / `更改` / `历史` 三个 tab，点击可切换面板

**S5 失败提示**

- Given 某个动作返回 `RESOURCE_LOCKED`
- When 提示出现
- Then `[data-larness-toast-layer]` 为 `position: fixed`、`top: 56px`，alert 在其中，且触发按钮的位置不变

**S6 模型设置入口**

- When 点击 `模型与凭据`
- Then 打开 `模型与凭据` 对话框（增删 Key、默认模型、显示开关流程不变）

**S7 附件芯片**

- Given 输入框粘贴图片
- When 查看草稿与已发送消息
- Then 显示 `fixture.png` 标签芯片；重载后点击芯片可在 `附件预览` 中按真实字节解码（`naturalWidth = 1`）

**S8 会话分页隔离**

- Given 同一数据目录里已有其他用例留下的默认工作区会话
- When `sidebar.spec.ts` 创建 7 条会话
- Then 首页 5 条、展开后 7 条、收起后回到 5 条，断言不依赖前面用例的数量

## 5. 接口与数据变更

无。仅改 `scripts/e2e-server.ts` 的 `startServer` 选项（`titleSummarizer: false`，该开关已存在）与 `e2e-auth/*.spec.ts` 断言。

## 6. 安全与权限

- 不放宽任何断言：审批用例仍验证「批准前无副作用、只执行一次、输出脱敏、刷新后仍可核对」。
- 关闭标题摘要只影响 E2E 夹具进程，不改变生产默认值（`startServer` 缺省仍启用）。
- 不新增未鉴权接口，不新增依赖，不写入秘密。

## 7. 失败与边界

- 若关闭标题摘要后 `commands.spec.ts` 仍无审批，说明审批链另有缺陷，此时停止并把证据登记到 `docs/open-questions.md`，不得改用「跳过审批」的断言绕过。
- 附件预览在图片缺失时显示「无法加载原图」，`naturalWidth` 断言会失败——这是期望行为，不降级为只看芯片。
- 非仓库项目不再有 Git 分段；`Git 暂不可用` 文案仍由仓库内 Git 失败路径覆盖（`gitChangesPanel.test.tsx`、`resourceTabs.test.tsx`），E2E 不再重复。
- `sidebar.spec.ts` 归档其它用例遗留的默认工作区会话前，先断言归档后列表为空；若某条会话有活跃 Turn 会拒绝归档，此时在明确的前置断言处失败，而不是在 30s 后以 `收起` 超时误导。

## 8. 测试计划

| 层 | 覆盖 |
|---|---|
| E2E auth | S1–S8（`test:e2e:auth`，21 项） |
| E2E prod | 同一套件对真实 Server + 构建产物复跑（`test:e2e:prod`，21 项） |
| 单元 | 不新增；`ProjectResourceSidebar.test.tsx`、`AttachmentStrip.test.tsx`、`Timeline.test.tsx` 等继续跑在 `pnpm check` |
| 门禁 | `pnpm check`、`pnpm build` |
