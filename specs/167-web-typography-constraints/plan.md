# 167 实施计划

1. 在 `designTokens.test.ts` 增加新 token、移动覆盖与卡片选择器绑定断言，先确认失败。
2. 在 `compact-scale.spec.ts` 增加审批卡片计算字号断言，先确认失败。
3. 扩展 `design-tokens.css` 角色 token 与移动覆盖，保持 `ds-type-*` utility 输出不变。
4. 用 token 替换 `workspace-v321.css` 卡片与工作区越级字号，收紧待回答/审批卡片层级；同步 `resource-v321.css` 越级标题与 `SessionUsageLine`。
5. 运行定向 Vitest、Mock E2E、`pnpm check`、`pnpm build`；记录验收与未验证项。
