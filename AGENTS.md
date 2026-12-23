# AGENTS.md — 编码 Agent 操作手册

本文件对在本仓库工作的所有 AI 编码 Agent 生效。开始任何实现前，先完整阅读本文件。

## 0. 一句话

按 `specs/ROADMAP.md` 的任务顺序，一次只实现一个已就绪任务；先写测试，再实现，跑通验收，更新状态，提交。

## 1. 每次会话的必读顺序

1. `CONSTITUTION.md` — 不可协商条款；
2. `STATUS.md` — 当前阶段、进行中任务、阻塞项；
3. [规格与工程入口](specs/README.md) → [路线图](specs/ROADMAP.md) — 切片导航、任务依赖与门禁；
4. 当前任务的 `spec.md` → `plan.md` → `tasks.md`；
5. 相关契约：`docs/contracts/*`、`docs/architecture/security.md`；
6. 需要背景时再读 `larness.md` 对应章节（不要从头读到尾）。

## 2. 当前阶段

- **S0、M0（macOS 范围）、M1、M2、M3 均已验收**。G2 与 G3 于 2026-11-05 通过，G3 后的 M3-7～M3-11 于 2026-11-06 通过验收。
- 验收范围见 `specs/030-dev-resources/closure.md` 和 `specs/040-services-preview/closure.md`。
- **阶段边界（ADR-042）**：M3只做开发服务/隔离预览，PM2持久运行/发布全部M4；完全自主覆盖所有已授权Agent业务动作（含部署），无人工审批/确认停等，按 ADR-050 复用任务步骤计划、命令鉴权、项目锁和审计。
- **M4 与 G4 已于 2026-11-07 通过人类验收**，含 M4-R0～R4。普通项目会话按 ADR-050 使用 PM2 命令，运维界面按 ADR-051/052 提供人工控制与登记日志读取。**M5 已按 macOS 当前范围验收，G5 于 2026-11-08 条件通过**。发布后跟踪见 [遗留问题](docs/open-questions.md)。
- **M6 已收口**（070 HX、071 TR，2026-11-12；HX-12b 2026-11-18 废弃）。M6 之后的 072–111 均为发布后单点切片，按「真实使用问题驱动、一次一个切片」推进；基准阶段已于 2026-11-27 收口，不再新增合成 benchmark 切片。当前没有进行中任务，见 [STATUS](STATUS.md)。
- 本轮M2纠错及收尾按用户要求只做必要校验、界面自行验收；验证范围和未运行检查需如实记录，不冒充全量通过。后续里程碑依任务验收与当时用户指令确定检查范围。
- 生命周期按 ADR-077：`larness start` 后台启动管理面，`larness stop` 经 IPC 优雅停止，`larness tui` 只附加控制面板（退出面板不停止服务），`larness status` / `logs` 查询状态与日志；裸 `larness` 只打印帮助。`pnpm dev` 仍是前台受管入口（Vite + 源码 Server + TUI，退出即停止）。按 ADR-046，M4 的正式 PM2 服务独立运行，`stop` 不停 PM2。

## 3. 工作循环（必须按顺序）

1. **选任务**：在 `ROADMAP.md` / `tasks.md` 中找到状态为 `todo`、依赖全部 `done` 的最小任务。
2. **读 spec**：确认目标、非目标、接口、失败路径与验收场景。spec 为 `draft` 时不得写代码，先补全并请人类确认。
3. **声明**：把任务改为 `in_progress`，在 `STATUS.md` 的「当前进行中」登记（任务 ID、分支、开始时间、计划改动）。
4. **测试先行**：先写会失败的测试（单元 / 集成 / E2E 按任务要求），确认失败原因正确。
5. **实现**：最小改动完成验收；不顺手重构无关代码，不引入未冻结依赖。
6. **验证**：运行该任务的验收命令与全量检查（见第 7 节），修复所有失败。
7. **收尾**：勾选 `tasks.md`；把该任务从 `STATUS.md` 的「当前进行中」移入「最近收口」；偏差与新增问题写入该切片的 `tasks.md` / `acceptance.md`；提交。

一个任务未完成前不要开始下一个；一个提交只对应一个任务（允许包含该任务的测试与文档）。

## 4. Spec-first 门禁

