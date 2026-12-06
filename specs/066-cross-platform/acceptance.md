# M5-4 跨平台验收记录（2026-11-08，Windows 11 2026-11-10，Windows 10 2026-11-18，Ubuntu 24.04 2026-12-06）

> 状态：`done`（2026-11-08 人类确认当前范围）。macOS Apple Silicon 已完成；Windows 11 x64 于 2026-11-10 完成终端/命令/PM2 实现与实机验证；Windows 10 x64 于 2026-11-18 由用户确认实机复测通过；Ubuntu 24.04 x64 于 2026-12-06 完成实机验证，Ubuntu 22.04 仍待实机。仓库 CI 已删除。

## 已完成（macOS Apple Silicon）

| 项 | 结果 | 证据 |
|---|---|---|
| Node 20 / 22 / 24 | 通过 | 20.19.3 / 22.23.4 / 24.22.2 的 `pnpm check` 均通过（562 / 10 skip） |
| 构建 | 通过 | `pnpm build` |
| 原生模块 | 通过 | `platform-smoke`：better-sqlite3、node-pty、文件系统 |
| npm 包安装 | 通过 | `verify-npm-pack.mjs --install`；160 文件，`larness 0.1.0` |
| 终端 bootstrap | 通过 | 修复 `/bin/sh` 对 `exec --` 的不兼容；macOS / 预期 Linux dash 均使用 `(exec "$@")` |
| 公共 npm 发布 | 通过 | `larness@0.1.0` |

## Windows 11 x64（2026-11-10 实机）

环境：Windows 11 家庭中文版 build 26200，AMD64，Node.js 24.9.0，npm 11.6.0，pnpm 10.34.9。Node.js 22.23.0 另通过平台冒烟与命令/PTY 定向测试；全量 check 只在 Node 24.9.0 记录。

| 项 | 结果 | 证据 |
|---|---|---|
| `pnpm check` | 通过 | Biome、typecheck、web 141 / agent 42 / server 549 通过，31 跳过（平台条件），0 失败 |
| `pnpm build` | 通过 | Server 四入口、Web 生产构建 |
| `scripts/platform-smoke.mjs` | 通过 | better-sqlite3、node-pty（ConPTY）、文件系统 |
| `verify-npm-pack.mjs --install` | 通过 | 162 文件；临时全局安装 `larness 0.1.0` |
| TUI（源码 `node app.js` 与构建后 dist） | 通过 | ConPTY 中启动、渲染、Ctrl+C 正常退出并停止 Server/Web |
| 终端 | 通过 | ConPTY 创建/输入/resize/关闭；Ctrl+C 后保留 Shell；进程树清理；argv 原样传递 |
| 命令 | 通过 | 真实命令、`.cmd` shim（npm/pnpm）、取消/超时、输出限额、进程树终止 |
| 临时服务与预览 | 通过 | 监听探测、服务登记/注销、预览代理与限流 |
| PM2 正式服务 | 通过 | 临时 prefix 安装 pm2@7.1.2、私有 PM2_HOME、启动/替换/健康失败回滚/对账 |
| 定时脚本 | 通过 | 脚本运行、超时/取消、进程树清理 |
| 文件 / Git / 路径 | 通过 | 文件读写、Git 状态/提交/推送、盘符与反斜杠边界 |
| 锁 / IPC / 日志 / 数据库 | 通过 | Named Pipe、单实例锁、日志轮转、SQLite 迁移/备份 |
| Mock Playwright E2E | 通过 | `pnpm test:e2e`：19/19 |
| Auth Playwright E2E | 通过 | `pnpm test:e2e:auth`：18/18（Chromium，虚拟认证器） |
| 生产构建 E2E | 通过 | `pnpm test:e2e:prod`：18/18 |

## Windows 10 x64（2026-11-18 用户确认）

用户确认已在 Windows 10 x64 实机完成复测并通过，范围按 M5-F1-W10：安装、TUI、终端、命令、PM2。具体 OS build、Node / npm 版本与命令日志未回填；本记录不补写未提供的细节。

| 项 | 结果 | 证据 |
|---|---|---|
| 安装 / TUI / 终端 / 命令 / PM2 | 通过 | 用户确认（2026-11-18）；详细版本与日志未回填 |

## Ubuntu 24.04 x64（2026-12-06 实机）

环境：Ubuntu 24.04.2 LTS (Noble) x86_64，kernel `6.14.0-27-generic`，Node.js `24.23.0` / npm `11.21.3` / pnpm `10.34.9`；另用 Node.js `22.23.5` 复跑原生模块冒烟。系统未安装 `build-essential` 且 sudo 需要密码，本次使用从 Ubuntu 24.04 官方包解出的 `gcc-13 13.2.0` / `make 4.3` / `binutils 2.42` 本地工具链（与 `build-essential` 等价）配合系统 `python3 3.12.3` 完成编译验证；安装文档仍要求 `build-essential`。`lsof 4.95.0` 存在。

