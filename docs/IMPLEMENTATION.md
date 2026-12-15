# 开发实施清单（供 Coding Agent 执行）

状态：M0 离线 Demo 垂直切片已实现，Windows 基础交互已实测；M2 DeepSeek 余额和 OpenRouter 只读接入为 Experimental，DeepSeek 已完成有限 Windows 真实授权验证，OpenRouter 真实授权待验；macOS 与完整 M0/M1/M2 仍待验收。每项以验收为完成标准；不以创建文件数衡量。遇到证据缺失的 Provider 标记 blocked，转其他候选。

## M0：工程基座与 Demo 垂直切片
| ID | 工作 | 依赖 | 验收 |
|---|---|---|---|
| QP-001 | 初始化 Cargo Workspace、Tauri 2 + React TS + pnpm；锁定版本；基础 lint、格式化、目录规范 | 无 | 干净工作区安装依赖后能启动桌面窗口；记录实际命令与工具链 |
| QP-002 | Core 实体、错误、Provider trait、DTO/schema、Demo 适配器 | 001 | 单元测试包含多窗口、缺值、零、余额、滚动时间与单位；Demo 不发网络 |
| QP-003 | 托盘、窗口生命周期、快捷面板、主窗口，接入 Demo DTO | 002 | 真实窗口和托盘能开关；关闭/退出语义正确；无网络的 Demo 全流程；实际 OS 验证 |
| QP-004 | 设计 token、中英文、深浅色、空态/加载/过期/错误、键盘 | 003 | 视觉截图和交互测试；状态可见，不用颜色唯一表达 |
| QP-005 | CI 基线、lint/test/typecheck、Windows/macOS 构建矩阵 | 001 | PR 运行真实命令；不依赖真实 Key；未实测 OS 标记待验 |

M0 门槛：可运行的 Demo + 测试 + 文档真实构建命令。不要直接开发 6 家 Provider 或未来功能。

### QP-001–003 本次验证（2026-11-26）

- Windows build 26300、Rust 1.100.0 MSVC、Node 24.22.1、pnpm 10.18.3、WebView2 已安装。`pnpm install`、`pnpm tauri dev` 与 `pnpm tauri build --no-bundle` 成功，开发窗口和生产窗口均显示 Demo。
- `cargo fmt --all -- --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo test --workspace` 通过（Rust 4 个测试）；`pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm test` 通过（UI 3 个测试）；`pnpm build` 通过。
- Windows UI Automation 实测托盘图标、打开面板、Esc、固定/失焦、打开主窗口、主窗口关闭后进程驻留、第二实例唤醒主窗口、托盘菜单退出。已检查生产窗口截图；未进行离线网络断连抓包。
- 未在 macOS 编译或运行；未完成多显示器、各方向任务栏、DPI 矩阵、屏幕阅读器、安装/卸载及性能测量。定位单测不替代 OS 实测。QP-003 跨平台验收仍未完成。
- 当时 QP-004 尚未完成：界面只有英文和系统主题；QP-005 CI 及真实 Provider、账户、凭据、缓存、通知均未实现。后续进展见以下各切片。

### QP-004 后续切片（进行中）

- Demo 总览和托盘面板增加已用/剩余切换、默认/最低剩余排序、账户详情展开及低额度文字；排序按各账户已知窗口中最低的剩余百分比，未知排后，同值保持原顺序。视图、排序和展开状态仅为各窗口内存状态。
- DTO 分别传输已用和剩余数值及百分比；不以剩余推断已用，余额保持独立。契约和 UI 测试覆盖未知值、余额、排序和展开。
- 本切片回归通过：`cargo fmt --all -- --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo test --workspace`（4 个测试）、`pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`（4 个测试）和 `pnpm tauri build --no-bundle`。
- Windows 生产窗口实测了已用、未知值与展开详情。浏览器中使用模拟 IPC 验证了单选框方向键、排序和 Enter 展开；桌面锁屏期间未能验证原生窗口的键盘操作和实际排序顺序。QP-004 仍未完成，其他平台与无障碍矩阵仍待验。

### QP-004 当前切片（2026-11-27）

- Demo 总览和托盘面板增加英文/中文切换及跟随系统、浅色、深色主题选择；切换只更新当前窗口，不持久化或跨窗口同步。
- 语言切换覆盖页面标题、状态、额度控件、详情、错误、刷新及页脚文案；主题切换应用明暗 token 和主要卡片/面板表面。
- 组件测试由 4 项扩充至 5 项，并新增语言切换、主题属性和中文可访问名称回归。
- 进一步补充空账户状态及其重载操作，并为账户状态区提供实时状态语义；组件测试扩充至 6 项。

