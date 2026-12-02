# 任务：传输摘要区分总数与进行中

> 状态：`todo | in_progress | blocked | review | done`。一个任务一个提交。
> 开始任务前在 `STATUS.md` 的「当前进行中」登记；完成后勾选本表、更新 `ROADMAP.md`，并把该任务移入「最近收口」。

## 状态总表

| ID | 任务 | 依赖 | 状态 |
|---|---|---|---|
| TC-1 | 总数与进行中计数的用例 | 130 done | `done` |
| TC-2 | 摘要渲染：列表图标 + 总数 + 进行中箭头 | TC-1 | `done` |
| TC-3 | E2E、契约与状态回填 | TC-2 | `done` |

## TC-1 总数与进行中计数的用例

- 目标：先用会失败的组件用例锁定两个口径。
- 交付物：`apps/web/src/features/transfers/TransferWindow.test.tsx`——总数含完成 / 失败、箭头只算进行中；排队算进行中、待确认不算；清空后不渲染。
- 验收：spec A1、A2、A3。
- 测试：`pnpm --filter @larness/web test:file src/features/transfers/TransferWindow.test.tsx`。

## TC-2 摘要渲染

- 目标：最左为记录总数（列表图标、中性色），其后为进行中的上传数与下载数（箭头、`accent` 色）。
- 交付物：`apps/web/src/features/transfers/TransferWindow.tsx` 的 `TransferStatusBar` 计数与渲染；`aria-label` 改为 `查看传输详情：共 N 项，上传 A，下载 B`。
- 验收：spec A1–A4、R-1～R-6。
- 测试：同上。

## TC-3 E2E、契约与状态回填

- 依赖：TC-2
- 交付物：
  - `e2e-auth/files.spec.ts`：`expectTotals` 改为 `expectCounts(总数, 上传, 下载)`，下载后 `1 / 0 / 0`、冲突后 `3 / 0 / 0`、末尾 `8 / 0 / 0`；
  - `docs/contracts/m2-resources.md` 的 129 段落改为三个数字的口径；
  - `specs/ROADMAP.md`、`specs/README.md`、`STATUS.md` 与本表状态。
- 验收：`pnpm test:e2e:auth`、`pnpm check`、`pnpm build`、`pnpm test:e2e`。

## 验收记录

- **红状态**：`TransferWindow.test.tsx` 3 failed / 2 passed，失败点为找不到 `transfer-total-count`，且 `transfer-upload-count` 仍把完成 / 失败计入（显示 `2` 而非 `0`）。
- **组件**：`TransferWindow.test.tsx` 5/5（3 条记录 → 总 `3` / 上传 `0` / 下载 `1`；排队 + 待确认 → 总 `2` / 上传 `1`；清空后不渲染）。
- **E2E**：`pnpm test:e2e:auth -- files.spec.ts` 实际跑完整 22 项，22/22 通过（3.1m，端口 5176 / 3216 / 3217）。129 用例断言改为 `共 N 项，上传 A，下载 B`：下载后 `1 / 0 / 0`、根目录冲突后 `3 / 0 / 0`、末尾 `8 / 0 / 0`；由于每一步都 `await` 到落盘，进行中数字在 E2E 里始终为 `0`，进行中口径只由组件用例覆盖。
- **整仓**：见 `STATUS.md` 收口行（`pnpm check` 与 `pnpm build`）。
- **未运行 / 未覆盖**：`test:e2e:prod`；Windows / Ubuntu；`ink-2` 总数字与 `accent` 箭头在深浅色、280px 窄侧栏下的观感待实机确认；进行中计数在真实慢速上传时的刷新频率未单独验证。
