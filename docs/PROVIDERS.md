# Provider SDK 与接入规范

## 证据驱动的能力矩阵
除表中明确标注的 Kimi Code CLI 验证和 DeepSeek Windows 有限授权验证外，以下真实账户候选均未完成授权实测。资料来自公开文档或此前调研，不能直接当作已稳定可用的 API；M1/M2 按照官方文档、平台规则、账户授权和脱敏实测逐个确认。

| Provider | 目标能力 | 调研线索 | 优先级 | 状态 |
|---|---|---|---|---|
| Demo | 模拟窗口及余额 | 本地内存，无网络或凭据；名称和数值为虚构示例；仅用户显式加载时进入本次会话 | M0 | 实现（非真实 Provider；不随启动/刷新注入，重启清理） |
| Kimi Open Platform | 账户余额（不表示推理配额） | 官方 `/v1/users/me/balance`，国内/海外 host 独立，需用户授权 API Key | P0 | Evidence only；未授权 smoke |
| Kimi Code | 套餐窗口/剩余/恢复 | 官方会员文档 + 2026-12-01 本地 CLI smoke；已确认 7 天周额度触顶，具体剩余/重置待脱敏展示 | P0 | Verified（无精确剩余） |
| MiniMax | M Plan/Token Plan 5h+weekly quota | 官方 M Plan usage/plan docs；`/v1/token_plan/remains` 待授权响应验证 | P0 | Evidence only；未 authorized smoke |
| GLM Coding | Coding Plan 配额/支持工具/MCP | 官方 Coding Plan quickstart 与专用 endpoint；Key 类型待授权验证 | P0 | Evidence only；未 authorized smoke |
| DeepSeek | API 余额（币种/充值/赠送余额） | [官方 `GET /user/balance`](https://api-docs.deepseek.com/api/get-user-balance/) | P0 | Experimental；Windows 真实授权连接、重启读取及刷新通过 |
| Codex | 订阅 allowance/credits/API-key billing | 官方 Codex pricing 与 usage dashboard；动态模型/任务消耗和当前 reset 待授权验证 | P0 | Evidence only；未 authorized smoke |
| Claude Code | 订阅共享/Console PAYG/API 配额 | 官方订阅与 API 计费文档；实时剩余/重置待授权验证 | P0 | Evidence only；未 authorized smoke |
| MiMo / 百炼 / 火山 / Step / OpenCode Go | Plan、credits 等 | 独立调研 | P1 | Planned |
| OpenRouter | API Key 限额、用量、免费模型等级计数 | 官方 `GET /api/v1/key`；账户余额和有效预算不在当前展示范围 | P1 | Experimental 实现；真实授权 smoke 待验证 |
| 硅基流动 | 余额、消费、用量等级 | 官方财务/用量文档；余额 API 与实时结构待授权验证 | P1 | Evidence only；未 authorized smoke |
| New API | 余额、消费 | 使用硅基流动部署实例时核对官方管理 API；无统一公共 endpoint | P1 | Planned |
| Cursor / Gemini / Copilot / Qoder | 可提供的额度指标 | 官方文档和授权 | P2 | Planned |
| Custom | 用户声明的 JSON 读取契约 | 后续 allowlist、schema 与 SSRF 防护 | P2 | Planned |

不假定每个账户具有 5h / weekly 两个窗口。Kimi 等套餐规则可能随版本/地区/新老计划变化。实际响应和官方语义优先。

## 当前 Kimi evidence

- Kimi Open Platform 在公开文档中提供 `/v1/users/me/balance`：返回 available、voucher 和 cash 余额及平台余额单位。国内站和国际站的 API Key 不可混用，响应是余额，不是剩余推理配额。
- Kimi Code 会员文档确认登录设备和 API Key 共享订阅额度、新会员保留 5 小时滚动频率窗口、老会员仍可能保留周窗口、月/周额度和加油包。公开文档未提供可直接用于所有会员档位的稳定 quota JSON endpoint；应用适配仍为 Planned。
- 2026-12-01 已使用用户授权的旧 Kimi Token Plan/API Key 执行本地 Kimi CLI `kimi -p "/usage"` smoke；CLI 确认账户已达 7 天周额度上限。未记录或提交 Key、日志、账户名、精确剩余或重置时间。该验证只证明 Kimi Code Key 可调用、并确认触顶状态，不是精确配额数据。
- MiniMax M Plan 官方文档确认共享 5 小时与 7 天窗口、图像/视频只受周窗口约束、M Plan Key 与标准 pay-as-you-go Key 不可互换；不生成猜测的 `/v1/token_plan/remains` 响应 fixture。
- Z.AI 官方文档将个人 Coding Plan、团队 Coding Plan 与标准 API Key 分开管理；Coding Plan 支持 Anthropic、OpenAI Chat Completions 和 OpenAI Responses 专用 Base URL，并限制在官方支持工具内使用。配额状态与实时返回结构仍待 authorized smoke，保持 Planned。
- DeepSeek 官方余额文档描述 `is_available`、`balance_infos[]` 与每个币种的 total/granted/topped_up 余额；实验性适配器保留各金额的原始十进制字符串，并分别展示。缺失金额显示未报告，零保留为零，拒绝无效或负数金额；不生成配额窗口或百分比。此前 fixture 中的 `is_balance_enough` 和 `is_granted` 并非当前官方文档字段，已移除；Windows 真实授权连接和刷新已验证，见 [ADR-0020](adr/0020-m2-deepseek-read-only.md)。
- Claude 官方文档确认 Pro/Max/Ultra 订阅与 Claude/Claude Code 共享额度，Console/API credits 与订阅配额分开计费；实时剩余和重置仍待授权账户验证，保持 Evidence only。
- OpenRouter 实验性适配器通过官方 `GET /api/v1/key` 读取当前 Key 的限额、剩余额度、累计及日/周/月用量与可用的免费模型等级计数。Key 限额不是账户余额；累计 `usage` 不是当前周期限额的已用值；所有百分比保持未知。明确返回 `limit: null` 才标记无限额，缺失字段保持未知。免费模型计数按等级策略标记，部分账户或请求可能豁免；预算、BYOK 用量和有效预算当前不展示。具体映射见 [ADR-0019](adr/0019-m2-openrouter-read-only.md)。
- SiliconFlow 官方文档确认充值、费用账单、月消费用量等级和动态限流；稳定公开余额 API 与实时响应 schema 往授权账户验证，保持 Evidence only。
- Codex 官方 pricing 文档确认 ChatGPT 订阅 allowance、可选 credits/PAYG 和独立 API Key billing；任务消耗随模型、上下文、工具和云/本地模式变化，不应固定为消息上限或百分比。真实当前 allowance/reset 需授权 dashboard 或官方可用接口 smoke。
- 仓库不包含真实账户或 API Key。除已记录的授权验证外，不得把脱敏 fixture、社区资料或未经授权的接口标记为 verified。

Demo、DeepSeek 与 OpenRouter 使用相同的 Rust DTO；计数和已知金额以字符串传输，余额支持未知金额、币种和分类。Demo 通过 `load_demo` 显式载入、`remove_demo` 移除，应用启动时清理遗留 Demo 账户；真实账户不受影响。真实适配器使用同步凭据化 Provider trait，网络工作由 Tauri 阻塞线程执行；超时已实现，取消和调度器集成仍待完成，见 [ADR-0002](adr/0002-m0-demo-contract.md)、[ADR-0019](adr/0019-m2-openrouter-read-only.md) 与 [ADR-0020](adr/0020-m2-deepseek-read-only.md)。

### DeepSeek 实测与使用

用户在主窗口主动连接；仅向 `https://api.deepseek.com/user/balance` 发送只读请求，先验证再将 Key 写入系统凭据库，SQLite 仅保存引用和规范化快照。可用余额包含赠送与充值部分，不对它们重复求和。2026-12-01 用户在 Windows 上成功连接并查看余额；随后重启应用、执行手动只读刷新，并确认新快照已保存。验证记录不包含 Key、账户名称、金额或原始响应。真实账户删除及 macOS 未测试，失败保留旧快照的流程仍有既有测试限制。

`cargo test -p prism-providers authorized_deepseek_live_smoke -- --ignored` 使用当前进程的 `DEEPSEEK_API_KEY` 调用生产 Rust 适配器；密钥输入及清理示例见 [README](../README.zh-CN.md#实验性连接-deepseek)。该独立测试本次未运行；Windows UI 与刷新已实际调用同一适配器。完整生命周期及双平台验收前保持 Experimental。

### OpenRouter 实测与使用

用户在主窗口主动连接并输入密钥；成功验证后写入系统凭据库，再将规范化快照写入 SQLite。手动刷新各账户并保留失败账户的旧快照；目前错误与 stale 是总览级别，不是逐账户状态。移除账户需确认，跨凭据库和数据库的删除不能原子化；失败时按界面提示处理并重新连接。自动刷新、指数退避和 Retry-After 接入尚未完成。

`cargo test -p prism-providers authorized_openrouter_live_smoke -- --ignored` 使用当前进程的 `OPENROUTER_API_KEY` 调用生产 Rust 适配器；密钥输入和清理示例见 [README](../README.zh-CN.md#实验性连接-openrouter)。另有 `pnpm smoke:openrouter` 作为独立 Node 端点检查；其成功不等同于生产适配器或原生 UI 全流程通过。两者都只执行只读请求，不输出原始响应或密钥。没有授权实测时，保持 Experimental。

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
