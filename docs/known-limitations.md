# 支持范围与已知限制

> 状态：2026-12-06。仅列出已验证或明确未实现的内容；未验证不等于支持。
> 安装/升级见 [install](guides/install.md)，发布见 [release](process/release.md)，安全见 [review](security/review.md)。

## 1. 支持矩阵

| 平台 | Node | 安装 | TUI / Server | 终端 | 命令 | PM2 | 状态 |
|---|---|---|---|---|---|---|---|
| macOS Apple Silicon | 22.22+（22.x）/ 24+ | npm 全局 | 已验证 | 已验证 | 已验证 | 已验证 | 支持 |
| macOS Intel | — | — | — | — | — | — | **不支持** |
| Windows 11 x64 | 22.22+（22.x）/ 24+ | npm 全局 | 已验证 | 已验证（ConPTY） | 已验证 | 已验证 | 支持 |
| Windows 10 x64 1809+ | 22.22+（22.x）/ 24+ | npm 全局 | 已验证（用户确认） | 已验证（ConPTY，用户确认） | 已验证（用户确认） | 已验证（用户确认） | 支持（2026-11-18 用户实机确认） |
| Ubuntu 24.04 x64 | 22.22+（22.x）/ 24+ | npm 全局 | 已验证 | 已验证（PTY） | 已验证 | 已验证（PM2 7.1.2） | 支持（2026-12-06 实机） |
| WSL | 跟随发行版 | 视作 Linux | 单列 | 单列 | 单列 | 单列 | 不计 Windows 原生 |
| Linux musl / ARM、Windows ARM | — | — | — | — | — | — | 不承诺 |

- macOS Apple Silicon 实测 Node.js 22.23.4 和 24.22.2。后续 Node.js 主版本的原生模块兼容性待验证。
- Windows 11 x64 于 2026-11-10 在 build 26200、Node.js 24.9.0、npm 11.6.0 实机验证：`pnpm check`、`pnpm build`、平台冒烟、`npm pack` 临时全局安装、TUI、ConPTY 终端、命令、临时服务/预览、真实 PM2 启停与回滚、定时脚本、文件/Git/路径。Node.js 22.23.0 另通过平台冒烟与命令/PTY 定向测试；未跑 Node 22 全量 check。
- Windows 10 x64 于 2026-11-18 由用户实机确认通过；具体 build、Node / npm 版本与命令日志未回填。实现只使用 Windows 10 1809+ 自带能力（ConPTY、PowerShell 5.1、CIM、taskkill、Get-NetTCPConnection）。
- 服务生命周期命令（`start` / `stop` / `tui` / `status` / `logs` / `restart`，112）于 2026-11-28 由用户实机确认在 Windows 通过，含 detached 启动与退出确认交互；具体 Windows 版本与逐项命令日志未回填。
- Windows 使用 PowerShell/cmd 原生；WSL 结果不计作 Windows 原生。
- Ubuntu 24.04 x64 于 2026-12-06 在 Ubuntu 24.04.2 LTS、Node.js 24.23.0 / npm 11.21.3 / pnpm 10.34.9 实机验证：全新 `pnpm install --frozen-lockfile`、`pnpm check`、`pnpm build`、平台冒烟、`npm pack` 临时安装、默认 npm 全局安装后的真实 PTY、TUI、终端、命令、文件/Git、锁、IPC、PM2 与三套 Playwright E2E。Node.js 22.23.5 另通过平台冒烟。
- Linux 的 `node-pty@1.1.0` 没有预编译，需要 `build-essential`（`g++`、`make`）和 `python3` 编译；从源码用 `pnpm install` 时仓库已声明 `node-gyp` 开发依赖。服务与预览的监听进程识别依赖 `lsof`（Ubuntu 标准安装默认包含）。
- `better-sqlite3` 固定 `13.0.3`；Windows 10 / 11、macOS 与 Ubuntu 24.04 已验证包内预编译文件。

## 2. 更新与发布

- **不自动更新**：TUI 只提示 npm 新版本，用户执行 `npm install -g larness@latest`。
- **无签名更新包 / Launcher / UpdateLock / 自动回滚**：由 npm 负责版本安装；降级用 `npm install -g larness@<version>`。
- **升级前自动备份数据库**：迁移前 `VACUUM INTO`，失败拒绝迁移；保留最近 5 份。
- **无 CI**：仓库不配置 GitHub Actions；发布由维护者本地执行并记录三端结果。
- **无 provenance**：本地发布不能生成 npm provenance；需要时由人类另行配置。

## 3. 安全边界

- **不是沙箱**：命令、npm scripts、Agent 工具、JS 定时任务、PM2 服务均以 Larness 运行账户权限执行。
- **完全自主策略**：`autonomous` 下已登记工具免逐次审批；风险需用户确认。
- **PM2 不是安全边界**：正式服务环境、密钥注入与进程权限仍需专项验证。
- **文件白名单只约束 Larness 工具**：外部进程可绕过应用锁。
- **本地信任**：同 OS 账户可读取数据目录、备份、IPC Token。
- **反向代理隔离**：Larness 不配置代理、不验证防火墙 / 安全组 / 网络隔离，也不宣称已验证；部署者必须先把后端端口限制为只允许预定代理与本机访问，再开放非回环监听。跨主机 / 容器的入口与来源规则已按 152 在隔离容器和真实 Caddy 中验证，未在两台物理机或真实公网域名 / 证书上验证。来自同一异机代理的访问者共享按实际 socket 对端的限流额度。回退到只支持同机反代的旧版本需先恢复回环监听。
- **预览**：只允许已登记本机服务；远程独立域 HTTPS 未实测。
- **生命周期命令只作用于本机同一 OS 账户**：没有远程启停、开机自启、登录自启或崩溃自动重启；主机重启后需重新 `larness start`。
- **`stop` 不停止 PM2**：PM2 守护、正式服务与部署继续运行；需要停正式服务时使用既有服务运维入口。

