# Review B · NAV-5 设置首页、外观、当前登录、关于（执行者自检）

- 日期：2026-12-21
- 环境：Chromium + production mock build（`VITE_USE_MOCKS=1`）、1440×900 / 390×844、light/dark、`reducedMotion: reduce`；脚本 `test-results/stage2/capture-nav4.mjs`、`capture-review-b.mjs`（测试产物）。
- 实际打开查看的截图：
  - `evidence/review-b/1440-appearance-light.png`、`1440-appearance-dark.png`（桌面外观）
  - `evidence/review-b/390-appearance-sheet-light.png`、`390-appearance-sheet-dark.png`、`320-appearance-sheet-light.png`（移动外观 BottomSheet）
  - `evidence/review-b/1440-settings-root-light.png`（设置首页真实摘要布局）
  - `evidence/review-b/1440-login-light.png`、`390-login-light.png`（当前登录）
  - `evidence/review-b/1440-about-light.png`、`390-about-dark.png`（关于 Larness）
  - `evidence/review-b/1440-workspace-topbar-dark.png`（迁移后的工作区顶栏）

## 对照结果

- 设置首页：桌面 232px 侧栏、26/32/600 标题 x=264、分组间距/18px 圆角列表/行高 54/30px 图标容器与原型一致；外观摘要显示真实 `浅色`、模型/联网显示真实未配置状态、当前登录显示真实本机状态；无冗余解释小字；移动端保留管理组与退出按钮，桌面由侧栏承担。
- 外观：桌面一级页面与 `v321-d-settings-appearance` 结构一致（标题/主题分组/三行/图标 tone/选中背景 + 右侧 check），按简洁文案原则移除原型说明句；三行实测 54px 高、x=264、宽 736；深色 token 正确，选中行 #22304c。
- 移动外观：BottomSheet 从底部弹出、顶部 26px 圆角、标题 + 44px 关闭按钮、三行 54px；关闭/返回后焦点归还“外观”行（组件测试验证），390/320 overflow=0；未增加重复说明。
- 当前登录：真实字段放分组 54px 信息行（当前来源/登录方式/所属实例/签发/有效期/Passkey 备份），mock 环境无真实 session 时显示“—”，不伪造 Passkey 数据；单测验证真实 session 值且不渲染 CSRF/clientSessionId；退出登录走确认 + 原 `useLogout` 清理。
- 关于 Larness：版本/主机/系统/来源/初始化/服务状态 + CPU/内存/磁盘/采样时间；缺失显示“—”，高占用使用 `text-ds-danger`；单测覆盖真实版本、版本未知、指标格式化与错误状态。mock 截图中版本/初始化为“—”（mock 无 bootstrap），真实值由单测与 NAV-10 真实 Server 证据覆盖。
- 迁移后的工作区顶栏（`1440-workspace-topbar-dark.png`）：不再包含“外观与主题”菜单、版本徽标与主机指标；保留会话/项目状态、通知入口、设置入口与侧栏按钮；无布局溢出；外观/版本/指标均有新设置页可达。

## 发现与修正

1. 移动端紧凑导航返回按钮在 390px 下“设置”显示为“设…”，实测 span `clientWidth=25 / scrollWidth=31`。根因是 `PageHeader`/`CompactNavigation` 返回按钮的 `max-w-full` + 文本 `min-w-0 truncate` 在 shrink-to-fit 网格单元内过早收缩。→ 修正公共返回操作：返回按钮 `shrink-0` + 原型尺寸 padding，文本 `whitespace-nowrap`，保留 44px 触控与焦点环；重建后实测 span 31/31、截图完整显示“设置”；补充 PageHeader/CompactNavigation 组件断言，防止回归。
2. 设置首页/外观在 mock build 中无真实 bootstrap/credentials/session，摘要使用“未配置/本设备”或不写无效版本，不写死版本号；真实摘要由 API 层单测与 NAV-10 真实 Server 验证。

## 自动化与范围

- `pnpm --filter @larness/web test:file src/features/settings/account src/features/settings/appearance src/features/management src/components/ui/PageHeader.test.tsx src/components/ui/CompactNavigation.test.tsx` 全部通过；`typecheck` 通过；`pnpm test:e2e -- conversation-theme.spec.ts demo.spec.ts new-chat.spec.ts` 28/28 通过（主题步骤已迁移到真实设置路径并保留原断言）。
- 旧 `HostMetricsIndicator`/`useHostMetrics` 停止使用并移除，其格式化/空样本/高占用断言迁移到 `AboutPage.test.tsx`（CPU/RAM 文本、缺样本“—”、>90% danger）。
- 真机未验证项保留发布前补验；未修改冻结原型、服务端或契约。
