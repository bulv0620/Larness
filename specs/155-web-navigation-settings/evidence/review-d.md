# Review D · NAV-10 阶段 2 全量工程、真实业务与视觉验收（执行者自检）

- 日期：2026-12-21
- 分支：`refactor/web-ui`（未合并 `main`、未 push、未发布、未创建 tag）
- 证据基线：`ddd1801a`（NAV-9）+ NAV-10 验收工作树（含下节必要视觉/测试修正）
- 脚本：`node scripts/visual-stage2.mjs`（默认执行 production web 构建；本轮最终采集使用 `pnpm build` 后 `--skip-build`）
- 结论：工程门禁、三套 E2E、production build 视觉矩阵与几何/对比度/秘密扫描通过；Review A–D 自检通过；**NAV-10 保持 `review`，等待人类负责人最终签核。**

## 1. 环境与采集方式

- macOS arm64 / Node `v24.22.2` / pnpm `10.34.9` / Chromium `158.0.8127.18` / Playwright `1.65.0`
- locale `zh-CN`、timezone `Asia/Shanghai`、DPR 1、`prefers-reduced-motion: reduce`、固定时间 `2026-12-20T10:00:00.000Z`
- production 构建 `apps/web/dist` 由隔离的真实 `e2e-server` 托管：临时数据目录、合成模型目录/Provider、合成 `WebSearchService`；不调用真实付费模型或外部网络。
- 仅将 `/api/system/host` 与 `/api/system/metrics` 替换为安全确定性夹具（`larness-demo.local`、固定 CPU/内存/磁盘），避免证据包含真实主机名与实时波动指标；空/加载/错误状态通过声明的只读 route override 呈现真实 UI；协作式测试夹具提高会话请求限额，不涉及服务端产品代码。
- 每个状态连续采集两次并计算 SHA-256；两次一致才落盘。采集时禁用动画/过渡并等待字体与双 rAF，保证截图为稳定终态。

## 2. 矩阵与自动化结果

- `manifest.json`：313 个状态，**313/313 两次哈希一致**，0 失败；313 张 PNG 位于 `review-d/screens/`。
  - `viewport-theme` 180：10 个关键页面（设置首页、外观、模型列表、连接详情、添加连接、联网搜索、记忆列表、记忆详情、当前登录、关于）× 9 个正式视口（320×568、375×812、390×844、430×932、768×1024、1024×768、1280×800、1440×900、1920×1080）× light/dark。
  - `workspace` 18：工作区壳多视口/主题 + 移动导航抽屉 4 项。
  - `system-theme` 8：设置首页、外观、工作区在 390/1440 的 `system-light`/`system-dark`。
  - `breakpoint` 8：外层 899↔900（模型列表、外观）、管理内容容器 899↔900（视口 1131↔1132，连接详情与记忆详情）。
  - `responsive-extra` 16：横屏 844×390、短视口/软键盘模拟 390×420 与 320×320、非零安全区模拟 4 项。
  - `data-state` 40 与 `overlay-action` 43：空/加载/错误/无效实体/停用记忆/长文本/版本未知/指标错误，以及模型改名/替换凭据/删除确认/能力覆盖/登记/连接测试中、添加连接校验、联网新增/编辑/配额/删除确认/测试结果/测试中/校验、记忆忘记/未保存离开/新建校验、退出登录确认、登录页退出确认、兼容自动化/运维弹窗。
- `geometry-contrast-report.json`：**313/313 状态几何通过，0 失败**；对比度 80 项检查全部通过（同阶段 1 alpha 合成公式与阈值分类）。
  - 所有状态：document/body 无横向溢出；`html[data-theme]` 与 `color-scheme`/`larness.theme` 匹配；管理页隐藏工作区具有 `hidden` + `inert` + `aria-hidden`；桌面侧栏 232±1、主区宽度 = 视口−232；移动无管理侧栏。
  - 标题：桌面一级 26/32/600、移动一级 32/38/600，二级/紧凑 17/22/600 居中，详情桌面 22/28/600；320px 下 `模型与凭据` 等紧凑标题不再截断；`管理` 壳内列表行 ≥54px、分组圆角 18px、图标容器 30×30、开关轨道 46×28。
  - 弹层：桌面/Alert 22px 圆角且不越界；移动 BottomSheet 顶部 26px 圆角、底部贴合视口、grabber 可见、高度≤86% 视口预算；内容溢出时容器可滚动；安全区注入变量与 BottomSheet 底部 padding 检查通过。
- 秘密扫描：`secret-scan.json` 对全量 evidence 10 个文本文件与 365 张 PNG 元数据（Pillow info/EXIF，不做像素 OCR）扫描，0 命中。测试夹具仅使用合成占位值；UI 只显示掩码；未写入 API Key、CSRF/会话标识、令牌、Cookie、本机绝对路径。

## 3. 实际逐张查看与发现修正

实际打开查看了桌面/移动浅深关键页、320/390/768/1440 代表状态、断点 899/900/1131/1132、数据空/错误/停用/长文本、全部主要弹层、横向/短视口/安全区、兼容弹窗及 7 张原型并排图；并查看了每张修正后的对应状态。发现并修正：

