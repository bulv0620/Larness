# 规格与工程入口

从 [AGENTS.md](../AGENTS.md) 进入工作流，依次阅读 [工程宪法](../CONSTITUTION.md)、[当前状态](../STATUS.md) 和 [路线图](ROADMAP.md)，再按当前任务阅读 `spec.md`、`plan.md`、`tasks.md`。接口与安全规则见 [工程文档](../docs/README.md)。发布后跟踪、待决事项与已发现的对齐差异集中在 [遗留问题](../docs/open-questions.md)。

## 1. 切片索引

### S0

- [000 S0 视觉 Demo](000-visual-demo/spec.md)

### M0

- [010 M0 工程底座与可信启动](010-foundation/spec.md)
- [015 初始化修复与体验收敛](015-initialization-hardening/spec.md)
- [016 TUI 页面与交互统一](016-tui-experience/spec.md)
- [017 开发与打包运行统一入口](017-unified-entry/spec.md)

### M1

- [020 M1 项目、会话与最小 Agent](020-workspace-agent/spec.md)

### M2

- [030 M2 开发资源与窗口层](030-dev-resources/spec.md)
- [031 M2-9 项目窗口与终端交互修正](031-project-windows/spec.md)
- [032 M2-10 共享默认工作区](032-default-workspace/spec.md)
- [033 M2-11 纯终端体验](033-terminal-experience/spec.md)
- [034 M2-12 右侧资源区简化](034-resource-sidebar/spec.md)
- [035 M2-13 固定默认项目](035-default-project/spec.md)
- [036 对话区重构与真实任务计划](036-conversation-experience/spec.md)
- [037 M2-16 对话区与外围视觉统一](037-conversation-theme/spec.md)
- [038 M2-17 消息框与紧凑审批](038-message-bubbles/spec.md)
- [039 M2-18 对话滚动边缘过渡](039-chat-edge-blur/spec.md)
- [041 M2-19 审批盾牌与上下文圆环](041-composer-controls/spec.md)
- [042 M2-20 终端空态与历史入口](042-terminal-entry/spec.md)
- [043 M2-21 Agent 关闭终端同步 Tab](043-agent-terminal-close/spec.md)
- [044 M2-22 Agent 终端保留 Shell](044-agent-shell/spec.md)
- [045 M2-23—M2-26 工作区体验收敛](045-workspace-polish/spec.md)
- [046 M2-27 Git 文件行补充动作](046-git-file-actions/spec.md)
- [047 M2-28 Git 空态与刷新提示收敛](047-git-feedback/spec.md)
- [078 Git 日常操作体验](078-git-workflow/spec.md)（done）

### M3

- [040 M3 开发服务与隔离预览](040-services-preview/spec.md)
- [048 R0-1 M3/M4边界与完全自主部署文档同步](048-service-deploy-boundary/spec.md)
- [049 M3-7 工作区侧栏与窗口层修正](049-workspace-sidebar/spec.md)
- [051 Agent 工具描述与执行契约](051-agent-tool-contract/spec.md)
- [052 M3-11 工作区前端交互优化](052-workspace-polish/spec.md)

### M4

- [050 M4 命令行部署与 PM2 服务观察](050-deploy/spec.md)

### M5

- [060 M5 多模型、自动化与更新](060-extension/spec.md)
- [061 DeepSeek 官方接入、模型与思考档位](061-deepseek-integration/spec.md)
- [063 多 Provider、能力矩阵与上下文压缩](063-multi-provider/spec.md)
- [064 定时任务与调度器](064-scheduler/spec.md)
- [065 npm 分发与版本更新提示](065-launcher-updater/spec.md)
- [066 跨平台安装与运行 PoC](066-cross-platform/spec.md)
- [067 安全复核、发布清单与文档定稿](067-release-hardening/spec.md)
- [068 发布后界面与输出纠错](068-ui-fixes/spec.md)

### M6

