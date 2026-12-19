# 数据模型与迁移

> 151 首轮实现待修订。按[新访问契约](management-access.md)验收，0040 为升级输入，后续按来源保存状态与版本，保留凭据归属。下文涉及旧流程的细节随对应任务替换。

> 当前迁移版本为 40。表格为索引，完整字段以对应的迁移和下文实施条款为准。
> 实现：SQLite + Drizzle ORM；迁移由 drizzle-kit 生成，启动时执行。

## 1. 约定

| 项 | 约定 |
|---|---|
| 引擎 | SQLite（WAL、`foreign_keys=ON`、`busy_timeout=5000`、`synchronous=NORMAL`） |
| ID | TEXT，`<prefix>_<uuidv4>` |
| 时间 | INTEGER，Unix 毫秒 UTC |
| 布尔 | INTEGER 0 / 1 |
| JSON | TEXT，写入前 Zod 校验；读取后解析 |
| 迁移 | 只前进；已应用迁移不得修改；破坏性变更先备份 |
| 敏感字段 | 只存哈希 / `secretRef`；不存明文 Token、Key、密码 |
| 删除 | 业务数据软删除优先；项目源码永不删除 |

## 2. M0 表（可信启动与认证）

```sql
-- 由 drizzle-kit 管理的迁移表（示意，实际表名以工具为准）
-- __drizzle_migrations(version, hash, applied_at)

CREATE TABLE app_meta (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
-- 关键键：initialized_at、schema_version、instance_id（旧 access_* 绑定键由 0041 迁移删除）

CREATE TABLE auth_settings (
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  admin_hash       TEXT NOT NULL,          -- 历史 Argon2id 原样保留；ADR-025 新实例为空标记，不可认证
  admin_updated_at INTEGER NOT NULL,
  initialized_at   INTEGER NOT NULL
);

CREATE TABLE device_requests (
  id                    TEXT PRIMARY KEY,      -- pair_…
  short_code            TEXT NOT NULL UNIQUE,  -- 6 位，供 TUI 核对
  status                TEXT NOT NULL,         -- pending|approved|denied|expired|enrollment_pending|redeemed
  decision              TEXT,                  -- 已移除的旧批准模式字段（ACC-11 起不再写入）
  client_label          TEXT,
  user_agent            TEXT,
  ip                    TEXT,
  client_origin         TEXT,                  -- 申请时的 Origin，用于判断能否注册 Passkey
  access_kind           TEXT,                  -- localhost|loopback-ip|lan-http|https|https-candidate
  binding_revision      INTEGER,               -- 申请时的访问绑定版本
  poll_token_hash       TEXT NOT NULL,         -- SHA-256
  code_hash             TEXT,                  -- SHA-256(配对码)
  code_expires_at       INTEGER,
  attempts              INTEGER NOT NULL DEFAULT 0,
  enrollment_token_hash TEXT,                  -- SHA-256(enrollment Cookie)
  enrollment_expires_at INTEGER,
  created_at            INTEGER NOT NULL,
  expires_at            INTEGER NOT NULL,
  decided_at            INTEGER,
  redeemed_at           INTEGER
);
CREATE INDEX idx_device_requests_status ON device_requests(status, expires_at);

CREATE TABLE trusted_devices (
  id                   TEXT PRIMARY KEY,       -- dev_…
  label                TEXT NOT NULL,
  created_by_request_id TEXT REFERENCES device_requests(id),
  user_agent           TEXT,
  created_at           INTEGER NOT NULL,
  last_seen_at         INTEGER,
  revoked_at           INTEGER
);

CREATE TABLE webauthn_credentials (
  id              TEXT PRIMARY KEY,            -- cred_…
  device_id       TEXT NOT NULL REFERENCES trusted_devices(id),
  credential_id   TEXT NOT NULL UNIQUE,        -- base64url
  public_key      TEXT NOT NULL,               -- base64url (COSE)
  rp_id           TEXT,                        -- 注册时的 RP ID；旧记录无法确认时为 NULL
  counter         INTEGER NOT NULL DEFAULT 0,
  transports_json TEXT NOT NULL DEFAULT '[]',
  aaguid          TEXT,
  backup_eligible INTEGER NOT NULL DEFAULT 0,
  backup_state    INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  last_used_at    INTEGER,
  revoked_at      INTEGER
);
CREATE INDEX idx_webauthn_credentials_device ON webauthn_credentials(device_id);

CREATE TABLE webauthn_challenges (
  id          TEXT PRIMARY KEY,                -- chl_…
  type        TEXT NOT NULL,                   -- registration|authentication
  challenge   TEXT NOT NULL,                   -- base64url
  request_id  TEXT REFERENCES device_requests(id),
  device_id   TEXT REFERENCES trusted_devices(id),
  origin      TEXT,                            -- 创建挑战的来源
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  consumed_at INTEGER
);
CREATE INDEX idx_webauthn_challenges_expiry ON webauthn_challenges(expires_at);

CREATE TABLE browser_sessions (
  id            TEXT PRIMARY KEY,              -- bs_…
  device_id     TEXT REFERENCES trusted_devices(id), -- 旧 once 行为 NULL；新会话均为 passkey
  token_hash    TEXT NOT NULL UNIQUE,          -- SHA-256(会话 Token)
  kind          TEXT NOT NULL,                 -- passkey；旧 once 行不可认证，待 0041 迁移吊销
  origin        TEXT,                          -- 签发会话的来源
  ip            TEXT,
  user_agent    TEXT,
  created_at    INTEGER NOT NULL,
  last_seen_at  INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  revoked_at    INTEGER
);
CREATE INDEX idx_browser_sessions_device ON browser_sessions(device_id);

CREATE TABLE audit_logs (
  id                TEXT PRIMARY KEY,      -- aud_…
  client_session_id TEXT,
  session_id        TEXT,
  action            TEXT NOT NULL,         -- auth.pairing.redeemed 等
  resource_type     TEXT,
  resource_id       TEXT,
  decision          TEXT,                  -- allow|deny|info
  details_json      TEXT NOT NULL DEFAULT '{}',
  created_at        INTEGER NOT NULL
);
CREATE INDEX idx_audit_created ON audit_logs(created_at);
CREATE INDEX idx_audit_action ON audit_logs(action, created_at);
```

