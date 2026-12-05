---
id: 146-passkey-instance-identity
title: 按实例区分 Passkey 注册名
milestone: 发布后
status: done
depends_on: [010-foundation, 135-server-host-label]
owners: [human]
created: 2026-12-05
updated: 2026-12-05
---

# 146 按实例区分 Passkey 注册名

> 状态：`done`（2026-12-05，用户先确认按推荐方案「实例派生注册名」实施）。用户反馈：在两台设备上分别给各自的 Larness 注册 Passkey 后，iPhone「密码」里两条记录都显示 `localhost` / `operator`，无法区分哪条属于哪台机器。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

`registrationOptions` 在生成注册选项时把 WebAuthn 用户实体写成固定值：

- `userName: "operator"`、`userDisplayName: "Larness Operator"`（`apps/server/src/webauthn/service.ts` 的 `registrationOptions`）；
- `userID: sha256(instance_id)`（同函数），每个工作空间独立，因此两个实例可以各存一条凭据。

`localhost` 又是唯一可用的本机 RP ID（ADR-021、Q-019），iOS「密码」列表里条目标题就是 RP ID，**用户名 / 显示名是唯一可区分字段**。两个实例都写 `operator` 时：

1. 同一 Apple ID 下两条记录文字完全相同，只能靠创建时间猜。
2. 登录时 `allowCredentials: []`（同文件 `authenticationOptions`）会让系统列出该 `localhost` 下所有凭据；选到另一实例的凭据后，服务端按 credential ID 查不到，直接 `PASSKEY_AUTH_FAILED`，用户看到的是「Passkey 登录失败」。

本次只解决「看起来一样」，不改登录选凭据的行为（见 NG-1）。

## 2. 目标

- G-1：注册选项的 `user.name` 与 `user.displayName` 带上**本实例可读标识**：服务端主机名 + 由 `instance_id` 派生的 4 位短码；两台设备（两个实例）即使主机名相同，名字也不同。
- G-2：同一实例多次注册得到相同的名字；`user.id` 仍是 `sha256(instance_id)` 的原字节，既有凭据与登录不受影响。
- G-3：主机名读不到、为空、非 ASCII 或超长时回退到稳定的 `larness` 标识，注册不得因此失败。
- G-4：只有注册选项的显示字段变化；认证、验证、设备 / 凭据表、会话、撤销、审计事件、配置与界面都不变。

## 3. 非目标

- NG-1：不限制 `authentication/options` 的 `allowCredentials`；该端点是公开接口，填入本实例凭据会暴露凭据 ID 与数量，另行评估（记入 Q-119）。
- NG-2：不提供自定义 / 重命名注册名的入口（TUI 或 Web 表单）；本次只做自动派生。
- NG-3：不区分同一实例内的多条凭据（同一实例的两个浏览器仍同名）；需要时另行设计。
- NG-4：不改 RP ID / Origin，也不引入多域名（ADR-021、Q-019 冻结）。
- NG-5：不回写已注册凭据的名字；认证器保存的名字不可由 RP 修改，需重新注册。

## 4. 用户故事

- 作为在两台机器上各自运行 Larness 的操作者，我希望 iPhone 的 Passkey 列表能一眼看出哪条属于哪台机器，而不是两条完全相同的 `localhost / operator`。
- 作为用同一台机器重新注册凭据的操作者，我希望新凭据沿用同一个实例名，不产生第三种写法。

## 5. 验收场景

### A1 两个实例、相同主机名

```gherkin
Given 两台机器的 Larness 主机名都是 "MacBook-Pro"
And 两个实例的 instance_id 不同
When 分别完成 Passkey 注册
Then 两条注册选项的 user.name 形如 "operator@macbook-pro-<4 位短码>"
And 两个短码不同，user.name 与 user.displayName 都能区分
```

### A2 同一实例重复注册

```gherkin
Given 同一实例已经注册过一次 Passkey
When 在另一个浏览器再次完成注册
Then 两次注册选项的 user.name 与 user.displayName 完全相同
And user.id 都是 sha256(instance_id) 的原字节
```

### A3 主机名不可用或不可映射

```gherkin
Given 服务端主机名读不到、为空、只含非 ASCII 字符或超过 64 字符
When 生成注册选项
Then 注册流程不报错
And user.name 回退为 "operator@larness-<短码>"
And user.displayName 仍不超过 64 个字符
```

### A4 既有失败路径不变

```gherkin
Given 工作空间未初始化、WebAuthn 未配置或 Origin 不匹配
When 请求注册选项
Then 仍返回 NOT_INITIALIZED / WEBAUTHN_NOT_CONFIGURED / ORIGIN_INVALID
And 不生成 challenge，不创建设备或凭据
```

### A5 已注册凭据继续可用

