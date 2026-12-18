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

### QP-004 v3 R1 评审修复切片（2026-12-16）

- 范围：R1 评审 F1–F42 逐条修复并各配锁定回归。布局/断点/尺寸类验收按 R1 测试政策执行：jsdom 无布局引擎、禁止 DOM 像素测量，只允许 CSS 解析断言（`tokens.test.ts` 先例，本轮新增 `styles-layout.test.ts`）或 Windows WebView2 实测/截图（两者均执行，见下）。
- 截图实测新发现并修复：`.row-grid` 是 `.provider-toggle` 的唯一 flex 子项却未 `flex: 1`，网格收缩包裹使 `minmax(0,1fr)` 计量条轨道塌缩为小圆点；补 `flex: 1; width: 100%`（`apps/desktop/src/styles.css` `.row-grid`）并由 `styles-layout.test.ts` F23 用例锁定。
- 新增/扩展锁定：`styles-layout.test.ts`（F11/F12/F13/F23/F24/F26/F37）、`r1-review.test.tsx`（F6–F9/F15/F16/F18–F20/F22/F25–F27/F31/F32/F34–F36）、`tokens.test.ts`（F2–F5/F28）、`accountStatus.test.ts`（F17/F32）、`i18n-discipline.test.ts`（F42）。
- WebView2 实测截图（Windows 11，DPI 150%，1 CSS px = 1.5 物理 px，`PrintWindow` 抓取）：`.review-repro/r1-css-1440.png`（双列 + 336px 右列、68%/45%/12% 计量条均大于 0、值文本单行省略）、`r1-css-1080.png`（≤1240 值列合并进 q-line、q-val 单行 17px）、`r1-css-1020.png`（≤1020 右列下沉、64px 栏、计量条均大于 0）；行特写 `r1-crop-row.png`、`r1-crop-1080.png`。
- 回归（本轮实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 59 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm typecheck`/`tsc --noEmit` 退出 0；`pnpm test` vitest 134/134（11 文件）+ provider-smoke 3/3；`pnpm tauri build --no-bundle` 成功（计量条修复后复构建，`target/release/quotaprism-desktop.exe`）。
- 未验证项：macOS 未实测；DPI 仅实测 150% 一档（100/125/200% 未测）；屏幕阅读器矩阵未实测；WCAG AA 对比度仍为人工评估；R1 ask 原文不在仓库内（.git 无 review/ask 材料），对照表 F21/F29/F30/F33/F38/F40/F41 七行的「发现」要点依据评审复核材料引用的实存测试名与代码锚点回填（证据/修复/锁定测试三列可独立审计）；F21 无独立单测，已在该行如实标注。

#### R1 F1–F42 对照表

证据行号指向本轮修复后的当前文件。锁定测试均为回归实测通过项（F21 无独立单测，见证据/锁定列标注）。

| 编号 | 发现 | 证据 | 修复 | 锁定测试 |
|---|---|---|---|---|
| F1 | 厂商标识不得从账户 uuid 后缀推导，未知厂商必须落中性底板 | `apps/desktop/src/accountStatus.ts:108` `markClassFor`（providerId→名称回退→空）；`apps/desktop/src/styles/tokens.css` `.provider-mark` 底板 | S1 轮已修复：id/名称映射 + 非透明底板 | `App.test.tsx` "assigns vendor mark classes by provider name, not account id suffix"、"maps vendor marks through the listAccounts join and falls back to neutral"；`accountStatus.test.ts` "mark classes…" |
| F2 | `.mark-*` 渐变与中性底板须在 token 层且与原型逐字一致 | `apps/desktop/src/styles/tokens.css`（`.provider-mark`+五组 `.mark-*`，值= `design/prototype-v3/css/app.css:1307-1311`） | 五组渐变+底板收进 tokens.css（底板在前、厂商标识在后） | `tokens.test.ts` "mark gradients and the fallback plate live in styles/tokens.css (F2)"、"vendor mark gradients match…verbatim" |
| F3 | token 比对源为空必须失败，不能空跑通过 | `apps/desktop/src/tokens.test.ts` `expectTokensMatch` | 增加 `source.size > 0` 守卫 | `tokens.test.ts`（三个 token 块用例经 `expectTokensMatch`） |
| F4 | 玻璃面须有 blur，且 reduced-transparency 时全部回落不透明 | `apps/desktop/src/styles.css` `.popover/.vault-card/.toast` blur+saturate；`prefers-reduced-transparency` 块 | 保持 blur；reduced 下 `backdrop-filter: none` + 实底 | `tokens.test.ts` "glass surfaces keep a blur and prefers-reduced-transparency turns it off (F4)" |
| F5 | 分段控件轨道用原型半透明填充 | `apps/desktop/src/styles.css` `.segmented` / `[data-theme="light"] .segmented` | 暗 `rgba(0,0,0,0.25)`、亮 `rgba(255,255,255,0.55)` | `tokens.test.ts` "segmented track uses the prototype translucent fills (F5)" |
| F6 | 图标栏盾形「本地优先」说明改用原型 showToast，移除被裁切的向下浮层 | `apps/desktop/src/components/IconRail.tsx:60`（按钮 `onClick → onToast`） | 删除盾形 Popover 及 `.rail-bottom .popover` 浮层样式 | `r1-review.test.tsx` "F6: the local-first shield explains itself with a toast, not a popover" |
| F7 | locate 不得静默失败：找不到行要 toast 且焦点留在通知钮 | `apps/desktop/src/App.tsx:733-750`（locate effect） | 回退分支 toast `locateFailed` + 焦点回 `[data-notify-trigger]`，seq 防重 | `r1-review.test.tsx` "F7: locating a row that cannot be found never fails silently" |
| F8 | 搜索/通知浮层改单槽互斥 | `apps/desktop/src/components/TopBar.tsx:65` `openPopover: "search"\|"bell"\|null` | 单一状态驱动两个 Popover | `r1-review.test.tsx` "F8: search and notifications popovers are a single-slot mutex" |
| F9 | 托盘账户清单不受搜索词过滤 | `apps/desktop/src/App.tsx:683`（`sortedRows(overview.accounts)`） | 托盘列表用全量排序列表，仅排序生效 | `r1-review.test.tsx` "F9: the tray list ignores the dashboard search filter" |
| F10 | 顶栏移除语言/主题两个 select | `apps/desktop/src/components/TopBar.tsx`（top-actions 仅搜索/通知/刷新/主题切换/白色胶囊） | 删除两个 select 及 `.appearance-control` 样式；语言/主题走设置页 | `App.test.tsx` "switches language and applies the selected theme"（断言无 select + 设置 radiogroup 生效） |
| F11 | 1020px 断点右列必须下沉单列 | `apps/desktop/src/styles.css` `@media (max-width: 1020px)` `.dash-grid` | `grid-template-columns: 1fr` | `styles-layout.test.ts` "F11: at 1020px the dashboard right column stacks below the main column"；截图 `r1-css-1020.png` |
| F12 | q-line 用原型三列轨道 | `apps/desktop/src/styles.css` `.q-line` | `112px minmax(0, 1fr) 76px` | `styles-layout.test.ts` "F12: q-line keeps the prototype 112px \| 1fr \| 76px tracks" |
| F13 | ≤1240 值列合并进 q-line | `apps/desktop/src/styles.css` `@media (max-width: 1240px)` | `.row-val/.row-go` 隐藏、`.q-val` 17px 显示（DOM `AccountRow.tsx:221-233` 补 q-val） | `styles-layout.test.ts` "F13: at 1240px the value column merges into the quota line"；截图 `r1-css-1080.png` |
| F14 | verified 证据须显示「已验证」档来源标签 | `apps/desktop/src/accountStatus.ts:82` `sourceLabel` | evidence 分档（exp/verified/兜底），前轮已修复 | `accountStatus.test.ts` "source labels…"；`App.test.tsx` "expanded details reuse the evidence-tiered source label"；`r1-review.test.tsx` F20（zh 「官方 API · 已验证」） |
| F15 | 点阵列标签用短标签而非全量窗口名 | `apps/desktop/src/components/HeroCard.tsx:88` + `apps/desktop/src/i18n.ts` `quotaShortLabel` | 列标签改 `quotaShortLabel(windowId, …)`（未知 id 取首段） | `r1-review.test.tsx` "F15: dot-chart columns show the short window label" |
| F16 | hero 账户名+别名分元素（别名胶囊） | `apps/desktop/src/components/HeroCard.tsx:184-188`（`{name} <span class="alias">`，views.js:250） | 拆分文本与别名 span；相关精确文本查询迁移 selector | `r1-review.test.tsx` "F16: hero account renders the name plus an alias pill"；`App.test.tsx` "hero segmented control…moves the focus window" |
| F17 | 窗口值文本为「数量 / 上限 单位」，不带视图词 | `apps/desktop/src/accountStatus.ts:141` `windowValueText` + `apps/desktop/src/i18n.ts` `amountLine` | amount+limit+unit；仅百分比显示 `N%`；全未知显示 unavailable（保留 · Used: 后缀） | `accountStatus.test.ts` "F17: value text formats…"、"…large amount without a limit…"、"…percent-only windows show the percent…" |
| F18 | 搜索无匹配要有 no-results 行 | `apps/desktop/src/components/AccountList.tsx:113` `.no-results` | 空且有 query 时渲染 `noMatch(query)`（views.js:471-474） | `r1-review.test.tsx` "F18: a query without matches shows the no-results line" |
| F19 | 周期词统一走 periodWords（周期未提供 替代 周期不可用） | `apps/desktop/src/components/AccountRow.tsx:37-45` `periodWord` + `apps/desktop/src/i18n.ts` `periodWords` | q-label 与详情周期均取 periodWords；rowCopy 旧词删除 | `r1-review.test.tsx` "F19: period words come from the unified periodWords table" |
| F20 | 搜索须匹配行上展示的来源标签 | `apps/desktop/src/App.tsx:85` `filterAccounts`（第 4 参 evidenceFor） | haystack 用 `sourceLabel(...)`；签名加证据解析 | `r1-review.test.tsx` "F20: search matches the displayed source label" |
| F21 | 时间显示本地化：数据存 UTC，行侧/详情/托盘时间经 `localeFor()` 转本地格式 | `apps/desktop/src/i18n.ts:13` `localeFor`；`apps/desktop/src/components/AccountRow.tsx:27-28` `localTime`；`apps/desktop/src/components/TrayPanel.tsx:57-58` `formatTime` | 前轮已实现，本轮未改动该行为（git 比对属实） | 代码证据锁定（`grep -rn "localeFor\|localTime\|formatTime" --include='*.test.*'` 零命中，无独立单测——如实标注）；绝对时间渲染由 `r1-review.test.tsx` "F22: row freshness is relative; the absolute time stays in the title"（title 断言）与 `i18n-discipline.test.ts` "no zh/en language branches outside i18n.ts" 兜底 |
| F22 | 行内更新时间用相对时间，绝对时间留在 title/详情 | `apps/desktop/src/components/AccountRow.tsx:277-285`（`agoLabel` + `title={localTime}`） | 行侧相对时间；详情保持本地绝对时间 | `r1-review.test.tsx` "F22: row freshness is relative; the absolute time stays in the title" |
| F23 | 值文本不得逐字换行、计量条不得塌缩为 0 | `apps/desktop/src/styles.css` `.q-sub-text`（nowrap+ellipsis）、`.row-delta`、`.row-grid`（`flex: 1` 防 1fr 轨道塌缩） | 去 `overflow-wrap: anywhere`；网格铺满；截图确认计量条>0 | `styles-layout.test.ts` "F23: value text never stacks per character and the meter track keeps its width"；截图 `r1-crop-row.png`/`r1-css-1020.png` |
| F24 | dash 列间距回到原型 14px | `apps/desktop/src/styles.css` `.dash-grid`/`.dash-main` | `gap: 14px` | `styles-layout.test.ts` "F24: dashboard columns share the prototype 14px gap" |
| F25 | 移除弹窗须有标题+账户身份行 | `apps/desktop/src/components/AccountRow.tsx:375-385`（`aria-labelledby` + `Atlas · First` 强调行） | h3 id 绑定 + 身份行 | `r1-review.test.tsx` "F25+F26: removal modal keeps the identity line and prototype action buttons" |
| F26 | 弹窗按钮：次级取消 + 实心 danger 确认（trash 图标）+ 36px | `apps/desktop/src/components/AccountRow.tsx:398-414`；`apps/desktop/src/styles.css` `.modal-actions .btn` | `btn-secondary`/`btn-danger`+Trash；按钮高 36px（app.css:3976-3978） | `r1-review.test.tsx` "F25+F26…"；`styles-layout.test.ts` "F26: modal action buttons are 36px tall" |
| F27 | 无剪贴板/写入失败不得报成功 | `apps/desktop/src/components/VaultCard.tsx:59-75` `copyDiagnostics` | 缺 `clipboard.writeText` 或 reject → `copy_failed_try_again` toast | `r1-review.test.tsx` "F27: copying diagnostics fails loudly without a working clipboard"、"F27: a rejected clipboard write reports the failure" |
| F28 | 高对比媒体查询须覆盖弹窗卡片 | `apps/desktop/src/styles.css` `prefers-contrast: more` 列表含 `.modal-card` | 列表补 `.modal-card` | `tokens.test.ts` "prefers-contrast: more borders cover the modal card too (F28)" |
| F29 | 托盘预警计数与行状态胶囊同源：按 `accountStatus()` 账户级统计，含余额型偏低（有序规则④） | `apps/desktop/src/App.tsx:641-648`（lowCount「same accountStatus() source」）；`accountStatus.ts:48-58` 有序规则 | 前轮（S5 复核）已修复，本轮未改动该行为（git 比对属实） | `App.test.tsx:1901` "tray alert count matches the row status pills including balance-only lows" |
| F30 | 托盘 quota-view 切换为键盘可达 tablist（方向键切换、焦点跟随） | `apps/desktop/src/components/TrayPanel.tsx:275-291`（switchTab/onTabKeyDown）、`:360`（role=tablist） | 前轮（S5 复核）已修复，本轮未改动该行为（git 比对属实） | `App.test.tsx:1968` "tray quota-view tabs switch with arrow keys" |
| F31 | 托盘头部更新时间用相对时间 | `apps/desktop/src/components/TrayPanel.tsx`（`.tray-updated` → `agoLabel`） | 相对时间；展开详情保持绝对时间 | `r1-review.test.tsx` "F31: the tray head shows relative freshness" |
| F32 | kind=null 余额标签须语言正确的「Balance/余额」 | `apps/desktop/src/components/TrayPanel.tsx` `balanceRows`（fallback `pick(copy.balance, language)`） | 去掉硬编码 `copy.balance.zh` | `r1-review.test.tsx` "F32: kind-less tray balances fall back to the language-correct label"；`accountStatus.test.ts` "F32: balance labels fall back…" |
| F33 | 字典孤儿键归零：`copy` 顶层键必须在 src 内有引用，且有守卫锁定 | 修复前 `apps/desktop/src/i18n.ts` 5 键零引用（`simulated_data_simulated_demo`:148、`official_api_experimental`:152、`rolling`:271、`fixed`:272、`private_by_design`:319；`grep -rn` 复现输出为空） | **本轮修复**：删除 5 键（R1 的 F6/F19/F20 改动使其遗留） | `i18n-discipline.test.ts` "no orphan keys in the copy dictionary (F33)"（正向通过；插入孤儿探针 `zzz_orphan_probe` 精确失败后移除，负向实测） |
| F34 | 设置 Planned 分节描述不得重复渲染 | `apps/desktop/src/App.tsx:1027`（planned 块只留徽标，描述在节头一次） | 删除重复 `<p>` | `r1-review.test.tsx` "F34: planned settings sections render their description once" |
| F35 | 空托盘要有可行动空态 | `apps/desktop/src/components/TrayPanel.tsx`（`.empty-state`：标题/正文/Add account） | 新增空态（views.js:1137-1138） | `r1-review.test.tsx` "F35: the empty tray offers an actionable empty state" |
| F36 | 托盘排序胶囊补前导图标 | `apps/desktop/src/components/TrayPanel.tsx`（`.select-pill` 内 SlidersHorizontal） | 与列表同款图标 | `r1-review.test.tsx` "F36: the tray sort pill carries the same leading icon as the list" |
| F37 | 托盘面板固定 400×580 | `apps/desktop/src/styles.css` `.tray-panel` / `.app.panel .tray-panel` | `400px × 580px`，panel 窗口 100%/100vh 例外 | `styles-layout.test.ts` "F37: tray panel frame is 400x580…" |
| F38 | 文案收敛完整性：组件/工具不得内联 `t(language, …)`、不得本地 zh/en 表 | `apps/desktop/src/i18n-discipline.test.ts:37-49` 两条守卫；`apps/desktop/src/i18n.ts` 字典单一来源 | 前轮（S6 复核）已收敛，本轮保持 | `i18n-discipline.test.ts` "no inline t(language, …) copy calls outside i18n.ts"、"no local zh/en copy tables outside i18n.ts" |
| F39 | quotaLabel 中文走窗口 id 译名表 | `apps/desktop/src/i18n.ts:609` `quotaLabelFor`（en→原始 label，zh→id 译名表） | 前轮已修复 | `App.test.tsx` "distinguishes official cached data…"（zh「总用量」等） |
| F40 | 托盘面板中英文文案全覆盖（?panel=1 与托盘视图共用同一 TrayPanel） | `apps/desktop/src/components/TrayPanel.tsx`（文案全部经 copy/pick）；`apps/desktop/src/i18n-coverage.test.tsx:306` | 前轮（S6 复核）补面板双语覆盖，本轮未改动该行为（git 比对属实） | `i18n-coverage.test.tsx:306` "tray panel copy renders in en and zh" |
| F41 | zh/en 语言分支只允许出现在 i18n.ts | `grep -Rln 'language === "zh"'`/`"en"` apps/desktop/src 命中仅 `i18n.ts`（本轮实测） | 前轮已收敛，本轮保持 | `i18n-discipline.test.ts:27` "no zh/en language branches outside i18n.ts" |
| F42 | Language 类型只在 i18n.ts 声明 | `apps/desktop/src/ConnectProvider.tsx:10`（`import type { Language }`） | 删除本地 `type Language` | `i18n-discipline.test.ts` "the Language type is declared only in i18n.ts (F42)" |

注：F21/F29/F30/F40/F41 五行的「发现」要点按评审材料列举顺序与其引用的测试/代码锚点对应（F29↔`App.test.tsx:1901` 托盘计数、F30↔`App.test.tsx:1968` 托盘键盘、F40↔`i18n-coverage.test.tsx:306` 面板双语、F41↔`i18n-discipline.test.ts:27` 分支守卫、F21↔`localeFor` 时间本地化）；F33↔孤儿键（评审明示「孤儿键归零」）、F38↔文案收敛。如评审方留存的 R1 原文编号映射与此不同，以原文为准调整编号，四列内容本身可独立审计。

##### R1 复审修复（2026-12-16，2 项 confirmed 全部处理）

- **复审发现 1（对照表七行占位）**：F21/F29/F30/F33/F38/F40/F41 七行回填「发现/证据/修复/锁定测试」四列。证据与锁定测试取自评审材料引用的实存测试与代码锚点并逐条复核实跑：`npx vitest run src/App.test.tsx src/i18n-coverage.test.tsx src/i18n-discipline.test.ts -t "tray alert count matches|tray quota-view tabs switch|tray panel copy renders|no zh/en language branches"` → `Test Files 3 passed (3)`、`Tests 4 passed | 56 skipped (60)`，即 `App.test.tsx:1901`、`App.test.tsx:1968`、`i18n-coverage.test.tsx:306`、`i18n-discipline.test.ts:27` 四条均实存并通过；`i18n.ts:13` `localeFor`、`AccountRow.tsx:27-28` `localTime`、`TrayPanel.tsx:57-58` `formatTime` 代码证据属实。F21 无独立单测（`grep -rn "localeFor\|localTime\|formatTime" --include='*.test.*'` 零命中），该行如实标注，改由 `r1-review.test.tsx` F22 用例的 title 绝对时间断言与分支守卫兜底。「本轮未改动该行为」经 git 比对属实（保留）；此前「原始 finding 文本缺失」导致四列留空的写法撤回。
- **复审发现 2（F33 孤儿键归零）**：删除 `copy.simulated_data_simulated_demo`、`official_api_experimental`、`rolling`、`fixed`、`private_by_design` 5 个零引用键（R1 的 F6/F19/F20 改动使其遗留）；`grep -rn "simulated_data_simulated_demo\|official_api_experimental\|private_by_design\|copy\.rolling\|copy\.fixed\b" apps/desktop/src` 修复前后输出均为空，`copy` 顶层键 160→155。`i18n-discipline.test.ts` 新增 "no orphan keys in the copy dictionary (F33)" 守卫：正向 5/5 通过；插入孤儿探针 `zzz_orphan_probe` 后精确失败（`copy keys with zero references: expected [ 'zzz_orphan_probe' ] to deeply equal []`），移除后恢复通过（负向实测）。
- 回归（本复审实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 59 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm exec tsc --noEmit` 退出 0；`pnpm test` vitest 135/135（11 文件）+ provider-smoke 3/3；`pnpm tauri build --no-bundle` 成功（`target/release/quotaprism-desktop.exe`）；i18n 门禁 `grep -Rln 'language === "zh"'` 命中仅 `i18n.ts`。

