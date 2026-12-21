# Review A · NAV-3 管理空间骨架与响应式导航（执行者自检）

- 日期：2026-12-21
- 环境：macOS、Chromium（Playwright）、production mock build（`VITE_USE_MOCKS=1`，固定 390/1024/1440/320 视口、`reducedMotion: reduce`、浅/深主题），截图脚本 `test-results/stage2/capture-review-a.mjs`（仅测试产物，未入库）。
- 实际打开查看的截图：`evidence/review-a/1440-settings-root-light.png`、`1440-settings-root-dark.png`、`1024-settings-root-light.png`、`1440-settings-section-light.png`、`390-workspace-drawer-light.png`、`390-settings-root-light.png`、`390-settings-section-light.png`、`390-settings-root-dark.png`、`320-settings-root-light.png`（已逐张实际查看）。

## 对照结果

- 桌面侧栏：实测 `232×900`（x=0,y=0），白底/右侧 1px 分割线，头部“返回工作空间”+ `Larness`，四组导航（个性化/AI 与工具/管理/实例），底部退出登录；与 `v321-d-settings-appearance/models` 侧栏结构一致；浅/深 token 正确。
- 桌面设置首页：标题“设置”左上 x=264、y=34（视觉基线约 36），26/32/600；分组标题 13/18/500、列表 18px 圆角/无投影/内容白底、行高 54、图标容器 30×30/8px、分割线缩进、右侧真实当前值 + 16px chevron；内容最大宽 800、左对齐；无额外副标题/说明小字。
- 移动设置首页：390px 与 320px 无横向溢出；顶部返回“工作空间” + 32/38/600 标题；列表同语言；管理组与退出登录在移动显示；底部滚动自然裁切可滚动，无按钮遮挡。
- 工作区移动抽屉：280px 抽屉展示项目/会话/最近 + 新增“设置”入口（44px 行）与五底部入口，遮罩模糊；与原型移动抽屉方向一致。
- 桌面管理分区切换：侧栏节点实例保持不变、`aria-current="page"` 正确、内容区标题切为 26/32/600；无侧栏销毁/位移；测试验证容器 899↔900 只切换布局、不写历史，工作区隐藏 `hidden/inert/aria-hidden` 后快捷键不触发且 DOM/订阅不重建。
- 弹出层/焦点：桌面/移动基础导航均无焦点陷阱/遮挡；新建的确认弹窗使用统一 `ConfirmDialog appearance="v321"`。

## 发现与修正

1. 初版激活侧栏项的图标容器被额外设为白底，侧栏选中行出现明显白块，与冻结原型低对比选中态不一致。→ 移除激活态图标容器白底覆盖，保留 tone 背景；重建 production mock 后重拍并实际查看，视觉与原型一致。
2. 移动 320×568 首屏仅显示到“当前登录/关于 Larness”上方，管理组/退出需滚动；确认页面可滚动且无溢出，符合窄屏列表自然滚动要求，无需压缩行高/删内容。

## 范围说明

- 本节点仅验证骨架/导航；各设置分区业务内容在 NAV-4～NAV-8 实施（当前临时分节提示将在后续任务替换，不作为最终页面）。
- 自动化：`pnpm --filter @larness/web test:file src/features/management src/navigation src/components/layout/ProjectSidebar.test.tsx src/app/AppShell.baseline.test.tsx src/app/WorkspaceRuntime.test.tsx` 8 文件 / 57 项通过；`pnpm --filter @larness/web typecheck` 通过；`biome check` 通过；截图脚本所有视图 `overflow=0`、`errors=[]`。
- 真机（iOS Safari / Android Chrome）未验证，保留至发布前补验；未修改冻结原型、服务端、契约或依赖。
