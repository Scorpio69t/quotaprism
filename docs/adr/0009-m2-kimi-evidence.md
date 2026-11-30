# ADR-0009：M2 Kimi evidence 与 Provider 状态

- 状态：Accepted
- 日期：2026-11-30

## 背景

M2 需要区分公开文档证据、脱敏 fixture、规范化实现和真实授权 smoke；不能把文档存在性直接标记为已验证 Provider。

## 决策

- Kimi Open Platform 为 evidence_only/planned 候选：官方文档确认 `GET /v1/users/me/balance` 返回 available、voucher 和 cash 余额。实现脱敏 fixture 和字符串金额规范化，但不声称账户配额或推理剩余。
- 国内与国际 Kimi 平台保持独立；`api.moonshot.cn` 与 `api.moonshot.ai` 不混用 API Key。
- Kimi Code 为 Planned 候选：官方文档确认会员共享月额度、5 小时滚动频率窗口、加油包和按档位模型权限，但公开文档未确认稳定 machine-readable quota endpoint。
- Provider evidence status 只允许 planned、experimental、verified、unsupported、disabled；只有 authorized smoke、脱敏 fixture 和 normalize 测试共同通过后才能标记 verified。
- Provider evidence 对外保存官方来源 URL、状态、说明和可选验证日期，不保存账户名、Key、Cookie 或原始响应。

## 后果与限制

- 当前没有真实账号 smoke，也没有真实 HTTP balance 请求或真实 Kimi CLI quota 数据。
- Kimi Open Platform 的余额不是推理配额百分比；它是余额及不同来源余额，不可推断 used/remaining。
- 后续实现需独立的账户认证上下文、地区和基础 URL，不能把开放平台余额复用成 Kimi Code 会员窗口。
