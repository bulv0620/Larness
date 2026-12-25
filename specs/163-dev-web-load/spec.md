---
id: 163-dev-web-load
status: done
depends_on: [162-web-typography]
---

# 开发模式启动加载超时修复

开发模式首次打开 Web 会加载约 900 个 Material 文件类型图标模块。`permittedPath()` 对每个 `/@fs/` 请求都重新解析全部 195 个 roots 的 `realpath`，Windows 下单次约 86ms 且同步阻塞；整页需要约 73 秒，触发 `startup.ts` 的 15 秒超时并显示「页面加载失败，请重新加载。」。

- 缓存 roots 的 `realpath`（按 roots 数组内容校验），每个请求只解析目标路径一次；`/@fs/` 越界、符号链接和缺失路径仍失败关闭。
- 启动错误提示超时从 15 秒调整为 60 秒；主模块加载失败仍立即提示。
- 不做：图标按需加载重构、开发代理协议变更、生产构建行为变更。

以 server 单元测试、Web 启动壳测试、真实开发页面加载与整仓检查验收。
