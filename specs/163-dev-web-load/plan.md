# 实施计划：开发模式启动加载超时修复

1. 为 `permittedPath` 增加 roots `realpath` 缓存（WeakMap 按数组身份缓存，并校验数组内容未变化），目标路径只做一次 `realpathSync`。
2. 将 `apps/web/src/startup.ts` 的 `LOAD_TIMEOUT_MS` 改为 `60_000`。
3. 先补失败测试：roots 只解析一次、越界仍拒绝、超时常量断言；再实现并运行定向测试、`pnpm check` 与真实开发页面验证。