### R2-account-detail 账户详情页切片（2026-12-16）

- **契约（Rust）**：`crates/prism-core` 新增 `AccountDetail = { summary: AccountSummary, snapshot: QuotaSnapshot | null, evidence: ProviderEvidence | null }`（`lib.rs`，`typescript_definitions` 同步登记）。`summary` 原样复用 `AccountSummary`：`credentialRef` 是 `list_accounts` 已暴露的非敏感引用，允许携带、无新增暴露面；「不携带 secret」指 API key 明文/SecretValue/授权头等敏感载荷。`crates/prism-app` 新增 `get_account(accountId)` 用例（未命中返回 `account_not_found`；snapshot 为首次刷新前诚实缺失 `None`；evidence 按 providerId 取注册表与 `list_providers` 同源）；`src-tauri` 注册 `get_account` 命令；`cargo run -p prism-core --example export_types` 重新生成 `apps/desktop/src/generated/types.ts`（禁手写），契约测试 `generated_types_match_contract` 通过。`apps/desktop/src/ipc.ts` 增加类型化 `getAccount`。
- **序列化验收（Rust 测试）**：`prism-core` `account_detail_serialization_carries_no_secret_payload` 断言顶层字段集恰为 summary/snapshot/evidence、summary 字段集恰为 AccountSummary 七字段（含 credentialRef）、递归键名无 secret/apiKey/authorization/password/bearer 等敏感载荷名、明文形态（`sk-`、`Bearer `）不出现而引用串出现；`prism-app` 四条 `get_account` 测试覆盖命中（demo 带快照+证据）/未命中（account_not_found）/首刷前快照缺失/仅暴露 credentialRef。
- **详情入口（与 R1 F7 解耦）**：通知条目维持「定位到账户行」（`TopBar.tsx` 注释与 `copy.locate_account` 不变，`r1-review.test.tsx` F7、`App.test.tsx` "notification entry locates…" 仍锁无详情跳转）；宽屏入口为行内 `[›]` 按钮（aria-label 查看详情/View details，`AccountRow.tsx` `.row-go`，R1 F13 的 ≤1240 隐藏规则继续生效）；≤1240 入口为展开区底部「查看详情」按钮（`.detail-entry`，Tab 可达）。两入口均有测试（`detail-page.test.tsx`）。
- **UI**：内存路由 `account/detail`（`App.tsx` view 状态 + `detailAccountId`，无 URL 路由）；`AccountDetailPage.tsx` 对齐 preview/detail-atlas-dark.png、detail-deepseek-dark.png、detail-remove-modal-dark.png 与 DESIGN.md:61——顶栏返回+身份上下文；Hero（标识+身份+来源标签+窗口分段 role=tablist+大数字+28 点计量+三格信息）；窗口明细卡（q-line 语义 + used/remaining/limit/period/resetAt/nextRecoveryAt 六字段，未知=—）；余额账户逐币种逐行（balance-pairs + 数据说明卡）；右侧来源与新鲜度（sourceLabel、observedAt 相对+绝对）；账户操作：重命名 Modal（`update_account` alias）、启停 Switch role=switch（`update_account` enabled，Enter/Space 可切换）、刷新（`ipc.refresh` + RefreshStatus/stale）、移除确认 Modal（`remove_account`，R1 F25/F26 样式）。余额独立、单位独立、UTC→本地、Demo/Experimental 标注约束不变；未验证证据不冒充已验证（`evidenceText` 兜底档）。
- **前端验收（mock 测试）**：`detail-page.test.tsx` 9 条覆盖 Hero/窗口明细/来源新鲜度/操作渲染、未知=—、余额逐币种、rename→update_account、toggle/键盘→update_account、remove 确认→remove_account、refresh→ipc.refresh、双入口与返回、分段方向键、Modal 焦点收拢。
- **视觉实测（Windows 11，DPI 150%，UIA 驱动 WebView2 + PrintWindow）**：`.review-repro/r2-detail-atlas.png`、`r2-detail-deepseek.png`、`r2-detail-remove-modal.png` 对齐三张 preview（1440×950 CSS 视口）；实测发现顶栏面包屑在详情模式多余，已按 preview 隐藏后复拍。
- **回归（本切片实测输出）**：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 全过（含新增 get_account/序列化用例）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm typecheck` 退出 0；`pnpm test` vitest 144/144（12 文件，R1 F 项锁定无回退）+ provider-smoke 3/3；`pnpm tauri build --no-bundle` 成功；i18n 门禁 `grep -Rln 'language === "zh"'` 命中仅 `i18n.ts`。
- **未验证项**：macOS 未实测；DPI 矩阵仅 150% 档；屏幕阅读器矩阵未实测；真实账户（非 demo）的详情页与更新/移除全流程未在真机逐项人工操作（mock 测试与 demo 实测覆盖）；真实 Tauri 窗口键盘手工核查未执行。

##### R2-account-detail 复审修复（2026-12-16，3 项 confirmed 全部处理）

- **发现 1（.row-go 级联覆盖，R1 F13 被破坏）**：R2 追加的无条件 `.row-go{display:grid}`（`styles.css` 文件末尾段）源顺序晚于 `@media (max-width: 1240px)` 的 `.row-val,.row-go{display:none}`（同特异性 0,1,0），≤1240px 箭头列不隐藏、与展开区「查看详情」双入口并存。修复：文件末尾补 `@media (max-width: 1240px) { .row-head .row-go { display: none } }`（特异性 0,2,0，不依赖源顺序）。锁定：`styles-layout.test.ts` "F13/R2: the arrow column hides at <=1240px by cascade, not by source order"——新增源顺序+特异性级联求值器 `displayRulesFor/effectiveDisplay`，断言 1200/1240px 有效值为 `none`、1440px 为 `grid`（补上原 F13 锁只读 media 块文本的盲区）；负向实测：把隐藏规则改为 `display:grid` 后该用例精确失败（`expected 'grid' to be 'none'`），恢复后通过。
- **发现 2（首屏空态 + 错误伪装 not-found）**：`AccountDetailPage` 原先 `detail===null` 即渲染「账户不存在或已被移除」，首帧（IPC 返回前）与一切加载失败都命中该文案，`loadError` 文本从未渲染。修复：引入 `phase: loading|ready|missing|error`——首帧渲染 `role="status"` 加载态（`copy.loading`）；仅 `account_not_found` 走 not-found 卡；其余失败渲染 `role="alert"` 错误卡（`detailLoadError` 标题 + 捕获的 `loadError` 原文 + 返回按钮）。锁定：`detail-page.test.tsx` "first paint shows the loading state, not the not-found card"（deferred promise 首帧断言）、"an unknown account shows the not-found card (account_not_found)"、"a load failure shows the captured error, not the not-found card"（断言告警含 `storage unavailable` 且无 not-found 文案）。
- **发现 3（刷新后详情不重载）**：刷新只调 `ipc.refresh`，`quota://updated` 仅触发 `App.load()` 总览重载，详情 Hero/窗口明细/余额/observedAt 保持旧快照。修复：`AccountDetailPage` 订阅 `ipc.onRefresh`（`quota://updated`）触发自身 `reload()`（effect 内注册回调，覆盖工具栏/保险库/详情三处刷新来源）。锁定：`detail-page.test.tsx` "a finished refresh reloads the detail snapshot"（触发事件回调后 `getAccount` 第二次调用且 UI 显示新别名）。
- 回归（本复审实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm typecheck` 退出 0；`pnpm test` vitest **149/149**（12 文件，R1/R2 既有锁定无回退）+ provider-smoke 3/3；`pnpm tauri build --no-bundle` 成功；i18n 门禁 grep 命中仅 `i18n.ts`。

##### R2-account-detail 交付核验补修（2026-12-16，按 ask 验收清单逐项复核）

- 本切片以 `b62fefc` 交付后按 ask 验收清单逐项复核实测：①Rust——`cargo test -p prism-app get_account` 4 passed（命中/未命中 account_not_found/首刷前快照缺失/仅 credentialRef）、`cargo test -p prism-core` 3 passed（`generated_types_match_contract`、`account_detail_serialization_carries_no_secret_payload` 断言字段集=AccountSummary+snapshot+evidence、递归键名无 secret/apiKey/authorization 等、明文 `sk-`/`Bearer ` 不出现而 credentialRef 出现）、`cargo test --workspace` 64 passed, 3 ignored、`cargo run -p prism-core --example export_types` 重生成零漂移（`git diff --stat` 空）；②前端——`detail-page.test.tsx` 覆盖渲染/未知=—/余额逐币种/rename→update_account/toggle+键盘→update_account/remove 确认→remove_account/refresh→ipc.refresh/双入口+返回/分段方向键/Modal 焦点收拢/加载-not-found-错误三态/刷新重载；③通知语义——`App.test.tsx` "notification entry locates the account row without a detail route" 仍锁仅定位+焦点落展开按钮（与 R1 F7 一致）。
- **核验发现（视觉对齐，已修）**：详情顶栏标题居中——`.topbar` 为 `justify-content: space-between`，详情模式三子元素（返回钮/标题/操作）把标题挤到中央，与 preview/detail-*.png 的「返回+标题左组合」不符。修复：`TopBar.tsx` 将返回钮与 `.topbar-title` 包入 `.topbar-left`（`styles.css` 增 flex+gap:12px 规则），space-between 恢复「左组｜操作」两段式。锁定：`detail-page.test.tsx` "detail top bar groups the back button with the title (preview layout)"（DOM 结构）+ `styles-layout.test.ts` "R2: the detail top bar groups back + title at the left"（CSS 解析）。
- 视觉复拍（Windows 11，DPI 150%，UIA 驱动 + PrintWindow，1440×950 CSS 视口）：`.review-repro/r2-detail-atlas.png`、`r2-detail-deepseek.png`、`r2-detail-remove-modal.png` 对照 preview/detail-atlas-dark.png、detail-deepseek-dark.png、detail-remove-modal-dark.png——顶栏左组合/身份上下文/Hero（标识+身份胶囊+来源标签+窗口分段 role=tablist+大数+28 点计量+三格）/窗口明细六字段（未知=—）/余额逐币种逐行+数据说明/右列来源与新鲜度+账户操作/移除弹窗（Cancel 次级 + Confirm removal 实心 danger+trash，R1 F25/F26）逐项一致。两处 ask 优先于 preview 的差异（如实声明）：Last success 显示「相对+绝对」（ask 要求相对+绝对，preview 仅相对）、Next recovery 显示 UTC→本地绝对时间（ask 未规定倒计时形态）；截图 locale 为 en，中文文案由 i18n-coverage 锁定。
- 回归（本轮实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm exec tsc --noEmit` 退出 0；`pnpm test` vitest **162/162**（13 文件，R1/R2/R3 既有锁定无回退，含新增顶栏分组 2 条）+ provider-smoke 3/3（`node --test scripts/provider-smoke.test.mjs`）；`pnpm tauri build --no-bundle` 成功（`target/release/quotaprism-desktop.exe`）；i18n 门禁 `grep -Rln 'language === "zh"'` 命中仅 `i18n.ts`。

