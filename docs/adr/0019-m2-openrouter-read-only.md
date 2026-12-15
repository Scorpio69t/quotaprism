# ADR-0019：M2 OpenRouter 只读账户接入

- 状态：Accepted，适配器 Experimental
- 日期：2026-12-01

## 背景

在不引入模型调用或配置切换的前提下，提供一个可由用户主动授权的真实 Provider 垂直切片。[OpenRouter 官方 limits 文档](https://openrouter.ai/docs/api_reference/limits.md) 是字段证据；当前还没有真实账户授权 smoke。

## 决策

- 主窗口提交账户别名和 API Key；Rust 使用固定 HTTPS 目的地 `GET https://openrouter.ai/api/v1/key` 先验证。禁 redirect，15 秒超时，响应以流式读取限制在 512 KiB；诊断不包含凭据、授权头或响应正文，不调用模型。
- 将 Key 写入原生系统凭据库，SQLite 只保存独立引用、账户信息和规范化快照；账户与首个快照事务写入，失败时尝试清理刚保存的凭据并在清理失败时提示。无明文凭据存储降级。
- `limit`、`limit_remaining` 是 API Key 积分限额而非账户余额；显式 null 限额为无限额，缺失为未知。总 `usage` 与 daily/weekly/monthly 用量分别展示，不把累计用量当作周期上限的已用量，不推断百分比。金额保留 decimal 字符串；免费模型请求次数单独标注等级策略及可能的豁免。预算、BYOK 与有效预算暂不展示。
- 静态 registry 使用小型同步凭据化 Provider 接口，阻塞请求在 Tauri 阻塞线程执行；复用已有 DTO、SQLite、状态事件和原生 keyring，不引入网关或后台服务。
- 用户主动手动刷新；进程级 singleflight，账户串行独立执行，失败保留原快照并显示总览级 stale/错误。账户删除需确认，凭据库和 SQLite 之间不具备原子事务。

## 后果与限制

- 合成响应、错误映射、账户隔离、删除竞争、密钥清理及 UI 交互可离线测试；Windows Credential Manager 合成值 roundtrip 已实测。合成测试不构成真实授权、macOS 或原生 UI 端到端验证。
- 真实验证通过前维持 Experimental。用户可自愿在本机运行忽略的生产适配器 smoke，禁止提交或分享密钥、账户响应和日志。
- 逐账户 stale、自动调度、取消、429 Retry-After、跨进程协调、密钥轮换及跨存储故障恢复待后续实现；不将本切片视为完整 MVP。
