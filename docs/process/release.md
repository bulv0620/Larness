# 本地发布与升级清单

> 仓库不配置 CI；发布由维护者在本机执行。目标是可重复、可回滚，不把未验证平台写成支持。
> 当前已发布：`larness@0.10.3`（公共 npm，MIT，2026-12-25T15:14:54Z，`latest`，tag `v0.10.3` → `2a0f1100`，889 文件 / 23.3 MB，stage id `465c1412-8d2c-4513-82cd-c83c4a437d4d`）。含 167 Web 字号规范收口（卡片 / 会话 / 工作区 / 资源区统一字号 token 与移动端覆盖）；registry 的 `gitHead`、包校验值、实际安装启动均已核验（见第 11 节）。
>
> 上一版本 `larness@0.10.2`（公共 npm，MIT，2026-12-25T14:31:32Z，`latest`，tag `v0.10.2` → `fe28c21f`，889 文件 / 23.2 MB，stage id `5b064ec3-1bc3-421a-b69f-c3b59343fcbd`）。含自动化 / 运维页面 flex 自适应内滚、右侧服务空占位滚动条修复与移除运维「本机 PM2 查询命令」；registry 的 `gitHead`、包校验值、实际安装启动均已核验（见第 11 节）。
>
> 上一版本 `larness@0.10.1`（公共 npm，MIT，2026-12-25T13:22:34Z，`latest`，tag `v0.10.1` → `7e7fc16f`，889 文件 / 23.2 MB，stage id `5ceef313-55aa-4e67-9248-e817b57c0e47`）。含 166 已认证远程项目目录浏览；registry 的 `gitHead`、包校验值、实际安装启动均已核验（见第 11 节）。
>
> 上一版本 `larness@0.10.0`（公共 npm，MIT，2026-12-25T12:59Z，tag `v0.10.0` → `a5a2636`，889 文件 / 23.2 MB，stage id `5292476d-23b2-4eb9-9d97-2c77d284201d`）。含全站 Web 工作区重设计与 153–165 收口（对话消息流、资源工作区、设置 / 自动化 / 运维页面、移动端资源页、视觉与排版对齐、文件与 Git 面板修正）。registry 记录了 `gitHead=a5a26365781383d7c5991df5a8ca760939540a67`，与该 tag 同一提交，且无 `_from` 字段；仓库内全新 `npm pack` 的 shasum / integrity / 文件数 / 解包大小与已发布产物完全一致（见第 11 节）。
>
> 上一版本 `larness@0.9.0`（公共 npm，MIT，2026-12-19T15:37Z，tag `v0.9.0` → `a6b7e4f`，889 文件 / 22.9 MB，stage id `0c0b0893-423c-4622-9286-962a63e7571a`）。含 152 管理面跨主机 HTTPS 反代（同机 / 跨主机 / 容器统一入口、显式冲突 Origin 拒绝、真实 Caddy 与 Linux 容器验证及部署文档）。registry 记录了 `gitHead=a6b7e4f5ac812e7a721dc0ffc18c6c80f2b4572d`，与该 tag 同一提交，且无 `_from` 字段；仓库内全新 `npm pack` 的 shasum / integrity / 文件数 / 解包大小与已发布产物完全一致（见第 11 节）。
>
> 上一版本 `larness@0.8.0`（公共 npm，2026-12-19T08:50Z，tag `v0.8.0` → `3771f8c`，889 文件 / 22.9 MB，stage id `61247424-520b-4e6c-b175-8c248c1d9fa7`）。含 151 管理面两项配置、按域名注册与启停 Passkey、TUI 分离 Passkey 与登录会话管理。registry 记录了 `gitHead=3771f8cf094217cd5dda779da5688182291a691a`，与该 tag 同一提交，且无 `_from` 字段。
>
> 更早的 `larness@0.7.2`（2026-12-17T14:03Z，tag `v0.7.2` → `30fade8`，885 文件 / 22.4 MB，`dist.shasum=bd8d7bc1…`）。含 M5-F2/F3、NV-6 与 148–150。registry 记录了 `gitHead=30fade82bfc9f2d08993d1b9a655da3b16ae490f`，与该 tag 同一提交，且无 `_from` 字段；发布记录于 2026-12-19 补录。
>
> 更早的 `larness@0.7.1`（2026-12-06T06:02Z，tag `v0.7.1` → `a7083e4`，880 文件 / 22.4 MB，stage id `4b8bc27f…`）。147 停止后残余进程强制结束的补丁版；registry 记录了 `gitHead=a7083e4…`，与该 tag 同一提交。
>
> 更早的 `larness@0.7.0`（2026-12-05T16:07Z，tag `v0.7.0` → `ba532cc`，880 文件 / 22.4 MB，stage id `7c0c0d0e-4953-4584-910a-2d095a9c2799`）。137–146 与 NV-1～NV-5 的版本；registry 记录了 `gitHead=ba532cc…`，与该 tag 同一提交。
>
> 更早的 `larness@0.6.2`（2026-12-03T05:34Z，tag `v0.6.2` → `236c4f1`）是 136 的「停止后进程退出」修复版，**第一次带 `gitHead` 的发布**：registry 记录的 `gitHead` 与 `v0.6.2` 指向同一提交，产物可直接追溯到提交，不需要再靠事后比对。
>
> 更早的 `larness@0.6.1`（2026-12-02T14:49Z，tag `v0.6.1` → `10d023b`）是 133 / 134 / 135 三个切片的补丁版，也是 0.6.0 的严格超集。该版本由维护者从仓库根目录的**预打 tarball** 发布（`_from: file:larness-0.6.1.tgz`），因此 registry 上没有 `gitHead`；事后把已发布产物与该 tag 的全新打包逐文件比对（880 文件、每个文件 sha256 全等），内容确认等于 `v0.6.1`，但追溯仍只能靠这次比对，详见第 11 节。
>
> 更早的 `0.6.0` 由另一台 Windows 机器从**非 git 目录**（`E:\others\Larness`）打包发布，仓库里没有对应的版本 bump 提交；按 tarball 逐文件核对，其内容等于 `main@23d6a09`（132）加版本号，没有本仓库缺失的改动（取证见第 11 节）。`v0.6.0` tag 事后补打在 `23d6a09`，与该 tarball 对应，不代表一次版本 bump 提交。
>
> 所以 `0.6.0` / `0.6.1` 都没有 `gitHead`：两个版本的可追溯性都是靠逐文件比对补回来的，不是 registry 给的；`0.6.2` 起恢复由 registry 记录 `gitHead`。相关：[安装指南](../guides/install.md)、[已知限制](../known-limitations.md)、[安全复核](../security/review.md)。
>
> 版本号唯一以 registry 为准：`0.10.3` 已发布；下一版本至少 `0.10.4`，不要复用已发布版本号。
> 发布记录与 0.2.1 复盘见第 11、12 节；发布前先读第 4 节的 2FA / staged publish 流程。

## 1. 发布前

- [ ] 确认变更已合入、工作树干净（`git status`）。
- [ ] **先查 registry 再定版本号**：

  ```bash
  npm view larness version dist-tags
  git tag --list 'v*' --sort=-v:refname | head
  ```

  - 以 registry 为准；**git tag 存在不代表已发布**（`v0.1.1` 就只有 tag、没有发布）。
  - 目标版本必须是 registry 上不存在的新版本；默认应大于 `latest`，若维护旧版本线需在发布记录中说明。
  - 不要为了“对齐 tag”而复用一个未发布的旧版本号；直接前进一个新版本。
- [ ] 更新版本号（`package.json`，semver；已发布版本不可重复）。
- [ ] **只在 git 工作树里发布**：发布目录必须带本仓库 `.git`（`git rev-parse HEAD` 可用），提交已推送。
  `gitHead` 不在 tarball 内，而是 npm **发布时**读取发布目录的 `.git/HEAD` 写进 registry 元数据（`@npmcli/package-json` 的 `gitHead` 步骤）。
  因此从拷贝目录发布、或直接发布一个预先打好的 `*.tgz` 都不会有该字段，事后无法确认产物对应哪个提交（0.6.0、0.6.1 都是这样，见第 11 节）。
  正确做法：在仓库根目录执行 `npm stage publish --access public`，发布后核对 `npm view larness@<version> gitHead` 等于 `git rev-parse HEAD`。
- [ ] 更新 README / 安装文档 / 已知限制中受影响的版本或平台说明。
- [ ] 确认 `publishConfig.registry=https://registry.npmjs.org`、`license: MIT`、`files` 白名单。
- [ ] 确认 Node / npm 可用且在支持矩阵内：

  ```bash
  node -v   # 22.22+（22.x）/ 24+
  npm -v    # 11.5+；staged publish 依赖 npm stage
  ```

  使用官方 Node 发行包。不要用 Electron / 桌面端内置的 node：其签名和 ABI
  会让 `better-sqlite3`、`node-pty`、`rolldown` 等原生模块加载失败。
  本机 0.3.0 发布使用 Node 24.22.2 + npm 11.19.1。