##### R2-account-detail 复审修复（2026-12-16，1 项 confirmed 全部处理）

- **发现 1（balance chip 位置 + 绿色语义被级联覆盖）**：「Funds available/余额可用」chip 原置于余额 Hero 的 `.detail-note` 内（`AccountDetailPage.tsx` 原 579-599），既不符 preview/detail-deepseek-dark.png 的「identity 行右上角」（原型 views.js:631-646 `balanceChip` 在 `detail-head` 内 `.detail-id` 旁、`chip green`+check 图标），又被 `styles.css` 的 `.detail-note .chip`（0,2,0、源序在后）把 `.chip.green`（0,2,0）的绿色语义覆盖为低额度琥珀样式（计算样式 background rgba(0,0,0,0.28)/color #ffe2a8），与同 note 内的低额度 chip 完全同色。修复：①`AccountDetailPage.tsx` 新增 `balanceChip`（true→`chip green`+Check 图标+`fundsAvailable`；false→`chip amber`+`balanceInsufficientValue`；null→不渲染，views.js:631-641 三态）挂入 `identityHead` 的 `.detail-head`（`space-between`，落右上角），note 内不再有 chip；②`styles.css` `.detail-note .chip` → `.detail-note :where(.chip)`，特异性降至 (0,1,0)，`.chip.green/.chip.amber/.chip.red` 一律凭特异性胜出、与源序无关（R1/R2 级联教训），note 内无色类低额度 chip 保持琥珀。
- 锁定：`detail-page.test.tsx` "the balance chip rides the identity row with its green semantics"（`.detail-head .chip.green` 存在、含 check svg、`.detail-note .chip` 为 null）与 "an insufficient balance shows the amber chip in the identity row"（`.chip.amber`+Insufficient、无 green）；`styles-layout.test.ts` "R2: colour chip variants outrank the detail-note chip rule"（`:where()` 在位 + `selectorSpecificity` 断言 green/amber 规则严格大于 note 规则 + `.chip.green` 声明 var(--green-soft)/var(--green-text)）。**负向实测**：去掉 `:where(` → 精确失败（`note chip rule must wrap .chip in :where(): expected false to be true`）；把 chip 移回 note → 两条 DOM 锁精确失败（`expected null not to be null` ×2）；恢复后全过。
- 视觉复拍（Windows 11，DPI 150%，UIA+PrintWindow，1440×950 CSS）：`.review-repro/r2-detail-deepseek.png`、`r2-detail-remove-modal.png` —— 绿色「✓ Funds available」位于 identity 行右上（绿底绿字），note 仅剩 strong+说明文字，与 preview/detail-deepseek-dark.png 的「✓ 余额可用」位置与语义一致；弹窗背景同页不受影响。
- 回归（本复审实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm exec tsc --noEmit` 退出 0；`pnpm test` vitest **165/165**（13 文件，R1/R2/R3 既有锁定无回退，含新增 3 条）+ provider-smoke 3/3；`pnpm tauri build --no-bundle` 成功（`target/release/quotaprism-desktop.exe`）；i18n 门禁 grep 命中仅 `i18n.ts`。

### R3-connect-v3 连接页 v3 重设计（2026-12-16）

- **范围**：重设计 `apps/desktop/src/ConnectProvider.tsx`（+styles.css connect 段）对齐 `design/prototype-v3` renderConnect（views.js:774-898、connectProviderData:747-771）与 preview/connect-{dark,light,1080-dark}.png。行为保持：`connectOpenrouter/connectDeepseek` IPC、错误分类（connectErrors）、拒 key 不回显（`App.test.tsx` 语义保留并扩展为别名+密钥双输入提交后清空、不入 localStorage）。
- **可选卡恰好两张**：DeepSeek 与 OpenRouter（`i18n.ts` `connectProviders` 表，含 mark/letter/tagline/desc）；选中态淡紫浅底+描边+淡紫勾选（`.provider-option.selected` + `.po-check`），`aria-pressed` 承载选择语义（Chromium UIA 映射为 TogglePattern，实测确认）。其余厂商按原型 `planned-block/planned-chip` 静态展示（`plannedProviders`：Kimi Code · CLI 已验证 / 适配器 Planned、MiniMax/GLM Coding/Codex/Claude Code · Planned），纯 span、无 click 处理。
- **不提供 Demo 卡、不调用 `add_account(providerId:"demo")`**：demo 账户无快照来源（`collect_overview` 仅推送有快照账户，`crates/prism-app/src/lib.rs:405-412`）、调度刷新过滤 `provider_id != "demo"`（lib.rs:472）、`seed_demo` 只种 demo-1/2/3（lib.rs:374-397）——新建 demo 账户将是永不显示的幽灵账户；「加载 Demo 数据」只属空态/重载入口（S5/R1 F35 语义）。测试断言全流程 `ipc.addAccount` 未被调用。
- **表单卡**：别名（仅本机展示）/密钥（只读查询权限即可 + 显示/隐藏密钥切换 + field-help）；白色「验证并连接」胶囊 + 取消；错误为 `role=alert` 危险横幅（无法完成只读验证 + 分类文案）。**右侧三卡**：①步骤指示器（淡紫序号圆：选择供应商→填写凭据→验证并连接，随流程推进——done/current/upcoming + `aria-current="step"`）；②安全边界（存储=系统凭据库、网络=固定 HTTPS 目的地、重定向=拒绝、响应上限=512 KiB · 15 s）；③只读验证说明（选中供应商时点名官方只读端点）。
- **与 preview 的两处偏差（如实声明）**：(a) 步骤指示器内容按 ask 显式指定「选择供应商→填写凭据→验证并连接」且随流程推进（验收 4），与 preview 第一卡「连接后会发生什么」的三步文案不同；(b) 顶栏仍为应用统一顶栏（搜索/通知/刷新/主题/加账户），preview 的返回钮+「只读访问」胶囊属 TopBar 范围，不在本切片（重设计限 ConnectProvider + styles）。其余（双卡/planned 块/表单/勾选态/chips/右列布局）逐项对齐。
- **验收（本轮实测）**：`connect-page.test.tsx` 9 条覆盖恰好两张可选卡+planned 静态无按钮+无 Demo 卡+`add_account` 零调用、选中 aria-pressed+勾选、流程（选卡→填表→验证并连接→成功/失败、拒 key 不回显、双输入清空）、步骤指示器推进（含 in-flight 第 3 步）、取消返回、密钥显隐切换、卡片键盘（Enter/Space）、zh 全文案。既有 `App.test.tsx` 三处连接语义断言迁移（连接视图改断言 DeepSeek 卡；旧副标题改新 desc）。
- **视觉实测（Windows 11，DPI 150%，UIA 驱动 WebView2 + PrintWindow）**：`.review-repro/r3-connect-dark.png`、`r3-connect-light.png`、`r3-connect-1080.png` 对照三张 preview（选中卡/勾选/planned 胶囊/表单/右列三卡/1080 双列与 chips 换行一致；浅色反转白胶囊为黑胶囊符合 token 反转）。UIA 实测备注：`aria-pressed` 按钮暴露 TogglePattern 而非 InvokePattern，截图脚本按模式回退调用。
- **回归（本切片实测输出）**：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm typecheck` 退出 0；`pnpm test` vitest **158/158**（13 文件，R1/R2 锁定无回退）+ provider-smoke 3/3；`pnpm tauri build --no-bundle` 成功；i18n 门禁 grep 命中仅 `i18n.ts`，F33 孤儿键守卫通过（删 4 个被替代的旧键：`experimental_read_your_api_*`×2、`e_g_personal`、`connectSecurity` 函数）。
- **未验证项**：macOS 未实测；DPI 矩阵仅 150% 档；屏幕阅读器矩阵未实测；真实供应商密钥的连接全流程未在本轮真机重跑（语义由 mock 测试覆盖，历史授权见 M2 记录）。

