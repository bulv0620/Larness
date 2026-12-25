# Larness

Larness 是在自己电脑上运行的 AI 开发工作台。配对浏览器后，可以在同一个工作空间里和 Agent 协作，编辑文件、使用终端、管理 Git、预览开发服务，并查看本机运行的应用。

## 安装

```bash
npm install -g larness
larness start
larness tui
```

使用 Node.js 22.22+（22.x）/ 24+。macOS Apple Silicon 已验证 Node.js 22 和 24；Windows 11 x64 已验证 Node.js 24 的原生 TUI、ConPTY 终端、命令与 PM2；Ubuntu 24.04 x64 已验证 Node.js 24 的安装、TUI、PTY、命令与 PM2。其他平台的状态见 [支持范围](https://github.com/bulv0620/Larness/blob/main/docs/known-limitations.md)。升级和卸载步骤见 [安装指南](docs/guides/install.md)。

## 开始使用

1. 执行 `larness start` 启动后台管理面；首次运行用 `larness tui` 完成初始化，打开控制台显示的 Web 地址，默认是 `http://localhost:3210`。
2. 在本机浏览器打开控制台显示的 Web 地址，点击「注册 Passkey」发起注册申请，在本机 `larness tui` 的「注册申请」中核对来源并允许，再手输显示的配对码并创建 Passkey。换浏览器或设备时用该来源已登记的 Passkey 登录；不再提供临时授权。
3. 在「设置与模型」添加模型 API Key，选择默认工作区或关联运行 Larness 的主机上的项目，然后开启对话。通过已授权 HTTPS 域名登录后也可直接浏览服务器目录并添加项目。

## 监听地址与 HTTPS

管理面访问配置只有 `server.host` 和 `server.port`（默认 `127.0.0.1:3210`）。只在本机使用时无需改动，通过 `http://localhost:3210` 注册和登录 Passkey；设为 `0.0.0.0` 只改变监听地址，其他设备经私网明文 HTTP 直连时仅显示需要 HTTPS 的公开提示，不提供配对、登录或业务访问。公网或固定域名访问使用 **HTTPS 反向代理**（同机、跨主机或容器均可）：**部署者必须先用主机防火墙、安全组或隔离网络把后端端口限制为只允许预定代理与本机访问**；代理终止 TLS、保留外部 Host、覆盖或清除客户端转发头并转发 WS / HMR。Larness 只配置 `host` 与 `port`，无需填写域名、代理地址或密钥，也不会验证网络隔离；来自同一异机代理的访问者共享按代理 socket 对端计算的限流额度。首次访问新域名时只能发起注册申请，在本机 TUI 核对来源、允许、手输配对码并完成 Passkey 注册验证后该域名才启用；多个已登记 HTTPS 域名可同时使用，可在 TUI「访问域名」页分别停用或重新启用，不影响其他域名和 localhost。示例、端口隔离、限流与排错见 [HTTPS 反向代理](docs/guides/reverse-proxy.md) 与 [安装指南](docs/guides/install.md)。旧配置键 `server.publicUrl`、`server.trustedProxies`、`auth`、`webauthn` 与 `LARNESS_PUBLIC_URL` 已移除；旧文件会报错并给出两项配置示例，不会自动覆盖。

## 可以做什么

- **开发协作**：使用 DeepSeek、GLM 或兼容端点，查看任务计划、工具执行进度和上下文用量。可以让 Agent 读写项目文件、运行命令、管理后台开发进程，也可以自己使用终端和 Git 面板。终端与 Git 只面向人工操作，不受 Agent 控制。
- **本机预览与运维**：打开已登记的开发服务预览。通过项目会话使用 PM2 命令，在服务运维界面查看日志、启动、停止或重启正式服务。在 TUI「Passkey 管理」中按凭据撤销单枚 Passkey 及其关联会话，在「登录会话管理」中只踢出选中的浏览器会话，在「访问域名」中按登记来源停用或启用外部 HTTPS 域名。
- **定时运行**：从工作台设置 Cron 或固定间隔任务，运行 JavaScript 脚本或 Agent，查看运行历史。

退出控制面板（`q` / Ctrl+C）不会停止服务，在途任务继续运行；需要停止时执行 `larness stop`，PM2 托管的正式服务会继续运行。`larness status` 查看状态，`larness logs` 查看最近日志。命令、项目脚本和定时任务使用 Larness 运行账户的权限，请在可信开发机上使用。

## 管理 PM2 正式服务

即使已执行 `larness stop`，也可以用同一系统账户管理当前数据目录里的 PM2 服务。若启动时设置了 `LARNESS_DATA_DIR`，请沿用相同的值。

```bash
larness pm2 list       # 查看应用和当前 ID
larness pm2 logs       # 跟踪应用日志，按 Ctrl+C 退出
larness pm2 monit      # 打开交互监控
```

按 ID 停止或重启单个应用，例如 `larness pm2 stop 0` 和 `larness pm2 restart 0`。**`larness pm2 stop all` 会停止当前实例下的全部应用**，包括未关联项目的应用。可用 `larness pm2 restart all` 重新启动全部应用。操作前请用 `list` 核对范围。

## 从源码运行

源码工具链请使用 Node.js 22.22+（22.x）或 24.11+（24.x）。

Linux 从源码安装时，`node-pty` 没有预编译包，需要系统提供 `python3`、`make`、`g++`（Ubuntu/Debian 可安装 `build-essential`）。仓库已把 `node-gyp` 声明为开发依赖，`pnpm install` 不要求全局安装它。

```bash
pnpm install
pnpm dev
```

构建后用 `larness start` 启动打包形态，`larness tui` 打开控制面板；`pnpm dev` 保持前台开发入口（Vite + 源码 Server + TUI，退出即停止）。

## 许可证

[MIT](LICENSE)
