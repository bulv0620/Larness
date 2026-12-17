# 150 本机 PM2 管理命令

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PCLI-1 | 命令解析、隔离执行、测试与文档 | 083、112 | `done` |

## 验收记录

- [x] 2026-12-17 PCLI-1。先行 12 项失败，旧 CLI 无 PM2 帮助和分派。补测发现管理面启动及离线解锁会误释放本机 PM2 命令的锁，增加存活 PID 识别并沿用 live_process 结算规则。停止管理面后的提示附带查询命令。
- [x] `pnpm --filter @larness/server exec vitest run test/cli test/locks` 113 项通过，含 PM2 15 项。覆盖错误参数、版本、缺失守护、RPC 身份错配、环境隔离、退出码、目标变化、锁冲突、审计及启动和离线结算。
- [x] `pnpm check` 退出 0。Biome 892 文件、全包类型检查通过，Web 522 通过、Agent 80 通过 / 1 跳过、Server 1194 通过 / 15 跳过。`pnpm build` 通过，Vite 提示部分产物大于 500 kB。
- [x] macOS、Node 24.22.2、PM2 7.1.2 实测构建入口。临时数据目录含空格，管理面 start 后 stop，两个测试应用均 online。stop all 后两者 stopped，restart 0 后仅 0 online。另验 restart all 与 stop 0。真实 PTY 下 logs / monit 可见测试输出，Ctrl+C 退出后应用 PID 保持。外部 PM2_HOME 指向另一临时实例，该应用 PID 全程未变且未混入输出。移除测试守护后 list 返回 3，未重建守护。已清理两套临时进程。
- 首次制作测试应用时，PM2 把含空格的脚本参数交给 bash 导致退出 127。改用无空格的脚本路径，保留带空格的数据目录，重新完成以上实测。未测试 Windows、Ubuntu、浏览器 E2E 或 npm 发布安装。