##### R3-connect-v3 复审修复（2026-12-16，2 项 confirmed 全部处理）

- **发现 1（表单字段零间距）**：`<form>` 无 flex/gap 规则，`.field` 仅内部 6px，相邻字段紧贴（原型 views.js:815 为内联 `display:flex;flex-direction:column;gap:14px`，移植时遗漏）。修复：`ConnectProvider.tsx` 表单加 `className="connect-form"`，`styles.css` 增 `.connect-form{display:flex;flex-direction:column;gap:14px}`。锁定：`styles-layout.test.ts` "R3: the connect form stacks its fields at the prototype 14px gap"。负向实测：gap 改 0 → `expected '0' to be '14px'` 精确失败，恢复通过。复拍 `.review-repro/r3-connect-dark.png` 字段间距与 preview 节奏一致。
- **发现 2（缺 ≤1240px 断点）**：原型 app.css:4093-4098 规定 `.dash-grid,.detail-grid,.connect-grid` 在 ≤1240px 收窄为 `minmax(0,1fr) 300px`；实现只有 `.dash-grid` 有该规则，`.connect-grid/.detail-grid` 固定 336px——默认 1080×760 窗口右列 336px ≠ preview connect-1080-dark.png 的 300px（评审像素实测 335-337 vs 298）。修复：`styles.css` 文件末尾按原型补 `@media (max-width:1240px){.connect-grid,.detail-grid{grid-template-columns:minmax(0,1fr) 300px}}`，并把 1020 折叠规则置于其后（吸收 R2 F13 级联教训）。锁定：`styles-layout.test.ts` "R3: connect/detail side columns narrow to 300px at <=1240px and stack at <=1020px"（级联求值器断言 1440→336px、1240/1080→300px、900→1fr）。负向实测：300px 改 336px → `expected 'minmax(0, 1fr) 336px' to be 'minmax(0, 1fr) 300px'` 精确失败，恢复通过。**像素复核（本轮 PIL 扫描）**：重拍 `.review-repro/r3-connect-1080.png`（1620×1200=1080×800@1.5）右列卡片 = 450px 物理 = **300 CSS**，与 `design/prototype-v3/preview/connect-1080-dark.png`（1080×760）右列 x=756-1055 = **300px** 一致；前轮记录「1080 双列……一致」中右列宽度的说法不准确（当时实为 336px），以本条实测为准。
- 回归（本复审实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm typecheck` 退出 0；`pnpm test` vitest **160/160**（13 文件，R1/R2/R3 既有锁定无回退）+ provider-smoke 3/3；`pnpm tauri build --no-bundle` 成功；i18n 门禁 grep 命中仅 `i18n.ts`。

##### R3-connect-v3 交付核验补修（2026-12-16，按 ask 验收清单逐项复核）

- 本切片在工作树中已完整实现（含上方复审 2 项修复），按 ask 五条验收逐项实测：①截图对齐——`.review-repro/r3-connect-{dark,light,1080}.png` 对照 preview/connect-{dark,light,1080-dark}.png（dark/light/1080 三对逐图核对：双卡选中淡紫浅底+描边+淡紫勾选、5 枚 Planned 胶囊静态、表单+白色胶囊（浅色为黑胶囊，token 反转）、右列三卡、1080 右列 300px 与 chips 换行一致）；②恰好两张可选卡+planned 静态+无 Demo 卡——`connect-page.test.tsx` "the picker offers exactly two selectable providers plus a static planned block"（cards=2、planned-block 0 个 button/5 枚 chip、`.connect-main` 无 demo 字样、`ipc.addAccount` 未调用）；③流程——选卡→填表→验证并连接→成功/失败（`a rejected key shows the error banner without echoing the key`：role=alert 分类文案 + key 清空 + body 无回显，App.test "reports a rejected key without displaying or retaining the key" 语义保持）、取消返回、提交双输入清空、全流程 `ipc.addAccount` 零调用（防幽灵 demo 账户）；④步骤指示器随流程推进（`aria-current="step"` 1→2→3 含 in-flight）+ zh 全文案用例；⑤回归全过（下）。
- **核验缺口（已补）**：范围约束「不入 localStorage」此前无锁定断言（实现确无 web storage 写入，`grep -rn "localStorage" apps/desktop/src` 除测试外零命中）。补 `connect-page.test.tsx` "the connect form keeps credentials out of web storage"（`Storage.prototype.setItem` spy 全程未调用 + `localStorage.length`/`sessionStorage.length` 为 0 + body 无密钥明文）。
- **截图时效（已补拍）**：`r3-connect-light.png` 原时间戳早于表单间距复审修复（仅 dark/1080 复拍过），本轮以当前构建补拍覆盖（14px 字段节奏与浅色反转黑胶囊均与 preview 一致）。
- 回归（本轮实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm exec tsc --noEmit` 退出 0；`pnpm exec vitest run` **166/166**（13 文件，R1/R2/R3 既有锁定无回退，含新增存储锁 1 条）；`node --test scripts/provider-smoke.test.mjs` `pass 3 / fail 0`；`pnpm tauri build --no-bundle` 成功（`target/release/quotaprism-desktop.exe`）；i18n 门禁 `grep -Rln 'language === "zh"'` 命中仅 `i18n.ts`。

