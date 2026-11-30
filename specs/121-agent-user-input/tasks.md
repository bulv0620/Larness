# 121 实施任务与验收记录

> 规格见 [spec](spec.md)，决策见 [ADR-078](../../docs/adr/ADR-078-user-input-separation.md)。状态：`done`（2026-11-30 人类验收通过，代码已推送）。

## 任务

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| 121-1 | 数据与协议：`input_requests`、共享 schema、事件、REST、错误码、启动对账与清理 | — | `done` |
| 121-2 | 工具与执行层：`ask_user`、`repairArgs`、秘密模式、`ToolContext.askUser`、`WAITING_INPUT`、TurnRunner 等待 / 取消 / 超时、Profile 与 scheduled 排除 | 121-1 | `done` |
| 121-3 | Web：事件 reducer、`pendingInputRequests`、`PendingQuestion`、时间线已回答卡片、store 与 API、顶层通知、`TurnPhase` | 121-1/2 | `done` |
| 121-4 | 契约与验证：`rest-api` / `ws-events` / `data-model` / `security` / 051 / ADR、单测与集成、`pnpm check` / `pnpm build` | 121-3 | `done` |

## 实现记录

- 迁移 `0039_user_input_requests`；表 `input_requests`，索引 `(turn_id,status)`、`(session_id,status)`、`expires_at`。
- 服务层 `inputService`：创建（事务内写 `input.requested` + `turn.status=WAITING_INPUT`）、GET 惰性过期、回答 / 跳过、幂等与冲突、批量过期 / 取消、答案校验与归一化。
- REST：`GET/POST /api/input-requests/:id`；事件在写库后广播；`InputRequestError.eventRows` 保证惰性过期事件也能广播。
- 工具：`createAskUserTool`（L0、无项目锁、无 prefetch），`interaction` pack；`PROMPT_VERSION=121-1`；scheduled 会话在上下文与执行层双重排除。
- TurnRunner：`WAITING_INPUT` 等待复用 100 ms 轮询与 Turn deadline；回答后回 `RUNNING` 并作为工具结果继续；停止 / 关闭 / 终态统一取消 pending；重启先把 pending 置 `expired`，再由 `repairInterruptedTurns` 标 `INTERRUPTED`。
- Web：`input.requested/resolved` 驱动 `QuestionItem`；顶部浮动 `PendingQuestion` 支持单选 / 多选 / 其他 / 跳过二次确认 / 计时 / 数字键与 Cmd+Enter；多问题一次一步，`下一个` / `上一个` 逐步作答，最后一步才出现 `提交`；已结算记录在时间线渲染为与计划同款的 `问答` 填充卡片（头部「问答」+ `2/2` + 状态，每题问 / 答两行，内容始终可见），不再是一行折叠控件；待答也出现在顶部通知。
- 未做：审批与问答共用外壳（分别渲染）；窄屏底部 sheet（卡片已限高可滚动）；MCP elicitation / 通用 form；E2E Mock Provider 用例未新增。以上按 spec 非目标或待后续处理。

## 验证

- `pnpm check` 退出码 0（2026-11-30）：biome 849 文件；typecheck 6 个 workspace 包全部通过；server 198 文件 / 1097 通过 / 15 跳过；web 63 文件 / 397 通过。
- `pnpm build` 通过：server tsdown 五入口（`index` / `tui` / `cli` / `status` / `doctor`）与 web Vite 生产构建；仅既有 chunk >500 kB 警告。
- `pnpm test:e2e` 26/26 通过（Demo / 新会话 / 联网开关既有 Mock 用例；未新增 `ask_user` 专用 E2E）。
- 新增用例：
  - server `test/agent/inputRequests.test.ts` 5 项（创建 / 回答幂等与冲突 / 跳过与过期 / 批量过期取消 / 答案校验）；
  - server `test/agent/askUser.test.ts` 6 项（Turn 内继续、跳过继续、autonomous 仍提问且无 approval、scheduled 拒绝、别名与 schema、秘密拦截）；
  - server `test/api/input-requests.test.ts` 2 项（GET/POST、幂等、冲突、401/404、跳过与非法答案）；
  - `toolContract` / `profiles` / `contextAssembler` 覆盖 `ask_user` 注册、正反例、interaction pack 与 scheduled 排除；
  - web `PendingQuestion.test.tsx` 6 项（逐步作答与末步提交、返回保留答案、标签跳转 + 多选 + 其他、单选替换、跳过二次确认、数字键 + Cmd+Enter 前进 / 提交）、`TimelineItemView.test.tsx` 4 项（问答卡片 Q/A、跳过 / 未回答、超时、pending 不重复渲染）与 `eventReducer` 2 项（requested→answered、Turn 终态收起）；
  - 迁移、cleanup、startup、status、IPC 等版本断言同步到 schemaVersion 39。
- **未运行 / 未交付**：
  - 未新增 Playwright Mock Provider 的 `ask_user` E2E；卡片出现 → 回答 → 继续仅由组件与 TurnRunner 集成用例覆盖。
  - 未做窄屏底部 sheet、审批与问答共用 `PendingInteraction` 外壳（当前分别渲染）、像素级视觉比对与 reduced-motion 手动检查。
  - 未做真实 Provider 的 `ask_user` 端到端调用（本环境无凭据）。

## 验收记录

- **2026-11-30 人类验收通过**，要求「提交推送代码」。验收范围是 `ask_user` + `input_requests` + `WAITING_INPUT` 与 Web 问答 UI（浮动卡片、逐步作答、时间线 `问答` 填充卡片）。
- 验收期间按用户反馈产生的两处调整（均只改前端渲染，无接口 / 数据库 / 迁移变更）：
  1. 多问题改为 `下一个` / `上一个` 逐步作答，最后一步才出现 `提交`（`b85eb27`）；
  2. 时间线已结算记录从一行折叠控件改为与计划同款的 `问答` 填充卡片，内容常显（`bba71f0`）。
- 未改变 spec 第 13 节已确认的边界；未验证项维持上文「未运行 / 未交付」，不在本次验收范围内。

