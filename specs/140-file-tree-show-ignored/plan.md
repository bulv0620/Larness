# 实施计划：文件树切换显示默认忽略项

> 对应 spec：`spec.md`。本文件只讲“怎么做”，不改变需求。

## 1. 技术方案

忽略判定集中在 `packages/resources/src/files/fileService.ts` 的 `isIgnoredFile`，目录列表由 `packages/resources/src/files/fileManager.ts` 的 `visibleEntry` 调用。**不新增第二套规则**，而是给 `listDirectory` 增加一个显式 `includeIgnored` 开关：为真时只跳过忽略判定，其余过滤（常规文件 / 目录、`exclude` 受保护目录、`resolveFilePath` 根内校验）保持不变。

- 共享层：`FileListQuerySchema` 增加 `showIgnored`（只接受 `"true"` / `"false"`，默认 `"false"`），转成布尔后交给服务层。
- 服务层：`getDirectory` 透传 `includeIgnored`；`findFiles`（快速打开）与 `watchSnapshot`（监听）**不**读取该开关。
- Web：`listDirectory(scope, path, cursor, showIgnored)`；`FileTreePanel` 的 `useInfiniteQuery` 查询键追加该标志，工具栏按钮通过 `navigationStore` 的持久化偏好切换。
- Agent 工具：`packages/agent` 不读也不传该参数，`list_files` / `search_code` 的模型 schema、描述与执行路径均不改。

## 2. 备选方案与取舍

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 目录列表显式 `showIgnored` 参数（本方案） | 一处开关、可审计、不影响 Agent 与搜索；关闭即恢复 | 新增一个查询参数与契约条目 | **采用** |
| 前端本地过滤 | 无后端改动 | 服务端根本不返回这些条目，无法实现 | 否决 |
| 修改 `DEFAULT_IGNORED` 全局放开 | 改动最小 | 会同时改变 Agent 扫描预算与搜索结果，违反用户「agent 工具不要改动」 | 否决 |
| 项目设置增加「显示忽略项」 | 可跨设备同步 | 需要 REST / 数据库 / 设置界面，且属项目配置而非视图偏好 | 否决（092 已列为后续切片） |

## 3. 目录与文件变更

```text
修改：
  packages/shared/src/files.ts                                  # FileListQuerySchema.showIgnored
  packages/resources/src/files/fileManager.ts                   # listDirectory includeIgnored + visibleEntry
  apps/server/src/modules/files/service.ts                      # getDirectory 透传
  apps/server/test/api/files.test.ts                            # showIgnored / 受保护目录 / 非法参数
  apps/server/test/resources/file-manager.test.ts               # listDirectory 单元
  apps/web/src/features/files/api.ts                            # 第 4 个参数
  apps/web/src/stores/navigationStore.ts                        # 持久化视图偏好
  apps/web/src/components/sections/FileTreePanel.tsx            # 工具栏按钮、查询键、选中清理
  apps/web/src/components/sections/FileTreePanel.test.tsx       # 组件回归
  docs/contracts/rest-api.md                                    # 目录列表参数
  docs/contracts/m2-resources.md                                # M2-1 目录默认段
  specs/README.md / specs/ROADMAP.md / STATUS.md                # 切片登记与收口
新增：
  specs/140-file-tree-show-ignored/spec.md
  specs/140-file-tree-show-ignored/plan.md
  specs/140-file-tree-show-ignored/tasks.md
```

## 4. 实施步骤

1. 先写失败测试：
   - `apps/server/test/resources/file-manager.test.ts`：`listDirectory` 默认排除、`includeIgnored` 返回；
   - `apps/server/test/api/files.test.ts`：`showIgnored=true` 返回默认名单与项目 `ignore` 条目、受保护目录仍隐藏、非法值 400；
   - `apps/web/src/components/sections/FileTreePanel.test.tsx`：按钮存在且默认 `aria-pressed=false`、点击后请求第四参数为 `true`、关闭时清除被隐藏的选中行；
   - 运行定向测试确认失败原因分别是「参数不存在 / 按钮不存在」，而不是 fixture 写错。
2. 实现共享 schema、资源层开关、服务层透传。
3. 实现 Web 按钮与视图偏好；查询键包含开关，避免两套缓存互串。
4. 反向确认 Agent 工具未变：复用 092 的 `packages/agent/test/tools/fileService.test.ts`、`fileTools.test.ts` 尽快复跑。
5. 更新契约文档、切片索引、路线图与 `STATUS.md`，跑 `pnpm check`、`pnpm build`，把结果写入 `tasks.md` 验收记录。

## 5. 风险与回滚

- **大目录**：`node_modules/.pnpm` 等单层条目多，仍按 `limit` 分页，但每次列举都会对当前层做一次 `lstat`；极端目录可能慢。默认关闭，用户显式开启才触发。
- **监听缺口**：`watchSnapshot` 仍过滤忽略项，已忽略子树内的外部改动不会推送事件；在 spec 的边界表与契约中写明，可用重新切换或重新加载目录刷新。
- **缓存串用**：查询键必须包含开关，否则关闭时可能读到开启态的分页结果；cursor 绑定 revision，切换后旧 cursor 会得到 `CONFLICT` 并被既有错误路径吸收。
- **回滚**：删除参数与按钮、恢复查询键即可；无数据库 / 事件 / 配置迁移，旧客户端不传参默认关闭。

## 6. 未决事项

- 是否让快速打开也支持显示忽略项：本切片不做，避免把 `node_modules` 引入搜索结果。
- 是否为 `.git` 之类目录增加额外只读保护：现状允许显式读取，本切片不放宽也不收紧。
