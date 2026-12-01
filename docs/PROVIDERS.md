# Provider SDK 与接入规范

## 证据驱动的能力矩阵
所有以下候选均未使用真实账号进行验证；路径来自公开资料或此前社区调研，仅为研究线索，不能直接当作已稳定可用的 API。M1/M2 按照官方文档、平台规则、账户授权和脱敏实测逐个确认。

| Provider | 目标能力 | 调研线索 | 优先级 | 状态 |
|---|---|---|---|---|
| Demo | 模拟窗口及余额 | 本地内存，无网络或凭据；名称和数值为虚构示例 | M0 | 实现（非真实 Provider） |
| Kimi Open Platform | 账户余额（不表示推理配额） | 官方 `/v1/users/me/balance`，国内/海外 host 独立，需用户授权 API Key | P0 | Evidence only；未授权 smoke |
| Kimi Code | 套餐窗口/剩余/恢复 | 官方会员文档 + 2026-12-01 本地 CLI smoke；已确认 7 天周额度触顶，具体剩余/重置待脱敏展示 | P0 | Verified（无精确剩余） |
| MiniMax | M Plan/Token Plan 5h+weekly quota | 官方 M Plan usage/plan docs；`/v1/token_plan/remains` 待授权响应验证 | P0 | Evidence only；未 authorized smoke |
| GLM Coding | Coding Plan 配额/支持工具/MCP | 官方 Coding Plan quickstart 与专用 endpoint；Key 类型待授权验证 | P0 | Evidence only；未 authorized smoke |
| DeepSeek | API 余额（币种/现金/赠送余额） | 官方 `/user/balance` 文档方向待 page 固定；需授权 API Key smoke | P0 | Evidence only；未 authorized smoke |
| Codex | 订阅 allowance/credits/API-key billing | 官方 Codex pricing 与 usage dashboard；动态模型/任务消耗和当前 reset 待授权验证 | P0 | Evidence only；未 authorized smoke |
| Claude Code | 订阅共享/Console PAYG/API 配额 | 官方订阅与 API 计费文档；实时剩余/重置待授权验证 | P0 | Evidence only；未 authorized smoke |
| MiMo / 百炼 / 火山 / Step / OpenCode Go | Plan、credits 等 | 独立调研 | P1 | Planned |
| OpenRouter | Key/工作区限额、预算、usage | 官方 `/api/v1/key` 与 usage accounting；需授权 Key | P1 | Evidence only；未 authorized smoke |
| 硅基流动 | 余额、消费、用量等级 | 官方财务/用量文档；余额 API 与实时结构待授权验证 | P1 | Evidence only；未 authorized smoke |
| New API | 余额、消费 | 使用硅基流动部署实例时核对官方管理 API；无统一公共 endpoint | P1 | Planned |
| Cursor / Gemini / Copilot / Qoder | 可提供的额度指标 | 官方文档和授权 | P2 | Planned |
| Custom | 用户声明的 JSON 读取契约 | 后续 allowlist、schema 与 SSRF 防护 | P2 | Planned |

不假定每个账户具有 5h / weekly 两个窗口。Kimi 等套餐规则可能随版本/地区/新老计划变化。实际响应和官方语义优先。

## 当前 Kimi evidence

- Kimi Open Platform 在公开文档中提供 `/v1/users/me/balance`：返回 available、voucher 和 cash 余额及平台余额单位。国内站和国际站的 API Key 不可混用，响应是余额，不是剩余推理配额。
- Kimi Code 会员文档确认登录设备和 API Key 共享订阅额度、新会员保留 5 小时滚动频率窗口、老会员仍可能保留周窗口、月/周额度和加油包。公开文档未提供可直接用于所有会员档位的稳定 quota JSON endpoint；因此状态保持 Planned。
- 2026-12-01 已使用用户授权的旧 Kimi Token Plan/API Key 执行本地 Kimi CLI `kimi -p "/usage"` smoke；CLI 确认账户已达 7 天周额度上限。未记录或提交 Key、日志、账户名、精确剩余或重置时间。该验证只证明 Kimi Code Key 可调用、并确认触顶状态，不是精确配额数据。
- MiniMax M Plan 官方文档确认共享 5 小时与 7 天窗口、图像/视频只受周窗口约束、M Plan Key 与标准 pay-as-you-go Key 不可互换；不生成猜测的 `/v1/token_plan/remains` 响应 fixture。
- Z.AI 官方文档将个人 Coding Plan、团队 Coding Plan 与标准 API Key 分开管理；Coding Plan 支持 Anthropic、OpenAI Chat Completions 和 OpenAI Responses 专用 Base URL，并限制在官方支持工具内使用。配额状态与实时返回结构仍待 authorized smoke，保持 Planned。
- DeepSeek 官方文档确认 OpenAI/Anthropic 兼容 API 与余额查询方向；余额是 currency + total/granted/topped_up 字段，不是推理配额百分比。当前保留脱敏 fixture 和 normalized 结构，待授权 `/user/balance` smoke 确认状态。
- Claude 官方文档确认 Pro/Max/Ultra 订阅与 Claude/Claude Code 共享额度，Console/API credits 与订阅配额分开计费；实时剩余和重置仍待授权账户验证，保持 Evidence only。
- OpenRouter 官方 limits 文档确认 `GET /api/v1/key` 可返回 key limit、remaining、budgets、usage 和 reset；实时授权响应及精确 schema 待 smoke，保持 Evidence only。
- SiliconFlow 官方文档确认充值、费用账单、月消费用量等级和动态限流；稳定公开余额 API 与实时响应 schema 往授权账户验证，保持 Evidence only。
- Codex 官方 pricing 文档确认 ChatGPT 订阅 allowance、可选 credits/PAYG 和独立 API Key billing；任务消耗随模型、上下文、工具和云/本地模式变化，不应固定为消息上限或百分比。真实当前 allowance/reset 需授权 dashboard 或官方可用接口 smoke。
- 当前仓库没有真实账户、API Key 或 authorized smoke；只有脱敏 fixture、响应字段映射和状态证据。不得把 docs/、member/console 数据或社区抓包未授权接口标记为 verified。

当前 Demo 使用与桌面窗口相同的 Rust DTO，并以字符串传输计数和金额。同步 trait 是离线阶段的最小接口，真实适配前需要补充异步、取消、超时、认证与验证能力，见 [ADR-0002](adr/0002-m0-demo-contract.md)。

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
