# STATUS

> 最后更新：2026-12-22
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-12.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

- **156 Web 重构阶段 3：对话工作区**（分支 `refactor/web-ui`，开始 2026-12-21，基准 `7aa15527`）：CONV-1～CONV-6 `done`；CONV-7 保持 **`review`**。首次（CONV-R1～R3）、第二轮（CONV-R4～R6）、第三轮（CONV-R7～R8）、第四轮（CONV-R9～R12）与第五轮独立验收纠偏（CONV-R13～R14 `done`：共享 `sendTargetIssue` 统一普通发送/快捷键/历史失败重试/失败快照重试及 store 的目标/项目/工作区/加载校验，禁止时明确原因并保留草稿/失败快照/附件/幂等键，恢复仅向原目标提交一次；附件托盘失败重试按钮与回调同源复核并保留失败文件；审批/问答点击与 store 到期边界复核支持后台恢复/重连且兼容无到期字段审批；终端迟到输入权不抢改名框/编辑控件/隐藏工作区焦点并保留正常自动聚焦；Review J 与验收 §13）。等待人类/第六轮独立复验决定是否收口，不自行正式收口；未 push/合并/发布/进入阶段 4/5。见 [验收](specs/156-web-conversation-workspace/acceptance.md)、[Review F](specs/156-web-conversation-workspace/review-f.md)、[Review G](specs/156-web-conversation-workspace/review-g.md)、[Review H](specs/156-web-conversation-workspace/review-h.md)、[Review I](specs/156-web-conversation-workspace/review-i.md)、[Review J](specs/156-web-conversation-workspace/review-j.md)。

## 已就绪

[153 Web 会话与资源连续性](specs/153-web-shell-continuity/spec.md) 阶段 0、第二轮 WC-7～WC-10 与第三轮 WC-11a/WC-11b 均已完成，见 [验收记录](specs/153-web-shell-continuity/acceptance.md)。[ADR-085](docs/adr/ADR-085-web-presentation.md) 的 D1–D4 已确认。