| 项 | 结果 | 证据 |
|---|---|---|
| `pnpm install --frozen-lockfile` | 通过 | 删除 `node_modules` 后全新安装；`node-pty` 由仓库开发依赖 `node-gyp@12.4.0` 从源码编译，`build/Release/pty.node` 存在 |
| `pnpm check` | 通过 | Biome、6 包 typecheck；Web 69 文件 / 513 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 204 文件 / 1173 通过 / 21 跳过 |
| `pnpm build` | 通过 | Server 四入口与 Web 生产构建 |
| `node scripts/platform-smoke.mjs` | 通过 | `better-sqlite3`、`node-pty`（真实 `/bin/echo`）、文件系统；Node 24.23.0 与 22.23.5 |
| `node scripts/verify-npm-pack.mjs --install` | 通过 | 880 文件；临时全局安装 `larness 0.7.1` |
| npm 默认全局安装 | 通过 | `npm install -g --prefix` 未加 `--allow-scripts`；`node-pty` 编译成功，安装包内 PTY 可创建；`larness start` / `status` / `stop`，`/api/health` 200，数据目录 0700，锁与端口释放 |
| TUI（真实 PTY） | 通过 | `pnpm test:tui:pty` 15 个场景，含 built / dev、配对、日志/审计、resize、Ctrl+C、SIGTERM、SIGHUP、启动失败与外部结束后的锁释放 |
| 终端 / 命令 | 通过 | `pnpm check` 的 PTY / 命令 / 进程树用例 + Auth E2E `terminals`、`commands` |
| PM2 正式服务 | 通过 | `pnpm test:pm2:m4`：2 文件 / 2 项通过，真实 PM2 启停、替换、健康回滚与对账 |
| 服务与预览 | 通过 | `pnpm test:poc:m3`：9 通过 / 3 跳过；服务、预览与监听进程识别用例包含在 Server 全量中 |
| Mock Playwright E2E | 通过（串行） | `pnpm test:e2e --workers=1`：27/27。默认并行在本机出现既有加载/交互时序抖动，失败项均可单项通过 |
| Auth Playwright E2E | 通过 | `pnpm test:e2e:auth`：23/23 |
| 生产构建 E2E | 通过 | `pnpm test:e2e:prod`：23/23 |
| 文件 / Git / 路径 / 锁 | 通过 | Server 全量中的 files / git / pathGuard / lock / IPC 用例；Auth E2E 的 files、git、project 流程 |
| Ubuntu 22.04 x64 | 未验证 | 本次没有 22.04 实机；不据此宣称通过 |
| Linux musl / ARM | 不承诺 | 同 spec NG-2 / NG-3 |

本次 Ubuntu 修复：

- 根 `devDependencies` 增加 `node-gyp@^12.4.0`。pnpm 的生命周期环境没有把其内置 `node-gyp` 放进 PATH，Linux 无 `node-pty` 预编译时 `pnpm install` 会以 `node-gyp: not found` 失败；显式开发依赖后全新安装与 `pnpm rebuild node-pty` 均通过。
- 管理面信号处理从 `process.once` 改为 `process.on`，并在已开始停止时忽略重复 SIGINT / SIGTERM。TUI supervisor 在连接断开后会再次发送 SIGTERM；旧行为下第二次信号走默认动作，可能在 SQLite / 实例锁释放前杀死进程，留下 `larness.lock`。
- 修正 `scripts/test-tui-pty.py` 的 ADR-077 后启动入口（built 使用 `dist/tui.js --managed`，dev 使用源码入口），并把手动外部结束场景改为验证干净退出与锁释放。
- 修正 `e2e/demo.spec.ts` 的侧栏拖拽落点：144 将命中带收窄到 5px 后，旧坐标 `+3` 已落在相邻面板，改为从 1px 分隔线中心起拖。

## 待实机验证

| 平台 | 项 | 结果 |
|---|---|---|
| Ubuntu 22.04 x64 | `pnpm check` / build / platform-smoke / pack 安装 / 终端 / 命令 / PM2 | 待用户实机；不支持据此宣称 22.04 通过 |

## 手工验证命令

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm build
node scripts/platform-smoke.mjs
node scripts/verify-npm-pack.mjs --install
```

- Windows 11 / Windows 10 已完成终端/命令/PM2 实机验证；Ubuntu 仍按待验证记录 build / platform-smoke / pack 结果，不标“完整支持”。
- 记录 OS 版本、Node / npm 版本、失败日志与限制。

## CI

- 按用户要求删除 `.github/workflows/ci.yml`；不再使用 GitHub Actions。
- 三平台结果由用户实机填写；未验证平台不标通过。

## 结论

M5-4 按 macOS 当前范围完成，G5 条件通过。Windows 11 / Windows 10 的实现及实机验证已完成；Ubuntu 24.04 x64 已于 2026-12-06 完成实机验证，Ubuntu 22.04 仍待实机，见 [发布后跟踪](../../docs/open-questions.md#发布后任务与待验证项)。支持矩阵由 M5-F3 更新。
