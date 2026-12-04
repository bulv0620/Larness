# 任务：Passkey 登录页点击时获取新 challenge

> 状态：`done`。一个任务一个提交。
> 规格见 [spec](spec.md)。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| PF-1 | 登录 challenge 新鲜度用例 | — | `done` |
| PF-2 | 点击时获取新 challenge | PF-1 | `done` |
| PF-3 | 文档、门禁与状态回填 | PF-2 | `done` |

## 任务卡

### PF-1 登录 challenge 新鲜度用例

- 状态：`done`
- 依赖：无
- 目标：先写出当前实现会失败的用例，覆盖空闲超时、失败后重试与 options 失败。
- 交付物：
  - `apps/web/src/features/auth/auth.test.tsx`：新用例，仅伪造 `Date` 推进 6 分钟。
- 验收：当前实现下「空闲 6 分钟后一次点击」失败（收到 `CHALLENGE_EXPIRED`），失败原因与用户反馈一致。
- 涉及路径：`apps/web/src/features/auth/auth.test.tsx`。

### PF-2 点击时获取新 challenge

- 状态：`done`
- 依赖：PF-1
- 目标：移除挂载预取，点击登录时统一请求新的 authentication options。
- 交付物：
  - `apps/web/src/features/auth/LoginPage.tsx`：删除 `challenge` 状态与 `useEffect` 预取；`login()` 先 `requestChallenge()` 再 `startAuthentication`；错误后无需刷新即可重试。
- 验收：PF-1 用例转绿；按钮 busy / 错误 / 跳转行为不变。
- 涉及路径：`apps/web/src/features/auth/LoginPage.tsx`。

### PF-3 文档、门禁与状态回填

- 状态：`done`
- 依赖：PF-2
- 目标：同步路线图与状态并跑门禁。
- 交付物：
  - `specs/README.md`、`specs/ROADMAP.md`、`STATUS.md`。
- 验收：目标用例、biome、typecheck、`pnpm check` 通过。
- 涉及路径：`specs/**`、`STATUS.md`。

## 验收记录

- 红：新增「空闲 6 分钟后一次点击」在验证时收到 `410 CHALLENGE_EXPIRED`，页面停在登录页；「失败后重试」第二次仍复用已消费 challenge，同样 410；「options 失败」挂载预取失败后按钮停在「正在准备…」且不可点。失败原因与用户反馈一致。
- 绿：`apps/web/src/features/auth/auth.test.tsx` 11/11（新增 3 项）；web 全量 67 文件 / 461 项通过。
- 门禁：`pnpm --filter @larness/web exec biome check` 2 个改动文件通过；`pnpm --filter @larness/web typecheck` 通过；`pnpm check` 退出码 0（biome 876 文件；server 205 文件 / 1165 通过 / 15 跳过；web 67 文件 / 461 项）；`pnpm build` 通过。
- 实机：用户 2026-12-04 验收通过——登录页放置很久后点一次「使用 Passkey 登录」即完成验证，无需刷新页面。
- 未跑：完整 auth E2E（当前 `e2e-auth` 未覆盖 WebAuthn / Passkey，真实虚拟认证器登录未重跑）、`test:e2e:prod`、Windows / Ubuntu。
