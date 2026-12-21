# Review C · NAV-7 / NAV-8 模型、联网搜索与记忆（执行者自检）

- 日期：2026-12-21
- 环境：Chromium + 真实 e2e Server + Vite dev web（真实登录、SQLite、假模型目录/合成 WebSearchService，仅测试夹具）；1440×900 与 390×844；light/dark；截图保存至 `evidence/review-c/` 并逐张实际打开查看（23 张）。
- 证据清单：
  - 模型：`1440-models-list-light.png`、`1440-models-detail-light.png`、`1440-models-add-light.png`、`1440-models-detail-dark.png`、`390-models-detail-light.png`、`390-models-add-light.png`
  - 联网搜索：`1440-web-search-light.png`、`1440-web-search-add-light.png`、`1440-web-search-quota-light.png`、`1440-web-search-delete-confirm-light.png`、`1440-web-search-dark.png`、`390-web-search-light.png`、`390-web-search-add-sheet-light.png`
  - 记忆与偏好：`1440-memory-list-light.png`、`1440-memory-detail-light.png`、`1440-memory-detail-dark.png`、`1440-memory-create-light.png`、`1440-memory-forget-confirm-light.png`、`1440-memory-empty-review-light.png`、`1440-memory-missing-light.png`、`390-memory-list-light.png`、`390-memory-detail-light.png`、`390-memory-create-light.png`

## 对照结果

- 模型：桌面 232px 侧栏 + 持久分组；列表 68px 行/30px 图标；详情按 350px 列表 + 右侧内容，连接头、同步状态、能力提示、显隐 `Switch`、连接管理列表与原型一致；添加连接桌面 22/28 标题 + 平台按钮/字段/石墨主按钮一致，无旧弹窗并存。深色 token 正确；390 列表/详情/添加单列、返回“模型与凭据”完整、字段与主操作可见、无横向溢出。
- 联网搜索：状态卡（Globe 图标/当前连接/开关）、搜索连接行（Provider · 区域 + 掩码 Key、当前状态、4 个带标签图标动作）、每轮配额三行详情；添加/配额/删除确认桌面居中弹层（22px 圆角/380px 危险确认）与 390 底部面板、标题/关闭/字段/主按钮层级正确；无多余说明文案。掩码替代明文，截图与 DOM 无 Key。
- 记忆与偏好：桌面列表（作用域/项目/状态、预算条与计数、项目开关、记忆行状态/kind/key/固定图标）；宽屏详情为列表 + 右侧详情（22/28 标题、状态/kind/key/已固定、来源/使用/修订/置信度/更新与过期、固定/忘记、标题/内容编辑与保存/取消）；新建与详情在窄屏为独立页（返回“记忆与偏好”+ 17/22 标题），移动表单字段全宽、按钮堆叠、无溢出；删除确认 90 天抑制说明使用 v321 危险确认；空筛选结果与缺失实体均显示明确空态/错误与返回操作；深色详情 token 正确。
- 所有 23 张截图采集时 `document.scrollWidth/body.scrollWidth <= innerWidth` 检查通过（无横向溢出）。

## 发现与修正

1. 记忆宽屏详情中“项目”选择器使用 `flex-1` 被拉宽到 ~700px，与列表页/原型紧凑控件不一致 → 改为桌面固定 260px（移动保持自适应），重拍 `1440-memory-detail-light.png` 后控件行左对齐紧凑；单测通过。
2. 390 联网搜索行副标题在窄宽下换行时出现行尾悬空 `·` → 将 Provider/区域合并为一段、掩码 Key 为独立段并保留间隙，重拍 `390-web-search-light.png` 后无悬空分隔符。
3. 真实 Server 验证发现关闭“启用项目记忆”后列表 API 返回 `MEMORY_DISABLED`，原实现会显示“记忆读取失败”造成误导 → 专门渲染“项目记忆已停用”空态、禁用新建记忆、保留开关可重新启用，并在设置更新后同步失效记忆查询；`e2e-auth/memory.spec.ts` 验证停用刷新、启用恢复与后续详情/创建流程。
4. 模型/联网/记忆在响应式断点切换时通过带 key 的列表/详情槽位保留当前实体与草稿（组件测试覆盖）；`useOverlayHistory` 在 opening 阶段关闭也回收 guard 历史，避免快速 Esc 残留历史。

## 自动化与范围

- `pnpm --filter @larness/web test:file src/features/settings/memory src/features/settings/webSearch src/features/settings/models src/components/layout/ProjectSidebar.test.tsx src/features/management` 通过；`pnpm check` 通过（以本轮最终运行记录为准）；`e2e-auth/web-search.spec.ts`、`e2e-auth/memory.spec.ts` 通过。
- 旧 `MemoryDialog` 测试等价覆盖：项目列表/预算/忘记确认→`MemoryPage.test` 项目列表/忘记确认；review 接受/拒绝→详情审核测试；另新增全局/项目作用域切换、项目开关、创建校验/失败/替换、固定、恢复、乐观并发冲突、未保存 guard/beforeunload、断点保留草稿、异步迟到响应隔离、缺失实体与真实 Server E2E。
- 临时截图采集脚本仅用于生成证据，未纳入提交；未修改冻结原型、服务端产品代码、契约或依赖。真实设备/软键盘未验证项保留发布前补验。
