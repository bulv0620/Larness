---
id: 137-passkey-login-freshness
title: Passkey 登录页点击时获取新 challenge
milestone: 发布后
status: done
depends_on: [010-foundation]
owners: [human]
created: 2026-12-02
updated: 2026-12-04
---

# 137 Passkey 登录页点击时获取新 challenge

> 状态：`done`（2026-12-02，2026-12-04 实机验收通过）。用户按真实使用反馈：退出登录很久后，未刷新的登录页点「使用 Passkey 登录」会报「登录挑战已过期」，必须手动刷新页面才能登录。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

登录页 `LoginPage` 在挂载时即请求 `POST /api/webauthn/authentication/options`，把 challenge 存在组件状态里，点击登录时直接复用。服务端 challenge 的有效期是 5 分钟（`CHALLENGE_TTL_MS`），验证前会先消费 challenge（`consumeChallenge`）。因此：

- 登录页停留在前台超过 5 分钟（退出登录后离开、隔夜回来）时，点击会用过期 challenge 完成一次生物识别，再收到 `410 CHALLENGE_EXPIRED`；用户已经白按一次指纹 / Face ID，还必须重试或手动刷新页面。
- 任意一次验证失败（例如 `PASSKEY_AUTH_FAILED`）都会消费掉 challenge；当前代码只在 `CHALLENGE_EXPIRED` 时换新 challenge，第二次点击仍复用已消费的 challenge，同样失败。
- 挂载预取还会留下一个页面永不使用的 challenge 行；在 React 严格模式下会重复预取。

## 2. 目标

- G-1：每次点击「使用 Passkey 登录」都先获取新的 authentication challenge，再调用浏览器 WebAuthn，页面停留多久都不因旧 challenge 过期而失败。
- G-2：登录页不再在挂载时预取 challenge，避免产生页面不会使用的 challenge。
- G-3：challenge 获取失败、浏览器取消、验证失败时按现有统一反馈显示错误；按钮恢复可点，下一次点击自动重新取 challenge，不需要刷新页面。
- G-4：登录成功后的会话失效、bootstrap 失效与跳转行为不变。
- G-5：无 REST / WS / IPC / 数据库 / 配置 / 依赖变更；服务端 challenge TTL 与验证顺序不变。

## 3. 非目标

- NG-1：不放宽服务端 challenge 有效期、一次性消费或验证顺序。
- NG-2：不引入条件式 WebAuthn（conditional UI / autofill）或静默登录。
- NG-3：不改变配对码入口、会话期限、设备撤销与 Passkey 注册流程。
- NG-4：不为登录页增加定时刷新 challenge 的后台轮询。

## 4. 用户故事

- 作为离开登录页很久后回来的操作者，我希望点一次 Passkey 登录就能直接完成验证，而不是先看到「挑战已过期」再刷新页面。

## 5. 验收场景

### A1 页面空闲超过 challenge 有效期

```gherkin
Given 未登录的登录页已经打开超过 5 分钟
When 用户点击「使用 Passkey 登录」并完成一次生物识别
Then 客户端先向服务端获取新的 challenge
And 验证请求使用这个新 challenge 并通过
And 用户不需要刷新页面或再次点击
```

### A2 上一次验证已消费 challenge

```gherkin
Given 用户第一次验证失败（challenge 已被服务端消费）
When 用户再次点击「使用 Passkey 登录」
Then 客户端再次获取新的 challenge
And 验证请求使用新的 challengeId，而不是上一次的
```

### A3 challenge 获取失败

```gherkin
Given `POST /api/webauthn/authentication/options` 返回错误
When 用户点击登录
Then 页面显示可理解的错误
And 不调用浏览器 WebAuthn
And 按钮恢复可点，下一次点击重新请求 challenge
```

### A4 浏览器取消验证

