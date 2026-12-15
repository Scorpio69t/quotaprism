# ADR-0008：M1 HTTPS 共用层与脱敏诊断

- 状态：Accepted
- 日期：2026-11-30

## 背景

M1 在接入真实 Provider 前，需要固定 HTTPS、超时、redirect、响应体和日志脱敏边界，避免后续各 Provider 单独实现不一致的网络安全策略。

## 决策

- 新增独立 `prism-http` crate，使用 `reqwest::blocking::Client`。
- 客户端只接受 HTTPS、固定允许 host 列表、有效绝对 URL 和无用户名/密码；默认禁用证书风险降级、禁止自动 redirect。
- 每个客户端配置超时和最大响应体；超时、TLS、transport、redirect 和 body limit 显式映射为脱敏诊断 code。
- Authorization、Proxy-Authorization、Cookie、Set-Cookie、X-API-Key 和 X-Auth-Token 等敏感头从诊断输出中脱敏；静态日志不得包含完整 URL、响应 body 或原始 header value。
- 共享层不选择 Provider、不发送真实账号请求、不缓存凭据、不绕过供应商限制。

## 后果与限制

- 当前层提供可配置安全策略和测试；尚无真实 HTTPS mock/TLS 握手测试或 redirect 端到端服务器。DeepSeek 和 OpenRouter 已有合成响应测试；DeepSeek 的 Windows 真实授权连接和刷新已通过，OpenRouter 真实授权待验证。
- 响应体按块读取并在超过配置上限时提前终止；DeepSeek 和 OpenRouter 上限均为 512 KiB。当前仍为同步 HTTP，由桌面阻塞线程调用。
- 真实 redirect、证书替换、代理、mTLS、DNS pinning 和证书固定仍待目标场景评估，不得把本地策略测试伪装成生产网络验证。
