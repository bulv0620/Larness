# 160 · 阶段 7 任务拆分

[规格](spec.md) · [计划](plan.md) · [审计编号](acceptance.md)

规格、任务与 P1–P4 已确认，VA-4、VA-2、VA-5、VA-6、VA-9、VA-8、VA-3、VA-1、VA-7、VA-10、VA-11 已完成并独立提交；VA-12 于 2026-12-24 完成双端集成与独立复核并提交 `review`，与 159 的 WCL-6 联合复核结果等待人类负责人确认后一起收口。编号按审计模块固定，表格按修复优先级串行排列。每项先在 STATUS 登记，先写能复现差异的失败断言，再改实现，完成后更新验收、任务和状态并独立提交。共约 18.5 人日，不含等待确认。

| ID | 工作 | 前置 | 人日 | 证据 | 场景 | 状态 |
|---|---|---|---:|---|---|---|
| VA-4 | 桌面协作分栏与文件编辑 | WCL-1～5 done + 160 已批准 | 2 | D01–02 | A5、A6 | `done` |
| VA-2 | 项目、模型与策略选择器 | VA-4 | 1.5 | D10–12、M18–20 | A2、A3 | `done` |
| VA-5 | 手机文件导航、编辑和传输 | VA-2 | 2 | M01–06 | A6、A7 | `done` |
| VA-6 | Git 变更与差异 | VA-5 | 1.5 | D04、M07–08 | A7、A8 | `done` |
| VA-8 | 预览与开发服务 | VA-6 | 1.5 | D06、M10–13 | A8、A9 | `done` |
| VA-3 | 对话时间线与执行反馈 | VA-8 | 2 | D03、M21–27 | A4、A13 | `done` |
| VA-1 | 首页、导航与认证回归 | VA-3 | 1 | D07–09、M14–17 | A1、A13 | `done` |
| VA-7 | 终端视图与快捷键 | VA-1 | 1 | D05、M09 | A8、A9 | `done` |
| VA-9 | 设置与连接层级 | VA-7 | 2 | D13–22、M28–38 | A10、A13 | `done` |
| VA-10 | 自动化列表、详情和表单 | VA-9 | 1.5 | D23–26、M39–42 | A11、A12 | `done` |
| VA-11 | 运维详情、日志与确认 | VA-10 | 1.5 | D27–30、M43–46 | A11、A12 | `done` |
| VA-12 | 双端集成与独立复核 | VA-11 | 1 | 全部编号 | A1–A13 | `review` |

## 实施卡

路径默认相对 `apps/web/src/`，脚本相对仓库根。测试就近放入同名测试或对应浏览器用例，跨端均检查 A13。VA-12 复用已通过的测试，若发现漏测先补失败用例。