- [070 运行时效率：前缀缓存、上下文预算与停止语义](070-runtime-efficiency/spec.md)
- [071 Turn 恢复与数据保留](071-turn-recovery/spec.md)
- [072 工具调用错误预算：补丁容错、参数修复与命令用法](072-agent-error-budget/spec.md)
- [073 上下文预算：读文件分页与结果裁剪](073-context-budget/spec.md)

### 发布后

- [074 成果展示与临时文件折叠](074-result-presentation/spec.md)
- [075 Windows 交互终端自动选择 Shell](075-windows-terminal-shell/spec.md)
- [076 项目资源文件管理器](076-file-explorer/spec.md)
- [077 模型连接、能力目录与平台接入](077-model-connections/spec.md)（done）
- [079 计划步骤即时更新](079-plan-progress/spec.md)
- [080 计划终态呈现](080-plan-terminal-state/spec.md)
- [081 Agent 内核轻量化](081-agent-lean/spec.md)
- [082 Agent 内核重构](082-agent-kernel/spec.md)
- [083 项目开发服务与全局 PM2 运维](083-service-model/spec.md)
- [084 Agent Profile 收敛与会话 Token 统计](084-agent-profiles-and-usage/spec.md)
- [085 长任务连续执行：取消任务级预算并改为上下文换页](085-long-task-continuity/spec.md)
- [086 项目指令、项目记忆与用户偏好](086-project-memory/spec.md)（done）
- [087 联网搜索工具与独立搜索连接](087-web-search/spec.md)（done）
- [088 文档与图片附件解析、能力路由与会话外呈现](088-document-attachments/spec.md)（done）
- [089 会话级前缀缓存：静态前缀分层、断裂归因与压缩可达](089-session-prefix-cache/spec.md)（done）
- [090 Provider 失败重试、诊断与标题超时](090-provider-retry/spec.md)（done）
- [091 跨 Turn 工具结果回放](091-cross-turn-tool-replay/spec.md)（done）
- [092 搜索与目录列表默认忽略构建产物](092-search-ignore/spec.md)（done）
- [093 工具面与结果预算](093-tool-interface/spec.md)（done）
- [094 跨 Turn 操作日志](094-operation-log/spec.md)（done）
- [095 单一 Agent 模式：plan 常驻与项目指令层级](095-single-agent-mode/spec.md)（done）
- [096 命令 allowlist 与本轮审批复用](096-command-approvals/spec.md)（done）
- [097 流式启动 L0 只读工具](097-streaming-reads/spec.md)（done）
- [098 Agent 基准任务与请求级 A/B](098-benchmark/spec.md)（done）
- [099 edit 参数容错](099-edit-arg-repair/spec.md)（done）
- [100 探索效率](100-exploration-efficiency/spec.md)（done）
- [101 更大仓库基准任务](101-deep-repo-benchmark/spec.md)（done）
- [102 外部真实仓库 A/B](102-real-repo-ab/spec.md)（done）
- [103 真实仓库探索：精确标识符优先](103-exact-identifier-search/spec.md)（dropped）
- [104 宽搜索目录摘要](104-search-directory-summary/spec.md)（done）
- [105 简单单文件任务不创建计划](105-simple-task-plan/spec.md)（dropped）
- [106 宽搜索 Top files 摘要](106-search-top-files/spec.md)（dropped）
- [107 多轮基准采集脚本](107-benchmark-rounds/spec.md)（done）
- [109 文件工具作用域：放开项目外读取](109-external-read-scope/spec.md)（done）
- [110 新会话继承最近选择的审批策略](110-session-approval-default/spec.md)（done）
- [111 手动停止按失败效果呈现](111-manual-stop-failure/spec.md)（done）
- [112 服务生命周期命令：start / stop / tui / status / logs](112-lifecycle-commands/spec.md)（ready）
- [113 Git 历史浏览：提交、合并与单文件修订](113-git-history/spec.md)（ready）
- [114 Git 资源区扁平分段：文件 / 更改 / 历史](114-git-resource-tabs/spec.md)（done）
- [115 非 Git 项目隐藏资源分区](115-conditional-resource-tabs/spec.md)（ready）
- [116 Git 历史泳道图](116-git-lane-graph/spec.md)（done）
- [117 历史列表行布局：去掉异常行高与 ref 干扰](117-history-row-layout/spec.md)（done）
- [118 展开提交时泳道线连续](118-expanded-row-lanes/spec.md)（done）
- [119 历史行信息密度重排](119-history-row-density/spec.md)（done）
- [120 文件树工具行作用域标签与毛玻璃圆角](120-file-tree-scope-header/spec.md)（done）
- [121 Agent 询问用户与结构化回答](121-agent-user-input/spec.md)（done）
- [122 继续后的终态提示与重试语义](122-turn-slice-notices/spec.md)（done）
- [123 中断 Turn 统一为错误与重试](123-interrupted-as-error/spec.md)（done）
- [124 终态提示改为左侧淡色小卡片](124-settled-notice-card/spec.md)（done）
- [125 写屏障结算与 larness unlock](125-lock-settlement/spec.md)（done）
- [126 过期 auth E2E 修复](126-stale-auth-e2e/spec.md)（done）
- [127 计划即时更新提醒与结果回显](127-plan-liveness/spec.md)（done）
- [128 文件树点击空白取消选中](128-file-tree-deselect/spec.md)（done）
- [129 文件上传下载与传输面板](129-file-transfers/spec.md)（done）
- [130 传输粘贴落点与底部摘要收敛](130-transfer-paste-footer/spec.md)（done）
- [131 传输摘要区分总数与进行中](131-transfer-counts/spec.md)（done）
- [132 传输摘要视觉重做与分隔线统一](132-transfer-footer-visuals/spec.md)（done）
- [133 答复中的文件链接改为应用内打开](133-answer-file-links/spec.md)（done）
- [135 侧栏底部显示服务端主机身份](135-server-host-label/spec.md)（done）
- [136 停止后进程退出与安装目录占用](136-shutdown-exit/spec.md)（done）
- [137 Passkey 登录页点击时获取新 challenge](137-passkey-login-freshness/spec.md)（done）
- [138 统一文件列表与 Git 历史的行状态视觉](138-list-row-states/spec.md)（done）
- [139 底部传输与 Git 工具栏改为进度环卡片](139-footer-cards/spec.md)（done）
- [140 文件树切换显示默认忽略项](140-file-tree-show-ignored/spec.md)（done）
- [141 文件树拖拽移动文件与目录](141-file-tree-drag-move/spec.md)（done）
- [142 会话右侧消息导航条](142-conversation-navigator/spec.md)（done）
- [143 会话边缘渐隐避让滚动条](143-conversation-edge-gutter/spec.md)（done）
- [144 侧栏拖手判定区域避让滚动条](144-resize-hit-area/spec.md)（done）
- [145 执行过程展开限高与失败行统一折叠](145-process-record-scroll/spec.md)（done）
- [146 按实例区分 Passkey 注册名](146-passkey-instance-identity/spec.md)（done）
- [147 停止后残余进程强制结束](147-stop-residual-process/spec.md)（done）
- [148 会话文件拖入遮罩](148-conversation-file-drop/spec.md)（done）
- [149 成果文件卡使用 Material 类型图标](149-artifact-file-icons/spec.md)（done）
- [150 本机 PM2 管理命令](150-pm2-cli/spec.md)（done）
- [151 管理面只配 host 和 port，按域名使用 Passkey](151-access-config/spec.md)（done）
- [152 管理面支持跨主机 HTTPS 反代](152-reverse-proxy/spec.md)（done）
- [153 Web 页面切换时保持会话与资源连续](153-web-shell-continuity/spec.md)（done）
- [154 Web 重构阶段 1：设计系统、公共组件与认证页面](154-web-design-system-auth/spec.md)（done）
- [155 Web 重构阶段 2：导航体系、管理空间与设置模块](155-web-navigation-settings/spec.md)（done）
- [156 Web 重构阶段 3：对话工作区](156-web-conversation-workspace/spec.md)（done）
- [157 Web 重构阶段 4：资源工作区](157-web-resources/spec.md)（done）
- [158 Web 重构阶段 5：自动化与运维](158-web-automation-ops/spec.md)（done）
- [159 Web 重构阶段 6：兼容清理与整体验收](159-web-ui-closure/spec.md)（done）
- [160 Web 重构阶段 7：V3.2.1 双端视觉对齐](160-web-visual-alignment/spec.md)（done） · [双端审计](160-web-visual-alignment/acceptance.md)
- [161 Web 重构阶段 8：全局视觉精修与交互优化](161-web-ui-polish/spec.md)（done） · [17 条人工反馈](161-web-ui-polish/acceptance.md)
- [162 Web 排版与列表密度](162-web-typography/spec.md)（done）
- [163 开发模式启动加载超时修复](163-dev-web-load/spec.md)（done）
- [164 文件树与 Git 面板视觉对齐](164-web-tree-git-polish/spec.md)（done）
- [165 对话消息流重新设计](165-web-message-stream/spec.md)（done）
- [166 已认证的远程项目目录浏览](166-authenticated-directory-browsing/spec.md)（done）
- [167 Web 字号规范收口](167-web-typography-constraints/spec.md)（done）