## 2. 构建与检查

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm build
node scripts/platform-smoke.mjs
node scripts/verify-npm-pack.mjs
```

要求：

- `pnpm check` 通过（macOS Apple Silicon、Windows 与 Ubuntu 24.04 已实机）。
- `pnpm build` 通过；macOS 如遇 Vite 内存不足，可用
  `NODE_OPTIONS=--max-old-space-size=6144 pnpm build`。
- `platform-smoke` 检查 better-sqlite3、node-pty、文件系统。
- `verify-npm-pack` 检查 tarball 文件白名单与大小。

`pnpm check` 包含真实子进程 / PTY 用例。必须在能创建进程和 PTY 的环境运行；
受限沙箱下出现 `spawn EPERM` / `posix_spawnp failed` 时，应换到正常终端重跑，
不能把“环境失败”当成通过，也不能通过跳过测试来发布。

## 3. 包内容与安装冒烟

```bash
node scripts/verify-npm-pack.mjs --install
npm pack --dry-run
```

- tarball 必须包含 `app.js`、`apps/server/dist`、`apps/server/drizzle`、`apps/server/package.json`、`apps/web/dist`、`README.md`、`LICENSE`、`docs/guides/install.md`。
- 不包含源码、测试、`test-results`、数据目录、日志、`.env`、密钥。
- 临时 prefix 安装后 `larness --version` 必须等于目标版本。
- 临时 prefix 安装后必须用空 `LARNESS_DATA_DIR` 实际启动 server，确认 `/api/health` 返回 200；只检查版本号无法发现缺失的运行时依赖（0.4.0 即因此漏检）。

## 4. 发布（npm 2FA / staged publish）

npm 账号启用了 2FA，发布需要 proof-of-presence。推荐使用 staged publish：
先把 tarball 上传到 stage，确认状态，再用一次性验证码批准。直接
`npm publish` 也可以，但失败时更难判断版本是否已被占用。

### 4.1 登录与身份

```bash
npm login --auth-type=web   # 如未登录；在浏览器完成
npm whoami                  # 必须输出 bulv
```

Token 只保存在 `~/.npmrc`，不要写入仓库、日志、事件或对话。

### 4.2 推荐流程：stage → approve

```bash
npm stage publish --access public   # 在仓库根目录执行，不带 tarball 参数
npm stage list
npm stage view <stage-id>
```

**不要**先 `npm pack` 再 `npm stage publish ./larness-<version>.tgz`：从 tarball 发布时
npm 没有 `.git` 可读，registry 上的版本会缺失 `gitHead`（0.6.0 与 0.6.1 都是这样，
后者改成了事后逐文件比对才能确认产物对应哪个提交）。
发布后立刻 `npm view larness@<version> gitHead`：为空就说明走错了路径，要在发布记录里
写明，并考虑补一次比对。
需要 tarball 做安装冒烟时用 `scripts/verify-npm-pack.mjs --install`，正式发布仍从目录执行。

`npm stage publish` 会输出 stage id，并把版本上传到 npm 的 staged 区。
等待 npm 自动审核（本次 0.3.0 约 5 分钟）：

```bash
npm stage approve <stage-id> --otp=<6位码>
```

- 有 TOTP / 验证器时优先 `--otp=<6位码>`，最稳定。
- 没有 TOTP 时省略 `--otp`，按提示在浏览器授权；该授权链接很短命，
  页面出现后必须立即确认，否则会变成 `Invalid or Expired Token`。
- `E409 ... automated review hasn't finished`：不是发布失败。等 3–5 分钟
  （实际可能更久）后用**同一个 stage id** 重试；不要重新 stage，也不要因此换版本。
- 批准后立即验证 registry：

  ```bash
  npm view larness version dist-tags
  npm view larness@<version> gitHead   # 必须等于发布提交（即 git rev-parse HEAD）
  ```

  此时 `npm stage view <stage-id>` 可能返回 404：通常表示 stage 已被批准
  并转成正式版本，stage 记录不再存在；以 registry 查询为准，不要重复发布。

### 4.3 直接 publish（仅在确认没有 staged 占用时）

```bash
npm publish --access public --otp=<6位码>
```

- 没有 `--otp` 时，2FA 网页授权链接会过期；不要在拿不到验证码时反复重试同一版本。
- 出现 `EOTP` 后先停，检查 registry 和 staged 状态：

  ```bash
  npm view larness version dist-tags
  npm stage list
  ```

- 如果目标版本已被占用或已进入 staged 区：**不要复用该版本号**。确认是
  自己的待处理 stage 才可 `npm stage reject <stage-id>`；否则直接 bump patch。
- `E404` 出现在 `PUT https://registry.npmjs.org/larness` 时，通常是 token
  无效或没有写权限，不代表包不存在；重新 `npm whoami` / `npm login`。

### 4.4 发布成功后的 tag

```bash
git tag -a v<version> -m "larness <version>"
git push origin main
git push origin v<version>
```

## 5. 发布后验证

```bash
npm view larness version dist-tags
npm view larness@<version> gitHead   # 必须等于发布时的 git rev-parse HEAD
npm install -g --prefix /tmp/larness-check larness@<version>
/tmp/larness-check/bin/larness --version
```

- `npm view` 必须是目标版本，`latest` 必须指向它。
- `gitHead` 为空说明不是从 git 工作树发布，产物与 tag 的对应关系不可验证，必须在发布记录中写明原因。
- 临时 prefix 安装后 `larness --version` 必须等于目标版本。
- 在 macOS Apple Silicon 上启动 TUI，验证项目/会话/终端/PM2。
- Windows 与 Ubuntu 24.04 已按 [已知限制](../known-limitations.md) 的矩阵实机验证；未验证项保持“未验证”。

## 6. 升级与备份

按 [ADR-055](../adr/ADR-055-npm-update-security.md)，等待 Agent Turn、部署与数据库写入完成，通过 TUI 正常停止管理面，再手动安装。正式 PM2 服务继续运行。

```bash
npm install -g larness@latest
# 重启 larness；首次启动会在数据库迁移前自动备份到 <dataDir>/backups/
```

- 备份文件 `pre-upgrade-<from>-<to>-<timestamp>.db`，0600，保留最近 5 份。
- 备份失败时拒绝迁移；不要手动跳过。
- 更新检查只提示，不自动安装；TUI 退出不影响正式 PM2 服务。

## 7. 降级 / 回滚

安装旧版本前同样等待在途作业完成并正常退出 TUI。程序版本切换与数据库恢复分开执行。

```bash
npm install -g larness@<old-version>
```

- 如果数据库 schema 已升级到更高版本，旧程序会拒绝启动；先停止 Larness，保留当前数据库副本，再从升级前备份恢复。
- 恢复前确认备份完整；恢复后启动旧版本。
- 坏版本可先 `npm deprecate larness@<bad-version> "reason"`，再发布补丁；不要删除已发布版本作为唯一回滚手段。

## 8. 失败处理

| 场景 | 处理 |
|---|---|
| `pnpm check` 失败 | 停止发布；修复或记录已知平台限制，不能用跳过测试发布 |
| `pnpm check` 出现 `spawn EPERM` / `posix_spawnp failed` | 换到能创建真实进程 / PTY 的终端重跑；不要把环境失败当通过 |
| `npm pack` 内容异常 | 修正 `files`，重建后重跑 `verify-npm-pack` |
| 临时安装失败 | 检查 Node / 原生依赖 / npm prefix；不要发布 |
| `E401` / `npm whoami` 失败 | token 无效；`npm login --auth-type=web` 后重试 |
| `E404` on `PUT` | 通常是 token 无写权限，不是包不存在；重新登录并确认账号 |
| `EOTP` | 需要 2FA；用 `--otp=<6位码>`，或立即完成网页授权 |
| `E409 Cannot publish over previously staged version` | 版本已被占用；不要复用，bump patch；先查 `npm view` / `npm stage list` |
| `E409 automated review hasn't finished` | 正常等待；数分钟后用同一 stage id 重试，不要重新 stage |
| `npm stage view` 批准后 404 | 通常已发布；用 `npm view larness version` 确认 |
| 网页授权 404 / `Invalid or Expired Token` | 链接过期；重新发起并立即确认，或改用 `--otp` |
| 发布后启动失败 | `npm deprecate` 坏版本，发布补丁；必要时指导降级 + 备份恢复 |
| 数据库迁移失败 | 使用升级前备份恢复；保留日志与备份路径 |

## 9. 平台验证矩阵

