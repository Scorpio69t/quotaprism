# QuotaPrism Monitor · 高保真交互原型 v2（macOS Native）

第二轮完全重设计的原型：采用 **Apple / macOS 原生设计语言**（浅色为主 + 深色配套、系统字体、系统蓝、毛玻璃侧栏/工具栏、分组卡片、语义色），动效由本地化的 **GSAP 3.15.1** 驱动。全部为虚构演示数据与本地内存交互；领域语义与 v1 保持一致。

> v1（Ice-glass Ink）保留在 `../prototype/` 供对比；本目录为独立完整的 v2。

## 打开与预览

```sh
cd design/prototype-v2
python -m http.server 4174 --bind 127.0.0.1
```

浏览器打开 <http://127.0.0.1:4174/>。纯静态、无外链资源、无构建步骤；GSAP 位于 `vendor/gsap.min.js`（3.15.1，Apache/GreenSock 标准许可）。

- 页面底部有原型导览条：总览 / 连接 / 设置 / 托盘 / 状态，右侧切换深浅主题、语言（中 / EN）、重置演示数据。
- 地址后加 `?clean=1` 可隐藏导览条与 Toast，便于截图审阅。

## 演示流程（与 v1 等价）

1. **总览**：Hero 显示最低剩余窗口（Nova Studio 12%，低于 15% 阈值）；分段控件切换剩余/已用；点阵按窗口占比绘制（焦点行 7px）。搜索 Popover 筛选账户；通知 Popover 显示低额度提醒；刷新按钮旋转演示。
2. **账户详情**：点击账户卡进入。可切换窗口、重命名（弹窗）、启停、立即刷新、移除（确认弹窗 → 返回总览 + Toast）；DeepSeek 详情按币种展示余额，不生成百分比。
3. **连接账户**：选择 DeepSeek / OpenRouter → 填写别名与 Key → 验证并连接（成功自动返回总览并新增账户）；Key 含 `expired`/`fail` 演示认证失败；「预览认证失败」按钮。
4. **设置**：常规（语言 / 刷新周期 / 开机启动）、外观（浅色 / 深色 / 跟随系统 + 迷你窗口预览）、账户、通知（阈值滑块实时影响总览）、数据与隐私、关于。
5. **托盘快捷面板**：400 × 580 独立面板；剩余/已用、最低剩余排序、展开账户详情、固定、刷新、打开仪表盘 / 连接 / 设置。
6. **状态与数据语义**：加载骨架、空态（连接 / 加载 Demo）、过期 stale（重试 → 成功态）、认证失败、未知 ≠ 零 / 余额独立示例、状态与来源徽标。

重置：导览条最右侧旋转图标恢复初始 4 个账户、15% 阈值、中文、浅色、默认排序。

## 动效（GSAP）

- 进入：卡片 stagger 上移淡入（power3.out）；点阵点亮（scale stagger）；计量条 scaleX 生长；Hero / 详情大数字计数。
- 弹层：Popover 锚定触发按钮缩放淡入；Modal 遮罩 + 对话框缩放；Toast 上滑淡入。
- 状态：刷新图标旋转；主题切换交叉淡化；分段控件按下回弹。
- 可访问性：`prefers-reduced-motion: reduce` 下全部跳过并静态呈现；`prefers-reduced-transparency` 移除毛玻璃；`prefers-contrast: more` 加粗边框；`:focus-visible` 3px 系统蓝焦点环。

## 视觉规范与文档

- 视觉规范：`DESIGN.md`（色板、字阶、组件、动效、与 v1 差异）
- 页面与跳转：`prototype.json`
- 浏览器检查记录：`verification.json`
- 预览截图：`preview/`（dashboard / detail / connect / settings / states / tray × 浅深主题 + 1080 × 760）
- 源码：`index.html`、`css/app.css`、`js/data.js`、`js/animate.js`、`js/views.js`、`js/app.js`、`vendor/gsap.min.js`

## 预览检查状态

在本机通过 Playwright（Chromium）打开 `http://127.0.0.1:4174/` 实际检查并截图：

- 页面：dashboard、account-detail（Atlas / DeepSeek）、connect、settings（常规 / 外观）、tray、states 全部通过；浅色与深色主题通过；1440 × 900 与 1080 × 760 无横向溢出（`scrollWidth <= clientWidth`）；托盘面板 400 × 580。
- 流程：连接失败（`expired` Key → 内联错误横幅）、连接成功（loading → 成功 → 自动返回总览 + 新增账户）、最低剩余排序、剩余/已用切换、重命名、移除弹窗取消、搜索筛选与清除、托盘展开与固定、状态页重试，全部通过。
- 动效清理：动画结束后无残留内联 `opacity/visibility/transform`（`clearProps` 生效，hover 正常）。
- 控制台：0 错误、0 警告；无外部运行时资源请求（GSAP 为本地 vendor）。
- 未覆盖：真实 Tauri WebView、系统托盘、DPI 缩放与屏幕阅读器矩阵；`file://` 协议未在宿主验证；设置与数据仅内存生效。
