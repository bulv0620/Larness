---
id: 135-server-host-label
title: 侧栏底部显示服务端主机身份
milestone: 发布后
status: done
depends_on: []
owners: [human]
created: 2026-12-02
updated: 2026-12-02
---

# 135 侧栏底部显示服务端主机身份

> 状态：`done`（2026-12-02）。用户按真实使用反馈提问「左下角显示的现在是固定的 bulv、头像、本机操作者吗」，确认这三项都是写死的静态标记后，要求改为显示运行 Larness 的服务端计算机名，并去掉「本机操作者」这行无意义文本。方案经人类确认：新增只读接口下发主机名与平台 / 架构，侧栏显示「美化后的主机名 + 平台 · 架构」，头像取主机名首字母并去掉写死的在线绿点。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

`ProjectSidebar` 底部身份块（`apps/web/src/components/layout/ProjectSidebar.tsx:737-760`）目前是纯静态 HTML：渐变头像固定字母 `B` 和常亮绿点、名称固定 `bulv`、副标题固定 `本机操作者`。它们不对应任何后端数据，因此在别人的机器上、局域网访问或 Demo 下都会显示错误身份；绿点还会被误读为「在线」状态。

规范上 `GET /api/auth/session` 只返回会话标识与设备 ID（`apps/web/src/lib/api.ts:58-67`），没有主机信息；`GET /api/system/metrics` 带 `HostMetrics`，但那是 CPU / 内存 / 磁盘采样，不含主机名，且每 4 秒轮询一次，不适合承载静态身份。

## 2. 目标

- G-1：新增已认证只读接口 `GET /api/system/host`，返回运行 Server 的机器的主机名、平台、架构；未认证一律 `401`。
- G-2：侧栏底部第一行显示该主机名的美化形式（去掉 `.local`，`-` / `_` 转空格），`title` 保留原始主机名；第二行显示 `macOS · arm64` 形式的平台与架构。
- G-3：头像改为主机名首字母，删除写死的在线绿点；删除固定文本 `bulv` 与 `本机操作者`。
- G-4：取不到主机信息（加载中、请求失败、未认证竞态）时显示中性占位 `Larness 主机`，不闪空白、不显示假架构、不阻塞侧栏其余交互。
- G-5：退出登录按钮与 Demo（Mock）行为不变；Demo 显示固定示例主机。
- G-6：无数据库 / 迁移 / WS / 配置 / 依赖变更；主机信息只在已认证响应中出现，不进 `/api/bootstrap`。

## 3. 非目标

- NG-1：不实现多机器、多实例或远程主机切换；仍遵循宪法第一条（单实例单工作空间）。
- NG-2：不显示操作者姓名、OS 账户名、设备名或会话可信度；本切片删除而不是替换「本机操作者」。
- NG-3：不改 `GET /api/system/metrics` 的字段与轮询频率。
- NG-4：不改侧栏底部以上任何区块、不改侧栏宽度 / 折叠 / 搜索行为。
- NG-5：不把主机名用于授权判断、审计详情或日志。

## 4. 用户故事

- 作为通过局域网或另一台设备打开 Larness 的用户，我希望左下角显示我正在操作的这台服务端机器，以便确认没有连错实例。
- 作为本机用户，我希望这块不再显示「本机操作者」这类固定且无信息量的文字，以便界面只说真话。

## 5. 验收场景

### A1 已认证用户看到真实主机身份

```gherkin
Given Server 运行在 hostname 为 "bulvs-MacBook-Pro.local" 的 macOS arm64 机器上
And 浏览器已通过配对获得会话
When 侧栏渲染完成
Then 左下角第一行显示 "bulvs MacBook Pro"，其 title 为 "bulvs-MacBook-Pro.local"
And 第二行显示 "macOS · arm64"
And 头像显示 "B"，且没有在线绿点
And 页面上不存在文本 "bulv" 或 "本机操作者"
```

### A2 未认证与失败降级

```gherkin
Given 请求 /api/system/host 返回 401 或网络错误
When 侧栏渲染完成
Then 左下角显示占位 "Larness 主机"，不显示平台行
And 头像显示 "L"，退出登录按钮等其余交互仍可用
```

### A3 主机名边界

```gherkin
Given 主机名为空、只含控制字符或超过 64 字符
When Server 组装 /api/system/host 响应
Then hostname 清洗为可显示文本，空值回退 "Larness"，最长 64 字符
And 平台不在 macos / windows / linux 时返回 "other"
```

### A4 权限

```gherkin
Given 没有会话 Cookie
When 请求 GET /api/system/host
Then 返回 401 UNAUTHENTICATED，且响应体不含主机名
```

## 6. 功能需求