## 4. 功能限制

- macOS Intel 不支持。
- Windows 文件权限由用户级 ACL 保护数据目录，Larness 不额外设置 POSIX `0600`；同一 OS 账户仍可读取数据目录。
- Windows 没有 POSIX 信号/进程组。停止终端和命令时使用 `taskkill /T /F` 清理进程树；无法优雅发送 SIGTERM 的场景会记录为强制终止。
- `larness stop` 只走 IPC 优雅关闭；IPC 不可达或实例锁未释放时不自动 `kill`，需要按输出提示手动处理，避免 PID 复用误杀。IPC 已确认关闭且锁已释放后，若记录 PID 在 2 秒宽限内仍未退出，`stop` 会自动强制结束该 PID 并确认消失；成功仍退出 0，强制失败退出 1 并提示 PID。
- 后台 `daemon.log` 只捕获 Server 的 stdout/stderr（启动错误等），不替代结构化 `larness.log`；pino 日志的脱敏规则不适用于任意第三方输出。
- `logs --follow` 只跟随启动时选定的文件；日志轮转或删除后提示并退出，不自动切换到新文件。
- Windows 的 PTY 输入会把换行规范化为 CR，以匹配 ConPTY 控制台语义；浏览器终端本身发送 CR。
- 无外部通知（邮件 / Webhook / 系统通知）；定时任务只在应用内提示。
- 定时任务只支持 5 字段 Cron / 60 秒至 7 天的固定间隔；不支持任务 DAG、自动重试 / 退避。
- Agent 不能创建 / 修改定时任务；只能由已认证 Web 操作。
- 无自动更新、自动回滚、签名发布包。
- 无多用户 / 多租户；单工作空间。
- 图片输入已支持：随 Turn 可附 PNG / JPEG（每轮最多 4 张、每张 ≤4 MiB），支持视觉的模型直接看图，其余走 OCR 或拒绝；历史截图在界面回放，后续 Turn 的模型上下文只收到附件标记。
- 文档附件支持 PDF / DOCX / PPTX / XLSX / HTML / CSV / TXT / MD（20 MiB/文件、8 个/轮、400 页）；解析在主进程内执行，只有硬超时、没有 worker 隔离与「导入项目目录」通道（Q-077 / Q-080）。
- Git 历史为只读的首版：只列当前分支 HEAD 可达提交，不显示泳道图 / 分支拓扑（无分支过滤 / 只看当前分支、无 ref 泳道与图例、无可点击高亮祖先路径、无缩放、无虚拟化）；无 incoming / outgoing、无搜索 / 按作者或路径过滤、无任意两提交比较；没有 checkout / revert / cherry-pick / reset / tag 等历史写操作，也没有 blame 或 VSCode 式本地文件历史。不显示提交正文与每文件增删行数；列表分页使用 `--skip`，很深的历史翻页会变慢。合并语义只有 10px 图标与 `sr-only` 文本，不标出分支走向；每行只显示 1 个 ref 胶囊（最宽 88px，`<remote>/HEAD` 不显示，其余折叠为 `+N`），完整引用只能通过悬停 `title` 查看。
- 非 Git 仓库项目只显示文件面板，没有「更改 / 历史」分段，也没有界面内「初始化 Git 仓库」入口（`git init` 走终端或 Agent）。仓库出现后分段会自动恢复，但没有 Git 变更事件推送，依赖 15s 轮询与窗口聚焦 / 切换项目刷新，最坏有约 15s 延迟；仓库消失时同样在下次探测后收起，并丢失「更改」里未提交的提交信息。
- 文件树工具行的作用域标签按字符数（28）缩短，不按实际渲染宽度计算：中文、emoji 与等宽字体的实际宽度不同，极窄侧栏仍可能被 `truncate` 截断，完整路径只在 `title` 里。工具行没有内联筛选 / 搜索框（走「快速打开」），非 Git 项目的作用域名取自快照，项目或会话被重命名后最多延迟一个快照刷新周期。

## 5. 使用说明

- npm 11 可能提示 `install-scripts` 未审查；若策略阻止，使用
  `npm install -g larness --allow-scripts=node-pty@1.1.0`。
- 旧会话无 `model.usage` 时圆环显示“暂无统计”；推理正文刷新后不重放。

工程遗留项与待验证场景见 [遗留问题](open-questions.md)。

## 6. 平台验证清单

每个平台记录：

- OS 版本 / 架构 / Node / npm
- `pnpm check` / `pnpm build`
- `node scripts/platform-smoke.mjs`
- `node scripts/verify-npm-pack.mjs --install`
- TUI、终端、项目、会话、文件/Git、PM2（若支持）
- 失败日志与限制

未实测项保持未验证，不写成“通过”。
