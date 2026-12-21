# 154 验收记录 · Web 重构阶段 1（设计系统、公共组件与认证页面）

> 历史记录中的提交号和证据路径对应验收当时的版本。批量截图与 JSON 已改为本地生成，见 [验收产物](../README.md#验收产物)。本阶段的新输出位于 `.artifacts/visual/154/`。

- 日期：2026-12-21
- 分支：`refactor/web-ui`
- 规格：[spec.md](spec.md)（Q1–Q15 于 2026-12-20 确认，状态 `active`）· 计划：[plan.md](plan.md) · 任务：[tasks.md](tasks.md) · 视觉验收方案：[visual-acceptance.md](visual-acceptance.md)
- 阶段 0 基线：`0f6c0d2`（`main`）；旧视觉源码在 DS-1 基线提交 `6f71609` 上与 `0f6c0d2` 一致；旧认证转历史对照，旧工作区/资源/旧共享组件仍以 DS-1 production build 基线为准。
- 阶段 1 实现提交：DS-1 `05450b9` → DS-2 `0158a46` → DS-3a `820494e` → DS-3b `69b4353` → DS-4 `03e44e2` → DS-5a `6e5a85b` → DS-5b `729e4a1` → DS-6 `e8f0eca` → DS-7 `8760bc7`；DS-8 验收记录与证据由原 DS-8 验收提交收口（工程验证完成，**Review 4 人工签核待完成**）；2026-12-21 独立审查后收尾调整：`52afa37`（明确认证失效修复与回归测试）+ 文案/规范/证据提交（本文件所在提交），详见 §13。
- 运行环境：macOS `darwin 27.0.0 arm64`；Node `v24.22.2`；pnpm `10.34.9`；Playwright `1.65.0`；Chromium `158.0.8127.18`；locale `zh-CN`；timezone `Asia/Shanghai`；DPR `1`；reduced motion `reduce`；固定时间 `2026-12-20T10:00:00.000Z`；系统字体（`document.fonts.ready` 等待）；production build 采集。
- 冻结原型：`docs/prototypes/ui-redesign/v3.2.1` 未修改（`git diff 0f6c0d2..HEAD -- docs/prototypes/ui-redesign/v3.2.1` 为空）；原型参考仅 L1 登录默认与 R9 帮助展开（九个正式视口 × light/dark，共 36 张，见 `evidence/baseline/`）。
- 边界：本轮未新增业务功能、依赖、生产路由、Demo 入口、服务端/数据库/配置/契约修改；未合并 `main`、未推送、未发布，未开始阶段 2。

## 1. 最终门禁结果

| 检查 | 命令 | 最终结果 | 备注 |
|---|---|---|---|
| 整仓检查 | `pnpm check` | **通过**：biome；typecheck；Web **113 文件 / 711 项**；Agent **8 文件 / 80 通过 + 1 跳过**；Server **229 文件 / 1383 通过 / 15 跳过** | 见下“偶发失败记录”；未跳过/放宽断言 |
| 构建 | `pnpm build` | **通过**：server 四入口 + web（既有 chunk 体积提示，不阻断） | 构建产物仅用于验证，不提交 |
| Mock E2E | `pnpm test:e2e` | **28/28 通过**（16.6s） | Playwright Chromium + Mock 工作区 |
| 真实 Server Auth E2E | `pnpm test:e2e:auth` | **28/28 通过**（5.0m） | 含 `auth-layout.spec.ts`、`auth.spec.ts`、`startup.spec.ts` 与既有 24 项；真实 Server + 虚拟认证器 |
| 生产构建 E2E | `pnpm test:e2e:prod` | **28/28 通过**（3.1m） | 真实 Server + built web dist |
| 最终认证视觉矩阵 | `node scripts/visual-auth.mjs --review-final` | **通过**：508/508 状态两次采集 SHA-256 一致；0 几何失败；无未声明请求/WS | `evidence/final/manifest.json` |
| 几何/对比度报告 | `node scripts/build-geometry-report.mjs` | **通过**：508 状态 + 62 项对比度检查 0 失败 | `evidence/final/geometry-report.json` |
| C1 组件隔离展示 | `node scripts/visual-auth.mjs --capture-showcase --round c1 --sections ...` | **通过**：54/54 状态稳定（9 分区 × 1440/390/320 × light/dark） | `evidence/c1/manifest.json` |
| M3 长域名额外展示 | `node scripts/visual-auth.mjs --capture-showcase --round m3 --sections auth-m3` | **通过**：6/6 状态稳定（320/390/1440 × light/dark） | `evidence/m3/manifest.json` |
| 旧页面/旧共享组件基线 | `node scripts/visual-auth.mjs --compare-baseline --skip-build` | **通过**：58 项比较 `changed_pixels=0` / `max_channel_diff=0` | 旧认证 12 项为 DS-6/7 前历史基线，不参与当前 0 像素对比 |
| 真实双来源 L3+L4 | `pnpm --filter @larness/server exec tsx ../../scripts/verify-dual-source.ts` | **通过**：15 项真实 Server + TLS 来源边界 + 虚拟认证器检查全部通过；临时数据目录已删除；退出码 0 | `evidence/dual-source/report.json` |
| 回退演练 | 临时 git worktree 逆序 `git revert --no-commit` | **通过**：DS-7→DS-1 及规格确认提交共 10 个提交逐一回退后工作树精确等于父提交；worktree 已删除 | 未改 `main`/用户数据/服务端资源 |
| 秘密扫描 | 证据文本/PNG 元数据扫描 + 真实 E2E 秘密断言 + 双来源脱敏输出 | **通过**：16 个文本证据与 900 张 PNG 扫描 0 命中；报告无 Cookie/Token/配对码/真实主机信息 | 合成占位白名单见 §8 |

过程记录：开发期间 `pnpm check` 曾偶发命中既有服务端并发/时间敏感用例（`m2-poc.test.ts` watcher 15s 超时、`resources/previews.test.ts` 到期用例），单文件复跑与随后全量 `pnpm check` 均通过；本轮没有跳过、删除或放宽任何测试/断言。最终候选上记录的整仓门禁为通过。

## 2. 验收场景 A1–A9

| 场景 | 结果 | 自动化/视觉/真实证据 | 说明 |
|---|---|---|---|
| A1 已登录与登录主流程 | 通过（自动化 + Chromium + 真实 Server） | `auth.test.tsx`、`auth-layout.test.tsx`、`auth-continuity.test.tsx`、`e2e-auth/auth.spec.ts`、`e2e-auth/auth-layout.spec.ts`、`scripts/verify-dual-source.ts`；M1 L1 | 不自动请求 pairing/options；登录成功进入工作区；取消/失败不转注册；重试新 challenge；真实 L1 几何/焦点/主题/字段错误通过 |
| A2 真实注册、配对与 enroll 流程 | 通过（自动化 + 真实 Server L4） | `auth.test.tsx`、`auth-states.test.tsx`、`e2e-auth/auth.spec.ts`、`e2e-auth/auth-layout.spec.ts`、`scripts/verify-dual-source.ts`；M1/M2 R1–R8 | 显式申请仅一次；刷新不申请；轮询 2s；配对码/FieldError；enrollment options/verify；双击防重；真实 Server 流程完整 |
| A3 访问提示、服务不可用与异常入口 | 通过（自动化 + 真实 Server） | `auth-layout.test.tsx`（A1–A4、S1/L4）、`auth.test.tsx`、`auth-continuity.test.tsx`、`auth-states.test.tsx`（S-28、HTTPS_REQUIRED）、`startup.spec.ts`、`scripts/verify-dual-source.ts`；M2 A1–A4/M1 S1 | 四类 AccessNotice 不查 session/不建 WS；首次 bootstrap/session 失败安全错误页 + 重试；无异常原文；真实停用来源显示 A4 |
| A4 主题、设计变量与公共组件 | 通过（自动化 + 浏览器检查 + C1） | `designTokens.test.ts`、`ThemeProvider.test.tsx`、各 `components/ui/*.test.tsx`、`evidence/review-1/browser-token-report.md`、`evidence/c1/`、`evidence/final/geometry-report.json`（62 对比度检查） | Q14 颜色/边界已实现；系统 light/dark 解析一致；Portal/Dialog/Toast 继承主题；C1 覆盖全部组件组；对比度按用途分类 0 失败 |
| A5 渐进兼容与旧页面基线 | 通过 | DS-1 基线 106 张；最终 `--compare-baseline` 58/58 0 像素差异；旧 `tokens.css`/legacy 默认未改；`e2e` 28/28、旧测试全部保留 | 仅旧认证按 DS-6/7 有意变化并转历史；旧工作区/资源/旧共享组件 0 差异 |
| A6 可访问性、键盘、移动与视觉验收 | 通过（Chromium 自动化；真机见 §9 待发布前验证清单） | `auth-layout.test.tsx`、`auth-states.test.tsx`、`e2e-auth/auth-layout.spec.ts`、M1–M3 508 状态 + geometry-report、C1、辅助焦点/安全区检查、并排图 `evidence/review-3/side-by-side/`、`evidence/ds-7/side-by-side/` | 几何硬约束、焦点顺序/环、ARIA、44px、触控、200% 模拟布局、软键盘/横屏/安全区模拟、320 长文案、深浅/系统均通过；人工 Review 4 仍待签核 |
| A7 安全边界、无秘密与失败关闭 | 通过 | `auth.test.tsx` 安全/调用次数断言、`AppShell.baseline.test.tsx` A7/A8、`auth-continuity.test.tsx`、`auth-layout.spec.ts` 秘密扫描、`verify-dual-source.ts` 脱敏/无受限请求/无自动注册、证据秘密扫描 | 不改认证协议/Cookie/CSRF/RP 边界；未授权不挂工作区/不建 WS；证据 0 秘密命中 |
| A8 会话查询失败、后台刷新与阶段 0 连续性 | 通过 | `auth-continuity.test.tsx` 6 项、`auth-layout.test.tsx` S1、`AppShell.baseline.test.tsx`、`WorkspaceRuntime.test.tsx`、`auth-layout.spec.ts`、三套 E2E | 首次失败不挂工作区；已登录后台临时失败保持 DOM/草稿/附件/文件草稿/窗口/WS 且不丢状态；连续失败一条去重 Toast；online 合并重验一次；明确 UNAUTHENTICATED 清理 |
| A9 双来源、RP 边界与凭据撤销 | 通过（L3+L4 真实 Server + 真实来源边界 + 虚拟认证器） | `scripts/verify-dual-source.ts` 15 项；`e2e-auth/auth-layout.spec.ts`；`e2e-auth/auth.spec.ts`；服务端现有 `cross-host-proxy`/`service` 测试随 `pnpm check` 通过 | 见 §5/§6：独立 RP、候选、停用/重启用、同 hostname 不同端口、跨 RP 统一失败、部分/最后/已登录撤销、撤销+停用、无自动请求/无工作区泄漏；L1/L2 仅作辅助 |

## 3. 认证 28 状态映射证据（S-01–S-28）

> 组件/状态结果均来自最终候选上通过的测试；视觉状态由 `evidence/final/manifest.json` 的 M1–M3 矩阵覆盖（M1 L1/R1/S1 九视口 × 四主题；M2 其余状态九视口 light/dark 及 390/1440 system-light/system-dark；M3 特殊尺寸 26 项）。

| 状态 | 结果 | 主要证据 / 说明 |
|---|---|---|
| S-01 已登录 | 通过 | `auth.test` 旧路由 `/`、`/login`、`/pair` 有效会话进工作区；`auth-continuity` 后台 session/bootstrap 失败保留工作区 DOM/草稿/附件/文件草稿/窗口/WS + online 重验；`AppShell.baseline` A7/A8、`WorkspaceRuntime`、三套 E2E |
| S-02 未登录 | 通过 | `auth-layout` L1/L2、`startup.spec`、`auth.test` 不自动请求；M1 L1/M2 状态 |
| S-03 当前来源无有效凭据 | 通过 | `auth.test` 空 RP/撤销；`auth-states` R1/R2；`verify-dual-source` B 撤销最后凭据 → R1；M1 R1/M2 R2 |
| S-04 当前来源已有 Passkey | 通过 | `auth.test` 登录/取消/no-match/challenge 重试；`auth-layout` L1/L2/L3；`verify-dual-source` A L1；M1 L1 + 原型并排 |
| S-05 首次注册 | 通过 | `auth.test` 刷新不请求/双击一次；`auth-states` R1；`verify-dual-source` B 已启用无凭据 → R1；M1 R1 |
| S-06 显式申请注册 | 通过 | `auth-states` R3（52/loading/aria-busy/无重复）；`auth.test` 双击仅一次；M2 R3 |
| S-07 等待本机批准 | 通过 | `auth.test` 等待/恢复/拒绝/过期；`auth-states` R4（短编号 32/40 mono + 有效期 + 无凭据无按钮）；`e2e-auth/auth.spec.ts` 真实 `[data-request-id][data-stage='waiting']`；M2 R4 |
| S-08 输入配对码 | 通过 | `auth.test` 兑换；`auth-states` R5/R6；`e2e-auth/auth-layout.spec.ts` 真实输入 52/12/mono20/28；`auth.spec` 真实兑换；M2 R5 |
| S-09 配对码错误 | 通过 | `auth-states` R6（就地 FieldError、aria-invalid/describedby、保留输入、焦点、Toast 无泄漏、修改清除）；`auth-layout.spec.ts` 真实 `CODE_INVALID`；M2 R6 |
| S-10 配对码过期 | 通过 | `auth.test` 过期重新申请/返回登录；`auth-states` R8 面板/清 storage/显式再申请 + ENROLLMENT_EXPIRED → R8；M2 R8 |
| S-11 注册被拒绝 | 通过 | `auth.test` 拒绝；`auth-states` R8 denied 面板/仅显式重新申请；`verify-dual-source`? 真实非必需；M2 R8 |
| S-12 Passkey 创建中 | 通过 | `auth-states` R7 准备/就绪/创建中/取消重试/仅显式 options 重试；`auth.test` 创建防重；`auth.spec` 真实创建；M2 R7 三变体 |
| S-13 Passkey 登录中 | 通过 | `auth-layout` L2 按钮 disabled/aria-busy/高度不变/次注册与帮助禁用；M2 L2 |
| S-14 用户主动取消认证 | 通过 | `auth.test` 登录 cancel 不注册；`auth-states` 创建取消后重试不新增 pairing；M2 L3/R7 |
| S-15 登录失败与重试 | 通过 | `auth.test` no-match 新 challenge、challenge 失败可重试；`auth-layout` L3 Toast 重试/关闭/按钮恢复；M2 L3 |
| S-16 凭据不存在 | 通过 | `auth.test` PASSKEY_AUTH_FAILED 统一指引；`verify-dual-source` 真实错误凭据键失败统一 Toast、不泄漏细节、不自动注册；M2 L3 |
| S-17 浏览器不支持 WebAuthn | 通过 | `auth-layout` L4 无按钮/无请求/两段说明；`auth.test`；M2 L4 |
| S-18 当前访问来源不允许 | 通过 | `auth.test` 分类与仅提示；`auth-layout` A3/A4 无请求；`verify-dual-source` B disabled → A4 + 旧会话 401；M2 A3/A4 |
| S-19 HTTPS 环境不满足 | 通过 | `auth.test` LAN HTTP 分类；`auth-states` HTTPS_REQUIRED 安全 Toast/回 idle；`auth-layout` A3；M2 A3 |
| S-20 实例未初始化 | 通过 | `auth.test` 分类；`auth-layout` A1 标题/mono 命令/无按钮；M2 A1 |
| S-21 服务端不可用 | 通过 | `auth-continuity` 首次 bootstrap/session 失败安全页且不请求 session/不挂工作区、重试成功进认证/工作区；`auth-layout` S1 无原文/重试；`startup.spec`；M1 S1 |
| S-22 当前认证会话失效 | 通过 | `AppShell.baseline` A7；`auth-continuity` session 明确 401 卸载工作区并关闭 WS，收尾新增业务 401/来源失效/WS 认证关闭/网络失败/迟到结果/去重/认证流程隔离 10 项；`auth.test` 撤销后旧路由；真实 `auth.spec` 登出/撤销 |
| S-23 凭据撤销（P1-04） | 通过 | `auth-states` 最新 bootstrap 分支 + 无其他设备/数量/撤销详情；`auth-continuity` 当前会话失效卸载工作区；`verify-dual-source` 部分凭据→L1、最后凭据→R1、撤销+停用→A4、无自动申请/残留（见 §6）；`auth.spec` 真实最后一枚撤销 |
| S-24 不同 RP 的认证与注册边界 | 通过 | `auth.test` 候选/来源不匹配；`auth-states` 跨 RP 注册主导航；`verify-dual-source` A/B 独立 RP、A 已登录访问 B、同 hostname 不同端口、跨 RP 统一失败、B 候选显式申请；M2 R1/R2/L3 |
| S-25 启动/初始化检查中 | 通过 | `auth-states` 首次 session pending 不提前显示登录/注册/错误/工作区；`startup.spec` 启动波/暗色/reduced-motion/脚本与 bootstrap/session gate；`HomeRoute` pending 返回空由启动层覆盖 |
| S-26 注册窗口恢复 | 通过 | `auth-states` R7 enrollment_pending 恢复说明/自动 options/准备与创建中；`auth.test` 恢复等待不重复申请；M2 R7 |
| S-27 帮助说明展开/收起 | 通过 | `auth-layout` 键盘 Enter/Space、aria-expanded/controls、关闭 inert/aria-hidden、无请求；`auth-states` R1 帮助文案；`auth-layout.spec` 真实键盘 E2E；M1/M2 R9 + 并排图 |
| S-28 当前来源不可用兜底 | 通过 | `auth-states.test.tsx` 直接渲染 AuthScreen 异常组合：标题/说明、无按钮/无请求/无工作区；与 A4 共享壳 |
| S-18/S-19/S-20 组合 | 通过 | 同上；`AccessNotice` 保留分类逻辑与四类文案语义、无认证/业务请求 |

## 4. P1-01 连续性与会话失败边界（Q7/Q15）

- 首次 bootstrap 失败（无 data）：显示稳定安全错误页与重试；不请求 `/api/auth/session`、不请求业务 API、不建 WS；重试成功后进入对应登录/注册/访问提示/工作区状态（`auth-continuity.test.tsx` 第 1 项）。
- 首次 session 查询非 401 失败（无可用认证状态）：显示安全错误页，不误入登录表单/不挂工作区；重试成功按真实结果进入登录或工作区（`auth-continuity.test.tsx` 第 2/3 项）；失败文案不含底层异常原文/URL/堆栈（同时覆盖 Q8 与 `auth-layout.test.tsx` S1）。
- 已登录后台 session/bootstrap 临时失败：`HomeRoute` 有缓存 data 时不卸载 `WorkspaceHome`；`auth-continuity.test.tsx` 断言工作区 DOM 节点保持不变、composer 草稿、附件托盘、文件草稿、窗口状态全部保留、WebSocket 数量不变、无业务写请求重放；一次失败不打扰，连续失败只显示一条 v321 Toast，恢复后清除（Q15）。
- 网络恢复：监听 `online` 触发 bootstrap/session `refetchQueries(..., { cancelRefetch:false })` 合并重复触发；测试连续两次 `online` 只各发一次请求、无重复订阅/WS，恢复后清除连接提示；无新轮询、不自动重放写操作。
- 明确 `UNAUTHENTICATED`/401：session 返回明确未认证仍归 null，立即卸载工作区、卸载 `WorkspaceHome`/关闭 WS；`AppShell.baseline.test` A7/A8 与 `auth-continuity.test.tsx` 末项、`e2e-auth/auth.spec.ts` 撤销/登出共同覆盖；不以本地缓存作授权绕过。2026-12-21 收尾修复后进一步保证：明确失效（业务 401/来源访问失效/WS 1008 认证关闭/session 明确 401）立即清 CSRF、私有查询缓存与旧 session/bootstrap 缓存并只重验一轮；后续 session/bootstrap 网络失败显示安全错误页而非旧工作区；迟到旧结果不恢复失效状态；认证流程错误与普通 403 不误判（详见 §13 与 `auth-continuity.test.tsx` 新增 10 项）。
- 既有 153 连续性/权限测试未削弱：`AppShell.baseline.test.tsx`、`WorkspaceRuntime.test.tsx` 等随 `pnpm check` 全量通过；三套 E2E 28/28 全部通过。

## 5. P1-03 双来源证据分级与 L3+L4 结果

证据分级按 [visual-acceptance.md §4.2](visual-acceptance.md#42-验证证据分级)：
- **L1 组件级合成数据**：`auth.test.tsx`/`auth-layout.test.tsx`/`auth-states.test.tsx`/`auth-continuity.test.tsx` 的 route mock/合成 bootstrap/session；辅助 UI 状态、无自动请求、存储/ARIA/边界断言；不单独证明真实来源/RP/Cookie。
- **L2 浏览器 route mock**：`scripts/visual-auth.mjs` 的 production build 认证状态矩阵（508 状态）与 C1/M3；用于确定性视觉/几何/稳定性；不作为真实双来源门禁。
- **L3 真实 Server + 真实来源边界** + **L4 Chromium CDP 虚拟认证器**：`scripts/verify-dual-source.ts` 使用真实 `startServer`、临时数据目录、三套一次性 TLS 反向代理（`https://a.example.test:<portA>`、`https://b.example.test:<portB>`、同 host `https://a.example.test:<portAP>`）、真实 IPC 批准/停用/撤销、真实 Passkey options/verify 与 CDP 虚拟认证器。15 项结果全部通过（`evidence/dual-source/report.json`）：
  - 候选 A 首次/刷新只显示 R2，不自动申请；显式申请→IPC 批准→配对码→创建 Passkey→来源启用 revision 1；
  - A 登出后 L1，刷新不自动 options/pairing；显式 Passkey 登录成功；
  - 独立来源 B 候选仅显式申请、刷新不创建请求；显式注册启用独立 RP；A 已登录上下文访问 B 仍显示 B 自身 L1、无 A 权限/无工作区/无受限请求/无 WS；
  - 同 hostname 不同端口 AP：候选 R2；A 的 host cookie 不授权 AP（session 401、projects 403）；刷新不创建请求、未经批准不自动启用；
  - B 已登录时停用：工作区卸载并显示 A4、旧会话 401、A 不受影响；重新启用：旧会话不复活、原 Passkey 可登录新会话 200；
  - 跨 RP/错误凭据键登录：真实 Server verify 拒绝，UI 统一 Passkey 错误 Toast，不泄漏细节，不自动注册/不创建申请；
  - B 撤销最后一枚凭据：已启用来源无当前 RP 凭据显示 R1，刷新不自动申请；
  - A 额外设备注册第二枚同 RP 凭据；撤销当前凭据仍有其他有效凭据 → 工作区卸载、最新 bootstrap 进入 L1（非 R1）、刷新不请求、剩余凭据可登录；
  - A 撤销最后一枚凭据（已登录工作区）→ 工作区卸载、R1、刷新保持 R1 且无自动申请/无受限请求/无 WS；
  - A 撤销后来源停用 → 刷新 A4 仅提示、无操作/认证请求；
  - 最终计数：3 次显式 pairing 申请、0 个活跃凭据残留、来源 A/B 最终状态符合预期、无页面错误、报告脱敏、临时目录清理退出码 0。
- 同 hostname 不同端口实际行为：浏览器按 host 共享 Cookie，但服务端按完整 Origin 校验会话/来源，AP 未审批时仅候选 R2；A 会话不被接受；AP 不自动新增来源或申请。
- **L5 真实浏览器/设备人工证据**：真实设备/系统密码管理器认证尚未执行（Q13 发布前补验清单见 §9）；不把 Chromium/虚拟认证器写成真机通过。
- **L6 未验证项**：见 §9。

## 6. P1-04 凭据撤销矩阵

| 场景 | 证据 | 结果 |
|---|---|---|
| 同 RP 仍有其他有效凭据（部分撤销） | `auth-states` 最新 bootstrap `passkeyRegistered=true`；`verify-dual-source` 第二设备凭据 + 撤销当前凭据（L3+L4） | 回 L1 登录主操作（非 R1），旧工作区卸载、旧会话 401、剩余凭据可登录、刷新不自动申请 |
| 同 RP 最后一枚凭据撤销 | `auth.test` 旧流程；`auth-states` `passkeyRegistered=false`；`verify-dual-source` A 最后一枚（已登录）与 B 最后凭据；`auth.spec` 真实最后一枚 | 回 R1 注册主操作、无登录主按钮、无自动 pairing、旧工作区/资源释放 |
| 已登录工作区中发生撤销 | `verify-dual-source` A 部分/A 最后/B 停用；`auth.spec` 真实撤销；`AppShell.baseline` A7 | 工作区立即卸载、WS 关闭、旧数据不残留 |
| 撤销后刷新 | `verify-dual-source` A 部分/最后、B；`auth.test` 重载 | 按最新 bootstrap 进入 L1/R1，不重放旧入口判断、不自动申请 |
| 撤销 + 来源停用 | `verify-dual-source` A 最后撤销后停用并刷新 | A4 当前域名不可用、仅提示无操作 |
| 候选域名/RP 边界 | `verify-dual-source` 候选 A/B/AP；`auth-states`；`auth.test` | 候选 R2 仅显式申请；不同 RP 不沿用其他来源凭据/会话；跨 RP 统一失败 |
| 不推测数量/不显示其他设备/来源 | `auth-states` DOM 断言；`verify-dual-source` 页面状态断言 | 不显示凭据数量/其他设备/撤销原因；仅以最新 bootstrap 布尔与当前入口显示 L1/R1/A4/R2 |
| 状态未定不提前错误入口 | `auth-states` session pending；`HomeRoute` 初始 pending；`startup.spec` | 启动层/安全检查期间不显示登录、注册、错误页或工作区 |
| 不自动注册/创建新凭据 | `auth.test`、`auth-states`、`auth-layout`、`verify-dual-source` | 刷新/失败/撤销/恢复均无自动 pairing 或 options/verify；仅显式用户操作创建 |

## 7. 视觉验收矩阵与证据索引

### 7.1 最终生产构建认证矩阵（M1–M3）

- `evidence/final/manifest.json`：508 状态全部两次采集 SHA-256 一致、0 失败、环境字段完整（脚本版本 `1.0.0-ds1`；branch/commit；OS/Node/pnpm/Playwright/Chromium；locale/timezone/DPR/reduced motion/fixed time/fonts；fixture 类型为 production build + deterministic route mock；未声明 API/WS 会 abort+fail）。
- 规模：**M1 108** = L1/R1/S1 × 九正式视口 × light/dark/system-light/system-dark；**M2 374** = L2–L4、R2–R8（含 R7 准备/就绪/创建中）、R9（登录帮助）、A1–A4 × 九视口 light/dark + 390×844/1440×900 system-light/system-dark；**M3 26** = 390×420 / 320×320 / 844×390 的 L1/R5/R6 浅深、模拟 200% 布局 640×400 的 L1/R6 浅深、390×844 与 844×390 非零安全区模拟 L1 浅深。
- 几何硬约束在 508 状态全部通过：中心块宽度/居中、Logo 64/19/阴影、标题 28/36/600 mt22、域名 15/22 mt6、操作组 mt36/gap8、主按钮 52/15/16、次按钮 46/13/15.5、帮助 44/10/面板 14-16-15/16/soft shadow、配对码输入 52/12/mono20/28、字段 label 13/18/500 左对齐、FieldError 距输入 6px/12.5/18 danger、短编号 mono 32/40、R8 面板 16 圆角/padding 14-16-15/13.5/21、安全区 token 与 padding 公式、无横向溢出。
- 辅助浏览器检查（final manifest `auxiliaryChecks`）：L1 键盘顺序 login→register→help、2px 品牌焦点环 2px offset、收起帮助 inert、模拟安全区 47/34/24/24 计算 padding 12/14/100.32/75.32 通过。
- 原型并排对照：`evidence/review-3/side-by-side/login-*.png`、`help-*.png`（390/1440 × light/dark）与 `evidence/ds-7/side-by-side/r1-vs-proto-login-*.png`、`r9-vs-proto-help-*.png`。正式页面保留原型壳几何/比例/留白/色彩/圆角/阴影语言；按 §5.4 允许差异仅限 Passkey 正式术语、域名显示 `window.location.host`、无 `.demo-note`、L1 说明文案与真实动态文本。
- `evidence/final/geometry-report.json`：508 状态明细（实际值/期望值/容差/状态）与 62 项按用途分类对比度检查（含半透明前景合成、Q14 确认值、禁用/装饰豁免记录）全部通过。浅/深与 system-light/system-dark 解析一致；对比度不取整不放宽阈值。
- M3 长域名/IPv6/端口额外展示：`evidence/m3/manifest.json` 6 张（`auth-m3` 分区，320/390/1440 × light/dark，使用合成 IPv6 地址，无横向溢出）。
- C1 组件隔离展示：`evidence/c1/manifest.json` 54 张，9 分区（structure、actions、inputs、selection、feedback、status、overlay-dialog、overlay-confirm、overlay-sheet）× 1440/390/320 × light/dark；仅测试夹具构建，不进入生产路由/包；Review 2 自检记录 `evidence/review-2.md`，最终重采覆盖 Q14/组件最新状态。
- 旧页面/旧共享组件 M4：`evidence/baseline/manifest.json` 106 张（旧工作区/文件/终端/预览等 42、旧认证/提示 12、旧组件 16、原型 L1/R9 36）；最终 `--compare-baseline` 58 项（旧页面/资源 42 + 旧组件 16）`changed_pixels=0`、`max_channel_diff=0`；`evidence/baseline/last-compare.md` 记录逐项结果；旧认证 12 项仅作历史对照。

## 8. 安全与秘密扫描

- 真实 `e2e-auth/auth-layout.spec.ts` 秘密扫描：配对码/pollToken 不出现在 DOM/URL/cookie/localStorage/sessionStorage；注册成功后 `larness.pairing.request` 清除；localStorage 不含 `larness_session`；页面错误为空。
- 真实双来源 `verify-dual-source.ts`：报告只保存脱敏状态/布尔/计数（3 次请求、0 活跃凭据、清理结果），不写配对码、pollToken、Cookie、凭据 ID；临时数据目录在 finally 删除；无页面错误；无未授权来源受限请求/工作区挂载/WS 连接。
- 证据扫描：对 `specs/154-web-design-system-auth/evidence/` 下 16 个文本证据（manifest/report/md）与 900 张 PNG 元数据扫描 session/enrollment Cookie、CSRF header、JWT-like、API key、真实配对码模式，**0 命中**；合成占位（如 fixture 中的合成 token/短编号/`127.0.0.1` loopback 测试源）为预定白名单。
- 旧 token/旧默认/冻结原型无敏感改动；`localStorage` 主题键仍仅 `larness.theme`；无新增持久化秘密。
- 验证期间临时 data dir、e2e 目录、测试截图产物均由测试/脚本清理；`test-results/` 为忽略产物不进入提交。

## 9. 未验证项、接受差异与发布前补验（Q13）

### 9.1 未验证 / 仅自动化模拟项（不计为真机通过）

| 项目 | 状态 | 证据分级 / 责任阶段 | 发布前验收条件 |
|---|---|---|---|
| 真实 iOS Safari（动态地址栏、安全区、软键盘、文本放大、系统 Passkey 弹窗取消/失败/返回刷新） | **尚未验证**（仅 Chromium 视口/安全区模拟通过） | L6；阶段 1 按 Q13 记录，发布前补验 | 真实 iPhone Safari + 系统 Passkey 实测登录/注册/取消/失败/恢复，截图与人工记录 |
| 真实 Android Chrome（动态视口、软键盘、返回手势、密码管理器、横屏） | **尚未验证**（仅 Chromium 软键盘/横屏尺寸模拟） | L6；发布前补验 | 真实 Android Chrome + 系统密码管理器完整注册/登录/取消/恢复/横屏 |
| 真实系统 Passkey 硬件/设备注册、登录、系统弹窗取消、恢复、同步密码管理器 | **尚未验证**（L4 虚拟认证器已通过，不等于真机） | L4 通过 / L5 尚未验证；发布前补验 | 至少一台 iOS + 一台 Android/桌面真实系统认证器执行主流程与取消/重试 |
| 刘海屏/底部安全区真实设备、软键盘真实高度、横竖屏切换 | **自动化模拟通过**（390×844 与 844×390 安全区覆盖；390×420/320×320/844×390 截图为模拟） | 自动化模拟；真机 L6 未验证 | 真实设备人工检查无裁切/遮挡/横向溢出，操作可达 |
| 200% 浏览器缩放/文本放大、高对比度/色弱 | **模拟通过**（640×400 等效布局与设计 token 对比度；未实测浏览器缩放/高对比度/色弱） | 自动化模拟；真实缩放/高对比度 L6 未验证 | 真实浏览器 200% 缩放/文本缩放与系统高对比度目视/键盘验证 |
| VoiceOver / TalkBack / NVDA 读屏 | **尚未验证**（自动化 ARIA/角色/名称/焦点断言通过） | L6；发布前补验 | 至少目标平台读屏走查登录/注册/配对码错误/帮助/Toast |
| Firefox / Safari 桌面及其他目标浏览器 | **尚未验证**（仅 Playwright Chromium） | L6；发布前补验 | 目标浏览器清单实测视觉/焦点/WebAuthn |
| Windows / Linux 平台 E2E | 本轮未运行（当前 macOS 环境；仓库平台既有记录不替代本轮） | 责任：发布/平台验证阶段 | 目标平台重跑门禁与三套 E2E |
| 真实用户项目/真实外网 Provider/真实长任务 | 未在本轮范围；双来源与 E2E 使用临时/合成数据 | 既有范围隔离 | 不对真实用户数据执行破坏性验证 |

### 9.2 接受的差异（仅 §5.4 允许范围）

1. 正式文案保留“Passkey/配对码/TUI”等正式术语，不采用原型“通行密钥”；按 2026-12-21 人类授权的统一文案原则（spec §9.1/visual-acceptance §1.7），L1 标题改为冻结原型已有“欢迎使用 Larness”并删除首屏 Face ID/指纹/PIN 说明（内容移入“无法登录？”帮助），R1/R2/R4/R5/R7 使用简短提示与分步“如何注册？”帮助，异常页精简重复说明；不删除真实业务状态、安全/恢复信息与可访问名称，冻结原型未修改。
2. 来源域名副标题显示 `window.location.host`（含端口，长 IPv6 安全换行），原型固定 `larness.local`；不请求未认证服务器主机名，不用于授权判断（Q6）。
3. 不复制原型 `.demo-note`（“原型演示 · 不连接真实认证”）；L1 新增说明使块高 377px，但宽度、元素间距、居中偏移与硬几何约束仍通过（容差记录见 geometry-report）。
4. 真实业务文案/短编号/有效期/错误原因长度可变，允许自然换行/滚动，不截断操作；加载/禁用不改变控件尺寸。
5. 旧认证页面有意按 DS-6/7 迁移为新 V3.2.1 视觉，旧认证基线仅保留在 `evidence/baseline/old-auth` 作历史对照；旧工作区/资源/旧共享组件保持 0 像素差异。
6. Q3 `FormSelect` 仍为 Radix DropdownMenu 菜单语义（无平行 Select/新依赖），已记录为阶段 2 再评估差异。

## 10. Review 1–4 与人工签核

| Review | 范围 | 执行者/记录 | 结果 |
|---|---|---|---|
| Review 1 | DS-2 token/主题/对比度/旧基线 | 执行者自检；`evidence/review-1.md`、`evidence/review-1/browser-token-report.md` | 自检通过（2026-12-20） |
| Review 2 | DS-3a/3b/4/5a/5b 公共组件 C1 | 执行者自检；`evidence/review-2.md`、`evidence/review-2/`，最终 C1 重采 `evidence/c1/` | 自检通过（2026-12-20；最终构建重采 54 状态稳定） |
| Review 3 | DS-6 登录/认证壳/异常/连续性 | 执行者自检；`evidence/review-3.md`、`evidence/review-3/` 72 状态 + 并排图 | 自检通过（2026-12-21） |
| Review 4 | DS-8 全量设计系统、28 状态、双来源/RP/撤销、连续性、视觉矩阵、人工签核 | 人类负责人确认（2026-12-21）；工程证据见本文件与 `evidence/` | **已确认**：人类负责人确认阶段 1 最终独立审查通过，接受设计系统、公共组件与认证页面及统一文案设计原则；真实设备未验证项按 Q13 保留至发布前补验；允许进入阶段 2。 |

## 11. 回退演练与最终范围核对

- 临时 worktree（detached `8760bc7`）逆序 `git revert --no-commit` 10 个提交：`8760bc7→e8f0eca`、`e8f0eca→729e4a1`、`729e4a1→6e5a85b`、`6e5a85b→03e44e2`、`03e44e2→69b4353`、`69b4353→820494e`、`820494e→0158a46`、`0158a46→05450b9`、`05450b9→6f71609`、`6f71609→2834887`；每一步 `git diff --quiet <parent>` 退出 0 且无未跟踪文件；HEAD 未移动；worktree 已清理。
- 回退仅涉及 Web 前端代码/测试/文档/证据；不涉及服务端任务、数据库迁移、用户偏好/主题存储清理、终端/文件/预览资源；没有重放写操作；回退后认证界面按实时服务端状态重新读取（无持久私有缓存）。
- 最终 Git 范围：本切片未修改 `docs/prototypes/ui-redesign/v3.2.1`、`main`、服务端生产代码/契约/数据库/配置/`package.json`/lockfile；未新增生产依赖/路由/Storybook/Demo；`main` 未合入、未 push、未发布；发布准备（版本号/tag）不在本切片。

## 12. DS-8 工程结论

- 工程验证范围（门禁、构建、三套 E2E、真实 Server 布局与认证、L3+L4 双来源/撤销、M1–M3 508 状态、C1 54 状态、M3 6 状态、geometry/contrast 报告、旧基线 0 像素、秘密扫描、回退演练）全部完成并通过。
- 阶段 1 状态：规格已转 `done`；DS-1～DS-8 均为 `done`（DS-8 工程验证完成并由人类负责人于 2026-12-21 最终确认，接受设计系统与认证页面、统一文案设计原则与真实设备未验证项保留至发布前补验）。阶段 1 正式收口，允许进入阶段 2；未合入 `main`、未发布。
- 可复现命令：`pnpm check`、`pnpm build`、`pnpm test:e2e`、`pnpm test:e2e:auth`、`pnpm test:e2e:prod`；视觉：`node scripts/visual-auth.mjs --review-final`、`--capture-showcase --round c1 --sections structure,actions,inputs,selection,feedback,status,overlay-dialog,overlay-confirm,overlay-sheet`、`--capture-showcase --round m3 --sections auth-m3`、`--compare-baseline`、`node scripts/build-geometry-report.mjs`；真实双来源：`pnpm --filter @larness/server exec tsx ../../scripts/verify-dual-source.ts`。

## 13. 2026-12-21 独立审查后收尾调整

### 13.1 明确认证失效复现与修复

- **复现路径（测试先行验证）**：已登录并显示 `WorkspaceHome` 时，受保护业务请求返回 `401 UNAUTHENTICATED`（或业务接口返回来源访问失效 `403 ORIGIN_INVALID`），`apiFetch` 派发 `larness:unauthenticated`；旧实现仅 `invalidateQueries(["session"/"bootstrap"])`。若随后 session 查询网络失败或 bootstrap 查询失败，TanStack Query 保留旧缓存 `data`，`HomeRoute` 继续按旧 session 数据渲染私有工作区。另发现旧 `apiFetch` 对所有非 `/api/auth/session` 的 401（含 `PASSKEY_AUTH_FAILED`）一律派发全局失效，且系统 WS 1008 认证关闭未上报明确失效。新增回归测试在修复前 7 项按预期失败（工作区残留/错误事件），修复后全部通过。
- **根因**：明确认证失效只把查询标记为 stale，未先清空旧认证/私有缓存与 CSRF；`HomeRoute` 只按缓存 `data` 渲染；查询结果缺少代次隔离；`apiFetch` 未区分正式业务认证失效与认证流程/普通权限错误；系统 WS 认证关闭被当作普通断线重连。
- **修复（前端呈现/查询失效层，不改服务端认证契约）**：
  - `apps/web/src/lib/api.ts`：仅对受保护业务路径的明确 `UNAUTHENTICATED` 401 或来源访问失效 `ORIGIN_INVALID`/`HTTPS_REQUIRED` 403 派发 `larness:unauthenticated`；排除 `/api/auth/*`、`/api/pairing/*`、`/api/webauthn/*`；`PASSKEY_AUTH_FAILED`、`CODE_INVALID`、`FORBIDDEN`、`CSRF_INVALID` 等不触发全局清理。
  - `apps/web/src/features/auth/useAuth.ts`：明确失效到达即清 CSRF、取消并移除私有查询缓存，重置 `session`/`bootstrap` 为无数据并只重验一轮；使用每 QueryClient 代次阻止迟到旧 session/bootstrap 结果写回；重复失效事件在当前 session 已清空时短路，避免重复请求/循环；`useSession` 在已登录后返回明确 `UNAUTHENTICATED` 时同样清私有缓存并重验 bootstrap，仍保留普通后台网络失败/5xx 缓存连续性。
  - `apps/web/src/features/auth/useSessionMonitor.ts`：1008 认证关闭上报明确失效并停止无关重连；普通断开保持既有重验/重连。
  - `apps/web/src/features/auth/HomeRoute.tsx`：bootstrap 首次加载后记住已加载状态，明确失效后保持 session 校验；pending 重验期间不显示旧工作区；后续 session/bootstrap 网络失败显示安全错误页+重试；`online` 与重试仅合并重验缺失/错误认证查询，不自动重放业务写操作；仅在服务端重新确认有效会话后恢复工作区。
  - 保留普通临时网络异常下的工作区生命周期：不卸载 `WorkspaceHome`、不丢草稿/附件/文件编辑状态、不重复创建终端/订阅，保留既有轻量连接 Toast 与恢复机制。

### 13.2 新增回归测试

- `apps/web/src/features/auth/auth-continuity.test.tsx` 由 6 项增至 16 项（新增 10 项）：后台 bootstrap 临时 5xx 保持工作区；业务 401 后 session 网络失败安全退出；业务 401 后 bootstrap 网络失败安全退出；pending 重验时立即隐藏旧缓存工作区、重复失效事件去重、服务端确认后恢复；迟到旧 session 结果不恢复；失联后网络恢复按真实认证状态进入注册入口且不自动申请；业务来源访问失效 403 触发失效；普通 `FORBIDDEN`/`CSRF_INVALID` 403 不误判；`ORIGIN_INVALID`/`PASSKEY_AUTH_FAILED` 认证流程错误不触发全局清理；系统 WS 1008 认证关闭即使 session 重查失败也安全失效。原有 6 项阶段 0 连续性/初始错误/明确未授权测试全部保留通过。
- 组件测试新增无描述布局断言（PageHeader、SectionHeader、ListRow、EmptyState、ErrorState、Field、Dialog、ConfirmDialog、BottomSheet）；认证组件测试更新新文案/新帮助标签/请求次数保持，未削弱安全、请求次数、权限与连续性断言（Web 113 文件 / 728 项通过）。
- 真实 E2E 选择器同步新文案，保留完整认证流程、几何、焦点/焦点环、主题、无溢出、秘密扫描与连续操作断言。

### 13.3 认证页面文案调整前后对照

| 页面/区域 | 调整前 | 调整后 |
|---|---|---|
| L1 登录 | 标题“使用 Passkey 登录”；首屏说明“通过 Face ID、指纹或设备 PIN 验证身份。”；帮助“无法登录？”长段落 | 标题“欢迎使用 Larness”；删除首屏说明（移入“无法登录？”帮助，分段说明设备验证与换设备/本机 TUI/配对码/Passkey 同步）；保留主“使用 Passkey 登录”、次“注册 Passkey” |
| R1 首次注册 | 长说明“当前域名尚未登记 Passkey。点击下方按钮发起注册申请，由本机 TUI 批准后手输配对码并完成注册。”；帮助“无法登录？” | 简短提示“注册需要在本机批准。”；帮助入口“如何注册？”；展开为“本机 TUI 批准申请（候选域名同时确认）→ 输入本机配对码 → 创建 Passkey”有序步骤与同步设备说明 |
| R2 候选域名 | 长说明“该域名尚未在本机确认。点击下方按钮发起注册申请，由本机 TUI 批准后手输配对码并完成注册。” | 简短提示“此域名需要在本机确认。”；帮助入口“如何注册？”；详细流程移入帮助 |
| R4 等待本机批准 | 标题“等待本机批准注册”；说明“等待本机 TUI 批准注册。批准后在此输入本机显示的一次性配对码。”；短编号/有效期 | 标题“等待本机批准”；指引“请在本机 TUI 中批准此次申请。”；保留短编号、有效期、拒绝状态与返回登录操作 |
| R5 输入配对码 | 说明含“本机已允许注册…兑换后仍需创建 Passkey 才能进入工作台。” | 说明“请输入本机显示的配对码。”；保留配对码输入框、兑换按钮、返回操作、就地 FieldError 与剩余尝试次数 |
| R7 创建 Passkey | 说明“配对码已兑换。必须在窗口过期前创建 Passkey，之后才能进入工作台。” | 移除重复解释；有真实窗口有效期时仅显示“有效期至 …”，恢复窗口时仅显示“已恢复同一注册申请的注册窗口。”；保留“创建 Passkey”主操作与加载/重试 |
| 异常页 AccessNotice / AuthErrorState / 不支持浏览器 | 回环 IP 三行说明重复 localhost 指引；服务错误“请确认 Larness 正在运行后重试。”与重试按钮重复；不支持浏览器第二段含重复访问说明 | 回环 IP 保留安全限制说明 + 可点击同端口 localhost 链接；服务错误“请确认 Larness 正在运行。”+“重试”；不支持浏览器保留必要说明并缩短为“请更换支持 Passkey 的浏览器或系统密码管理器。”；HTTPS/来源禁用/未初始化安全提示保留 |
| 帮助区域 | 单段长文案 | 登录“无法登录？”两段短文；注册“如何注册？”有序步骤；保持 `aria-expanded`/`aria-controls`（`login-help`/`register-help`）、收起 `inert`/`aria-hidden`、44px 触控与键盘切换 |

### 13.4 公共组件无描述与信息层级核查

- `PageHeader`、`SectionHeader`、`ListRow`、`EmptyState`、`ErrorState`、`Dialog`、`ConfirmDialog`、`BottomSheet`、`Field` 的 `description`/`subtitle` 均保持可选；未提供时不渲染对应节点、不留 margin/gap/固定高度或空白占位，不在组件内部生成默认解释文案；`ConfirmDialog.description` 由必填改为可选，danger 影响说明仍保留。
- 组件测试新增无描述断言通过；C1 隔离展示更新为设置列表默认“名称 + 当前值/状态/开关/箭头”（外观/跟随系统、语言/简体中文、通知开关）、无分组描述、无列表副标题、简单空状态（暂无自动化任务/暂无日志）、无描述底部面板，并重新采集 54 张双哈希稳定截图；实际查看 320/390/1440 浅深截图确认布局自然收缩、无空白占位与视觉重心偏移。
- 真实业务信息（短编号、有效期、当前值、开关状态、字段错误与剩余尝试次数、路径/域名、危险操作影响说明、安全提示、可访问名称/读屏信息）均保留；未通过降低字号/透明度掩盖文案。

### 13.5 视觉与自动化复验（收尾提交）

| 检查 | 命令 | 实际结果 |
|---|---|---|
| 整仓检查 | `pnpm check` | **通过**：biome；typecheck；Web 113 文件 / 728 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1383 通过 / 15 跳过（首次运行既有 `m2-poc` watcher 超时偶发失败，完整重跑通过） |
| 生产构建 | `pnpm build` | **通过**：server 四入口 + web（既有 chunk 体积提示） |
| Mock E2E | `pnpm test:e2e` | **28/28 通过**（15.2s） |
| 真实 Auth E2E | `pnpm test:e2e:auth` | **28/28 通过**（5.0m，含更新后的 `auth-layout.spec.ts` 真实注册/配对/登录/登出） |
| 生产构建 E2E | `pnpm test:e2e:prod` | **首次与完整复跑均 27/28：既有 `files.spec.ts` 文件树滚动断言偶发超时（`scrollTop` 0），单文件复跑 2/2 通过**（不改断言，见 §13.7） |
| 最终认证视觉矩阵 | `node scripts/visual-auth.mjs --review-final` | **508/508 状态两次 SHA-256 一致，0 几何失败/0 失败**；`node scripts/build-geometry-report.mjs` → 508 状态 + 62 对比度检查 0 失败 |
| 认证重新采集（含 R1 帮助） | `node scripts/visual-auth.mjs --review-registration --skip-build` | **76/76 稳定**（当前文案/帮助标签，含 `auth-r1-help-*`） |
| C1 组件隔离展示 | `node scripts/visual-auth.mjs --capture-showcase --round c1 --sections ...` | **54/54 稳定**（更新无描述/简洁设置列表/空状态展示） |
| 旧页面/旧组件基线 | `node scripts/visual-auth.mjs --compare-baseline --skip-build` | **58/58 0 像素差异**；`--self-test` 通过（manifest 106/106、路由守卫） |
| 真实双来源 L3+L4 | `pnpm --filter @larness/server exec tsx ../../scripts/verify-dual-source.ts` | **PASS**（15/15，真实 Server + TLS 来源边界 + 虚拟认证器 + 更新后新文案选择器） |
| 视觉实看 | 实际打开 `evidence/final/`、`evidence/ds-7/`、`evidence/c1/` 关键截图 | 320/390/1440 浅/深、L1/R1/R2/R4/R5/R6/R7/A4/S1/R8/L4、登录/注册帮助展开、C1 structure/status/overlay-sheet 均无空白占位、间距异常、横向溢出、标题与按钮重复、帮助入口语义错误或可访问性退化 |

### 13.6 收尾提交记录

- `52afa37 fix(web): invalidate private workspace on explicit authentication loss (154)`
- `refactor(web): simplify auth copy and establish concise UI content guidelines (154)`（文案精简、公共组件可选描述测试、规范/验收/证据更新，本文件所在提交）

### 13.7 收尾后状态与剩余风险

- 阶段 1 规格仍 `active`，DS-8 仍为 `review`：工程验证与收尾调整完成，**等待阶段 1 最终确认 / Review 4 人工签核**；未合并 `main`、未推送、未发布、未修改冻结原型、未进入阶段 2。
- 真实 iOS Safari / Android Chrome / 系统 Passkey 密码管理器 / 读屏 / 其他浏览器 / Windows、Linux E2E 仍未验证，沿用 §9.1 清单与发布前补验责任；既有 `files.spec.ts` 文件树滚动断言与 Server `m2-poc` watcher 存在本机偶发时序失败，单文件复跑通过，作为收尾风险如实记录，不通过放宽断言掩盖。
