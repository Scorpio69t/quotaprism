# QuotaPrism Monitor · 高保真交互原型 v3（Electron Blue）

第三轮重设计的原型：按用户提供的深色金融仪表盘参考，采用 **OLED 近黑外壳 + 唯一电光蓝焦点卡 + 中性炭灰卡片** 的视觉语言（Electron Blue：淡紫强调色、Bahnschrift 数字、窄图标栏、圆形图标按钮、白色胶囊主按钮、玻璃保险库卡），动效由本地化的 **GSAP 3.15.1** 驱动。配色三易：玫红（Rose Ink）被否 → 电子青被否（「只有青色我不喜欢」）→ 定为淡紫强调 + 电光蓝焦点卡，布局始终零改动。深色为主视觉、浅色为配套主题。全部为虚构演示数据与本地内存交互；领域语义与 v1/v2 保持一致。

> v1（Ice-glass Ink）在 `../prototype/`，v2（macOS Native）在 `../prototype-v2/`，供对比；本目录为独立完整的 v3。视觉规范见 `DESIGN.md`。

## 打开与预览

```sh
cd design/prototype-v3
python -m http.server 4175 --bind 127.0.0.1
```

浏览器打开 <http://127.0.0.1:4175/>。纯静态、无外链资源、无构建步骤；GSAP 位于 `vendor/gsap.min.js`（3.15.1）。字体使用系统本地字体（Bahnschrift / Segoe UI Variable / Cascadia Code / PingFang SC），无网络请求。

- 页面底部有原型导览条：总览 / 连接 / 设置 / 托盘 / 状态，右侧切换深浅主题、语言（中 / EN）、重置演示数据。
- 地址后加 `?clean=1` 可隐藏导览条与 Toast，便于截图审阅。
- 视口 ≤1100px（含应用默认窗口 1080 × 760）时窗口铺满视口。

## 演示流程（与 v1/v2 等价）

1. **总览**：Hero 显示最低剩余窗口（Nova Studio 12%，低于 15% 阈值），右侧点阵图每个窗口一列（6 × 8 点，每点约 2.1%）；分段控件切换剩余/已用；搜索 Popover 筛选账户；通知 Popover 显示低额度提醒；刷新按钮旋转演示。账户为单层列表行（计量条、主数值、状态胶囊、更新时间）；右列为状态概览（分段条 + 图例）、快捷操作、本地保险库。
2. **账户详情**：点击账户行进入。可切换窗口、重命名（弹窗）、启停、立即刷新、移除（确认弹窗 → 返回总览 + Toast）；DeepSeek 详情按币种展示余额，不生成百分比。
3. **连接账户**：选择 DeepSeek / OpenRouter → 填写别名与 Key → 验证并连接（成功自动返回总览并新增账户）；Key 含 `expired`/`fail` 演示认证失败；「预览认证失败」按钮。
4. **设置**：常规（语言 / 刷新周期 / 开机启动）、外观（深色 / 浅色 / 跟随系统 + 迷你窗口预览）、账户、通知（阈值滑块实时影响总览）、数据与隐私、关于。
5. **托盘快捷面板**：400 × 580 独立面板；剩余/已用、最低剩余排序、展开账户详情、固定、刷新、打开仪表盘 / 连接 / 设置。
6. **状态与数据语义**：加载骨架、空态（连接 / 加载 Demo）、过期 stale（重试 → 成功态）、认证失败、未知 ≠ 零 / 余额独立示例、状态与来源徽标。

重置：导览条最右侧旋转图标恢复初始 4 个账户、15% 阈值、中文、深色、默认排序。

## 动效（GSAP）

- 进入：卡片 stagger 上移淡入（power3.out）；Hero 点阵逐列自下而上点亮；计量条 scaleX 生长；Hero / 详情大数字计数。
- 弹层：Popover 锚定触发按钮缩放淡入；Modal 遮罩 + 对话框缩放；Toast 上滑淡入。
- 状态：刷新图标旋转；主题切换交叉淡化；分段控件按下回弹。
- 可访问性：`prefers-reduced-motion: reduce` 下全部跳过并静态呈现；`prefers-reduced-transparency` 移除毛玻璃；`prefers-contrast: more` 加粗边框；`:focus-visible` 淡紫焦点环。

## 视觉规范与文档

- 视觉规范：`DESIGN.md`（参考图 DNA 映射、色板、字阶、组件、响应式、动效、与 v2 差异）
- 页面与跳转：`prototype.json`
- 浏览器检查记录：`verification.json`
- 预览截图：`preview/`（dashboard / detail / connect / settings / states / tray × 深浅主题 × 1440 × 900 与 1080 × 760，另含外观页、搜索浮层、移除弹窗、空态、最小窗口 800 × 600）
- 源码：`index.html`、`css/app.css`、`js/data.js`、`js/animate.js`、`js/views.js`、`js/app.js`、`vendor/gsap.min.js`

## 预览检查状态

在本机通过 Playwright（Chromium）打开 `http://127.0.0.1:4175/` 实际检查并截图，详见 `verification.json`：

- 页面：dashboard、account-detail（Atlas / DeepSeek）、connect、settings（常规 / 外观）、tray、states，深色与浅色均通过；1440 × 900、1080 × 760（应用默认窗口）无横向溢出（`scrollWidth <= clientWidth`）；仪表盘在两种尺寸下均收进一屏（`scrollHeight = clientHeight`）；最小窗口 800 × 600 降级为单列，文档级无滚动条。
- 流程：连接失败（空字段 / `expired` Key → 内联错误横幅、保留输入）、连接成功（→ 自动返回总览 + 新增账户 + Toast）、最低剩余排序、剩余/已用切换、搜索筛选与清除、通知浮层、重命名（含空值校验）、窗口切换、启停、账户刷新、移除弹窗取消 / 确认、返回、托盘展开 / 排序 / 固定 / 打开仪表盘、状态页重试、空态加载 Demo、全部刷新、刷新周期 / 语言 / 主题切换，全部通过。
- 动效清理：动画结束后无残留内联 `opacity / transform / visibility`（`clearProps` 生效）。
- 控制台：0 错误；无外部运行时资源请求。
- 未覆盖：真实 Tauri WebView、系统托盘、DPI 缩放与屏幕阅读器矩阵；`file://` 协议未在宿主验证；设置与数据仅内存生效。设计方向待用户审阅。