| 平台 | 必做 |
|---|---|
| macOS Apple Silicon | check / build / platform-smoke / pack 安装 / TUI / 终端 / PM2 |
| Ubuntu 24.04 x64 | 同上；`build-essential` / `python3` / `lsof`；2026-12-06 已实机 |
| Windows 10 / 11 x64 | 同上；Windows 11 与 Windows 10 均已实机验证（Windows 10 用户确认 2026-11-18） |

## 10. 禁止

- 不把未验证平台写成“支持”。
- 不跳过 `pnpm check` 直接发布。
- 不在仓库写入 npm token、私钥或发布凭据。
- 不用 `npm unpublish` 作为常规回滚；优先 `deprecate` + 补丁 / 降级。

## 11. 发布记录

| 版本 | 日期 | 结果 |
|---|---|---|
| 0.1.0 | 2026-11-08 | 已发布 |
| 0.1.1 | 2026-11-10 | 仅有 git tag，未发布；不要复用 |
| 0.2.0 | — | 未发布；发布尝试在 npm 侧留下版本占用，改用 0.2.1 |
| 0.2.1 | 2026-11-12 | 已发布（staged publish → approve） |
| 0.3.0 | 2026-11-16 | 已发布（staged publish → approve） |
| 0.3.1 | 2026-11-25 | 已发布（registry 14:39Z）；本机 tarball 直接 publish，无 bump 提交、无 tag、无 `gitHead`，内容未复核；2 分钟后被 0.4.0 取代 |
| 0.4.0 | 2026-11-25 | 已发布；全局安装缺少文档解析运行时依赖，无法启动 |
| 0.4.1 | 2026-11-26 | 已发布（staged publish → approve；`latest`；tag `v0.4.1`） |
| 0.4.2 | 2026-11-26 | 已发布（`latest`；tag `v0.4.2`） |
| 0.5.0 | 2026-11-28 | 已发布（`latest`；tag `v0.5.0`；命令参数无效时的 Turn 崩溃见 0.5.1） |
| 0.5.1 | 2026-11-28 | 已发布（registry 13:45Z；`latest`；tag `v0.5.1`） |
| 0.6.0 | 2026-12-02 | 已发布（registry 08:54Z，`latest`）；另一台 Windows 机器从非 git 目录打包，无 bump 提交、无 tag、无 `gitHead`；逐文件核对等于 `main@23d6a09`（132），不含 133–135 |
| 0.6.1 | 2026-12-02 | 已发布（registry 14:49Z，`latest`；tag `v0.6.1` → `10d023b`）；从预打 tarball 直接 publish（无 stage 记录），**无 `gitHead`**；产物与该 tag 全新打包逐文件一致（880 文件 / 22.4 MB） |
| 0.6.2 | 2026-12-03 | 已发布（registry 05:34Z，`latest`；`gitHead=236c4f1` = tag `v0.6.2`）；含 136 停止后进程退出修复；检查见下方 0.6.2 记录 |
| 0.7.0 | 2026-12-05 | 已发布（registry 16:07Z，`latest`；tag `v0.7.0` → `ba532cc`，`gitHead=ba532cc`；staged publish → approve，stage id `7c0c0d0e…`）；含 137–146 与 NV-1～NV-5；检查见下方 0.7.0 记录 |
| 0.7.1 | 2026-12-06 | 已发布（registry 06:02Z，`latest`；tag `v0.7.1` → `a7083e4`，`gitHead=a7083e4`；staged publish → approve，stage id `4b8bc27f…`）；含 147 停止后残余进程强制结束；检查见下方 0.7.1 记录 |
| 0.7.2 | 2026-12-17 | 已发布（registry 14:03Z，`latest`；tag `v0.7.2` → `30fade8`，`gitHead=30fade8`；885 文件 / 22.4 MB，`dist.shasum=bd8d7bc1…`）；含 M5-F2/F3、NV-6、148–150；检查与发布记录见下方 0.7.2 记录（2026-12-19 补录） |
| 0.8.0 | 2026-12-19 | 已发布（registry 08:50Z，`latest`；tag `v0.8.0` → `3771f8c`，`gitHead=3771f8c`；staged publish → approve，stage id `61247424…`）；含 151 管理面两项配置、按域名注册与启停 Passkey、TUI 分离 Passkey 与登录会话管理；检查与发布记录见下方 0.8.0 记录 |
| 0.9.0 | 2026-12-19 | 已发布（registry 15:37Z，`latest`；tag `v0.9.0` → `a6b7e4f`，`gitHead=a6b7e4f`；staged publish → approve，stage id `0c0b0893…`）；含 152 管理面跨主机 HTTPS 反代与 A9 来源冲突修复；检查与发布记录见下方 0.9.0 记录 |
| 0.10.0 | 2026-12-25 | 已发布（registry 12:59Z，`latest`；tag `v0.10.0` → `a5a2636`，`gitHead=a5a2636`；staged publish → approve，stage id `5292476d…`）；含全站 Web 工作区重设计与 153–165 收口；检查与发布记录见下方 0.10.0 记录 |
| 0.10.1 | 2026-12-25 | 已发布（registry 13:22Z，`latest`；tag `v0.10.1` → `7e7fc16f`，`gitHead=7e7fc16f`；staged publish → approve，stage id `5ceef313…`）；含 166 已认证远程项目目录浏览；详情见下方记录 |
| 0.10.2 | 2026-12-25 | 已发布（registry 14:31Z，`latest`；tag `v0.10.2` → `fe28c21f`，`gitHead=fe28c21f`；staged publish → approve，stage id `5b064ec3…`）；含自动化 / 运维布局与滚动修复及移除运维本机 PM2 查询命令；详情见下方记录 |
| 0.10.3 | 2026-12-25 | 已发布（registry 15:14Z，`latest`；tag `v0.10.3` → `2a0f1100`，`gitHead=2a0f1100`；staged publish → approve，stage id `465c1412…`）；含 167 Web 字号规范收口（卡片、会话、工作区与资源区统一字号 token）；详情见下方记录 |

0.3.0：包含 0.2.1 之后的 67 个提交（文件树双击打开、右键新建、定位居中、Git 与模型连接等）。发布前 `pnpm check`（Web 249、Agent 59、Server 703、14 跳过）、`pnpm build`、`platform-smoke`、`verify-npm-pack --install` 通过；stage id `0a65fb43-3931-4359-9c47-489d11d7870e`，registry `latest=0.3.0`，临时全局安装后 `larness --version` 返回 `0.3.0`。

0.4.0（2026-11-25 已发布）：自 0.3.0 起 148 个提交，覆盖 Agent 内核与计划、项目记忆、联网搜索、附件导入与多视图、上下文前缀缓存与用量、Provider 重试、跨 Turn 工具结果回放、长任务续跑与关闭恢复，以及一批 UI/稳定性修复。发布前检查：registry `latest=0.3.0`（0.4.0 未被占用）；Node `24.22.2` / npm `11.19.1`；`pnpm check`（Web 320、Agent 63 + 1 跳过、Server 969 + 14 跳过）、`pnpm build`、`platform-smoke`、`verify-npm-pack --install`（867 文件，安装后 `larness 0.4.0`）通过；`npm pack --dry-run` 为 4.7 MB。**发布后确认全局安装无法启动**：根 `package.json` 未声明 `apps/server/package.json` 新增的文档解析依赖（`mammoth`、`exceljs`、`pdfjs-dist`、`jszip`、`fast-xml-parser`、`sanitize-html`、`tesseract.js`、`turndown`）；workspace 本地因 `apps/server/node_modules` 可解析，打包安装后在 `import "mammoth"` 即失败，TUI 又把真实错误显示为通用提示。

0.4.1（2026-11-26 已发布，registry 时间 01:45Z，`latest`，tag `v0.4.1` 指向 `7962fbd`）：根 `package.json` 补齐上述 8 个运行时依赖，修掉 0.4.0 全局安装无法启动的问题。发布前检查：`pnpm install` 更新锁文件；`pnpm check`（biome 793 文件、Web 322、Agent 63 + 1 跳过、Server 969 + 14 跳过）、`pnpm build`、`verify-npm-pack --install`（867 文件，`larness 0.4.1`）通过；重新 pack 后临时全局安装，用空数据目录实际启动 server，`schemaVersion 38`、`/api/health` 返回 200。**该版本不含生成态粘滞修复**：相关 web 改动是发布后 02:41Z 才落库的 `c17e254`，发布说明写早了。

