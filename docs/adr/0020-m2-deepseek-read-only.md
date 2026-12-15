# ADR-0020：M2 DeepSeek 只读余额接入

- 状态：Accepted，适配器 Experimental
- 日期：2026-12-01

## 背景

用户拥有 DeepSeek API Key，需在不调用模型的情况下查看账户余额。[官方余额接口](https://api-docs.deepseek.com/api/get-user-balance/)描述 `is_available`、币种和可用/赠送/充值余额；余额不等于推理配额。此前 [ADR-0012](0012-m2-deepseek-evidence.md) 中两个状态字段未得到官方依据。

## 决策

- 固定 `GET https://api.deepseek.com/user/balance`，使用用户主动提供的 Bearer API Key；禁止 redirect、15 秒超时、512 KiB 流式响应上限，不输出响应或凭据。失败映射为明确、脱敏错误，不调用模型。
- 复用账户服务和原生凭据库：先验证，再保存凭据引用及规范化快照；主窗口可连接、手动刷新和确认移除。账户 Key 不写入 SQLite 或返回前端。
- 每个币种分别保留 `total_balance`、`granted_balance`、`topped_up_balance` 的字符串精度；金额缺失表示未知，明确的零保留，非法或负数拒绝。可用余额包含赠送和充值部分，UI 不求和、不生成百分比。`is_available` 只描述余额是否足以调用 API。
- 扩展 DTO：Balance 的 amount 可空、kind 可选；快照的 `balanceSufficient` 可选；provider capability 分开 `quota_read` 和 `balance_read`。旧 JSON 快照缺少新字段时按未知读取，不迁移出伪造值。

## 后果与限制

- 合成响应、缺失/零/非法金额、多币种、状态、账户隔离、错误脱敏和旧快照兼容可离线测试。2026-12-01 用户授权的 Windows 真实账户通过连接、重启读取和只读刷新；验证记录不包含 Key、账户名称、金额或原始响应。独立的环境变量 CLI smoke 本次未运行。
- 系统 Keychain 的 macOS 运行、真实账户删除、逐账户 stale、自动调度、取消、429 退避和跨凭据库/SQLite 恢复仍待验证或实现；在完整验收前保持 Experimental。