### QP-004 v3 切片记录（2026-12-15，Electron Blue 系列）

- **S1-tokens**：`apps/desktop/src/styles/tokens.css` 逐字同步 `design/prototype-v3/css/app.css` 的 `:root`/`[data-theme]` token（壳/表面/淡紫强调/焦点卡渐变/计量条/焦点环）与 `.mark-*` 五组厂商标识渐变、`index.html` 首处 gBrand 品牌渐变；防漂移测试 `tokens.test.ts` 解析三处来源逐字比对。基础控件底座（胶囊按钮含浅色反转、38px 圆钮、状态胶囊、Chip、Switch、分段、Select 胶囊、输入框、Banner、Skeleton、计量条）与 reduced-motion/transparency/contrast 适配。
- **S2-shell**：76px 图标栏（gBrand 渐变 logo、四导航 `aria-current`、盾形本地优先浮层）、顶栏（标题/上下文副标题、搜索与通知 Popover、刷新、主题快速切换、白色连接胶囊）、内存视图 `overview|connect|tray|settings`、`?panel=1` 独立分支、`i18n.ts`（`t`/`localeFor`）、Popover 基件（Esc/外点关闭、焦点回触发器）。
- **S3-hero-list**：Hero 额度焦点卡（64/52px 字阶、点阵 6×8=48 点 `round(pct/100*48)` 自下而上、焦点窗口按剩余最低/已用最高）、单层账户行（`[44px 标识][名称/别名·来源][窗口标签·周期|计量条|次级值][主数值+说明][状态/更新时间]`）、`accountStatus.ts` 共享状态分类（data.js:240-249 有序 else-if，③先于④）、来源标签四态、标识经 `listAccounts` 联查 providerId。
- **S4-right-col-overlays**：右列三卡（状态概览 segbar+图例、快捷操作 2×2、本地保险库玻璃卡 + 脱敏诊断复制）、Modal（`aria-modal`、焦点收拢/回焦、24px 卡）、Toast（2.4s 自动消失、role=status、队列）；行几何修正（q-line 单行三列、值列封顶 170px 防计量条 0px、去 1100px 上限）。
- **S5-states-panel-settings**：五态（Skeleton/空态 Hero+列表卡/错误 Banner 按 `RefreshStatus.error.code` 分 danger(凭据类,alert,重新连接)/warn(status,重试 `ipc.refresh`)/stale 保留旧快照）、托盘面板 v3（共用于 ?panel=1 与托盘视图，行展开三行明细/余额 total+splits/低额度行、无详情链接、`aria-pressed` 固定）、设置最小页（六分类导航、外观三卡 radiogroup 即时生效、语言 radiogroup、未实现分类 Planned 徽标）。
- **S6-i18n-a11y-regression（本切片）**：全部用户可见文案收敛进 `i18n.ts` 字典（含 ConnectProvider 连接表单与错误文案、rowCopy 表）；组件/工具模块不再出现 `language === "zh"`/`=== "en"` 分支、内联 `t(language, …)` 调用或本地 zh/en 表（`src/i18n-discipline.test.ts` 三条守卫测试持续校验；`grep -Rln 'language === "zh"' apps/desktop/src --include='*.ts' --include='*.tsx'` 命中仅 `i18n.ts`，该 grep 探测不到内联调用，故以守卫测试为准）；locale 统一经 `localeFor(language)`（Intl + `documentElement.lang`）。键盘矩阵测试：Tab 顺序（rail→topbar→内容）、分段方向键、行展开 Enter/Space、Esc（popover/modal/panel）、Modal 焦点收拢、`:focus-visible` 全局规则；ARIA 核查（tablist/tab、dialog+aria-modal、点阵 role=img、status/alert、aria-expanded/pressed/current、图标钮 aria-label）；中英文清单测试覆盖外壳/顶栏/Hero/行/右列/五态/面板/设置/浮层/Toast/Modal/连接表单。
- 回归（本切片实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 59 passed, 3 ignored；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm typecheck` 退出 0；`pnpm test` vitest 95/95 + provider-smoke 3/3；`pnpm tauri build --no-bundle` 见下方记录。
- **未验证项（如实标注）**：macOS 全流程未实测（仅 Windows 侧开发）；DPI 矩阵（100/125/150/200%）未实测；屏幕阅读器矩阵未实测；WCAG AA 对比度为人工评估（token 值对照设计稿），无机器校验工具；真实 Tauri WebView2 窗口的键盘手工核查未执行（键盘矩阵以 vitest + Chromium 视口验证）；托盘 ?panel=1 的 Esc 逻辑已单测（动态导入）但真机窗口未复核。

### QP-005 CI 基线（2026-11-27）

- 新增最小只读 CI，针对 `main` 推送和 Pull Request 验证 Windows 与 macOS。每个平台执行依赖安装、Rust 格式/Clippy/测试、前端格式/lint/typecheck/测试及 Tauri 无安装包构建。
- CI 不使用真实密钥、不构建签名安装包、不执行网络抓包或发布上传；实际 macOS runner 结果仍需首次 CI 运行确认。
- GitHub Actions run `45918419853` 已通过 Windows 与 macOS：Rust 格式/Clippy/测试、前端格式/lint/typecheck/测试及 Tauri 无安装包构建均成功。
- 生成 DTO 契约测试会归一化 CRLF/LF 换行，避免 Windows checkout 与生成文件的换行差异造成假失败。
- 仓库启用 LF Git 行尾约束及 Prettier `endOfLine: lf`，避免 Windows checkout 导致格式检查误报。

## M1：可靠核心
| ID | 工作 | 依赖 | 验收 |
|---|---|---|---|
| QP-010 | SQLite schema、事务迁移、账户及最近快照仓储 | 002 | 临时数据库测试，重启读取、迁移失败回滚（已实现） |
| QP-011 | OS keychain、secret ref 与 mock backend | 002 | 真实目标 OS smoke test；失败不落明文；添加/删除/更新恢复（进行中） |
| QP-012 | 账户应用用例、Provider registry、typed IPC | 010,011 | 多账户隔离；无返回 secret；删除一致性；设置持久化（进行中） |
| QP-013 | Scheduler、时钟注入、singleflight、并发与退避 | 012 | fake clock 测试 401/429/超时/取消；睡眠恢复限流（进行中） |
| QP-014 | 缓存与错误 UX、状态事件、通知去重 | 013 | 保留上次成功数据；通知不使用过期快照；事件乱序处理（进行中） |
| QP-015 | HTTP 共用层、安全与脱敏诊断 | 011,013 | redirect、body limit、TLS、敏感头日志测试（进行中） |

M1 门槛：Mock provider 与本地 fixture 能完成全部主要流程；失败不伪装成零；真实上游调用前先验安全边界。

### QP-015 HTTP 安全切片（2026-11-30）

- 新增独立 `prism-http` crate：HTTPS-only、固定 host allowlist、禁用自动 redirect、超时、响应体上限和脱敏诊断。
- 不接受 HTTP、用户名/密码 URL 或未注册 host；敏感请求头可用于授权，但不能出现在诊断或脱敏 header 输出中。
- 单元测试覆盖 URL policy、redirect 状态、body limit、TLS 要求、timeout 默认值、敏感 header 脱敏和诊断 trace。
- 本次历史切片未执行真实 Provider 请求、真实 TLS 握手或端到端 redirect server；后续 OpenRouter 合成测试和流式读取变更见下文。

### QP-010 SQLite 存储切片（2026-11-27）

- 新增独立 `prism-storage` crate：文件/内存数据库、外键、WAL、事务迁移和账户与最近快照仓储。
- 实现账户快照统一事务写入、最近快照读取、账户列表、账户删除及迁移失败回滚；不保存凭据或原始 HTTP 响应。
- 当前临时数据库测试覆盖重启读取、账户删除、迁移失败回滚；目标 OS 文件权限、WAL恢复和并发仍待验收。

### QP-011 凭据存储切片（2026-11-27）

- 新增独立 `prism-security` crate：受格式校验的 `SecretRef`、脱敏 `SecretValue`、`SecretStore` trait、内存 mock 和 `keyring` OS 后端。
- 移除真实凭据的持久化风险：SQLite 不保存 secret，DTO 和日志不得携带原始值；mock 测试覆盖添加、更新、读取、删除、缺失及 Debug 脱敏。
- 本次历史切片未执行真实 OS 凭据库写入；后续 Windows 合成值 smoke 见下文，macOS 仍待验证。

### QP-012 账户应用与 typed IPC 切片（2026-11-27）

- 新增独立 `prism-app` crate：Demo Provider registry、账户增删改、快照刷新持久化和账户隔离用例。
- SQLite v2 增加 provider、enabled、credentialRef 和创建时间；v1→v2 使用事务迁移并保持用户账户别名。
- Tauri 增加 provider/账户查询、添加、更新、删除 typed command；前端生成 DTO 包含统一账户与输入契约，不返回原始 secret。
- 已覆盖账户更新隔离、删除一致性、Demo 刷新别名保留和关联 secret 删除；设置持久化、真实刷新、认证表单和跨窗口事件仍未实现。

### QP-013 调度器切片（2026-11-27）

- 新增独立 `prism-scheduler` crate：可注入时钟、每账户 cold-down、同账户 singleflight、跨账户并发和指数退避。
- 取消、认证、权限、429、网络、超时、schema、不支持、存储和未知错误具有独立状态语义；取消不会执行刷新动作。
- Fake clock 测试覆盖 401 无重试、429 Retry-After、超时指数退避、取消和同/不同账户并发。
- 当前为同步内存调度核心，不建立后台 Tokio 任务、持久化 refresh_state、睡眠恢复或真实 HTTP 请求。

### QP-014 缓存与状态切片（2026-11-27）

- 应用进程保留最近成功 Overview；刷新失败标记 stale、保留上次成功快照并暴露脱敏 RefreshStatus revision。
- Tauri 提供刷新状态查询及 `refresh://state`/`accounts://changed` 事件；前端订阅状态并显示 stale 缓存提示。
- 通知去重按账户、窗口、周期指纹和阈值隔离，重复键只首次通知；当前不持久化通知状态、不发送真实通知。

