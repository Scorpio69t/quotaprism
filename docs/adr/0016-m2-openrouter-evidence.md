# ADR-0016：M2 OpenRouter key usage evidence

- 状态：Accepted
- 日期：2026-12-01

## Decision

- `GET /api/v1/key` is the evidence source for key limit, remaining credits, budgets, usage and reset intervals.
- Account, workspace, key-limit, guardrail and BYOK usage stay separate.
- Free-model request counters are request counts, not credits or percentages.
- No API key or raw response label is stored.

## Consequences

- Live authorized smoke is required before verified status.
