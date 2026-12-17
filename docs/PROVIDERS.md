# Provider SDK 与接入规范

## 证据驱动的能力矩阵

除表中明确标注的 Kimi Code CLI 验证、DeepSeek Windows 有限授权验证外，其余真实账户适配器均基于官方文档（或明确标注的官方插件/社区工具端点）实现，但尚未完成对应账户的授权实测。资料来自公开文档或此前调研，不能直接当作已稳定可用的 API；未经授权 smoke 的适配器保持 Experimental。

| Provider（适配器 ID） | 目标能力 | 调研线索 / 端点 | 优先级 | 状态 |
|---|---|---|---|---|
| Demo | 模拟窗口及余额 | 本地内存，无网络或凭据；名称和数值为虚构示例；仅用户显式加载时进入本次会话 | M0 | 实现（非真实 Provider；不随启动/刷新注入，重启清理） |
| Kimi Open Platform<br>`kimi-open-platform-cn` / `-global` | 账户余额（不表示推理配额） | 官方文档：`GET https://api.moonshot.cn/v1/users/me/balance`（CNY）/ `https://api.moonshot.ai/v1/users/me/balance`（USD），Bearer API Key；两站账号与 Key 独立 | P0 | Experimental 适配器；授权 smoke 待验证 |
| Kimi Code<br>`kimi-code-cn` / `-global` | 套餐 5 小时/周/月窗口 | 官方会员文档 + 2026-12-01 本地 CLI smoke；`GET https://api.kimi.com/coding/v1/usages`（国内）/ `https://api.kimi.ai/coding/v1/usages`（海外），兼容旧 `limits/usage` 与新 `usages[]` 比率；端点来源为 cc-switch 与 Kimi 论坛说明 | P0 | Experimental 适配器；CLI 触顶已验证；适配器授权 smoke 待验证 |
| MiniMax M Plan<br>`minimax-cn` / `-global` | 5h + weekly 已用百分比 | 官方 M Plan 用量文档：`GET https://api.minimax.cn/backend/account/token_plan/remains_percent`（国内）/ `https://api.minimax.io/backend/account/token_plan/remains_percent`（国际），Bearer 订阅 Key；只取 `model_remains[general]` | P0 | Experimental 适配器；授权 smoke 待验证 |
| GLM Coding Plan<br>`glm-coding-cn` / `-global` | 5h/周额度 + MCP 月用量 | 官方 `zai-coding-plugins` 的 `glm-plan-usage` 插件与 Coding Plan 文档：`GET https://open.bigmodel.cn/api/monitor/usage/quota/limit`（国内）/ `https://api.z.ai/api/monitor/usage/quota/limit`（国际），`Authorization` 为原始 Key（无 Bearer） | P0 | Experimental 适配器；授权 smoke 待验证 |
| DeepSeek<br>`deepseek` | API 余额（币种/充值/赠送余额） | [官方 `GET /user/balance`](https://api-docs.deepseek.com/api/get-user-balance/) | P0 | Experimental；Windows 真实授权连接、重启读取及刷新通过 |
| Xiaomi MiMo 余额<br>`mimo-balance` | 现金/赠金/总可用余额 | 官方文档：`GET https://api.xiaomimimo.com/v1/platform/balance`，Bearer 普通 `sk-` Key；`is_available` 与 `balance_infos[]`（cash/gift/frozen/credit/total） | P0 | Experimental 适配器；授权 smoke 待验证 |
| Xiaomi MiMo Token Plan<br>`mimo-token-plan` | 周期积分总额/已用/剩余 | 官方文档：`GET https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan`，Bearer Token Plan `tp-` Key；`period.end_at` 为 UTC；`quota` 为整数积分 | P0 | Experimental 适配器；授权 smoke 待验证 |
| 通义千问 / 百炼 | Coding Plan / Token Plan 额度 | 官方 Coding Plan FAQ 说明额度仅在控制台查看；百炼 CLI 的 `usage coding-plan` / `usage token-plan` 使用控制台会话网关，官方 OpenAPI 方案需阿里云 AK/SK（`GetTokenPlanPackage` 等） | P1 | Planned（不适用单一 API Key；需控制台会话或 AK/SK） |
| 腾讯混元 / TokenHub | Token Plan 套餐额度/积分 | 官方云 API `tokenhub.tencentcloudapi.com`（Action `DescribeTokenPlan*`、`DescribeTokenPlanPersonal` 等），2026-03-22 版本，需要 SecretId/SecretKey 的 TC3-HMAC-SHA256 签名；`thcli` 同样依赖账号级凭证 | P1 | Planned（需 AK/SK 的云 API 签名，尚待多字段凭据设计） |
| Codex | 订阅 allowance/credits/API-key billing | 官方 Codex pricing 与 usage dashboard；动态模型/任务消耗和当前 reset 待授权验证 | P0 | Evidence only；未 authorized smoke |
| Claude Code | 订阅共享/Console PAYG/API 配额 | 官方订阅与 API 计费文档；实时剩余/重置待授权验证 | P0 | Evidence only；未 authorized smoke |
| OpenRouter<br>`openrouter` | API Key 限额、用量、免费模型等级计数 | 官方 `GET /api/v1/key`；账户余额和有效预算不在当前展示范围 | P1 | Experimental 适配器；真实授权 smoke 待验证 |
| 硅基流动 | 余额、消费、用量等级 | 官方财务/用量文档；余额 API 与实时结构待授权验证 | P1 | Evidence only；未 authorized smoke |
| New API | 余额、消费 | 使用硅基流动部署实例时核对官方管理 API；无统一公共 endpoint | P1 | Planned |
| Cursor / Gemini / Copilot / Qoder | 可提供的额度指标 | 官方文档和授权 | P2 | Planned |
| Custom | 用户声明的 JSON 读取契约 | 后续 allowlist、schema 与 SSRF 防护 | P2 | Planned |

不假定每个账户具有 5h / weekly 两个窗口。Kimi、MiniMax、GLM 等套餐规则可能随版本/地区/新老计划变化；实际响应和官方语义优先。所有百分比窗口只展示服务商明确返回/可由返回总量推导的百分比，不编造计数；余额类适配器不生成百分比。

## 多供应商适配器（2026-12-17）

连接页提供 8 个入口：DeepSeek、OpenRouter、Kimi Code、Kimi Open Platform、MiniMax M Plan、GLM Coding Plan、Xiaomi MiMo（余额）、MiMo Token Plan。其中 Kimi Code / Kimi Open Platform / MiniMax / GLM Coding Plan 在表单内选择“国内站 / 国际站”（默认国内站），分别调用各自区域主机。两站账号体系与 Key 独立，混用只会得到 401，不做跨站重试。设计决策见 [ADR-0021](adr/0021-m2-multi-provider-read-only.md)。

- **错误与空状态**：HTTP 401/403/429/5xx 沿用统一脱敏错误；业务错误单独映射。GLM 业务响应 `success=false` 且文案表明不存在 Coding Plan 时返回 `no_active_plan`（按量付费 Key 常见）；MiniMax `base_resp` 1016 → `auth_required`、1003 → `permission_denied`、其他非零码 → `provider_error`；Kimi Code 无任何窗口时返回 `no_active_plan`。缺失窗口/字段不按 0 处理；所有错误信息不包含响应体、Key 或账户数据。
- **MiMo 余额**：只展示 `total_available`（Total）、`gift_balance`（Granted）、`cash_balance`（ToppedUp），保留字符串精度与 `is_available`；`frozen_balance`、授信额度暂不映射到现有三种余额类别，也不据此推算可用余额。
- **MiMo Token Plan**：`total_credits`/`used_credits`/`remaining_credits` 构成一个 `Credit` 窗口，`period.end_at`（UTC）作为 `resetAt`；总额度为 0 时保留原始计数但百分比保持未知；`used` 或 `remaining` 超过总额度时拒绝响应。使用 `tp-` Key，误用 `sk-` Key 会得到 401 提示。
- **MiniMax M Plan**：5 小时与周窗口的 `used/total` 百分比均换算为 100% 基准的 `usedPercent`/`remainingPercent`；`status=3` 表示该档位无此限制并省略窗口；重置时间取 `end_time`/`weekly_end_time` 毫秒时间戳。只读取 `general` 池。
- **Kimi Code**：旧套餐响应为 `limits[].detail`（5h 计数）+ 顶层 `usage`（周池），新套餐为 `usages.limit_5h` / `limit_7d` / `limit_month_total` / `limit_month_code` 的 `used_ratio`（0–1）与 `reset_time`；两者都归一化为百分比窗口，缺失的字段不会补 0。
- **Kimi Open Platform**：`available_balance`/`voucher_balance`/`cash_balance` 分别映射 Total/Granted/ToppedUp；国内站单位 CNY，国际站单位 USD；现金余额可为负；响应不提供可用性布尔值，`balanceSufficient` 保持未知。
- **GLM Coding Plan**：`TOKENS_LIMIT`/`CREDIT_LIMIT` 按 `unit=3` → 5 小时窗口、`unit=6` → 周窗口；未知或缺失单位按重置时间升序回退填充；`percentage` 按已用百分比处理；`TIME_LIMIT` 作为 MCP 月用量窗口。`Authorization` 直接放 Key，不加 `Bearer `。
- **真实授权 smoke（手动 opt-in，不运行于 CI）**：每个适配器提供 `#[ignore]` 测试，只读一次并仅断言结构化结果，不打印响应、Key 或账户信息。示例（PowerShell 隐藏输入后设置对应环境变量）：

| 环境变量 | 测试名 | 适配器 |
|---|---|---|
| `KIMI_CODE_CN_API_KEY` | `authorized_kimi_code_cn_live_smoke` | Kimi Code（国内） |
| `KIMI_CODE_GLOBAL_API_KEY` | `authorized_kimi_code_global_live_smoke` | Kimi Code（国际） |
| `KIMI_OPEN_PLATFORM_CN_API_KEY` | `authorized_kimi_open_platform_cn_live_smoke` | Kimi Open Platform（国内） |
| `KIMI_OPEN_PLATFORM_GLOBAL_API_KEY` | `authorized_kimi_open_platform_global_live_smoke` | Kimi Open Platform（国际） |
| `MINIMAX_CN_API_KEY` | `authorized_minimax_cn_live_smoke` | MiniMax M Plan（国内） |
| `MINIMAX_GLOBAL_API_KEY` | `authorized_minimax_global_live_smoke` | MiniMax M Plan（国际） |
| `GLM_CODING_CN_API_KEY` | `authorized_glm_coding_cn_live_smoke` | GLM Coding Plan（国内） |
| `GLM_CODING_GLOBAL_API_KEY` | `authorized_glm_coding_global_live_smoke` | GLM Coding Plan（国际） |
| `MIMO_BALANCE_API_KEY` | `authorized_mimo_balance_live_smoke` | Xiaomi MiMo 余额 |
| `MIMO_TOKEN_PLAN_API_KEY` | `authorized_mimo_token_plan_live_smoke` | MiMo Token Plan |

## 当前供应商 evidence

- Kimi Open Platform 公开文档提供 `/v1/users/me/balance`：返回 available、voucher 和 cash 余额及平台余额单位；国内站（`platform.kimi.com`，CNY）与国际站（`platform.kimi.ai`，USD）的 API Key 完全独立，混用返回 401。该响应是余额，不是剩余推理配额。适配器已实现，授权 smoke 待验证。
- Kimi Code 会员文档确认登录设备和 API Key 共享订阅额度、5 小时滚动频率窗口、周/月额度与加油包；`/coding/v1/usages` 由 cc-switch 等社区工具与 Kimi 论坛说明记录，官方文档未将其描述为稳定公开 API，因此保持 Experimental。2026-12-01 已使用用户授权的旧 Kimi Token Plan/API Key 执行本地 Kimi CLI `kimi -p "/usage"` smoke，仅确认账户已达 7 天周额度上限；未记录或提交 Key、日志、账户名、精确剩余或重置时间。适配器同时解析旧 `limits/usage` 与新 `usages[]` 两种响应。
- MiniMax 官方 M Plan 用量文档（国内 `platform.minimax.cn`，国际 `platform.minimax.io`）给出 `GET /backend/account/token_plan/remains_percent` 与完整响应字段：`model_remains[]` 只包含 `general` 池，5 小时/周窗口使用 `used/total` 百分比与状态 1/2/3，`base_resp.status_code` 0/1016/1003。注意这与此前社区工具使用的旧 `/v1/api/openplatform/coding_plan/remains` 字段不同，本适配器以官方文档为准；按量付费 Key 与订阅 Key 不可互换。
- Z.AI / 智谱官方 `zai-coding-plugins` 仓库的 `glm-plan-usage` 插件脚本调用 `GET /api/monitor/usage/quota/limit`（`open.bigmodel.cn` / `api.z.ai`），`Authorization` 直接为 Key；cc-switch 进一步记录了 `limits[]` 中 `unit=3`（5 小时）、`unit=6`（周）、`percentage` 为已用百分比，以及按量账户返回业务错误 `当前用户不存在coding plan`。适配器按这些证据实现并保持 Experimental。
- Xiaomi MiMo 官方文档分别描述余额接口（普通 `sk-` Key，`is_available`、`balance_infos[]` 的 cash/gift/frozen/credit/total 字段，固定两位小数字符串）与 Token Plan 接口（`tp-` Key，`quota.total/used/remaining_credits` 整数、UTC `period`、`401` 为 Key 无效或误用 `sk-` Key、`403` 为地区/风控限制）。两者为不同的 Key 与主机，分别作为独立供应商入口。
- DeepSeek 官方余额文档描述 `is_available`、`balance_infos[]` 与每个币种的 total/granted/topped_up 余额；实验性适配器保留各金额的原始十进制字符串并分别展示。缺失金额显示未报告，零保留为零，拒绝无效或负数金额；不生成配额窗口或百分比。Windows 真实授权连接、重启读取和刷新已验证，见 [ADR-0020](adr/0020-m2-deepseek-read-only.md)。
- OpenRouter 实验性适配器通过官方 `GET /api/v1/key` 读取当前 Key 的限额、剩余额度、累计及日/周/月用量与可用的免费模型等级计数。Key 限额不是账户余额；累计 `usage` 不是当前周期限额的已用值；所有百分比保持未知。具体映射见 [ADR-0019](adr/0019-m2-openrouter-read-only.md)。
- 通义千问/百炼：官方 Coding Plan FAQ 说明额度仅可在控制台查看；百炼 CLI 的 `bl usage coding-plan` / `token-plan` 依赖控制台会话（`auth: console`，来自阿里云 OAuth 或导入的控制台 token），OpenAPI 路径需阿里云 AccessKey 签名。腾讯混元/TokenHub：官方云 API 文档与 `thcli plan` 使用 TC3-HMAC-SHA256 签名，需要 SecretId/SecretKey（或 OAuth 临时凭证）；套餐额度由 `DescribeTokenPlan*` 返回 `SubPackageBalance`。两者均不适合以单一 API Key 作为凭据，继续保持 Planned，待设计多字段凭据后接入。
- Claude 官方文档确认 Pro/Max/Ultra 订阅与 Claude/Claude Code 共享额度，Console/API credits 与订阅配额分开计费；实时剩余和重置仍待授权账户验证，保持 Evidence only。Codex 官方 pricing 文档确认 ChatGPT 订阅 allowance、可选 credits/PAYG 和独立 API Key billing；实时 allowance/reset 需授权验证，保持 Evidence only。SiliconFlow 官方文档确认充值、费用账单、月消费用量等级和动态限流；稳定公开余额 API 仍待授权验证。
- 仓库不包含真实账户或 API Key。除已记录的授权验证外，不得把脱敏 fixture、社区资料或未经授权的接口标记为 verified。

## 认证与权限

首选正式 quota/balance API、明确支持的 OAuth、官方 CLI 暴露的只读数据；其次是平台允许的实验性接口（用户主动启用）。不自动抓浏览器 cookies、不模拟身份、不绕过验证码、反自动化或访问限制。官方 CLI 数据来源也需检查其许可和文件权限，不默认扫描所有本地凭据。每个适配器的能力状态：planned / verified / experimental / unsupported / disabled；推理 capability 独立记录，默认 denied。没有证据即 unknown/unsupported，不猜测。

## 每个适配器交付清单

1. `docs` 中记录官方链接、认证类型、地区、套餐、数据含义、更新时间、请求频率、验证日期及可选实验开关。记录支持与禁止的用途，不记录账户身份。
2. Provider module：metadata、capabilities、validate、fetch_quota、normalize、错误映射。禁止直接写数据库、发通知或生成 UI。
3. HTTP：固定 HTTPS 目的地、TLS 校验、超时、取消、响应体大小限制、受控 redirect（不跨 origin 发送授权头），不为查询而消耗生成额度。避免无边界重试。
4. Fixture：使用手造或完全脱敏的 JSON，包含正常、零、无分母、缺字段、多个窗口、滚动窗口、共享池、429、401、非 JSON 及 schema 演变。
5. Golden test：断言 normalized snapshot、时间、精度与来源标签；不在 CI 请求真实上游。真实 smoke test 手动 opt-in，避免输出响应或 Key。
6. 文档和 UI 标记实际支持的认证/账户/区域；验收通过才改为 verified。

## 数据映射示例（纯模拟）

```json
{
  "accountId": "00000000-0000-4000-8000-000000000001",
  "observedAt": "2026-11-26T08:00:00Z",
  "sourceKind": "demo",
  "windows": [
    {"windowId":"rolling-main","label":"5 h","unit":"request","period":{"kind":"rolling","seconds":18000},"used":32,"limit":100,"remaining":68,"resetAt":null,"nextRecoveryAt":"2026-11-26T10:00:00Z"},
    {"windowId":"weekly-extra","label":"Weekly","unit":"percent","reportedRemainingPercent":45,"period":{"kind":"fixed"},"resetAt":null}
  ],
  "balances": []
}
```

按真实 provider 语义区别 resetAt 与 nextRecoveryAt；不能用下一次恢复推断整窗清空。数值异常（负数、分母为零、越界、NaN）须拒绝或降级 unknown 并给 warning，不静默截断掩盖错误。真实 token 整数用无损 DTO（必要时 decimal string 防 JS 精度丢失）。

## 维护机制

Provider 接口失效后仅标记对应账户 stale/error，不影响其他厂商。用 capability registry 控制展示；维护测试 fixture、变更日志和最后验证日期。默认不加载第三方动态代码；未来可先采用经过审核的声明式适配，动态插件须单独设计签名、权限和沙箱。
