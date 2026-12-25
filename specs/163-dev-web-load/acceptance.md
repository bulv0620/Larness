# 163 验收

基准 `ef9107a5`，2026-12-25，Windows，Node v24.19.0，pnpm 10.34.9，Playwright Chromium。

问题复现：访问 `http://127.0.0.1:3210` 的开发页面，约 15 秒出现「页面加载失败，请重新加载。」；共 947 个请求（约 900 个 Material 图标），约 73 秒后才渲染。`permittedPath` 在 195 个 roots 下每次请求平均 86.3ms。

| 场景 | 实测结果 |
|---|---|
| `permittedPath` 同一 roots 数组连续 200 次 `/@fs/.../icons/3d.svg` | 平均 **0.87ms**（改前 86.3ms），全部允许 |
| 越界符号链接 / `.env` / 非法 `@fs` 路径 | `http.test.ts` 保持 404 |
| 真实 managed Vite + dev-web + Chromium 加载整个 Web | 961 个请求，页面根节点在 **7278ms** 内渲染，启动错误保持隐藏（验证脚本仅挂载 dev-web，`/api/bootstrap` 404 属预期） |
| 主模块加载失败 / 超时常量 | 失败仍立即显示错误；`startup.ts` 断言 `LOAD_TIMEOUT_MS = 60_000` |

测试与检查：

- `pnpm --filter @larness/server test test/dev-web`：6 文件 / 10 项通过（含新增 `paths.test.ts` 2 项与 `http.test.ts` 3 项）。
- `pnpm --filter @larness/web test:file src/app/startupAssets.test.ts`：4/4 通过。
- `pnpm build` 通过。
- `pnpm check` 退出码 1：biome 与 typecheck 通过；Web 1110/1111，唯一失败 `MemoryPage.test.tsx` 的「记忆已忘记后列表显示正常项」在基准 `ef9107a5` 上暂存改动后同样失败，与本切片无关，未修改该测试。
- 独立运行 `pnpm --filter @larness/server test`：1362 通过 / 35 跳过 / 4 失败（两处 Windows symlink `EPERM`、`lifecycle` `EBUSY`、`services` 40s 超时，均为环境相关既有失败）；`pnpm --filter @larness/agent test`：80 通过 / 1 跳过。

未验证：macOS / Linux 实机、完整 Auth / Prod E2E、脚本的真实启动命令（用户当前 `pnpm dev` 进程未重启）。
