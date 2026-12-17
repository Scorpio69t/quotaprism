# QuotaPrism

**Every token counts.**

A beautiful, local-first AI quota and subscription monitor, designed to evolve into a personal AI control plane.

[简体中文](README.zh-CN.md) · [Roadmap](docs/ROADMAP.md) · [Architecture](docs/ARCHITECTURE.md) · [Agent instructions](AGENTS.md)

![Status](https://img.shields.io/badge/status-demo%20%2F%20pre--alpha-blue) ![License](https://img.shields.io/badge/license-MIT-green) ![Stack](https://img.shields.io/badge/stack-Rust%20%2B%20Tauri%202-orange)

> **Project status:** development preview with a Windows smoke-tested demo and experimental, read-only connectors for DeepSeek, OpenRouter, Kimi Code, Kimi Open Platform, MiniMax M Plan, GLM Coding Plan, Xiaomi MiMo balance and MiMo Token Plan. DeepSeek connection and manual refresh have passed an authorized Windows check; the new adapters and OpenRouter live authorization remain unverified. No installers have been released, and macOS runtime testing remains outstanding.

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

A fresh install starts with no accounts and no demo data. Demo data is fictional and opt-in: use **Load demo data** from the empty dashboard, and **Remove demo data** from the demo banner (it is also cleared on the next launch). Close the dashboard to hide it; quit from the tray menu. Fresh installs default to Simplified Chinese; language, theme, refresh interval, alert threshold and notification switches are persisted in local SQLite and synced between the main window and tray panel. Accounts refresh automatically every 5 minutes by default (1 / 15 minutes or manual are selectable) plus once at startup, and low quotas trigger system notifications (subject to the notification switch and quiet hours). Windows 11 hides new tray icons in the `^` overflow area: the main window shows a dismissible “Can't find the tray icon?” hint, hovering the tray icon opens the quick panel (it hides again when the pointer leaves), the left button is reserved for dragging the icon and never pops the panel, right-click opens the menu, and the panel's Settings / Add account buttons open the matching main-window view. The tray panel lives only in the tray window, never as a dashboard page. After changing Rust DTOs, run `cargo run -p prism-core --example export_types`; the Rust tests check the generated file. Platform limitations are recorded in the [implementation plan](docs/IMPLEMENTATION.md).

### 构建与安装（Windows）

**开发模式**（热更新，不产生安装包，适合调试）：

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

**打包可安装程序**（release 编译 + 生成安装包）：

```powershell
pnpm tauri build
```

产物位于仓库根目录的 `target/release/bundle/`（应用可执行文件为 `target/release/quotaprism-desktop.exe`）：

| 文件 | 说明 |
| --- | --- |
| `nsis/QuotaPrism_0.1.0_x64-setup.exe` | NSIS 安装程序：双击安装，开始菜单创建 QuotaPrism |
| `msi/QuotaPrism_0.1.0_x64_en-US.msi` | MSI 安装包（批量分发可用） |

安装后从开始菜单启动。关闭主窗口只是隐藏到托盘（后台继续刷新），托盘菜单选「退出」才结束进程。卸载：在系统「已安装的应用」里移除 QuotaPrism。

注意事项：

- 首次打包要做 Rust release 编译，需数分钟；依赖已就绪后重新打包约 1 分钟。
- CI 使用 `pnpm tauri build --no-bundle` 只编译不打包；本机安装请用完整的 `pnpm tauri build`。
- 运行依赖 WebView2（Windows 10/11 通常自带；缺失时安装程序会提示引导安装）。
- macOS 产物（.dmg）尚未经真机验证，见 [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) 未覆盖项。

### Experimental DeepSeek account

In the dashboard, select **Add account** to open the provider chooser, choose **DeepSeek**, enter an alias and your DeepSeek platform API key locally, then select **Verify and connect**. The app reads account balances from the official API and displays available, granted and topped-up balances separately by currency, without inventing quota percentages. It stores the key in the system credential store and sends no model requests. A limited authorized Windows check has passed; the connector remains experimental pending broader lifecycle and cross-platform validation.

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

In the dashboard, select **Add account** to open the provider chooser, choose **OpenRouter**, enter an alias and your own API key locally, then select **Verify and connect**. The app makes a read-only request to OpenRouter and stores the key in the system credential store; it does not send model requests. Saved quota snapshots and aliases are stored locally in SQLite. The connector is experimental until authorized live validation succeeds; see [provider details and limitations](docs/PROVIDERS.md).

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

### Experimental connections for more providers

In **Add account**, choose **Kimi Code**, **Kimi Open Platform**, **MiniMax M Plan**, **GLM Coding Plan**, **Xiaomi MiMo** (pay-as-you-go balance, `sk-` key) or **MiMo Token Plan** (`tp-` key). Kimi, MiniMax and GLM ask for a China or Global account region in the form: the two sites use separate accounts and API keys. Like DeepSeek and OpenRouter, these adapters send only official read-only requests, store the key in the system credential store after verification, and keep snapshots and aliases in local SQLite. All remain experimental until authorized smoke with real accounts succeeds. Qwen/Bailian and Tencent Hunyuan/TokenHub are still planned: their quota queries require a console session or Aliyun OpenAPI AK/SK, and Tencent cloud API SecretId/SecretKey signing (TC3) respectively, so they are not exposed as single-API-key providers.

Opt-in smoke environment variables and test names for each new adapter are listed in [provider docs](docs/PROVIDERS.md#多供应商适配器2026-12-17). Enter keys only at a hidden prompt into the test process; never paste them into chat, command text or source files.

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