1. **768–899px BottomSheet 变成居中弹窗**：`packages/ui/src/bottom-sheet.tsx` 使用默认 `md:`（768px）切到居中 Dialog，与管理空间 `<900px` 断点不一致；实际在 768×1024 外观页抓到 22px 圆角居中且无 grabber。→ 将 BottomSheet 桌面样式改为 `min-[900px]:`，同步 `BottomSheet.test.tsx`；重拍 768/844/899 均为底部贴合、顶部 26px、grabber 可见。
2. **320px 紧凑导航标题被截断**：`PageHeader`/`CompactNavigation` 固定 `108px` 两侧列导致 320px 下“模型与凭据”“关于 Larness”等标题 `scrollWidth 84–99 > clientWidth 52`。→ 改为 `grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)]` + `whitespace-nowrap`，移除标题 `truncate`；补组件断言；320 实拍返回与标题完整、无重叠/溢出。
3. **添加连接字段错误未显示红边**：`AddConnectionPage` 的端点/窗口/连接名称/API Key/工作空间 ID 输入未传 `invalid`，错误文字出现但控件仍为普通边框。→ 为全部字段接入 `invalid`，补组件测试断言；重拍错误态红边 + 错误文字。
4. **非法字段 hover 变回蓝色焦点边框**：`Input`/`Textarea`/`FormSelect` 的 `hover:border-ds-focus` 覆盖了 `border-ds-danger`（桌面校验截图可见标题字段在鼠标停留处变蓝）。→ invalid 态补 `hover:border-ds-danger` 并更新公共组件测试；重拍全部非法字段保持 danger 红边。
5. **采集稳定性**：工作区需等待 reconcile 后的新草稿占位；加载/测试中状态需足够延迟；无穷动画 spinner 与颜色过渡需在稳定截图中禁用；弹层溢出须可滚动；URL 证据中的动态实体 ID 脱敏。已并入 `scripts/visual-stage2.mjs`，最终 313/313 两次哈希一致。

原型并排对照（`prototype-side-by-side/` 7 张，已实际打开）：
- 模型列表/外观/连接详情：232px 侧栏、标题层级、分组圆角、行高、图标容器、开关与危险项层级一致；原型中的说明文案、额外配额/警告/演示数据按简洁文案原则与真实夹具范围不复制。
- 移动设置首页/模型列表/外观 BottomSheet：32/38 标题、紧凑 17/22 居中标题、18px 分组、54px 行、底部面板圆角/关闭/选项行一致；按简洁文案原则省略原型说明句。
- 管理壳参照：侧栏分组/返回入口/标题骨架一致；自动化业务页面本身不在阶段 2 范围。

## 4. Review A–D 汇总

- Review A（NAV-3）：管理壳/232px 持久侧栏/移动无侧栏/工作区隐藏保活/断点/review-a 10 图实看；修正激活图标白底。
- Review B（NAV-5）：设置首页/外观/登录/关于/顶栏迁移，review-b 9 图实看；修正移动返回文案截断。
- Review C（NAV-7/NAV-8）：模型/联网/记忆 23 图实看；修正项目选择器宽度、联网移动分隔符、项目记忆停用空态。
- Review D（NAV-10）：本文件与 `review-d/` 证据；上述 4 项新修正及全矩阵稳定通过。四个节点均为执行者自检通过，最终人工签核待完成。

## 5. 最终工程门禁（本轮实际运行）

| 命令 | 结果 |
|---|---|
| `pnpm check` | 退出码 0：biome + typecheck；Web 122 文件 / 798 项通过；Agent 8 文件 / 80 通过 + 1 跳过；Server 229 文件 / 1383 通过 + 15 跳过（5 文件跳过） |
| `pnpm build` | 退出码 0（typecheck + server 四入口 + production web） |
| `pnpm test:e2e` | 28/28 通过（17.0s） |
| `pnpm test:e2e:auth` | 34/34 通过（5.9m） |
| `pnpm test:e2e:prod` | 首跑 33/34、复跑 33/34：既有 `e2e-auth/files.spec.ts:115` 目录滚动 `scrollTop` 时序偶发超时（非设置页/非本轮改动路径；`test:e2e:auth` 同用例通过）；随后整包复跑 **34/34 通过（3.4m）** |
| `node scripts/visual-stage2.mjs --skip-build` | 313/313 状态稳定，0 几何失败，80/80 对比度通过，秘密扫描 0 命中 |
| 回退演练 | 见 `acceptance.md` 最终验收材料（隔离 worktree 执行，无数据/服务端变更） |

## 6. 范围、未验证项与签核

- 未修改 `apps/server`、`packages/shared`、数据库迁移、REST/WS 契约、依赖/锁文件或冻结原型 `docs/prototypes/ui-redesign/v3.2.1/`；仅前端呈现/组件/测试、测试夹具 `scripts/e2e-server.ts`（会话限额）与验收脚本/证据/文档。
- 未合并 `main`、未 push、未改版本号、未打 tag、未发布。
- 未验证（与 Q13 一致，留发布前补验）：真实 iOS Safari / Android Chrome、真实软键盘与输入法、系统级返回手势、真实非零安全区适配、硬件 Passkey/真实多设备配对；本证据为 Chromium 桌面/移动模拟与隔离真实 Server 闭环，不冒称真机验证。
- 合成 Provider 模型目录与搜索服务仅验证前端/真实 Server 闭环，不代表真实付费 Provider 的质量/配额；测试未调用真实付费模型。