| ID | 级别 | 需求 |
|---|---|---|
| R-1 | MUST | `GET /api/system/host` 返回 `{ hostname, platform, arch }`，已认证可读 |
| R-2 | MUST | 主机名清洗控制字符、压缩空白、trim、上限 64 字符，空值回退 `Larness` |
| R-3 | MUST | `platform` 归一为 `macos` / `windows` / `linux` / `other`；`arch` 为 `os.arch()` 原值 |
| R-4 | MUST | 侧栏删除固定 `bulv`、`本机操作者` 与常亮绿点 |
| R-5 | MUST | 显示名去掉结尾 `.local`，`-` / `_` 转空格；`title` 为原始主机名 |
| R-6 | MUST | 平台为 `other` 或缺失时只显示第一行 |
| R-7 | SHOULD | 加载 / 失败时显示 `Larness 主机` 占位，并在成功后替换，不引起布局跳动 |
| R-8 | MUST | Demo 模式显示固定示例主机（`larness-demo.local` / `macos` / `arm64`） |

## 7. 接口与契约变更

- REST：新增 `GET /api/system/host`（已认证，`cache-control: no-store` 由全局钩子保证）。
  ```json
  { "hostname": "bulvs-MacBook-Pro.local", "platform": "macos", "arch": "arm64" }
  ```
- WebSocket / IPC / 配置 / 事件 / 错误码：无变化。
- 同步更新 `docs/contracts/rest-api.md` 的 system 段与 `docs/architecture/security.md` 的主机信息返回范围说明。

## 8. 数据与迁移

无。主机信息在请求时从 `node:os` 读取，不落库、不缓存到磁盘。

## 9. 安全、权限与审计

- 身份与授权：`/api/system/*` 不在 `isPublicPath` 白名单（`apps/server/src/security/guard.ts:105-110`），未认证请求被 `security.guard` 拒绝为 `401 UNAUTHENTICATED`。
- 秘密处理：主机名常含人名（如 `Johns-MacBook-Pro`），只对已认证会话返回，不进 `/api/bootstrap`、不进日志、不进审计详情、不进 Agent 上下文。
- 审批级别：只读、无副作用，不触发审批。
- 审计事件：不新增审计动作（与 `/api/system/metrics` 一致）。
- 失败关闭：读主机名抛错时回退固定 `Larness`，不因为主机名不可读而使侧栏或接口失败。

## 10. 失败、边界与恢复

| 场景 | 行为 | 用户可见信息 |
|---|---|---|
| 未认证访问 | `401 UNAUTHENTICATED` | Web 端走既有未认证跳转 |
| `os.hostname()` 抛错 / 空串 | 回退 `Larness` | 显示 `Larness` |
| 主机名含控制字符 / 超长 | 清洗后截到 64 字符 | 显示清洗结果，`title` 同为清洗结果 |
| 平台为 `other` | 只显示第一行 | 无平台行 |
| 请求失败 / 加载中 | 占位 | `Larness 主机`，无平台行 |
| 主机名超过显示宽度 | 单行截断 | `…` 截断，`title` 显示原始值 |

## 11. 可观测性

- 日志：不记录主机名。
- 指标 / 状态：无新增。
- 诊断入口：`larness doctor` 与 `/api/system/*` 其余接口不变。

## 12. 测试计划

- 单元：`apps/server/test/system/host.test.ts` — 清洗 / 截断 / 回退 / 平台映射 / `arch` 注入。
- 集成：`apps/server/test/api/system.test.ts` 增补 — 未认证 401；已认证返回三字段、`hostname` 非空且 ≤64、`platform` 在枚举内、不含数据目录。
- 单元（Web）：`apps/web/src/lib/serverHost.test.ts` — 美化（`.local`、`-` / `_`）、首字母、平台标签、`other` 单行、截断、空值占位。
- 组件：`apps/web/src/components/layout/ProjectSidebar.test.tsx` 增补 — 渲染主机名 / 平台 / 首字母、无 `bulv` 与 `本机操作者`、无在线绿点、失败占位、超长截断加 `title`。
- 门禁：`pnpm check`、`pnpm build`；不改 auth E2E 断言（现有用例不断言这块文本）。

## 13. 开放问题

| 问题 | 默认 | 需要谁决策 |
|---|---|---|
| 是否允许用户给主机起别名 | 不做，显示真实主机名 | 产品（后续切片） |
| 是否在远程 / 局域网访问时额外标注「远程」 | 不做，只显示主机身份 | 产品（后续切片） |

## 14. 完成定义

- [x] 验收场景全部通过（A1–A4 由服务端 / Web 用例覆盖）；
- [x] 测试与检查通过；
- [x] 契约 / 文档 / STATUS 已更新；
- [x] 成功 / 失败 / 状态提示遵循 [统一消息反馈](../../docs/architecture/ui-feedback.md)，没有新增行内提示条；
- [ ] 人类评审通过（如需要）：侧栏观感与真实主机名显示待实机确认。
