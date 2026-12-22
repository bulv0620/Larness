# 阶段 4 验收记录 · Web 重构阶段 4（资源工作区）

> 状态：**进行中 / 目标保持 `review`**。2026-12-22 正式授权启动，执行者内部审查后连续实施；全部任务、验证与文档完成后保持 `review` 等待独立验收，不推送/合并/发布/进入阶段 6。
> 分支 `task/157-web-resources`，基线 `e805f28a`（阶段 3 收口）。测试/视觉统一使用隔离端口 3740/3741 与临时数据目录，避开阶段 5 并行 worktree 与真实用户数据。

## 1. 进度

- RES-1：`done`（2026-12-22，功能审计/规格/计划/任务/视觉验收方案建立；文档提交）。
- RES-2：`done`（2026-12-22，资源工作区外壳/布局偏好/响应式分栏/移动端全屏；新增 4 测试文件 23 项、全量 Web 145 文件 938 项与 typecheck 通过；视觉 Review A 并入 RES-8 实看）。
- RES-3：`done`（2026-12-22，文件面板/文件树/编辑器/传输子视图与视觉迁移；新增 4 项、文件/传输/FileWindow/Workspace 16 文件 129 项通过；视觉 Review B 并入 RES-8 实看）。
- RES-4：`done`（2026-12-22，Git 主 Tab/分段/Diff Tabs/响应式与视觉迁移；新增 4 项、Git/Diff/Workspace 9 文件 59 项通过；视觉 Review C 并入 RES-8 实看）。
- RES-5：`done`（2026-12-22，终端主 Tab/隐藏保活/移动快捷栏与视觉迁移；新增 3 测试文件、终端相关 5 文件 27 项通过；视觉 Review D 并入 RES-8 实看）。

## 2. 环境与验证基线

- 待最终门禁填写：日期、Node/pnpm/Playwright、隔离端口（Mock web 3740；真实 Server/预览 3741/3740 或按脚本记录）、临时数据目录、命令与退出码/用例数/偶发记录。运行命令前临时目录确认不落在真实用户数据目录。

## 3. 验收场景结果

- A1–A8：待实现与验证后逐项记录（命令/测试/E2E/视觉证据引用/未验证项）。

## 4. 视觉 Review 与接受差异

- 待 Review A–G 完成后记录关键截图路径、发现与修正、原型并排、接受差异（如阶段 3 侧栏默认宽度保持 272 而非原型自动折叠；compact/narrow 阈值；现有真实服务能力 vs 原型模拟启动等）。

## 5. 功能与连续性回归

- 待记录阶段 1/2/3 代表回归、旧浮窗测试等价替换、阶段 0 连续性、设置隐藏、认证失效、秘密扫描。

## 6. 回退演练

- 待最终在隔离 worktree 逆序 revert 阶段 4 提交至基线 `e805f28a`，记录每步树一致/无未跟踪/服务端与历史基线零差异/偏好与资源不被清理。

## 7. 未验证项（按 Q13/环境边界）

- 真实 iOS Safari/Android Chrome、真实软键盘/输入法候选窗/系统返回手势/非零安全区硬件/读屏/200% 缩放/其他浏览器/平台；真实 Provider 流式长任务与外部网络；正式 PM2 服务与公网预览（阶段 5/发布前）；Chromium 模拟不冒充真机。

## 8. 验收材料路径

- 规格：[spec.md](spec.md) · 计划：[plan.md](plan.md) · 任务：[tasks.md](tasks.md) · 功能审计：[feature-inventory.md](feature-inventory.md) · 视觉方案：[visual-acceptance.md](visual-acceptance.md)
- 视觉脚本/证据（待 RES-8）：`scripts/visual-stage4.mjs`、`.artifacts/visual/157/`（本地不提交）
- 真实业务 E2E（待 RES-7）：`e2e-auth/phase4-resources.spec.ts` 及更新后的 `files/git/terminals/...`
