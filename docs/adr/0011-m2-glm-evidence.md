# ADR-0011：M2 Z.AI GLM evidence 与 Coding Plan 分界

- 状态：Accepted
- 日期：2026-11-30

## 背景

Z.AI 的标准 API、个人 GLM Coding Plan 和团队 Coding Plan 使用不同的 API Key 管理和调用方式，不能合并为同一个认证或配额域。

## 决策

- 标准 Z.AI API 使用 `https://api.z.ai/api/paas/v4` 通用地址，Bearer API Key 来自标准 API Key 页面。
- GLM Coding Plan 使用受支持工具和专用 endpoint：
  - Anthropic Messages：`https://api.z.ai/api/anthropic`
  - OpenAI Chat Completions：`https://api.z.ai/api/coding/paas/v4`
  - OpenAI Responses：`https://api.z.ai/api/v1`
- Individual、Team 和 standard API Key 不可互换。
- 当前只记录公开 evidence，不读取配额、不调用 MCP、不生成配额百分比或窗口 fixture。

## 后果与限制

- 没有 authorized account smoke；GLM 不标记 verified。
- 后续 adapter 需要保留 plan 类型、团队/个人身份、协议、endpoint 和支持工具范围；不能把标准 API 余额或 bundle 配额等同于 Coding Plan 配额。
