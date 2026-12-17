# 系统架构与接口契约

> 实现状态：M0 Demo、托盘和面板，以及 M1 SQLite、凭据端口、账户服务、进程内缓存/状态事件和 HTTPS 安全层已实现；设置持久化、自动刷新调度、单账户刷新、低额度通知与托盘交互已接入。M2 新增实验性只读连接：DeepSeek 余额、OpenRouter Key 用量，以及 Kimi Code、Kimi Open Platform、MiniMax M Plan、GLM Coding Plan、Xiaomi MiMo 余额与 MiMo Token Plan；DeepSeek 已通过 Windows 真实授权连接及刷新，其余适配器与 macOS 运行时尚未完成真实授权验证。逐账户 stale 与持久化 refresh state 仍为目标。设计决定见 [ADR-0002](adr/0002-m0-demo-contract.md) 至 [ADR-0021](adr/0021-m2-multi-provider-read-only.md)。

## 技术选型
Rust stable + Cargo Workspace；Tauri 2 + React + TypeScript + Vite + pnpm；Tailwind + shadcn/ui（按需组件）+ Lucide；Zustand 用于 UI 状态，服务端状态采用简单查询缓存或 TanStack Query（M0 实测决定）；Tokio、Reqwest、Serde、rusqlite、keyring、tracing、thiserror、uuid、chrono 或 time（二选一）。版本在 M0 依据兼容性锁定，禁止追逐无理由升级。图表优先轻量 SVG/Recharts，未实现历史前不引入大图表库。

```mermaid
flowchart TB
 subgraph Presentation
   T[Tray / Menu bar]
   W[Dashboard / Settings]
 end
 T --> IPC[Tauri typed commands and events]
 W --> IPC
 IPC --> APP[Application services]
 APP --> CORE[Domain: account, quota, capabilities, events]
 APP -. planned .-> SCHED[Refresh scheduler]
 APP --> AD[Provider registry + quota adapters]
 SCHED -. planned .-> AD
 AD --> UP[Approved provider quota endpoints / official local data]
 APP --> DB[(SQLite)]
 APP --> SEC[Credential store port]
 SEC --> OS[OS keychain]
 APP -. future read interface .-> SW[Switch / Gateway / Router]
 SW -. future .-> AG[Harness integration]
```

实线当前，虚线尚未接入；依赖方向为 UI/基础设施指向稳定领域契约，Core 不依赖桌面或数据库。应用运行在单个桌面进程，连接、刷新、删除和总览读取使用 Tauri 阻塞工作线程；暂不创建独立服务或自动刷新任务。

## 仓库布局（拟议，按里程碑创建）
```text
apps/desktop/             React + src-tauri
crates/prism-core/        领域模型、错误、端口
crates/prism-app/         用例、调度、快照管理
crates/prism-http/        HTTPS 固定目的地、超时、body limit、脱敏诊断
crates/prism-scheduler/   时钟、冷却、singleflight、退避
crates/prism-providers/   注册表、Demo、各厂商 module
crates/prism-storage/     SQLite 仓储、迁移
crates/prism-security/    OS credential store
packages/shared-types/    生成的 DTO/schema（M0 确定生成方案）
fixtures/providers/       脱敏 fixture
scripts/                  开发辅助
```
不提前创建每个厂商的独立 crate，达到规模后再拆分；CLI、网关、路由、配置适配和 Harness 均待相应版本新增。