```gherkin
Given 升级前已经注册的凭据（user.name 仍是 "operator"）
When 用该凭据完成 Passkey 登录
Then 认证按 credential ID 查库并通过，会话正常签发
And 设备与凭据表不发生变化
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | `user.id` 保持 `sha256(instance_id)` 的原字节，不得更换 identity 语义。 |
| R-2 | MUST | `user.name` 必须是 `operator@<slug>-<suffix>`：`slug` 由规范化主机名转小写、非 `[a-z0-9]` 折叠为 `-`、去首尾 `-`、截断到 32 字符，空值回退 `larness`；`suffix` 是 `sha256(instance_id)` 的前 4 位小写十六进制。 |
| R-3 | MUST | `user.displayName` 必须是 `Larness · <主机名> · <suffix>`，主机名截断到 40 个字符；`user.name` 与 `user.displayName` 都不超过 64 个字符。 |
| R-4 | MUST | 主机名取自服务端主机身份（与 135 侧栏同源、同样规范化），支持注入以便测试；读取失败回退 `Larness` / `larness`。 |
| R-5 | MUST | 仅注册选项的这两个字段变化；认证 / 验证 / 设备表 / 凭据表 / 会话 / 撤销 / 审计事件 / 配置 / Web 界面不变。 |
| R-6 | MUST | 身份计算是纯函数，同一 `instance_id` 与主机名必须得到相同结果，不得包含时间、随机数或请求数据。 |
| R-7 | MUST | 不得把 Cookie、Token、凭据 ID 或其他秘密放进 `user.name` / `user.displayName`。 |

## 7. 接口与契约变更

- REST：`POST /api/webauthn/registration/options` 响应中的 `options.user.name` 与 `options.user.displayName` 取值变化；结构、长度约束与其他字段不变。契约同步更新 [rest-api](../../docs/contracts/rest-api.md#post-apiwebauthnregistrationoptions)。
- WebSocket / IPC / 配置 / 事件 / 错误码：无变更。
- 数据模型：无新表 / 列 / 迁移；注册名不落库（[data-model](../../docs/contracts/data-model.md) 的 Passkey 说明补充一句）。

## 8. 数据与迁移

- schema：无变更。
- 兼容：既有 `webauthn_credentials` 与设备行不重写；旧记录仍显示 `operator`。
- 迁移：无需迁移。想让旧设备显示新名字，只能在 TUI 撤销该设备后重新配对注册，并手动删除系统密码管理器里的旧条目。

## 9. 安全、权限与审计

- 认证 / 授权语义不变：凭据仍按 credential ID 查找并验证签名、RP ID、Origin、UV；`user.id` 不变，本次改动是显示元数据。
- 主机名已通过 135 的已认证 `GET /api/system/host` 对操作者可见；写入认证器的名字会随 iCloud / Google 同步，但属于操作者自己的密码管理器，不新增服务端暴露面。
- 不新增接口、审批面、审计事件；不得把凭据 ID、会话 Token 或 Cookie 写进名字。
- 失败关闭：身份计算失败时回退固定标识继续注册，而不是静默使用空名或请求数据。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 两台机器主机名相同 | 4 位短码不同，名字可区分 | iOS 列表出现两个不同用户名 |
| `instance_id` 缺失（未走初始化的异常库） | 沿用现有 `larness-instance` 回退值参与派生 | 名字稳定，短码固定 |
| 整个数据目录被复制到另一台机器 | `instance_id` 相同，名字相同 | 属已知边界；重新初始化后短码改变 |
| 主机名为空 / 非 ASCII | slug 回退 `larness`，displayName 保留可显示字符 | 注册正常完成 |
| 主机名超长 | displayName 截断到 40 字符，slug 截断到 32 字符 | 注册正常完成 |
| 4 位短码碰撞（两个实例） | 概率 1/65536；当前不额外处理 | 极低概率下仍同名，可撤销后换库重注册 |
| 旧凭据 | 名字不变，登录不受影响 | 与升级前一致 |

## 11. 可观测性

- 日志 / 指标：无新增；不记录主机名派生的中间值。
- 诊断：注册前可在浏览器 Network 面板查看 `options.user`；iPhone 列表直接可见。

## 12. 测试计划

- 新增纯函数单测 `apps/server/test/webauthn/identity.test.ts`：
  - 相同输入稳定；不同 `instance_id` 同名主机名得到不同短码与名字；
  - 主机名大小写、空格、点号、引号折叠为 kebab；非 ASCII 回退 `larness`；
  - 超长主机名截断后 `userName` / `userDisplayName` 均不超过 64 字符；
  - `userId` 等于 `sha256(instance_id)`。
- 扩展 `apps/server/test/webauthn/service.test.ts`：
  - 注册选项的 `options.user` 与预期格式一致（注入 `hostname`）；
  - 两个实例（两份临时数据库）同主机名时 `user.name` 不同；
  - 既有 `ENROLLMENT_EXPIRED` / `ORIGIN_INVALID` / `WEBAUTHN_NOT_CONFIGURED` 用例保持通过。
- 红 → 绿：先写测试，确认旧实现下失败（`user.name === "operator"`、无短码），再实现到全部通过。
- 门禁：`pnpm --filter @larness/server test:file` 对应文件、`pnpm check`、`pnpm build`。
- 未跑项如实记录：不新增 E2E；iPhone / iCloud 实际列表需用户实机确认。

## 13. 开放问题

- Q-119：注册名是否提供自定义 / 重命名入口（TUI 或 Web），以及同一实例多条凭据如何区分。当前只做自动派生；限制 `allowCredentials` 会暴露本实例凭据 ID，另行评估。

## 14. 完成定义

- [x] A1～A5 由单元 / 服务测试覆盖（A5 由既有认证用例保证）；
- [x] `tasks.md`、`specs/README.md`、`ROADMAP.md`、`STATUS.md` 已更新；
- [x] `rest-api.md`、`data-model.md` 与新增 Q-119 已更新；
- [x] `pnpm check` 退出码 0、`pnpm build` 通过；
- [x] 未跑项目在验收记录中写明，iPhone 实机确认留给用户。