```gherkin
Given 用户已经取得新 challenge
When 用户在系统 Passkey 弹窗选择取消
Then 页面显示「已取消 Passkey 登录」
And 不发验证请求
And 下一次点击重新获取 challenge
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | 登录按钮的点击处理器必须先请求 authentication options，再调用 `startAuthentication`；不得复用挂载时取得的 challenge。 |
| R-2 | MUST | 登录页不得在挂载或路由进入时请求 authentication options。 |
| R-3 | MUST | 点击处理期间按钮进入 busy 状态并禁止重复提交；结束（成功或失败）后恢复。 |
| R-4 | MUST | 所有失败仍走 `ErrorMessage` / `operationError`，不新增行内提示条；`CHALLENGE_EXPIRED` 文案明确提示再次点击即可，无需刷新页面。 |
| R-5 | MUST | 登录成功仍使 `session` 与 `bootstrap` 查询失效并跳转 `returnTo`。 |
| R-6 | MUST | 页面在 bootstrap 未就绪、未初始化、来源不匹配、浏览器不支持、Passkey 未启用时的引导与按钮可见性不变。 |

## 7. 接口与契约变更

- REST：无。继续使用 `POST /api/webauthn/authentication/options` 与 `POST /api/webauthn/authentication/verify`，请求 / 响应结构不变。
- WebSocket / IPC / 配置 / 事件 / 错误码：无变更。
- 行为约束（客户端）：每次登录尝试一个新 challenge；服务端 `CHALLENGE_EXPIRED`、`PASSKEY_AUTH_FAILED` 语义不变。

## 8. 数据与迁移

- 新表 / 新列 / 索引 / 迁移：无。
- 数据影响：登录页不再产生未使用的 challenge 行；每次点击产生一行，由既有过期清理处理。

## 9. 安全、权限与审计

- 身份与授权：不新增接口、不绕过 session 或 CSRF；challenge 仍为一次性、5 分钟有效、绑定 canonical Origin / RP ID。
- 审批级别：无新增审批面。
- 秘密处理：challenge、credential 与 session token 不写日志、不显示在 UI。
- 审计事件：沿用 `auth.passkey.login` / `auth.passkey.login_failed`，无新事件。
- 失败关闭：options 获取失败或验证失败时不签发会话。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 页面空闲超过 5 分钟 | 点击时取新 challenge | 正常进入生物识别 |
| options 请求失败 | 不调用 WebAuthn，按钮恢复 | `operationError` / 对应 `ApiError` 文案 |
| 用户取消系统弹窗 | 不发 verify，按钮恢复 | 已取消 Passkey 登录 |
| verify 返回 `CHALLENGE_EXPIRED` | 显示错误；下次点击自动取新 challenge | 登录挑战已过期，请再次点击登录 |
| verify 返回 `PASSKEY_AUTH_FAILED` | 显示错误；下次点击自动取新 challenge | 现有设备撤销 / 配对提示 |
| 登录成功但会话查询未刷新 | 失效 `session` 与 `bootstrap` 后由既有路由跳转 | 无额外提示 |

## 11. 可观测性

- 日志：无新增；沿用服务端既有认证审计。
- 指标 / 状态：无。
- 诊断入口：浏览器 Network 中每次点击可见一次 `authentication/options` 后接一次 `authentication/verify`。

## 12. 测试计划

- 单元（`apps/web/src/features/auth/auth.test.tsx`）：
  - 仅伪造 `Date`，页面挂载后推进 6 分钟，再点击登录：断言点击前没有 options 请求、点击后使用新 `challengeId` 验证并跳转。
  - 第一次 verify 返回 `PASSKEY_AUTH_FAILED`，第二次点击使用新的 `challengeId` 并成功。
  - options 请求失败：显示错误、不调用 `startAuthentication`、按钮恢复可点。
- 集成 / E2E：登录挑战过期属于客户端状态问题，单元用例覆盖；不新增 E2E。
- 门禁：`pnpm --filter @larness/web test:file src/features/auth/auth.test.tsx`、`pnpm --filter @larness/web exec biome check ...`、`pnpm --filter @larness/web typecheck`、`pnpm check`。

## 13. 开放问题

无。

## 14. 完成定义

- [ ] 验收场景全部通过；
- [ ] 测试与检查通过；
- [ ] 契约 / 文档 / STATUS 已更新；
- [ ] 成功 / 失败 / 状态提示遵循 [统一消息反馈](../../docs/architecture/ui-feedback.md)，没有新增行内提示条；
- [ ] 人类评审通过（如需要）。
