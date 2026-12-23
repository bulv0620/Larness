# STATUS

> 最后更新：2026-12-23
> 规格入口见 [规格与工程入口](specs/README.md)。待决事项和未验证范围见 [遗留问题](docs/open-questions.md)。
> **本文件只记录当前状态**（进行中、阻塞、当前有效基线）。已收口任务的明细不进这里，见 [历史状态日志](docs/log/2026-12.md) 与各切片的 `tasks.md` / `acceptance.md`。

## 当前进行中

- **160 Web 重构阶段 7（active）**：已完成[双端视觉审计](specs/160-web-visual-alignment/acceptance.md)，[规格](specs/160-web-visual-alignment/spec.md)与[任务](specs/160-web-visual-alignment/tasks.md)及 P1–P4 已确认。分支 `task/160-web-visual-alignment`；**VA-4 桌面协作分栏与文件编辑与 VA-2 项目、模型与策略选择器已于 2026-12-23 完成并分别独立提交**（VA-4 见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-4-桌面协作分栏与文件编辑2026-12-23)；VA-2 桌面 224/368 锚点避让与选中行、手机共用全宽 BottomSheet、模型二级返回与策略确认焦点回收，实测与偏差见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-2-项目模型与策略选择器2026-12-23)）。**VA-5 手机文件导航、编辑和传输已于 2026-12-23 完成并独立提交**（路径面包屑、已打开文件条与 52px 行，移动编辑器合并头部、脏稿保存/失败重试与关闭确认，传输队列与已打开视图名称，见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-5-手机文件导航编辑和传输2026-12-23)）。**VA-6 Git 变更与差异已于 2026-12-23 完成并独立提交**（更改/暂存区/历史三段、桌面头部合并分支统计与分段、移动分支统计置顶与平铺文件行、暂存区提交区下置、Diff 头部合并/移动紧凑返回与摘要、真实增删统计与深色可读、返回恢复选中与滚动，见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-6-git-变更与差异2026-12-23)）。**VA-8 预览与开发服务已于 2026-12-23 完成并独立提交**（桌面预览窗口 Tab 并入 54px 工作区头部、38px 单行紧凑地址/标签栏、12px 内边距与 14px 圆角外框，移动预览 52px 单行紧凑工具栏 + 预览标签菜单与预览列表箭头，移动「临时开发服务」列表与独立详情子页（身份 / 普通操作 / 独立停止警示行 / 实时日志子页），停止确认绑定目标与未登记目标拒绝，见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-8-预览与开发服务2026-12-23)）。**VA-3 对话时间线与执行反馈已于 2026-12-23 完成并独立提交**（待处理问答/审批卡移入时间线正文、自动滚动与多审批/解析/停止/重连焦点回收；问题卡标题/倒计时/选项与主操作左置；审批按命令/补丁等类型显示标题、真实命令/风险/facts/有效至并保留详情展开；计划头与真实步骤 detail、等待/停止/失败标记；中性/危险结算块；文档流重连横幅；紧凑用量行进入停靠区内边距；保留结果入口，见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-3-对话时间线与执行反馈2026-12-23)）。**VA-1 首页、导航与认证回归已于 2026-12-23 完成并独立提交**（首页资源默认收起/展开测试与 stage3 采集前置修正，桌面标题/输入 y317.5/379.5 与工具顺序、手机标题 30/38 与首屏位置、抽屉导航分组/标签行/底部主机与退出可达，登录与帮助回归，见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-1-首页导航与认证回归2026-12-23)）。**VA-7 终端视图与快捷键已于 2026-12-23 完成并独立提交**（桌面 12px 内缩/14px 圆角/1px 边框终端外壳、外壳内 46/52px Tab 行与 44px 移动 Tab、xterm 13px 与移动 12×14 内边距、移动快捷键 44px/6×10 与输入权状态条、底部 94px 净空与 28px 间隙；只读租约/隐藏/关闭未确认生命周期与 ResizeObserver 尺寸同步测试，真实 PTY 保持，见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-7-终端视图与快捷键2026-12-23)）。**VA-9 设置与连接层级已于 2026-12-23 完成并独立提交**（P3 连接详情/添加连接独立二级页与列表滚动/焦点恢复、统一表单弹窗间距与关闭焦点回收、外观移动单选圆点与说明、联网搜索紧凑启用行/说明/单行动作菜单、记忆筛选预算单卡收敛、退出确认遮罩与双端尺寸、凭据脱敏与真实 E2E，见[验收记录](specs/160-web-visual-alignment/acceptance.md#va-9-设置与连接层级2026-12-23)）。下一项 VA-10 就绪。159 保持 review，WCL-6 与 VA-12 最后联合验收收口。

- **159 Web 重构阶段 6：兼容清理与整体验收（review 待人类最终确认）**：分支 `task/159-web-ui-closure`，实施基线 `ac7c2dd0`（实现提交 `1e3e5316`～`4b2bd099`）。WCL-1 修复导航/window 坏值迁移；WCL-2 清理无消费者旧组件/窗口动作；WCL-3 清理无引用样式/旧 token 并保留共享控件 legacy 默认；WCL-4 移除 Web 7 项无用直接依赖（含 `react-rnd`）；WCL-5 新增真实服务跨模块未保存内容连续性 E2E；WCL-6 完成 A1–A8、`pnpm check`、`pnpm build`、Mock 27/27、Auth 77/77、Prod 77/77、3 张代表截图、秘密扫描与 Git 反向应用只读预检。保持 `review`，未推送/合并/发布/改版本/打 Tag。详见 [验收记录](specs/159-web-ui-closure/acceptance.md)。

[153 Web 会话与资源连续性](specs/153-web-shell-continuity/spec.md) 阶段 0、第二轮 WC-7～WC-10 与第三轮 WC-11a/WC-11b 均已完成，见 [验收记录](specs/153-web-shell-continuity/acceptance.md)。[ADR-085](docs/adr/ADR-085-web-presentation.md) 的 D1–D4 已确认。

[154 Web 重构阶段 1：设计系统、公共组件与认证页面](specs/154-web-design-system-auth/spec.md) 已于 2026-12-21 由人类负责人确认最终独立审查通过并正式收口：接受设计系统、公共组件与认证页面以及统一文案设计原则；真实设备未验证项按 Q13 保留至发布前补验（见 [acceptance §14](specs/154-web-design-system-auth/acceptance.md#14-阶段-1-最终确认2026-12-21)）。规格状态 `done`；未合入 `main`、未发布。

[155 Web 重构阶段 2：导航体系、管理空间与设置模块](specs/155-web-navigation-settings/spec.md) 于 2026-12-21 经人类负责人确认验收通过，NAV-1～NAV-10 均为 `done`，真机补验范围见 [验收记录](specs/155-web-navigation-settings/acceptance.md)。

## 阻塞与待确认


- **产品决策类待决项**：遥测（Q-006）、备份保留与清理前置（Q-010 / Q-034）、artifacts 删除（Q-011）、多语言 / 内置 TLS / Passkey 恢复（Q-012 / Q-013 / Q-016）、正式服务 `secretRef` 注入（Q-029）、`agent_events` 等保留期（Q-033）、解析隔离与视觉 OCR（Q-077 / Q-078）、checkpoint 事实面（Q-111）、`RESOURCE_LOCKED` 的 Web 提示（Q-114）仍未决，属产品决策而非验证缺口，按真实使用问题驱动，不阻塞当前范围。见 [遗留问题](docs/open-questions.md#待决)。
- **证据口径（2026-12-02 用户确认）**：116–120、122–125、128–133 的观感 / 实机项与 082/083、Q-039、TR-3 / TR-4 已由用户确认真机目视通过并从本节移出；原记录中未复跑的检查（完整 auth 套件、`test:e2e:prod`、Windows / Ubuntu、真实 Provider 长任务）不再作为阻塞，也不据此宣称已验证，需要时另开验证切片。

## 最近收口（滚动保留最近 10 项）

| 日期 | 任务 | 结果 | 记录 |
|---|---|---|---|
| 2026-12-23 | 160 VA-9 设置与连接层级 | 完成并独立提交；P3 独立连接详情/添加页与列表位置/焦点恢复、统一表单弹窗间距与焦点回收、外观移动单选圆点与说明、联网搜索紧凑启用行与单行菜单、记忆单卡紧凑筛选/预算、退出确认尺寸与无模糊遮罩、凭据脱敏；单测 1088/Mock E2E 33/33/新真实 Auth 2/2+m1 5/5+web-search 1/1/partial 视觉 11 状态/check 通过 | [160](specs/160-web-visual-alignment/acceptance.md#va-9-设置与连接层级2026-12-23) |
| 2026-12-23 | 160 VA-7 终端视图与快捷键 | 完成并独立提交；桌面 12px 内缩圆角终端外壳、Tab 行/Tab 样式与 xterm 13px、移动 52px Tab 栏/44px 快捷键/输入权状态条/94px 底部净空与 28px 间隙、只读租约/隐藏/关闭未确认与尺寸同步测试；单测 1084/Mock E2E 33/33/定向 Auth 4 项/partial 视觉 6 状态通过 | [160](specs/160-web-visual-alignment/acceptance.md#va-7-终端视图与快捷键2026-12-23) |
| 2026-12-23 | 160 VA-1 首页、导航与认证回归 | 完成并独立提交；首页资源默认收起/展开与 stage3 前置修正、桌面 y317.5/379.5 与工具顺序、手机 30/38 与首屏、抽屉分组/底部可达、登录帮助回归；单测 1078/Mock E2E 33/33/auth-layout 1/1/partial 视觉 15 状态通过 | [160](specs/160-web-visual-alignment/acceptance.md#va-1-首页导航与认证回归2026-12-23) |
| 2026-12-23 | 160 VA-3 对话时间线与执行反馈 | 完成并独立提交；待处理问答/审批卡移入时间线正文并补焦点回收，问题卡/风险摘要/计划/结算块/文档流重连/紧凑用量行对齐，保留倒计时、重试条件与结果入口；单测 1077/Mock E2E 31/31/phase3 Auth 29/29/commands+conversation 3/3/partial 视觉通过与 `pnpm check` | [160](specs/160-web-visual-alignment/acceptance.md#va-3-对话时间线与执行反馈2026-12-23) |
| 2026-12-23 | 160 VA-8 预览与开发服务 | 完成并独立提交；桌面预览窗口 Tab 并入 54px 头部/38px 单行地址标签栏/14px 圆角外框、移动预览 52px 单行工具栏与标签菜单/列表箭头、移动开发服务列表与独立详情（身份/普通操作/独立停止行/日志子页）、停止确认绑定目标与未登记目标拒绝；单测 1068/Mock E2E 31/31/phase4 Auth 6/6/partial 视觉 14 状态通过与 `pnpm check` | [160](specs/160-web-visual-alignment/acceptance.md#va-8-预览与开发服务2026-12-23) |
| 2026-12-23 | 160 VA-6 Git 变更与差异 | 完成并独立提交；更改/暂存区/历史三段、桌面头部合并分支统计与分段、移动分支统计置顶与平铺文件行、暂存区提交区下置、Diff 头部合并/移动紧凑返回与摘要、真实增删统计与深色可读、返回恢复选中与滚动；单测 1060/Mock E2E 31/31/目标 Auth 5 项/partial 视觉通过与 `pnpm check` | [160](specs/160-web-visual-alignment/acceptance.md#va-6-git-变更与差异2026-12-23) |
| 2026-12-23 | 160 VA-5 手机文件导航、编辑和传输 | 完成并独立提交；路径面包屑与已打开文件条分层、工具收拢到快速打开/传输/更多、52px 行、编辑器头部合并与长路径换行、脏稿保存失败重试与关闭请求、传输子页与视图弹层；单测 1048/Mock E2E 31/31/目标 Auth 5 项/partial 视觉通过与 `pnpm check` | [160](specs/160-web-visual-alignment/acceptance.md#va-5-手机文件导航编辑和传输2026-12-23) |
| 2026-12-23 | 160 VA-2 项目、模型与策略选择器 | 完成并独立提交；桌面锚点避让/224/368 宽/选中行、手机全宽 BottomSheet 26px 顶角/安全区、模型二级返回与策略确认焦点回收；单测 1037/Mock E2E 31/31/目标 Auth 14 项通过 | [160](specs/160-web-visual-alignment/acceptance.md#va-2-项目模型与策略选择器2026-12-23) |
| 2026-12-23 | 160 VA-4 桌面协作分栏与文件编辑 | 完成并独立提交；P1 440px/手动宽度优先/双击复位、头部文件 Tab 与操作合并、236px 文件树、代码 y74/13px/21px、浅深表面一致；单测/目标 E2E/partial 视觉通过 | [160](specs/160-web-visual-alignment/acceptance.md#va-4-桌面协作分栏与文件编辑2026-12-23) |
| 2026-12-23 | 157 RES-8 阶段 4 资源工作区 | 人类负责人确认验收通过，正式收口 | [最终确认](specs/157-web-resources/acceptance.md#10-最终确认) |

> 更早的收口记录见 [2026-12](docs/log/2026-12.md) 与 [2026-11](docs/log/2026-11.md) 历史状态日志。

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
