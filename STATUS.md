# STATUS

> 最后更新：2026-12-21
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-12.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

- **154 DS-8 工程验收与收尾调整（`review`，等待阶段 1 最终确认 / Review 4 人工签核）**（分支 `refactor/web-ui`，2026-12-21）：原 DS-8 全量验收后完成独立审查收尾：提交 `52afa37` 修复明确认证失效残留旧工作区（仅正式业务认证/来源失效触发，立即清 CSRF/私有查询/旧认证缓存并重验一次，迟到结果/重复事件/认证流程错误隔离，新增 10 项连续性回归）；文案提交精简认证页与公共组件默认说明并写入统一文案原则（阶段 2–6 适用）；冻结原型未修改。复验：`pnpm check` 通过（Web 113 文件 / 728 项、Agent 80+1 跳过、Server 1383+15 跳过）、`pnpm build` 通过、Mock E2E 28/28、Auth E2E 28/28、Prod E2E 首跑与完整复跑均 27/28（既有 `files.spec.ts` 滚动断言偶发超时，单文件复跑 2/2 通过）、双来源 L3+L4 通过；M1–M3 508 状态、DS-7 76 状态、C1 54 状态、geometry/contrast 0 失败、旧页面/旧组件 58 项 0 像素差异、`--self-test` 通过；实际查看 320/390/1440 浅深认证与组件截图；证据与对照见 [acceptance §13](specs/154-web-design-system-auth/acceptance.md#13-2026-12-21-独立审查后收尾调整)。**尚未完成阶段 1 最终确认与人类 Review 4 人工视觉/并排签核，不宣称阶段 1 完成，不进入阶段 2。**

## 已就绪

[153 Web 会话与资源连续性](specs/153-web-shell-continuity/spec.md) 阶段 0、第二轮 WC-7～WC-10 与第三轮 WC-11a/WC-11b 均已完成，等待独立审查，见 [验收记录](specs/153-web-shell-continuity/acceptance.md)。[ADR-085](docs/adr/ADR-085-web-presentation.md) 的 D1–D4 已确认；阶段 1 需评审后另行启动。

[154 Web 重构阶段 1：设计系统、公共组件与认证页面](specs/154-web-design-system-auth/spec.md) 已于 2026-12-20 由项目负责人统一确认 Q1–Q15，规格由 `draft` 转 `ready`（DS-5 拆分为 DS-5a/DS-5b，采用完整公共组件方案与 Q14/Q15 推荐修正）。DS-8 工程验证与独立审查后收尾调整已完成（状态 `review`，待阶段 1 最终确认与人类 Review 4 人工签核；见 [acceptance §13](specs/154-web-design-system-auth/acceptance.md#13-2026-12-21-独立审查后收尾调整)）。规格保持 `active`；未签核前不宣称人工视觉验收通过、不合并 `main`、不发布、不进入阶段 2。

## 阻塞与待确认

- **产品决策类待决项**：遥测（Q-006）、备份保留与清理前置（Q-010 / Q-034）、artifacts 删除（Q-011）、多语言 / 内置 TLS / Passkey 恢复（Q-012 / Q-013 / Q-016）、正式服务 `secretRef` 注入（Q-029）、`agent_events` 等保留期（Q-033）、解析隔离与视觉 OCR（Q-077 / Q-078）、checkpoint 事实面（Q-111）、`RESOURCE_LOCKED` 的 Web 提示（Q-114）仍未决，属产品决策而非验证缺口，按真实使用问题驱动，不阻塞当前范围。见 [遗留问题](docs/open-questions.md#待决)。
- **证据口径（2026-12-02 用户确认）**：116–120、122–125、128–133 的观感 / 实机项与 082/083、Q-039、TR-3 / TR-4 已由用户确认真机目视通过并从本节移出；原记录中未复跑的检查（完整 auth 套件、`test:e2e:prod`、Windows / Ubuntu、真实 Provider 长任务）不再作为阻塞，也不据此宣称已验证，需要时另开验证切片。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-21 | 154 DS-7 注册、配对、访问提示与认证异常状态重构 | [154](specs/154-web-design-system-auth/tasks.md) |
| 2026-12-21 | 154 DS-6 正式登录页面、认证壳及服务异常状态 | [154](specs/154-web-design-system-auth/tasks.md) |
| 2026-12-20 | 154 DS-5b 图标容器、状态指示、空状态与错误状态组件 | [154](specs/154-web-design-system-auth/tasks.md) |
| 2026-12-20 | 154 DS-5a 页面标题、紧凑导航、分组与列表结构组件 | [154](specs/154-web-design-system-auth/tasks.md) |
| 2026-12-20 | 154 DS-4 弹窗、底部面板与统一反馈视觉 | [154](specs/154-web-design-system-auth/tasks.md) |
| 2026-12-20 | 154 DS-3b 选择、切换、单选、下拉、提示与 Tabs 控件 | [154](specs/154-web-design-system-auth/tasks.md) |
| 2026-12-20 | 154 DS-3a 基础动作、输入、字段、加载与 Kbd 控件 | [154](specs/154-web-design-system-auth/tasks.md) |
| 2026-12-20 | 154 DS-2 设计变量、主题、字体、间距、圆角、阴影、动效、层级与安全区 | [154](specs/154-web-design-system-auth/tasks.md) |
| 2026-12-20 | 154 DS-1 审计复核、旧页面/原型基线与视觉脚本骨架 | 业务视觉源码与 `0f6c0d2` 一致（采集 HEAD `6f71609`）；production build 采集 106 张稳定基线（旧页面 42、旧认证/提示 12、旧组件 16、原型 L1/R9 九视口×浅深 36），两次哈希一致；58 项旧页面/组件复拍像素 0 差异；`scripts/visual-auth.mjs` 路径/方法拦截与 `--self-test` 通过；秘密扫描通过 | [154](specs/154-web-design-system-auth/tasks.md#ds-1-审计复核旧页面原型参考基线与视觉脚本骨架) |
| 2026-12-20 | 153 WC-11b 第三轮完整验收 | `pnpm check`（Web 82 文件 / 619 项、Agent 80+1 跳过、Server 1383+15 跳过）、`pnpm build`、Mock E2E 28/28、Auth E2E 27/27、Prod E2E 27/27 通过；新增真实 Server 延迟发送/切换 E2E 2 项；视觉 3 宽度×明暗主题逐像素 0 差异；回退 WC-11a 精确回到 `95a74d3`；第三轮记录已追加并保留前两轮原文；`createSession` 无服务端幂等键边界登记 Q-120 | [153](specs/153-web-shell-continuity/acceptance.md#8-第三轮独立审查纠错验收wc-11) |
> 更早的收口记录（含 152、151、150、149、148、M5-F3、147、143、142、141、140、139、138、136、135、134、126、125、123、122、121、120、119、118、117、114、113、112、111 与同日其余 K-5、K-4、MC-* 与 FR-* 任务）见 [2026-12](docs/log/2026-12.md) 与 [2026-11](docs/log/2026-11.md) 历史状态日志，按原文顺序保留。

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
