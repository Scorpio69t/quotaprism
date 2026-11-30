# ADR-0010：M2 MiniMax evidence 与 M/Token Plan 分界

- 状态：Accepted
- 日期：2026-11-30

## 背景

MiniMax 同时存在 M Plan（含 M/Token Plan 演进）和标准 pay-as-you-go API 平台。两者 Key、计费、配额窗口和允许用途不同，不能合并为同一 Provider 配额。

## 决策

- 官方 M Plan evidence 记录五小时和七天窗口：文本、语音等受双窗口约束，图像和视频主要受周窗口约束；窗口相互独立且不跨周期结转。
- M Plan Key 与标准 pay-as-you-go Key 不可互换；实际资源用量只由对应类型 API Key 消费对应额度或账户余额。
- M Plan API `/v1/token_plan/remains` 的返回结构未在公开文档中固定到可生成可信 fixture，因此当前只保存 evidence，不生成响应 fixture、百分比或窗口数量。
- Token Plan 保留迁移说明；升级和续订变化不能假定为历史用户现状。任何地区或套餐差异由 authorized smoke 验证。

## 后果与限制

- 当前没有真实 API 账户、真实 `/usage` 或 `/token_plan/remains` 响应；未标记 verified。
- 后续适配必须区分地区、Key 类型、文本/图像/视频窗口、M Plan 额度、Credits 和 pay-as-you-go 余额，不跨单位相加。
