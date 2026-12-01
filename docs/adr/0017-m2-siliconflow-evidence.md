# ADR-0017：M2 SiliconFlow evidence

- Status: Accepted
- Date: 2026-12-01

## Decision

- Track SiliconFlow recharge, usage bills, monthly usage tiers and dynamic rate limits.
- Do not assume a public balance endpoint or response schema.
- Do not infer remaining quota percentage or reset time.
- Keep API keys and account identity out of evidence fixtures.

## Consequences

- Live authorized account smoke is required before verified status.