### R4-settings-full 设置页完整分类（2026-12-16）

- **前置改造（阈值参数化）**：`LOW_THRESHOLD = 15`（`accountStatus.ts:21`）降级为默认值；`accountStatus(account, threshold)` 与新增 `isLowWindow(window, threshold)` 接收阈值参数，窗口内存 state（`App.tsx` `lowThreshold`）下发至全部消费方——状态卡计数与 `thresholdMeta`、预警计数 `lowAlertsFor`（`lowWindowAlert(percent, threshold, …)` 文案随阈值）、托盘摘要/低额度行 `lowLine(threshold)`、行/Hero/详情页低额度判定与 `heroLowChip(threshold)`。滑块改值即时生效；15% 默认行为为回归基线。
- **设置页六分类**（`components/SettingsPage.tsx`，对齐 renderSettings views.js:899-1063）：**常规**——语言（保留 S5 radios）、刷新周期分段 1/5/15 分/手动（窗口内存 + 琥珀标注「仅窗口内存 · 未接入调度（QP-013)」，不假装生效）、开机启动（`Planned` 徽标 + 需授权提示，**不放死开关**——AGENTS.md 约束优先于 preview 的 switch）；**外观**——三卡保留（深/浅/跟随系统，ask 明文「保留」）；**账户**——标识/名称·别名/来源/状态行 + 「查看详情」（R2 路由）+「移除」（确认弹窗 → `remove_account`，R1 F25/F26 样式）；**通知**——低额度阈值滑块 5–40%（窗口内存 +「仅窗口内存 · 不持久化」标注）；**数据与隐私**——本机 SQLite/OS 凭据库/无云端上传说明 + 复制脱敏诊断按钮（`copyDiagnosticsToClipboard`，R1 F27 语义，自 VaultCard 抽出共用）；**关于**——版本 `v0.1.0-dev`（`version.ts` 单一来源，VaultCard 同步引用）+ 构建信息如实显示「未知」（无构建元数据通道）。顶部常驻约束标注「所有设置仅当前窗口内存：不持久化、不跨窗口同步」。
- **托盘联动**：详情「Interval」行改显当前窗口内存刷新周期（`intervalLabel`，0=手动）——与设置页同源，不再恒显 Manual。
- **测试**：`settings-page.test.tsx` 6 条（六分类可达+约束标注、常规三行+Planned 无死开关、**阈值滑块联动**——20% 账户在 15% 默认为 normal、滑至 25 后状态卡 Low=1+Hero「Below 25% threshold」+托盘「1 alert」、回 15 恢复 normal、min/max=5/40、账户分类进详情/移除→`remove_account`、隐私/关于真实信息+zh 全覆盖、键盘可达）；`accountStatus.test.ts` 新增阈值参数化单元（含 ≤ 边界与 15% 默认回归）与 `isLowWindow` 语义。迁移两处旧锁定：`r1-review.test.tsx` F34 改为「每节描述恰好一次」+ Planned 落 autostart 行（Notifications 已实现，原语义失效）；`App.test.tsx` 设置尾部 Planned 断言同迁。
- **视觉实测（Windows 11，DPI 150%，UIA+PrintWindow，1440×950 CSS）**：`.review-repro/r4-settings-dark.png`、`r4-settings-light.png`、`r4-settings-appearance-dark.png` 对照 preview/settings-{dark,light,appearance-dark}.png——左导航六分类+nav-foot、常规三行、分段/Planned/标注 chips、浅色反转黑胶囊逐项一致。**与 preview 的声明差异（ask/约束优先）**：①语言控件沿 S5 radios（preview 为 select）；②开机启动为 Planned 徽标而非 switch（不放死按钮、无假装生效）；③刷新周期默认「手动」而非 preview 的 5 分（QP-013 未接调度，默认手动不假装自动刷新）；④ask 要求的窗口内存标注与未接入 chips 不在 preview 内；⑤外观三卡按 ask「保留」维持 S5 卡形态（preview 为富瓦片），「质感语言」行不在 ask 范围未实现；⑥nav-foot 仅显示真实版本号（preview 附「设计原型」字样，本应用非原型故不显示）。
- **回归（本切片实测输出）**：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm exec tsc --noEmit` 退出 0；`pnpm exec vitest run` **174/174**（14 文件，R1/R2/R3 既有锁定仅 F34/设置 Planned 两处按语义迁移，无其他回退）；`node --test scripts/provider-smoke.test.mjs` `pass 3 / fail 0`；`pnpm tauri build --no-bundle` 成功（`target/release/quotaprism-desktop.exe`）；i18n 门禁 `grep -Rln 'language === "zh"'` 命中仅 `i18n.ts`。
- **未验证项**：macOS 未实测；DPI 仅 150% 档；屏幕阅读器矩阵未实测；阈值滑块的拖拽手势未真机操作（change 事件语义由 mock 测试覆盖）；真实调度器联动（QP-013）与开机启动系统授权均为 Planned，未实现。

##### R4-settings-full 复审修复（2026-12-16，1 项 confirmed 全部处理）

- **发现 1（lowAlertsFor 门槛未接收阈值参数）**：`App.tsx` 低额度门槛 `accountStatus(account)` 未传第二参，回落 `accountStatus.ts` 默认 15%——同函数的窗口过滤与文案已用滑块阈值，唯独门槛脱节。后果（代码直接推出、复审已复现）：滑至 25% 时 20% 账户在状态卡/Hero/托盘均为 Low 但通知铃零预警；滑至 5% 时 10% 账户各处为 Normal，却穿过默认 15% 门槛、随后窗口过滤（≤5%）为空落入余额分支，误报「Balance insufficient for API calls」（余额并非原因且 balanceSufficient 可为 true）。违反 ask 前置改造「预警计数…均接收阈值参数」。修复：`App.tsx:156` 改 `accountStatus(account, threshold)`（一行）。174/174 全绿仍漏检的原因同复审所指：`grep -rn "lowAlerts" --include='*.test.*'` 零命中，无任何测试断言通知铃。
- 锁定：`settings-page.test.tsx` "the notification bell follows the threshold slider (lowAlerts gate)"——双场景：①20% 账户 15% 默认无铃铛点；滑至 25 → 铃铛点出现 + 「20% remaining, below the 25% threshold.」预警；②滑回 5 → 无铃铛点、「No quota alerts right now.」且 **queryByText("Balance insufficient for API calls") 为 null**（误报分支回归锁）。**负向实测**：回退一行修复后该测试精确失败（`AssertionError: expected null not to be null`，场景①铃铛点断言），恢复后通过。铃铛查询定域 `within(getByRole("banner"))`（设置页自有 Notifications 导航钮，复审亦提示该歧义风险）。
- 回归（本复审实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm exec tsc --noEmit` 退出 0；`pnpm exec vitest run` **175/175**（14 文件，既有锁定无回退，含新增铃铛锁 1 条）；`node --test scripts/provider-smoke.test.mjs` `pass 3 / fail 0`；`pnpm tauri build --no-bundle` 成功（`target/release/quotaprism-desktop.exe`）；i18n 门禁 `grep -Rln 'language === "zh"'` 命中仅 `i18n.ts`。

