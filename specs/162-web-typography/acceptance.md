# TY-1 排版验收

基准 `774b7856`，2026-12-25，macOS arm64，Node 24.22.2，Playwright Chromium，Mock 数据。

先运行 `pnpm --filter @larness/web test:file src/components/ui/EmptyState.test.tsx` 与 `pnpm exec playwright test compact-scale` 的桌面尺寸用例。改前空态图标与文字不符，树和菜单均测得 36px。

| 场景 | 实测结果 |
|---|---|
| 1440×900 设置首页与管理侧栏 | 14px 文字、40px 行，选中项以字重和品牌色标识，外观详情普通行 36px |
| 同尺寸打开「实现 Agent 工具调用审批」的文件页 | 目录与文件 13px、28px 行，目录字重 500。浅深两色的「从文件树打开文件」均为 14px/20px 常规字重，颜色分别为 #646972、#a3a8b2 |
| 390×844 工作空间文件页 | 手机文件行 15px、52px，保留文件类型和展开入口 |

截图见本地 `.artifacts/visual/162/` 的 settings、files、dark、phone PNG，检查日志在 `.artifacts/reports/162/`。未复跑 Auth、Prod E2E 或真机测试。

`pnpm build` 通过。Mock 首轮 4 workers 时 320px 聊天气泡边界断言失败（48/49），未修改该测试和聊天逻辑。补充占位和手机文件行断言后，`LARNESS_E2E_WEB_PORT=5294 pnpm exec playwright test --workers=2` 完整复跑 49/49 通过。首次失败原因未确认。

`pnpm check` 通过，Web 1110、Agent 80、Server 1384 项通过，沿用套件原有的 16 项跳过。新增的两处浏览器断言另外通过 Biome CI 及上述 Mock 复跑。