0.4.2（2026-11-26 已发布，registry 时间 06:09Z，`latest`，tag `v0.4.2` 已推送）：只补 `c17e254`（`fix(web): ignore late deltas after terminal and retry backfill`）——已收到终态的 Turn 忽略迟到 `assistant.delta` / 旧 socket 帧，补拉失败最多重试两次并设 15 秒请求超时，避免界面重新显示 generating。发布前检查（Windows 11 x64，Node `24.19.0`、pnpm `10.34.9`）：`pnpm install --frozen-lockfile`；`pnpm check`（`VITEST_MAX_WORKERS=2`；Web 322 项、Agent 63 + 1 跳过、Server 186 文件 / 952 项 + 31 跳过，biome 与 typecheck 通过）；`pnpm build`；`scripts/platform-smoke.mjs`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack --install`（867 文件，`larness 0.4.2`）通过；重新 pack 后临时全局安装，用空数据目录实际启动 server，`schemaVersion 38`、`/api/health` 返回 200。

0.5.0（2026-11-28 已发布，registry 时间 12:25Z，`latest`，tag `v0.5.0` 已推送）：自 `v0.4.2` 起 44 个提交。用户可见变化：新增 `larness start` / `stop` / `restart` / `tui` / `status` / `logs` 生命周期命令，裸 `larness` 改为只打印帮助，`stop` 经 IPC 停止管理面且不影响 PM2 正式服务，退出控制面板不再停止服务；Agent 支持行号读取、精确编辑与整文件覆盖、项目外只读、上一 Turn 操作日志、单一模式常开计划与项目约定、验证命令复用审批、流式读取预取，搜索跳过常见构建目录；新会话继承最近一次审批策略；Web 手动停止按失败呈现、失败回合步骤保持折叠、项目会话列表分页与折叠重置。发布前检查（macOS Apple Silicon，Node `24.22.2` / npm `11.19.1` / pnpm `10.34.9`）：`pnpm install --frozen-lockfile`；`pnpm check` 退出码 0（biome 821 文件、Web 328、Agent 80 + 1 跳过、Server 193 文件 / 1071 + 15 跳过，typecheck 通过）；`pnpm build`；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack`（875 文件，4.5 MB）；`verify-npm-pack --install` 临时全局安装后 `larness 0.5.0`，安装包内 `node-pty` 可加载；重新 pack 后临时全局安装，用空数据目录执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `schemaVersion 38` 与 `db.ok`，`larness stop` 退出码 0。**已知问题**：模型给 `run_command` 传入 `cmd` 等无效参数时，`executeTool` 已正确返回 `VALIDATION_ERROR`，但 TurnRunner 的命令展示层随后又对原始参数执行 `CommandRequestSchema.parse`，抛出的 `ZodError` 被外层捕获成 `INTERNAL`，整个 Turn 失败；0.5.1 修复。

