# ADR-0014：M2 Kimi Code authorized smoke

- 状态：Accepted
- 日期：2026-12-01

## 背景

Kimi Code 的公开文档确认会员配额，但精确剩余和重置需要授权账户读取。

## Decision

- 使用用户授权的旧 Kimi Token Plan/API Key，通过本地 Kimi CLI `/usage` 做只读 smoke。
- CLI 确认账户达到周 7 天额度上限。
- 不保存或打印 API Key、账户标识、完整日志、精确剩余或重置时间。
- 该 smoke 可将 Kimi Code evidence 标记为 verified，但不证明固定 HTTP quota endpoint 或精确配额数字。

## Consequences

- 后续真实适配仍需确认稳定机器端点、套餐档位、重置字段和剩余值。
