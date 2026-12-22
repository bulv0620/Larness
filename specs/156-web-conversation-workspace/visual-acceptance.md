# 156 视觉验收方案

> 2026-12-22 阶段 3 已收口。[最终验收](acceptance.md#14-最终验收)汇总了独立复验结果和发布前补验范围。

[规格](spec.md) · [计划](plan.md) · [任务卡](tasks.md) · [功能审计](feature-inventory.md)

## 1. 基准与原则

- 视觉基准：`docs/prototypes/ui-redesign/v3.2.1/`（Design Frozen，不修改）；组件/变量沿用 [154 设计系统](../154-web-design-system-auth/acceptance.md) 与 `docs/prototypes/ui-redesign/v3.2.1/design-system.md`。
- 文案基准：统一文案设计原则（简洁自然克制；默认不显示解释性副标题/分组说明/逐项描述；真实状态/值/错误/恢复/安全/可访问名称保留；不缩小字体/降透明度掩盖冗余）。
- 验收方式：production build 启动真实页面/真实 Server 夹具，实际浏览器截图并**逐张实际打开查看**，与冻结原型同场景并排对照；DOM 存在/单测通过/CSS 数值不能替代视觉检查；每个 Review 修正后重跑受影响测试与截图。
- 阶段 1/2/未迁移区域（认证、管理空间/设置、资源面板/窗口业务、旧共享组件）不得出现意外样式污染；新样式作用域限定 `.ws321-*`。

## 2. 冻结原型对照范围

| 原型参考 | 正式页面/状态 | 对照重点 |
|---|---|---|
| `v321-d-home-1440x900.png` | 桌面新会话 | 272px 侧栏（品牌/收起/新建对话/搜索/待处理/自动化/运维/项目/设置）、圆角 24px 主面板、居中“今天想做什么？”32/40/600、Composer 宽度/圆角/工具栏/发送圆 |
| `v321-m-home-mobile-390x844.png` | 移动新会话 | 52px 顶栏（菜单+徽标/居中“新对话”/胶囊）、28/36 标题、项目 chip、22px Composer/44px 工具栏/项目外置结构、44 触控 |
| `v321-m-chat-question-390x844.png` | 移动对话（等待回答） | 顶栏标题+状态线、计划步骤竖线/状态标记/待回答、问答卡片标题/选项/主次按钮、底部停靠 Composer/44px 工具、内容可滚动无截断 |
| `v321-m-chat-completed-390x844.png` | 移动对话（完成/成果） | 助手正文/列表/代码、成果区/文件列表/操作按钮、用户气泡浅灰、反馈状态、Composer |
| `v321-m-chat-stopped-question-390x844.png` | 移动停止后 | 停止不留 waiting/running 残影、保留历史结果、Composer 发送态、状态行“已停止” |
| `v321-d-collab-1024x768.png` | 桌面对话（窄协作） | 64px 轨道/会话头 54px、标题/状态/操作、时间线宽度/计划/成果、Composer 停靠/圆角、资源区边界（资源面板阶段 4 仅参照外围） |
| `v321-d-automation-1440x900.png` 等 | 仅侧栏/顶栏/面板骨架参照 | 不实现自动化/运维新页面 |

其他状态（审批、失败、中断、重连、长文本、错误、附件、拖放、模型菜单、策略菜单、桌面/移动抽屉）按 `design-freeze.md` / `design-system.md` 规则评审。

## 3. 视口、主题与状态矩阵

| 项目 | 值 |
|---|---|
| 正式视口 | 320×568、375×812、390×844、430×932、768×1024、1024×768、1280×800、1440×900、1920×1080 |
| 断点专项 | 工作区桌面/移动 767↔768、管理外层 899↔900、资源栏 1279↔1280（现有阶段 2/4 边界）；纠偏后新增 767/768 新会话浅深、1024 轨道对话、1279 对话 |
| 额外 | 横屏 844×390；短视口/软键盘模拟 390×420、320×320；非零安全区（top 47/bottom 34/left 24/right 24）；200% 缩放等效布局 |
| 主题 | light、dark、system-light、system-dark；`prefers-reduced-motion: reduce` 抽查 |
| 核心状态 | 新会话（桌面/移动、项目选择）、对话完成/运行中/等待开口/等待审批/失败/中断/停止/自动继续、长对话滚动与导航/回到最新、执行过程展开限高、成果文件/预览/终端、附件托盘/已发送/预览/拖放遮罩、模型菜单/思考/策略/联网、抽屉打开、待处理导航 |
| 失败/边界状态 | 加载中、加载失败+重试、空会话、发送失败保留草稿/恢复/忽略、附件错误/上限、审批过期/提交失败、问答其他/跳过确认/超时、断线重连+banner/重试、长文本/长路径/长命令/320px、无模型/目录错误/无联网；纠偏后新增长项目/长模型窄容器、短视口问答/审批/停止、断线等待问答、加载失败（390/1440）、无模型（390/320）、附件草稿托盘/本地预览、问答其他/跳过确认 |

## 4. 几何、可访问性与交互检查

- 桌面侧栏 272±1px（220–360 可拖），收起 64±1px 图标轨；项目/会话/导航行高与 44 触控（移动）；主面板圆角 24px、间距/边距按设计；顶部无旧 48px TopBar。
- 移动顶栏高 52px + safe-top；居中标题 15.5/20/600；菜单/胶囊 44px；抽屉宽 min(318px, 100%-44px)、26px 圆角、44px 行/关闭；安全区公式。
- 新会话桌面标题 32/40/600，移动 28/36/600；Composer 桌面 24px 圆角、padding 16/12/12/16、输入 16/26、工具栏 36px、可见圆 34/命中 36、自然单行高 104±6；移动 22px 圆角、padding 14/12/8/14、16px 输入、工具栏 44、可见圆 36/命中 44、单行约 102±6；页面无横向溢出。
- 时间线：用户气泡背景 `--ds-bg-secondary`、圆角 20/20/7/20；助手正文无旧卡片边框；计划步骤状态标记/竖线；过程展开区限高 ≤min(50dvh,420px)+内滚；成果卡/按钮 44 触控；结算小卡片 w-fit/neutral/danger 色；`role=log`/导航条/滚动边缘/回到最新。
- 待处理：卡片圆角/18px、警告/品牌 kicker、选项列表可键盘操作、主按钮 44、field 错误就地；无行内提示条（Toast 唯一操作反馈）。
- 对比度：沿用阶段 1 的 WCAG alpha 合成公式与用途阈值；覆盖新 token 组合（用户气泡文字、助手正文、Composer 占位/禁用/焦点边框、状态点/图标、审批/问答主次按钮、危险/警告/成功、抽屉/侧栏选中项）。
- 焦点/键盘：所有交互控件 `:focus-visible` 可见；抽屉焦点陷阱/Esc/关闭归还；菜单/审批/问答/模型两级/策略/确认/附件预览键盘操作；工作区隐藏时快捷键隔离。
- 交互：真实点击/输入/发送/Enter/Shift+Enter/IME 边界/停止/重试/批准/拒绝/回答/跳过/附件拖放与预览/滚动定位/抽屉/设置往返/刷新/认证失效；无未处理页面异常。

## 5. 自动化与证据要求

- 视觉脚本：`node scripts/visual-stage3.mjs`（production build + 隔离真实 `e2e-server`/虚拟认证器；固定 locale/timezone/DPR/时间/主题/禁用动画；双 SHA-256 稳定；按状态核对真实项目目标/会话标题/侧栏 active/状态/菜单/资源树/错误态；DOM 几何断言；对比度检查；秘密扫描仅覆盖正式输出；原型并排图；前序阶段回归样本）。第二轮纠偏后完整模式当前预期 **152** 个状态，必须与提交的不可变版本化清单 `baselines/stage3-expected-states.v2.json` 完全一致（缺失/多余/重复/非法名均失败；旧 `stage3-expected-states.json` 保留只读，后续矩阵变更须新增 vN 清单并更新脚本引用，`scripts/check-artifacts.mjs` 拒绝修改/删除既有基线）；7 组冻结原型并排（含 64px 轨道对话同态）与 8 个阶段 2 回归样本均强制完整性，8 张精选回归基线及 SHA-256 manifest 位于 `baselines/stage2-155/`；基线缺失/哈希变化即失败并指向 README 重建命令。`--only`/`--skip-composite` 为局部运行，只在独立目录 `.artifacts/visual/156-partial/` 写出结果并标记 `partial-pass`/`partial-failed`，绝不改动完整 `.artifacts/visual/156/` 与主 `secret-scan.json`，不会声称完整通过；脚本自动验证证据路径被 Git 忽略。
- 证据输出到 `.artifacts/visual/156/`（不提交）；仓库只提交脚本、摘要与验收文档（`acceptance.md` / `review-*.md` 根目录），以及 `baselines/` 中经人工精选的回归基线、哈希清单与预期状态集合。
- 每个 Review（A–D/E）实际打开关键截图与并排图，记录发现/修正/复验；失败/偶发/未验证如实记录。
- 门禁负例与部分运行：`node --test scripts/visual-stage3-gate.test.mjs` 覆盖缺失/重复/非法/多余状态、预期 manifest 不一致、回归基线缺失/哈希变化、部分运行结论；完整运行默认端口 3220（阶段 2 回归基线包含来源地址），切端口时不应当作完整回归证据或需保留该差异说明。
- 未验证（与 Q13 一致，留发布前补验）：真实 iOS Safari/Android Chrome、真实软键盘/输入法候选窗、系统返回手势、真实非零安全区、读屏、200% 缩放、其他浏览器/平台；Chromium 模拟不冒称真机通过。


## 6. 第二轮独立验收纠偏视觉更新（2026-12-22）

- 业务状态断言：`waitForReady` 校验 `workspace-home[data-workspace-status]`（ready/error）、新会话可见项目目标精确名称、会话真实标题与桌面侧栏 `aria-current="true"` 行、状态文本（完成后/等待回答/等待批准/已停止/执行失败/正在同步/加载失败）、会话操作菜单与 ≥1280 资源树 `note.txt`；错误态显式断言加载失败与中文重试，禁止把列表失败/空列表/加载中当正常样本。
- 新增 9 状态共 152：`sessions-error-1280x800-light`/`sessions-error-390x844-light`、`empty-catalog-390x844-light`、`expired-approval-390x844-light`、`expired-question-390x844-light`、`send-failure-390x844-light`、`redacted-failure-390x844-light`、`touch-844x390-error-light`、`long-input-question-320x320-light`；配套几何断言（长输入高度 cap/pending zone 可见可滚/主按钮与停止命中/触控 44px）。
- 隔离与负例：局部证据与局部秘密扫描写到独立 `.artifacts/visual/156-partial/`；正式秘密扫描只扫顶部 4 份 JSON + `screens/` + `prototype-side-by-side/`（本轮 4 文本/159 PNG 0 命中）；negative.patch 注入会话列表 500 跑 `mx-conversation-768x1024-light` 必失败（partial-failed 退出 1）；局部运行前后完整正式目录哈希不变。
- 证据：本地 `.artifacts/visual/156/`（`manifest.json`/`geometry-contrast-report.json`/`regression.json`/`prototype-comparison.json`/`secret-scan.json`/`screens/`/`prototype-side-by-side/`）与 `.artifacts/visual/156-partial/`（局部，不提交）；验收结果见 [acceptance §10](acceptance.md#10-第二轮独立验收纠偏验收2026-12-22)。


## 7. 第三轮独立验收纠偏视觉/回归复核（2026-12-22）

- 视觉脚本仅更新几何判定：工具栏项记录 `disabled`，工作区列表失败的 `new-chat` 状态要求“添加附件”禁用且不再要求禁用控件命中中心；其余状态下居中的工具栏控件仍强制中心可命中，人数/尺寸/对比度/业务状态断言与 152 状态清单、既有 v2 清单与历史视觉基线均未改动。
- 本地新证据另存 `.artifacts/visual/156/review3-corrective/{full,partial,negative}/`（原 `.artifacts/visual/156/` 历史证据保留）：完整模式 152/152 状态双哈希稳定、0 几何失败、84/84 对比度、7/7 冻结原型并排、8/8 阶段 2 回归零像素差、秘密扫描（4 文本 + 159 PNG）0 命中，结论 `passed`（提交 `67cd3865`）；`--scan-only` 0 命中；gate 单测 6/6；局部 `--only long-input-question-320x320-light` 写独立 `.artifacts/visual/156-partial/`（已移动归档）`partial-pass`，完整目录前后 SHA-256 一致；隔离脚本副本注入会话列表 500 跑 `mx-conversation-768x1024-light` 得 `partial-failed` 退出 1，完整目录哈希前后一致。
- 阶段 1 视觉：`visual-auth.mjs --review-final --round original-ports` 在隔离证据/构建目录重拍 508 图，对第三轮 508 张 PNG 逐字节一致（差异 0/缺失 0/额外 0）；对阶段 1 归档的 22 张 `auth-l3` 顶部差异（y≤172）与第二轮一致。阶段 0 Mock E2E 28/28、阶段 1/2 真实 Auth E2E 58/58 与 Prod E2E 58/58 覆盖前序连续性；未改动既有 `baselines/stage2-155/` 8 张精选基线与 v2 预期状态清单。


## 8. 第四轮独立验收纠偏视觉/回归复核（2026-12-22）

- 视觉门禁收紧：工具栏禁用控件不再统一跳过中心命中。共享判定 `composerToolbarIssues` 仅对明确预期的列表失败 `new-chat` 状态“添加附件”允许禁用并豁免命中；其余居中 `new-chat` 状态正向检查“添加附件”存在、可用且中心命中；列表失败仍保留 `添加附件` 禁用断言；其余工具栏禁用项（如发送）仍在具备命中几何时检查中心命中。
- 回归与负例：`scripts/visual-stage3-gate.test.mjs` 新增 1 项（共 7 项）覆盖正常附件命中、就绪态被置 `disabled=true` 的变异必须报告 `unexpectedly disabled` + `not hit-testable`、列表失败禁用豁免与缺失/误启用；隔离脚本副本在 `mx-new-chat-390x844-light` 确认附件原本可用后再设置 `disabled=true`，运行结果 `partial-failed` 退出 1（本地日志与报告见 `.artifacts/reports/156/review4-corrective/` 与 `.artifacts/visual/156/review4-corrective/partial-disabled-negative/`）；正常局部运行 `partial-pass`。
- 完整视觉最终结果、矩阵/基线完整性与原 `.artifacts/visual/156/` 保护见 Review I 与 [acceptance §12](acceptance.md#12-第四轮独立验收纠偏验收2026-12-22)；未新增/重命名任何状态，152 状态清单与既有 v2/阶段 2 基线保持只读。


## 9. 第五轮独立验收纠偏视觉/回归复核（2026-12-22）

- 本轮未新增/重命名/删除视觉矩阵状态，未修改 `scripts/visual-stage3*.mjs`、视觉矩阵 v2 清单、阶段 1/2 归档与 `baselines/stage2-155/`；阻止发送/重试时的原因文案与禁用态仅在对应失败/权限条件出现，正常失败/停止结算态的视觉与既有 152 状态断言保持。
- 完整视觉结果、矩阵/基线完整性、gate 单测与扫描结果见 [Review J](review-j.md) 与 [acceptance §13](acceptance.md#13-第五轮独立验收纠偏验收2026-12-22)；原 `.artifacts/visual/156/` 历史证据按既有归档/恢复口径保护。
