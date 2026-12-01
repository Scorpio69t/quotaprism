# ADR-0015：M2 Claude subscription/API evidence

- 状态：Accepted
- 日期：2026-12-01

## 背景

Claude Code supports subscription and API Console authentication, but the two systems have separate usage and billing.

## Decision

- Pro/Max/Ultra subscription usage is shared across Claude and Claude Code.
- Claude and Claude Code usage limits remain separate from Console/API billing.
- API key environment variables can switch Claude Code to Console API billing.
- Live remaining usage and reset data require authorized account verification.

## Consequences

- Claude stays Planned until authorized account evidence confirms live usage fields.