## M2：真实 Provider 与 v0.1 发布
| ID | 工作 | 依赖 | 验收 |
|---|---|---|---|
| QP-020 | Kimi Code 调研与适配 | 015 | evidence + fixture + normalize + 授权 smoke test |
| QP-021 | MiniMax Token Plan | 015 | 同上，区分版本/区域 |
| QP-022 | GLM Coding | 015 | 同上，处理多个窗口 |
| QP-023 | DeepSeek 余额 | 015 | 币种与余额单独显示，不伪造百分比 |
| QP-024 | Codex | 015 | 官方可用数据、认证限制与状态验证 |
| QP-025 | Claude Code | 015 | 官方允许的访问方式，未知则 blocked |
| QP-026 | 账户设置、托盘定位、刷新通知完善 | 014 | MVP F01–F12 全部验收 |
| QP-027 | 发布安全检查、打包、安装/卸载、README 截图 | 026 | 至少 3 家 verified；两 OS 测试证据；产物校验；签名状态透明 |
| QP-028 | OpenRouter 只读账户适配 | 011,012,014,015 | 官方字段证据、合成测试、授权 smoke、连接/刷新/删除与双平台凭据验收 |

顺序可在有证据情况下调整，真实账号 smoke 由用户本地授权执行。不得把社区接口推测当作通过。若未达到 3 个真实 Provider，只称 Demo/开发预览，不标记完整 MVP。

