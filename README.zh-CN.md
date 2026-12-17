# QuotaPrism · 额度棱镜

**每一份额度，尽在掌握。**

面向 AI 开发者的精致、本地优先、跨平台 AI 额度与订阅管理中心。未来逐步演进为个人 AI 控制中枢。

[English](README.md) · [开发路线](docs/ROADMAP.md) · [系统架构](docs/ARCHITECTURE.md) · [Agent 开发规范](AGENTS.md)

> 当前为开发预览：已有 Windows 实测的离线 Demo、主窗口和托盘面板，以及实验性的 DeepSeek、OpenRouter、Kimi Code、Kimi 开放平台、MiniMax M Plan、GLM Coding Plan、小米 MiMo 余额与 MiMo Token Plan 只读接入。DeepSeek 已通过 Windows 真实授权连接与手动刷新；其余新适配器与 OpenRouter 真实授权尚未验证。尚无发布安装包，macOS 运行时仍待实测。

## 为什么做这个项目

同时购买 Kimi、MiniMax、GLM、Codex、Claude Code 等套餐后，额度散落在不同平台。请求次数、Token、Credits、余额和滚动窗口还不能直接比较。QuotaPrism 希望用一个托盘解决查看问题，再用可靠的数据帮助用户规划资源。

## 第一阶段：Prism Monitor

- Windows 托盘、macOS 菜单栏；快捷面板与完整主窗口；中英文、深浅色和 Demo 模式。
- 多平台、多账户、多额度窗口；显示来源、更新时间、剩余量、重置倒计时以及错误状态。
- 优先验证 Kimi Code、MiniMax、GLM Coding、Codex、Claude Code、DeepSeek 余额；真实支持以接口与授权验证结果为准。
- 系统凭据库、本地 SQLite、自动刷新、手动刷新、低额度提醒；后续增加历史、利用率、续费管理与预测。

## 长期方向

| 模块 | 定位 |
| --- | --- |
| Prism Monitor | 额度与订阅可视化 |
| Prism Switch | 客户端配置切换、差异预览、备份与回滚 |
| Prism Gateway | 本地统一 API 与每客户端独立 Key |
| Prism Router | 额度感知、能力约束、可解释的自动调度 |
| Prism Agent | 优先集成现有 Harness，必要时实现独立执行层 |

**先做 Monitor，其他模块只预留边界，不提前实现。** 套餐权益不等于通用 API 权限；只对明确允许的访问方式开放网关功能。不提供公开转售、账号共享、规避访问限制或默认自动切换到付费 API。

## 开始开发

