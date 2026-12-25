# 167 字号规范收口验收

基准 `7b21060a`，2026-12-25，macOS arm64，Node v24.22.2，pnpm 10.34.9，Playwright 1.65.0 Chromium。

先运行定向 Vitest（`src/app/designTokens.test.ts`、`src/app/typographyConstraints.test.ts`）与 Mock `compact-scale` 新增「keeps pending approval card typography」：改前 6 项失败（新 token 缺失、卡片仍为硬编码 17.5/15/12.5px）与 E2E 收到 17.5px；再实施并通过。

| 场景 | 改后结果 |
|---|---|
| 待回答问题卡片（1024×768 真实 Auth P1-02） | 卡片正文 13px；标题 15px/22px；选项 14px/20px；选项提示 12px/18px；短视口标题保持 15px/22px |
| 待审批卡片（1440×900 Mock compact-scale） | 卡片正文 13px；标题 15px/22px；kicker 12px/18px；命令 12px/19px；事实 13px/20px；meta 与详情 12px/18px |
| 移动端 token | `--ds-type-list/body/input/caption/group-label` 在 ≤899px 覆盖为 16/15/16/13/13px，与 `.ds-type-*` utility 一致；待回答「其他」输入 16px/22px |
| 会话工作区 | 聊天正文、标题、代码块、计划/执行记录/结算卡片、上下文菜单、状态与抽屉/顶栏文本均改用共享 token；原有 15.5/16.5/17.5/19px 等孤立值移除 |
| 资源区 | 传输/服务/Diff 次级标题回到 14/20（桌面）与 15/22（移动）；服务身份标题 18/24；移动页签、预览、服务、Git 与输入字号改用共享 role |
| 未使用用量行 | `SessionUsageLine` 由 11px 旧排版改为 `ds-type-caption`（12/13px） |

验证记录：

- 定向 Vitest：`designTokens.test.ts` + `typographyConstraints.test.ts` 10/10；`PendingQuestion/PendingApproval/PendingDecisionExpiry/PendingSyncUi` 19/19。
- Mock E2E 全量 `pnpm test:e2e --workers=1`：56/57；唯一失败为既有 `compact-scale` 断言会话顶栏 44px 而基线代码为 52px（已记录于 165 验收，与本次无关）。新增审批卡片断言通过；`message-stream` 3/3、`conversation-theme` 3/3、`file-tabs` 3/3、`new-chat` 6/6。
- 真实 Auth 定向 `phase3-corrective` P1-02（隔离端口 3260/3261）1/1，新增待回答问题卡片计算字号断言通过；未运行完整 Auth/Prod E2E。
- `pnpm check`：`check:artifacts`、Biome、typecheck 通过；Web 159 文件 / 1135 项通过；Agent 80 通过 + 1 跳过；Server 1385 通过 + 15 跳过、1 项既有 `m2-poc` native watcher 超时；隔离复跑 `test/resources/m2-poc.test.ts` 5/5 通过。
- `pnpm build` 通过。

未验证：Windows / Ubuntu、真机移动端、完整 Auth/Prod E2E 与浏览器视觉截图对照不在本次范围。