### R5-gsap-motion GSAP 动效套件（2026-12-16）

- **依赖（AGENTS.md 依赖规则）**：新增 `gsap@3.15.1`（`apps/desktop/package.json`，版本锁定于 `pnpm-lock.yaml`）。**收益**：统一调度原型动效曲线与级联时序（DESIGN.md:79-94）、单一入口集中管理 tween 生命周期并在 `prefers-reduced-motion` 下整体跳过，替代零散 CSS 过渡的不可控叠加。**权限**：纯前端动画库，无网络/文件/系统权限；未引入任何与动画无关的 gsap 插件模块（仅 `gsap` 核心 import）；业务语义/DTO/IPC 零改动。不单独开 ADR（依赖新增的收益/权限说明即本文档条目，不涉及架构抽象变更）。
- **统一入口 `apps/desktop/src/motion.ts`**（对照 prototype `js/animate.js`）：`enter(root)` 路由进入 `[data-enter]` `y:14/autoAlpha:0→1`、`stagger .055`、`power3.out`、`clearProps`；`dotsIn` 点阵每列自下而上 `.dot.on` `scale .1→1`、`stagger .025 from:"end"`、列间 `delay .08+i×.09`、数值/标签随后淡入；`metersIn` `.meter > span / .segbar > span` `scaleX 0→1`（transform-only）；`countUp` `[data-count]` 0→值 0.7s power3.out；`popoverIn(el, trigger)` 以触发钮为 transform-origin 缩放淡入（0.9→1，0.24s）；`modalIn(scrim, card)` 遮罩淡入 + 对话框 `scale .94 / y 10→1`；`toastIn/toastOut` 上滑淡入、2.4s 后淡出（含完成回调）；`spin/killSpins` 刷新图标 `rotation 360 repeat -1`（渲染前 kill 旧 tween）；`themeFade` `#app` 0.55→1 交叉淡化。按下反馈保持 CSS `:active` 即时缩放（DESIGN.md:88）。`motionEnabled()` 读 `matchMedia("(prefers-reduced-motion: reduce)")`，`setMotionEnabled()` 供测试开关——reduced 下全部场景 no-op，与 CSS 过渡禁用一致。
- **接线**：App 路由切换 `enter()`（`data-enter` 标于页面标题/Hero/账户行/右列三卡/详情卡/托盘/设置）+ 主题切换 `themeFade()`（首帧跳过）；Popover/Modal/Toast 生命周期各调对应场景；顶栏与托盘刷新钮 `spin/killSpins`；Hero 大数字与详情百分比挂 `data-count`。金额大数不参与计数（countUp 只写纯数字，避免破坏 "CNY 35.43" 格式）。
- **测试**：`motion.test.ts` 9 条——逐场景 mock gsap 断言调用参数（stagger .055/power3.out、from:"end" .025/延时 .08+0.09、scaleX、0.7s 计数与 onComplete 收尾、popover transform-origin 计算、modal/toast 参数与回调、spin 先 kill 后转、themeFade .55→1）+ skip 双路径（`setMotionEnabled(false)` 与 matchMedia reduce mock 下 from/to/fromTo 零调用）；`motion-wiring.test.tsx` 5 条——Modal/Toast/路由与主题/Popover/刷新 spin 的接线断言；`styles-layout.test.ts` 2 条——计量条 transform-only（`transform-origin: left center`、无 width/transition 声明）与按下反馈即时 CSS scale。jsdom 测试默认运行在 reduced-motion（`test-setup.ts` 全局 matchMedia mock），动效测试显式开启——真实 tween 不干扰可见性断言。
- **视觉记录（Windows 11，UIA 复放入场 + PrintWindow）**：`.review-repro/r5-enter-t20.png` 抓到级联中态——大数字计数中（"8%"→12%）、点阵自底部部分点亮（from:"end"）、右列卡仍处 stagger 隐身（DESIGN.md:79-81 逐项可见）；`r5-enter-t24/t28/done.png` 级联推进至终态。**实机 reduced-motion**（`SystemParametersInfo(SPI_SETCLIENTAREAANIMATION)` 置 0 后启动，完毕恢复）：`r5-reduced-midflight.png` 在 +120ms 即完整终态、与 `r5-motion-settled.png`/`r5-reduced-settled.png` 布局一致——无 tween 运行、无跳动。
- **回归（本切片实测输出）**：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm exec tsc --noEmit` 退出 0；`pnpm exec vitest run` **191/191**（16 文件，R1–R4 既有锁定无回退，含新增 16 条）；`node --test scripts/provider-smoke.test.mjs` `pass 3 / fail 0`；`pnpm tauri build --no-bundle` 成功（`target/release/quotaprism-desktop.exe`）；i18n 门禁 `grep -Rln 'language === "zh"'` 命中仅 `i18n.ts`。
- **性能基准**：remaining——冷启动/热弹窗 p50/p95、闲置内存/CPU、20 账户刷新等按「验证策略」待目标机器实测，本轮不做假数据、不以架构推断充数。
- **未验证项**：macOS 未实测；录屏未制作（动效以三时点截图 + tween 参数断言记录）；gsap 动画对低端机的实际帧率未测（性能基准 remaining）；SPI 实机开关仅 Windows 一档验证，macOS/Linux 的 reduced-motion 行为由 matchMedia 逻辑覆盖未实测。

##### R5-gsap-motion 复审修复（2026-12-16，3 项 confirmed 全部处理）

- **发现 1（themeFade 目标不存在，场景实为空跑）**：`motion.ts` `themeFade()` 回退 `document.getElementById("app")`，而应用根节点是 `#root`（`index.html:10`、`main.tsx` `getElementById("root")`；全仓库生产代码无 `id="app"`）——`App.tsx` 无参调用即 `null` 静默返回，0.55→1 交叉淡化永不执行。测试掩盖：`motion.test` 显式传入 `<div id="app">` 绕过回退分支，`motion-wiring` 整体 mock `./motion` 只断言被调用。修复：`motion.ts:224` 回退改 `document.getElementById("root")`。锁定：`motion.test.ts` "themeFade fades the real #root shell and skips without it"（无参调用命中 `#root` 元素、无根节点时 `fromTo` 零调用——正是此前被绕过的分支）。**负向实测**：回退改回 `"app"` → `expected "vi.fn()" to be called with arguments: [ <div id="root"></div>, …(2) ]` 精确失败。
- **发现 2（Toast 双重驱动，GSAP 被 keyframes 覆盖）**：`styles.css` `.toast { animation: toast-in 0.22s both }`、`.toast--out { animation: toast-out 0.2s ease both }` 与 `@keyframes toast-in/toast-out`（原 :3083-3110）作用于同一元素；CSS Animation 声明级联高于内联样式（Cascading 4），GSAP 的 16px/0.3s、8px/0.2s tween 被 `fill:both` 的 keyframes 静默替换（原型 app.css 无 toast keyframes，纯 GSAP 驱动），与本切片「替代零散 CSS 过渡」收益相悖。修复：删除两条 `animation` 声明与两个 `@keyframes` 块，toast 进出只走 `motion.toastIn/toastOut`（reduced-motion 下按语义整体跳过）。锁定：`styles-layout.test.ts` "R5: the toast is driven by the motion entry alone"（`.toast`/`.toast--out` 无 animation 声明 + 全文无 `@keyframes toast-in/toast-out`）。**负向实测**：恢复一条 `animation: toast-in…` → `expected true to be false` 精确失败。
- **发现 3（popoverIn 弹层打开期间逐键重放）**：`Popover` 的 open effect 依赖 `[open, onOpenChange]`，`TopBar` 两处传内联箭头，受控搜索框每次键入触发 App 重渲染→新函数引用→effect 重跑→已开弹层重播 0.9→1 缩放淡入。修复：`Popover.tsx` 采用 Modal 同款 ref 模式（`onOpenChangeRef`，effect 内更新），open effect 依赖收敛为 `[open]`——重放只发生在打开转换，外部关闭/Esc 回调仍为最新引用。锁定：`motion-wiring.test.tsx` "popoverIn replays only on the open transition, never on parent re-renders"（Harness 受控输入 + 每次渲染新内联 `onOpenChange`：打开 1 次、键入两次后仍 1 次）。**负向实测**：依赖改回 `[open, onOpenChange]` → `expected "vi.fn()" to be called 1 times, but got 3 times`（与复审现场一致）。
- 回归（本复审实测输出）：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 64 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无输出；`pnpm exec tsc --noEmit` 退出 0；`pnpm exec vitest run` **194/194**（16 文件，既有锁定无回退，含新增 3 条）；`node --test scripts/provider-smoke.test.mjs` `pass 3 / fail 0`；`pnpm tauri build --no-bundle` 成功（`target/release/quotaprism-desktop.exe`）；i18n 门禁 `grep -Rln 'language === "zh"'` 命中仅 `i18n.ts`。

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


