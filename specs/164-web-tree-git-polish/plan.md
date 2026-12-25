# 实施计划：文件树与 Git 面板视觉对齐

1. 先更新浏览器尺寸断言与单 Diff 断言，确认改前失败。
2. 调整 `resource-v321.css`：Git 树行/标签/目录样式与文件树一致；提交输入框对齐 Composer 描边、圆角、占位与聚焦光晕；删除 `.res321-git-diff-tabs`；文件树滚动容器顶部内边距归零。
3. 调整 `GitChangeTree` 使用文件类型图标与 8px 层级缩进；`GitChangesPanel` 使用 v321 bare Textarea；`ResourceGitPanel` / `DiffView` 去掉 diff tabs；`windowStore` 单 Diff 替换与 v6 迁移；Demo 文件树头补 `.res321-tree-head`。
4. 更新单元测试、Mock E2E、Auth Git 断言与契约文档。
5. 运行定向 Vitest、Web typecheck、Biome、Mock E2E 与 Auth Git 验证并记录验收。

TGP-2：为 Git 树行增加绝对定位的操作区，用行 `:hover` / `:focus-within` 切换到可点击，确保非悬停不占位且标签宽度稳定；补充浏览器悬停断言。

TGP-3：将 `.res321-git-changes` 的外边距内移到滚动区与提交栏，移除 Git 分栏列表的 264/224px 宽度改为与文件树相同的 236px / ≤1199px 214px，滚动区加 `scrollbar-gutter: stable`；补充 Mock E2E 宽度与滚动条贴边断言。

TGP-4：文件工具栏顶部呼吸空间改由 `.res321-tree-head` 的 4px padding 提供；复用 `ResourceSplitter` 为文件树与 Git 分栏列表增加可访问分隔条，新增 `fileTreeWidth`/`gitListWidth` 布局偏好及夹紧逻辑，按可用宽度保留右栏 240px；补充单测与 Mock E2E 键盘调宽/复位断言。
