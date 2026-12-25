---
id: 167-web-typography-constraints
title: Web 字号规范收口
milestone: 阶段 8 后续
status: done
depends_on: [162-web-typography, 165-web-message-stream]
created: 2026-12-25
updated: 2026-12-25
---

# Web 字号规范收口

## 1. 背景与问题

[161 全局尺寸标准](../161-web-ui-polish/spec.md#全局尺寸标准)和 [V3.2.1 字体层级](../../docs/prototypes/ui-redesign/v3.2.1/design-system.md#3-字体层级)已定义桌面/移动端角色字号，但会话工作区、资源区和待回答/待审批卡片仍保留原型阶段的局部像素值：待回答问题与审批卡片标题 17.5px、选项 15px、其他回答输入 16px（桌面），卡片辅助信息 12.5–13px；资源区次级标题与服务身份标题仍为 15/19px；置顶栏与抽屉的多处字号也未绑定共享 token。用户希望所有未受字体规范约束的地方统一收口。

## 2. 目标

- G-1：把会话卡片和会话/资源区可见字号收敛到共享角色 token 与 161 标准，不再单独发明尺寸。
- G-2：补齐共享 token 的移动端覆盖，使 CSS 直接引用 token 与 `ds-type-*` utility 有相同结果。
- G-3：待回答问题/审批/已结算问答卡片标题、选项、辅助信息和输入字号层级合理，标题不再比正文大两档。
- G-4：静态与浏览器断言覆盖，后续改动不能退回局部大字号。

## 3. 非目标

- NG-1：不改代码、Diff、日志、终端等等宽字号；不改认证、Markdown 文章标题、新聊天 hero 标题与 Mock 演示预览页的独立层级。
- NG-2：不改布局、交互、数据、接口、权限、事件、依赖或旧页面基线。
- NG-3：不改变移动端既有触控尺寸、输入防缩放与安全区。

## 4. 验收场景

### A1 待回答问题卡片

```gherkin
Given 桌面 1440×900 打开一个待回答问题
When 查看待回答问题卡片
Then 标题为 15px/22px，选项为 14px/20px，提示与状态为 12px/18px，卡片正文为 13px/20px，其他回答输入为 14px/20px
And 360×? 以下窄/移动端标题仍为 15px/22px，输入为 16px/22px，提示与状态为 13px/18px
```

### A2 待审批与已结算问答卡片

```gherkin
Given 桌面 1440×900 打开待审批卡片或已结算问答卡片
When 查看字号
Then 待审批标题为 15/22，命令为 12/19 等宽，事实为 13/20，辅助信息与详情为 12/18
And 已结算问答正文为 13/20，计数与状态为 12/18
```

### A3 资源区与工作区其他越级标题

```gherkin
Given 桌面资源区、移动顶栏或抽屉
When 查看目录/文件标题、传输标题、Diff 标题、服务身份标题与抽屉文本
Then 标题与文本落在共享 token 层级内，不再出现 15.5/16.5/17.5/19px 的孤立值
```

### A4 字体约束守卫

```gherkin
Given 修改了 v321 会话/资源样式或共享 token
When 运行 Vitest 与 Mock E2E
Then token 值、移动端覆盖与上述选择器的计算字号断言失败即暴露回归
```

## 5. 接口、依赖与边界

仅改 `apps/web/src/styles/design-tokens.css`、`workspace-v321.css`、`resource-v321.css`、`SessionUsageLine.tsx` 与测试/规格文档。无 REST/WS/IPC/配置/数据库变更；无新增依赖。
