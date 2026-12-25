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

## TY-2 设置页列表行高回调（2026-12-25）

基准 `51c97df0`，Windows，Playwright Chromium（Mock 数据），Vitest，Biome。

用户原话：「设置页列表高度还是太窄了，能不能稍微恢复到8阶段修改前的样子」。改前桌面设置首页/管理侧栏 40px、外观选项 36px、模型连接/记忆/搜索双行 56px（搜索桌面 48px）、详情操作行 36px。

| 场景 | 改后结果 |
|---|---|
| 1440×900 设置首页与管理侧栏 | 首页列表单行 48px（阶段 8 前 54、TY-1 40），管理侧栏 44px（恢复阶段 8 前），14px 文字与 26px 图标容器不变 |
| 同尺寸外观详情、连接详情、记忆设置 | 外观选项 48px、连接操作单行 48px、记忆开关行 48px（阶段 8 前 54，TY-1 36） |
| 同尺寸模型连接、记忆列表、联网搜索连接 | 双行列表 64px（阶段 8 前 68，TY-1 56；联网搜索由 48 恢复为与手机一致的 64） |
| 首页「添加连接」行 | 桌面 48px（TY-1 36，阶段 8 前 54） |
| 390×844 设置首页 | 保持单行 54px、双行 68px、≥44px 触控，文字层级不变 |
| 当前登录、关于 | 信息详情行保持 36px（未在本次列表范围内改动） |

验证：改测试后 `pnpm exec playwright test e2e/compact-scale.spec.ts --grep "shared type scale"` 先以 `Expected 48 / Received 40` 失败；调整后 `pnpm exec playwright test e2e/compact-scale.spec.ts --workers=1` 4/4 通过。定向 Vitest（AppearancePage、ModelsPage、ModelConnectionActions、WebSearchPage、ManagementPage）5 文件 44/44 通过；`pnpm --filter @larness/web typecheck` 通过；改动文件 `pnpm exec biome check` 8 文件通过。未运行完整 `pnpm check`、`pnpm build`、Auth/Prod E2E 与真机目视（STATUS 已记录既有 Web MemoryPage 失败与 Windows 环境性 server 失败）。
