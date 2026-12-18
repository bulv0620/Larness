# ADR-082 管理面仅配置监听地址和端口

- 状态：accepted（2026-12-19，用户明确确认两项配置、私网 HTTP 临时配对和本机确认 HTTPS 域名，随后明确允许破坏性更新）
- 关联：[151](../../specs/151-access-config/spec.md)、[接口契约](../contracts/management-access.md)、[ADR-021](ADR-021-passkey-v1.md)、[ADR-028](ADR-028-unified-dev-entry.md)。实现后替代 ADR-021 第 5 项和 ADR-028 中全实例单一浏览器来源、强制由 publicUrl 推导来源的部分。原文保留。

## 背景

旧版要求文件同时填写 publicUrl、trustedProxies、auth 和 webauthn。加载时又从 publicUrl 重算 rpId、origin。通过 127.0.0.1 可以临时配对，却可能因 /ws 只认 localhost 而收不到实时事件。监听配置、设备准入和浏览器身份需要分开处理。

## 决策

1. 常规访问设置只有 server.host 和 server.port，默认仅回环。现有设备授权、过期、撤销、CSRF、审计、密钥保护与预览隔离继续生效。
2. 本机 localhost 保留 Passkey。回环 IP 和符合[契约](../contracts/management-access.md)的私网 HTTP 直连只支持临时配对。私网明文可被旁路读取或篡改，包括配对码、会话和终端内容。TUI 需在批准前明确告知操作者，仅在可信网络使用。公网访问必须经 HTTPS。
3. 保留一个已确认的外部 HTTPS 来源，与本机入口并存。新域名复用本机配对确认，显示精确来源及替换影响。只在明确批准并成功兑换后提交变更。访问、探测、首个 Host 或转发头均不能自行创建信任。注册、认证、会话按入口隔离。
4. 一次切换新配置和接口，移除旧访问键与 LARNESS_PUBLIC_URL，无需支持旧客户端或旧代理列表。新入口记录归实例管理，不要求用户在文件中维护。仅本机受保护的 TUI / IPC 可以批准设备和来源变更。

## 取舍与影响

单纯隐藏配置并保留单来源会继续阻断 IP 和反代访问。直接信任任意 Host、Origin 或转发头会让远端请求决定认证边界。采用现有配对动作核对地址，避免新增配置向导。另一台机器上的任意代理无法凭 HTTP 头自证可信，本次零配置反代覆盖同机回环。异机代理不在本次支持范围。

旧文件含已移除的键时明确报错并显示精简示例，允许重新确认原域名。已有凭据不跨域迁移或删除。新增数据只做可备份的前向扩展。降级按[发布清单](../process/release.md)还原匹配的程序、配置和数据库备份。实施与验证见[计划](../../specs/151-access-config/plan.md)和[验收表](../../specs/151-access-config/acceptance.md)。