各切片保留稳定编号与路径。详细任务状态及验收门以路线图为准；`acceptance.md`、`closure.md`、`poc.md` 和 `review.md` 记录当时的验证与决策。切片历史中的计划或待办按其记录日期阅读。

新增切片沿用三位编号，选择可用编号并在路线图登记所属阶段。模板见 [spec](_templates/spec.md)、[plan](_templates/plan.md)、[tasks](_templates/tasks.md)。

## 2. 状态

spec 的状态写在 front matter：

```yaml
---
id: 020-workspace-agent
status: ready        # draft | ready | active | done | blocked
depends_on: [010-foundation]
---
```

| 状态 | 含义 |
|---|---|
| `draft` | 只有范围，不可实现；启动前必须补全 |
| `ready` | 目标、验收、契约、任务齐全，可开始 |
| `active` | 有任务进行中 |
| `done` | 全部任务完成且门禁通过 |
| `blocked` | 存在未决边界或外部依赖 |
| `dropped` | 经人类确认不再执行，保留切片路径、任务 ID 与原因 |

`ROADMAP.md` 是进度总表；`STATUS.md` 是**当前状态快照**（进行中 / 阻塞 / 最近收口），已收口明细在 [历史状态日志](../docs/log/2026-11.md) 与各切片 `tasks.md` / `acceptance.md`。三者冲突时以 `ROADMAP.md` 的任务状态为准，并立即修正其他两处。