### QP-015 HTTP 安全切片（2026-11-30）

- 新增共享 `prism-http` HTTPS-only 固定目的地、禁 redirect、超时、body limit 和脱敏诊断。
- 测试覆盖 URL policy、redirect 状态、body limit、TLS 要求、timeout 配置和敏感头脱敏。
- 未执行真实 endpoint、代理、证书或跨 redirect smoke，不标记真实网络成功。

### QP-020 Kimi evidence 切片（2026-11-30）

- 新增 Provider evidence 状态与公开官方来源：Kimi Open Platform Balance API 和 Kimi Code membership/quota 文档。
- 新增脱敏 CN balance fixture 和字段规范化测试；余额字段保留 available/voucher/cash 与币种，不生成百分比或推理配额。
- Kimi Kimi Code 仍保持 Planned：公开文档确认会员配额语义，但未确认稳定 machine-readable quota endpoint 或授权 `/usage` smoke。

### QP-021 MiniMax evidence 切片（2026-11-30）

- 新增 MiniMax M Plan/Token Plan evidence：官方文档确认 M Plan 的 5 小时与 7 天窗口、图像/视频窗口规则、共享额度和 M Plan Key/standard Key 分离。
- 未生成猜测的 `/v1/token_plan/remains` 响应 fixture、窗口百分比或模型用量映射；授权 endpoint 返回结构和地区语义仍待用户授权验证。

### GLM evidence 切片（2026-11-30）