- `status: draft` 的 spec 只用于规划，不能实现。
- 实现前 spec 必须至少包含：目标 / 非目标、验收场景（Given-When-Then）、接口与数据变更、安全与权限、失败与边界、测试计划。
- 如果实现中发现 spec 缺失关键决策：停止编码，在 [遗留问题](docs/open-questions.md) 中记录，并在当前 spec 链接对应条目，向人类提问，不要自行发明产品行为。
- 契约变更（REST 路径、WS 事件、数据库列、配置键）必须同步更新 `docs/contracts/*` 与受影响的测试。
- Agent 能力、作用域、参数默认值、审批、生命周期或成功条件变更时，按 [Agent 工具执行契约](specs/051-agent-tool-contract/spec.md#持续约束) 同步工具描述、模型 schema、system prompt、受影响界面提示与验收。常规检查必须覆盖实际组装的模型上下文和执行层正反例。

## 5. 编码规范

- TypeScript `strict`；禁止无理由的 `any`、`@ts-ignore`、非空断言滥用。
- ESM；Node 内置优先；跨平台路径使用 `node:path`，不拼接 `/`。
- 所有外部输入（HTTP、WS、IPC、配置、工具参数、文件内容边界）用 Zod 校验；类型从 schema 推导。
- 错误使用稳定错误码（见 `docs/contracts/rest-api.md`），不把异常原文直接回给客户端。
- 时间统一 Unix 毫秒（UTC）；ID 使用 `crypto.randomUUID()` 加资源前缀。
- 日志结构化（pino），包含 `requestId` / `sessionId` / `turnId` 等关联 ID；禁止记录秘密。
- 数据库访问集中在 repository 层；事务内完成“写事件 + 递增序号”。
- 前端：函数组件 + hooks；服务端状态用 TanStack Query，视图状态用 Zustand；不复制服务器状态到本地 store。
- 样式：Tailwind + 语义 token；不引入第二套 UI 框架或 CSS-in-JS。
- 反馈：用户动作的成功 / 失败 / 状态提示统一用 `@larness/ui` 的 `Toast`（顶部浮动，不占布局）；字段校验与区域状态留在原位；规范见 [统一消息反馈](docs/architecture/ui-feedback.md)。
- 不提交注释掉的代码、调试输出、临时开关。

## 6. 安全红线（详见 CONSTITUTION）

- 不新增未鉴权接口；不以“前端不显示”代替授权。
- 不把 API Key / Token / Cookie / 配对码写入日志、事件、错误、测试快照。
- 不宣称沙箱；不实现“命令黑名单即安全”。
- 不允许同源 iframe 预览不可信项目；预览只走已登记服务。
- 不绕过审批、锁、幂等键或事件持久化。
- 不修改已冻结 ADR；需要变更时先写 ADR 并等待人类批准。

## 7. 命令

以下为冻结的目标命令；在对应任务创建脚本前，不要假设它们存在。

```bash
pnpm install
pnpm dev              # Server + Vite + TUI；关闭 TUI 停止全部
pnpm check            # biome + typecheck + unit tests（整仓门禁，不接受文件参数）
pnpm build            # server（四入口）+ web 构建
pnpm test:e2e         # Playwright（Chromium，Mock）
pnpm test:e2e:auth    # 真实 server + 虚拟认证器
pnpm test:e2e:prod    # 需先 pnpm build
pnpm --filter @larness/web dev

# 只验证改动文件时用这些；不要给 pnpm check 传文件路径
pnpm --filter @larness/web test:file src/features/models/ModelSettingsDialog.test.tsx
pnpm --filter @larness/web exec biome check src/features/models/ModelSettingsDialog.tsx
pnpm --filter @larness/web typecheck

# biome 是独立 CLI：ci/check 是 biome 的子命令，不是 pnpm 的子命令
pnpm exec biome check packages/ui/src/tabs.tsx
pnpm exec biome ci packages/ui/src/tabs.tsx   # 只读、CI 用；写作 `pnpm ci …` 会报 ERR_PNPM_CI_NOT_IMPLEMENTED
```

根脚本、Server 与跨包构建已落地。当前在本地运行检查与发布验证。

> 已知误用：`pnpm check <files>` 会把路径透传给 `vitest`，在 `apps/web` 下找不到文件而以 1 退出；`pnpm test -- <pattern>` 也不会按文件过滤（会跑全量）；`pnpm ci <file>` 是 pnpm 的安装子命令，不是 biome。单文件验证只用上面的 `test:file`。

## 8. 提交与分支

- 分支：`task/<task-id>-<slug>`，例如 `task/d0-1-web-bootstrap`。
- 提交信息：Conventional Commits，例如 `feat(web): add app shell layout (D0-2)`。
- 提交前必须通过 `pnpm check`，最终暂存后运行 `pnpm check:artifacts` 并检查 `git diff --cached`；不得提交 `node_modules`、构建产物、数据库、日志、秘密。
- 不 force push 共享分支；不重写他人提交。
- **发布准备（bump 版本号 + 补发布记录 + 打 tag）必须是最后一个提交**：代码、测试、文档全部提交并推送后，才 bump 与打 tag；tag 之后再落提交会让 tag 落后 tip，此时要么重新打 `v<version>`（annotated，并说明旧 tag 作废），要么在发布记录中写明「从 tip 发布」并复核 `npm pack` 内容一致。
- 打包只在 git 工作树内执行（registry 才会写 `gitHead`）；发布后核对 `npm view larness@<version> gitHead` 等于 `git rev-parse HEAD`。详见 [发布清单](docs/process/release.md)。
- 发布期顺手的修复也要有归属：能挂切片就挂 `(NNN)`，纯发布流程问题用 `chore(release)` / `docs(release)` / `test(...)`，不要无前缀裸提交。

## 9. 何时停下来问人

出现以下任一情况，停止并提问：

1. 需要改变冻结决策、优先级、产品范围或验收标准；
2. 需要新增有安全影响或原生依赖的库（auth、crypto、pty、proxy、ORM、更新）；
3. 需要破坏性数据库迁移或删除数据；
4. 验收场景无法自动化，且人工验收标准不明确；
5. 同一测试 / 实现连续两次尝试仍失败，且原因不是明显的笔误；
6. spec 与 `larness.md`、contract、现有代码互相矛盾；
7. 任务实际工作量明显超出 spec 预估（需要拆任务）。

提问时给出：任务 ID、已尝试方案、失败证据、可选方案与建议，不要只问“怎么办”。

## 10. 禁止事项

- 禁止一次实现多个任务或顺手扩展范围；
- 禁止用 mock / 静态页面冒充后端完成；
- 禁止跳过失败测试、删除测试、放宽断言来“通过”；
- 禁止在未读 spec 的情况下按直觉实现；
- 禁止把 `docs/open-questions.md` 中的默认方案当成已批准决策；
- 禁止把项目源码目录用于存放 Larness 数据或构建产物。

## 11. 文档更新责任

每个任务结束前检查：

- `tasks.md` 勾选与备注；
- `STATUS.md` 是否为**当前状态快照**（进行中 / 阻塞 / 最近收口），而非追加的变更日志；
- 契约 / 数据模型 / 配置说明是否变化；
- 新增决策是否已写 ADR；
- 新增边界问题是否进入 `docs/open-questions.md`。

`STATUS.md` 是状态快照，不是变更日志：任务收口后，明细留在该切片的 `tasks.md` / `acceptance.md`，`STATUS.md` 只保留「最近收口」中的一行。

- 「当前进行中」只放尚未收口的任务；收口即移出，不做保留。
- 「最近收口」最多 10 项；超出部分按原文顺序移入 `docs/log/YYYY-MM.md`（当前为 [2026-12](docs/log/2026-12.md)，更早见 [2026-11](docs/log/2026-11.md)）。
- 环境基线、里程碑表等「当前有效事实」留在 `STATUS.md`；被推翻的基线就地加日期修订，不另起历史段。

## 验收产物与文档

- Web 阶段 6 按[精简验收](docs/architecture/web-ui-migration.md#阶段-6-精简验收)执行。常规桌面与手机共 2–4 张截图，无视觉变化可免截图，集成结果在切片内复用。

- 每个切片默认维护 spec、plan、tasks、acceptance 四份文档。审计表和映射优先放在对应章节，跨模块确有独立维护需求再拆分。
- 批量截图、对比图、逐项测量与 JSON 清单写到仓库根目录的 `.artifacts/visual/<切片编号>/`，不提交、不强制添加。保留脚本、必要夹具和验收摘要，记录基准 SHA、运行环境、复现命令、结果、未验证项与本地目录。禁止记录敏感数据。
- 已提交基线只读。新增必须随仓库分发的精选回归基线放在切片的 `baselines/`，注明用途和更新条件。不得用当前输出自动替换对照基线。
- 其他临时报告写入 `.artifacts/reports/<切片编号>/`。新脚本必须验证默认输出被 Git 忽略，迁移路径时保留测试矩阵、断言、秘密扫描和原有验收阈值。
