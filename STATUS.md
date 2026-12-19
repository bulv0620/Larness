# STATUS

> 最后更新：2026-12-19
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-12.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

当前无正在实施的任务。152 候选 `407286e` 的 [A9 未通过独立验收](specs/152-reverse-proxy/acceptance.md#首轮独立验收)，待工作 Agent 完成 [PRX-5](specs/152-reverse-proxy/tasks.md#prx-5) 后复验。

## 阻塞与待确认

- **产品决策类待决项**：遥测（Q-006）、备份保留与清理前置（Q-010 / Q-034）、artifacts 删除（Q-011）、多语言 / 内置 TLS / Passkey 恢复（Q-012 / Q-013 / Q-016）、正式服务 `secretRef` 注入（Q-029）、`agent_events` 等保留期（Q-033）、解析隔离与视觉 OCR（Q-077 / Q-078）、checkpoint 事实面（Q-111）、`RESOURCE_LOCKED` 的 Web 提示（Q-114）仍未决，属产品决策而非验证缺口，按真实使用问题驱动，不阻塞当前范围。见 [遗留问题](docs/open-questions.md#待决)。
- **证据口径（2026-12-02 用户确认）**：116–120、122–125、128–133 的观感 / 实机项与 082/083、Q-039、TR-3 / TR-4 已由用户确认真机目视通过并从本节移出；原记录中未复跑的检查（完整 auth 套件、`test:e2e:prod`、Windows / Ubuntu、真实 Provider 长任务）不再作为阻塞，也不据此宣称已验证，需要时另开验证切片。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-19 | PRX-4 同步部署文档并交接验收（A1～A12） | 重写反代指南（端口隔离优先、两项最小配置、最小 Caddy / nginx 示例、共享限流、升级保留与回退、`HTTPS_REQUIRED` / `ORIGIN_INVALID` 排错），同步 README、安装指南、安全架构与入口 / 权限契约并保留旧同机规则原文与冻结 ADR；修正 doctor 过时文案并补状态测试。门禁：三组 Server 专项 143 / 218 / 23；`pnpm check` 退出 0（biome 927；Web 71 / 527；Agent 80 + 1 跳过；Server 229 文件通过 + 5 跳过 / 1382 + 15 跳过）；`pnpm build`、`test:smoke:init`、`test:smoke:unified`（11 行 PASS）、`test:tui:pty`（19）、`test:e2e:prod`（23）通过；`test:e2e:auth` 首跑 22/23（`m1.spec.ts` reload 模块加载失败），单测复跑通过后原命令完整复跑 23 passed；`test:caddy` 修正外部通配 DNS 导致的过严隔离断言后 3 PASS + CLEANUP。按文档最小配置实测 start/status/doctor/stop 退出 0，最小 Caddy 片段 `caddy validate` 通过。未测两台物理机 / 公网证书 / 0.8.0 旧二进制 / Windows / Ubuntu / nginx 执行；验收表已逐项填工作 Agent 证据，独立复验列为待验 | [152](specs/152-reverse-proxy/acceptance.md#工作-agent-交接) |
| 2026-12-19 | PRX-3 复现异机 Caddy 与容器访问（A2～A7、A9～A12） | 扩展 TLS 夹具与 `smoke-unified`：真实浏览器 + 虚拟认证器 + 附加 PTY TUI 经真实非回环上游验证一次批准 / 手输配对码、退出 TUI 后第二浏览器复用原凭据、替换同端口代理后原会话与 REST/WSS/HMR 重连、终端输入权就绪后输出并关闭、退出仅失效当前会话，并记录后端非回环套接字类别。新增 `scripts/verify-cross-host-caddy.mjs` / `pnpm test:caddy`：临时 pack 候选包构建 Linux 后端容器与独立 Caddy 2.11.9 容器，后端无宿主端口、第三容器仅接入边缘网络无法解析或直连后端:3210，真实 Chromium 经 Caddy 完成注册 / Secure Cookie / REST / WSS，Linux 后端 `/proc/net/tcp` 确认非回环连接；脚本自动清理临时资源。门禁：`pnpm build` 退出 0；`test:smoke:unified` 11 行 PASS；`test:caddy` 退出 0；`test:tui:pty` 19 场景；`test:e2e:auth` 23 passed（4.3m）。未用两台物理机 / 公网域名，未在 Windows / Ubuntu 复跑 | [152](specs/152-reverse-proxy/tasks.md#prx-3) |
| 2026-12-19 | PRX-2 验证注册、登录、REST 与长连接（A2～A6、A8～A11） | 新增真实非回环 socket 的跨主机集成测试：候选来源仅公开壳 / bootstrap / 注册，拒绝 / 错码 / 过期中止不产生来源或会话，注册验证事务后才启用；校验 enrollment / session / 登录 / 退出 Cookie 的 Secure、HttpOnly、SameSite、Path、Max-Age；覆盖缺会话、无效 CSRF、跨来源、伪 Upgrade、WS 握手与 HMR 的拒绝 / 关闭、禁用即时断线与重新启用不复活旧会话、换代理 IP 保留凭据和会话、换外部端口按新来源处理、会话踢出与凭据撤销隔离、矛盾转发头脱敏审计、并发首次注册仅一次提交，以及 schema 41 临时数据重启无需迁移或重置。修复 `/api/fs/directories` 只认回环 socket 导致同机反代外部会话可浏览宿主目录的遗漏：改按 `accessEntry.kind === "localhost"` 判定本机直连。其余路由接线无需修改。红：新用例 2 项失败（同机 / 跨主机真实连接下 `/api/fs/directories` 对同机反代外部会话返回 200 而非 403）；绿：新增安全 + dev-web 用例 7/7；前 3 组定向命令 143、218、23 项通过；`pnpm check` 退出码 0（biome 927 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 234 文件 / 1382 通过 + 15 跳过）。登录提交前停用 / 撤销并发沿用既有 `login-concurrency.test.ts` 通过；0.8.0 旧二进制未运行，使用相同 schema 41 临时数据验证。未跑 build、smoke、TUI PTY、auth / prod E2E 与 Windows / Ubuntu | [152](specs/152-reverse-proxy/tasks.md#prx-2) |
| 2026-12-19 | PRX-1 统一跨主机来源判定与限流（A1、A8～A10） | 0.8.0 的 `classifyAccess` 要求转发连接对端与本机目标均为回环，异机 / 容器代理即使带合法外部域名 Host 与 `X-Forwarded-Proto: https` 也返回 `proxy_untrusted` / `HTTPS_REQUIRED`。现改为校验真实 socket 信息与外部域名后统一解释转发头，拒绝裸 IP、localhost、矛盾 / 链式 / 重复头，保留写操作与握手强制 Origin 及合法 GET 规则；新增 `peerAddress` / `rateLimitAddress`，异机代理按实际 socket 对端共享限流（切换自报 XFF 不重置），同机回环仍用可信客户端地址；移除 `proxy_untrusted` 内部原因，仅真实缺 HTTPS 返回 `HTTPS_REQUIRED`，拒绝审计保持脱敏。`app.ts` 保持 `trustProxy: false`，无配置 / 默认监听 / 数据库变更。红：access 34 项失败（合法异机请求收到 `proxy_untrusted`、IP Host 转发被放行、缺失来源分类等）、guard 跨主机场景 403；绿：access + guard 75/75；前两组定向 143 + 212 项通过；`pnpm check` 退出码 0（biome 924 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 232 文件 / 1375 通过 + 15 跳过；首个全量中既有 `m2-poc` watcher 偶发超时，单文件 4/4 后复跑通过）。未跑 `pnpm build`、smoke、TUI PTY、auth / prod E2E 与 Windows / Ubuntu | [152](specs/152-reverse-proxy/tasks.md#prx-1) |
| 2026-12-19 | 151 管理面两项配置与按域名使用 Passkey | macOS 独立验收通过。支持多域名独立启停，TUI 分开管理凭据与登录会话。生产 E2E 完整复跑通过，真实 iPhone 与跨设备同步未测 | [151](specs/151-access-config/acceptance.md#第三轮独立验收) |
| 2026-12-17 | 150 本机 PM2 管理命令（PCLI-1） | 管理面关闭后可查看、停止、重启、跟踪日志和监控当前实例应用。整仓检查、构建与 macOS 双实例验证通过 | [150](specs/150-pm2-cli/tasks.md) |
| 2026-12-13 | 149 成果文件卡使用 Material 类型图标（AF-1） | 用户直接要求「对话产物的文件图标也用material图标」。088 已把附件标签接到 `FileTypeIcon`（Material Icon Theme），但「本次成果」与工具卡的文件入口仍用 lucide `FileText`，同一个文件在两处图标不一致。`ResultCard` 的 `icon` 从 `LucideIcon` 改为 `ReactNode` 图标槽并统一包 `text-accent`，`FileResultCard` 传 13px `FileTypeIcon`；预览 / 终端卡改传既有 lucide 图标元素，chip 形状、打开文件与错误提示不变。纯 Web，无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。红：新增 2 项失败（找不到 `--file-icon`，仍渲染 `lucide-file-text`）；绿：`FileResultCard.test.tsx` 4/4、`AttachmentStrip.test.tsx` 9/9、web typecheck、定向 biome 6 文件；`pnpm check` 退出码 0（biome 890 文件；web 70 文件 / 522 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）、`pnpm build` 通过。未跑 E2E、auth / prod E2E、Windows / Ubuntu；浅 / 深主题下彩色图标与 chip 的实际观感待实机确认 | [149](specs/149-artifact-file-icons/tasks.md) |
| 2026-12-06 | 148 会话文件拖入遮罩（FD-1～FD-3） | 用户直接要求「文件拖进会话的时候，有一个 drop 遮罩」。会话面板 `main` 新增文件拖放处理与纯展示遮罩：`dragenter` / `dragover` 显示 `pointer-events-none` 的「松开以添加附件」，`dragleave`（`relatedTarget` 仍在面板内不消失，60ms 合并子元素切换）、窗口 `drop` / `dragend` / `blur` 清理；松手文件经内存队列 `useAttachmentDropStore` 交给 Composer，复用既有 `addFiles` 校验 / 上传 / 转写，`Textarea` 自有拖放移除避免重复。无会话与执行中只阻止浏览器打开文件，不显示遮罩、不产生批次；文本拖动不拦截。纯 Web，无 REST / WS / IPC / 数据库 / 配置 / 依赖变更。红：新增 `ConversationDrop.test.tsx` 在实现前无法解析遮罩模块（0 项执行）；绿：6/6；E2E `new-chat.spec.ts` 4/4；`pnpm check` 退出码 0（biome 889 文件；web 70 文件 / 519 项；agent 8 文件 / 80 通过 + 1 跳过；server 206 文件 / 1179 通过 + 15 跳过）、`pnpm build` 通过。未跑真实 OS 拖放与上传、auth / prod E2E、Windows / Ubuntu；观感待实机确认。2026-12-13 视觉返工：用户反馈「不是很现代感，参考 Apple 的设计」，虚线卡片改为磨砂幕布 + 内缩 accent 细框 + 居中半透明材质卡片（`blur(30px) saturate(180%)`、26px 圆角、顶部高光与柔和投影、深色主题单独配色），58px 圆形底回形针图标、两级文案与 `prefers-reduced-motion` 弹性入场；交互、文案与接口不变，新增 `conversation-drop.css`。红：结构用例在旧类名上失败；绿：`ConversationDrop.test.tsx` 7/7、E2E 4/4（新增实算 `solid` 边框、26px 圆角、`blur()` 与动画名断言）；`pnpm check` 退出码 0（biome 890 文件；web 70 文件 / 520 项；server 1179 通过 + 15 跳过）、`pnpm build` 通过。未跑真实 OS 拖放、auth / prod E2E 与实机观感。2026-12-13 视觉返工（二）：用户反馈「太浮夸了，可以精简一点」，删除磨砂幕布、内缩 accent 落点框、58px 渐变图标底与多层高光投影，改为 `color-mix(canvas 62%)` 淡蒙版 + 一张普通卡片（`--r-lg` 14px 圆角、1px `--line` 边框、`--shadow-pop`、16px `ink-3` 回形针、左对齐两级文案），入场缩为 140ms 淡入；交互、文案、`pointer-events-none` 与队列不变。绿：`ConversationDrop.test.tsx` 7/7、E2E 4/4（改为断言 14px 圆角、`backdrop-filter: none` 与 `conversation-drop-in`）；`pnpm check` 退出码 0、`pnpm build` 通过；淡蒙版透明度与留白待实机确认 | [148](specs/148-conversation-file-drop/tasks.md) |
| 2026-12-06 | M5-F3 平台文档与支持矩阵收口 | 按 M5-F2 实机结果把 Ubuntu 24.04 x64 标为支持，并同步安装指南、支持矩阵、测试、安全复核、发布清单、架构概览、遗留问题与 066 spec。无代码 / 接口 / 数据库变更 | [M5-F3](specs/066-cross-platform/tasks.md#发布后跟踪-m5-f3平台文档与整体验收不计入-m5-完成) |
| 2026-12-06 | M5-F2 Ubuntu 24.04 x64 实机验证与修复 | 在 Ubuntu 24.04.2 LTS / Node 24.23.0 完成安装、编译回退、PTY、TUI、命令、文件/Git、锁/IPC、PM2、预览与三套 E2E。修复两个真实问题：① pnpm 生命周期环境没有暴露内置 node-gyp，Linux 无 node-pty 预编译时 `pnpm install` 直接失败；根 devDependencies 显式声明 `node-gyp@^12.4.0`，全新安装与 `pnpm rebuild node-pty` 通过。② 管理面使用 `process.once` 处理 SIGTERM，TUI supervisor 在连接断开后再次发送 SIGTERM 时走默认动作，可能在 SQLite / 实例锁释放前杀死进程并留下 `larness.lock`；改为 `process.on` 且停止幂等，真实 PTY 的 `server-exit` 场景验证锁释放。同步修正 ADR-077 后的 `test:tui:pty` 入口与 144 命中带收窄后的 E2E 拖拽坐标。验证：全新 `pnpm install --frozen-lockfile`、`pnpm check`（web 69/513、agent 80 + 1 跳过、server 204/1173 + 21 跳过）、`pnpm build`、platform-smoke（Node 24/22）、verify-npm-pack --install（880 文件）、默认 npm 安装产物 PTY + start/status/stop + health/锁/端口、TUI PTY 15/15、Auth E2E 23/23、Prod E2E 23/23、Mock E2E 27/27（串行）、PM2 2/2、M3 POC 9 通过 / 3 跳过 | [M5-F2](specs/066-cross-platform/tasks.md#发布后跟踪-m5-f2linux-验证--修复不计入-m5-完成) |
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

- 当前 npm `latest` 为 `0.8.0`（registry 2026-12-19T08:50Z，tag `v0.8.0` → `3771f8c`，`gitHead=3771f8c`；889 文件 / 22.9 MB，stage id `61247424…`）。含 151：管理面仅 `host` / `port` 两项配置、按域名注册与启停 Passkey、TUI 分离 Passkey 管理与登录会话管理、数据库迁移 `0040` / `0041` 至 schema 41。发布前 `pnpm check` / `pnpm build` / `platform-smoke` / `verify-npm-pack --install` 通过；发布后从 registry 安装验证 `--version` 与空数据目录启动（`/api/health` 200、schema 41、`stop` 退出码 0）；仓库 `npm pack` 的 shasum / integrity / 文件数 / 解包大小与 registry 完全一致。
- 上一版本 `0.7.2`（2026-12-17T14:03Z，tag `v0.7.2` → `30fade8`，`gitHead=30fade8`；885 文件 / 22.4 MB，`dist.shasum=bd8d7bc1…`）。含 M5-F2/F3（Ubuntu 24.04 实机验证与 Linux 安装/关闭修复）、NV-6、148–150。
- 更早的 `0.7.1`（tag `v0.7.1` → `a7083e4`）含 147 停止后残余进程强制结束；`0.7.0`（tag `v0.7.0` → `ba532cc`）含 137–146 与 NV-1～NV-5；`0.6.2`（tag `v0.6.2` → `236c4f1`）起 registry 记录 `gitHead`，更早的 `0.6.1` 用预打 tarball 发布、无 `gitHead`，`0.6.0` 不是本仓库发布的，无 bump 提交，内容止于 132。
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