- 新增 Z.AI GLM Coding Plan evidence：个人、团队和标准 API Key 分开管理，Coding Plan 使用专用 Anthropic/OpenAI endpoint。
- 未进行真实授权调用，不生成配额百分比、模型窗口或 MCP 配额 fixture；未知配额保持 unverified。

### DeepSeek evidence 切片（2026-11-30）

- 当时新增余额 fixture，但其中 `is_balance_enough`、`is_granted` 未经官方响应验证；后续核对官方文档并修正为 `is_available`。不推断配额窗口或百分比；后续真实账户验证见 QP-023。

### Codex evidence 切片（2026-12-01）

- 新增 Codex evidence：官方 pricing 确认 ChatGPT plan allowance、可选 credits/PAYG 与独立 API Key billing。
- 不生成固定本地消息上限、云任务倍率、固定剩余百分比或模型窗口；实时 allowance/reset 待授权 dashboard/API 验证。

### OpenRouter evidence 切片（2026-12-01）

- 新增 OpenRouter evidence：官方 limits 文档确认 key limit、remaining、budgets、usage 和 reset 字段。
- 当时未保存 API Key 或发起真实请求；后续接入见下文，授权 `/api/v1/key` live smoke 仍待验证。

### Kimi Code authorized smoke（2026-12-01）

- 使用用户授权的旧 Kimi Token Plan/API Key，运行本地 Kimi CLI `/usage` smoke。
- CLI 确认账户达到周（7 天）额度上限；未记录完整 Key、账户标识、精确剩余、重置时间或日志内容。
- 将 Kimi Code evidence 标记为 verified，但不等于精确配额百分比或稳定 HTTP quota endpoint 验证。

### Claude evidence 切片（2026-12-01）

- 新增 Claude evidence：区分 Pro/Max/Ultra 订阅用量、Claude 与 Claude Code 共享额度、Console/API credits 单独计费。
- 未进行真实账户 smoke，不生成固定剩余、重置时间或 RPM 配额百分比；实时状态待授权验证。

### SiliconFlow evidence 切片（2026-12-01）

- 新增 SiliconFlow evidence：官方文档确认充值、费用账单、月消费用量等级和动态限流。
- 未确认稳定公开余额 API、实时响应 schema 或授权 account smoke；不生成余额百分比或重置窗口。

### Authorized smoke 运行入口（2026-12-01）

- 新增 `pnpm smoke:openrouter`，仅读取进程环境变量 `OPENROUTER_API_KEY`，只请求 `GET https://openrouter.ai/api/v1/key`。
- 脚本禁止 redirect、限制响应解析为脱敏结构，不打印 Key、不保存响应 body、不发起生成请求。
- 缺失 Key、HTTP 错误、非 JSON 和意外 schema 均返回结构化失败状态；无真实账户不标记 verified。

### QP-028 OpenRouter 实验性垂直切片（进行中）