请首先阅读 [AGENTS.md](AGENTS.md)、[MVP 需求](docs/MVP.md) 和 [实施任务](docs/IMPLEMENTATION.md)，按 [Tauri 系统依赖说明](https://v2.tauri.app/start/prerequisites/) 安装 Rust、平台编译工具及 WebView。以下命令在 Windows build 26300、Rust 1.100.0、Node 24.22.1、pnpm 10.18.3 上执行通过：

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

开发时从托盘打开快捷面板，关闭主窗口只会隐藏；通过托盘菜单 Quit 退出。首次启动不包含演示数据：Demo 完全虚构、不使用 Key，需在空态点击「加载 Demo 数据」显式载入，并可在演示横幅点击「移除演示数据」；Demo 账户不跨重启保留。首次启动默认中文；语言、主题、刷新周期、预警阈值与通知开关自动保存到本机 SQLite，并在主窗口与托盘面板之间同步。默认每 5 分钟自动刷新（可选 1 分钟 / 15 分钟 / 手动），启动时自动刷新一次；低额度通过系统通知提醒（受通知开关与 23:00–08:00 静默时段约束）。Windows 11 默认把新托盘图标收进任务栏右下角的 `^` 溢出区：主窗口会显示可关闭的“找不到托盘图标？”提示，鼠标悬停在托盘图标上会弹出快捷面板（移开自动收起）；左键保留给系统拖放图标（长按拖动不会弹出面板），右键打开菜单；面板中的“设置 / 连接账户”会打开主窗口对应页面。托盘面板只存在于托盘窗口，不在仪表盘内设页面。领域 DTO 变更后运行 `cargo run -p prism-core --example export_types` 并提交生成结果。平台验证和待办详见 [实施清单](docs/IMPLEMENTATION.md)。

### 实验性连接 DeepSeek

在仪表盘点击“连接账户”打开供应商选择页，选择“DeepSeek”，在本机输入账户名称和自己的 DeepSeek 平台 API Key，再选择“验证并连接”。应用仅查询官方 API 账户余额；可用、赠送和充值余额按币种分别显示，不推算额度百分比。密钥保存在系统凭据库；不会调用模型。Windows 已进行有限真实账户验证，完整生命周期和双平台验收前仍为实验性，详见 [供应商接入规范](docs/PROVIDERS.md)。

也可在项目根目录的 Windows PowerShell 中，通过隐藏输入运行生产适配器授权 smoke。**不要把密钥粘贴到聊天、命令文本或源文件中**；只需分享通过/失败和脱敏错误代码：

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

环境变量对测试进程可见，也可能被有足够本机权限的其他进程读取；该测试不会将密钥写入应用凭据库。

### 实验性连接 OpenRouter

在仪表盘点击“连接账户”打开供应商选择页，选择“OpenRouter”，在本机输入账户名称和自己的 API Key，再选择“验证并连接”。应用仅向 OpenRouter 发起只读请求，并将密钥保存在系统凭据库；不会调用模型。规范化快照和账户名称保存在本机 SQLite。完成真实授权验证前，此接入始终标记为实验性；语义及限制见 [供应商接入规范](docs/PROVIDERS.md)。

在 Windows 上，可通过隐藏输入提示运行生产适配器的自愿 smoke 测试；不要将密钥粘贴到聊天或源文件中，只需分享通过/失败结果：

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

测试进程能够读取环境变量，具有足够本机权限的其他进程也可能读取；该测试不会将密钥写入应用凭据库。

### 实验性连接更多供应商

在「连接账户」中选择 **Kimi Code**、**Kimi Open Platform**、**MiniMax M Plan**、**GLM Coding Plan**、**Xiaomi MiMo**（按量余额，`sk-` Key）或 **MiMo Token Plan**（`tp-` Key）。Kimi、MiniMax、GLM 需在表单中选择国内站或国际站：两站账号与 API Key 相互独立。新适配器与 DeepSeek / OpenRouter 一样只发送官方只读请求，验证成功后密钥写入系统凭据库，快照与账户名称保存在本机 SQLite；在完成真实账户授权验证前均标记为实验性。通义千问 / 百炼与腾讯混元 / TokenHub 暂列为计划中：前者额度查询需要控制台会话或阿里云 OpenAPI AK/SK，后者需要云 API SecretId/SecretKey（TC3 签名），不以单一 API Key 接入。

每个新适配器的可选真实 smoke 环境变量与测试名见 [供应商接入规范](docs/PROVIDERS.md#多供应商适配器2026-12-17)；密钥只通过隐藏输入进入当前测试进程，不要粘贴到聊天、命令文本或源文件中。

## 文档导航

- [产品规划](docs/PRODUCT.md)：竞品、产品边界、差异化。
- [MVP 详细需求](docs/MVP.md)：功能、流程、验收标准。
- [系统架构](docs/ARCHITECTURE.md)：模块、数据模型、接口、时序。
- [供应商适配规范](docs/PROVIDERS.md)：能力矩阵、接口验证与测试。
- [UI/UX 设计](docs/UI.md)：布局、视觉规范、系统托盘。
- [未来演进设计](docs/EVOLUTION.md)：配置切换、网关、路由、Harness。
- [安全设计](docs/SECURITY-DESIGN.md)：凭据、权限、数据与威胁模型。
- [开发执行计划](docs/IMPLEMENTATION.md)：任务依赖与验收。
- [路线图](docs/ROADMAP.md) · [参考资料](docs/REFERENCES.md) · [架构决策](docs/adr/0001-foundation.md)。

## 开源贡献

欢迎贡献 Provider、UI、测试及文档。请阅读 [贡献指南](CONTRIBUTING.md) 与 [安全报告](SECURITY.md)。严禁提交真实凭据、账户响应、日志或个人信息。

## 开源协议

MIT。第三方代码及图标需单独核查许可证与商标使用规则。
