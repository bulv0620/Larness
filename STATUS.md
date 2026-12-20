# STATUS

> 最后更新：2026-12-20
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-12.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

当前无正在实施的任务。

## 已就绪

[153 Web 会话与资源连续性](specs/153-web-shell-continuity/spec.md) 已就绪。[ADR-085](docs/adr/ADR-085-web-presentation.md) 的 D1–D4 已确认。下一项为 [WC-1 认证、订阅、资源与视觉基线](specs/153-web-shell-continuity/tasks.md)，保持现有界面不变。

## 阻塞与待确认

- **产品决策类待决项**：遥测（Q-006）、备份保留与清理前置（Q-010 / Q-034）、artifacts 删除（Q-011）、多语言 / 内置 TLS / Passkey 恢复（Q-012 / Q-013 / Q-016）、正式服务 `secretRef` 注入（Q-029）、`agent_events` 等保留期（Q-033）、解析隔离与视觉 OCR（Q-077 / Q-078）、checkpoint 事实面（Q-111）、`RESOURCE_LOCKED` 的 Web 提示（Q-114）仍未决，属产品决策而非验证缺口，按真实使用问题驱动，不阻塞当前范围。见 [遗留问题](docs/open-questions.md#待决)。
- **证据口径（2026-12-02 用户确认）**：116–120、122–125、128–133 的观感 / 实机项与 082/083、Q-039、TR-3 / TR-4 已由用户确认真机目视通过并从本节移出；原记录中未复跑的检查（完整 auth 套件、`test:e2e:prod`、Windows / Ubuntu、真实 Provider 长任务）不再作为阻塞，也不据此宣称已验证，需要时另开验证切片。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-20 | 153 WC-5 终端缓存与快捷键归属 | `TerminalScreenProvider` 提升到 `WorkspaceRuntime`，隐藏/展示切换/恢复保留屏幕，显式关闭只终止目标一次；快捷键与指针监听在隐藏呈现不消费；新增用例与 TerminalClose/Entry 回归通过，`pnpm check` 通过 | [153](specs/153-web-shell-continuity/tasks.md) |
| 2026-12-20 | 153 WC-4 文件监听与视窗分离 | `FileLifecycle` 提升到 `WorkspaceRuntime` 只挂一次，展示子树替换保持监听；保存失败/取消关闭/同作用域名独立监听/保存冲突用例通过，`pnpm check` 通过 | [153](specs/153-web-shell-continuity/tasks.md) |
| 2026-12-20 | 153 WC-3 输入上下文保护 | 附件托盘、转录归属与草稿审批策略提升到会话内存边界；空会话按项目分桶、迟到完成校验归属、双击发送锁；6 项新增连续性用例与 Composer/ConversationDrop 回归通过，`pnpm check` 通过 | [153](specs/153-web-shell-continuity/tasks.md) |
| 2026-12-20 | 153 WC-2 会话订阅边界 | 提取 `WorkspaceRuntime` 稳定运行层，展示子树替换不重连；`disconnect` 作废在途 load；A1/A3/A4 与 StrictMode 6 项新增用例及 timelineSequenceGap/Approval 回归通过，`pnpm check` 通过 | [153](specs/153-web-shell-continuity/tasks.md) |
| 2026-12-20 | 153 WC-1 认证、订阅、资源与视觉基线 | 新增 AppShell 测试夹具与 5 项基线用例，记录明暗主题 3 宽度证据；`pnpm check` 通过，界面未变 | [153](specs/153-web-shell-continuity/wc-1-baseline.md) |
| 2026-12-19 | 152 管理面支持跨主机 HTTPS 反代 | 候选 `10694b3` 独立复验通过，含 A9 来源冲突、Linux 容器与真实 Caddy、两套 E2E。已随 `0.9.0` 发布 | [152](specs/152-reverse-proxy/acceptance.md#第二轮独立复验) |
| 2026-12-19 | 151 管理面两项配置与按域名使用 Passkey | macOS 独立验收通过。支持多域名独立启停，TUI 分开管理凭据与登录会话。生产 E2E 完整复跑通过，真实 iPhone 与跨设备同步未测 | [151](specs/151-access-config/acceptance.md#第三轮独立验收) |
| 2026-12-17 | 150 本机 PM2 管理命令（PCLI-1） | 管理面关闭后可查看、停止、重启、跟踪日志和监控当前实例应用。整仓检查、构建与 macOS 双实例验证通过 | [150](specs/150-pm2-cli/tasks.md) |
| 2026-12-13 | 149 成果文件卡使用 Material 类型图标（AF-1） | 用户直接要求「对话产物的文件图标也用material图标」。088 已把附件标签接到 `FileTypeIcon`（Material Icon Theme），但「本次成果」与工具卡的文件入口仍用 lucide `FileText`，同一个文件在两处图标不一致。`ResultCard` 的 `icon` 从 `LucideIcon` 改为 `ReactNode` 图标槽并统一包 `text-accent`，`FileResultCard` 传 13px `FileTypeIcon`；预览 / 终端卡改传既有 lucide 图标元素，chip 形状、打开文件与错误提示不变。纯 Web，无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。红：新增 2 项失败（找不到 `--file-icon`，仍渲染 `lucide-file-text`）；绿：`FileResultCard.test.tsx` 4/4、`AttachmentStrip.test.tsx` 9/9、web typecheck、定向 biome 6 文件；`pnpm check` 退出码 0（biome 890 文件；web 70 文件 / 522 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）、`pnpm build` 通过。未跑 E2E、auth / prod E2E、Windows / Ubuntu；浅 / 深主题下彩色图标与 chip 的实际观感待实机确认 | [149](specs/149-artifact-file-icons/tasks.md) |
| 2026-12-06 | 148 会话文件拖入遮罩（FD-1～FD-3） | 用户直接要求「文件拖进会话的时候，有一个 drop 遮罩」。会话面板 `main` 新增文件拖放处理与纯展示遮罩：`dragenter` / `dragover` 显示 `pointer-events-none` 的「松开以添加附件」，`dragleave`（`relatedTarget` 仍在面板内不消失，60ms 合并子元素切换）、窗口 `drop` / `dragend` / `blur` 清理；松手文件经内存队列 `useAttachmentDropStore` 交给 Composer，复用既有 `addFiles` 校验 / 上传 / 转写，`Textarea` 自有拖放移除避免重复。无会话与执行中只阻止浏览器打开文件，不显示遮罩、不产生批次；文本拖动不拦截。纯 Web，无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。红：新增 `ConversationDrop.test.tsx` 在实现前无法解析遮罩模块（0 项执行）；绿：6/6；E2E `new-chat.spec.ts` 4/4；`pnpm check` 退出码 0（biome 889 文件；web 70 文件 / 519 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）、`pnpm build` 通过。未跑真实 OS 拖放与上传、auth / prod E2E、Windows / Ubuntu；观感待实机确认。2026-12-13 视觉返工：用户反馈「不是很现代感，参考 Apple 的设计」，虚线卡片改为磨砂幕布 + 内缩 accent 细框 + 居中半透明材质卡片（`blur(30px) saturate(180%)`、26px 圆角、顶部高光与柔和投影、深色主题单独配色），58px 圆形底回形针图标、两级文案与 `prefers-reduced-motion` 弹性入场；交互、文案与接口不变，新增 `conversation-drop.css`。红：结构用例在旧类名上失败；绿：`ConversationDrop.test.tsx` 7/7、E2E 4/4（新增实算 `solid` 边框、26px 圆角、`blur()` 与动画名断言）；`pnpm check` 退出码 0（biome 890 文件；web 70 文件 / 520 项；server 1179 通过 + 15 跳过）、`pnpm build` 通过。未跑真实 OS 拖放、auth / prod E2E 与实机观感。2026-12-13 视觉返工（二）：用户反馈「太浮夸了，可以精简一点」，删除磨砂幕布、内缩 accent 落点框、58px 渐变图标底与多层高光投影，改为 `color-mix(canvas 62%)` 淡蒙版 + 一张普通卡片（`--r-lg` 14px 圆角、1px `--line` 边框、`--shadow-pop`、16px `ink-3` 回形针、左对齐两级文案），入场缩为 140ms 淡入；交互、文案、`pointer-events-none` 与队列不变。绿：`ConversationDrop.test.tsx` 7/7、E2E 4/4（改为断言 14px 圆角、`backdrop-filter: none` 与 `conversation-drop-in`）；`pnpm check` 退出码 0、`pnpm build` 通过；淡蒙版透明度与留白待实机确认 | [148](specs/148-conversation-file-drop/tasks.md) |
| 2026-12-06 | M5-F3 平台文档与支持矩阵收口 | 按 M5-F2 实机结果把 Ubuntu 24.04 x64 标为支持，并同步安装指南、支持矩阵、测试、安全复核、发布清单、架构概览、遗留问题与 066 spec。无代码 / 接口 / 数据库变更 | [M5-F3](specs/066-cross-platform/tasks.md#发布后跟踪-m5-f3平台文档与整体验收不计入-m5-完成) |
> 更早的收口记录（含 147、143、142、141、140、139、138、136、135、134、126、125、123、122、121、120、119、118、117、114、113、112、111 与同日其余 K-5、K-4、MC-* 与 FR-* 任务）见 [2026-12](docs/log/2026-12.md) 与 [2026-11](docs/log/2026-11.md) 历史状态日志，按原文顺序保留。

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