## 3. 任务 ID 与粒度

- 格式：`D0-1`、`M0-1`、`M1-1`（阶段前缀 + 序号）。
- 一个任务应能在 0.5–2 天内完成，并产生可验证的增量。
- 一个任务只对应一个提交；不允许“顺手”完成下一个任务。
- 任务必须有：目标、交付物、依赖、验收、测试、涉及路径。

## 4. 从 draft 到 ready

- [ ] 目标 / 非目标清晰，与其他切片不重叠；
- [ ] 至少 3 条 Given-When-Then 验收场景；
- [ ] 接口 / 数据 / 配置变更已写入 `docs/contracts/*`；
- [ ] 安全、权限、失败与恢复路径已覆盖；
- [ ] 任务拆到可执行粒度，依赖无环；
- [ ] 测试计划覆盖成功、失败、权限、并发；
- [ ] 人类负责人确认。

未满足以上条件时，Agent 必须停在 `draft`，先补 spec 并请求确认，不得直接实现。

## 5. 写作要求

- 用“必须 / 禁止 / 应当”区分强制级别；避免“尽量”“可能”。
- 验收写成可执行场景，而不是形容词；UI 任务附视觉基线要求与复现命令。批量证据只写入本地 `.artifacts/visual/<切片编号>/`，仓库只保留验收摘要、脚本和必要的精选基线，详见 [仓库规范](../AGENTS.md)。
- 引用契约与宪法时给出相对链接，不复制大段内容。
- 失败路径与权限路径至少占验收场景的三分之一。
- 所有成功 / 失败 / 状态提示必须遵循 [统一消息反馈](../docs/architecture/ui-feedback.md)：操作反馈用 `@larness/ui` 的 `Toast`，不得新增行内提示条；字段校验与区域状态留在原位。
- 不在 spec 中写实现细节（放 `plan.md`）；不在 `plan.md` 中改需求。

