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
- G-4：拖拽悬停在可落点的目录行上时**整行染色**并以 `FolderInput` 图标替换目标文件夹图标（见第 10 节）；落在文件行时该行加细 ring、其父目录整行染色；落点为根目录时改为面板虚线边。
- G-5：把指针悬停在**已折叠的目录行**上 500ms 自动展开该目录，便于继续拖入子目录；靠近面板上下边缘时自动滚动并按距离渐进加速（32px 触发区、最高 18px/帧），滚动期间持续重算落点。
- G-6：拖放提交复用现有文件动作：文件按内容版本、目录按条目版本；成功后迁移已打开 Tab 与内存草稿、重映射目录展开状态、失效目录与搜索缓存、定位到新位置；失败沿用 `fileError` 文案经顶部 Toast 提示。
- G-7：客户端先拦掉无意义或非法的落点，不发写请求：落点等于来源当前父目录、目录落入自身或其后代。
- G-8：右键「移动…」对话框行为与文案不变，与拖拽共用同一段移动实现，避免两条规则漂移。

## 3. 非目标

- NG-1：不做**同级自由排序**（显示顺序仍由服务端「目录优先 + 名称」决定）。
- NG-2：不做多选、批量拖动或框选拖动。
- NG-3：不改为 HTML5 原生 `drag image`；拖影是独立卡片（图标 + 名称），不复用行的缩进、占位与固定行高。不动真实行高与缩进。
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
  - `apps/web/src/features/files/dragTargets.ts`：纯函数落点判定（`checkDrop` 区分 `move` / `same` / `invalid`，`dropPath`），由组件与单测共用。
  - `apps/web/src/features/files/useFileDragMove.ts`：指针拖拽状态机（4px 阈值、拖影、落点 / 拒绝态、500ms 悬停展开、渐进边缘滚动、Esc 取消、点击抑制、live region 文本）。第二轮重做见第 10 节。
  - 行上新增 `data-entry-version`（目录版本）与 `data-drag-target` / `data-drag-hover`（拖拽展示态）；面板在根目录落点时带 `data-file-drop-root`；光标状态写在 `documentElement` 的 `data-file-drag`。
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
- 第二轮新增用例：拖影存在 / 文案 / 释放后清理、目标整行染色与 `FolderInput` 图标、文件行 ring + 父目录染色、空白区根提示、拒绝态 `no-drop` 与无请求；`checkDrop` 的 `same` / `invalid` / 前缀同名目录（`folder` 与 `folder-2`）区分。

## 9. 完成定义

- [x] G-1～G-8 与验收场景由自动化测试或明确的未覆盖说明交代；
- [x] `tasks.md`、`specs/README.md`、`ROADMAP.md`、`STATUS.md` 已更新；
- [x] `pnpm check` 退出码 0、`pnpm build` 通过；
- [x] 未跑项目（E2E、真实浏览器观感、Windows / Ubuntu）在验收记录中如实写明。

## 10. 拖拽手感重做（2026-12-04 第二轮）

> 用户反馈「拖动感受明显是有问题的」，要求参考网上的文件树拖拽实现重做一版。落点规则与后端动作不变，只重做反馈与手感。

### 10.1 参考与取舍

- [Atlassian pragmatic-drag-and-drop 树形指南](https://github.com/atlassian/pragmatic-drag-and-drop/blob/fca9d45a/packages/documentation/constellation/08-design-guidelines/index.mdx)：`combine` 用整行边框表示落点、折叠项悬停 500ms 自动展开（且拖拽结束后保持展开）、拖拽结束后被移动项必须可见。
- [react-arborist v4.0.1](https://www.usmartcloud.com/jameskerr/react-arborist/releases)：拖拽预览不能落后于指针，hover 最多每动画帧一次，只重渲染落点高亮的行。
- [文件树落点的一次真实实践（omnigent PR #9942）](https://github.com/omnigent-ai/omnigent/pull/9942)：用「整行染色 + 图标换成接收图标」表达取件夹（Finder 式），而不是发丝级 ring；折叠目录约 1s 弹簧展开；用 live region 播报落点。该实现同时删掉了浮动标签，但那是拖系统文件（已有原生拖影）的场景；本切片拖动的是应用内行，仍需自绘预览。
- [Drag/Drop 交互设计参考](https://github.com/aiocean/claude-plugins/blob/main/plugins/aio-design-system/skills/aio-uiux/references/08-interaction-design/07-drag-drop-gestures.md)：需要「跟随指针的半透明预览」「grab / grabbing 光标」「拒绝态」三种状态。

### 10.2 本切片新增的反馈

- G-9：拖动超过阈值后出现**跟随指针的拖影**（卡片只取行的图标 + 名称：不复用行缩进、`w-[11px]` 对齐占位与固定行高，避免卡片左侧出现空白；卡片化、半透明、带阴影），下方一行小字说明当前结果（`移动到 <目标>` / `已经在 <目标>` / `不能放在这里` / `松开取消`）；拖影 `pointer-events: none`，不参与命中。
- G-10：落点用**整行染色**（`bg-accent-soft` + inset ring）并以 `FolderInput` 图标替换目标文件夹图标；落在文件行时该行加细 ring、其父目录整行染色，使「文件行 = 父目录」可见。
- G-11：拒绝态（拖入自身或后代）用 danger ring + `no-drop` 光标；拖回当前父目录为中性态，不染色也不发请求。
- G-12：工作区根没有行可染色，改为在文件面板上画虚线强调边（`data-file-drop-root`）。
- G-13：整段手势共用 `grabbing` 光标（按钮自己的 `cursor: pointer` 不会盖掉），拖拽期间临时移除行 `title` 避免原生 tooltip 弹出。
- G-14：每帧用 `elementFromPoint` 重新判定落点，滚轮滚动、边缘自动滚动或弹簧展开导致列表在指针下移动时高亮不会错位；自动滚动按距边缘的距离渐进加速（32px 触发区，最高 18px/帧）。
- G-15：弹簧展开 500ms（原 600ms）；展开后保持展开（Finder / Atlassian 指南一致）。
- G-16：新增 `role="status"` live region 播报落点，读屏用户也能听到「移动到 …」。
- G-17：拖拽结束后 250ms 内的 click / dblclick 一并吞掉（不只是第一个 click），避免拖完立刻双击误开文件。
- G-18：触摸指针不启动移动拖拽，避免与列表滚动冲突（应用为桌面范围）。

### 10.3 非目标（本轮）

- 不改为 HTML5 `draggable` / 原生拖影：行是 `<button>`，Safari 对按钮发起原生拖拽不可靠，且现有组件测试基于 pointer 事件。
- 不做拖起时自动折叠来源子树（Atlassian 建议），因为取消拖拽后用户的展开状态已被改变；改为来源行与后代降透明度。
- 不做同级插入排序、多选拖动、跨项目拖动。