- 新增只读 `GET /api/v1/key` 适配器及主窗口连接、手动刷新和确认移除；密钥验证后写入原生凭据库，SQLite 仅保存引用和规范化快照。连接、刷新、移除和总览读取在 Tauri 阻塞工作线程执行。
- API Key 积分上限与账户余额分离；累计用量不冒充周期已用量，不推断百分比。显式无限额与字段缺失分开；免费模型次数标注等级策略及可能的豁免。未展示预算或 BYOK。
- HTTPS 仅允许固定 OpenRouter host，拒绝 redirect，15 秒超时，响应流超过 512 KiB 时中止；错误和诊断不记录授权头或响应体。详见 [ADR-0019](adr/0019-m2-openrouter-read-only.md)。
- Windows Credential Manager 使用一次性合成值完成写入、重开、更新、删除 smoke；真实 Key、macOS Keychain、真实网络授权及原生 UI 全流程仍待验证。新增忽略的生产适配器授权测试，运行方式见 [README](../README.zh-CN.md#实验性连接-openrouter)。
- 浏览器模拟 IPC 已检查中英文、深浅主题及 400 × 580 面板；这不替代原生 WebView、托盘和 DPI 验收。刷新目前串行且进程级 singleflight；失败保留旧快照，但仅提供总览级 stale，未接调度、退避、Retry-After 或逐账户状态。跨凭据库/SQLite 删除不原子，失败恢复仍需完善。
- Windows 复验：`cargo fmt --all -- --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo test --workspace` 通过（53 项通过，授权网络与原生凭据 smoke 共 2 项默认忽略）；单独运行原生凭据 smoke 为 1 项通过。`pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`（13 项 UI、3 项脚本测试）和 `pnpm tauri build --no-bundle` 通过。
- Windows 原生开发版以独立应用标识及临时数据目录启动，UI Automation 确认三个 Demo 账户、连接表单打开/取消和 Demo 手动刷新；未提交任何真实密钥，临时数据已清理。正式版构建成功但本次未单独启动；真实账户连接、刷新、删除与托盘交互仍需在目标 OS 验收。

### QP-023 DeepSeek 余额实验性切片（进行中）

- 新增官方 `GET https://api.deepseek.com/user/balance` 适配器，复用受限 HTTP、系统凭据库、账户服务、SQLite 和手动刷新。仪表盘可主动连接 DeepSeek；不调用模型。
- 官方 `is_available` 用于余额是否足以 API 调用的提示；多币种的可用、赠送、充值金额独立显示，缺失为未报告，零不视为未知，不产生配额百分比。扩展 DTO 的余额分类、可空金额和独立余额读取能力；旧快照缺失新字段时可继续读取。
- Windows：`cargo test --workspace` 为 59 passed、3 ignored（两项真实授权和一项原生凭据写入）；`cargo clippy --workspace --all-targets -- -D warnings`、前端格式/lint/typecheck、16 项 UI 测试及 3 项 smoke 脚本测试通过。`pnpm tauri build --no-bundle` 构建成功；隔离应用数据目录下启动发布程序，原生连接表单打开及取消通过，未输入密钥。
- 浏览器使用合成账户检查英文主窗口及中文 400 × 580 面板，并验证浅/深主题覆盖系统主题时余额文字可读、无水平溢出；这不是真实授权验证。
- 2026-12-01：用户在 Windows 发布程序中授权连接，截图显示官方余额类别与可用状态；随后重新启动程序并手动触发只读刷新，确认已保存账户重新加载且官方来源快照时间更新。验证脚本只查询账户数量与快照时间，验证记录不包含 Key、账户名称、金额或原始响应。
- 独立的忽略式 CLI smoke 未运行；为保留用户账户未进行真实删除，macOS、自动调度及跨存储失败恢复仍待验证或实现。适配器保持 Experimental，详细边界见 [ADR-0020](adr/0020-m2-deepseek-read-only.md)。

## M3：v0.2 历史与订阅
QP-030 历史保留策略和聚合（不跨单位、不重复共享池）；QP-031 历史视图和周期利用率；QP-032 续费与手动价格；QP-033 预测（最少样本、异常重置处理、不确定性）；QP-034 脱敏导出；QP-035 只读 CLI（权限明确，不输出 secret）。每项先写数据契约与测试。v0.2 不依赖网关。

## 验证策略
- Rust：`cargo fmt --all -- --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo test --workspace`（具体 features 按 M0 确定）。
- UI：pnpm scripts 定义 typecheck/lint/test/build；组件测试覆盖状态和键盘；真实 Tauri IPC 与 WebView 不仅靠 mock 验收。
- 本地集成：mock HTTP server、fake time、temporary SQLite、fake keychain；真实 keychain 与系统托盘必须在目标 OS 手动/自动验收。
- 性能：冷启动/热弹窗 p50/p95、闲置内存/CPU、20 个账户刷新；以目标机器实测，记录 OS、版本、采样次数，禁止把架构推断当基准结果。
- CI：最小 contents:read；PR 不访问 release secrets；后续发布 workflow 单独审批/保护。签名和公证需要用户自己的证书与账户，不在本项目上传密钥。

## 每个 PR 的完成定义
功能可运行、测试通过或清楚披露失败、文档同步、错误可诊断、无秘密、对未知数据不造值、符合 MVP 范围、无无关重构。更新 roadmap 的真实状态。涉及依赖新增说明收益，涉及外部配置、网络权限或数据库不兼容变更必须写 ADR。

## 首次给本地 Agent 的提示词
```text
阅读 AGENTS.md、docs/MVP.md、docs/ARCHITECTURE.md、docs/UI.md、docs/IMPLEMENTATION.md。
先检查当前目录与 Git 状态、系统工具链，然后实施 M0 的 QP-001 至 QP-003。
要求真实 Tauri 2 + Rust + React TS 工程可运行，使用离线 Demo provider 实现从 Core DTO 到托盘面板的垂直切片。
按当前操作系统执行构建、测试和交互验收，未验证平台如实记录；不得实现网关、配置切换或 Agent。
交付代码、验证结果、可复制的开发命令、下一步任务，并更新相关文档。不要提交真实 API Key。
```
