# 任务：侧栏底部显示服务端主机身份

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| HL-1 | 服务端主机信息与只读接口 | — | `done` |
| HL-2 | Web 格式化与侧栏渲染 | HL-1 | `done` |
| HL-3 | 契约、文档与状态回填 | HL-2 | `done` |

## 任务卡

### HL-1 服务端主机信息与只读接口

- 状态：`done`
- 依赖：无
- 目标：新增 `GET /api/system/host`，返回清洗后的主机名、平台、架构，仅已认证可读。
- 交付物：
  - `apps/server/src/modules/system/host.ts`：`normalizeHostname()`、`serverHostInfo()`，依赖可注入。
  - `apps/server/src/api/system.ts`：注册 `/api/system/host`，`SystemApiDeps` 增加可选 `host` 注入。
  - `apps/server/test/system/host.test.ts`、`apps/server/test/api/system.test.ts` 增补。
- 验收：未认证 401；已认证返回三字段；空 / 控制字符 / 超长主机名按 R-2 处理。
- 涉及路径：`apps/server/src/modules/system/host.ts`、`apps/server/src/api/system.ts`、`apps/server/test/**`。

### HL-2 Web 格式化与侧栏渲染

- 状态：`done`
- 依赖：HL-1
- 目标：把侧栏底部的写死身份块换成真实主机信息。
- 交付物：
  - `apps/web/src/lib/systemApi.ts`：`ServerHostData` + `fetchServerHost()`。
  - `apps/web/src/lib/serverHost.ts`：美化、首字母、平台标签、占位；附单测。
  - `apps/web/src/lib/useServerHost.ts`：只读查询 hook（Mock 时用固定示例）。
  - `apps/web/src/mocks/fixtures.ts`：`serverHost` 示例数据。
  - `ProjectSidebar.tsx`：删除 `bulv`、`本机操作者`、常亮绿点，渲染主机名 / 平台 / 首字母。
- 验收：组件用例覆盖 A1 / A2 / 超长截断；无 `bulv`、`本机操作者` 与假在线绿点。
- 涉及路径：`apps/web/src/lib/**`、`apps/web/src/mocks/fixtures.ts`、`apps/web/src/components/layout/ProjectSidebar.tsx`、`ProjectSidebar.test.tsx`。

### HL-3 契约、文档与状态回填

- 状态：`done`
- 依赖：HL-2
- 目标：同步契约与状态，跑门禁。
- 交付物：
  - `docs/contracts/rest-api.md` 增补 `/api/system/host`。
  - `docs/architecture/security.md` 记录主机名只对已认证返回。
  - `specs/ROADMAP.md`、`STATUS.md` 回填。
- 验收：`pnpm check`、`pnpm build` 通过。
- 涉及路径：`docs/**`、`specs/ROADMAP.md`、`STATUS.md`。

## 验收记录

- 红：`apps/server/test/system/host.test.ts` 因模块不存在导入失败、`test/api/system.test.ts` 新用例 `404`；`ProjectSidebar.test.tsx` 新增 3 项因缺少 `server-host-name` / `server-host-platform` / `server-host-avatar` 失败（12 passed / 3 failed）；`serverHost.test.ts` 因模块不存在失败。
- 绿：`host.test.ts` 6/6、`api/system.test.ts` 2/2、`serverHost.test.ts` 6/6、`ProjectSidebar.test.tsx` 15/15。
- 实现：`modules/system/host.ts`（控制字符过滤 + 空白压缩 + 64 字符上限 + `Larness` 回退 + 平台归一 + `arch` 兜底）、`api/system.ts` 增 `/api/system/host`（可选 `host` 注入）；Web 侧 `systemApi.fetchServerHost`、`serverHost.ts` 视图模型、`useServerHost` 一次查询（`staleTime: Infinity`、Mock 返回固定示例）、`ProjectSidebar` 渲染主机名 / 平台 / 首字母并删除 `bulv`、`本机操作者` 与常亮绿点。
- 门禁：`pnpm check` 退出码 0（biome 874 文件；web 67 文件 / 458 项；server 204 文件 / 1161 通过 / 15 跳过）；`pnpm build` 通过。
- 未跑：完整认证 E2E、`test:e2e:prod`、Demo E2E、Windows / Ubuntu；侧栏观感与真实主机名显示待实机确认。`/api/system/info` 的契约漂移记为 Q-117。