- [x] **VA-4 桌面协作分栏与文件编辑**　`components/resource/{ResourceWorkspace,ResourceSplitter,ResourceFilesPanel}、styles/resource-v321.css`。先测默认/手动宽度、双击复位、分栏往返及脏稿。按 P1 更新资源契约，合并重复路径与操作行，保留多标签身份。复测编辑区宽、代码首行和深色表面。实现与实测见 [验收记录](acceptance.md#va-4-桌面协作分栏与文件编辑2026-12-23)。

- [x] **VA-2 项目、模型与策略选择器**　`features/chat/{Composer,ModelControl,PolicyControl}、features/projects、components/ui`。先测手机容器、二级返回、禁用项和取消。按 P2 对齐桌面选中行与手机底部面板，验证安全区、风险确认和焦点回收。实现与实测见 [验收记录](acceptance.md#va-2-项目模型与策略选择器2026-12-23)。

- [x] **VA-5 手机文件导航、编辑和传输**　`components/resource/ResourceFilesPanel、ResourceWorkspace、components/sections/{FileTreePanel,DemoFileTreePanel}、features/{files,transfers,windows}、styles/resource-v321.css`。先测已开文件返回列表、长路径、脏稿和队列状态。区分路径与打开项，收拢重复工具，列表行按 52px 样本复核。验证返回、保存、取消及失败重试。实现与实测见 [验收记录](acceptance.md#va-5-手机文件导航编辑和传输2026-12-23)。

- [x] **VA-6 Git 变更与差异**　`components/resource/ResourceGitPanel、features/git`。先测仓库边界、分支统计顺序、差异返回和暂存选择。让变更列表优先，保留提交校验与真实操作，检查深色差异可读。实现与实测见 [验收记录](acceptance.md#va-6-git-变更与差异2026-12-23)。

- [x] **VA-8 预览与开发服务**　`components/resource/{ResourcePreviewPanel,ResourceServicesPanel}、features/services`。先测拒绝未登记目标与停止确认对象。压缩重复地址栏，分开服务身份、普通操作、停止与日志。检查隔离、返回及失败态。实现与实测见 [验收记录](acceptance.md#va-8-预览与开发服务2026-12-23)。

- [x] **VA-3 对话时间线与执行反馈**　`features/chat、styles/workspace-v321.css`。先测提问、审批、停止、失败和重连切换时的焦点与动作。用同类型样本复核问题卡和风险摘要，收紧用量行，保留倒计时、重试条件与结果入口。实现与实测见 [验收记录](acceptance.md#va-3-对话时间线与执行反馈2026-12-23)。

- [x] **VA-1 首页、导航与认证回归**　`features/{workspace,chat,auth}、components/layout、scripts/visual-stage3.mjs`。先测首页资源默认收起且可重新展开，修正旧采集前置条件，保留展开后的可见性断言。校正首屏位置、工具顺序与抽屉分组，复核登录和帮助。实现与实测见 [验收记录](acceptance.md#va-1-首页导航与认证回归2026-12-23)。

- [x] **VA-7 终端视图与快捷键**　`components/resource/ResourceTerminalPanel、features/terminals`。先测只读租约、收起和关闭生命周期。对齐内缩、标签与快捷键，验证终端尺寸同步、底部无遮挡和关闭目标。实现与实测见 [验收记录](acceptance.md#va-7-终端视图与快捷键2026-12-23)。

- [x] **VA-9 设置与连接层级**　`features/{management,settings,models,memory}、navigation`。先测连接详情、添加、取消和返回来源。按 P3 处理层级，统一表单与弹窗间距，复核外观、联网、记忆、登录、关于和退出。检查凭据脱敏。实现与实测见 [验收记录](acceptance.md#va-9-设置与连接层级2026-12-23)。

- [x] **VA-10 自动化列表、详情和表单**　`features/jobs、navigation`。先测首次进入、无效 ID、编辑未保存、无写请求。落实 P4 自动化分支，调整任务摘要、真实调度字段与保存区。验证禁用态和错误定位。实现与实测见 [验收记录](acceptance.md#va-10-自动化列表详情和表单2026-12-23)。

- [x] **VA-11 运维详情、日志与确认**　`features/serviceOps、navigation`。先测恢复目标失效、日志来源及停止确认绑定。落实 P4 运维分支，调整详情主次和日志标题，验证权限错误与危险动作不串对象。实现与实测见 [验收记录](acceptance.md#va-11-运维详情日志与确认2026-12-23)。

- [x] **VA-12 双端集成与独立复核**　`本切片 acceptance.md、相关回归测试`。汇总 76/76 审计编号实测与批准保留项，联合复核 159 A1–A8 和 160 A1–A13；修正 3 处集成测试漂移与 stage3 对话框可访问名称采集，完成一次精简集成门禁（check、build、Mock 33/33、Auth 87/87、Prod 87/87、4 张生产截图与秘密扫描 0、Git 反向应用只读预检）。已提交 `review` 等待人类负责人验收，记录见 [验收记录](acceptance.md#va-12-双端集成与独立复核2026-12-24)。
