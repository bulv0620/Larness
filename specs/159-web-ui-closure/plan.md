# 159 实施计划

[规格](spec.md) · [任务卡](tasks.md) · [验收](acceptance.md)

## 1. 消费者初查

以下为 `f34a1b9d` 上的初查线索。实施时按当前提交复核生产、Mock、测试、脚本、动态类名、包导出与构建配置。历史文档中的引用只说明来源。候选清单不是删除授权。

| 范围 | 当前证据与处理 |
|---|---|
| `apps/web/src/components/` | `layout/CollapsibleSidebar` 初查只见自身与测试，`common/EmptyState`、`InlineCode`、`sections/TerminalsPanel` 待查别名与间接引用。核对现役折叠、焦点、终端入口及等价测试后再决定。旧 TopBar 未见现役文件 |
| 仍在使用 | `AppShell` 使用 `SidebarResizeHandle`，`ResourceGitPanel` 使用 `GitChangesPanel`，后者引用 `StatusDot`。保留这些路径和 `WindowTabs` |
| `apps/web/src/styles/` | `global.css` 同时导入 `tokens.css` 与 `design-tokens.css`。查 `.glass`、`.pop-shadow` 与关联变量。窗口 Tab 滚动、文件树工具栏、时间线动效仍有使用方。检查 CSS 变量、Tailwind 映射、暗色、Portal、减少动态效果及 JS 读取 |
| `packages/ui/src/` | Button、Dialog、Tabs、Toast 等存在默认 legacy 分支。逐项核对省略 appearance 的调用、封装和转发。按[阶段 1 映射](../154-web-design-system-auth/token-mapping.md)检查等价性。只有等价迁移并验证后才能移除旧别名，禁止全局替换默认值 |
| 依赖 | `apps/web/package.json` 仍声明 `react-rnd`，初查未见运行时导入。核对工作区、构建脚本、间接依赖和锁文件后再移除无用直接声明。避免无关版本漂移 |
| 偏好 | `windowStore.ts` 仍导入 `minimizeWindow`、`windowGeometry`，保留迁移、恢复和测试所需字段。仅当调用链与持久化均不依赖时才清理内部实现 |

## 2. 实施顺序与取舍

按任务卡串行推进。先用既有测试和新增缺口用例锁定行为，再清理组件与样式，最后处理依赖。查不到静态引用时还要排除动态加载、组合类名和间接导出。存在不确定性时保留并注明消费者，不为追求删除数量调整交互。移除旧实现前把仍有效的断言落到现役入口，禁止以删除测试消除失败。

存储夹具覆盖空值、仅旧键、新旧同时存在、损坏新键、超界尺寸及旧窗口格式。分别验证冷启动和刷新，比较资源布局操作前后的旧键。保留现有迁移对无效 Git 目标、Demo、传输及跨项目窗口的过滤与拆分。临时文件和浏览器上下文独立，禁止读写用户真实偏好。

## 3. 验证与回退

按改动选用以下命令。测试先行，修复需先复现，纯清理先建立行为基线。每次提交前运行 `pnpm check`，最终暂存后运行 `pnpm check:artifacts` 与 `git diff --cached --check` 并审阅差异。

```bash
pnpm --filter @larness/web test:file src/stores/resourceLayoutStore.test.ts src/stores/windowLayout.test.ts src/stores/navigationStore.test.ts
pnpm --filter @larness/web test:file src/features/management/WorkspaceContinuity.test.tsx src/components/resource/ResourceWorkspace.test.tsx
pnpm --filter @larness/web why react-rnd
pnpm build
pnpm test:e2e --workers=1
pnpm test:e2e:auth
pnpm test:e2e:prod
```

最终代码跑一次完整构建和三套 E2E，Auth、Prod 串行使用独立临时数据，避免共用 IPC 路径。开发期间只补受影响流程。失败保留首轮记录，先用对应套件的 `--last-failed` 复跑。前序偶发见[集成验收](../157-web-resources/acceptance.md#9-阶段-4-与-5-集成验收)。共享路由、布局、生命周期改动后重新验证相关套件。

视觉按[精简标准](../../docs/architecture/web-ui-migration.md#阶段-6-精简验收)。以 `pnpm test:e2e:prod phase4-resources.spec.ts jobs.spec.ts service-ops.spec.ts` 中的隔离夹具复现 A4，优先在最终回归中取图。桌面 1440×900 浅色查看文件分栏，手机 390×844 深色查看运维与返回后的文件。可见变化共 2–4 张，无可见变化可免图。只对风险点补测，断点、热区和溢出优先用断言。检查脱敏，产物放 `.artifacts/visual/159/`，日志放 `.artifacts/reports/159/`。不覆盖旧基线。

WCL-1 开始前记录实施基线 SHA。WCL-6 对已提交的实施差异执行只读检查，BASE 为该 SHA。复用 WCL-1 的 A1–A2 结果，偏好相关代码变更后重测。无需创建回退副本、实际撤销提交或运行旧版。

```bash
git merge-base --is-ancestor "$BASE" HEAD
git diff --binary "$BASE" HEAD | git apply --reverse --check --cached
```

记录基线、检查目标 SHA 和结果。预检失败先检查索引与实施范围，不得强制回退。若发生越权、命令误发、跨项目串读、丢稿或隐藏杀进程，停止交付并回退对应前端改动，不回滚服务端任务或重放请求。
