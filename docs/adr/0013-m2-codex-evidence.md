# ADR-0013：M2 Codex usage evidence

- 状态：Accepted
- 日期：2026-12-01

## 背景

Codex usage may come from a ChatGPT subscription allowance, credits/PAYG, or separate API-key billing. These sources must not be merged.

## Decision

- Subscription allowance follows ChatGPT plan pricing and usage limits.
- Credits/PAYG can extend eligible usage after included allowance.
- API-key sessions use API pricing and billing, not the ChatGPT plan allowance.
- Task consumption depends on model, context, tool use, speed, and local/cloud mode.
- The public pricing page is evidence only; no fixed message limit or remaining percentage is invented.

## Consequences

- No fixed local message limit, cloud multiplier, reset time, or remaining quota is accepted without authorized dashboard/API evidence.
- Future adapters must store usage source and dynamic inputs separately and mark real account data verified only after authorized smoke.
