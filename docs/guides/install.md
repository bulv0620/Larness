# 安装、升级与卸载

> 状态：macOS Apple Silicon、Windows 11 x64、Windows 10 x64、Ubuntu 24.04 x64 已验证。支持矩阵与限制见 [known-limitations](https://github.com/bulv0620/Larness/blob/main/docs/known-limitations.md)；发布流程见 [release](https://github.com/bulv0620/Larness/blob/main/docs/process/release.md)。不支持 macOS Intel。

## 安装

要求：

- Node.js **22.22+（22.x）/ 24+**，请使用对应主版本的最新补丁版；macOS Apple Silicon 已验证 22.23.4 和 24.22.2，Windows 11 已验证 24.9.0，Ubuntu 24.04 已验证 24.23.0（22.23.5 通过平台冒烟）
- 发布包固定 `better-sqlite3@13.0.3`。其 npm 包内含 Node-API 预编译文件，macOS Apple Silicon、Windows 10 / 11 与 Ubuntu 24.04 已实测
- macOS 需要 Xcode Command Line Tools 仅在原生依赖没有可用预编译时使用
- Ubuntu 的 `node-pty` 没有预编译，需要 `build-essential`（含 `g++`、`make`）和 `python3`；从源码用 `pnpm install` 时仓库已声明 `node-gyp` 开发依赖，不需要全局安装。服务与预览的监听进程识别使用 `lsof`，Ubuntu 标准安装默认包含；精简系统需另行安装
- Windows 10 1809+ / Windows 11 x64 使用包内预编译；PowerShell 5.1 与 ConPTY 是系统自带，无需 WSL 或 Visual Studio Build Tools
- npm 全局目录可由当前用户写入；否则按 npm 文档配置用户级 prefix，不建议管理员权限

```bash
npm install -g larness
larness start
larness tui
```

`larness start` 在后台启动管理面（Server；打包模式由 Server 提供已构建 Web），就绪后返回，关闭终端不会停止服务。首次运行初始化仍在 TUI 完成：执行 `larness tui` 按向导配置监听地址和端口。浏览器打开本机地址后点击「注册 Passkey」，在本机 TUI「注册申请」中核对来源并允许，再手输显示的配对码并创建 Passkey；已有凭据时首页主按钮为「使用 Passkey 登录」，右上角仍可主动注册新 Passkey。

## 访问配置与 HTTPS

管理面访问配置只有监听地址和端口两项（默认仅监听本机 `127.0.0.1:3210`）；可单独作为完整的 `config.json`：

```json
{
  "server": {
    "host": "127.0.0.1",
    "port": 3210
  }
}
```

- 只在本机使用：保持 `127.0.0.1`，用浏览器打开 `http://localhost:3210`（`larness status` 分别显示监听地址、本机浏览器地址与已登记外部来源及独立版本）。
- 回环 IP 与私网明文 HTTP：`127.0.0.1` / `[::1]` 或局域网设备通过 RFC 1918 私网 IP 明文访问时只显示改用 `localhost` 或 HTTPS 域名的公开提示，不提供配对、注册、登录、工作区、实时连接或终端；不会创建临时会话或写入访问状态。`host` 设为 `0.0.0.0` 仅改变监听地址，不授予明文访问权限。公网 HTTP 一律拒绝。
- 公网 / 固定域名访问：同机、跨主机与容器部署共用同一规则。**先检查端口隔离，再开放监听**：默认保持后端 `127.0.0.1` 仅允许本机代理；跨主机或容器部署先用主机防火墙、安全组或隔离网络把后端端口限制为只允许预定代理与本机访问，再按需把 `server.host` 设为 `0.0.0.0`（或容器网络地址），跨不可信网络的后端链路使用加密隧道或等效保护，容器不要把后端端口发布到公网。反代需终止 TLS、保留外部 Host（含非默认端口）、发送单值 `X-Forwarded-Proto: https`、清除或覆盖客户端转发头、保留 Origin 并转发 WebSocket / HMR。Larness 不会配置代理或验证防火墙；单纯跨主机部署不会被 `status` / `doctor` 判为异常，也不代表已检查网络隔离。首次访问未登记域名时只开放公开页面壳、最小 bootstrap 与注册申请：在本机 TUI「注册申请」核对完整来源并允许，手输配对码，完成 Passkey 注册验证成功后才在同一事务中启用该域名（版本 1）并签发首个会话。每个外部 HTTPS 域名独立登记和计数版本；同一域名的不同端口须分别经本机批准；更换代理 IP 或重建容器不改变来源与已登记凭据。来自同一异机代理的访问者共享按实际 socket 对端计算的按地址限流额度，客户端自报地址不能刷新额度。已登记域名可在 TUI「访问域名」页单独停用（立即吊销该来源会话、在途申请和挑战并关闭 WS/HMR，保留凭据）或重新启用（保留凭据但需重新登录），不影响其他域名和 localhost。重启后沿用已登记状态。完整最小配置、Caddy / nginx 示例、共享限流、`HTTPS_REQUIRED` / `ORIGIN_INVALID` 排错、升级保留数据与回退步骤见 [HTTPS 反向代理](reverse-proxy.md)。

`LARNESS_HOST` / `LARNESS_PORT` 可临时覆盖监听地址与端口且不写回配置；`LARNESS_PUBLIC_URL` 已移除。旧配置中的 `server.publicUrl`、`server.trustedProxies`、`auth`、`webauthn` 会被拒绝启动并一次列出移除项与两项配置示例，不会自动改写文件。首次向导只询问监听地址和端口，不询问域名、代理、会话期限或 Passkey 参数。

TUI 还提供「Passkey 管理」（每枚凭据一行，显示所属域名、内部记录短标记、注册/最近使用时间、状态和有效会话数；撤销只影响选中凭据及其全部关联会话，最后一枚会提示需重新申请并经本机批准）与「登录会话管理」（只列当前有效浏览器会话，显示来源、浏览器/系统摘要、关联凭据短标记与时间；「踢出此会话」只结束选中会话，其他会话和原 Passkey 登录继续可用）。两页写操作默认取消，结果不确定时刷新核实，不把动作移到下一项。

常用命令：

```bash
larness status             # 是否在运行、PID、地址、日志与数据目录
larness logs --lines 50    # 最近日志；--daemon 看后台输出；-f 跟随
larness tui                # 打开控制面板；退出面板不会停止服务
larness stop               # 停止管理面；PM2 正式服务继续运行
larness pm2 list           # 管理面关闭后也能查看本实例的正式服务
larness pm2 --help         # 查看按 ID 启停、日志和监控用法
larness restart            # 配置修改需要重启时使用
larness unlock             # 项目一直提示被锁：列出写屏障与原因（只读）
```

`larness` / `node app.js` 不带参数时只打印帮助，不再直接启动服务。`pnpm dev` 仍是前台开发入口：Vite + 源码 Server + TUI 绑定在同一终端，退出即停止；`larness start` 只运行构建产物。

启动与重启会自动清掉能证明无主的写屏障（旧命令 / 终端进程已退出）；需要保留的屏障会在 `larness start`、`larness status` 的 `Locks` 行与 `larness doctor` 中给出原因。确认没有 Larness 在运行后，`larness stop` + `larness unlock --force` 可以强制清理；记录的进程仍在运行时默认跳过，`--allow-live` 才清理且不会杀进程。

Windows 原生（PowerShell / cmd）直接运行同一命令。不要用 WSL 结果替代 Windows 原生验证：

```powershell
npm install -g larness
larness start
larness tui
```

Windows Terminal 或系统自带的 conhost 均可；建议使用 Windows Terminal 获得更好的 Unicode 与缩放体验。

Larness 内新开的 Windows 交互终端依次尝试 PowerShell 7、Windows PowerShell 5.1 和 CMD。若已安装 PowerShell 7，请让 `pwsh.exe` 出现在启动 Larness 的进程 PATH 中。

```bash
larness --version   # 当前版本
larness status      # 状态摘要；--json 供脚本
larness doctor      # 本机诊断
```

## 升级

Larness **不会自动更新**。TUI 启动时和每日检查公共 npm 并提示新版本。等待 Agent Turn、部署和数据库写入完成后，先停止管理面，再安装新版本；后台运行不会因为关终端而结束。

```bash
larness stop
npm install -g larness@latest
larness start
```

升级后无需重新打开 TUI；`larness tui` 可随时附加。新版本首次启动会在数据库迁移前自动备份到数据目录的 `backups/`；备份失败会拒绝迁移并退出。管理面反向代理升级（含从 0.8.0 升级）无需重新初始化或清空数据：项目、Passkey 凭据、启用 / 停用来源及版本、会话与撤销状态保留；升级前先核实后端端口隔离，原同机反代无需改配置。回退时先收紧网络并恢复正常回环监听与同机反代；同一外部来源与数据目录继续生效，不要删除数据目录。

## 降级

先执行 `larness stop` 等待在途作业结束，再安装旧版本。

```bash
npm install -g larness@<version>
```

如果数据库已经升级到更高 schema，旧程序会拒绝启动，避免用旧代码打开新库；此时应安装支持该 schema 的版本，或按备份恢复（先停止 Larness，保留当前数据库副本）。

## 卸载

```bash
npm uninstall -g larness
```

卸载不会删除数据目录、项目源码或 PM2 服务。需要彻底清理时，按数据目录说明手动处理。

## 原生依赖

- `better-sqlite3` 与 `node-pty` 是原生模块。
- macOS Apple Silicon 使用上游预编译。`node-pty` 安装回退编译时需要 Xcode Command Line Tools。
- `npm install -g --ignore-scripts` 会跳过原生模块安装，不受支持。
- npm 11 会提示 `install-scripts` 未审查；脚本仍会执行。若被策略阻止，使用：
  `npm install -g larness --allow-scripts=node-pty@1.1.0`
- npm 11 全局安装可能把 `node-pty` 的 `spawn-helper` 解压成不可执行；Larness 在创建终端前会修复该文件权限（仅 macOS），不需要用户手动 chmod。
- Linux 安装会编译 `node-pty`；Ubuntu 24.04 已用默认 npm 全局安装验证通过，Windows 10 / 11 x64 使用包内预编译并已实测。
- Windows 数据目录位于 `%LOCALAPPDATA%\larness`，依赖当前用户 ACL 保护；不要共享同一 Windows 账户。
- Windows 停止终端/命令使用 `taskkill /T /F` 清理进程树；这不是沙箱，源进程仍以当前用户权限运行。

## 相关文档

- [支持矩阵与已知限制](https://github.com/bulv0620/Larness/blob/main/docs/known-limitations.md)
- [本地发布 / 升级 / 回滚清单](https://github.com/bulv0620/Larness/blob/main/docs/process/release.md)
- [安全复核](https://github.com/bulv0620/Larness/blob/main/docs/security/review.md)

## 更新检查

- 检查只读公共 npm registry，不发送项目、路径、凭据或安装 ID。
- 不提供关闭开关；检查失败静默，不阻塞启动。
- 同一新版本只提示一次；不下载、不安装、不重启。
