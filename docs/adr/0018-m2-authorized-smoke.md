# ADR-0018：M2 authorized Provider smoke

- 状态：Accepted
- 日期：2026-12-01

## 背景

真实 Provider smoke 需要在不提交或打印凭据的情况下验证端点、schema 和账户结果。

## Decision

- Smoke credentials come only from process environment variables or approved CLI/keyring integrations.
- Secrets are never written to source, logs, fixtures, PR descriptions or issue text.
- OpenRouter live smoke performs only `GET /api/v1/key`; no model generation request is sent.
- Redirects are rejected and response bodies are parsed only into documented non-secret fields.
- Missing credentials or endpoint/schema failures produce pending/failed status, never verified.
- Kimi CLI smoke remains an explicit local `/usage` check and does not store the raw key or log.

## Consequences

- Authorized smoke can run manually or from CI only in an approved environment with secret provisioning.
