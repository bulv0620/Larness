---
id: 141-file-tree-drag-move
title: 文件树拖拽移动文件与目录
milestone: 发布后
status: done
depends_on: [076]
owners: [human]
created: 2026-12-04
updated: 2026-12-04
---

# 141 文件树拖拽移动文件与目录

> 状态：`done`（2026-12-04）。用户 2026-12-04 直接要求：右侧文件列表要能把**文件、文件夹拖到某个文件夹**里完成移动；并确认（1）落点规则采用「文件夹行 = 该文件夹、文件行 = 其父文件夹、树内空白 = 工作区根」，（2）本切片包含悬停自动展开与边缘自动滚动。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

文件树现在只能通过右键「移动…」打开目录选择器再逐层点进目标目录（[076](../076-file-explorer/spec.md#fr-3-新建重命名与移动)）。整理迁移文件时，目标文件夹通常就显示在树里，却要额外打开弹窗、重新从根目录逐层导航，操作次数与心智负担都远高于直接拖过去。

服务端的 `move` / `moveDirectory` 已经是完整动作：版本校验、幂等键、共同根锁、审计、事件、不确定结果对账、同卷 rename 全部具备（`docs/contracts/rest-api.md#fr-3-单项文件操作`、`#fr-14-目录重命名与移动`）。缺的只是 Web 端的一种触发方式。

## 2. 目标

- G-1：在文件树中按住文件或目录行并移动超过 4px 进入拖拽移动；拖拽期间该行显示为来源态，不触发选中、打开或展开切换。
- G-2：落点规则：
  - 指针在**目录行**上 → 移入该目录；
  - 指针在**文件行**上 → 移入该文件的父目录；
  - 指针在**文件树空白处**（树内、非工具栏）→ 移入工作区根；
  - 指针离开文件面板、按 Esc 或收到 `pointercancel` → 取消，不发请求。
- G-3：可拖拽的条目：普通文件行；目录行必须带 `entryVersion`（与右键菜单提供「移动」的条件一致）。一次只拖一个。
- G-4：拖拽悬停在可落点的目录行上时复用现有拖放环（`ring-accent/60`）提示落点；落点为根目录时无行可高亮。
- G-5：把指针悬停在**已折叠的目录行**上约 600ms 自动展开该目录，便于继续拖入子目录；靠近面板上下边缘时按固定速度自动滚动，滚动期间持续重算落点。
- G-6：拖放提交复用现有文件动作：文件按内容版本、目录按条目版本；成功后迁移已打开 Tab 与内存草稿、重映射目录展开状态、失效目录与搜索缓存、定位到新位置；失败沿用 `fileError` 文案经顶部 Toast 提示。
- G-7：客户端先拦掉无意义或非法的落点，不发写请求：落点等于来源当前父目录、目录落入自身或其后代。
- G-8：右键「移动…」对话框行为与文案不变，与拖拽共用同一段移动实现，避免两条规则漂移。

## 3. 非目标

- NG-1：不做**同级自由排序**（显示顺序仍由服务端「目录优先 + 名称」决定）。
- NG-2：不做多选、批量拖动或框选拖动。
- NG-3：不做拖拽预览浮层 / 自定义 drag image，不改行高与缩进。
- NG-4：不支持触屏长按拖动与向操作系统文件管理器拖出。
- NG-5：不改 REST 路径、请求 / 响应 schema、事件、数据库、配置与 Agent 工具。
- NG-6：不改 Demo / Mock 文件树；不改拖拽上传（`Files` 类型）与粘贴上传。
- NG-7：不做「拖到已打开文件 Tab 上」「拖到聊天框」等跨区域落点。

## 4. 验收场景

```gherkin
Given 根目录有 note.txt 与已折叠的 folder/
When 按住 note.txt 拖到 folder 行上并松开
Then 文件树显示落点环
And 调用文件动作 move：path=note.txt、destination=folder/note.txt
And 文件从根目录消失、出现在 folder 内，已打开的 note.txt Tab 跟随新路径

Given folder/ 已折叠且未加载子目录
When 按住 note.txt 在 folder 行上停留约 600ms
Then folder 自动展开并加载子目录
When 继续拖到子目录 sub 行上松开
Then 调用 move：destination=folder/sub/note.txt

Given 根目录有 note.txt 与 readme.md
When 把 note.txt 拖到 readme.md 行上松开
Then 落点为根目录（文件行代表其父目录）
And 调用 move：destination=note.txt

Given 根目录有 folder/ 与 sub/other/
When 把 folder 拖到 sub 行上松开
Then 调用 moveDirectory：path=folder、destination=sub/folder、expectedVersion=目录条目版本

Given 指针在文件树空白处且拖动了超过 4px
When 松开
Then 调用 move / moveDirectory，destination 为工作区根下的同名路径

Given 已选中 folder/ 且其处于折叠态
When 把 folder 拖回自身所在目录后松开
Then 不发写请求，也不切换 folder 的展开状态

Given 把 folder 拖到它自己的后代目录行上
Then 不显示落点环，松开也不发写请求

Given 拖拽过程中按 Esc（或指针移出文件面板后松开）
Then 取消拖拽，不发写请求，不改选中

Given 拖拽期间目标目录出现同名文件
When 松开
Then 顶部 Toast 提示名称已存在或路径已变化，原文件保留在原位置

Given 拖拽期间项目正在写入（RESOURCE_LOCKED）或来源版本已变化
Then 顶部 Toast 给出既有错误文案，目录重新加载，界面与磁盘一致

Given 一次移动正在进行（busy）
When 再次按住某行拖动
Then 不进入拖拽，也不发第二个写请求
```

## 5. 接口与数据

- REST / 共享 schema / 数据库 / 事件 / 配置：**无变更**。拖放只调用现有 `POST /api/files/actions`（`move` / `moveDirectory`）与现有 `GET /api/files`（读取文件内容版本）。
- Web 新增：
  - `apps/web/src/features/files/dragTargets.ts`：纯函数落点判定（`dropDestination` / `dropPath`），由组件与单测共用。
  - `apps/web/src/features/files/useFileDragMove.ts`：指针拖拽状态机（4px 阈值、悬停展开、边缘自动滚动、Esc 取消、点击抑制）。
  - 行上新增 `data-entry-version` 供拖拽读取目录版本；`Directory` 增加来源 / 落点两个展示属性。
- 契约文档：无接口变化，不新增契约条目；行为说明写在本规格与 [076](../076-file-explorer/spec.md) 的现状描述之外，不改 076 已验收文本。

## 6. 安全、权限与审计

- 认证 / Origin / CSRF / Idempotency-Key：沿用 `applyFileAction`，拖放不新增入口。
- 授权：落点仍由服务端 `authorizeFileTarget` + 目标父目录解析校验；客户端判定只是提前拦截，不代替授权。
- 受保护路径：Larness 运行数据目录、越界路径、符号链接与忽略规则命中的目标仍由服务端拒绝；客户端不复制第二套忽略名单。
- 版本与并发：文件用内容版本（草稿基准优先），目录用列表返回的 `entryVersion`；版本变化返回 `VERSION_CONFLICT`，不覆盖用户文件。
- 审计 / 事件：沿用 `file.action.prepared/completed` 与移动的原路径删除 + 新路径创建事件。
- 秘密：拖拽不读取文件正文以外的内容；错误文案不含路径原文与异常栈。

## 7. 失败与边界

| 情况 | 行为 |
|---|---|
| 落点等于来源当前父目录 | 不发请求，无落点环 |
| 目录拖入自身或后代 | 客户端拦下，不发请求 |
| 目标已存在同名条目 | 服务端 `CONFLICT` → Toast「名称已存在或路径已变化」 |
| 来源内容 / 目录条目已变化 | `VERSION_CONFLICT` → 既有文案 + 重置目录查询 |
| 目标是受保护目录或被忽略路径 | `FORBIDDEN` / `VALIDATION_ERROR` → 既有文案 |
| 项目写入锁被占用 | `RESOURCE_LOCKED` → 既有文案 |
| 文件正在保存或有未保存草稿占用目标路径 | 沿用移动对话框规则：提示后不提交 |
| 拖拽中目录被外部删除 | 松开后服务端返回 `NOT_FOUND` / `CONFLICT`，Toast 提示并刷新 |
| 拖拽中列表刷新导致来源行消失 | 拖拽状态以路径为准，提交时仍由服务端校验版本 |
| 拖到工具栏、面板外或浏览器窗口外 | 视为取消 |
| 拖拽时目录已展开 | 不发请求、不重复展开；保持原状 |

## 8. 测试计划

- 纯函数（`apps/web/src/features/files/dragTargets.test.ts`）：文件 / 目录来源 × 目录行 / 文件行 / 空白 / 同行 / 当前父目录 / 自身后代。
- 组件（`apps/web/src/components/sections/FileTreePanel.test.tsx`）：
  - 文件拖到目录行 → `move` 请求参数（dest、content version）与结果刷新；
  - 文件拖到文件行 → 落到其父目录；
  - 目录拖到目录行 → `moveDirectory` + `entryVersion`；
  - 拖回当前父目录 / 拖入自身后代 → 无写请求，源目录展开状态不变（点击被抑制）；
  - 悬停折叠目录 600ms → 自动展开并按新目标提交；
  - Esc 取消、指针在面板外松开 → 无请求；
  - 既有右键「移动…」用例保持通过（共用实现）。
- 门禁：改动文件 `biome check`、`@larness/web` typecheck、`pnpm check`、`pnpm build`。
- 说明：happy-dom 无布局几何，边缘自动滚动的真实滚动效果不在单测覆盖；该点由实现审阅与实机观感确认，验收记录中如实写明。

## 9. 完成定义

- [x] G-1～G-8 与验收场景由自动化测试或明确的未覆盖说明交代；
- [x] `tasks.md`、`specs/README.md`、`ROADMAP.md`、`STATUS.md` 已更新；
- [x] `pnpm check` 退出码 0、`pnpm build` 通过；
- [x] 未跑项目（E2E、真实浏览器观感、Windows / Ubuntu）在验收记录中如实写明。