### 产品化修正（2026-12-17）：设置持久化、自动刷新调度、通知与托盘入口

用户实测反馈“根本无法使用、没有托盘、默认中文”，本轮补齐运行时主干（不回退 v3 Electron Blue 视觉）：

- **设置持久化与跨窗口同步**：SQLite schema v3 新增 `settings` 表（`load_setting/save_setting`，v1/v2 事务迁移）；`AppSettings` DTO 默认 `language=zh`、`theme=system`、`refreshIntervalSecs=300`、`lowThreshold=15`、`notificationsEnabled=true`、`quietHours=false`、`trayHintSeen=false`，经 `AccountService::settings/update_settings` 校验并持久化。新增 IPC `get_settings` / `update_settings` 与 `settings://changed` 广播，主窗口与托盘面板共用并即时同步；设置页移除“仅窗口内存/未接入调度”标注，通知分类新增低额度提醒与静默时段开关，阈值与刷新周期真实持久化并生效。
- **自动刷新接入调度器**：`prism-scheduler` 接入 `AccountService`（逐账户 singleflight、429/网络/超时退避、Retry-After、失败保留旧快照），新增 `refresh_account` / `refresh_account_with_status` 与 IPC `refresh_account`；Tauri 启动独立调度线程：启动即刷新一次，之后按持久化刷新周期（1/5/15 分钟，或手动仅保留启动刷新）执行，并广播 `refresh://state`、`quota://updated`，同步托盘提示。详情页“立即刷新”改为只刷新当前账户。
- **低额度通知**：引入 `tauri-plugin-notification`；刷新成功后按阈值筛选非 Demo 账户，使用 `should_notify(account, window, cycle, threshold)` 去重后发送系统通知；支持通知总开关与 23:00–08:00 静默时段；过期快照/Demo 数据不通知。测试机 Windows `ToastEnabled=0`，系统通知的桌面展示未观测；通知分支由 Rust/前端测试与初始化路径覆盖。
- **托盘修复与可发现性**：实机确认托盘图标与面板存在且可打开。Windows 11 默认把新托盘图标收进任务栏 `^` 溢出区，造成“没有托盘”的观感。新增主窗口首次提示横幅（`trayHintSeen` 持久化，可关闭；关闭主窗口且未看过提示时补发一次系统提示）；托盘面板的“设置 / 连接账户 / 打开仪表盘”改走新 IPC `open_main_view(view)`，显示主窗口并广播 `navigate://view` 切换到对应页面（此前三者都只显示总览）；托盘菜单文案随语言本地化，tooltip 显示账户数与低额度预警数；托盘 ID 固定为 `quotaprism`。
- **验证**：`cargo fmt --all -- --check`、`cargo clippy --workspace --all-targets -- -D warnings`、`cargo test --workspace` 通过（prism-app 21、prism-storage 7、desktop 5 等）；`pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`（201 项 UI + 3 项脚本）、`pnpm build`、`pnpm tauri build --no-bundle` 通过。Windows 实机（release 可执行文件）验证：首次启动中文界面与托盘提示横幅；通知页静默时段开关写入 SQLite `settings` 表（`user_version=3`），重启后保持开启；提示横幅关闭写入 `trayHintSeen`；托盘面板为中文，面板设置按钮能把主窗口切到“设置”页；`tray_icon_app` 隐藏窗口存在。未验证：macOS；真实账户完整周期自动刷新观测；系统通知桌面展示（本机 ToastEnabled=0）；Windows 11 托盘图标需用户从 `^` 拖到任务栏才能常驻可见。


### 托盘交互修正（2026-12-17 后续）

用户指出主窗口里的“托盘面板”页面是原型遗留、真实托盘面板应随托盘图标出现。本轮修正：

- 移除主窗口内 `tray` 视图、侧栏“托盘面板”入口与快捷操作“托盘面板”按钮；`TrayPanel` 只由 `?panel=1` 托盘窗口渲染。清理对应 i18n 键（`trayNotes`、`tray_panel`、`shellTitles/Contexts.tray`）与旧测试，新增 `tray-panel.test.tsx` 直接覆盖托盘组件（展开明细、平衡/低价行、pin aria、双语、空态、相对时间、箭头键切换等）。
- 托盘交互：悬停图标 180ms 后弹出面板（不抢焦点）；监视线程在指针停留于图标或面板内时保持打开，离开两者约 420ms 后自动收起；未固定且面板失焦时仍自动隐藏。左键点击托盘图标：悬停弹出的面板首次点击改为聚焦（便于键盘/点击操作），已聚焦时点击收起；右键菜单不变。
- 实机验证（用户提供的真实 DeepSeek 账户）：启动新版后 `quota_snapshots.observed_at` 由启动前的 07:00:54Z 更新为 07:03:51Z（启动自动刷新成功）；在设置中改为 1 分钟刷新周期后，约 60 秒观察到 `observed_at` 再次更新（07:04:51Z，周期自动刷新成功），随后恢复默认 5 分钟设置；主窗口图标栏只剩总览/连接/设置三个入口、快捷操作不再出现托盘项；悬停托盘图标可弹出面板并随指针离开自动收起（桌面存在外部指针干扰，逐帧稳定性以逻辑与首次实测为准）。验证记录不包含密钥、账户名或金额。
- 门禁：`cargo fmt --check`、`clippy -D warnings`、`cargo test --workspace`、`pnpm format:check`、`pnpm lint`、`pnpm typecheck`、`pnpm test`（199 项 + 3 项脚本）、`pnpm build`、`pnpm tauri build` 通过。

### 多供应商只读接入（2026-12-17）：Kimi、MiniMax、GLM、Xiaomi MiMo

用户要求参考 cc-switch 与各供应商官方文档，接入主流供应商。本轮实现单一 API Key 可读取的 6 类新适配器（含国内/国际站点变体），继续遵守只读、固定 HTTPS、禁止 redirect、响应体上限与凭据脱敏约束：

- **新增适配器（`crates/prism-providers`）**：
  - `mimo-balance`：`GET https://api.xiaomimimo.com/v1/platform/balance`（Bearer `sk-` Key）；`total_available`/`gift_balance`/`cash_balance` → Total/Granted/ToppedUp，保留字符串精度与 `is_available`，不生成百分比。
  - `mimo-token-plan`：`GET https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan`（Bearer `tp-` Key）；`quota.total/used/remaining_credits` 为 `Credit` 窗口，`period.end_at`（UTC）作为 `resetAt`；总额度为 0 时百分比保持未知。
  - `minimax-cn` / `minimax-global`：官方 `GET /backend/account/token_plan/remains_percent`（`api.minimax.cn` / `api.minimax.io`）；只取 `model_remains[model_name="general"]`，5 小时/周窗口读取 `used/total` 百分比与状态（3=不适用则省略），毫秒时间戳转 UTC；`base_resp` 1016/1003 映射鉴权/权限错误。
  - `kimi-code-cn` / `kimi-code-global`：`GET /coding/v1/usages`（`api.kimi.com` / `api.kimi.ai`）；兼容旧 `limits[].detail` + `usage` 计数形态与新 `usages.limit_5h/7d/month_*` 比率形态；缺失窗口不补 0，全部缺失返回 `no_active_plan`。
  - `kimi-open-platform-cn` / `kimi-open-platform-global`：官方 `GET /v1/users/me/balance`（`api.moonshot.cn` CNY / `api.moonshot.ai` USD）；available/voucher/cash → Total/Granted/ToppedUp，现金可为负，不推断 `balance_sufficient`。
  - `glm-coding-cn` / `glm-coding-global`：`GET /api/monitor/usage/quota/limit`（`open.bigmodel.cn` / `api.z.ai`，`Authorization` 为原始 Key）；`TOKENS_LIMIT`/`CREDIT_LIMIT` 按 `unit=3`/`6` 映射 5 小时/周窗口，未知单位按重置时间回退，`TIME_LIMIT` → MCP 月用量；按量 Key 的“无 Coding Plan”业务错误映射 `no_active_plan`。
  - 所有适配器使用 15 秒超时、512 KiB 响应上限与脱敏错误；新增官方文档示例/合成 fixture（`fixtures/providers/{mimo,minimax,kimi-code,glm-coding}`）与每适配器 `#[ignore]` 真实授权 smoke。
  - 证据目录把上述适配器标为 Experimental 并更新官方文档链接；Kimi CLI 触顶 smoke 保留但明确适配器授权 smoke 未运行。新增 [ADR-0021](adr/0021-m2-multi-provider-read-only.md)，同步 `docs/PROVIDERS.md`。
