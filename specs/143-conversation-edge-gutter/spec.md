---
id: 143-conversation-edge-gutter
title: 会话边缘渐隐避让滚动条
milestone: 发布后
status: done
depends_on: []
owners: [human]
created: 2026-12-05
updated: 2026-12-05
---

# 143 会话边缘渐隐避让滚动条

> 状态：`done`（2026-12-05）。142 验收期间发现：会话时间线上下两条边缘渐隐铺满整条宽度，把右侧滚动条的上下端一起模糊、压暗。本切片把渐隐右边界收到滚动条槽左侧，并把滚动条宽度收敛为一个共享变量。验收见 [tasks](tasks.md#验收记录)。

## 1. 背景与问题

时间线滚动容器带 `[scrollbar-gutter:stable]`，全局 `::-webkit-scrollbar` 固定 10px 宽，因此右侧始终有一条 10px 的滚动条槽。`.conversation-scroll-edge` 用 `inset-inline: 0` 铺满整行，包含这条槽；它自带 `backdrop-filter: blur(4px)`、渐变背景与 `mask-image`，滑块经过上下各 24px 的渐隐区时会被额外模糊、压暗，看起来像滑块缺了一段。

渐隐本身是 `pointer-events: none`，不影响点击与滚动，但视觉上把滑块和正文边缘混在一起。滚动条宽度此前只写在 `::-webkit-scrollbar` 规则里，别处无法复用；要让渐隐收进正文宽度，需要先把它变成一个可共享的值。

## 2. 目标

- G-1：`--scrollbar-size`（默认 10px）作为滚动条宽度的唯一来源，`::-webkit-scrollbar` 的宽 / 高引用它。
- G-2：`.conversation-scroll-edge` 的右边界停在滚动条槽左侧（`inset-inline: 0 var(--scrollbar-size)`），上下渐隐不再覆盖滑块；`pointer-events`、模糊、渐变、mask、层级与 24px 高度不变。
- G-3：正文宽度、滚动吸附、会话导航条、回到最新消息按钮与窄屏布局均不受影响。
- G-4：E2E 覆盖几何关系：时间线确有滚动条槽（`offsetWidth - clientWidth > 0`），上下渐隐的右边界 ≤ 时间线右边界 − 槽宽。
- G-5：纯 Web / CSS 改动，不新增 REST / WS / IPC / 数据库 / 配置 / 依赖，不改任何授权与数据。

## 3. 非目标

- NG-1：不改滚动条颜色、圆角、hover 观感，也不改文件树、终端、菜单等其它面板的滚动条。
- NG-2：不为 Firefox 的 `scrollbar-width` 做适配；按 Chromium / Electron 的 WebKit 滚动条验收。
- NG-3：不改边缘渐隐的渲染条件（始终渲染，由正文遮挡自然淡出）与导航条行为。
- NG-4：不做像素级视觉回归或截图比对。

## 4. 验收场景

```gherkin
Given 会话时间线出现纵向滚动条
Then 滚动条槽宽为 10px（--scrollbar-size）
And 上下两条边缘渐隐的右边界停在槽左侧，不覆盖滑块

Given 用户滚动到顶部或底部
Then 渐隐仍按原样模糊并淡出正文，滑块完整可见
And 渐隐不拦截任何指针事件

Given 视口宽度变化或时间线不再需要滚动
Then 槽宽与渐隐右边界按同一变量重算，布局不跳动
```

## 5. 接口与数据

- REST / WebSocket / IPC / 数据库 / 配置 / 事件：**无变更**。
- Web：
  - `apps/web/src/styles/global.css`：新增 `--scrollbar-size: 10px`；`::-webkit-scrollbar` 与 `.conversation-scroll-edge` 共用。
  - `e2e/new-chat.spec.ts`：新会话用例断言槽宽 > 0、渐隐右边界 ≤ 时间线右边界 − 槽宽。

## 6. 安全、权限与审计

- 纯样式与布局，不读取、不传输、不记录任何数据；不改变认证、项目授权、文件访问与 Agent 工具边界。
- 渐隐仍 `aria-hidden` 且 `pointer-events: none`，不新增可聚焦元素。

## 7. 失败与边界

| 情况 | 行为 |
|---|---|
| 时间线不需要滚动 | `scrollbar-gutter: stable` 仍保留槽；渐隐同样让位，正文宽度不变 |
| 系统偏好 overlay 滚动条 | 本应用自定义了 `::-webkit-scrollbar`，Chromium 按经典滚动条占槽；E2E 断言槽宽 > 0 兜底 |
| 未来调整滚动条宽度 | 只改 `--scrollbar-size`，滚动条与渐隐同时生效 |
| 其它滚动容器 | 规则只挂在 `.conversation-scroll-edge`，不影响其它面板 |

## 8. 测试计划

- E2E（`e2e/new-chat.spec.ts`，Mock + Chromium）：
  - 红：还原 CSS 后两项失败——渐隐右边界 `939 > 929`、`320 > 310`（槽宽 10px）；
  - 绿：恢复后 3/3，槽宽 > 0 且渐隐停在槽左侧。
- 门禁：改动文件 `biome check`、`pnpm check`、`pnpm build`。
- 未跑：完整 auth / `test:e2e:prod`、Windows / Ubuntu、像素级比对；观感由用户实机验收确认。

## 9. 完成定义

- [x] G-1～G-5 由 E2E 与代码覆盖；
- [x] `tasks.md`、`specs/README.md`、`ROADMAP.md`、`STATUS.md` 已更新；
- [x] `pnpm check` 退出码 0、`pnpm build` 通过；
- [x] 未跑项目在验收记录中如实写明。
