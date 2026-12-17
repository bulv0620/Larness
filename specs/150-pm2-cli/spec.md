---
id: 150-pm2-cli
title: 本机 PM2 管理命令
milestone: 发布后
status: done
depends_on: [083-service-model, 112-lifecycle-commands]
created: 2026-12-17
---

# 150 本机 PM2 管理命令

用户明确要求通过 `larness pm2` 列表、停止、重启、跟踪日志、交互监控。沿用 ADR-046、050、077 的实例隔离和独立生命周期。

## 接口与边界

- 本机操作者可运行 `larness pm2 list`、`stop <id|all>`、`restart <id|all>`、`logs`、`monit`。ID 取自本次列表。裸子命令和 `--help` 显示用法。
- 不改 `larness stop`，不新增部署、删除、任意参数透传、后台代理、Web / Agent 接口、配置或迁移。
- 权限沿用本机账户。复用 PM2 入口校验、实例目录与子进程环境白名单，核验守护身份，终端直连。只在本机显示原生输出，不记录日志内容。变更操作使用已有数据库审计和租约，锁冲突、身份不明或数据库不兼容时拒绝。退出码 2 表示用法错误，3 表示无可核验的守护，其他失败非零。不自动安装或拉起管理面。

## 验收与测试

1. Given 管理面关闭且私有 PM2 在运行，When 执行 list / logs / monit，Then 终端可查看列表、跟踪日志和交互监控，退出监控后应用仍在。
2. Given 隔离目录中有两个应用，When stop all 后 restart 0，Then 只有 0 恢复，外部 PM2_HOME 不受影响。
3. Given 非法参数、守护缺失、版本不符或锁冲突，When 调用命令，Then 返回非零，不执行变更或退回默认实例。

自动化覆盖参数、分派、隔离、锁与失败路径。临时数据目录实测以上五种用法，再跑整仓检查与构建。
