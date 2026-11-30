# ADR-0012：M2 DeepSeek balance evidence

- 状态：Accepted
- 日期：2026-11-30

## 背景

DeepSeek 官方文档提供 OpenAI/Anthropic-compatible inference API 和账户余额查询方向，但余额不是推理配额窗口。

## 决策

- 余额 evidence 使用 currency、total_balance、granted_balance 和 topped_up_balance 字段保存独立金额，不加总成百分比。
- `is_balance_enough` 和 `is_granted` 是账户可用状态，不是 remaining/used。
- 脱敏 fixture 只能验证字段规范化；只有 authorized smoke 确认响应和账户行为后才能标记 verified。
- 不读取或记录真实 API Key、Cookie、原始响应或账户身份。

## 后果与限制

- 当前没有真实 DeepSeek `/user/balance` 调用或 account smoke。
- 不创建推理配额窗口、不推断 resetAt、不把余额转换为 0–100 百分比。
