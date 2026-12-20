# Larness UI V3.2.1 · 最终缺陷修复与 Design Frozen

> 日期：2026-12-20 · 状态：**V3.2.1 Design Frozen（正式前端 UI 重构设计基准）**<br>
> 基线：[V3.2](../v3.2/)（保持原样，未覆盖）<br>
> 范围：仅原型、交互、设计规范、设计冻结与实施约束文档、验证与对比截图；**未修改正式业务代码、后端接口、认证、权限、Agent 或运行逻辑**。本轮结束后停止原型设计迭代，不创建 V3.3。

V3.2.1 基于已获认可的 V3.2 视觉，完成最后一轮明确缺陷修复并冻结为正式前端 UI 重构的设计基准：修复自动化编辑/新建上下文与浏览器历史恢复（禁止用新建模板覆盖原任务）、修复自动化时间输入校验（小时 0–23 / 分钟 0–59，拒绝非法时间与明显格式错误，合法但不支持的复杂表达式显示“待重新计算”），补齐组合交互与导航回归测试、错误态视觉回归测试；冻结前最终补丁移除移动端/桌面端自动化新建/编辑页面的重复标题、精简时间错误提示文案、补充复杂调度表达式基础合法性校验（正数间隔与 5 字段 Cron 字段/步长/范围校验），并新增 [`implementation-guidelines.md`](implementation-guidelines.md) 约束后续正式实现。

## 如何查看

直接用本地浏览器打开 [`index.html`](index.html)（无需构建、无外部字体/CDN/新依赖）。若浏览器限制 `file://` 资源，可在仓库根运行：

```bash
python3 -m http.server 8000
# http://localhost:8000/docs/prototypes/ui-redesign/v3.2.1/index.html
# 交互原型：http://localhost:8000/docs/prototypes/ui-redesign/v3.2.1/prototype.html?screen=settings
```

- [`index.html`](index.html)：V3.2.1 入口、设计系统摘要、对比截图与验证结果。
- `prototype.html?screen=<screen>`：
  - `settings`：`state=root|models|connection|add-model|replace-key|edit-connection|delete-connection|models-empty|appearance|web|memory|session|about|logout`；`&connection=<id>`（桌面 `appearance` 为一级页面，移动仍为 Bottom Sheet）
  - `automation`：`state=list|detail|failed|edit|create`；`&task=<id>`；`&run=<id>`（编辑模式必须携带有效 `task`，不存在时显示错误状态并可返回任务列表）
  - `ops`：`state=list|detail|logs|confirm`；`&app=<id>`
  - 工作空间：`login`、`home-mobile`、`chat`、`home-desktop`、`collab`、`workspace` 及原 `state` / `tab` 参数。
  - 通用：`theme=dark`、`embed=1`、`safe=1`、`from=settings|chat|workspace|home-mobile|home-desktop`（直接打开时的返回来源兜底）。
- 桌面端管理侧栏点击模块只更新右侧内容，左栏不消失、不位移；移动端三页共用一级骨架，详情页共用紧凑导航。

## 交付清单

| 交付物 | 路径 |
|---|---|
| 完整可交互 V3.2.1 原型 | `prototype.html`、`css/*`、`js/brand.js`、`js/data.js`、`js/app.js` |
| 总览入口 | `index.html`、`js/report-summary.js` |
| Design System 规范 | [`design-system.md`](design-system.md) |
| 导航与上下文恢复 | [`navigation-map.md`](navigation-map.md) |
| 设计冻结基准规范 | [`design-freeze.md`](design-freeze.md) |
| 正式前端重构实施约束（新增） | [`implementation-guidelines.md`](implementation-guidelines.md) |
| V3.2 → V3.2.1 变更与最终修复记录 | [`change-log.md`](change-log.md) |
| 验证报告 | [`verification-report.md`](verification-report.md)、[`verification-report.json`](verification-report.json) |
| 主稿截图（26 张） | `screenshots/v321-*.png`（含移动新建/编辑、桌面编辑与 2 张错误态） |
| 尺寸 × 主题验证矩阵（112 张） | `screenshots/validation/`（320/375/390/430/768/1024/1280/1440/1920，浅色 + 深色） |
| 横向对比图（7 张）与对比原图（33 张） | `screenshots/compare/` |
| 自动截图与检查脚本 | `capture.mjs` |

### 横向对比图（`screenshots/compare/`）

- `compare-desktop-manage.png`：V3.2 / V3.2.1 桌面设置（模型与凭据）/ 自动化 / 运维并排（1280×800，1:1）
- `compare-desktop-selected.png`：桌面自动化 / 运维主从列表选中状态前后对比（1280×800）
- `compare-mobile-switch.png`：移动自动化开关右侧留白调整前后（390px 局部）
- `compare-mobile-details.png`：移动连接详情 / 任务详情 / 应用详情（390×844）
- `compare-themes.png`：浅色 / 深色主题代表页面（桌面模型与凭据、移动自动化）
- `compare-320-1024.png`：主要页面在 320×568 与 1024×768 下表现
- `compare-mobile-primary.png`：V3.2 / V3.2.1 移动一级页面并排回归

