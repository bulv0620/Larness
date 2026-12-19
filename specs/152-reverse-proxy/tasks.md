# 152 管理面支持跨主机 HTTPS 反代

按[规格](spec.md)、[计划](plan.md)和[入口契约](../../docs/contracts/reverse-proxy.md)逐项执行。151 已验收。每次只做一个任务，开始时登记 STATUS，先写失败测试再实现。每项在本页记录红绿结果、命令与偏差，同步路线图和 STATUS，通过 pnpm check 后独立提交。交接材料写入[验收表](acceptance.md)。

| ID | 交付 | 依赖 | 状态 |
|---|---|---|---|
| PRX-1 | 统一跨主机来源判定与限流 | ACC-20 | `todo` |
| PRX-2 | 验证注册、登录、REST 与长连接 | PRX-1 | `todo` |
| PRX-3 | 复现异机 Caddy 与容器访问 | PRX-2 | `todo` |
| PRX-4 | 同步部署文档并交接验收 | PRX-3 | `todo` |

## PRX-1

预计 1 天，覆盖 A1、A8～A10。

- [ ] 在 apps/server/test/security 固定 0.8.0 的合法异机请求被判 proxy_untrusted 的失败证据。补回环、非回环、容器、IPv6、端口、缺失与冲突头、裸 IP、非法套接字矩阵。区分正常无 Origin 的导航与要求 Origin 的操作。
- [ ] 在 apps/server/src/security 的 access、guard、access-audit 中落地统一判定。保持 app.ts 全局 trustProxy 关闭。异机代理切换自报地址不能刷新限流额度。确认错误分类、审计脱敏、配置和默认监听不变。
- [ ] 跑下方前两组定向测试。只替换 ADR-084 明确取代的旧断言，保留同机正例及其余拒绝场景。

## PRX-2

预计 1 天，覆盖 A2～A6、A8～A11。

- [ ] 从 apps/server/test 的 api、pairing、webauthn、auth、ws、dev-web、ipc 覆盖实际路由。核对未登记、已启用、已停用三种来源。缺会话、无效 CSRF、跨来源、错误升级、伪称本机均须按原权限拒绝，含 /api/fs/directories。核对 Cookie 属性。
- [ ] 测试注册中止与并发、登录提交前停用或撤销、A 与 B 隔离、重新启用、凭据撤销与会话踢出。原来源换代理保留凭据与有效会话，换外部端口需按新来源处理。使用 0.8.0 临时数据验证无需重置。
- [ ] 发现遗漏时修复相应接线。若原路径已满足要求，保留新回归测试并说明。跑下方三组定向测试。

## PRX-3

预计 2 天，覆盖 A2～A7、A9～A12。

- [ ] 扩展 apps/server/scripts/smoke-unified.ts 与 unified-tls-fixture.ts 等现有夹具，使用真实非回环连接。用真实浏览器、虚拟认证器和附加 TUI 验证一次批准、手输配对码、另一浏览器环境复用原凭据、退出 TUI 后登录和换代理后重连。验证业务 WSS、开发 HMR 与终端输入，等待 data-input-state=active，再断言指定输出与关闭。
- [ ] 交付独立可复跑的真实 Caddy 验证步骤或脚本，列出前置条件、命令、隔离拓扑和清理方法。按[计划](plan.md)实测 Linux 后端、独立代理及容器网络，确认代理可达、第三方无法直连后端。保留同机对照。禁止在用户生产环境测试。
- [ ] 跑构建、统一入口 smoke、TUI PTY、认证 E2E 和真实 Caddy 验证。将复现命令和脱敏结果填入验收表。环境不足时记录缺口，不得将模拟转发记为实测通过。

## PRX-4

预计 0.5 天，覆盖 A1～A12。

- [ ] 核对 README.md、docs/guides/install.md、docs/guides/reverse-proxy.md、docs/architecture/security.md、docs/contracts 下受影响的入口与权限说明。先检查端口隔离，再给出两项配置和最小 Caddy 示例。说明共享限流、升级保留数据、回退、HTTPS_REQUIRED 和来源不匹配排查。保留旧决定的历史原文。
- [ ] 按文档复跑示例和全部门禁，逐项填入验收表。区分当前结果、未测项与环境限制。提交后交给独立验收，切片保持待验收，不打 tag、不发布。

## 串行验收命令

在仓库根目录运行。真实 Caddy 命令由 PRX-3 落地并追加在本节，独立于日常 pnpm check。

```bash
pnpm --filter @larness/server exec vitest run test/config.test.ts test/init test/tui test/ipc
pnpm --filter @larness/server exec vitest run test/security test/db test/auth test/pairing test/webauthn
pnpm --filter @larness/server exec vitest run test/api/pairing.test.ts test/api/webauthn.test.ts test/ws test/dev-web
pnpm check
pnpm build
pnpm test:smoke:init
pnpm test:smoke:unified
pnpm test:tui:pty
pnpm test:e2e:auth
pnpm test:e2e:prod
```
