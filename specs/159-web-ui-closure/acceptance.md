# 159 验收记录

**实施中，尚未最终验收。** [规格](spec.md) · [任务卡](tasks.md) · [精简标准](../../docs/architecture/web-ui-migration.md#阶段-6-精简验收)

阶段 4、5 的[集成记录](../157-web-resources/acceptance.md#9-阶段-4-与-5-集成验收)仅作对照，代码基线 `f34a1b9d`。本阶段实施基线 `ac7c2dd0`（分支 `task/159-web-ui-closure`）。本阶段按任务增量填写，最终汇总一次。

| 验收范围 | 对应任务 | 结果与证据 |
|---|---|---|
| A1–A3 偏好、恢复与隔离 | WCL-1、2 | 进行中：WCL-1 通过（见下） |
| A7 移除项、保留理由及样式兼容 | WCL-2～4 | 未执行 |
| A4–A6 跨模块、生命周期与权限 | WCL-5 | 未执行 |
| A8 Git 可回退性、旧偏好兼容与最终集成 | WCL-6 | 未执行 |

## 执行记录

### WCL-1 偏好升级与恢复（2026-12-23）

- 测试先行补充并复现两处真实兼容问题：
  1. `navigationStore` 刷新时对 `larness.nav.v1` 中损坏字段（非字符串 sessionId、非法宽度/布尔值、损坏 draftSession/展开目录）原样合并，后续 reconciliation 可能抛错或保留坏值。修复为在 `merge` 中只接受合法字段，坏值回落当前默认，合法旧字段（`resourceCollapsed`、`resourceWidth` 等）保持可读写。
  2. `migrateWindowLayout` 遇到非数组 `windows`、空窗口项或非数组 `tabs` 时抛异常或原样返回坏结构。修复为安全回落空布局，并过滤缺失字段/未知 kind 的 tab，同时校验 `focusedId`、`zCounter` 与 `lastFilters`；有效跨项目拆分、Git 修订身份、Demo/传输/失效目标过滤保持原语义。
- 新增覆盖：resourceLayoutStore 越界宽度与边界、旧侧栏宽度不继承、旧记录损坏回落、刷新 rehydrate、旧键首升级写入隔离与跨断点 clamp；navigationStore 刷新恢复与旧键字段保留、损坏字段回落、坏 JSON 不抛错；windowLayout 跨项目同路径文件/不同 Git 修订隔离与部分失效目标、损坏窗口记录清洗、v5 持久化恢复与重复打开去重。
- 验证：
  - `pnpm --filter @larness/web test:file src/stores/resourceLayoutStore.test.ts src/stores/windowLayout.test.ts src/stores/navigationStore.test.ts` → 3 文件 30 项通过（修复前 2 项失败）。
  - `pnpm --filter @larness/web test:file src/components/resource/ResourceWorkspace.test.tsx src/components/resource/ResourceFilesPanel.test.tsx src/components/resource/ResourceTerminalPanel.test.tsx src/stores/resourceWorkspaceStore.test.ts src/features/files/files.test.ts` → 5 文件 28 项通过。
  - `LARNESS_E2E_PORT=3760 LARNESS_E2E_PREVIEW_PORT=3761 pnpm exec playwright test -c playwright.auth.config.ts e2e-auth/phase4-resources.spec.ts -g "phase 4 desktop workspace persists layout|phase 4 isolates project scopes"` → 2/2 通过。
  - `pnpm --filter @larness/web typecheck` 通过。

收口时补充提交与环境、实际命令和结果、抽查目录或免图理由、敏感信息检查、首轮失败与复跑、未测范围和人类结论。真实 iOS Safari、Android Chrome、软键盘、系统返回、安全区、读屏和真实缩放留发布前补验。