`app_meta` 在 M0 同时承担初始化标记与实例 ID；不把配置写入数据库（配置在 `config.json`，秘密在 SecretStore）。

Passkey 的 RP ID / Origin 来自配置，不入库；`webauthn_challenges` 由定时任务清理，过期挑战不可复用。`trusted_devices` 不再保存任何长期 Token。注册时的 `user.name` / `user.displayName` 由 `instance_id`、服务端主机名与当前 RP 域名派生（两个字段各 ≤64 UTF-8 字节，含域名、机器与实例短码；完整规则见[访问契约](management-access.md#passkey-归属和名称)），只用于系统密码管理器显示，同样不入库；已保存凭据的名字不回写。注册状态查询按当前 RP 过滤凭据且排除已撤销凭据或设备记录，孤立/未知 RP 的旧凭据保留但不参与认证。

### 151 管理面来源归属（迁移 `0040_management_access`、`0041_access_origins`）

- `0040`：`device_requests` 增加 `access_kind` 与 `binding_revision`；`browser_sessions` 与 `webauthn_challenges` 增加 `origin`；`webauthn_credentials` 增加 `rp_id`。新建记录写入对应来源 / RP；凭据查询按 RP 过滤，无法确认 RP 的旧凭据保留 `rp_id=NULL`，不归到新域名。凭据 `rp_id` 仅由 `trusted_devices.created_by_request_id → device_requests.client_origin` 派生，缺失或不可解析时保持 NULL。
- `0041`：新增 `access_origins(origin PRIMARY KEY, enabled, revision, created_at, updated_at)`，按规范 HTTPS 来源唯一保存启用状态与独立正整数版本；`CHECK` 约束启用值 0/1、版本 > 0、来源以 `https://` 开头。仓库 `db/repositories/access-origins.ts` 负责列表 / 查询 / 首次登记（版本 1）/ CAS 启停（版本 +1）与损坏状态失败关闭；每次读取先校验全表，非法来源、非 0/1 启用值、非正整数版本或不可读行一律拒绝，不自动修补。
- 迁移旧 `app_meta.access_external_origin` / `access_binding_revision`：仅在来源为规范 HTTPS 来源且版本为正整数时继承为启用来源并保留原版本；来源缺失但版本非负合法时丢弃旧键不虚构来源；来源存在但缺版本、版本为 0 / 非法或来源非法时由迁移前置校验拒绝整次升级（事务未开始，不改库）。迁移完成后删除两条旧键。
- 历史来源恢复：仅当旧 `webauthn_credentials.rp_id` 非空、非 IP 且 `trusted_devices.created_by_request_id → device_requests.client_origin` 是可核实的规范 HTTPS 来源（主机与 `rp_id` 精确相等、端口非默认或合法显式端口）时，插入 `enabled=0, revision=1` 的待本机启用来源；只知道 RP、来源不明或不一致时不推断，保留凭据记录。已有启用来源不被覆盖。
- 运行期来源启用：首次注册验证成功事务内插入 `enabled=1, revision=1`；本机 TUI 停用/重新启用使用 CAS 递增该来源版本。停用同一事务吊销该来源会话、过期在途申请/enrollment、消费挑战；重新启用不恢复旧会话。来源损坏（非规范来源、启用值非 0/1、版本非正整数）时仓库与只读诊断失败关闭且不修补。
- 管理列表不新增表或迁移：TUI Passkey 管理由 `trusted_devices` + `webauthn_credentials` 组合，`rp_id` 与内部记录 `id` 区分不同凭据，撤销按唯一 1:1 关联事务更新；登录会话管理读取 `browser_sessions` 中满足 passkey、未撤销、未绝对过期且 30 分钟空闲期内的当前有效行，按 `id` 单独撤销。`browser_sessions.user_agent` / `ip` 记录实际签发该会话的登录请求（注册会话使用注册验证请求），`origin` 来自该入口；历史空字段不推断。`activeSessionCount`、`credentialId` 与短标记（`devices.list` 的 `marker` / `sessions.list` 的 `credentialMarker`，按全部 `webauthn_credentials.id` 集合冲突扩展，含已撤销项）由查询实时计算，不落冗余计数。撤销 Passkey 的 `revokedSessions` 仅统计事务提交时满足有效 passkey 会话条件的行数；历史未撤销行仍写 `revoked_at` 失效。
- 升级保留项目、会话历史、设备与凭据；旧未完成申请（`pending` / `approved` / `enrollment_pending`）置为 `expired` 并清除配对码 / enrollment 材料，全部旧浏览器会话吊销，未消费挑战标记已消费；不导入旧配置来源或代理列表。`device_requests.decision` 为不再写入的旧列，行保留。

## 3. M1 表（工作区与 Agent）

| 表 | 关键列 | 说明 |
|---|---|---|
| `projects` | `id, name, root_path, real_path, settings_json, git_detected, sort_order, created_at, updated_at` | `real_path` canonical 且唯一；`settings_json` 含默认模型 / 指令 / ignore；`sort_order` 为列表顺序；删除只删行 |
| `sessions` | `id, project_id?, workspace_path, title, status, model_profile_id?, credential_profile_id?, model?, thinking?, agent_profile, approval_policy_id, created_at, updated_at, last_activity_at` | `status`: `active / archived`；归档不删 workspace；独立会话 workspace 在 dataDir 下；`model` / `thinking` / `credential_profile_id` 为 M5-1 当前选择（可空，旧行无值）；`agent_profile` 默认 `coding`，可选 `plan`；084 迁移将旧 `workspace` / `service-ops` 行归一为 `coding` |
| `turns` | `id, session_id, model_profile_id, credential_profile_id?, provider, model, thinking?, context_window?, status, input_json, usage_json, error_json, terminal_reason?, resumed_from_turn_id?, idempotency_key, created_at, started_at, ended_at` | 一个 Session 同时最多一个活跃 Turn；provider / model / thinking / 窗口 / 凭据在 Turn 运行时快照；`thinking` 取值 `off / on / low / medium / high`（旧行可能是 `default`） |
| `agent_events` | `id, session_id, turn_id, seq, type, payload_json, created_at`；`UNIQUE(session_id, seq)` | `seq` 在 Session 内递增，事务内分配 |
| `model_profiles` | `id, label, provider, model, credential_profile_id, endpoint, capabilities_json, created_at` | 不含密钥；M5-1 起旧档案被忽略，行保留，不再进入选择器 |
| `model_catalog_cache` | `credential_profile_id`（主键）, `provider, endpoint, models_json, synced_at, last_attempt_at, last_error_code` | M5-1 官方目录缓存，按凭据隔离；`models_json` 只含展示字段；`last_error_code` 只存稳定错误码 |
| `session_context_summaries` | `id, session_id, covered_up_to_seq, summary, tokens_before, tokens_after, degraded, created_at` | 每个会话可有多条；只使用最近一条非降级且非空摘要；随会话级联删除；摘要正文不写事件 / 日志 |
| `model_visibility` | `id, credential_profile_id, model_id, visible, updated_at` | 唯一键 `(credential_profile_id, model_id)`；默认 `visible=1`；只控制会话选择器，不改变 Provider 能力 |
| `model_defaults` | `id, credential_profile_id, model, thinking, updated_at` | 单行 `id='default'`；全局默认模型，用于新会话；隐藏该凭据下的默认模型会清除该行；删除凭据级联删除；会话内仍可覆盖 |
| `credential_profiles` | `id, provider, label, secret_ref, created_at` | 密钥在 SecretStore |
| `secrets` | `id, ciphertext, nonce, tag, created_at` | AES-256-GCM；主密钥在文件系统 |
| `approvals` | `id, turn_id, tool_call_id, tool_name, risk, status, scope_json, params_hash, expires_at, decided_at, decided_by, created_at` | `status`: `pending / approved / denied / expired`；审批参数绑定与审计 |
| `input_requests` | `id, turn_id, session_id, tool_call_id, kind, status, questions_json, answers_json, expires_at, resolved_at, resolved_by, created_at` | 121：Agent 问答（与审批分离）；`kind` v1 固定 `question`；`status`: `pending / answered / cancelled / expired`；问题与答案正文 ≤32 KiB，随 `turns` / `sessions` 级联删除 |
| `resource_locks` | `id, resource_type, resource_id, owner, execution_id, fencing_token, expires_at, heartbeat_at, created_at`；`UNIQUE(resource_type, resource_id)` | 082 K-11 起实际业务锁只创建 `project` / `service`；`file` / `git` / `global-maintenance` 类型仅为旧记录/预留，不再创建 |
| 后台进程 | 无新表；运行状态在 `ProcessManager` 内存中，生命周期写入 `agent_events` | 083：项目服务唯一开发任务源；重启后临时开发进程不恢复。`services` 表只保留旧终端服务历史读取，不再新增登记 |

索引：`agent_events(session_id, seq)`、`turns(session_id, created_at)`、`sessions(project_id, updated_at)`、`projects(real_path)`、`projects(sort_order, updated_at)`。

`turns.terminal_reason`（迁移 `0023`，M6-3；ADR-071 增补 `continued`）取值 `normal / continued / budget / output_truncated / provider_error / error / cancelled / interrupted`，只加可空列、不回填：旧 Turn 为 `NULL`，读取方必须按 `normal` 处理。`sessions.pinned_at`（迁移 `0026`，M6 TR-4）非空表示用户显式保留该会话，保留期清理会跳过它；默认 `NULL`，不回填。

`turns.resumed_from_turn_id`（迁移 `0025`）只在接手产生的新 Turn 上写入，指向来源 Turn。两种来源：用户恢复被中断的 Turn（原 Turn 保持 `INTERRUPTED` 且该列为空），以及自动接续（ADR-071：上下文换页的原 Turn 为 `COMPLETED` + `terminal_reason=continued`；显式预算分片仍可为 `COMPLETED` + `terminal_reason=budget`）。

它记录「为什么结束」，与 `status` 正交——`status=COMPLETED` 且 `terminal_reason=budget` 表示预算停止而不是正常完成；`terminal_reason=continued` 表示上下文换页、任务继续，也不能当作任务完成。

约束：

- `sessions.project_id` 外键可空；项目删除时置空而不是级联删除会话（保留历史）。
- `turns.idempotency_key` 与 `session_id` 建唯一索引，防止重复提交。
- Turn 状态变化必须写事件；重启时把无法证明存活的活跃 Turn（QUEUED / PREPARING / RUNNING / WAITING_APPROVAL / CANCELLING）标记 `INTERRUPTED`。
- `resource_locks` 每个资源只保留一行；释放写 `expires_at = 0`，回收时递增 `fencing_token`，旧 token 的续租 / 释放 / 写入必须失败。

## 4. M2–M5 表索引

| 表 | 里程碑 | 关键列 |
|---|---|---|
| `terminals` | M2 | `id, project_id?, source_session_id?, cwd, shell, status, created_at, ended_at` |
| `file_versions` | M2-1 已实施 | `scope_key, path, real_path, version_hash, size, mtime, updated_at`；scope + path 唯一，不存正文 |
| `resource_operations` | M2-1 已实施 | 写意图、幂等结果、规范化根 / 版本、锁 / fencing；字段及状态见 m2-resources §11 |
| `resource_streams` / `resource_events` | M2-1 已实施 | stream 序号事务递增，事件不含正文；通知 / 补拉属于 M2-1b |
| `services` | M3 开发服务 | 保存终端、执行和端点绑定、状态及预览资格。日志引用终端输出 |
| `deployment_targets` | M4-1 已实施 | 独立正式目标：`id, project_id, name, current_artifact_id, current_version, created_at, updated_at`；`UNIQUE(project_id,name)` |
| `deployment_builds` | M4-1 已实施 | 真实构建：`id, target_id, project_id, request_key, requested_by, status, spec_json, spec_hash, reason_code, log_ref, started_at, ended_at, created_at`；`UNIQUE(request_key)` |
| `deployment_artifacts` | M4-1 已实施 | 不可变产物：`id, build_id, target_id, project_id, version, artifact_hash, artifact_path, size_bytes, file_count, spec_json, spec_hash, source_json, created_at`；`UNIQUE(build_id)`、`UNIQUE(target_id,version)` |
| `deployment_plans` | M4-1 已实施 | 发布计划：`id, target_id, project_id, artifact_id, previous_artifact_id, previous_version, version, plan_json, plan_hash, status, expires_at, request_key, requested_by, created_at`；`UNIQUE(request_key)` |
| `deployment_authorizations` | M4-2 已实施 | 运维授权：`id, plan_id, target_id, project_id, action, actor_type, actor_id, client_session_id, session_id, turn_id, policy, policy_snapshot_id, status, plan_hash, artifact_hash, scope_json, scope_hash, approval_id, request_key, expires_at, decided_at, consumed_at, consume_key, reason_code, created_at`；`UNIQUE(request_key)`；仅 `action='apply'` |
| `deployment_approvals` | M4-2 已实施 | 人工审批：`id, authorization_id, plan_id, target_id, project_id, status, plan_hash, artifact_hash, requested_by, decided_by, expires_at, decided_at, created_at`；`UNIQUE(authorization_id)` |
| `service_ops_services` | M4-3 已实施 | 正式服务运行：`target_id, project_id, name, namespace, pm2_name, desired_state, observed_state, current_artifact_id, current_version, config_json, pid, last_health_at, reason_code, created_at, updated_at`；`pm2_name UNIQUE` |
| `service_ops_deployments` | M4-3 已实施 | 发布记录：`id, target_id, project_id, plan_id, authorization_id, artifact_id, previous_artifact_id, previous_version, version, status, plan_hash, artifact_hash, actor_type, actor_id, policy, policy_snapshot_id, reason_code, health_json, result_json, started_at, ended_at, created_at`；`plan_id`/`authorization_id` UNIQUE |
| `service_action_authorizations` | M4-3b 已实施 | 日常动作授权：`id, target_id, project_id, action, actor_type, actor_id, client_session_id, session_id, turn_id, policy, policy_snapshot_id, status, artifact_hash, version, scope_json, scope_hash, request_key, expires_at, decided_at, decided_by, consumed_at, consume_key, reason_code, created_at`；`UNIQUE(request_key)`；action start/stop/restart/recover |
| `scheduled_jobs` / `scheduled_job_runs` | M5-2 已实施 | 任务与运行历史，字段见迁移 0022 |

完整字段在对应 milestone spec 中冻结；不得在实现时静默增加跨里程碑的大表。

`BrowserTab`、`Window`、`WindowTab`、`ProjectFilter`、服务窗口的 `selectedServiceId` 是**客户端视图状态**，不落服务端数据库；其身份、来源与筛选规则见 [resource-views.md](resource-views.md)。

## 5. 迁移规则

1. 每个任务最多引入一个迁移（可包含多张相关表）。
2. 迁移文件与 schema 定义一起提交；CI 在空库与上一版本库上各跑一次。
3. 启动时先检查迁移；失败则拒绝启动并输出可操作错误，不进入半初始化状态。
4. 每次升级（已应用迁移数 > 0 且 < 预期数）在迁移前自动 `VACUUM INTO` 到 `<dataDir>/backups/pre-upgrade-<from>-<to>-<timestamp>.db`，0600，保留最近 5 份；备份失败拒绝迁移。数据库 schema 高于程序时拒绝启动。
5. 迁移必须可在 30 秒内完成（大数据量除外，需单独评估）。

## 6. 事务与一致性

- 单进程、单写者；写事务使用 `BEGIN IMMEDIATE`，避免升级锁失败。
- 事件写入与 `seq` 分配必须在同一事务；失败则整个 Turn 状态变更回滚。
- 幂等键在事务内检查并写入；重复请求返回首次结果。
- 资源锁的获取 / 续约 / 释放均为独立事务；持有者崩溃后由过期时间回收。

## 7. 保留与备份

| 数据 | 默认保留 | 备份 |
|---|---|---|
| `agent_events` | 30 天（可配置） | 随 DB |
| `audit_logs` | 180 天 | 随 DB |
| 终端输出 | 环形缓冲 + 7 天落盘 | 否 |
| 服务日志 | 14 天 / 100 MiB 轮转 | 否 |
| 会话 artifacts | 手动清理 | 可选 |

- 备份使用 SQLite 一致性备份（`VACUUM INTO` / backup API），不能在 WAL 写入时直接复制 `.db`。
- 备份含秘密材料时必须加密；恢复需要本机 TUI 确认。
- 项目源码默认不备份、不删除、不更新。

## 初始化发布恢复（I0-2 / ADR-024）

`app_meta.init_pending` 保存经 Zod 校验的 `{ version: 1, config: AppConfig }`，不含密码、哈希或 API Key。初始化事务同时写入 auth_settings、initialized_at、auth.init 审计和该记录；事务失败不改变 config.json。事务提交后以 0600 临时文件、fsync、rename 发布 config.json，POSIX 同步父目录后才删除待发布记录。

存在待发布记录时 initialized=false，业务 API 返回 NOT_INITIALIZED；启动持有实例锁后先完成迁移与发布恢复，再加载配置、启动 IPC/HTTP。恢复记录无效或发布失败拒绝启动。发布和记录清理可重放，不删除用户数据。

## 主密钥与备份（I0-3）

`secrets` 的 ciphertext / nonce / tag 与 `<dataDir>/secrets/master.key` 必须配套。启动校验所有记录；有记录时缺失密钥不自动生成，无法解密则拒绝启动。恢复应保留原数据库与密钥，备份数据库本身不能替代密钥备份；密钥不得明文外传。

## M2 资源实施契约入口

文件 / 命令 / PTY / Git 的接口、资源事件与回放、数据迁移、锁与错误码见 [m2-resources.md](m2-resources.md) 的实施章节，配套 [030 spec](../../specs/030-dev-resources/spec.md)。

## ADR-030 服务与资源生命周期补充（2026-11-02）

[资源视图契约](resource-views.md) 已按人类确认修订：关闭 / 最小化窗口只隐藏，主动关闭终端 Tab 经 terminate 结束资源；服务无资源 Tab。临时服务仅登记 Terminal 源执行并在退出时自动退登，持久服务由 PM2 管理，详情、预览 / 结果卡片与接口 / 事件 / 数据见 [services-preview.md](services-preview.md)。M2/M3 已交付，当前证据见 [M2 收尾](../../specs/030-dev-resources/closure.md) 与 [M3 收尾](../../specs/040-services-preview/closure.md)。

M2-1（2026-11-03）：0005_resources 已落地四张资源表和 resource_locks.root_real_path，现 schemaVersion=5。字段与恢复 / fencing 语义见 [m2-resources §11](m2-resources.md#11-m2-1-实施契约2026-11-03)；旧 M2 目标摘要以该详细契约为准。


M2-1b（2026-11-03）：沿用 0005_resources，无新迁移。resource_events 按 created_at 保留 30 天，清理不删除 resource_streams.last_seq；清空历史后继续递增，补拉遇缺口要求刷新。watcher 快照 / 句柄 / 连接引用仅驻内存，不持久化正文。详见 [资源契约 §12](m2-resources.md#12-m2-1b-文件监听与事件恢复2026-11-03)。

M2-3（2026-11-03）：0006_commands 唯一新增 command_executions，operation_id 唯一外键指向共同 resource_operations；保存项目 / 独立 workspace / session / Turn / toolCall / policy、参数哈希、状态、退出信息、有限进程身份与 output_cursor，原始参数 / 环境 / 输出不入库。command.run 复用共同根锁与写意图，Turn + toolCall 派生幂等键；文件版本字段为空且不参与命令语义。输出 7 天、安全终态元数据 30 天，未知执行屏障不清除；回滚保留新表 / 数据。详见 [资源契约 §14](m2-resources.md#14-m2-3-命令执行后端2026-11-03)。

M2-3b（2026-11-03，无迁移）：turns.input_json 新增仅后端写入的 executionContext `{clientSessionId?, policySnapshotId, policy}`，创建时固定真实发起客户端及策略，REST TurnDto / 模型上下文仍只公开 text；缺客户端上下文的旧 Turn 不能执行 run_command。审批参数哈希增加规范化命令与 session / Turn / client / 策略快照 / 根绑定，审批 scope 只保存脱敏摘要；command_executions 沿用 0006，Agent tool.command.created 持久关联 commandId，输出仍不进入 SQLite。

M2-4（2026-11-03）：唯一 0007_terminals 新增 terminals / terminal_leases。Terminal 除 §7 字段外增加 reason_code / output_cursor；lease 保留 generation，并增加 owner_session_id / input_sequence，人机 principal 字段预留，只有人类连接路由已接入。活跃 dev 项目 + role 部分唯一索引；创建 ledger 与状态 / seq 同事务，输入只记序号 / 长度，不存输入正文，输出正文不进 SQLite。运行终端不长期持源码锁，创建 ledger 完成不代表资源结束；非持锁占位与重启 / 不确定屏障见 m2-resources §16。脱敏启动摘要与原参数哈希分开，不从摘要重启进程。旧项目 / 锁 / fencing / stream 迁移保留，30 天后只清理安全终态元数据，保留序号；无破坏性回滚。

### M2-9 迁移 0009_terminal_title

`terminals.title TEXT NULL`：共享显示名称；不复用 dev role、不改变活动 role 唯一索引。旧行自动 null；改名事务同时写审计与递增 terminal resource stream seq，再广播。非破坏迁移，无配置变化。

### M2-10 共享默认目录（无迁移）

新 sessions.project_id=null 行使用既有全局终端目录 dataDir/sessions/global-terminal/workspace；多个会话的 workspace_path 可以相同。原独立会话行、目录与文件保持不变。DTO workspaceKind 是派生字段，无新增列。File cache / operation / stream 的 scope_key 可为 workspace:default；真实默认写作业按相同根互斥。默认终端 workspace_session_id 为 null，创建来源与资源生命周期不变。共享目录不可随创建失败、归档、草稿切换或隐藏视图删除。

## M2-13 内建默认项目
prj_default 由固定系统描述提供，不插入可修改 / 删除的 projects 用户登记行；kind=default，固定名称 / 默认共享根，createdAt / updatedAt 为 0。默认 sessions.project_id / terminals.project_id 的 null 值、workspace:default 事件与资源操作键保持。默认项目 HTTP scope 别名规范化到该既有域，无数据库迁移。

## ADR-042：分阶段服务与部署记录（2026-11-05，draft）
按 [ADR-048](../adr/ADR-048-service-domain-separation.md)，`services` 保持 M3 开发绑定和历史。M4 在同一业务数据库新增独立正式仓储及部署记录，部署目标引用正式 ID，来源项目和产物用于追溯及授权校验。运维日志和事件流独立，业务事件仍与 seq 事务提交。审批与策略记录分别绑定领域及作用域，只有人工分支关联 approvalId。表、列、约束、迁移与留存按对应任务冻结。见 [部署契约](deployment.md)。

## M5-1d 迁移 0016_multi_provider（2026-11-07）

`sessions` / `turns` 增加可空 `credential_profile_id`，schemaVersion 15 → 16。Turn 快照所选 Key，Provider 解析按快照选择 DeepSeek / GLM；旧 Turn 无值，回退到最新 DeepSeek 凭据。

## M5-1d 迁移 0021_context_summaries（2026-11-07）

新增 `session_context_summaries`，schemaVersion 20 → 21。压缩触发时保存 `covered_up_to_seq`、摘要、压缩前后估算 tokens 与 `degraded`；后续上下文使用「system + 最近摘要 + seq 之后的最近消息 + 当前 Turn」。失败保存 `degraded=1` 空摘要，上下文回退截断。

## M5-1d 迁移 0020_compatible_context（2026-11-07）

`credential_profiles` 增加可空 `context_window`，schemaVersion 19 → 20。仅 `openai-compatible` 使用，默认 128K、范围 1K–10M；目录刷新把该值写入模型窗口，未知窗口不再禁用。端点写入前由 API 运行 `assertSafeEndpoint`（HTTPS、公网、拒绝重定向与内网）。

## M5-1d 迁移 0019_credential_endpoint（2026-11-07）

`credential_profiles` 增加可空 `endpoint`，schemaVersion 18 → 19。GLM 凭据在创建或 PATCH 时选择官方端点（标准 / Coding Plan，国内 / 国际）；目录刷新与对话都使用该端点。任意第三方 URL 仍归 d-2c，不允许写入此列。

## M5-1d 迁移 0018_model_defaults（2026-11-07）

新增 `model_defaults`（单行 `id='default'`，`credential_profile_id` 外键级联），schemaVersion 17 → 18。保存全局默认模型与默认思考档位；新会话创建时写入 `sessions.model / thinking / credential_profile_id`，旧会话不变。

## M5-1d 迁移 0017_model_visibility（2026-11-07）

新增 `model_visibility`（`id, credential_profile_id, model_id, visible, updated_at`，唯一键 `credential_profile_id + model_id`），schemaVersion 16 → 17。只保存用户对「会话选择器是否显示」的偏好，默认可见；删除凭据级联删除，不改目录缓存或历史 Turn。

## M4-1 迁移 0011_deployments（2026-11-06）

新增 `deployment_targets` / `deployment_builds` / `deployment_artifacts` / `deployment_plans`，schemaVersion 10 → 11。旧表、旧数据、资源流序号与锁/fencing 不变。产物与构建日志位于 `dataDir/artifacts/deploy`、`dataDir/logs/deploy`，不在源码目录；DB 只存元数据、规范化 spec、哈希与相对路径，不含秘密或构建输出正文。`deployment_targets.current_artifact_id/current_version` 是最近一次成功部署指针，M4-1 只读，M4-3 成功后更新。精确列/约束见 [部署契约 §2.1](deployment.md#21-m4-1-冻结2026-11-06) 与 [M4-1 技术冻结](../../specs/050-deploy/m4-1-design.md)。

## M4-3 迁移 0013_service_ops（2026-11-06）

新增 `service_ops_services` / `service_ops_deployments`，schemaVersion 12 → 13。旧表/数据/流序号不变；服务运行状态 `stopped/starting/running/unhealthy/stopping/failed/unknown`，部署状态 `APPLYING/HEALTH_CHECK/SUCCEEDED/FAILED/UNKNOWN`。事件复用 `resource_streams/resource_events`，streamId `ops:<targetId>`。PM2 守护、socket、dump 与日志位于 `dataDir/pm2`、`dataDir/logs/deploy`，不在源码目录；DB 不存 PM2 明文秘密。详见 [部署契约 §3.2](deployment.md#32-m4-3-冻结2026-11-06) 与 [M4-3 技术冻结](../../specs/050-deploy/m4-3-design.md)。

## M4-3b 迁移 0014_service_actions（2026-11-06）

新增 `service_action_authorizations`，schemaVersion 13 → 14。日常 start/stop/restart/recover 使用独立 `sauth_` 授权，绑定 target/当前 artifactHash/version；不改变发布计划与 M4-2 授权表。授权状态 PENDING/AUTHORIZED/DENIED/EXPIRED/REVOKED/CONSUMED；审批决策记录在同一条授权的 `decided_by`，不创建人工 plan approval。详见 [部署契约 §3.3](deployment.md#33-m4-3b-日常动作与运维页2026-11-06)。

## M3 早期技术候选（历史）
[m3-preview](m3-preview.md)限定M3-1只新增temporary服务及必要action kind迁移：terminalExecutionId/generation由后端产生、与输入租约独立；原始身份仅内部、日志引用终端存储。票据/grant只保存短期内存hash，重启撤销，业务事件和seq事务持久化；不加入PM2字段或明文凭据，精确DDL在PoC后冻结。

## ADR-050 PM2 CLI 观察投影（2026-11-07）

复用 deployment_targets 的 project_id/name 唯一键和 service_ops_services 记录。通过已登记项目的 PM2 名称创建目标和观察投影，当前产物/版本可以为空，config_json 标记 source=pm2-cli。旧表、版本历史与迁移保留。新方案没有新增数据库列或迁移，服务 DTO 的项目名称由项目仓储读取。完整名称、实际状态、观察时间与事件按 [当前部署契约](deployment.md) 更新。

### M4-R1 人工控制意图

不新增表或列。复用 resource_operations，kind=service.control，scopeKey=project:<id>，path=完整 PM2 名称，paramsHash 绑定 targetId/action/name，expectedVersion/targetVersion 保存不含 PID 的配置身份哈希。幂等唯一键沿用 clientSessionId/kind/idempotencyKey。WRITING 在副作用前持久化；COMPLETED 与服务状态/事件/审计事务提交；FAILED 禁止同键重放。观察流程将租约过期的中断控制标为 FAILED，不补发命令。resultJson 仅含 targetId/action，不保存环境或命令输出。

### M4-R4 PM2 存在性

`service_ops_services.config_json` 复用内部可选 `pm2Present` 保存最近一次确定的应用存在性。可靠快照确认缺失才记 false，未知或冲突不改变存在性，旧 `PM2_MISSING` 行兼容。确认重现恢复 true。存在性变化与状态/事件事务提交；无迁移、历史记录不删除。

## M5-1 迁移 0015_model_catalog（2026-11-07）

新增 `model_catalog_cache`，schemaVersion 14 → 15；`sessions` 增加可空 `model` / `thinking`，`turns` 增加可空 `thinking` / `context_window`。只加表与可空列，不删除、不回填 `model_profiles` / `credential_profiles`，旧 Session / Turn 读取不变；`agent_events` 复用既有表承载 `model.usage`（payload 只含展示字段，推理正文不落库）。迁移前自动备份，失败拒绝启动。详见 [061 spec](../../specs/061-deepseek-integration/spec.md) 与 [ADR-053](../adr/ADR-053-model-catalog-thinking.md)。

## M5-2 迁移 0022_scheduler（2026-11-07）

新增 `scheduled_jobs` / `scheduled_job_runs`，schemaVersion 21 → 22；`sessions` 增加 `origin TEXT NOT NULL DEFAULT 'user'`（`user` / `scheduled`）。只加表与默认列，不删除、不回填旧数据；旧会话自动为 `user`，普通会话列表默认只返回 `origin='user'`，任务专用会话仍可按 ID 读取。

```sql
CREATE TABLE scheduled_jobs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE, -- NULL = 默认工作区
  kind TEXT NOT NULL,                       -- script | agent
  schedule_type TEXT NOT NULL,              -- cron | interval
  cron_expression TEXT,
  interval_seconds INTEGER,
  timezone TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  overlap_policy TEXT NOT NULL DEFAULT 'skip',
  missed_policy TEXT NOT NULL DEFAULT 'skip', -- skip | run_once
  timeout_seconds INTEGER NOT NULL DEFAULT 600,
  script_source TEXT,
  agent_prompt TEXT,
  agent_model TEXT,
  agent_credential_profile_id TEXT REFERENCES credential_profiles(id) ON DELETE SET NULL,
  agent_thinking TEXT,
  agent_approval_policy TEXT,               -- readonly | autonomous
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  next_run_at INTEGER,
  last_run_at INTEGER,
  last_status TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  archived_at INTEGER
);
CREATE INDEX idx_scheduled_jobs_due ON scheduled_jobs(enabled, archived_at, next_run_at);
CREATE INDEX idx_scheduled_jobs_project ON scheduled_jobs(project_id, updated_at);

CREATE TABLE scheduled_job_runs (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES scheduled_jobs(id) ON DELETE CASCADE,
  trigger TEXT NOT NULL,                    -- scheduled | manual | catch_up
  status TEXT NOT NULL,                     -- queued|running|succeeded|failed|timed_out|cancelled|interrupted|skipped
  scheduled_for INTEGER NOT NULL,
  started_at INTEGER,
  ended_at INTEGER,
  duration_ms INTEGER,
  session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
  turn_id TEXT REFERENCES turns(id) ON DELETE SET NULL,
  exit_code INTEGER,
  output TEXT,
  error_code TEXT,
  error_message TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_scheduled_job_runs_job ON scheduled_job_runs(job_id, created_at);
CREATE INDEX idx_scheduled_job_runs_status ON scheduled_job_runs(status, created_at);
CREATE INDEX idx_sessions_origin ON sessions(origin, updated_at);
```

- 任务删除采用 `archived_at` 归档；运行历史保留。只有所属项目被删除时才级联删除任务与运行。
- 每个任务保留最近 200 条运行且不超过 30 天；清理不删除任务。
- 迁移前自动备份；迁移只前进。详见 [064 spec](../../specs/064-scheduler/spec.md)。

## UI-F15 迁移 0027_project_sort_order（2026-11-12）

`schemaVersion 26 → 27`。`projects` 增加 `sort_order INTEGER NOT NULL DEFAULT 0` 与索引 `idx_projects_order(sort_order, updated_at)`；只加列与索引，不回填、不删除旧数据。迁移后既有项目 `sort_order=0`，按 `updated_at` 倒序稳定排列；新建项目取当前最大值 +1，追加到末尾。`PUT /api/projects/order` 在一个事务内把数组下标写入全部登记项目并审计 `project.reordered`；默认工作区不落库、固定首位。


### 0028 · 模型连接版本（MC-1）

`schemaVersion 27 → 28`。为 `credential_profiles` 添加 `revision INTEGER NOT NULL DEFAULT 1`。现有连接 ID、加密密钥、端点、模型默认、隐藏、会话和历史均沿用原行。接入预设由现有 provider 与地址解析。

`turns` 增加可空的 `connection_revision`、`connection_endpoint` 与 `connection_secret_ref`，用于固定已选目录模型的连接及凭据。既有 Turn 不回填。终态事务清除内部凭据引用；旧密文仅在没有连接和活跃 Turn 引用时删除。REST 和 WS 不公开该快照的凭据引用。

### 0029 · 模型能力与预算（MC-2）

`schemaVersion 28 → 29`。凭据增加 `capability_overrides_json TEXT NOT NULL DEFAULT '{}'`，按确切模型 ID 保存手工配置，换同一个连接的 Key 时保留，旧接口更改上游地址时清空。目录缓存的 `models_json` 向后兼容读取，追加能力和字段来源；新 Turn 快照所用 `max_input_tokens` 与 `max_output_tokens`，旧 Turn 保持空值。

### 0030 · 接入预设（MC-5）

`schemaVersion 29 → 30`。凭据新增可空 `preset_id`，将同地址的标准和套餐 Key 与各自的目录和账单用途绑定。旧记录继续按原服务商与地址解析。

### 0031 · 会话截图（MC-8）

`schemaVersion 30 → 31`。新增 `session_attachments`，保存会话外键、图片 MIME、尺寸、摘要、字节与时间，按会话级联删除。Turn 输入和用户消息事件仅保存截图 ID。


### 0036 · 项目记忆与用户偏好（086）

`schemaVersion 35 → 36`。新增：

- `memories`：`scope`、`project_id`、`project_key`、`kind`、`key`、`title`、`body`、`status`、`confidence`、`evidence_kind`、来源 Turn/事件、创建者、使用/纠正计数、固定、字节、验证/过期与时间戳。`scope=global` 时 `project_id` 为空且 kind 只能是 `preference`；project 范围使用 `project_key` 做 active key 唯一索引。
- `memory_revisions`：每条记忆的标题、正文、状态、操作者、时间与原因；最多保留 3 个 / 30 天。
- `memory_suppressions`：忘记/拒绝后的 key、正文哈希与 90 天过期时间，防止重新学习。

索引：active key 唯一（scope + project_key + key，partial）、`(scope, project_id, status)`、`expires_at`、revision 唯一、suppression key 唯一。项目删除级联删除三张表的数据。迁移只新增表与索引，不改现有列；回滚时删除三张新表。


### 0037 · 联网搜索连接与会话开关（087）

`schemaVersion 36 → 37`。新增：

- `web_search_connections`：`id`、`provider`（`deepseek` | `glm`）、`label`、`region`（`cn` | `global`，可空）、`endpoint`、`secret_ref`（外键到 `secrets`，级联删除）、`created_at`；索引 `idx_web_search_connections_provider`。
- `sessions.web_search_enabled`、`turns.web_search_enabled`：integer not null default 0，Turn 创建时快照，会话开关改动不影响已创建 Turn。

搜索凭据与模型凭据完全隔离，不复用 `credential_profiles`。回滚时删除该表与两列。


### 0038 · 文档与图片附件（088）

`schemaVersion 37 → 38`。扩展 `session_attachments`，只加列与索引，不重建表：

- `filename` text not null default `'screenshot'`；
- `kind` text not null default `'image'`；
- `size_bytes` integer not null default `0`；
- `storage_path` text（新上传必填；旧行为 null，继续从 `bytes` 读取）；
- `status` text not null default `'ready'`；
- `method` text not null default `'none'`；
- `page_count` integer；
- `token_count` integer not null default `0`；
- `sections_json` text；`warnings_json` text；
- `extractor_id` text；`extractor_version` text；`extracted_at` integer；`error_code` text（只存稳定附件错误码）；
- 索引 `idx_session_attachments_session_created` on `(session_id, created_at)`。

旧行回填 `kind='image'`、`status='ready'`、`method='none'`、`size_bytes=length(bytes)`。非图片新行写 `width=0`、`height=0`、`bytes=x''`，以 `kind` 区分。原始文件在 `dataDir/attachments/<sessionId>/<attachmentId>.<ext>`，artifact 在 `dataDir/artifacts/attachments/<attachmentId>.md`；路径只由 ID 推导。启动时把遗留 `pending` 行标记为 `failed` + `ATTACHMENT_PARSE_FAILED`，避免永久阻塞会话。删除会话级联删除行；文件清理失败由孤儿扫描重试。回滚时旧程序忽略新列，已落盘文件保留但不可见。