## 领域实体与不变量
- ProviderId：稳定字符串；AccountId：UUID；Account：provider_id、alias、enabled、credential_ref、plan_label、created_at。凭据引用是不可直接使用的标识，不是凭据。
- Capability：`quota_read`、`balance_read`、`usage_history_read`、`inference`（未来，默认 denied）、`config_switch`（未来）。每项记录 support/evidence/auth method、允许的协议及限制。读取权限与推理权限独立。
- QuotaSnapshot：account_id、observed_at、source_kind、freshness、windows[]、balances[]、warnings[]、schema_version。source_kind = official_api / official_cli / authorized_experimental / estimated / demo。失败信息单独存储，不能覆盖最后一次成功快照。
- QuotaWindow：window_id（稳定）、pool_id（可选共享池）、label、scope（account/model/tool）、unit、period、used/limit/remaining、reported_remaining_percent、reset_at、next_recovery_at、observed_at、precision；值均可空。时间 UTC。Period = rolling(seconds) / fixed / billing / lifetime / unknown。Unit = token / request / credit / percent / currency(ISO code) / custom。共享 pool 不重复累计。
- Balance：当前 DTO 为可空 decimal string amount、currency 和可空 kind（total/granted/topped_up）；缺失金额不可当成零。快照可选 `balanceSufficient` 表示厂商报告的 API 余额是否足够。旧快照缺失新字段按未知读取。目标还包括 scope、observed_at、source。货币和 Credits 独立；整数计数用 u64 或明确 decimal，避免 f64 精度损失；比例可用有界浮点或定点值，检查 0..100。
- RefreshState：last_attempt_at、last_success_at、reason、retry_after、in_flight。ErrorKind：auth / permission / rate_limit / network / timeout / schema / unsupported / storage / cancelled / unknown。
- Future: ModelDeployment、InferenceCapability、ClientProfile、RoutePolicy、UsageEvent、Reservation（见 EVOLUTION）。仅文档预留，不实现。

## 适配器接口

当前 Demo 使用同步 `QuotaProvider::fetch_overview`，DeepSeek 与 OpenRouter 使用独立的同步 `CredentialedQuotaProvider::fetch_quota(&SecretValue)`。静态 registry 分别管理两类适配器；`quota_read` 与 `balance_read` 独立，DeepSeek 不声明配额窗口能力。应用服务在凭据库取得短期密钥后调用后者；超时和固定目的地由共享 HTTP 层控制。以下异步接口仅为后续目标，尚未实现：
```rust
#[async_trait::async_trait]
pub trait QuotaProvider: Send + Sync {
    fn metadata(&self) -> ProviderMetadata;
    fn capabilities(&self) -> ProviderCapabilities;
    async fn validate(&self, account: &AccountContext) -> Result<(), ProviderError>;
    async fn fetch_quota(&self, account: &AccountContext) -> Result<QuotaSnapshot, ProviderError>;
}
```
目标 AccountContext 提供短生命周期 secret accessor、受限 HTTP client、取消信号和时钟；不把已存凭据读回 UI。未来 `InferenceProvider` 独立于 `QuotaProvider`，禁止通过扩展一个巨型 trait 耦合。

## 数据库存储
SQLite 单库，开启 foreign_keys，WAL 在目标平台验证；单写入队列/阻塞线程，禁止阻塞 Tokio runtime。迁移事务化，备份不含 keychain secret。

| 表 | 关键字段 / 约束 |
|---|---|
| accounts | id PK, provider_id, alias, credential_ref, enabled, plan_label, created_at |
| quota_snapshots | id PK, account_id FK, observed_at, source, schema_version, normalized_json；索引(account_id, observed_at DESC) |
| refresh_state | account_id PK/FK, last_attempt, last_success, error_kind, retry_after |
| settings | key PK, typed JSON value, updated_at |
| notification_state | account_id, window_id, cycle_fingerprint, threshold, last_sent; 唯一组合 |
| subscriptions（P1） | id, account_id, price_decimal, currency, renewal_at, billing_interval |

当前 SQLite 保存账户及最近成功规范化快照。Demo 不随启动或刷新自动注入：仅在用户通过空态「加载 Demo 数据」显式调用 `load_demo` 时临时写入供本次会话预览，`remove_demo` 可立即清除；应用启动时还会清除旧版本遗留的 Demo 账户，Demo 不写入真实历史。不保存原始 HTTP 响应或密钥。新账户和首个快照事务写入；刷新只更新仍存在的账户，避免删除竞争后重建。凭据删除与 SQLite 删除不能原子化，可恢复操作记录和重试尚未实现。上述其他表及 v0.2 历史策略是目标，不代表均已创建。