0.5.1（2026-11-28 已发布，registry 时间 13:45Z，`latest`，tag `v0.5.1`）：修复无效 `run_command` 参数击穿命令展示层的问题。`commandDisplay` 改为接收已解析的 `CommandRequest`，新增 `commandDisplayForArgs` 用 `safeParse` 兜底；命令结果展示只把带 `exitCode` / `output` 的数据当作命令输出，不再把 `VALIDATION_ERROR` 的 `{ issues }` 误判为命令结果。`run_command` 收到 `{ cmd: "echo ok" }` 时现在返回 `VALIDATION_ERROR` 并让模型重试，Turn 保持 `COMPLETED`，不再出现 `INTERNAL: [{...}]`。发布前检查（macOS Apple Silicon，Node `24.22.2` / npm `11.19.1` / pnpm `10.34.9`）：`pnpm check` 退出码 0（biome 821 文件、Web 328、Agent 80 + 1 跳过、Server 193 文件 / 1072 + 15 跳过）；`pnpm build`；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack`（875 文件，4.5 MB）；`verify-npm-pack --install` 临时全局安装后 `larness 0.5.1`、包内 `node-pty` 可加载；重新 pack 后空数据目录执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `version 0.5.1` / `schemaVersion 38`、`larness stop` 退出码 0。

0.6.0（2026-12-02 已发布，registry 时间 08:54Z，`latest`）：**本仓库没有对应的发布提交与 tag**。发布来自另一台 Windows 机器（Node `24.19.0` / npm `11.17.0`），registry 元数据 `_resolved` 为 `E:\others\Larness\larness-0.6.0.tgz`，且**没有 `gitHead`**，说明是在一个非 git 目录里打包发布的，事后无法用提交号定位源码。

取证方式与结论（2026-12-02，单点核对）：把 `larness@0.6.0` 的 tarball 解包，与本仓库 `main@5c9168c` 的构建产物逐文件比对 880 个文件——843 个字节完全一致；`apps/server/drizzle/*.sql`（9 个）与 `apps/web/dist/favicon.svg` 的差异**仅为 CRLF 换行**（`tr -d '\r'` 后无差异），即没有 schema 变化；`package.json` 除版本号外完全一致（依赖与 lockfile 相同）；`apps/web/dist/index.html` 仅资源哈希名不同。真实差异只有两类：`apps/server/dist/index.js` 多出 135 的 `modules/system/host.ts` 与路由（其余 43 行差异均为该模块引用与重编号），以及 web 产物哈希（`main-*` 差约 1.9 KB，monaco / editor 等分包仅差交叉引用的哈希名）。产物内特征串同样印证：0.6.0 的 web 包含 `git-graph` 与 `本机操作者`、不含 `server-host-name`，服务端包不含 `/api/system/host`。

结论：0.6.0 的内容等于 `main@23d6a09`（132）加版本号，**没有本仓库缺失的改动**，不需要、也无法找回那台机器上的“未推送提交”（它是拷贝目录，不是 git 克隆）。本记录仅按 registry 补登，未复核该版本的 `pnpm check` / 打包冒烟。后续版本不要复用 0.6.0，也不要再从非 git 目录发布。

0.6.1（2026-12-02 已发布，registry 时间 14:49Z，`latest`，tag `v0.6.1` → `10d023b`）：自 `0.6.0` 起 3 个切片的补丁版，相对 0.6.0 是**严格超集**（0.6.0 的内容等于 132，见上节取证），用户不会因此回退任何 0.6.0 的行为。用户可见变化：答复里的文件链接改为在应用内打开（只识别当前工作区根相对路径，外部链接与附件预览不变）；移除 Git 历史泳道图与展开行轨道，文件行缩进固定 24px；侧栏底部改为显示运行 Larness 的服务端主机名与平台/架构，删除写死的 `bulv`、`本机操作者` 和常亮在线点，新增已认证只读 `GET /api/system/host`。发布前检查（macOS Apple Silicon，Node `24.22.2` / npm `11.19.1` / pnpm `10.34.9`）：`pnpm install --frozen-lockfile`；`pnpm check` 退出码 0（biome 874 文件、Web 67 文件 / 458 项、Server 204 文件 / 1161 通过 / 15 跳过，typecheck 通过）；`pnpm build` 通过；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack`（880 文件）与 `npm pack --dry-run`（22.4 MB 解包 / 4.77 MB tarball）一致；`verify-npm-pack --install` 临时全局安装后 `larness 0.6.1`；重新 pack 后安装到临时 prefix，空数据目录执行 `larness start`（端口 3999）就绪、`/api/health` 返回 200、`status` 显示 `Larness 0.6.1` / `Database ok · schema 39`、`larness stop` 退出码 0 且端口不再响应。实际发布方式与事后核验：维护者从仓库根目录用预打 tarball 直接 publish（registry 显示 `_from: file:larness-0.6.1.tgz`、`_resolved: /Users/bulv/Desktop/Larness/larness-0.6.1.tgz`、`dist.shasum 66a551ea`、`npm stage list` 为空），所以该版本**没有 `gitHead`**——第 12 节第 8 条的流程没被采用。为确认产物对应源码，事后把 registry tarball 与 `10d023b`（`v0.6.1`）的全新 `npm pack` 各解包，880 个文件逐个比对 sha256：文件清单一致、哈希零差异（`dist.fileCount 880`、`unpackedSize 22,394,723`）。发布后另做安装冒烟：临时 prefix 安装 `larness@0.6.1` 后 `--version` 返回 `0.6.1`；空数据目录在端口 3999 执行 `start`，`/api/health` 返回 200，`status` 显示 `Larness 0.6.1` / `Database ok · schema 39` / `not initialized`，`stop` 退出码 0 且端口不再响应。发布用的 `larness-0.6.1.tgz` 仍留在仓库根目录（未跟踪，不要提交）。**下次必须从 git 工作树直接发布**，让 `gitHead` 由 registry 记录，而不是每次事后靠逐文件比对补追溯。未跑完整 auth E2E / `test:e2e:prod` / Demo E2E / Windows / Ubuntu。tag 之后落过 `a92e4f0` / `113cc5a`（发布取证）、`af20186`（另一台 Windows 机器推入的 3 处测试假设修复）、`6637022` / `a57953e`（文档）、`39dbbf1`（AGENTS.md 发布规则）与 `10d023b`（`gitHead` 说明）；这些提交只动文档与测试、不在 `files` 白名单内，`v0.6.1` 先重打到 `10d023b`（原 tag 指向 `5c9168c`，已作废），本次发布的 tarball 与该提交的全新打包逐文件一致，所以 tag、tip 与已发布产物三者对应。

0.6.2（2026-12-03 已发布，registry 时间 05:34Z，`latest`，tag `v0.6.2` → `236c4f1`）：136 停止后进程退出修复。管理面在优雅关闭（app close、资源、锁、日志 flush）完成后显式 `process.exit(0)`，不再因为第三方句柄 / worker 让进程无限存活；`larness stop` 等待记录 PID 真正退出后才报成功，锁已释放但进程仍存活时返回 1、输出 PID 且不发送信号，IPC 不可达语义不变。Windows 上后台进程 CWD 是安装包的 `apps/server`，旧进程存活会让 `npm install -g larness` 在重命名该目录时报 `EBUSY`；本修复避免再次出现。发布前检查（Windows 11 x64，Node `24.19.0` / npm `11.17.0` / pnpm `10.34.9`；registry 查询 `latest=0.6.1`，`0.6.2` 未被占用）：`pnpm install --frozen-lockfile`；`pnpm check` 通过（biome 无违规；web 67 文件 / 458 项；agent 8 文件 / 80 通过 + 1 跳过；server 202 文件 / 1147 通过 + 33 跳过；首轮 2 项既有命令时序用例在并发下失败，单文件复跑 18/18 与 12/12 通过，二次全量全绿）；`pnpm build` 通过；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack --install` 打包 880 文件、临时全局安装后 `larness 0.6.2`（npm 11.17 提示 `node-pty` / `tesseract.js` 安装脚本未在 allow-scripts 中，仅做 `--version` 校验）；仓库内 Windows `node app.js start` → `node app.js stop` 实测 PID 退出、锁删除。未跑完整 auth E2E / `test:e2e:prod` / Demo E2E / Ubuntu；未用临时安装产物实际启动 server（0.6.1 已做同路径启动冒烟，本次依赖与打包白名单未变）。实际发布由维护者从仓库根目录执行，registry 记录了 `gitHead=236c4f1…`，与 tag `v0.6.2` 为同一提交——第一次不需要事后逐文件比对就能追溯产物。

0.7.0（2026-12-05 已发布，registry 时间 16:07Z，`latest`，tag `v0.7.0` → `ba532cc`；staged publish → approve，stage id `7c0c0d0e-4953-4584-910a-2d095a9c2799`）：自 `v0.6.2` 起 17 个提交，含 137–146 与 NV-1～NV-5。用户可见变化：文件树支持拖拽移动文件与目录（4px 阈值、悬停展开、边缘自动滚动、落点染色与拖影、`role=status` 播报，仍走既有 `move` / `moveDirectory` 的版本校验、共同根锁、审计与事件）；文件树新增「显示默认忽略项」漏斗切换，只影响 Web 枚举，Agent 工具、快速打开、监听快照与受保护运行数据过滤不变；会话右侧新增消息导航条（每轮一条刻度、按高度合并超长列表、键盘可达，并按滚动条槽让位）；底栏传输与 Git 工具栏改为进度环卡片；文件树与 Git 历史行 hover / 选中统一为侧栏样式；侧栏拖手命中带收到 5px、会话边缘渐隐停在滚动条槽左侧；执行过程展开限高 `min(50dvh,420px)` 内部滚动，四类终态都不在折叠态露出失败工具行；Passkey 注册名按实例区分（`operator@<主机名 slug>-<短码>`，`user.id` 不变），登录每次重新获取 challenge。发布前检查（macOS Apple Silicon，Node `24.22.2` / npm `11.19.1` / pnpm `10.34.9`；registry `latest=0.6.2`，`0.7.0` 未被占用）：`pnpm install --frozen-lockfile`；`pnpm check` 退出码 0（biome 885 文件；Web 69 文件 / 513 项；Agent 8 文件 / 80 + 1 跳过；Server 206 文件 / 1176 + 15 跳过，typecheck 通过；首轮全绿，第二轮 `m2-poc` native watcher 用例超时——既有脆用例，单文件 4/4 通过，第三轮全量全绿）；`pnpm build` 通过（`NODE_OPTIONS=--max-old-space-size=6144`）；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack --install` 打包 880 文件、临时全局安装后 `larness 0.7.0`；另用该 tarball 安装到临时 prefix，空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `Larness 0.7.0` / `Database ok · schema 39` / `not initialized` / `IPC ok`，`larness stop` 退出码 0 且端口不再响应。未跑完整 auth E2E / `test:e2e:prod` / Demo E2E / Windows / Ubuntu。实际发布：维护者从仓库根目录执行 `npm stage publish --access public`（未带 tarball 参数，tag `latest`、public access），stage id `7c0c0d0e-4953-4584-910a-2d095a9c2799`，随后 approve；registry 元数据 `gitHead=ba532ccd2750ea0a2ecbe32c696d76554190b065`，与 `v0.7.0` / 发布时 `HEAD` 为同一提交，且无 `_from` 字段。产物比对：在工作树 `ba532cc` 上重新执行 `npm pack --dry-run`，得到 `shasum 1e2083b559da3e6fc8ef1bbf5eddbfb1832de9ee`、`integrity sha512-E7atnIbAg9qAEbUwG/liss/3JaKKk2y8/ygLI0Lm+7BywCBay8nqg9RjTRb7ModwGqZdgORtX6XV5KLLWPHW6g==`、880 文件、tarball 4,779,955 字节、解包 22,417,531 字节；与 registry 的 `dist.shasum` / `dist.integrity` / `dist.fileCount` / `dist.unpackedSize` 逐项相同，也与预发布冒烟所用 tarball 相同。发布后安装冒烟：`npm install -g --prefix /tmp/larness-post-070 larness@0.7.0` 后 `larness --version` 返回 `0.7.0`；空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start`，`/api/health` 返回 200，`status` 显示 `Mode background (packaged)` / `Database ok · schema 39 · not initialized` / `IPC ok · 1 client(s)`，`larness stop` 退出码 0 且端口不再响应。tag、`HEAD`、`gitHead` 与已发布产物四者对应，无需事后重打 tag。

0.7.1（2026-12-06 已发布，registry 时间 06:02Z，`latest`，tag `v0.7.1` → `a7083e4`；staged publish → approve，stage id `4b8bc27f-863a-434b-9402-fa220a4ae9a8`）：147 停止后残余进程强制结束。`larness stop` 在 IPC 确认 `server.shutdown` 且实例锁释放后，给记录 PID 2 秒宽限；仍未退出则对该 PID 执行 `SIGKILL`（Windows 映射为 TerminateProcess），最多再等 3 秒确认；成功仍退出 0 并在 stderr 记录强制收尾，强制失败退出 1。IPC 不可达或锁未释放时仍不发送信号。新增 ADR-081、lingering-daemon 集成用例（真实响应 shutdown、释放锁但继续存活，stop 后 PID 消失且 Windows 临时服务根目录可重命名）。发布前检查（Windows 11 x64，Node `24.19.0` / npm `11.17.0` / pnpm `10.34.9`；registry `latest=0.7.0`，`0.7.1` 未被占用）：`pnpm install --frozen-lockfile`；`pnpm check` 通过（biome / typecheck 全包；web 69 文件 / 513 项；agent 8 文件 / 80 通过 + 1 跳过；server 203 文件 / 1160 通过 / 34 跳过）；`pnpm build` 通过；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack --install` 打包 880 文件、临时全局安装后 `larness 0.7.1`；`lifecycle.test.ts` 13/13；仓库内 Windows `node app.js start` → `node app.js stop` 正常路径复核。未跑完整 auth E2E / `test:e2e:prod` / Demo E2E / Ubuntu。实际发布：维护者从仓库根目录执行 `npm stage publish --access public`，stage id `4b8bc27f-863a-434b-9402-fa220a4ae9a8`，随后 approve；registry 元数据 `gitHead=a7083e478f531e941dbe6f66aead64094941b8d6`，与 `v0.7.1` / 发布时 `HEAD` 为同一提交，且无 `_from` 字段。产物比对：在工作树 `a7083e4` 上执行 `npm pack --dry-run --json`，得到 `shasum 7383ca924a34129d9427fd71faaf698ba9fa3316`、`integrity sha512-/JUfGelwPfsY/ewtj3Pu2diZuVtFVGqxoElM21Bwd/JcSKF1QA86HxdZ6BbjBfJDgLMUXs2uLSihBpyQuuNqiA==`、880 文件、tarball 4,780,182 字节、解包 22,418,582 字节；与 registry 的 `dist.shasum` / `dist.integrity` / `dist.fileCount` / `dist.unpackedSize` 逐项相同。本条记录在 tag 之后补录，因此本地 `main` tip 会比 `v0.7.1` 多这一个文档提交；registry 的 `gitHead` 仍指向 `a7083e4`。远端 `main` / tag 是否推送以维护者执行情况为准。

0.7.2（2026-12-17 已发布，registry 时间 14:03Z，`latest`，tag `v0.7.2` → `30fade8`，`gitHead=30fade82bfc9f2d08993d1b9a655da3b16ae490f`）：自 `v0.7.1` 起 12 个提交，含 M5-F2/F3、NV-6 与 148–150。用户可见变化：Ubuntu 24.04 x64 标为已验证支持（Linux 安装需 `build-essential` / `python3` / `lsof`，根 devDependencies 声明 `node-gyp` 使 `pnpm install` 不依赖全局安装；管理面收到第二个 `SIGTERM` 时保持优雅关闭直到锁释放）；会话右侧消息导航条刻度对比度下调一档；整个会话面板支持拖入文件并显示淡蒙版卡片遮罩，文件经内存队列交给 Composer 复用校验 / 上传 / 转写；会话成果与工具卡文件入口改用 Material 类型图标，与附件标签一致；新增 `larness pm2 list/stop/restart/logs/monit`，管理面停止后仍可按当前数据目录和系统账户管理本实例 PM2 应用（含 `all`，审计与锁结算同步更新）。发布前检查（macOS Apple Silicon，Node `24.22.2` / npm `11.19.1` / pnpm `10.34.9`；registry `latest=0.7.1`，`0.7.2` 未被占用）：`pnpm install --frozen-lockfile`；`pnpm check` 退出码 0（biome 892 文件；Web 70 文件 / 522 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 207 文件 / 1194 通过 / 15 跳过，typecheck 通过）；`pnpm build` 通过（`NODE_OPTIONS=--max-old-space-size=6144`）；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack --install` 打包 885 文件、临时全局安装后 `larness 0.7.2`；另用该 tarball 安装到临时 prefix，空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `Larness 0.7.2` / `Mode background (packaged)` / `Database ok · schema 39 · not initialized` / `IPC ok`，`larness stop` 退出码 0 且端口不再响应。未跑完整 auth E2E / `test:e2e:prod` / Demo E2E / Windows；本次验证仅 macOS Apple Silicon。实际发布记录此前未回填；registry 记录 `gitHead` 与 `v0.7.2` 同一提交、无 `_from` 字段，产物 885 文件 / 解包 22,432,764 字节，`dist.shasum bd8d7bc17d0b8ceb5de8284dac9dfe92828df6c9`、`dist.integrity sha512-A2oxYcH/aaIsmqBfSJ0RU5lLpqDi9lRuc73eMolCax5LocXwJm7h+rdoDBxPRUjhduLrsP51MrKyHbfiVpRXBA==`。本条记录于 2026-12-19 补录。

0.8.0（2026-12-19 已发布，registry 时间 08:50Z，`latest`，tag `v0.8.0` → `3771f8c`；staged publish → approve，stage id `61247424-520b-4e6c-b175-8c248c1d9fa7`）：自 `v0.7.2` 起 151 一个切片（27 个提交）。用户可见变化：管理面配置只保留 `host` / `port` 两项，旧键（`server.publicUrl`、`server.trustedProxies`、`auth`、`webauthn`）与 `LARNESS_PUBLIC_URL` 一次性报错并列出最小示例，不打印值、不改原文件；取消临时授权、私网 HTTP 业务访问与回环 IP 登录，只允许 localhost 与经本机 TUI 确认、手输一次性配对码并完成 Passkey 注册的外部 HTTPS 来源，每个来源独立登记、独立版本、可单独停用 / 重新启用（停用立即吊销该来源会话、在途申请与挑战并关闭 WS/HMR）；Web 统一注册 / 登录界面（空态主注册、已有凭据主登录 + 角落注册，桌面与窄屏可用）；Passkey 注册名包含域名、主机名与实例短码，按实例与 RP 区分登录与状态，登录提交时复核来源版本、启用状态与凭据归属；TUI 分离「Passkey 管理」与「登录会话管理」并新增「访问域名」页（长列表选择跟随、跨页统一短标记、撤销按实际有效会话计数、确认默认取消）；数据库迁移 `0040_management_access`、`0041_access_origins` 至 schema 41，保留旧凭据归属并吊销旧会话。发布前检查（macOS Apple Silicon，Node `24.22.2` / npm `11.19.1` / pnpm `10.34.9`；registry `latest=0.7.2`，`0.8.0` 未被占用）：合并 `task/151-access-config`；`pnpm install --frozen-lockfile`；`pnpm check` 退出码 0（biome 924 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 232 文件（227 通过 + 5 跳过）/ 1354 通过 + 15 跳过，typecheck 通过）；`pnpm build` 通过（`NODE_OPTIONS=--max-old-space-size=6144`）；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack --install` 打包 889 文件、临时全局安装后 `larness 0.8.0`；另用该 tarball 安装到临时 prefix（tarball 4.8 MB / 解包 22.9 MB，shasum `db18590c…`），空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `Larness 0.8.0` / `Mode background (packaged)` / `Database ok · schema 41 · not initialized` / `Origins none (unregistered)` / `IPC ok`，`larness stop` 退出码 0 且端口不再响应。151 独立验收（2026-12-19，macOS 范围）另通过 `test:smoke:init`、`test:smoke:unified`（10 项）、`test:tui:pty`（19 场景）、`test:e2e:auth`（23/23）、`test:e2e:prod`（首跑 22/23，完整复跑 23/23）；本轮未复跑 auth / prod E2E、Windows / Ubuntu、真实 iPhone 或跨物理设备。实际发布：维护者从仓库根目录执行 `npm stage publish --access public`，stage id `61247424-520b-4e6c-b175-8c248c1d9fa7`，随后 approve；registry 元数据 `gitHead=3771f8cf094217cd5dda779da5688182291a691a`，与 `v0.8.0` / 发布时 `HEAD` 为同一提交，且无 `_from` 字段。产物比对：在工作树 `3771f8c` 上执行 `npm pack --dry-run --json`，得到 `shasum db18590ca0457f97a02e3e8f4ee4613d7b4166bd`、`integrity sha512-Ag1Gtxd6Zr7bqa5HNz5tyHZGOHbCTFECh19Sv8p12wZ+rzK8ZiT0lBx6CoriUbtIyJQWtYjg30VZhDRWziYu6w==`、889 文件、tarball 4,828,610 字节、解包 22,894,242 字节；与 registry 的 `dist.shasum` / `dist.integrity` / `dist.fileCount` / `dist.unpackedSize` 逐项相同。发布后安装冒烟：`npm install -g --prefix <临时目录> larness@0.8.0` 后 `larness --version` 返回 `0.8.0`；空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `Larness 0.8.0` / `Mode background (packaged)` / `Database ok · schema 41 · not initialized` / `Origins none (unregistered)` / `IPC ok`，`larness stop` 退出码 0 且端口不再响应。本条记录在 tag 之后补录，因此本地 `main` tip 会比 `v0.8.0` 多这一个文档提交；registry 的 `gitHead` 仍指向 `3771f8c`。

0.9.0（2026-12-19 已发布，registry 时间 15:37Z，`latest`，tag `v0.9.0` → `a6b7e4f`；staged publish → approve，stage id `0c0b0893-423c-4622-9286-962a63e7571a`）：自 `v0.8.0` 起 152 一个切片，含 PRX-1～PRX-5（同机 / 跨主机 / 容器 HTTPS 反代统一入口判定与按实际 socket 对端共享限流、同机 / 异机反代显式冲突 Origin 403 与脱敏审计、真实非回环与 Caddy 容器验证、部署与排错文档）；无新增数据库迁移（schema 41）或配置键，0.8.0 数据、凭据、启用 / 停用来源与同机反代升级保持。用户可见变化：管理面只需 `server.host` / `server.port` 两项配置即可通过同机、跨主机或容器反代使用 HTTPS 域名；首次注册仍由 TUI 确认一次来源并手输一次性配对码；换代理地址不要求重新登记，多个域名独立启停与凭据管理保留；同机 / 异机反代对显式携带冲突 `Origin` 的 GET / HEAD / 导航返回 403 `ORIGIN_INVALID`，转发头与按地址限流以真实 socket 对端为准。发布前检查（macOS Apple Silicon，Node `24.22.2` / npm `11.19.1` / pnpm `10.34.9`；registry `latest=0.8.0`，`0.9.0` 未被占用）：合并 `task/152-reverse-proxy`；`pnpm install --frozen-lockfile`；`pnpm check` 退出码 0（biome 927 文件；Web 71 文件 / 527 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 234 文件（229 通过 + 5 跳过）/ 1383 通过 + 15 跳过，typecheck 通过）；`pnpm build` 通过；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack --install` 打包 889 文件、临时全局安装后 `larness 0.9.0`；另用该 tarball 安装到临时 prefix，空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `Larness 0.9.0` / `Mode background (packaged)` / `Database ok · schema 41 · not initialized` / `Origins none (unregistered)` / `IPC ok`，`larness stop` 退出码 0 且端口不再响应。152 独立复验（2026-12-19）已通过 A1～A12，含真实 Caddy A9 8 组对照、Linux 后端容器、两套 E2E 与门禁。实际发布：维护者从仓库根目录执行 `npm stage publish --access public`，stage id `0c0b0893-423c-4622-9286-962a63e7571a`，随后在浏览器完成 2FA 并 approve；registry 元数据 `gitHead=a6b7e4f5ac812e7a721dc0ffc18c6c80f2b4572d`，与 `v0.9.0` / 发布时 `HEAD` 为同一提交，且无 `_from` 字段。产物比对：在工作树 `a6b7e4f` 上执行 `npm pack --dry-run --json`，得到 `shasum a4cdfadaa5c348471189af4a22a1d8503ea728ba`、`integrity sha512-aFjS2X16cKq6NXDuwA8YC1UglUctXZqzqNLWiR9CkycTYasdoSfwnuRGIZC6uWaWZyBHbYV0qQaBA9BlZ28XJA==`、889 文件、tarball 4,829,661 字节、解包 22,897,586 字节；与 registry 的 `dist.shasum` / `dist.integrity` / `dist.fileCount` / `dist.unpackedSize` 逐项相同。发布后安装冒烟：`npm install -g --prefix <临时目录> larness@0.9.0` 后 `larness --version` 返回 `0.9.0`；空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `Larness 0.9.0` / `Mode background (packaged)` / `Database ok · schema 41 · not initialized` / `Origins none (unregistered)` / `IPC ok`，`larness stop` 退出码 0 且端口不再响应。本条记录在 tag 之后补录，因此本地 `main` tip 会比 `v0.9.0` 多这一个文档提交；registry 的 `gitHead` 仍指向 `a6b7e4f`。

0.10.0（2026-12-25 已发布，registry 时间 12:59Z，`latest`，tag `v0.10.0` → `a5a2636`，`gitHead=a5a26365781383d7c5991df5a8ca760939540a67`；staged publish → approve，stage id `5292476d-23b2-4eb9-9d97-2c77d284201d`）：自 `v0.9.0` 起 152 个提交，覆盖 Web 重做阶段 3–8 与 153–165 收口，无新增数据库迁移或配置键（schema 41）。用户可见变化：右侧资源工作区重做为文件 / Git / 终端 / 预览 / 服务工作区并支持折叠、调宽、全宽与移动端全屏页；新增设计系统与统一登录 / 设置 / 自动化 / 运维管理页面；对话消息流重设计（右对齐紧凑提问、Markdown 排版、代码块声明与复制、执行状态 / 计划 / 工具记录、长消息折叠）；Git 头部精简为分支 / 同步 / 更多菜单与更改 / 历史分段，更改页按已暂存 / 未暂存分组并固定提交栏，历史支持展开与提交 Diff，Diff 单目标分栏并移除窗口 Tab 条，切换分段收起当前 Diff；文件树与编辑器顶部文件标签、拖拽移动与传输、草稿冲突保存保留；终端、预览、服务列表与移动端资源页完成视觉与触控对齐；修复开发模式启动加载超时（163）与会话异常闪烁等问题。发布前检查（macOS Apple Silicon，Node `24.22.2` / npm `11.19.1` / pnpm `10.34.9`；registry `latest=0.9.0`，`0.10.0` 未被占用）：`pnpm install --frozen-lockfile`；首轮 `pnpm check` 中 server `test/resources/m2-poc.test.ts` native watcher 用例超时，单文件复跑 5/5 通过；二次全量 `pnpm check` 退出码 0（biome 1141 文件；Web 158 文件 / 1130 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 235 文件（230 通过 + 5 跳过）/ 1386 通过 + 15 跳过，typecheck 通过）；`pnpm build` 通过（`NODE_OPTIONS=--max-old-space-size=6144`）；`platform-smoke`（better-sqlite3 / node-pty / 文件系统 ok）；`verify-npm-pack` 与 `verify-npm-pack --install` 通过（bump 后复核安装版本为目标版本）。实际发布：维护者从仓库根目录执行 `npm stage publish --access public`，stage id `5292476d-23b2-4eb9-9d97-2c77d284201d`，随后在浏览器完成 2FA 并 approve；核对 registry `version=0.10.0`、`dist-tags.latest=0.10.0`、`gitHead=a5a26365781383d7c5991df5a8ca760939540a67`，与 `v0.10.0` / 发布提交 `a5a26365` 相同，且无 `_from` 字段。产物比对：在工作树 `a5a26365` 上执行 `npm pack --dry-run --json`，得到 `shasum 18d6b255450b7d1ce3b6aff2d88bc96d5192e3d6`、`integrity sha512-oHQpP0rSmd1kZnoY1ivAstIh6LgLbYUqMOHWkkJjqFtXn0uQq/KnXbIhb9ATkKnQFDaad0SyDjSbsU1ekJvgMA==`、889 文件、tarball 4,898,353 字节、解包 23,242,402 字节；与 registry 的 `dist.shasum` / `dist.integrity` / `dist.fileCount` / `dist.unpackedSize` 逐项相同。发布后安装冒烟：从 registry 临时安装 `larness@0.10.0` 后 `larness --version` 返回 `0.10.0`；空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start` 就绪、`/api/health` 返回 200、`status` 显示 `version 0.10.0` / `mode background` / `initialized false` / `Database ok · schema 41` / `IPC ok`，`larness stop` 退出码 0 且端口不再响应。本条记录在 tag 之后补录，因此本地 `main` tip 会比 `v0.10.0` 多这一个文档提交；registry 的 `gitHead` 仍指向 `a5a26365`。本轮未复跑完整 auth / prod E2E、Windows 与 Ubuntu 实机。

0.10.1（2026-12-25 已发布，registry 时间 13:22:34Z，`latest`，tag `v0.10.1` → `7e7fc16f`）：合并 `01b43ae8`（166 / ADR-086），同机与跨主机已启用 HTTPS 来源的有效 Passkey 会话可在添加项目界面浏览服务器目录，沿用操作系统权限、会话来源验证及撤销。无配置变更或数据库迁移（schema 41）。macOS arm64、Node 24.22.2 / npm 11.19.1 / pnpm 10.34.9；发布前 registry `latest=0.10.0`，0.10.1 未被占用，账户 `bulv`。`pnpm install --frozen-lockfile`、`NODE_OPTIONS=--max-old-space-size=6144 VITEST_MAX_WORKERS=3 pnpm check`（Web 1130、Agent 80 + 1 跳过、Server 1386 + 15 跳过）、`NODE_OPTIONS=--max-old-space-size=6144 pnpm build`、`platform-smoke`、`verify-npm-pack` 与 `verify-npm-pack --install`（889 文件）通过。临时全局安装 `larness --version` 为 0.10.1，空数据目录实际启动 `/api/health` 200、schema 41、`larness stop` 成功且端口停止响应。从已推送的 main tip `7e7fc16fab3ed92b813c6118560ee396ef12ab8b` 发布（版本号与准备记录分别提交）；stage id `5ceef313-55aa-4e67-9248-e817b57c0e47`，自动审核及网页 2FA 后 approve 成功。Registry `gitHead` 等于发布提交和已推送 tag，且无 `_from`。本地 `npm pack --dry-run --json` 与 registry 完全一致：shasum `cef07c0d67e7b3c3e640c223a1228d9de3231ab6`，integrity `sha512-+yNqrLKCwNcsx0K/BjGwHQYTA7NzbHt/MP0mzMk4ylhuEVvELJDytaRsd1pmr8ayF5WwRdxznplOH05g0BTKQg==`，889 文件、打包 4,898,355 字节、解包 23,242,375 字节。发布后由 registry 临时安装并验证 `--version`、空数据目录启动、health 200、schema 41、stop 及端口停止响应。发布后仅补录文档，tag 与 registry 保持追溯至发布提交。完整 Mock/Auth/Prod E2E、Linux 与 Windows 实机本轮未复跑。

0.10.1 发布记录补录后的工作树再次执行 `npm pack --dry-run --json`，shasum、integrity、文件数及解包大小仍与 registry 一致。

0.10.2（2026-12-25 已发布，registry 时间 14:31:32Z，`latest`，tag `v0.10.2` → `fe28c21f`，`gitHead=fe28c21f30d194a01505d9f36daf874ba81c3093`；staged publish → approve，stage id `5b064ec3-1bc3-421a-b69f-c3b59343fcbd`）：修复设置中自动化与运维页面为 flex 自适应布局，左侧列表与右侧内容 / 表单 / 日志在各自区域内部滚动，空态占位不再出现外层纵向滚动条；修复主工作区右侧服务面板空态的多余纵向滚动条；移除运维页面「本机 PM2 查询命令」及其辅助函数。无配置、API 或数据库迁移变化（schema 41）。macOS arm64、Node 24.22.2 / npm 11.19.1 / pnpm 10.34.9；发布前 registry `latest=0.10.1`，0.10.2 未被占用，账户 `bulv`。`pnpm install --frozen-lockfile`、`VITEST_MAX_WORKERS=3 pnpm check`（Web 158 文件 / 1131 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 230 文件 / 1386 通过 + 15 跳过）、`NODE_OPTIONS=--max-old-space-size=6144 pnpm build`、`platform-smoke`、`verify-npm-pack` 与 `verify-npm-pack --install`（889 文件）通过；临时安装 tarball 后 `larness --version` 为 0.10.2，空数据目录在端口 3999 启动 `/api/health` 200、schema 41、`larness stop` 成功且端口停止响应。定向 Auth E2E 16/16 通过（jobs、service-ops、ops-alignment、settings-navigation）；完整 Mock/Auth/Prod E2E、Linux 与 Windows 实机本轮未复跑。从已推送的 main tip `fe28c21f30d194a01505d9f36daf874ba81c3093` 发布（版本号与准备记录分别提交）；自动审核及网页 2FA 后 approve 成功。Registry `gitHead` 等于发布提交和已推送 tag，且无 `_from`。本地 `npm pack --dry-run --json` 与 registry 完全一致：shasum `67d5fb224319302f7af37f446acbc98c78387ea6`，integrity `sha512-osZxq2WKq8BJAPIOB5R3u3MQMTBew55fOTui9KD5gxm3T3LdCzh18v9fN9P3PtHLYJKOamMgm4QQKfe2fkLk3Q==`，889 文件、打包 4,898,495 字节、解包 23,244,278 字节。发布后由 registry 临时安装并验证 `--version` 为 0.10.2、空数据目录在端口 3999 执行 `larness start` 后 `/api/health` 返回 200、`Mode background (packaged)`、`Database ok · schema 41 · not initialized`、`Origins none (unregistered)`、`IPC ok`，`larness stop` 退出码 0 且端口停止响应。

0.10.3（2026-12-25 已发布，registry 时间 15:14:54Z，`latest`，tag `v0.10.3` → `2a0f1100`，`gitHead=2a0f1100c72b79ac68ca5923dee3baf41b85e62d`；staged publish → approve，stage id `465c1412-8d2c-4513-82cd-c83c4a437d4d`）：Web 字号规范收口（167）：补齐 card / panel-title / control / chat / new-chat 角色 token 与移动端 `list/body/input/caption/group-label` 覆盖；待回答问题与审批卡片标题 17.5→15/22、选项桌面 15→14/20（移动 15/22）、其他输入桌面 16→14/20（移动 16/22）、kicker/tab/状态/提示与审批辅助信息统一 caption（桌面 12 / 移动 13），已结算问答 / 工具 / 计划 / 结算卡片及工作区、资源区越级标题与字号统一绑定共享 token；`SessionUsageLine` 从 11px 改为 caption。无配置、API、数据库迁移变化（schema 41）。macOS arm64、Node 24.22.2 / npm 11.19.1 / pnpm 10.34.9；发布前 registry `latest=0.10.2`，0.10.3 未被占用，账户 `bulv`。`pnpm install --frozen-lockfile`、`VITEST_MAX_WORKERS=3 pnpm check`（首轮 FileTreePanel worker SIGABRT 既有环境抖动，隔离复跑 24/24 后整仓复跑：Web 159 文件 / 1135 项；Agent 8 文件 / 80 通过 + 1 跳过；Server 230 文件 / 1386 通过 + 15 跳过，biome/typecheck 通过）、`NODE_OPTIONS=--max-old-space-size=6144 pnpm build`、`platform-smoke`、`verify-npm-pack` 与 `verify-npm-pack --install`（889 文件）通过；另将 tarball 安装到临时 prefix，`--version` 返回 0.10.3，空 `LARNESS_DATA_DIR` 在端口 3999 执行 `larness start` 后 `/api/health` 返回 200、schema 41、`larness stop` 退出码 0 且端口停止响应。定向 Vitest（designTokens/typographyConstraints 10/10、Pending 19/19）、Mock E2E 56/57（唯一失败为既有 compact-scale 会话顶栏 44 vs 52 断言，165 已记录）、真实 Auth `phase3-corrective` P1-02 1/1 通过；完整 Auth/Prod E2E、Linux 与 Windows 实机本轮未复跑。从已推送的 main tip `2a0f1100c72b79ac68ca5923dee3baf41b85e62d` 发布（版本号与准备记录分别提交）；自动审核后由人类 2FA approve 成功。Registry `gitHead` 等于发布提交和已推送 tag，且无 `_from`。本地 `npm pack --dry-run --json` 与 registry 完全一致：shasum `27f82af8e181fa00076d749284605d4c410818a8`，integrity `sha512-gDU4Po258Qd4Jm1VEK1yM0+DEcKxlRAYMPzHdTgKF7WH+kg64FqxwG1m1OYhSQ7yYKRuPcB/QoG/lTYr6AJA+A==`，889 文件、打包 4,898,955 字节、解包 23,250,234 字节。发布后由 registry 临时安装并验证 `--version` 为 0.10.3、空数据目录在端口 3999 执行 `larness start` 后 `/api/health` 返回 200、`Mode background (packaged)`、`Database ok · schema 41 · not initialized`、`Origins none (unregistered)`、`IPC ok`，`larness stop` 退出码 0 且端口停止响应。本条记录在 tag 之后补录，因此本地 `main` tip 会比 `v0.10.3` 多这一个文档提交；registry 的 `gitHead` 仍指向 `2a0f1100`。

## 12. 已知坑（0.2.1 复盘）

1. **发布失败后不要复用版本号。** 0.2.0 在 2FA 未完成时被 npm 保留，
   再次 publish/stage 会报 `E409`；正确做法是查 `npm view` / `npm stage list`
   后直接 bump patch。文档旧版只写了 `npm publish`，这次已补上 staged 流程。
2. **2FA 网页链接短命。** 有验证器就用 `--otp`；没有就浏览器一弹出立即确认，
   不要先看文档或等任务输出。
3. **`E409 automated review hasn't finished` 不是失败。** 等审核完成后用
   同一 stage id 重试；不要重新 stage，也不要因此换版本。
4. **`npm stage view` 404 不等于 stage 丢了。** 批准后 stage 会转成正式版本，
   以 `npm view larness version dist-tags` 为准。
5. **批准后立刻验证。** 本次在 22:37 已发布，但继续等待后台任务输出，
   直到后来查 registry 才发现成功；以后 approve 后第一步就是 `npm view`。
6. **不要在 tag 之后继续提交发布准备。** `v0.6.1` 最初打在 `5c9168c`，之后又落了
   4 个提交（含 `af20186` 的测试修复），tag 落后 tip，才需要额外核对「打包内容是否
   一致」并重打 tag（最终指向 `10d023b`）。正确顺序：代码 / 测试 / 文档全部提交并推送 →
   `pnpm check` / `build` / pack 检查 → 最后一并 bump 版本号 + 打 tag + 发布，
   tag 之后不再提交。
7. **发布准备期间的临时修复也要有归属。** `af20186`（修 Windows 测试假设）直接落在
   `main`，没有切片号和 `tasks.md` 记录，事后只能靠提交信息追溯。这类修复应并入
   对应切片提交，或单开最小切片，和业务改动一样走「一提交一任务」。
8. **`gitHead` 只在发布时读取 `.git`，不写进 tarball。** 实测 `npm pack` 在干净的 git
   工作树里产物也没有 `gitHead`（`@npmcli/package-json` 的 `gitHead` 步骤由 publish
   触发）。所以「先 pack、再 `npm publish ./x.tgz`」会得到没有 `gitHead` 的版本，
   和 0.6.0 一样无法追溯；要得到 `gitHead` 必须从仓库根目录直接发布。
   **这条写好之后仍然踩了：** 0.6.1 就是 `npm publish ./larness-0.6.1.tgz` 发的，
   registry 上没有 `gitHead`，只能事后解包 880 个文件逐个比对 sha256 才确认它等于
   `v0.6.1`。publish 前先执行 `npm view larness@<version> gitHead`，发布后立刻再查一次，
   为空就说明又用了 tarball。
