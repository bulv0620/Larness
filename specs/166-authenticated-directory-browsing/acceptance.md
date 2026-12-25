# 166 验收

2026-12-25，基准 `29c5c6ce`，macOS arm64 非 root 账户，Node 24.22.2 / pnpm 10.34.9。按 ADR-086 经用户确认的权限方案实施。

## 验收结果

| 场景 | 结果与证据 |
|---|---|
| A1 本机目录浏览 | 通过，`test/api/fs.test.ts` 检查目录列表、文件/符号链接过滤、根入口、相对路径和不存在路径；真实 socket 本机登录并发浏览通过 |
| A2 已授权 HTTPS 浏览及关联 | 通过，`test/security/cross-host-proxy.test.ts` 通过真实 HTTP socket、TUI IPC 和软件 Passkey 认证器完成注册及再次登录；回环代理与非回环代理均返回 200；指定临时目录仅返回 `src`，按返回路径关联项目 201；无 Origin 合法 GET 通过 |
| A3 会话拒绝 | 通过，无会话、跨来源 Cookie、绝对期限已过、退出登录、撤销凭据后返回 401 且无目录数据 |
| A4 来源拒绝 | 通过，候选域名、新端口、停用域名、私网 HTTP、转发伪造 localhost、显式冲突 Origin 均返回 403 且无目录数据 |
| A5 路径拒绝 | 通过，远程相对路径/文件 400，不存在路径 404，POSIX 同账户不可读目录 403（测试后恢复临时目录权限） |
| A6 来源独立与恢复 | 通过，本机和两个已启用外部来源并发查询成功；停用其中一源后拒绝，重新启用时旧会话无效，重新登录恢复浏览 |

测试先行：新增授权预期后运行目录与反代测试，3 项因旧 `403`（期望 200）失败，5 项通过，确认旧策略为根因。实现仅移除目录接口本机专用判断，复用已注册的统一工作空间安全守卫。同步 REST、反代、访问、安全、部署契约。

## 工程检查

- `pnpm --filter @larness/server exec vitest run test/security/cross-host-proxy.test.ts test/api/fs.test.ts test/security/access.test.ts test/security/guard.test.ts`：4 文件 83/83。
- `pnpm --filter @larness/web test:file src/features/projects/ProjectDialog.test.tsx`：3/3，目录选择、显示名、手动输入回退。
- `pnpm check` 首轮 Web `FileTreePanel.test.tsx` worker 堆内存溢出并退出 SIGABRT（1122/1130）；增加进程堆内存和限制 worker 后全量重跑：`NODE_OPTIONS=--max-old-space-size=6144 VITEST_MAX_WORKERS=3 pnpm check` 退出 0，Biome 1141 文件、全部 typecheck、Web 158 文件 / 1130 通过、Agent 80 通过 + 1 跳过、Server 1386 通过 + 15 跳过。
- `NODE_OPTIONS=--max-old-space-size=6144 pnpm build` 退出 0。

本地日志：`.artifacts/reports/166/`（Git 忽略）。未运行完整 Mock/Auth/Prod E2E、真实物理跨主机代理及 Linux/Windows 实机。无 Web 视觉改动，免截图。现有 npm 发布与服务器部署由后续发布流程处理。
