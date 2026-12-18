# 151 实施计划

按 [spec](spec.md)、[ADR-082](../../docs/adr/ADR-082-management-access.md) 和[契约](../../docs/contracts/management-access.md)执行。每步先用旧实现证明失败，逐项提交，前一项未完成不启动下一项。

1. **配置读取和写入分离。** 在 packages/shared/src/config.ts 区分可省略默认项的磁盘格式和完整运行时对象。复用 bootstrap/config.ts 的文件校验、环境覆盖、再次校验顺序。init/service.ts 与 init/recovery.ts 的正常写入、崩溃重放使用同一序列化规则，拒绝旧键并给出替换示例，不建旧格式适配器。删除旧环境覆盖和向导参数。过渡阶段继续保护原本机入口，新来源接线完成前保持关闭。
2. **管理入口的统一判定。** 在 Server security 层集中规范化套接字、Host、外部协议、端口及 Origin，输出入口种类和允许的操作。区分「可发起配对」和「有资格认证」。先做纯判定与表驱动测试，再接入各路由。核对 app.ts 的 Fastify trustProxy、原始 socket 与 request.ip，避免用已经转发的 IP 证明代理可信。禁止候选来源直接填入全局 webAuthn。
3. **持久化与升级。** 检查 db/schema.ts、迁移和 repositories，按需向前扩展 app_meta、device_requests、browser_sessions、webauthn_challenges、webauthn_credentials。复用已有 client_origin、设备关联和事务。只验证凭据归属与项目保留所需的最小旧库样例，不做历史版本矩阵。另测全新库、数据损坏、并发冲突与失败回滚。绑定变更只在事务提交后通知在线连接。
4. **原子接线。** 在 security/guard.ts、security/transport.ts、api/bootstrap.ts、api/pairing.ts、pairing/service.ts、ipc、tui、auth/sessions.ts、webauthn、ws/server.ts 和 dev-web 共享请求级入口。Web 端更新配对、注册、登录、重连和风险提示。新入口若无法完成全部授权校验则保持关闭。审查重启后加载、会话轮询、凭据筛选、Cookie 清理、WS/HMR 的长连接失效。
5. **浏览器和交付。** 检查非安全上下文下 crypto.randomUUID 等调用，必要时用 crypto.getRandomValues 生成标准 UUID，禁止弱随机数或模拟浏览器安全上下文。检查 WebSocket 地址、TUI 向导、dev supervisor、CLI、状态、doctor、安装与反代示例。用户动作反馈按[统一消息反馈](../../docs/architecture/ui-feedback.md)处理。记录真实界面和终端结果。

## 风险与回滚

- 只改 JSON 默认值会留下 REST、开发前端、WS 和 Passkey 各自的单来源校验。必须从实际浏览器验证完整流程。私网 HTTP 测试不能使用 localhost 代替，不能开启浏览器「把不安全来源视为安全」选项。
- HTTPS 反代测试使用隔离实例、测试域名、测试证书和虚拟认证器。验证代理确实覆盖外部转发头，不能只在注入请求中设置 protocol。不可访问用户真实域名、写入实际数据目录或修改系统代理和全局证书信任。
- 保留原文件与迁移前备份，降级按[发布清单](../../docs/process/release.md)成套恢复，禁止旧程序打开更高 schema。测试迁移使用临时目录，清理仅限本次测试进程和数据。
- 具体命令与检查范围见[任务表](tasks.md)。新增依赖、破坏性迁移或需要改变上述决策时遵守 [AGENTS.md](../../AGENTS.md)。
