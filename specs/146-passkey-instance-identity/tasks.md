# 任务：按实例区分 Passkey 注册名

> 状态：`done`（2026-12-05）。一个任务一个提交。
> 规格见 [spec](spec.md)，实施方案见 [plan](plan.md)。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| PI-1 | 派生实例注册名并补测试与契约 | — | `done` |

## 任务卡

### PI-1 派生实例注册名并补测试与契约

- 状态：`done`
- 依赖：无（135 的主机名规范化已 `done`）
- 目标：注册选项的 `user.name` / `user.displayName` 带上主机名与 4 位实例短码，两台设备不再同名；认证与数据不变。
- 交付物：
  - `apps/server/src/webauthn/identity.ts`：纯函数派生 `userId` / `userName` / `userDisplayName`。
  - `apps/server/src/webauthn/service.ts`：注册选项改用派生值；`WebAuthnServiceOptions` 增加可选 `hostname` 注入。
  - `apps/server/test/webauthn/identity.test.ts`：稳定、跨实例区分、slug / 回退 / 长度上限、`userId` 字节。
  - `apps/server/test/webauthn/service.test.ts`：注入主机名后断言 `options.user`，并验证两个实例同名主机名得到不同名字。
  - `docs/contracts/rest-api.md`、`docs/contracts/data-model.md`、`docs/open-questions.md`（Q-119）。
- 验收：spec G-1～G-4、R-1～R-7 与 A1～A5。
- 测试：见 [plan §7](plan.md#7-验证命令)；门禁 `pnpm check`、`pnpm build`。
- 涉及路径：`apps/server/src/webauthn/{identity,service}.ts`、`apps/server/test/webauthn/{identity,service}.test.ts`、`docs/contracts/{rest-api,data-model}.md`、`docs/open-questions.md`。
- 备注：用户原话「两个设备上的 larness 注册了 passkey，iphone 上去看两条记录完全一样，localhost，名字 operator」；自定义名称与 `allowCredentials` 收敛分别记入 Q-119。

## 验收记录

- 红：先写 `identity.test.ts` 与 `service.test.ts` 的新断言，实现前运行 `pnpm --filter @larness/server exec vitest run test/webauthn/identity.test.ts test/webauthn/service.test.ts` → 两个套件均失败（Tests 0）：`Cannot find module '../../src/webauthn/identity.js'`；旧实现里 `user.name` 仍是固定 `operator`。
- 绿：实现后同一命令 19/19 通过（identity 6 + service 13），约 0.7s；`user.name` 形如 `operator@macbook-pro-<4 位短码>`，两个实例同主机名得到不同短码，`user.id` 仍是 `sha256(instance_id)` 的原字节。
- 接口回归：`test/api/webauthn.test.ts` 4/4（与上面两个文件合计 23/23），注册 / 登录 / 撤销流程不变。
- 门禁：`pnpm check` 退出码 0（biome 885 文件；typecheck 6 包；web 69 文件 / 513 项；server 206 文件 / 1176 通过 / 15 跳过；web 仍有既有的 `ECONNREFUSED 127.0.0.1:3000` 噪声，不影响退出码）；`pnpm build` 通过（server 22 文件 + web 构建）。
- 未跑：E2E、iPhone / iCloud「密码」实际列表、Windows / Ubuntu。旧凭据名字不会回写，用户需在 TUI 撤销旧设备后重新配对，并在系统密码管理器里删除旧条目，才能看到新名字。
- 设计取舍：短码取 `sha256(instance_id)` 前 4 位十六进制（与 `user.id` 同源、1/65536 碰撞概率）；主机名复用 135 的 `serverHostInfo` 规范化并注入测试；不新增配置键、meta 写路径或 UI。复制整个数据目录到另一台机器会得到相同短码，已在 spec 边界中记录。