## IPC 设计
当前 IPC 使用 `PublicError { code, message }` 和生成的 DTO。已实现命令：`get_overview`、`get_refresh_status`、`get_settings`、`update_settings`、`refresh`、`refresh_account`、`list_providers`、`list_accounts`、`get_account`、`add_account`、`connect_provider`、`update_account`、`remove_account`、`load_demo`、`remove_demo`、`open_main_view`、`set_panel_pinned`、`hide_panel`、`show_dashboard`。`update_settings` 将校验后的 `AppSettings`（默认中文、5 分钟刷新、15% 阈值、通知开启）写入 SQLite `settings` 表并广播 `settings://changed`；`refresh_account` 只刷新指定账户（复用 `prism-scheduler` 逐账户退避）；`open_main_view` 显示主窗口并广播 `navigate://view`（overview/settings/connect）。Tauri 启动线程在启动时刷新一次，随后按持久化刷新周期自动刷新并广播 `refresh://state`、`quota://updated`。事件 `settings://changed`、`navigate://view` 与既有 `quota://updated`、`refresh://state`、`accounts://changed` 一并构成窗口同步通道。`connect_provider(provider_id, alias, api_key)` 统一用于所有真实供应商的新密钥提交（适配器 ID 见 `docs/PROVIDERS.md`，例如 `kimi-code-cn`、`minimax-global`、`mimo-token-plan`），不提供已保存密钥读取。`load_demo` / `remove_demo` 是显式 Demo 预览入口，启动与刷新路径不会自动生成 Demo 账户。以下为建议契约，未列为已实现的命令和扩展错误字段仍是目标：
| Command | 入参 | 出参 |
|---|---|---|
| list_providers | none | ProviderSummary[] |
| list_accounts | none | AccountSummary[] |
| get_account | account_id | AccountDetail（summary + snapshot + evidence；无 secret，credentialRef 与 list_accounts 同口径；不存在返回 account_not_found） |
| add_account | provider_id, alias, auth_input | AccountSummary（无 secret） |
| update_account | account_id, patch | AccountSummary |
| remove_account | account_id | operation result |
| validate_account | account_id | ValidationResult |
| get_overview | none | OverviewDto |
| refresh_accounts | account_ids? | RefreshAccepted（operation ID） |
| get_settings / update_settings | none / patch | Settings |
| load_demo / remove_demo | none | Overview（已实现；显式加载/移除会话语义 Demo 账户） |

事件 `quota://updated`（account_id, revision）、`refresh://state`、`accounts://changed`；事件只做 UI 失效通知，UI 查询最新 DTO。首次订阅后获取最新 revision，处理乱序。IPC 权限限制到本地窗口，不开放任意 shell、文件路径、网络 URL 或凭据读取。UI 无法调用未来网关。

## 刷新时序
```mermaid
sequenceDiagram
 participant U as UI/Timer
 participant S as Scheduler
 participant P as Provider
 participant K as Credential Store
 participant D as SQLite
 U->>S: refresh(account)
 S->>S: check cooldown & singleflight
 S->>K: resolve credential reference
 S->>P: fetch quota (deadline)
 alt Valid snapshot
  P-->>S: normalized data
  S->>D: transaction snapshot + state
  S-->>U: updated revision
 else Failed
  P-->>S: classified error
  S->>D: update attempt state only
  S-->>U: stale cached data + reason
 end
```
当前手动刷新串行处理账户，并以进程级 singleflight 防止重复刷新；某账户失败不会阻止后续账户，旧快照保留并显示总览级 stale/错误。以上时序中的 scheduler 集成、逐账户状态、睡眠恢复、Retry-After、自动退避、取消和真实通知仍未接入。日志不得包含 key 或原始响应。

## 可演进性
提供稳定只读 `QuotaReader` / `AccountCatalog`，将来源与授权能力纳入领域；未来路由复用它们，而不是读取 UI 或 SQL 私有表。未来 daemon 是否拆分、进程 IPC、插件 ABI 在阶段门重新评估。详见 EVOLUTION。
