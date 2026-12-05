# 实施计划：按实例区分 Passkey 注册名

> 对应 spec：[`spec.md`](spec.md)。本文件只讲“怎么做”，不改变需求。

## 1. 技术方案

新增纯函数模块 `apps/server/src/webauthn/identity.ts`，从 `instance_id` 与服务端主机名派生 WebAuthn 用户实体：

- `userId`：`sha256(instance_id)` 原字节（与现状完全一致，保证既有凭据语义不变）；
- `suffix`：`sha256(instance_id)` 的前 4 位小写十六进制；
- `slug`：主机名转小写，非 `[a-z0-9]` 折叠为 `-`，去首尾 `-`，截断 32 字符，空值回退 `larness`；
- `userName`：`operator@<slug>-<suffix>`；
- `userDisplayName`：`Larness · <主机名，截断 40 字符> · <suffix>`。

`registrationOptions` 通过 `serverHostInfo({ hostname: options.hostname }).hostname` 读取与 135 侧栏同源、同规范化的主机名（`normalizeHostname` 已处理控制字符、空白与 64 字符上限，读取失败回退 `Larness`）。`WebAuthnServiceOptions` 增加可选 `hostname?: () => string`，仅用于测试注入；生产不传，走 `os.hostname()`。`userID`、challenge、enrollment 校验、`excludeCredentials`、审计与认证明细全部保持原样。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 实例派生名（本方案） | 自动、无需 UI；两台机器立刻可区分；改动小 | 名字不可自定义；复制数据目录后仍同名 | 采用 |
| 新增配置键 / TUI 重命名 | 名字可读可控 | 配置 schema、init 向导、TUI、契约与测试全要改；本切片范围膨胀 | 暂不做（Q-119） |
| 用配对 `clientLabel`（UA）命名 | 复用现有字段 | UA 在同系统同浏览器完全相同，正是当前失败原因；且客户端可伪造 | 不采用 |
| 每实例独立 RP ID / 域名 | iOS 标题可区分 | 违反 ADR-021 / Q-019 单 canonical RP ID；需新 ADR 与 Cookie / Origin 大改 | 不采用 |
| 限制 `allowCredentials` 为本实例凭据 | 避免选错凭据 | 公开端点会泄露凭据 ID 与数量；属契约与隐私变更 | 暂不做（Q-119） |

## 3. 目录与文件变更

```text
新增：
  apps/server/src/webauthn/identity.ts
  apps/server/test/webauthn/identity.test.ts
  specs/146-passkey-instance-identity/spec.md
  specs/146-passkey-instance-identity/plan.md
  specs/146-passkey-instance-identity/tasks.md
修改：
  apps/server/src/webauthn/service.ts        # options 增加 hostname 注入；注册用户字段改为派生
  apps/server/test/webauthn/service.test.ts  # 注入主机名并断言 user 字段、跨实例区分
  docs/contracts/rest-api.md                 # 注册选项 user 示例与说明
  docs/contracts/data-model.md               # Passkey 说明：注册名不落库
  docs/open-questions.md                     # Q-119
  specs/README.md                            # 切片索引
  specs/ROADMAP.md                           # 切片登记与门禁
  STATUS.md                                  # 进行中 → 最近收口
删除：无
```

## 4. 实施步骤

1. 写 `identity.test.ts` 与 `service.test.ts` 的新断言，运行并确认在旧实现下失败（`user.name` 仍是 `operator`）。
2. 实现 `identity.ts`，在 `service.ts` 接入，跑定向测试转绿。
3. 更新 `rest-api.md`、`data-model.md`、Q-119 与 spec / tasks 状态。
4. 跑 `pnpm check`、`pnpm build`，把结果、未跑项写进 `tasks.md#验收记录`。
5. 回填 `ROADMAP.md`、`specs/README.md`、`STATUS.md`（移入「最近收口」，把最旧一行滚入 `docs/log/2026-12.md`）。

## 5. 数据与迁移

- schema：无变更；不新增 meta 写路径，注册名按需派生、不落库。
- 兼容：旧凭据名字不变，认证按 credential ID 查库，不受影响。
- 回滚：删除派生模块、把 `userName` / `userDisplayName` 改回固定值即可；已注册的新名字无法回写，但只影响显示。

## 6. 回滚策略

本次不涉及数据写入与授权路径，回滚只需还原 `service.ts` 的两个字段与新增模块；不需要数据库迁移或数据清理。

## 7. 验证命令

```bash
pnpm --filter @larness/server test:file test/webauthn/identity.test.ts
pnpm --filter @larness/server test:file test/webauthn/service.test.ts
pnpm check
pnpm build
```

未跑：E2E、iPhone / iCloud 列表实机确认（需用户在两台设备上重新注册后目视）。
