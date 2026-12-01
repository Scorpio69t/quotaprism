# ADR-0012：M2 DeepSeek balance evidence

- 状态：Superseded by [ADR-0020](0020-m2-deepseek-read-only.md)
- 日期：2026-11-30

## 背景

DeepSeek 官方文档提供 OpenAI/Anthropic-compatible inference API 和账户余额查询方向，但余额不是推理配额窗口。

## 决策

- 余额 evidence 使用 currency、total_balance、granted_balance 和 topped_up_balance 字段保存独立金额，不加总成百分比。
- 2026-12-01 复核官方余额文档：此前示例中的 `is_balance_enough` 和 `is_granted` 未获得官方依据，已删除；官方字段为 `is_available`。
- 脱敏 fixture 只能验证字段规范化；只有 authorized smoke 确认响应和账户行为后才能标记 verified。
- 不读取或记录真实 API Key、Cookie、原始响应或账户身份。

## 后果与限制

- 后续新增只读适配器，Windows 已完成真实账户连接及刷新；完整生命周期和双平台验证仍待完成。
- 不创建推理配额窗口、不推断 resetAt、不把余额转换为 0–100 百分比。