[154 Web 重构阶段 1：设计系统、公共组件与认证页面](specs/154-web-design-system-auth/spec.md) 已于 2026-12-21 由人类负责人确认最终独立审查通过并正式收口：接受设计系统、公共组件与认证页面以及统一文案设计原则；真实设备未验证项按 Q13 保留至发布前补验（见 [acceptance §14](specs/154-web-design-system-auth/acceptance.md#14-阶段-1-最终确认2026-12-21)）。规格状态 `done`；未合入 `main`、未发布。

[155 Web 重构阶段 2：导航体系、管理空间与设置模块](specs/155-web-navigation-settings/spec.md) 于 2026-12-21 经人类负责人确认验收通过，NAV-1～NAV-10 均为 `done`，真机补验范围见 [验收记录](specs/155-web-navigation-settings/acceptance.md)。

## 阻塞与待确认

- **产品决策类待决项**：遥测（Q-006）、备份保留与清理前置（Q-010 / Q-034）、artifacts 删除（Q-011）、多语言 / 内置 TLS / Passkey 恢复（Q-012 / Q-013 / Q-016）、正式服务 `secretRef` 注入（Q-029）、`agent_events` 等保留期（Q-033）、解析隔离与视觉 OCR（Q-077 / Q-078）、checkpoint 事实面（Q-111）、`RESOURCE_LOCKED` 的 Web 提示（Q-114）仍未决，属产品决策而非验证缺口，按真实使用问题驱动，不阻塞当前范围。见 [遗留问题](docs/open-questions.md#待决)。
- **证据口径（2026-12-02 用户确认）**：116–120、122–125、128–133 的观感 / 实机项与 082/083、Q-039、TR-3 / TR-4 已由用户确认真机目视通过并从本节移出；原记录中未复跑的检查（完整 auth 套件、`test:e2e:prod`、Windows / Ubuntu、真实 Provider 长任务）不再作为阻塞，也不据此宣称已验证，需要时另开验证切片。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-21 | REPO-1 验收产物治理 | 154/155 精简历史已核验，保留 106 张回归基线，产物检查接入整仓门禁 | [规范](specs/README.md#验收产物) |
| 2026-12-21 | 155 NAV-10 阶段 2 正式收口 | 人类负责人确认验收通过，浏览器历史未保存保护已修复 | [155](specs/155-web-navigation-settings/acceptance.md) |
| 2026-12-21 | 155 NAV-9 旧入口接管、清理与生命周期回归 | 清理占位/残留；更新 conversation 主题路径；新增 4 项真实 settings-navigation E2E；修 overlay popstate 竞态；三套 E2E 28/34/34、check 798 项、build 通过；未迁移 58 状态遮罩外 0 差异 | [155](specs/155-web-navigation-settings/tasks.md) |
| 2026-12-21 | 155 NAV-8 记忆与偏好及未保存保护（Review C） | 作用域/项目开关/列表详情新建/固定审核恢复忘记/未保存保护/断点保留/异步隔离；删旧弹窗；真实 E2E；Review C 23 图实看并修 2 处视觉；797 项通过 | [155](specs/155-web-navigation-settings/tasks.md) |
| 2026-12-21 | 155 NAV-7 联网搜索设置 | 新页面启用/停用/活动连接/增改删确认/测试/配额校验/脱敏/共享缓存；删旧弹窗与测试并记录等价覆盖；侧栏导航；真实 server E2E；39 项+E2E 通过 | [155](specs/155-web-navigation-settings/tasks.md) |
| 2026-12-21 | 155 NAV-6c 模型完整能力迁移与菜单联动 | 默认/显隐/能力覆盖/登记/移除/逐模型测试/搜索；Composer 共享目录与直达链接；删除旧模型弹窗/行/settingsStore；修复断点重挂载与 overlay 历史；check 通过、m1 5/5 | [155](specs/155-web-navigation-settings/tasks.md) |
| 2026-12-21 | 155 NAV-6b 模型连接新建、编辑与凭据管理 | 添加页/预设与兼容字段/凭据脱敏/改名/端点/删除确认/刷新/测试连接/ResponsiveOverlay/A→B 隔离；新增 11 项测试通过 | [155](specs/155-web-navigation-settings/tasks.md) |
| 2026-12-21 | 155 NAV-6a 模型与凭据列表、连接详情与响应式主从 | Query/按 Key 列表/只读详情/899↔900 主从/无效实体与目录失败降级；14 项测试通过 | [155](specs/155-web-navigation-settings/tasks.md) |
| 2026-12-21 | 155 NAV-5 当前登录、实例/主机与关于 | 真实会话/宿主/版本/指标/服务状态；TopBar 迁移；Review B 修复移动返回截断；9 图实看 | [155](specs/155-web-navigation-settings/tasks.md) |
| 2026-12-21 | 155 NAV-4 设置首页与外观 | 真实摘要/三主题 radiogroup/桌面页与移动 BottomSheet/焦点归还/TopBar 主题迁移；10 组件测试 + 28 Mock E2E；外观 5 图实看 | [155](specs/155-web-navigation-settings/tasks.md) |
> 更早的收口记录（含 155 NAV-6b 之前的 154 DS-5b 图标容器、状态指示、空状态与错误状态组件 等旧项、154 DS-5b/DS-5a/DS-4/DS-3b/DS-3a/DS-2/DS-1、153 WC-11b、152、151、150、149、148、M5-F3、147、143、142、141、140、139、138、136、135、134、126、125、123、122、121、120、119、118、117、114、113、112、111 与同日其余 K-5、K-4、MC-* 与 FR-* 任务）见 [2026-12](docs/log/2026-12.md) 与 [2026-11](docs/log/2026-11.md) 历史状态日志，按原文顺序保留。

## 环境与验证基线

原记录（2026-11-11）为「本机没有独立 `node`，`node` 由 Electron 内置的 v24.21.0（ABI 149）充当」，完整 server 套件稳定为 **73 个失败 / 19 个文件**（部署、命令、脚本、终端、预览、服务等需要真实 `node` 子进程或 PTY 的用例）。

**该基线已作废（2026-11-16 修订）**：在装有独立 `node`（v24.19.0 / pnpm 10.34.9）的环境串行复跑，server 151 个文件全部执行，仅 1 处 `git/manager` 用例超时（单独复跑 15 秒通过，属既有脆用例），无环境性失败；`apps/web` 246 项、6 个包 `tsc --noEmit`、`biome ci` 全通过。**今后同类失败按真实回归排查，不再视为常态。**

**Ubuntu 24.04 基线（2026-12-06）**：Ubuntu 24.04.2 LTS x64 / Node 24.23.0 / npm 11.21.3 / pnpm 10.34.9；`pnpm check` 退出码 0（Web 69 文件 / 513 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 204 文件 / 1173 通过 / 21 跳过），`pnpm build`、platform-smoke、npm pack 安装与真实 PM2 通过。Node 22.23.5 通过平台冒烟。默认并行的 Mock E2E 在本机有既有加载时序抖动，验收使用串行 `--workers=1`（27/27）；Auth / Prod E2E 本身串行（各 23/23）。

## 基准与验证策略

- **2026-11-27 基准阶段收口**：6 个 fixture ×3 轮、Larness/opencode 各 18 次运行，双方 18/18 verify=0；Larness steps/toolCalls 38/55 vs 37/57，prompt tokens 202,232 vs 416,106，总耗时 106.9s vs 114.2s。结论是“这套合成任务的完成度/工具执行/速度已接近 opencode”，不宣称所有真实项目体验等同。
- **不再新增合成 benchmark 切片**，也不再做 108（外部仓库多轮）；保留 `pnpm bench:agent` / `pnpm bench:rounds` 作为回归工具，仅在有具体问题或改动需要验证时使用。
- 真实仓库仍有单轮差距（104 最佳 12 步/17 调用/248,490 input/53.5s vs opencode 8/10/157,152/43.1s），但继续扩基准的收益已低于真实使用反馈；后续由真实项目中的具体痛点驱动（如 formatter/LSP、读取范围、恢复），不再为体感造任务。

## 交付基线

- 当前 npm `latest` 为 `0.9.0`（registry 2026-12-19T15:37:42Z，tag `v0.9.0` → `a6b7e4f`，`gitHead=a6b7e4f5ac812e7a721dc0ffc18c6c80f2b4572d`；889 文件 / 22.9 MB，`dist.shasum=a4cdfada…`，stage id `0c0b0893…`）。含 152：管理面支持同机 / 跨主机 / 容器 HTTPS 反代，统一入口判定与同机 / 异机反代显式冲突 `Origin` 拒绝，保留 0.8.0 数据与同机反代；发布前 `pnpm check` / `pnpm build` / `platform-smoke` / `verify-npm-pack --install` 通过；发布后从 registry 安装验证 `--version` 与空数据目录启动（`/api/health` 200、schema 41、`stop` 退出码 0）；仓库 `npm pack` 的 shasum / integrity / 文件数 / 解包大小与 registry 完全一致。
- 上一版本 `0.8.0`（registry 2026-12-19T08:50Z，tag `v0.8.0` → `3771f8c`，`gitHead=3771f8c`；889 文件 / 22.9 MB，`dist.shasum=db18590c…`，stage id `61247424-520b-4e6c-b175-8c248c1d9fa7`）。含 151：管理面仅 `host` / `port` 两项配置、按域名注册与启停 Passkey、TUI 分离 Passkey 管理与登录会话管理、数据库迁移 `0040` / `0041` 至 schema 41。
- 更早的 `0.7.2`（registry 2026-12-17T14:03Z，tag `v0.7.2` → `30fade8`，`gitHead=30fade8`；885 文件 / 22.4 MB，`dist.shasum=bd8d7bc1…`）含 M5-F2/F3（Ubuntu 24.04 实机验证与 Linux 安装/关闭修复）、NV-6、148–150；`0.7.1`（tag `v0.7.1` → `a7083e4`）含 147 停止后残余进程强制结束；`0.7.0`（tag `v0.7.0` → `ba532cc`）含 137–146 与 NV-1～NV-5；`0.6.2`（tag `v0.6.2` → `236c4f1`）起 registry 记录 `gitHead`，更早的 `0.6.1` 用预打 tarball 发布、无 `gitHead`，`0.6.0` 不是本仓库发布的，无 bump 提交，内容止于 132。
- 迁移至 `0041`（schemaVersion 41，151 新增 `0040_management_access`、`0041_access_origins`）。

## 维护记录（已收口）

- **依赖维护**：DEPS-1～DEPS-7 于 2026-11-09 完成（工具链升级、16 个直接依赖、pnpm 固定 10.34.9、Node 22 / 24 双线验证）。明细见归档。
- **文档整理**：DOCS-1～DOCS-4 于 2026-11-08～09 完成（规格导航、Node 支持口径、文档对齐、npm 更新安全）。明细见归档。

> 2026-11-28 的规格与文档对齐复核（070/071 状态、ROADMAP 漏登任务与门禁文案、091 索引、ADR 索引与实施状态、`architecture/overview.md` 工具表、`051` 契约条目、`data-model.md` 0037、`known-limitations.md` 图片输入、`m2-resources.md` / `services-preview.md` 修订段、README 终端描述、文档相对链接）只改文档，不新增任务 ID，明细见 [历史状态日志](docs/log/2026-11.md)。

## 里程碑

| 阶段 | 名称 | 状态 | 说明 |
|---|---|---|---|
| S0 | 视觉 Demo | `done` | G-S0 通过（2026-11-01）；`D0-1`–`D0-9` 完成 |
| M0 | 工程底座与可信启动 | `done` | 2026-11-01 G0 通过（macOS 范围）；M0-1 ~ M0-9 完成 |
| M1 | 项目、会话与最小 Agent | `done` | G1 通过（2026-11-01 人类验收）；M1-1 ~ M1-15 完成 |
| M2 | 开发资源与窗口层 | `done` | G2 于 2026-11-05 通过人类统一验收（macOS 范围） |
| M3 | 开发服务与隔离预览 | `done` | G3 人类验收通过（2026-11-05）；M3-0～M3-6 完成 |
| M4 | 持久运行与版本发布 | `done` | 2026-11-07 用户验收 G4 与 M4-R0～R4，见 [M4 收尾](specs/050-deploy/closure.md) |
| M5 | 多模型、自动化与更新 | `done` | M5-1a–e / M5-2 / M5-3 / M5-4 / M5-5 `done`；G5 条件通过（2026-11-08） |
| M6 | 运行时效率与 Turn 恢复 | `done` | 070（HX）与 071（TR）于 2026-11-12 收口；HX-12b 于 2026-11-18 按用户决定废弃 |
| 切片 | 068 / 072 / 073 / 074 / 076 / 077 / 078 / 081 / 082 / 083 / 084 / 088 / 089 / 090 / 091 / 092 / 093 / 094 / 095 / 096 / 097 / 098 / 099 / 100 / 101 / 102 / 104 / 107 / 109 / 110 / 111 / 112 / 125 | `done` | UI 修复、错误预算、上下文预算、成果呈现、文件浏览、模型连接、Git 工作流、Agent 内核、项目服务与 service-ops、Profile 收敛与用量、文档与图片附件、前缀缓存、Provider 重试、工具结果回放、搜索忽略、工具面、操作日志、单一模式、命令审批、流式读取、基准系列、项目外读取、审批默认、停止呈现、服务生命周期命令、写屏障结算与 `larness unlock`；103 / 105 / 106 为 `dropped`（实机回退，代码已撤销） |
