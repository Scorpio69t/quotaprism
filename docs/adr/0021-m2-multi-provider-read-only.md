# ADR-0021：M2 多供应商只读用量/余额适配器

- 状态：Accepted，适配器 Experimental
- 日期：2026-12-17

## 背景

用户同时购买 MiMo、MiniMax、Kimi、GLM 等主流编程/API 套餐，希望在不调用模型的前提下用统一界面查看各家的余额与套餐窗口。此前只有 DeepSeek 余额与 OpenRouter Key 用量两个适配器，连接页也硬编码为两个供应商。参考 cc-switch 的已验证端点与各供应商官方文档后，需要把连接流程与供应商适配层扩展为数据驱动、可按地区区分账号体系的结构。

## 决策

- 连接页目录（`connectProviders`）列出 8 个可选的只读供应商入口；国内/国际账号体系独立的供应商在表单内提供“账号站点”单选，默认国内站，提交时映射到独立的适配器 ID。国际站与国内站密钥、主机互不复用，不做跨站回退。
- IPC 由专用命令合并为 `connect_provider(provider_id, alias, api_key)`；`AccountService` 继续先验证再写凭据库，UI 不读取已保存密钥。所有新适配器继续使用固定 HTTPS 主机、禁止 redirect、15 秒超时、512 KiB 响应上限和脱敏 `PublicError`。
- 适配器与规范化：
  - **Xiaomi MiMo 余额**（`mimo-balance`）：`GET https://api.xiaomimimo.com/v1/platform/balance`，Bearer `sk-` Key；`total_available → Total`、`gift_balance → Granted`、`cash_balance → ToppedUp`，`balance_sufficient = is_available`；金额保留十进制字符串，不生成百分比。`frozen_balance`/`credit_*` 暂不映射到现有的三种余额类别。
  - **MiMo Token Plan**（`mimo-token-plan`）：`GET https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan`，Bearer `tp-` Key；`quota.total/used/remaining_credits` 作为唯一 `Credit` 窗口，`period.end_at`（UTC，`YYYY-MM-DD HH:mm:ss`）作为 `reset_at`；仅当总额度大于 0 时计算百分比。
  - **MiniMax M Plan**（`minimax-cn` / `minimax-global`）：`GET https://api.minimax.cn|api.minimax.io/backend/account/token_plan/remains_percent`，Bearer 订阅 Key；只读取 `model_remains[model_name="general"]`，状态 3 表示该窗口不适用并省略，`used/total` 百分比归一化为 0–100 的已用/剩余百分比，`end_time`/`weekly_end_time` 毫秒时间戳转 UTC；`base_resp` 1016 → `auth_required`、1003 → `permission_denied`、其他 → `provider_error`。
  - **Kimi Code**（`kimi-code-cn` / `kimi-code-global`）：`GET https://api.kimi.com|api.kimi.ai/coding/v1/usages`，Bearer Kimi Code Key；兼容旧形态 `limits[].detail`（5 小时计数）+ 顶层 `usage`（周池）和新形态 `usages.limit_5h/limit_7d/limit_month_total/limit_month_code`（0–1 比率）；窗口缺失即省略，全部缺失返回 `no_active_plan`。
  - **Kimi Open Platform**（`kimi-open-platform-cn` / `kimi-open-platform-global`）：`GET https://api.moonshot.cn|api.moonshot.ai/v1/users/me/balance`，Bearer API Key；国内站 CNY、国际站 USD；`available → Total`、`voucher → Granted`、`cash → ToppedUp`；现金余额可为负；不推断 `balance_sufficient`。
  - **GLM Coding Plan**（`glm-coding-cn` / `glm-coding-global`）：`GET https://open.bigmodel.cn|api.z.ai/api/monitor/usage/quota/limit`，`Authorization` 直接放原始 Key（无 Bearer）；`TOKENS_LIMIT`/`CREDIT_LIMIT` 按 `unit: 3` → 5 小时、`unit: 6` → 周窗口，缺失/未知单位按重置时间顺序回退；`TIME_LIMIT` → MCP 月用量；`percentage` 为已用百分比；识别业务错误中的“无 Coding Plan”并返回 `no_active_plan`。
  - 5 小时窗口统一使用 `Period::Rolling { seconds: 18000 }`，周/月窗口使用 `Period::Fixed`；没有可靠计数的窗口只输出 `Unit::Percent` 的 `used_percent`/`remaining_percent`，不编造 `used/limit/remaining` 数值。
- **未纳入单一 API Key 模型的请求**：通义千问/百炼的 Coding Plan 与 Token Plan 额度官方只提供控制台页面或需控制台会话（百炼 CLI 控制台网关）/阿里云 OpenAPI AK-SK；腾讯混元 TokenHub 的套餐额度位于云 API `tokenhub.tencentcloudapi.com`，需要 SecretId/SecretKey 的 TC3 签名。二者继续在连接页标记为 Planned，并说明原因；不伪造 API Key 端点、不解析浏览器凭据。多字段凭据（AK/SK）支持需单独设计后再接入。
- UI 新增供应商标记颜色与区域单选（`fieldset`/原生 radio）；连接错误新增 `no_active_plan`、`provider_error` 中文/英文文案；账号列表按适配器 ID 显示对应颜色标记。
- 证据目录：`ProviderEvidenceCatalog` 将 Kimi Code、Kimi Open Platform、MiniMax、GLM、MiMo 余额、MiMo Token Plan 标记为 Experimental，更新官方/工具来源 URL 与说明；保留 2026-12-01 Kimi CLI `/usage` 触顶 smoke 记录，但明确适配器本身的授权 smoke 仍待验证。

## 后果与限制

- 每个新适配器均有离线 fixture、正常/异常/缺失/零值/无套餐/错误脱敏/主机与请求头测试；提供 `#[ignore]` 的真实授权 smoke（环境变量见 `docs/PROVIDERS.md`），不会在 CI 访问真实上游。
- 所有新适配器保持 Experimental，直到用户用各平台真实账户完成连接与刷新 smoke；不将社区工具来源（cc-switch / 论坛说明）单独视为已验证。
- 系统凭据库、调度器与失败保留旧快照机制沿用现有实现；真实账户的自动刷新与通知展示仍需逐家验证。Qwen 与腾讯混元/TokenHub 的 AK/SK 或控制台会话接入、StepFun/SiliconFlow 等其他供应商留待后续里程碑。