## 重新生成截图与验证

```bash
node docs/prototypes/ui-redesign/v3.2.1/capture.mjs
# 仅重跑检查、保留已有截图（不写 verification-report 文件）
node docs/prototypes/ui-redesign/v3.2.1/capture.mjs --skip-shots
```

脚本使用仓库内 Playwright Chromium，实时渲染 V3.2 与 V3.2.1（未修改 V3.2 文件），生成 26 张主稿 + 112 张矩阵截图 + 7 张横向对比图 + 33 张对比原图，并执行 **431 项检查**（最近一次：431/431 通过，0 失败）。详见 [`verification-report.md`](verification-report.md)。

## V3.2.1 处理摘要

1. **桌面管理一级标题**：外观、模型与凭据、联网搜索、记忆与偏好、自动化、运维、当前登录、关于 Larness 统一左对齐 26/600、统一顶部间距与内容起点、去掉冗余“返回设置”；真正下一级详情保留返回；768 平板保持移动导航。
2. **桌面主从选中态**：自动化/运维列表与运行记录复用 `--bg-selected`，无粗条/描边/阴影，分组圆角完整，分割线处理，hover/focus-visible/selected 独立，`aria-current` 同步，刷新保持选中。
3. **移动开关留白**：自动化列表开关可见右缘距分组右边缘 14px（规范 12–16px），46×44 命中区独立，箭头间距 12px，320–430px 验证与长文案换行；统一其他设置开关。
4. **精简重复**：自动化详情仅一个可见编辑入口，任务管理只剩暂停/启用；运维详情去掉重复状态行并改名“应用信息”，停止/异常展示有效值；模型连接异常移除右侧重复圆点，按额度/失败分别橙色/红色图标 + 原因。
5. **自动化数据模型**：下次运行仅由计划计算（删除按任务 ID 写死）；编辑时间同步更新；复杂计划“待重新计算”；暂停显示“暂停期间不执行”并保留计划/历史；恢复重新计算；列表/详情/摘要共享数据。
6. **导航与上下文恢复**：History API 统一前进/后退；所有来源返回目标按表实现；多层逐级返回；保留草稿、滚动、工作空间资源、打开文件/标签页、筛选与 Agent 七种模拟状态；不重置为 running；密钥不进入 URL/history/导航快照。
7. **最终缺陷修复（P0/P1）**：自动化草稿显式绑定 `mode + taskId + 字段 + dirty`，编辑模式必须存在有效任务 ID 并从任务最新数据初始化，保存前校验路由/目标任务/草稿归属/数据合法性；不存在任务展示错误状态可返回列表；浏览器前进/后退重新进入编辑按当前任务重建有效上下文，已保存/取消草稿不恢复；时间输入在换算前分别校验小时与分钟，非法时间/明显格式错误就地提示并聚焦且阻止保存，合法复杂表达式仍显示“待重新计算”。
8. **冻结文档**：`design-system.md`、`navigation-map.md`、`design-freeze.md`、`change-log.md`、`verification-report.md` 已同步；新增 `implementation-guidelines.md` 作为正式前端重构实施约束。
9. **设计冻结前最终补丁**：自动化新建/编辑表单统一使用 `mgDetailPageHeadHTML` 输出唯一标题，移动端紧凑居中 17/600、正文不重复标题，桌面端左返回 + 左对齐 22/600；同步核对添加模型连接/编辑模型连接/设置子页/其他二级页面无重复标题；时间错误文案精简为“时间无效，请输入 00:00 至 23:59 之间的时间。”与“请输入有效的运行计划，例如每天 09:00。”；复杂调度补充正数间隔与 5 字段数值 Cron 基础合法性校验（字段范围 0–59/0–23/1–31/1–12/0–7、字段数 5、正整数步长、禁止空列表项与错误分隔符、范围起止合法），非法表达式阻止保存，合法但不支持计算的表达式继续显示“待重新计算”；完整调度解析属于正式业务后端模块职责。

## 原型简化与边界

- 所有认证、模型/凭据、自动化调度/运行/重试、PM2 控制、文件/Git/终端/预览/服务均为**前端本地模拟**，不连接真实后端、不读写真实文件或密钥；刷新后数据恢复初始状态。
- 自动化虚拟时钟固定周三 10:00，仅用于演示计划与下次运行一致性；正式实现必须接入真实调度器/后端状态，不迁移模拟时钟与假数据。
- 凭据输入为密码类型且仅存在于页面内存；取消/离开清空；保存后仅显示掩码；验证 URL/history/sessionStorage 与 DOM 不残留明文。
- 移动软键盘、安全区、横屏为 CSS/状态模拟；本轮仍无真机测试条件，**未执行 iOS Safari / Android Chrome 真机验证**，真机验证需在正式开发阶段完成，不将 Chromium 模拟等同于真机。
- 本轮只修改 `docs/prototypes/ui-redesign/v3.2.1/`，未运行整仓 `pnpm check` / `build` / E2E；V3.2 目录与截图未改动。
