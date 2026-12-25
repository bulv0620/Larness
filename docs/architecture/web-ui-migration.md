# Larness Web 正式 UI 重构实施方案

2026-12-20 · 方向已确认 · 基线 0.9.0 / 切片 152 → [V3.2.1 冻结设计](../prototypes/ui-redesign/v3.2.1/design-freeze.md)

**第一批交付要证明用户在手机上离开对话、打开设置、再回来时，任务仍在推进，草稿和附件仍在，待审批项仍可操作。** 先保护这条真实路径，后续逐个替换界面。首批范围见 [153 规格](../../specs/153-web-shell-continuity/spec.md)。

[功能映射](#2-正式功能迁移清单) · [状态边界](#3-页面与状态的所有权) · [阶段交付](#5-实施顺序与退出条件) · [验收与回退](#6-发布验收与回退)

## 1. 范围和决策顺序

- [早期提案](ui-redesign.md)记录探索过程。尺寸、层级、明暗主题与交互以[冻结规范](../prototypes/ui-redesign/v3.2.1/design-system.md)、[导航图](../prototypes/ui-redesign/v3.2.1/navigation-map.md)和[实施约束](../prototypes/ui-redesign/v3.2.1/implementation-guidelines.md)为准。正式管理侧栏采用 232px，旧提案里的 208px 或 264px 不适用于此处。
- 业务能力依照[工程宪法](../../CONSTITUTION.md)、已接受 ADR、[REST](../contracts/rest-api.md)、[事件](../contracts/ws-events.md)、[资源视图](../contracts/resource-views.md)和实际入口核对。样张中的测试通过数、服务地址、待处理总数、模型健康等必须有真实来源。缺数据时省略或显示不可用，不伪造成功。
- 保留 React、React Router、TanStack Query、Zustand、Tailwind、Radix、Lucide 和现有 Monaco、xterm。只替换 Web 呈现及必要的状态归属。无新服务端协议、数据库迁移、认证方式、调度语言或全局状态库。禁止生产包导入原型脚本和假数据。
- [ADR-085](../adr/ADR-085-web-presentation.md)集中处理旧视觉、浮窗、运维弹窗和顶栏四项变化。D1–D4 已确认。153 已就绪，保持现有呈现和协议。后续切片按[仓库门禁](../../specs/README.md)逐项核准。

### 统一文案设计原则（2026-12-21 确认，阶段 2–6 同样遵守）

界面应简洁、自然、克制，让用户通过清晰的标题、操作名称、图标、布局和当前真实状态理解页面。严格控制解释性文字和描述性小字；默认不显示解释性小字，只有存在明确信息价值和实际使用必要性时才保留。信息优先通过短标题、清晰操作名称、当前真实状态/设置值、合理的布局层级和用户主动展开的帮助表达；冗余文案直接删除，**禁止通过缩小字号、降低透明度或使用更浅灰色隐藏冗余文案**。

1. 默认不展示解释性副标题。
2. 默认不为每个列表项增加描述小字。
3. 默认不为每个分组增加功能说明。
4. 操作名称不需要附近文案重复解释。
5. 当前值与真实状态优先于用途介绍（设置项默认名称 + 当前值、状态、开关或进入箭头）。
6. 复杂说明按需折叠展开；多步骤帮助使用简短分段或有序步骤，不把首屏删除的长文案拼成另一大段文字。
7. 安全、权限、异常及恢复信息必须保留：真实业务状态、当前配置值、路径/资源信息、字段校验反馈、剩余尝试次数、配对码/注册窗口有效期、来源与域名识别、高风险或不可逆操作影响说明、完成下一步所必需的操作指引、可访问名称及读屏信息不得机械删除。
8. 无描述时布局必须自然收缩：公共组件 `description`/`subtitle` 等属性保持可选，未提供时不渲染节点、不留 margin/gap/固定高度/空白占位，不在组件内部自动生成解释性默认文案。
9. 禁止通过降低可读性掩盖冗余文案。
10. 页面信息密度来自真实业务内容。

本原则为人类明确授权的正式设计方向，冻结原型 `docs/prototypes/ui-redesign/v3.2.1/` 保持不变；与原型之间的必要差异记录在 [154 验收记录 §9.2](../../specs/154-web-design-system-auth/acceptance.md#92-接受的差异仅-54-允许范围) 及 [154 规格 §9.1](../../specs/154-web-design-system-auth/spec.md#91-统一文案设计原则2026-12-21-收尾确认阶段-26-同样遵守)。

## 2. 正式功能迁移清单

下列路径相对 [apps/web/src](../../apps/web/src/)。每行是现有行为的核对入口。实施时先在旧版记录成功、失败与权限受限样例，附到对应验收记录。表中“保留”意味着新界面中有可达操作和结果。

| 现有代码入口 | 新位置及必须保留的行为 | 回归证据 |
|---|---|---|
| features/auth/HomeRoute、AuthScreen、AccessNotice、useAuth | 登录、注册与访问提示。先 bootstrap 判定来源，再查会话。沿用本机批准、配对码、Passkey、拒绝/过期/重试、同实例不同 RP。浏览器不能自行批准设备 | e2e-auth/auth、startup，另测撤销后深链 |
| app/AppShell、components/layout/TopBar、HostMetricsIndicator | 会话标题显示当前任务；菜单待处理跳到对应审批或问题；外观、版本、主机指标放设置或实例详情；连接异常留在当前页面。只展示可知范围的计数 | e2e-auth/sidebar、conversation；离线再连 |
| ProjectSidebar、features/projects、lib/useNewSession、stores/localSessionsStore | 桌面导航及手机抽屉。项目增改、会话搜索/分页/重命名/归档、项目排序与折叠、默认工作区和独立会话的区别均保留 | e2e/new-chat、e2e-auth/default-workspace |
| features/chat/Welcome、Composer、ModelControl、AttachmentTray、useConversationFileDrop | 新会话与续聊共用输入区。首条发送沿用真实建会话流程；按 Key 选模型，保留思考、联网、权限、附件拖放/预览/移除及转录过程。运行中只留草稿，无隐式排队 | Composer、ConversationDrop、SessionModel、AttachmentStrip 单测，e2e/web-search |
| Timeline、TimelineItemView、MessageNavigator、SessionUsageLine、SettleNotice | 输出、步骤、命令、用量、跳转、接续和结算。保留历史失败与中断；只有真实后续验证能证明同一问题通过时才标已修复 | TimelineContinuation、timelineSequenceGap、timelineSendScroll、e2e-auth/commands |
| PendingApproval、PendingQuestion、CommandCard、ResultCard | 需要用户操作时就地显示对象与后果。提问和授权独立；保留命令详情、停止、重试及真实成果跳转。仅按当前契约提供可用按钮 | timelineApproval、PendingQuestion、e2e-auth/conversation |
| ProjectResourceSidebar、components/sections、ResourceDock、WindowLayer、WindowTabs | 统一资源入口，手机全屏，桌面分栏。所有来源复用同一资源身份；保留项目作用域、已开标签、快捷键和恢复能力 | windowLayout、workspaceScope、e2e/panel-resize |
| features/files、windows/FileWindow、QuickOpenFiles、FileLinkProvider、features/transfers | 文件树/搜索/快速打开/忽略项/拖放移动、上传下载和传输进度、图标、链接、预览编辑、外部变更和脏稿保护。传输入口放文件页工具栏，保留进行中指示 | e2e-auth/files、file-links，FileWindow、dragTargets |
| features/git、GitChangesPanel、GitHistoryPanel、windows/DiffView | 变更、暂存与取消、恢复、提交、分支、远端动作、历史及指定版本差异。保留动作创建/执行/状态读取、确认和锁冲突处理 | e2e-auth/git；同路径两个提交并存 |
| features/terminals、windows/TerminalWindow、TerminalView | 创建、选择、重命名、历史、复制粘贴、输入租约、中断、退出、重连、输出缺口。手机提供可点按的修饰键，沿用输入控制权 | e2e-auth/terminals、TerminalClose、TerminalEntry |
| features/services、processes、windows/ServiceWindow、BrowserView | 工作空间的服务/预览。保留已有进程与登记服务目标的区别，遵循[服务与预览契约](../contracts/services-preview.md)。失效时指向登记与诊断，不拼任意端口地址 | 预览过期、拒绝、关闭后源服务存活 |
| features/models、lib/workspaceApi、webSearch、memory | 管理空间中按连接分组。保留别名、端点、更换凭据、测试、默认、显隐、能力覆盖、目录刷新、删除及错误。保留联网配置和项目/全局记忆。无右键设备提供等价菜单 | ModelSettingsDialog、e2e/web-search，凭据冲突与脱敏 |
| features/jobs/JobsDialog、api、packages/shared/src/jobs.ts（仓库根） | 自动化列表/详情/表单。保留脚本与 Agent、项目、显式时区、错过策略、权限、超时、立即执行、取消运行、历史分页、删除影响。重试只在真实 API 支持对应语义时提供 | e2e-auth/jobs，编辑 A→保存→前进→再保存；任务 B 不变 |
| features/serviceOps/ServiceOpsDialog、api | 运维列表/详情。状态、版本、部署记录、登记日志、人工启停重启和失败反馈。与开发服务隔离，不新增发布或控制命令 | e2e-auth/service-ops，停止前核对项目与服务 |
| app/ThemeProvider、styles、packages/ui（仓库根） | 跟随系统/明暗、Toast、字段错误、Dialog、焦点归还。退出登录复用原流程；版本未知时不写死版本号 | ThemeProvider、conversation-theme、键盘遍历 |

**容易误搬的原型行为**

1. 自动化表单把“每天 09:00”当作展示文本。正式输入为五字段 Cron 或固定间隔 60–604800 秒，并带时区。以 [jobs.ts](../../packages/shared/src/jobs.ts) 和现有服务端校验为准，读取返回的下次运行值。脚本沿用现有执行格式，不能直接把示例 Shell 命令当正式脚本。
2. 凭据通过现有 createCredential、updateCredentialSettings、testModelConnection 等接口。只在编辑期间持有新密钥，关闭即清理；保留 revision 冲突反馈。联网状态与模型可用性分开。
3. 任务计划、待处理和验证结果由事件与快照推导。没有跨会话聚合数据时只计当前会话并说明范围。结果缺失时给执行记录，不猜测链接或变更数。

## 3. 页面与状态的所有权

| 层 | 唯一职责 | 生命周期与约束 |
|---|---|---|
| App → HomeRoute → WorkspaceHome | bootstrap、访问提示、会话监测 | 所有受保护地址共用这条链。未授权不挂载工作区，失效清理监听及私有视图 |
| AppShell 内持久层 | useSnapshot、useSessionEvents、TerminalScreenProvider、FileLifecycle | 选中的会话变化才切订阅。路由和尺寸不作为 React key。终端缓存取全量存活 Tab，不取当前可见子集 |
| TanStack Query / 现有 timelineStore | 资源查询及失效、按序事件投影 | 保留既有 load、去重、缺口重放与断线机制；禁止在新页面并建第二份业务快照 |
| Router / navigationStore | 页面、实体、来源；既有项目与会话选择及偏好 | URL 决定当前展示，解析完成后单向调用既有选择动作。store 订阅不得反向重复 push |
| 编辑与输入 | composerStore、文件 drafts、局部编辑上下文 | 文本按会话保存。附件托盘、转录、草稿策略目前在 Composer 内，先保持实例，再按草稿 ID 提升到内存。任务草稿绑定 mode + taskId，ID 不一致拒绝保存 |
| 布局与焦点 | 可见面板、尺寸、滚动与返回位置 | 隐藏页面不可聚焦，停用其快捷键。记录消息 ID + 相对位置及是否跟随底部，历史阅读时新消息不抢滚动 |

### 建议路由（待评审）

保留 main.tsx 的 BrowserRouter，复用 App.tsx 的真实与 Mock 入口。第一步保留根路径，用查询参数表达子页面，避免拆散认证链。只解析白名单值。示例中的 ID 均为示意。

| 地址 | 行为 |
|---|---|
| / | 沿用用户已有工作区和会话选择；无会话显示新会话 |
| /?view=workspace&tab=files | 当前作用域文件页，具体路径、终端输入和编辑内容不进 URL |
| /?view=settings&section=models | 移动从设置进入，桌面直接定位模型与凭据 |
| /?view=automation&task=job_1&mode=edit | 查真实任务后初始化，缺失显示找不到，绝不回退到模板 |
| /?view=ops&app=svc_1 | 校验服务可见性后读详情，失效允许回列表 |

- 用户进入下一层 push，宽屏同级选中、规范化参数与保存完成 replace。布局切换不写历史。保存从表单进入时回到原详情，前进若再次进入编辑则重新读实体；直达编辑时 replace 为详情。避免连续两条相同详情。
- 来源只在本应用创建且匹配当前上下文时可回退；外部深链无来源则退到模块列表或工作区。管理页侧栏切换保留首次来源。系统返回先处理最上层临时面板，再还原页面，不创建第二套路由栈。
- 地址、history、持久偏好、测试快照不含凭据、配对码、命令正文、附件正文或完整草稿。异步结果按目标 ID 核对，不把迟到的 A 结果填进 B。
- 示例验收：审批中写草稿 → 设置 → 自动化 → 详情。此时另一客户端已处理审批。逐层返回后应看到最新进度、原草稿和阅读锚点，旧批准按钮不可再次提交。离线时先同步再开放动作。

## 4. 资源和布局迁移

管理页视口 <900px 走单页，≥900px 侧栏固定 232px。右侧管理容器自身 ≥900px 才分栏。1024px 应为侧栏加单页；1440px 应见列表与详情。**2026-12-23 160 P3 修订**：模型与凭据的连接详情与添加连接在桌面和手机均恢复为管理空间内独立二级页，保留 232px 侧栏、父“模型与凭据”返回、列表滚动位置与焦点恢复，不再使用宽屏主从；记忆与偏好、自动化与运维沿用各自容器规则。**2026-12-23 160 P4 修订**：自动化与运维在桌面宽容器普通首次进入、列表成功且无指定目标和恢复对象时只读展示首项（不写入、不运行、不额外入栈）；指定目标失效、加载失败、空列表或已删除对象时不自动切换到其他对象。自动化与运维分别于 VA-10、VA-11 落地。对话协作按实际空间决定，不沿用管理页阈值。窄时先折叠资源树、压缩工具栏，再切全屏，返回恢复原比例。用户主动收起与临时适配分开。

1. 先复用 windowStore 的窗口和标签作为唯一打开记录。让分栏读取同一集合，旧入口的 openFile、结果卡片、终端和服务继续走原动作。禁止双写两套 Tab。
2. 资源作用域继续使用 activeWorkspaceScope / activeWindowScope，区分 project、独立 session、global 默认工作区。以现有 tab.id 与目标区分身份，Git 保留 staged、commit、base、origPath。相同文件名不能跨项目合并。
3. 既有 larness.nav.v1 与 larness.windows.v2（内部版本 6，2026-12-25 起 Git Diff 单目标）保持原格式。新布局只新增独立版本偏好，存折叠/宽度/比例。初次按旧活动窗口确定可见 Tab；失效目标回列表、损坏尺寸回默认。传输视图继续不持久化。回滚忽略新偏好，不覆盖旧键。
4. 收起面板、路由离开、断网均不终止 PTY。显式关闭终端 Tab 沿用既有终止语义；关闭文件/差异/预览遵守批量确认与保存失败保护。隐藏 Monaco 后恢复尺寸；xterm 可见且尺寸有效后 fit。隐藏预览不能重复签票、泄露授权信息或意外抢键盘。

## 5. 实施顺序与退出条件

每一行是交付边界，后续按行另拆 0.5–2 天任务。只登记第一个切片。保留旧入口直到同一能力已在新入口验收，切换时以单一实现接管，不双挂两套业务页面。

| 顺序 | 依赖与交付 | 退出条件 |
|---|---|---|
| 0 · 153 连续性 | 现有代码上先测再拆持久层，无视觉变动 | 离开视图区与返回不重复订阅、不丢附件、不终止资源。见 [任务卡](../../specs/153-web-shell-continuity/tasks.md) |
| 1 · 基础与认证 | 153 后引入语义 token 映射与共享控件，先交付真实登录/注册 | 两个来源、拒绝/过期、已登录、深色、键盘和窄屏通过；旧页面无全局样式污染 |
| 2 · 导航与管理骨架 | 1 后接路由与外观页，再迁移实例、凭据、联网、记忆 | 真实对话→设置→返回闭环；抽屉和桌面入口共用内容；旧弹窗仅在对应模块接管后退出 |
| 3 · 对话 | 2 后按导航与待处理、新会话与附件、真实事件时间线、结果和审批分批交付 | 创建→发送→提问/审批→断线续读→结果→继续；桌面 Enter、手机换行、中文组合输入无误发 |
| 4 · 资源 | 3 后先保留 Tab 模型，依次接文件与传输、Git、终端、服务与预览 | 真实成果→差异→返回；跨项目无串读，脏文件保护、PTY 和预览隔离通过后才退出旧浮窗 |
| 5 · 自动化与运维 | 2 的容器稳定后，默认排在 4 后，复用实体导航和确认组件 | 真实调度保存、取消运行、部署历史、受控日志及错误路径可用。验证旧入口映射后撤弹窗 |
| 6 · 收口 | 所有模块完成 | 清理旧布局 CSS 和无引用依赖前查全仓消费者。按 §6 完成集成回归、旧偏好兼容测试与 Git 可回退性检查，真机项发布前补验 |

## 6. 发布验收与回退

### 阶段 6 精简验收

2026-12-23 起用于 Web 集成与收口。阶段 1–5 的历史矩阵和基线保留只读，按需查证。

- **开发时**先跑受影响的测试，提交前按仓库要求运行 `pnpm check` 和暂存产物检查。纯清理先查全仓引用，核对旧偏好读取、缺失和损坏回退。没有可见变化时无需截图。
- **集成时**在最终代码上跑一次构建和三套 E2E。同一代码、配置和环境复用有效结果，文档更新无需重跑浏览器。失败保留首次证据，先复跑失败用例。修复后复验受影响范围，共享路由、布局或生命周期变更需重跑相关套件。
- **视觉抽查**默认桌面 1440×900、手机 390×844，每端选 1–2 个代表状态，整轮共 2–4 张。明暗主题分配到不同样本，重点看主操作、文字截断、遮挡和返回路径。跨断点、触控热区和溢出用自动化断言。仅在布局风险或复现问题时追加平板、短屏或同状态对照图。无需为每个页面、主题、状态排列组合，也无需重建历阶段基线。
- **跨模块回归**覆盖对话或文件未保存内容 → 自动化 → 运维 → 返回，确认草稿、资源和订阅连续。保留鉴权、审批、项目隔离、终端生命周期、预览隔离、秘密扫描。回退仅做 Git 反向应用预检和旧偏好兼容测试，无需完整演练。真实设备按下节单独记录。
- **记录一次**，在切片 `acceptance.md` 汇总提交、环境、命令与结果、截图目录、异常和未测项。其他文档链接到该摘要，不重复粘贴日志或逐图报告。

### 工程与发布检查

- 测试索引位于 [Mock E2E](../../e2e/) 与 [真实服务 E2E](../../e2e-auth/)。先按表中用例验证，再跑 pnpm check、pnpm build、pnpm test:e2e、pnpm test:e2e:auth、pnpm test:e2e:prod。保留权限、数据和生命周期断言；仅在 ADR 生效后替换旧颜色、浮窗位置、弹窗 URL 等互斥的表现断言，并记录对应新断言。
- iOS Safari 和 Android Chrome 分别验证中文输入、软键盘与安全区、后台恢复、协议断开、系统返回、终端粘贴和横屏。每项写明设备/系统、服务版本、操作、预期、实际、证据链接；未测留空并标未测。禁止用模拟截图代替。
- 若出现命令误发、数据错写、审批绕过、项目串用、退出后继续访问、关闭视图杀进程或丢稿，停止该批发布并回退对应前端提交。旧界面重新读取实时业务状态，不重放写操作，不回滚服务端任务。回退前处理未保存内容，禁止以强制刷新清理草稿。

## 7. 本次核查边界

2026-12-20 按当前工作树静态核对关键入口、状态与测试。原型[报告](../prototypes/ui-redesign/v3.2.1/verification-report.md)记录 431 项检查，未独立重跑。前端首批重点样本覆盖 composerStore、navigationStore、timelineSequenceGap、windowLayout、workspaceScope、Composer、PendingQuestion 共 7 文件 37 项通过。随后单独执行 pnpm --filter @larness/web test，71 文件 527 项通过（包含上述样本），日志有本机 3000 端口 ECONNREFUSED，需在 WC-1 定位来源，不能据此认定真实连接已验证。新布局、生产构建、真实服务端链路和真机尚待后续实施验证。