## 验收产物

Web 阶段 6 按[精简验收](../docs/architecture/web-ui-migration.md#阶段-6-精简验收)执行。以下历史视觉脚本用于按需复现。

- Git 保存验收摘要、可复现脚本、测试夹具和精选基线。批量截图、录屏、运行日志及明细报告仅保存在本地，换机器后需重新采集。旧文档中的历史结果不代表当前版本已通过。
- 认证与控件使用 `node scripts/visual-auth.mjs --review-final` 后再运行 `node scripts/build-geometry-report.mjs`。导航使用 `node scripts/visual-stage2.mjs`。对话工作区使用 `node scripts/visual-stage3.mjs`（完整模式校验不可变版本化清单 `specs/156-web-conversation-workspace/baselines/stage3-expected-states.v2.json`（152 状态；旧 v1 保留只读）与 `baselines/stage2-155/` 哈希；`--only`/`--skip-composite` 仅写独立 `.artifacts/visual/156-partial/` 并标记 `partial-*`）。产物分别位于 `.artifacts/visual/154/`、`.artifacts/visual/155/` 和 `.artifacts/visual/156/`。
- 资源工作区使用 `node scripts/visual-stage4.mjs`（production build + 隔离真实 `e2e-server`/临时夹具；完整模式校验 `specs/157-web-resources/baselines/stage4-expected-states.json`（77 状态）、`baselines/stage4-v2/` 当前精选基线（含 provenance 校验；旧 `baselines/stage4/` 只读保留）与阶段 2 历史基线；`--only`/`--skip-composite` 仅写独立 `.artifacts/visual/157-partial/` 并标记 `partial-*`）；产物位于 `.artifacts/visual/157/`。
- `--compare-baseline` 默认读取仓库中的 DS-1 原始基线。只有显式使用 `--capture-baseline --round NAME` 和 `--compare-baseline --against NAME` 才对照指定的本地候选。勿将新采集结果作为原基线覆盖。运行前按切片文档准备环境。像素比较和 PNG 元数据扫描要求 `python3` 可导入 Pillow。阶段 2 未迁移区域用 `node scripts/visual-auth.mjs --stage2-regression` 验证。
- `pnpm check:artifacts` 检查 Git 索引中的产物和已暂存的基线改动，已接入 `pnpm check`。暂存后再检查，不要强制添加忽略项。新基线放入切片的 `baselines/` 并说明用途，旧切片已登记的历史证据保留原位。

## 6. 新增切片流程

1. 复制 `_templates/` 下的 `spec.md`、`plan.md`、`tasks.md` 到新目录，验收时填写 `acceptance.md`。默认只维护这四份文档，审计和映射表放入对应章节。
2. 填写 front matter，初始状态 `draft`。
3. 在 `ROADMAP.md` 增加里程碑 / 任务行与依赖。
4. 完成第 4 节清单后改为 `ready`，并在 `STATUS.md` 指向它。
