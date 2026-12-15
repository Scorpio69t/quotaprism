# QuotaPrism

**Every token counts.**

A beautiful, local-first AI quota and subscription monitor, designed to evolve into a personal AI control plane.

[简体中文](README.zh-CN.md) · [Roadmap](docs/ROADMAP.md) · [Architecture](docs/ARCHITECTURE.md) · [Agent instructions](AGENTS.md)

![Status](https://img.shields.io/badge/status-demo%20%2F%20pre--alpha-blue) ![License](https://img.shields.io/badge/license-MIT-green) ![Stack](https://img.shields.io/badge/stack-Rust%20%2B%20Tauri%202-orange)

> **Project status:** development preview with a Windows smoke-tested demo and experimental, read-only DeepSeek balance and OpenRouter connectors. DeepSeek connection and manual refresh have passed an authorized Windows check; OpenRouter live authorization remains unverified. No installers have been released, and macOS runtime testing remains outstanding.

## Why QuotaPrism?

AI coding subscriptions expose different quota windows, balances, request counts, credits and reset rules. Switching between dashboards is tedious, and a percentage alone does not tell you whether you can finish a task. QuotaPrism aims to make those constraints visible, understandable and actionable, without sending credentials or telemetry to a central service.

## First release: Prism Monitor

- Windows system tray and macOS menu bar, with a compact quota popover and a full dashboard.
- Multiple accounts, multiple quota windows, last successful refresh and transparent data provenance.
- Initial integration candidates: Kimi Code, MiniMax, GLM Coding, Codex, Claude Code and DeepSeek balance. Support depends on verified access and provider terms.
- Native credential storage, independent provider adapters, offline demo mode, light/dark themes, English and Simplified Chinese.
- Reset countdowns, low-quota alerts and configurable refresh intervals.

## Where we are going

| Stage | Purpose | Status |
| --- | --- | --- |
| Monitor | Quota, balance, history and subscription analytics | First priority |
| Switch | Safe client configuration switching, diff and rollback | Planned |
| Gateway | Authenticated local API for compatible clients | Planned |
| Router | Quota-aware, capability-aware routing with explicit budgets | Planned |
| Agent | Optional harness integration and eventually an agent runtime | Exploratory |

A monitor is not a gateway, and a subscription is not automatically an API entitlement. QuotaPrism will only relay traffic where the provider permits the credential, client and usage pattern. No public resale, account sharing, access-control bypass or automatic paid fallback by default.

## Development

Start with [AGENTS.md](AGENTS.md), the [MVP specification](docs/MVP.md) and [implementation plan](docs/IMPLEMENTATION.md). Install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), Rust, Node and pnpm. The following were run on Windows (build 26300; Rust 1.100.0, Node 24.22.1, pnpm 10.18.3):

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
pnpm tauri build --no-bundle
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

The demo contains fictional data and needs no credentials. Close the dashboard to hide it; quit from the tray menu. English/Chinese and system/light/dark appearance can be selected separately in each window. After changing Rust DTOs, run `cargo run -p prism-core --example export_types`; the Rust tests check the generated file. Platform limitations are recorded in the [implementation plan](docs/IMPLEMENTATION.md).

### Experimental DeepSeek account

In the dashboard, choose **Connect DeepSeek**, enter an alias and your DeepSeek platform API key locally, then select **Verify and connect**. The app reads account balances from the official API and displays available, granted and topped-up balances separately by currency, without inventing quota percentages. It stores the key in the system credential store and sends no model requests. A limited authorized Windows check has passed; the connector remains experimental pending broader lifecycle and cross-platform validation.

To run the production adapter's opt-in smoke test from the project root on Windows, enter the key at the hidden prompt, not in chat, command text or source files. Share only the pass/fail result and any sanitized error code:

```powershell
$secret = Read-Host "DeepSeek API key" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $env:DEEPSEEK_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    cargo test -p prism-providers authorized_deepseek_live_smoke -- --ignored
} finally {
    Remove-Item Env:\DEEPSEEK_API_KEY -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secret.Dispose()
}
```

The environment value is visible to the test process and potentially to other processes with sufficient local access. The smoke test does not write the key to the app's credential store.

### Experimental OpenRouter account

In the dashboard, choose **Connect OpenRouter**, enter an alias and your own API key locally, then select **Verify and connect**. The app makes a read-only request to OpenRouter and stores the key in the system credential store; it does not send model requests. Saved quota snapshots and aliases are stored locally in SQLite. The connector is experimental until authorized live validation succeeds; see [provider details and limitations](docs/PROVIDERS.md).

To run the production adapter's opt-in smoke test on Windows, enter the key at the hidden prompt below, not in chat or source files. Share only the pass/fail result:

```powershell
$secret = Read-Host "OpenRouter API key" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $env:OPENROUTER_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    cargo test -p prism-providers authorized_openrouter_live_smoke -- --ignored
} finally {
    Remove-Item Env:\OPENROUTER_API_KEY -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secret.Dispose()
}
```

The environment value is visible to the test process and potentially to other processes with sufficient local access. The smoke test does not write the key to the app's credential store.

## Architecture & documentation

| Document | Contents |
| --- | --- |
| [Product vision](docs/PRODUCT.md) | Positioning, competitive research and scope |
| [MVP](docs/MVP.md) | User journeys, feature requirements and acceptance criteria |
| [Architecture](docs/ARCHITECTURE.md) | Core boundaries, domain model, IPC, data flows |
| [Provider SDK](docs/PROVIDERS.md) | Adapter contracts, evidence matrix and validation workflow |
| [Design system](docs/UI.md) | Tray, dashboard, visual tokens and platform details |
| [Evolution](docs/EVOLUTION.md) | Switch, Gateway, Router, Agent and their safety boundaries |
| [Security](docs/SECURITY-DESIGN.md) | Threat model, credentials and data lifecycle |
| [Implementation](docs/IMPLEMENTATION.md) | Agent-ready backlog, tests, release gates |
| [Roadmap](docs/ROADMAP.md) | Milestones and explicit go/no-go gates |
| [References](docs/REFERENCES.md) | Research links and verification limits |
| [ADRs](docs/adr/0001-foundation.md) | Initial architecture decisions |

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Never submit API keys, OAuth tokens, cookies, or raw account responses. Provider integrations should include sanitized fixtures and evidence of supported access.

## License

MIT. Third-party code, brand assets and trademarks retain their respective rights; do not copy them without verifying the applicable license.
