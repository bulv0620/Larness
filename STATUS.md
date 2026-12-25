# STATUS

> 最后更新：2026-12-25
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-12.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

| 任务 | 分支 | 当前状态 |
|---|---|---|
| 暂无 | — | — |

阶段 6（159）与阶段 7（160）于 2026-12-24 在同一最终代码上联合验收并经人类负责人确认收口，见 [最近收口](#最近收口滚动保留最近-10-项) 与 [阶段 7 VA-12 验收记录](specs/160-web-visual-alignment/acceptance.md#va-12-双端集成与独立复核2026-12-24)。

## 阻塞与待确认


- **产品决策类待决项**：遥测（Q-006）、备份保留与清理前置（Q-010 / Q-034）、artifacts 删除（Q-011）、多语言 / 内置 TLS / Passkey 恢复（Q-012 / Q-013 / Q-016）、正式服务 `secretRef` 注入（Q-029）、`agent_events` 等保留期（Q-033）、解析隔离与视觉 OCR（Q-077 / Q-078）、checkpoint 事实面（Q-111）、`RESOURCE_LOCKED` 的 Web 提示（Q-114）仍未决，属产品决策而非验证缺口，按真实使用问题驱动，不阻塞当前范围。见 [遗留问题](docs/open-questions.md#待决)。
- **证据口径（2026-12-02 用户确认）**：116–120、122–125、128–133 的观感 / 实机项与 082/083、Q-039、TR-3 / TR-4 已由用户确认真机目视通过并从本节移出；原记录中未复跑的检查（完整 auth 套件、`test:e2e:prod`、Windows / Ubuntu、真实 Provider 长任务）不再作为阻塞，也不据此宣称已验证，需要时另开验证切片。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-25 | 162 TY-1 Web 排版与列表密度 | 调整共享空态、桌面文件树和管理菜单，保留手机触控尺寸。 | [验收](specs/162-web-typography/acceptance.md) |
| 2026-12-25 | 161 WP-10 | 用户确认阶段 8 全部完成。 | [验收](specs/161-web-ui-polish/acceptance.md) |
| 2026-12-25 | 161 WP-9 移动工作区底部间距与遮挡回归 | 完成并独立提交；手机五页 resource-panel 底部 padding 由 58+8+safe+28 改为 58+8+safe（94→66），内容可用底 750→778 与 tabbar top 对齐，删除 28px 额外空带；文件树滚动视口 698→726、滚底 README 可点（≥44）、Git 单行提交栏贴 tabbar 顶（gap 8 来自列表内边距）、终端外壳底=tabbar top、预览/服务同享预留；模拟 safe-area 24 时 padding=90、tabbar top 754；键盘缩小视口 390×520 时提交输入仍可见；新增 e2e/mobile-workspace-spacing 1 项，VA-7 旧 28px 断言改为 footer 底=tabbar top（±1）；`pnpm check`（Web 1110 / Agent 80+1 / Server 1384+15）、build、Mock 49/49、Auth 92/92、前后 5 页截图与测量 | [161](specs/161-web-ui-polish/acceptance.md#wp-9-移动工作区底部间距与遮挡回归2026-12-25) |
| 2026-12-25 | 161 WP-8 Git 头部、双分组更改页、提交栏与手机历史 | 完成并独立提交；Git 头只留分支/同步/更多菜单（拉取、推送、刷新）+ 更改/历史两个入口，删去暂存区 Tab 与计数；更改页固定 mode=all 显示 已暂存 → 未暂存 两组（同路径双组、移动端扁平行），提交区底部固定为 32px 单行输入+提交按钮（多行草稿仍按行数展开，不截断），仅提交已暂存内容；手机历史展开长 subject 换行可读、行 padding/主区 padding/列表间隙/末尾留白收紧且文件行仍 44px；真实 Auth 同路径暂存+未暂存、提交后工作树保留未暂存字节、长分支窄分栏头部无溢出、菜单/分支可达；长历史手机验证；`pnpm check`（Web 1110 / Agent 80+1 / Server 1384+15）、build、Mock 48/48、Auth 92/92、视觉 17/17 + 6 截图 | [161](specs/161-web-ui-polish/acceptance.md#wp-8-git-头部双分组更改页提交栏与手机历史2026-12-25) |
| 2026-12-25 | 161 WP-7 文件标签与树工具栏 | 完成并独立提交；桌面文件标签从 44px 顶栏移到右侧编辑区顶部 `.res321-file-editor-head`，文件动作（定位/刷新/保存）同排、顶栏移除重复文件上下文与「关闭当前文件」（关闭仍走 Tab 的 X + 脏稿确认）；文件树与 Demo 树删除 scope 行/移动端当前路径面包屑，只留 sticky 工具栏，路径仍可从 Tab title/底部/移动端编辑器查看；窄分栏 5 标签溢出箭头可切换、长文件名省略并 title 全路径、1440 顶栏无溢出、移动端已打开条/返回文件/对话保留；新增 e2e/file-tabs 3 项与真实 Auth WP-7 长路径多文件测试，`pnpm check`（Web 1109 / Agent 80+1 / Server 1384+15）、build、Mock 46/46、Auth 90/90、视觉 22/22 断言 + 7 截图 | [161](specs/161-web-ui-polish/acceptance.md#wp-7-文件标签与树工具栏2026-12-25) |
| 2026-12-25 | 161 WP-6 工作区全宽入口、侧栏项目与设置居中 | 完成并独立提交；全宽按钮只在资源区顶栏右上保留一个（对话头部的“工作空间全宽/返回分栏”移除），展开/返回仅 1 个入口且恢复分栏；项目行去 ChevronRight 与 `.ws321-project-chev`，保留整行点击、Enter/Space、aria-expanded、拖拽与新建按钮；设置各页根容器 `mx-auto` 居中（1440 左右各 204、1280 各 124、1024 满宽）、内部标题/列表左对齐，更新连接详情相对居中守卫；新增 `e2e/workspace-polish.spec.ts` 与 2 个单测守卫；`pnpm check`（Web 1109 / Agent 80+1 / Server 1384+15）、`pnpm build`、Mock 43/43、Auth settings-alignment 2/2、视觉 19/19 断言 + 7 截图 | [161](specs/161-web-ui-polish/acceptance.md#wp-6-工作区全宽入口侧栏项目与设置居中2026-12-25) |
| 2026-12-24 | 161 WP-5 会话标题异常入口与故障恢复 | 完成并独立提交；持续异常统一收进会话标题旁红色圆形感叹号（桌面 28 / 手机 44），点击打开桌面锚定面板或手机底部弹层，按来源列出实时通道、会话内容、工作区（加载/刷新）、本机服务的最新状态、影响与各自重试；同源去重、独立故障不按文案合并；Esc 焦点回入口、切会话关闭不串、恢复后清除；移除 reconnect-banner、session-load-error 卡与有标题时的 workspace 横幅/侧栏错误，HomeRoute 后台登录态提示并入同一入口，无标题页面保留独立恢复入口；新增 4 项异常单测，`pnpm check`（Web 1107 / Agent 80+1 / Server 1384+15）、`pnpm build`、Mock 40/40、Auth phase3 29/29 + 定向 16/16、视觉 15/15 断言 + 6 截图 | [161](specs/161-web-ui-polish/acceptance.md#wp-5-会话标题异常入口与故障恢复2026-12-24) |
| 2026-12-24 | 161 WP-4 新聊天项目、加号菜单与会话输入区 | 完成并独立提交；新聊天项目统一放到输入框上方（桌面 32 / 手机 44），工具行只留加号+模型，加号打开消息选项面板（上传文件、联网搜索开关、审批策略二级列表；桌面锚定 popover + 手机底部弹层，选中态、返回与焦点恢复，完全自主风险确认保留），移除输入框统计显示与 dock 分割带/多余留白但保留统计记录与查询；浏览器 12/12 视觉断言 + 10 张截图；`pnpm check`（Web 1103 / Agent 80+1 / Server 1384+15）、`pnpm build`、Mock E2E 40/40、定向 Auth 44/44 | [161](specs/161-web-ui-polish/acceptance.md#wp-4-新聊天项目加号菜单与会话输入区2026-12-24) |
| 2026-12-24 | 161 WP-3 统一空态并核对按钮权限 | 完成并独立提交；`EmptyState` 去副文并统一居中图标/短句/可选单按钮，覆盖自动化、运维、模型、搜索、记忆、文件/预览/服务/终端、Git/Diff、传输、侧栏与选择器；区分空数据/加载失败/403 权限/停用状态，Git 失败改为带重试错误态，核对创建与操作按钮权限；生产构建真实浏览器双端浅深 35 场景/43 空态实例居中偏差 0px、无副文、最多 1 按钮、无溢出；`pnpm check`（Web 1101 / Agent 80+1 / Server 1384+15）、`pnpm build`、定向 Auth 18/18+3/3+6/6 | [161](specs/161-web-ui-polish/acceptance.md#wp-3-统一空态与权限区分2026-12-24) |
| 2026-12-24 | 161 WP-2 启动动画与浏览器图标 | 完成并独立提交；启动占位改为 V3.2.1 折叠页品牌容器与轻微明暗呼吸（无强制等待、减少动效静态、失败重载、15s 超时），favicon 统一为新品牌图标并以 `?v=2` 跳过旧缓存、静态响应 `no-cache`；生产构建浏览器检查双端浅深与减少动效、启动居中 0px、加载后隐藏；`pnpm check`（Web 1099 / Agent 80+1 / Server 1384+15）、`pnpm build`、startup Auth/Prod E2E 各 4/4 | [161](specs/161-web-ui-polish/acceptance.md#wp-2-启动动画与浏览器图标2026-12-24) |

> 更早的收口记录见 [2026-12](docs/log/2026-12.md) 与 [2026-11](docs/log/2026-11.md) 历史状态日志。

## 环境与验证基线

原记录（2026-11-11）为「本机没有独立 `node`，`node` 由 Electron 内置的 v24.21.0（ABI 149）充当」，完整 server 套件稳定为 **73 个失败 / 19 个文件**（部署、命令、脚本、终端、预览、服务等需要真实 `node` 子进程或 PTY 的用例）。

**该基线已作废（2026-11-16 修订）**：在装有独立 `node`（v24.19.0 / pnpm 10.34.9）的环境串行复跑，server 151 个文件全部执行，仅 1 处 `git/manager` 用例超时（单独复跑 15 秒通过，属既有脆用例），无环境性失败；`apps/web` 246 项、6 个包 `tsc --noEmit`、`biome ci` 全通过。**今后同类失败按真实回归排查，不再视为常态。**

**Ubuntu 24.04 基线（2026-12-06）**：Ubuntu 24.04.2 LTS x64 / Node 24.23.0 / npm 11.21.3 / pnpm 10.34.9；`pnpm check` 退出码 0（Web 69 文件 / 513 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 204 文件 / 1173 通过 / 21 跳过），`pnpm build`、platform-smoke、npm pack 安装与真实 PM2 通过。Node 22.23.5 通过平台冒烟。默认并行的 Mock E2E 在本机有既有加载时序抖动，验收使用串行 `--workers=1`（27/27）；Auth / Prod E2E 本身串行（各 23/23）。

**2026-12-24 阶段 6/7 联合验收基线（macOS arm64）**：Node 24.22.2 / pnpm 10.34.9 / Playwright 1.65.0 Chromium；`pnpm check`、`pnpm build`、Mock E2E 33/33、Auth E2E 87/87、Prod E2E 87/87 通过；最终联合记录与未测项见 [160 VA-12](specs/160-web-visual-alignment/acceptance.md#va-12-双端集成与独立复核2026-12-24)。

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
| Web 重构 | 153–160 | `done` | 阶段 0–5 及纠偏于 2026-12-23 前完成；阶段 6（159）与阶段 7（160）于 2026-12-24 联合验收收口，见 [160 VA-12](specs/160-web-visual-alignment/acceptance.md#va-12-双端集成与独立复核2026-12-24) |
| 切片 | 068 / 072 / 073 / 074 / 076 / 077 / 078 / 081 / 082 / 083 / 084 / 088 / 089 / 090 / 091 / 092 / 093 / 094 / 095 / 096 / 097 / 098 / 099 / 100 / 101 / 102 / 104 / 107 / 109 / 110 / 111 / 112 / 125 | `done` | UI 修复、错误预算、上下文预算、成果呈现、文件浏览、模型连接、Git 工作流、Agent 内核、项目服务与 service-ops、Profile 收敛与用量、文档与图片附件、前缀缓存、Provider 重试、工具结果回放、搜索忽略、工具面、操作日志、单一模式、命令审批、流式读取、基准系列、项目外读取、审批默认、停止呈现、服务生命周期命令、写屏障结算与 `larness unlock`；103 / 105 / 106 为 `dropped`（实机回退，代码已撤销） |