- **连接流程与运行时**：`AccountService` 注册 12 个真实适配器（加 Demo 共 13 个 `ProviderSummary`）；Tauri/前端 IPC 合并为 `connect_provider(provider_id, alias, api_key)`。连接页目录扩展为 8 个入口（DeepSeek、OpenRouter、Kimi Code、Kimi Open Platform、MiniMax M Plan、GLM Coding Plan、Xiaomi MiMo、MiMo Token Plan）；Kimi/MiniMax/GLM 表单新增“账号站点”（国内站默认/国际站）原生 radio，提交映射到独立适配器 ID，不跨站重试。新增 `no_active_plan`/`provider_error` 错误文案、供应商标记颜色与 `markClassFor` 映射。计划中胶囊更新为通义千问/百炼与腾讯混元/TokenHub（官方额度分别依赖控制台会话/阿里云 AK-SK 与云 API TC3 签名，不适合单一 API Key，本阶段不接入）+ Codex + Claude Code。
- **测试与验证**：Rust 新增 24 项 provider 离线单测与 10 项 `#[ignore]` 真实授权 smoke（正常/零值/缺失/多窗口/新老形态/业务错误/无套餐/请求头与主机/错误脱敏）；前端 `connect-page.test.tsx` 覆盖 8 个入口、站点默认国内与切换后提交 `minimax-global`、无区域供应商不显示站点选择；`accountStatus.test.ts` 覆盖新供应商标记。文档与 README 中英文同步。真实账户 smoke 待用户用各平台 Key 执行（环境变量与测试名见 `docs/PROVIDERS.md`）；验证记录不包含任何密钥或账户数据。

### UI 打磨与托盘交互修正（2026-12-17 后续）

用户实测连接 GLM / MiniMax 账户后反馈：点阵图与来源标签截断、部分卡片过大、托盘左键会弹出面板影响长按拖动。本轮打磨：

- **托盘仅悬停展开**：移除 `TrayIconEvent::Click` 与 `toggle_panel`，左键不再弹出/收起面板，保留给 Windows 系统长按拖动；悬停 Enter 180ms 后打开面板（不抢焦点），指针离开图标和面板约 420ms 自动收起，面板内点击聚焦后按失焦规则隐藏，右键菜单不变。同步更新托盘提示横幅与 README / UI 文档文案。
- **点阵图标签**：`DotChart` 改为两行短标签（短窗口名 / 供应商短名，去掉 `(CN)/(Global)` 后缀，如 `5 小时` / `GLM`、`每周` / `MiniMax`），移除 `text-overflow: ellipsis` 截断；`quotaLabelFor` / `quotaShortLabel` 为 `five-hour/weekly/monthly-total/monthly-code/mcp-monthly/token-plan-period` 等新窗口补齐中文标签与回退映射（含 `rolling/credits/tokens` 演示窗口）。
- **来源标签与账户行**：`row-meta` 改为 flex 布局，别名可省略但 `src-tag` 固定完整显示（`官方 API · 实验性`）；名称列拓宽至 156–208px（紧凑断点 132–176px），长供应商名（如 `Kimi Open Platform (CN)`）完整显示；行内边距与窗口间距收紧。
- **其他供应商细节**：`markLetterFor()` 统一各行/详情/托盘/设置/连接页的供应商字母标记（`D / OR / KC / KP / MM / GL / Mi / TP`）；连接表单按供应商显示 Key 占位提示（如 `M Plan 订阅 Key（非按量付费）`、`tp- 专属 Key`）。
- **卡片尺寸收紧**：右侧状态/快捷/Vault 卡统一紧凑内边距（14px 16px），Vault 卡移除 `flex: 1` 不再拉伸成超高卡片，快捷操作第三按钮占满一行；Hero 内边距/点阵行距收紧（点 7px 不变，行距 4→3px）；账户行与连接页供应商卡（13px 15px 内边距、11.5px 描述）更紧凑。
- **聚焦选择逻辑**：`focusWindow` 在剩余最低/已用最高出现相同百分比时，优先选择重置时间更近的窗口，其次保持数组顺序（避免相等值靠添加顺序决定焦点）。
- **测试与验证**：新增 `accountStatus.test.ts` 覆盖字母标记、短标签、窗口标签本地化与聚焦并列规则；`connect-page.test.tsx` 覆盖按供应商 Key 占位提示；`styles-layout.test.ts` 锁定两行点阵标签无省略号、来源标签不收缩、Vault 卡不再 `flex: 1` 与侧栏紧凑内边距；`r1-review.test.tsx` F15 迁移到两行标签结构。真实窗口（release）验证：点阵图四列显示 `5 小时/GLM`、`每周/GLM`、`5 小时/MiniMax`、`每周/MiniMax` 无截断；账户行来源标签完整显示、标记为 `GL/MM/D`；连接页 8 张卡更紧凑且字母一致。左键拖动/悬停托盘需在 Windows 任务栏托盘区人工复核（本机未自动化拖动托盘图标）。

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

### 用户裁决记录（2026-12-16）

对实现报告列出的开放项，用户逐条裁决（均按建议通过）：

1. **连接页「预览认证失败」链接**：不移植。真实错误路径已覆盖（expired/fail Key 与网络失败走同一错误横幅），不在生产 UI 放置伪造错误的演示脚手架；本条与 preview 的差异为**声明偏差**。
2. **顶栏快捷主题圆钮**：保留（4 圆钮 + 白胶囊），与「设置 → 外观」入口并存；与 preview/dashboard-dark.png 的 3 钮差异为**有意保留**（高频快捷切换）。
3. **设置 → 外观页**：升级为 preview/settings-appearance-*.png 的富瓦片形态（迷你 UI 预览 + 副标题 + 「质感语言 Electron Blue」行）。
4. **更新时间格式**：相对时间 + 悬浮 title 显示绝对时间（账户行此前已具备；托盘展开区本次对齐）。
5. **版本显示**：改为真实版本 `0.1.0`（与 package.json / tauri.conf.json / Cargo.toml 一致），移除原型遗留标签 `v0.1.0-dev`。
6. **遗留清理**：孤儿 i18n 键经查已在 R1 修复中清除（现存 `official_api_exp` 等均为在用键）；gsap 由 `^3.15.1` 钉死为 `3.15.1` 并同步 pnpm-lock。

附加对齐（同类视觉项，按定稿 preview 一并处理）：余额金额改用货币符号格式（`¥49.5889` / `$0.00123456`，对齐 preview/detail-deepseek-dark.png），无符号币种回退 `CODE amount`；空金额显示「未报告 / Not reported」且不带币种后缀。

### 正式使用修正（2026-12-16）：Demo 显式加载、独立供应商选择页、仪表盘遗留清理

用户实测截图反馈三点：正式使用仍自动包含演示数据；「添加账户」只有两个供应商且平铺在仪表盘上；应打开一个页面选择供应商。按此修正：

- **Demo 不再自动注入（Rust `crates/prism-app`）**：`collect_overview` 与 `refresh_accounts_inner` 删除 `seed_demo()` 调用；空概览的 `Overview.demo` 由空集合 `all()` 误真改为 `!accounts.is_empty() && all(demo)`。新增显式 `load_demo()`（种入 Demo 并返回总览）与 `remove_demo()`（清理全部 `provider_id == "demo"` 账户及快照）。`AccountService::open` 启动时清理旧版本已写入 SQLite 的 Demo 账户（会话预览，不跨重启保留，符合 MVP F01「Demo 不写入真实历史」）。
- **IPC**：Tauri 注册 `load_demo` / `remove_demo`（阻塞线程执行，成功后发 `accounts://changed`）；`ipc.ts` 增加类型化 `loadDemo()` / `removeDemo()`。前端空态「加载 Demo 数据」调用 `loadDemo`，演示横幅新增「移除演示数据」按钮调用 `removeDemo`；空态列表卡片改为原型单行说明，不再重复平铺账户按钮。
- **供应商选择流程**：删除仪表盘底部遗留的 `ConnectTriggers`（「连接 DeepSeek / 连接 OpenRouter」两个平铺按钮）。点击顶栏「连接账户」/空态按钮统一进入连接视图；连接页改为两步页面：第 1 步独立的「选择供应商」页（DeepSeek / OpenRouter 两张卡可进入，Kimi Code / MiniMax / GLM Coding / Codex / Claude Code 仍为 Planned 静态胶囊，无 Demo 卡），第 2 步对应供应商的凭据表单页（顶部含「更换供应商」返回选择页与所选供应商说明）。连接视图顶栏对齐原型：返回箭头 + 标题/上下文 + 只读胶囊，不展示搜索/通知/刷新/添加按钮。
- **仪表盘对齐定稿原型**：移除营销式 `.page-heading`（「更清晰地查看额度。」等）、顶栏面包屑与账户区副标题；清理对应孤儿 i18n 键（共 15 个）。保留演示横幅（仅显式加载后显示）及实时状态行。
- **测试**：Rust 新增/改写 `demo_is_explicit_opt_in_and_never_auto_seeded`、`reopening_a_real_database_clears_legacy_demo_accounts`，更新引用 Demo fixture 的测试改走 `load_demo()`；前端 `connect-page.test.tsx` 重写为选择页→表单页流程（含无平铺按钮、无表单同屏、`Change provider` 返回、键盘原生按钮、取消/返回、步骤指示器、zh 文案、无 web storage 写入），`App.test.tsx` 新增空态显式加载、演示横幅移除、仪表盘无平铺连接按钮用例并迁移旧标题断言；`motion-wiring` 等待异步状态稳定。
- **文档**：`docs/ARCHITECTURE.md`（IPC 与 SQLite 语义）、`docs/PROVIDERS.md`（Demo 状态）、`docs/UI.md`、`README.md`、`README.zh-CN.md`（首次启动空库、显式加载/移除 Demo、连接账户两步流程）同步。
- **验证（本机 Windows，2026-12-16 实测）**：`cargo fmt --all -- --check` 通过；`cargo clippy --workspace --all-targets -- -D warnings` 无问题；`cargo test --workspace` 65 passed, 3 ignored（15 suites）；`pnpm format:check` 通过；`pnpm lint` 无问题；`pnpm typecheck` 通过；`pnpm test` 196/196（16 文件）+ provider-smoke 3/3；`pnpm build` 成功；`pnpm tauri build --no-bundle` 成功；`pnpm tauri build` 已重新生成 Windows 安装包（`target/release/bundle/nsis/QuotaPrism_0.1.0_x64-setup.exe` 与 `target/release/bundle/msi/QuotaPrism_0.1.0_x64_en-US.msi`；README 构建指南的产物路径已更正为仓库根 `target/release/bundle/`）。未验证项：macOS 未实测；旧数据库清理仅在 Rust 单测覆盖，未在真实用户数据目录上做实机重启观测；真实供应商连接未在本轮重复调用；新安装包未执行安装向导实测。
