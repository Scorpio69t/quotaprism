/* QuotaPrism prototype v3 "Electron Blue" · views (OLED dark + electric-blue focal card, same domain model as v1/v2) */

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function percentText(val) {
  if (val == null) return "—";
  return `${Math.round(val)}%`;
}

function isDemoAnywhere() {
  return state.accounts.some((a) => a.source === "demo");
}

function windowDetailText(acc, w) {
  const view = state.view;
  if (view === "remaining") {
    if (w.remaining != null && w.limit != null) {
      return t(`${w.remaining} / ${w.limit} ${L(w.unit)}`, `${w.remaining} / ${w.limit} ${L(w.unit)}`);
    }
    if (w.remainingPct != null) return percentText(w.remainingPct);
    return t("剩余数量不可用", "Remaining unavailable");
  }
  if (w.used != null && w.limit != null) {
    return t(`${w.used} / ${w.limit} ${L(w.unit)}`, `${w.used} / ${w.limit} ${L(w.unit)}`);
  }
  if (w.usedPct != null) return percentText(w.usedPct);
  return t("已用数量不可用", "Used unavailable");
}

function bigDots(val, low) {
  const count = 28;
  const onCount = val == null ? 0 : Math.round((Math.max(0, Math.min(100, val)) / 100) * count);
  let dots = "";
  for (let i = 0; i < count; i += 1) {
    dots += val == null ? '<span class="dot unknown"></span>' : `<span class="dot ${i < onCount ? "on" : ""}"></span>`;
  }
  return `<div class="big-dots ${low ? "is-low" : ""}" aria-hidden="true">${dots}</div>`;
}

/* ---------- shell: sidebar + toolbar ---------- */

function sidebar(route) {
  const isOverview = route.name === "dashboard" || route.name === "detail";
  const cls = (active) => `rail-btn ${active ? "active" : ""}`;
  return `<aside class="rail">
    <a class="rail-logo" href="#/dashboard" aria-label="QuotaPrism">${icon("gauge")}</a>
    <nav class="rail-nav" aria-label="${t("主导航", "Primary navigation")}">
      <a class="${cls(isOverview)}" href="#/dashboard" aria-label="${t("总览", "Overview")}" title="${t("总览", "Overview")}">${icon("grid")}</a>
      <a class="${cls(route.name === "connect")}" href="#/connect" aria-label="${t("连接账户", "Connect account")}" title="${t("连接账户", "Connect account")}">${icon("key")}</a>
      <a class="${cls(false)}" href="#/tray" aria-label="${t("托盘面板", "Tray panel")}" title="${t("托盘面板", "Tray panel")}">${icon("panel")}</a>
      <a class="${cls(route.name === "settings")}" href="#/settings" aria-label="${t("设置", "Settings")}" title="${t("设置", "Settings")}">${icon("sliders")}</a>
    </nav>
    <div class="rail-bottom">
      <button class="rail-avatar" data-action="show-local-note" aria-label="${t("本地优先状态", "Local-first status")}" title="${t("本地优先 · 数据仅存本机", "Local-first · data stays on device")}">${icon("shield")}</button>
    </div>
  </aside>`;
}

function bellLowWindow() {
  let best = null;
  state.accounts.forEach((acc) => {
    acc.windows.forEach((w) => {
      if (w.remainingPct == null) return;
      if (!best || w.remainingPct < best.w.remainingPct) best = { acc, w };
    });
  });
  return best;
}

function bellAccountName() {
  const hit = bellLowWindow();
  return hit ? `${hit.acc.providerName} · ${L(hit.acc.alias)}` : "";
}

function bellAccountPct() {
  const hit = bellLowWindow();
  return hit ? Math.round(hit.w.remainingPct) : "";
}

function bellAccountId() {
  const hit = bellLowWindow();
  return hit ? hit.acc.id : "";
}

function dashboardActions() {
  const popSearch = state.popover === "search";
  const popBell = state.popover === "bell";
  const lowCount = statusSummary().low;
  return `
    <div class="popover-wrap">
      <button class="icon-btn ${popSearch ? "active" : ""}" data-action="toggle-popover" data-popover="search" aria-label="${t("搜索账户", "Search accounts")}" aria-expanded="${popSearch}">${icon("search")}</button>
      ${
        popSearch
          ? `<div class="popover" role="dialog" aria-label="${t("搜索账户", "Search accounts")}">
              <h3>${t("搜索账户", "Search accounts")}</h3>
              <div class="search-field">${icon("search")}<input id="search-input" type="search" placeholder="${t("按名称、别名或来源筛选", "Filter by name, alias, or source")}" value="${esc(state.query)}" autocomplete="off" /></div>
              <div class="search-hint">${t("仅筛选账户卡片，不改变排序", "Filters account cards without changing sort")}</div>
            </div>`
          : ""
      }
    </div>
    <div class="popover-wrap">
      <button class="icon-btn ${popBell ? "active" : ""}" data-action="toggle-popover" data-popover="bell" aria-label="${t("通知", "Notifications")}" aria-expanded="${popBell}">${icon("bell")}${lowCount > 0 ? '<span class="notify-dot"></span>' : ""}</button>
      ${
        popBell
          ? `<div class="popover" role="dialog" aria-label="${t("通知", "Notifications")}">
              <h3>${t("额度通知", "Quota alerts")}</h3>
              ${
                lowCount > 0
                  ? `<div class="notify-item">${icon("alert")}<div><strong>${esc(bellAccountName())}</strong><p>${t(
                      `剩余 ${bellAccountPct()}%，低于 ${state.settings.lowThreshold}% 预警阈值。`,
                      `${bellAccountPct()}% remaining, below the ${state.settings.lowThreshold}% threshold.`,
                    )}</p><a href="#/account/${bellAccountId()}" data-action="close-popover">${t("查看账户", "View account")} →</a></div></div>`
                  : `<p style="font-size:12px;color:var(--text-2);margin:0">${t("暂无额度预警。", "No quota alerts right now.")}</p>`
              }
            </div>`
          : ""
      }
    </div>
    <button class="icon-btn ${state.refreshing ? "spinning" : ""}" data-action="refresh-all" aria-label="${t("刷新全部账户", "Refresh all accounts")}" title="${t("刷新全部", "Refresh all")}">${icon("refresh")}</button>
    <a class="btn btn-primary" href="#/connect">${icon("plus")}${t("连接账户", "Add account")}</a>`;
}

function detailActions(acc) {
  if (!acc) return "";
  return `
    <button class="icon-btn ${state.refreshingAccount === acc.id ? "spinning" : ""}" data-action="refresh-account" data-id="${acc.id}" aria-label="${t("刷新账户", "Refresh account")}" title="${t("刷新", "Refresh")}">${icon("refresh")}</button>
    <button class="btn btn-primary" data-action="refresh-account" data-id="${acc.id}">${icon("refresh")}${state.refreshingAccount === acc.id ? t("刷新中…", "Refreshing…") : t("立即刷新", "Refresh now")}</button>`;
}

function toolbar(route) {
  let title = "";
  let sub = "";
  let left = "";
  let actions = "";
  if (route.name === "dashboard") {
    title = t("仪表盘", "Dashboard");
    sub = `<span>${t("本地优先 · 数据仅存本机", "Local-first · data stays on this device")}</span>${isDemoAnywhere() ? `<span class="chip">${t("演示数据", "Demo data")}</span>` : ""}`;
    actions = dashboardActions();
  } else if (route.name === "detail") {
    const acc = state.accounts.find((a) => a.id === route.param);
    left = `<a class="back-btn" href="#/dashboard" aria-label="${t("返回仪表盘", "Back to dashboard")}">${icon("arrow-left")}</a>`;
    title = t("账户详情", "Account detail");
    sub = acc ? `${esc(acc.providerName)} · ${esc(L(acc.alias))}` : "";
    actions = detailActions(acc);
  } else if (route.name === "connect") {
    left = `<a class="back-btn" href="#/dashboard" aria-label="${t("返回仪表盘", "Back to dashboard")}">${icon("arrow-left")}</a>`;
    title = t("连接账户", "Connect account");
    sub = t("只读查询 · 不调用模型", "Read-only · no model calls");
    actions = `<span class="chip brand">${icon("lock")}${t("只读访问", "Read-only")}</span>`;
  } else if (route.name === "settings") {
    title = t("设置", "Settings");
    sub = t("偏好仅在本原型会话生效", "Preferences live in this prototype session");
    actions = `<button class="icon-btn" data-action="toggle-theme" aria-label="${t("切换主题", "Toggle theme")}">${icon(state.theme === "dark" ? "sun" : "moon")}</button>`;
  } else if (route.name === "states") {
    left = `<a class="back-btn" href="#/dashboard" aria-label="${t("返回仪表盘", "Back to dashboard")}">${icon("arrow-left")}</a>`;
    title = t("状态与数据语义", "States & data semantics");
    sub = t("加载、空态、过期与展示边界", "Loading, empty, stale, and display boundaries");
  }
  return `<header class="topbar">
    ${left}
    <div class="topbar-title">
      <h1>${title}</h1>
      ${sub ? `<div class="topbar-sub">${sub}</div>` : ""}
    </div>
    <div class="topbar-spacer"></div>
    <div class="topbar-actions">${actions}</div>
  </header>`;
}

/* ---------- dashboard ---------- */

/* Dot-matrix column: a window's share rendered as a 6-wide stack of dots (reference bar-dot chart).
   6 x 8 = 48 dots, so each lit dot is ~2.1%. */
const DOT_COLS = 6;
const DOT_ROWS = 8;

function dotColumn({ label, val, low, unknown, focus }) {
  const total = DOT_ROWS * DOT_COLS;
  const share = val == null ? 0 : Math.max(0, Math.min(100, val)) / 100;
  const onCount = Math.round(share * total);
  const rows = [];
  // build bottom row first, then emit top-down because grid paints in DOM order
  for (let r = 0; r < DOT_ROWS; r += 1) {
    let row = "";
    for (let c = 0; c < DOT_COLS; c += 1) {
      const idx = r * DOT_COLS + c;                 // 0 = bottom-left
      const on = val != null && idx < onCount;
      row += `<span class="dot ${on ? "on" : ""}"></span>`;
    }
    rows.unshift(row);
  }
  return `<div class="dot-col ${low ? "is-low" : ""} ${unknown ? "is-unknown" : ""} ${focus ? "is-focus" : ""}">
    <span class="dot-col-val num">${percentText(val)}</span>
    <div class="dot-stack" aria-hidden="true">${rows.join("")}</div>
    <span class="dot-col-label" title="${esc(label)}">${esc(label)}</span>
  </div>`;
}

function renderHero() {
  const seg = `<div class="segmented" role="tablist" aria-label="${t("额度视图", "Quota view")}">
    <button role="tab" aria-selected="${state.view === "remaining"}" class="${state.view === "remaining" ? "active" : ""}" data-action="set-view" data-view="remaining">${t("剩余", "Remaining")}</button>
    <button role="tab" aria-selected="${state.view === "used"}" class="${state.view === "used" ? "active" : ""}" data-action="set-view" data-view="used">${t("已用", "Used")}</button>
  </div>`;

  if (!state.accounts.length) {
    return `<section class="hero" data-enter>
      <div class="hero-head">
        <div class="kicker">${t("额度焦点", "Quota focus")}</div>
        ${seg}
      </div>
      <div class="hero-empty">
        <div>
          <h2>${t("还没有可显示的账户", "No accounts yet")}</h2>
          <p>${t("连接一个只读的真实账户，或加载离线 Demo 数据来体验额度总览。", "Connect a read-only provider account, or load offline demo data to explore the overview.")}</p>
        </div>
        <div class="empty-actions">
          <a class="btn btn-primary" href="#/connect">${icon("plus")}${t("连接账户", "Add account")}</a>
          <button class="btn btn-ghost" data-action="load-demo">${t("加载 Demo 数据", "Load demo data")}</button>
        </div>
      </div>
    </section>`;
  }

  const focus = focusWindow();
  const threshold = state.settings.lowThreshold;
  const rows = windowRowsForHero();
  const isLow = focus && focus.w.remainingPct != null && focus.w.remainingPct <= threshold;

  let bigHtml = "";
  let metaHtml = "";
  if (!focus) {
    bigHtml = `<div class="hero-number is-unknown num">—</div>`;
    metaHtml = `<div class="hero-meta">
      <div class="hero-account">${t("所有窗口的剩余与已用均未报告", "No window reports this value")}</div>
      <div class="hero-window">${t("未知不等于零：保持 — 显示，等待供应商返回可用数据。", "Unknown is not zero: stays as — until the provider reports a value.")}</div>
    </div>`;
  } else {
    const { acc, w, val } = focus;
    bigHtml = `<div class="hero-number num"><span class="hero-val" data-count="${Math.round(val)}">${Math.round(val)}</span><span class="pct">%</span></div>`;
    let chips = "";
    if (isLow) chips += `<span class="chip">${t(`低于 ${threshold}% 预警线`, `Below ${threshold}% threshold`)}</span>`;
    metaHtml = `<div class="hero-meta">
      <div class="hero-account">${esc(acc.providerName)} <span class="alias">${esc(L(acc.alias))}</span></div>
      <div class="hero-window">${esc(L(w.label))} · ${esc(windowDetailText(acc, w))} ${chips}</div>
    </div>`;
  }

  const columns = rows
    .slice(0, 6)
    .map(({ acc, w, val }) => {
      const low = w.remainingPct != null && w.remainingPct <= threshold;
      const isFocus = focus && focus.acc.id === acc.id && focus.w.id === w.id;
      return dotColumn({
        label: `${L(w.short)} · ${acc.providerName.split(" ")[0]}`,
        val,
        low,
        unknown: val == null,
        focus: isFocus,
      });
    })
    .join("");

  return `<section class="hero" data-enter>
    <div class="hero-head">
      <div class="kicker">${t("额度焦点", "Quota focus")}<span class="chip">${isDemoAnywhere() ? t("Demo 预览", "Demo preview") : t("本地总览", "Local overview")}</span></div>
      ${seg}
    </div>
    <div class="hero-body">
      <div class="hero-focus">
        ${bigHtml}
        ${metaHtml}
      </div>
      <div class="dot-chart" aria-label="${t("各窗口占比点阵图", "Window quota dot chart")}" role="img">${columns}</div>
    </div>
    <div class="hero-foot">
      <span title="${t("每列一个窗口，点数与占比成正比（每点约 2.1%）", "One column per window; dots scale with share (~2.1% each)")}">${t("点阵 · 每列一个窗口 · 每点约 2.1%", "Dots · one column per window · ~2.1% each")}</span>
      <span>${state.lang === "zh" ? `${rows.length} 个窗口 · ${state.accounts.length} 个账户` : `${rows.length} ${rows.length === 1 ? "window" : "windows"} · ${state.accounts.length} ${state.accounts.length === 1 ? "account" : "accounts"}`}</span>
    </div>
  </section>`;
}

function primaryWindow(acc) {
  if (!acc.windows.length) return null;
  const known = acc.windows.filter((w) => w.remainingPct != null);
  return (known.length ? known : acc.windows)[0];
}

function balanceKindLabel(kind) {
  if (kind === "total") return t("可用余额", "Available");
  if (kind === "granted") return t("赠送余额", "Granted");
  if (kind === "topped_up") return t("充值余额", "Topped-up");
  return t("余额", "Balance");
}

function renderAccountCard(acc) {
  const m = accountMetrics(acc);
  const threshold = state.settings.lowThreshold;
  const p = primaryWindow(acc);
  const viewLabel = state.view === "remaining" ? t("剩余", "Remaining") : t("已用", "Used");

  let quota = "";
  let big = "";
  let delta = "";

  if (p) {
    const val = state.view === "remaining" ? p.remainingPct : p.usedPct;
    const unknown = val == null;
    const isLow = p.remainingPct != null && p.remainingPct <= threshold;
    const lowTitle = t(`剩余偏低 · 低于 ${threshold}% 预警阈值`, `Low remaining · below ${threshold}% threshold`);
    big = `<span class="q-val num ${isLow ? "low" : ""} ${unknown ? "unknown" : ""}">${unknown ? "—" : `${Math.round(val)}<span class="pct">%</span>`}</span>`;
    quota = `<div class="q-line">
      <span class="q-label">${esc(L(p.label))} · ${esc(L(p.period))}</span>
      <div class="meter ${isLow ? "low" : ""} ${unknown ? "unknown" : ""}" role="img" aria-label="${esc(L(p.label))} ${unknown ? t("未知", "unknown") : `${Math.round(val)}%`}"><span style="width:${unknown ? 0 : Math.max(2, Math.round(val))}%"></span></div>
      ${big}
    </div>`;

    acc.windows.filter((w) => w.id !== p.id).forEach((w) => {
      const v = state.view === "remaining" ? w.remainingPct : w.usedPct;
      const wLow = w.remainingPct != null && w.remainingPct <= threshold;
      quota += `<div class="q-line is-sub">
        <span class="q-label">${esc(L(w.label))}</span>
        <div class="meter ${wLow ? "low" : ""} ${v == null ? "unknown" : ""}"><span style="width:${v == null ? 0 : Math.max(2, Math.round(v))}%"></span></div>
        <span class="q-sub-val num ${wLow ? "low" : ""} ${v == null ? "unknown" : ""}">${percentText(v)}</span>
      </div>`;
    });

    acc.balances.slice(0, 1).forEach((bal) => {
      quota += `<div class="q-line is-sub">
        <span class="q-label">${t("余额", "Balance")}</span>
        <span></span>
        <span class="q-sub-val num">${esc(money(bal.amount, bal.currency))} <small class="cur">${esc(bal.currency)}</small></span>
      </div>`;
    });

    delta = isLow ? `<span class="row-delta low" title="${lowTitle}">${t("偏低", "Low")}</span>` : `<span class="row-delta">${viewLabel}</span>`;
  } else if (acc.balances.length) {
    const groups = {};
    acc.balances.forEach((bal) => {
      if (!groups[bal.currency]) groups[bal.currency] = [];
      groups[bal.currency].push(bal);
    });
    const codes = Object.keys(groups);
    const mainCode = codes[0];
    const mainList = groups[mainCode];
    const total = mainList.find((x) => x.kind === "total") || mainList[0];
    const note = acc.balanceSufficient === true ? t("余额可用", "Funds available") : acc.balanceSufficient === false ? t("余额不足", "Insufficient") : t("余额", "Balance");
    big = `<span class="q-val num">${esc(money(total.amount, total.currency))}</span>`;
    // the total already sits in the value block on wide layouts; this line only serves narrow rows
    quota = `<div class="q-line is-balance-main">
      <span class="q-label">${t("可用余额", "Available")} · ${esc(mainCode)}</span>
      <span></span>
      ${big}
    </div>`;
    mainList.filter((bal) => bal !== total).forEach((bal) => {
      quota += `<div class="q-line is-sub">
        <span class="q-label">${balanceKindLabel(bal.kind)}</span>
        <span></span>
        <span class="q-sub-val num">${esc(money(bal.amount, bal.currency))}</span>
      </div>`;
    });
    codes.slice(1).forEach((code) => {
      // other currencies are shown independently — never summed or converted across units
      const other = groups[code].find((x) => x.kind === "total") || groups[code][0];
      quota += `<div class="q-line is-sub">
        <span class="q-label">${esc(code)}</span>
        <span></span>
        <span class="q-sub-val num">${esc(money(other.amount, code))}</span>
      </div>`;
    });
    delta = `<span class="row-delta">${esc(mainCode)} · ${note}</span>`;
  }

  return `<a class="account-row ${m.status === "low" ? "is-low" : ""}" href="#/account/${acc.id}" aria-label="${esc(acc.providerName)} ${esc(L(acc.alias))} ${t("详情", "details")}" data-enter>
    <div class="row-mark">${providerMark(acc)}</div>
    <div class="row-id">
      <strong>${esc(acc.providerName)}</strong>
      <span>${esc(L(acc.alias))} · ${esc(sourceLabel(acc))}</span>
    </div>
    <div class="row-quota">${quota}</div>
    <div class="row-val">
      ${big}
      ${delta}
    </div>
    <div class="row-side">
      <span class="status-pill ${m.status}">${statusLabel(m.status)}</span>
      <span class="row-updated">${icon("clock", "sm")}${agoLabel(acc)}</span>
    </div>
    <span class="row-go">${icon("chevron-right")}</span>
  </a>`;
}

function renderStatusCard() {
  const counts = statusSummary();
  const rows = [
    { key: "normal", label: t("正常", "Normal") },
    { key: "low", label: t("偏低", "Low") },
    { key: "unknown", label: t("未知", "Unknown") },
  ];
  const total = Math.max(1, state.accounts.length);
  const bars = rows
    .filter((r) => counts[r.key] > 0)
    .map((r) => `<span class="s-${r.key}" style="flex:${counts[r.key]}"></span>`)
    .join("");
  const legend = rows
    .map((r) => {
      const pct = Math.round((counts[r.key] / total) * 100);
      return `<div class="legend-row">
        <span class="legend-dot ${r.key}"></span>
        <div class="legend-text"><strong>${r.label}</strong><span class="mono">${pct}%</span></div>
        <span class="legend-val"><b class="num">${counts[r.key]}</b>${state.lang === "zh" ? " 个" : ""}</span>
      </div>`;
    })
    .join("");
  return `<section class="card status-card" data-enter>
    <div class="card-head"><h2>${t("状态概览", "Status overview")}</h2><span class="meta">${t(`预警线 ${state.settings.lowThreshold}%`, `Threshold ${state.settings.lowThreshold}%`)}</span></div>
    <div class="segbar" aria-hidden="true">${bars}</div>
    <div class="segbar-legend">${legend}</div>
  </section>`;
}

function renderQuickCard() {
  return `<section class="card quick-card" data-enter>
    <div class="card-head"><h2>${t("快捷操作", "Quick actions")}</h2></div>
    <div class="quick-grid">
      <button class="quick-btn" data-action="refresh-all">${icon("refresh")}<span>${t("刷新全部", "Refresh")}</span></button>
      <a class="quick-btn" href="#/connect">${icon("plus")}<span>${t("连接账户", "Add account")}</span></a>
      <a class="quick-btn" href="#/tray">${icon("panel")}<span>${t("托盘面板", "Tray panel")}</span></a>
      <a class="quick-btn" href="#/settings">${icon("sliders")}<span>${t("设置", "Settings")}</span></a>
    </div>
  </section>`;
}

function renderVaultCard() {
  return `<section class="vault-card" data-enter>
    <div class="vault-top">
      <div class="vault-brand">${icon("gauge")}<span>QuotaPrism</span></div>
      <span class="vault-tag">${icon("shield", "sm")}${t("本地保险库", "Local vault")}</span>
    </div>
    <div class="vault-main">
      <div class="vault-big num">0</div>
      <div class="vault-sub">${t("云端同步", "cloud sync")}</div>
    </div>
    <div class="vault-meta">${t("密钥保存在系统凭据库，快照保存在本机 SQLite；不上传账户数据。", "Keys live in the system credential store, snapshots in local SQLite. Nothing is uploaded.")}</div>
    <div class="vault-foot">
      <div class="local">${icon("lock")}${t("仅限本机", "LOCAL ONLY")}</div>
      <div class="vault-actions">
        <button class="vault-btn" data-action="refresh-all" aria-label="${t("刷新", "Refresh")}" title="${t("刷新", "Refresh")}">${icon("refresh")}</button>
        <button class="vault-btn" data-action="copy-diagnostics" aria-label="${t("复制脱敏诊断", "Copy redacted diagnostics")}" title="${t("复制脱敏诊断", "Copy redacted diagnostics")}">${icon("copy")}</button>
        <a class="vault-btn" href="#/settings" aria-label="${t("设置", "Settings")}" title="${t("设置", "Settings")}">${icon("sliders")}</a>
        <a class="vault-btn primary" href="#/connect" aria-label="${t("连接账户", "Add account")}" title="${t("连接账户", "Add account")}">${icon("plus")}</a>
      </div>
    </div>
  </section>`;
}

function filterChipHtml() {
  const q = state.query.trim();
  if (!q) return "";
  return `<button class="chip brand" data-action="clear-query" title="${t("清除筛选", "Clear filter")}">${icon("search")}${esc(q)}${icon("x")}</button>`;
}

function renderDashboard() {
  const list = sortedAccounts();
  const emptyText = state.accounts.length
    ? t(`没有匹配 “${esc(state.query)}” 的账户`, `No accounts match “${esc(state.query)}”`)
    : t("还没有账户。连接一个只读账户，或加载 Demo 数据开始体验。", "No accounts yet. Connect a read-only account or load demo data to get started.");
  const cards = list.length ? list.map(renderAccountCard).join("") : `<div class="no-results">${emptyText}</div>`;
  return `<div class="dash-grid">
    <div class="dash-main">
      ${renderHero()}
      <section class="accounts-block">
        <div class="section-head">
          <div class="section-head-left">
            <h2>${t("账户", "Accounts")}</h2>
            <span class="count-badge">${state.accounts.length}</span>
          </div>
          <div class="section-head-right">
            <span id="filter-slot">${filterChipHtml()}</span>
            <label class="select-pill">
              ${icon("sort")}
              <select id="sort-select" aria-label="${t("账户排序", "Sort accounts")}">
                <option value="default" ${state.sort === "default" ? "selected" : ""}>${t("默认顺序", "Default order")}</option>
                <option value="lowest" ${state.sort === "lowest" ? "selected" : ""}>${t("最低剩余优先", "Lowest remaining first")}</option>
              </select>
              <span class="chev">${icon("chevron-down")}</span>
            </label>
          </div>
        </div>
        <div class="account-list">${cards}</div>
      </section>
    </div>
    <aside class="dash-side">
      ${renderStatusCard()}
      ${renderQuickCard()}
      ${renderVaultCard()}
    </aside>
  </div>`;
}

/* ---------- account detail ---------- */

function evidenceStatusLabel(acc) {
  if (acc.source === "demo") return t("离线模拟数据", "Offline demo data");
  if (acc.evidence === "experimental") return t("Experimental · 实验性接入", "Experimental integration");
  return t("已通过只读验证", "Read-only verified");
}

function renderDetail(accId) {
  const acc = state.accounts.find((a) => a.id === accId);
  if (!acc) {
    return `<div class="page-stack">
      <div class="state-tile">
        <div class="empty-state">
          <div class="empty-icon">${icon("layers")}</div>
          <h4>${t("账户不存在或已被移除", "Account not found")}</h4>
          <p>${t("它可能已在本次原型会话中被移除。返回总览查看其余账户。", "It may have been removed in this prototype session. Return to the overview to see the remaining accounts.")}</p>
          <div class="empty-actions"><a class="btn btn-primary" href="#/dashboard">${t("返回仪表盘", "Back to dashboard")}</a></div>
        </div>
      </div>
    </div>`;
  }
  const m = accountMetrics(acc);
  const threshold = state.settings.lowThreshold;
  const isLowAccount = m.status === "low";
  const enabled = acc.enabled !== false;

  let heroInner = "";
  let windowsPanel = "";

  if (acc.windows.length) {
    const selectedId = state.detailWindow[acc.id] || primaryWindow(acc).id;
    const w = acc.windows.find((x) => x.id === selectedId) || acc.windows[0];
    const val = state.view === "remaining" ? w.remainingPct : w.usedPct;
    const low = w.remainingPct != null && w.remainingPct <= threshold;
    const unknown = val == null;
    const tabs =
      acc.windows.length > 1
        ? `<div class="segmented" role="tablist" aria-label="${t("选择窗口", "Select window")}">${acc.windows
            .map(
              (x) =>
                `<button role="tab" aria-selected="${x.id === w.id}" class="${x.id === w.id ? "active" : ""}" data-action="detail-window" data-acc="${acc.id}" data-window="${x.id}">${esc(L(x.label))}</button>`,
            )
            .join("")}</div>`
        : "";
    const bigCls = low ? "is-low" : unknown ? "is-unknown" : "";
    const chips = [];
    if (low) chips.push(`<span class="chip amber">${t(`剩余偏低 · 低于 ${threshold}%`, `Low · below ${threshold}%`)}</span>`);
    if (unknown) chips.push(`<span class="chip">${t("未报告", "Not reported")}</span>`);

    const resetText =
      w.nextRecoveryMin != null
        ? countdownLabel(w.nextRecoveryMin)
        : w.resetDays != null
          ? daysLabel(w.resetDays)
          : t("未提供", "Not reported");

    let remainingText = t("未报告", "Not reported");
    if (w.remaining != null && w.limit != null) remainingText = `${w.remaining} / ${w.limit} ${L(w.unit)}`;
    else if (w.remainingPct != null) remainingText = `${Math.round(w.remainingPct)}%`;

    let usedText = t("未报告", "Not reported");
    if (w.used != null && w.limit != null) usedText = `${w.used} / ${w.limit} ${L(w.unit)}`;
    else if (w.usedPct != null) usedText = `${Math.round(w.usedPct)}%`;

    const figureBig = unknown
      ? `<div class="detail-big is-unknown num">—</div>`
      : `<div class="detail-big ${bigCls} num"><span class="detail-val" data-count="${Math.round(val)}">${Math.round(val)}</span><span class="pct">%</span></div>`;
    heroInner = `
      <div class="detail-head">
        <div class="detail-id">
          ${providerMark(acc)}
          <div>
            <h2>${esc(acc.providerName)}</h2>
            <div class="sub"><span>${esc(L(acc.alias))}</span><span>·</span><span>${esc(sourceLabel(acc))}</span><span class="status-pill ${m.status}">${statusLabel(m.status)}</span></div>
          </div>
        </div>
        ${tabs}
      </div>
      <div class="detail-figure">
        ${figureBig}
        <div class="detail-note">
          <strong>${esc(L(w.label))} · ${state.view === "remaining" ? t("剩余", "remaining") : t("已用", "used")}</strong>
          <span>${esc(windowDetailText(acc, w))}</span>
          ${chips.length ? `<div class="chips">${chips.join("")}</div>` : ""}
        </div>
      </div>
      ${bigDots(val, low)}
      <div class="detail-meta-grid">
        <div class="detail-meta-cell"><span>${t("剩余", "Remaining")}</span><strong>${esc(remainingText)}</strong></div>
        <div class="detail-meta-cell"><span>${t("已用", "Used")}</span><strong>${esc(usedText)}</strong></div>
        <div class="detail-meta-cell"><span>${w.nextRecoveryMin != null ? t("下次恢复", "Next recovery") : t("重置时间", "Resets")}</span><strong>${esc(resetText)}</strong></div>
      </div>
    `;

    const items = acc.windows
      .map((x) => {
        const v = state.view === "remaining" ? x.remainingPct : x.usedPct;
        const xLow = x.remainingPct != null && x.remainingPct <= threshold;
        const xUnknown = v == null;
        return `<div class="window-item">
          <div class="wi-top">
            <span class="wi-name">${esc(L(x.label))}</span>
            <span class="wi-val num ${xLow ? "low" : ""} ${xUnknown ? "unknown" : ""}">${percentText(v)}</span>
          </div>
          <div class="meter ${xLow ? "low" : ""} ${xUnknown ? "unknown" : ""}"><span style="width:${v == null ? 0 : Math.max(2, Math.round(v))}%"></span></div>
          <div class="wi-sub">${esc(L(x.period))} · ${esc(windowDetailText(acc, x))}</div>
        </div>`;
      })
      .join("");
    windowsPanel = `<section class="card panel-card">
      <div class="panel-title"><h3>${t("窗口明细", "Window details")}</h3><span class="meta">${t(`${acc.windows.length} 个窗口`, `${acc.windows.length} windows`)}</span></div>
      <div>${items}</div>
    </section>`;
  } else {
    const groups = {};
    acc.balances.forEach((bal) => {
      if (!groups[bal.currency]) groups[bal.currency] = [];
      groups[bal.currency].push(bal);
    });
    const codes = Object.keys(groups);
    const mainCode = codes[0] || "CNY";
    const mainList = groups[mainCode] || [];
    const total = mainList.find((x) => x.kind === "total") || mainList[0];
    const balanceChip =
      acc.balanceSufficient === true
        ? `<span class="chip green">${icon("check")}${t("余额可用", "Funds available")}</span>`
        : acc.balanceSufficient === false
          ? `<span class="chip amber">${t("余额不足", "Insufficient")}</span>`
          : "";
    heroInner = `
      <div class="detail-head">
        <div class="detail-id">
          ${providerMark(acc)}
          <div>
            <h2>${esc(acc.providerName)}</h2>
            <div class="sub"><span>${esc(L(acc.alias))}</span><span>·</span><span>${esc(sourceLabel(acc))}</span><span class="status-pill ${m.status}">${statusLabel(m.status)}</span></div>
          </div>
        </div>
        ${balanceChip}
      </div>
      <div class="detail-figure">
        <div class="detail-big num">${esc(money(total ? total.amount : null, mainCode))}</div>
        <div class="detail-note">
          <strong>${t("可用余额", "Available balance")} · ${esc(mainCode)}</strong>
          <span>${t("余额独立于配额窗口显示，不生成百分比。", "Balances are shown apart from quota windows, without percentages.")}</span>
        </div>
      </div>
      <div class="balance-pairs">
        ${codes
          .map((code) => {
            const list = groups[code];
            const t0 = list.find((x) => x.kind === "total") || list[0];
            const splits = list.filter((x) => x !== t0);
            return `<div class="balance-currency">
              <div class="balance-currency-head"><span>${esc(code)}</span><strong>${esc(money(t0.amount, code))}</strong></div>
              ${
                splits.length
                  ? `<div class="balance-split">${splits
                      .map((sp) => `<span>${balanceKindLabel(sp.kind)}<strong>${esc(money(sp.amount, code))}</strong></span>`)
                      .join("")}</div>`
                  : `<div class="balance-split"><span>${balanceKindLabel(t0.kind)}</span></div>`
              }
            </div>`;
          })
          .join("")}
      </div>
      <div class="detail-meta-grid">
        <div class="detail-meta-cell"><span>${t("币种", "Currencies")}</span><strong>${esc(codes.join(" · ") || "—")}</strong></div>
        <div class="detail-meta-cell"><span>${t("额度百分比", "Quota percentage")}</span><strong>${t("不适用", "Not applicable")}</strong></div>
        <div class="detail-meta-cell"><span>${t("API 调用可用性", "API availability")}</span><strong>${acc.balanceSufficient === true ? t("余额充足", "Sufficient") : acc.balanceSufficient === false ? t("余额不足", "Insufficient") : t("未报告", "Not reported")}</strong></div>
      </div>
    `;
    windowsPanel = `<section class="card panel-card">
      <div class="panel-title"><h3>${t("数据说明", "Data notes")}</h3></div>
      <div>
        <div class="info-row"><span class="ir-label">${icon("wallet")}${t("余额构成", "Balance composition")}</span><span class="ir-val muted">${t("可用余额包含赠送与充值部分，不重复求和", "Available includes granted and topped-up; not summed again")}</span></div>
        <div class="info-row"><span class="ir-label">${icon("gauge")}${t("百分比", "Percentages")}</span><span class="ir-val muted">${t("余额不是积分配额，不生成百分比", "A balance is not a credit quota; no percentages")}</span></div>
        <div class="info-row"><span class="ir-label">${icon("lock")}${t("请求范围", "Request scope")}</span><span class="ir-val muted">${t("仅 GET 余额接口，不调用模型", "GET balance endpoint only; no model calls")}</span></div>
      </div>
    </section>`;
  }

  const disabledBanner = enabled
    ? ""
    : `<div class="banner warn" role="status">${icon("info")}<div><strong>${t("账户已停用", "Account disabled")}</strong><span>${t("自动刷新会跳过该账户；手动刷新仍可执行。", "Scheduled refreshes skip this account; manual refresh still works.")}</span></div><button class="banner-action" data-action="toggle-enable" data-id="${acc.id}">${t("重新启用", "Enable")}</button></div>`;

  return `<div class="page-stack">
    ${disabledBanner}
    ${isLowAccount && enabled ? `<div class="banner warn" role="status">${icon("alert")}<div><strong>${t(`剩余低于 ${threshold}% 预警阈值`, `Remaining below the ${threshold}% threshold`)}</strong><span>${t("可在设置中调整阈值；通知去重由后端按账户与窗口维护。", "Adjust the threshold in Settings; the backend deduplicates alerts per account and window.")}</span></div><a class="banner-action" href="#/settings" data-action="open-settings-notifications">${t("调整阈值", "Adjust threshold")}</a></div>` : ""}
    <div class="detail-grid">
      <div class="detail-main">
        <section class="card detail-hero" data-enter>${heroInner}</section>
        ${windowsPanel}
      </div>
      <aside class="detail-side">
        <section class="card panel-card" data-enter>
          <div class="panel-title"><h3>${t("来源与新鲜度", "Source & freshness")}</h3></div>
          <div>
            <div class="info-row"><span class="ir-label">${icon("database")}${t("数据来源", "Source")}</span><span class="ir-val">${esc(sourceLabel(acc))}</span></div>
            <div class="info-row"><span class="ir-label">${icon("shield")}${t("接入状态", "Evidence")}</span><span class="ir-val">${esc(evidenceStatusLabel(acc))}</span></div>
            <div class="info-row"><span class="ir-label">${icon("clock")}${t("最近成功", "Last success")}</span><span class="ir-val">${agoLabel(acc)}</span></div>
            <div class="info-row"><span class="ir-label">${icon("refresh")}${t("刷新周期", "Interval")}</span><span class="ir-val">${refreshIntervalLabel(state.settings.refreshInterval)}</span></div>
            <div class="info-row"><span class="ir-label">${icon("wifi")}${t("数据新鲜度", "Freshness")}</span><span class="ir-val"><span class="status-pill normal">${t("新鲜", "Fresh")}</span></span></div>
            <div class="info-row"><span class="ir-label">${icon("info")}${t("最近错误", "Last error")}</span><span class="ir-val muted">${t("无", "None")}</span></div>
          </div>
        </section>
        <section class="card panel-card" data-enter>
          <div class="panel-title"><h3>${t("账户操作", "Account actions")}</h3></div>
          <div class="action-stack">
            <button class="btn btn-secondary" data-action="refresh-account" data-id="${acc.id}">${icon("refresh")}${state.refreshingAccount === acc.id ? t("刷新中…", "Refreshing…") : t("立即刷新", "Refresh now")}</button>
            <button class="btn btn-secondary" data-action="open-rename" data-id="${acc.id}">${icon("edit")}${t("重命名", "Rename alias")}</button>
            <div class="switch-row">
              <div class="txt"><strong>${t("启用账户", "Enabled")}</strong><span>${t("停用后跳过自动刷新", "Skip scheduled refreshes")}</span></div>
              <button class="switch" role="switch" aria-checked="${enabled}" aria-label="${t("启用账户", "Enabled")}" data-action="toggle-enable" data-id="${acc.id}"></button>
            </div>
          </div>
          ${acc.source === "demo" ? "" : `<div class="danger-hint">${t("移除账户会删除本机快照与系统凭据库中的密钥引用；跨存储操作不具备原子性。", "Removing deletes the local snapshot and credential reference; cross-store removal is not atomic.")}</div>`}
          <div style="margin-top:8px">
            <button class="btn btn-danger-soft btn-sm" data-action="open-remove" data-id="${acc.id}">${icon("trash")}${t("移除账户", "Remove account")}</button>
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}

/* ---------- connect ---------- */

function connectErrorText(code, providerName = "") {
  const name = providerName || t("供应商", "The provider");
  if (code === "invalid_alias") return t("账户别名需为 1–100 个字符。", "Enter an alias of 1–100 characters.");
  if (code === "invalid_key") return t("API Key 不能为空，且不能包含空白或换行。", "Enter a key without spaces or line breaks.");
  if (code === "auth_required") return t(`${name} 拒绝了此密钥，请检查后重试。`, `${name} rejected this key. Check it and try again.`);
  if (code === "permission_denied") return t("此密钥没有读取账户数据的权限。", "This key cannot read account data.");
  if (code === "rate_limited") return t("请求过于频繁，请稍后重试。", "Rate limited. Wait and try again.");
  if (code === "network_error") return t("无法连接供应商，请检查网络。", "Could not reach the provider. Check your connection.");
  return t("连接失败，请检查账户后重试。", "Connection failed. Check the account and try again.");
}

function connectProviderData() {
  return {
    deepseek: {
      id: "deepseek",
      name: "DeepSeek",
      mark: "deepseek",
      letter: "D",
      tagline: t("余额查询 · 官方 API", "Balance · Official API"),
      desc: t(
        "读取官方 API 账户余额：可用、赠送与充值金额按币种分别显示，不推算额度百分比。",
        "Reads official account balances: available, granted, and topped-up amounts per currency, with no invented percentages.",
      ),
    },
    openrouter: {
      id: "openrouter",
      name: "OpenRouter",
      mark: "openrouter",
      letter: "OR",
      tagline: t("Key 限额与用量 · 官方 API", "Key limits & usage · Official API"),
      desc: t(
        "读取 API Key 的限额、剩余积分、日/周/月累计用量与免费模型等级计数；不把累计用量当作周期已用。",
        "Reads key limits, remaining credits, daily/weekly/monthly usage, and free-model tier counts without treating total usage as period usage.",
      ),
    },
  };
}

function renderConnectSuccess() {
  const providerName = state.connect.provider === "openrouter" ? "OpenRouter" : "DeepSeek";
  return `<div class="success-panel" data-enter>
    <div class="success-mark">${icon("check")}</div>
    <h4>${t(`已连接 ${providerName}`, `${providerName} connected`)}</h4>
    <p>${t(
      "凭据已写入系统凭据库，首个规范化快照已保存到本机 SQLite。正在返回仪表盘…",
      "The key is stored in the system credential store and the first normalized snapshot is saved to local SQLite. Returning to the dashboard…",
    )}</p>
    <div class="empty-actions"><a class="btn btn-primary" href="#/dashboard">${t("返回仪表盘", "Go to dashboard")}</a></div>
  </div>`;
}

function renderConnect() {
  const c = state.connect;
  const providers = connectProviderData();
  const list = Object.values(providers);
  const selected = c.provider ? providers[c.provider] : null;

  const cards = list
    .map((p) => {
      const isSelected = c.provider === p.id;
      return `<button type="button" class="provider-option ${isSelected ? "selected" : ""}" data-action="select-provider" data-provider="${p.id}" aria-pressed="${isSelected}">
        <div class="po-head">
          <div class="provider-mark mark-${p.mark} sm">${p.letter}</div>
          <div class="po-name"><strong>${p.name}</strong><span>${p.tagline}</span></div>
          <span class="po-check">${icon("check")}</span>
        </div>
        <div class="po-desc">${p.desc}</div>
        <div class="po-foot">
          <span class="chip amber">${t("Experimental", "Experimental")}</span>
          <span class="chip brand">${icon("lock")}${t("只读", "Read-only")}</span>
          <span class="chip">${t("不调用模型", "No model calls")}</span>
        </div>
      </button>`;
    })
    .join("");

  const formBody = c.success
    ? renderConnectSuccess()
    : selected
      ? `<form id="connect-form" novalidate style="display:flex;flex-direction:column;gap:14px">
          <div class="field">
            <label for="connect-alias">${t("账户别名", "Account alias")}<span class="opt">${t("仅本机展示", "Local display only")}</span></label>
            <div class="input-wrap">${icon("edit")}<input class="input" id="connect-alias" type="text" maxlength="100" placeholder="${t("例如：个人 API / 团队账户", "e.g. Personal API / Team")}" value="${esc(c.alias)}" autocomplete="off" /></div>
          </div>
          <div class="field">
            <label for="connect-api-key">${t("API Key", "API key")}<span class="opt">${t("只读查询权限即可", "Read-only scope is enough")}</span></label>
            <div class="input-wrap has-toggle">${icon("key")}<input class="input" id="connect-api-key" type="${c.showKey ? "text" : "password"}" maxlength="4096" placeholder="${t("粘贴只读 API Key", "Paste your read-only API key")}" value="${esc(c.key)}" autocomplete="off" spellcheck="false" /><button type="button" class="input-toggle" data-action="toggle-key" aria-label="${c.showKey ? t("隐藏密钥", "Hide key") : t("显示密钥", "Show key")}">${icon(c.showKey ? "eye-off" : "eye", "sm")}</button></div>
            <div class="field-help">${t("验证成功后写入系统凭据库；不会回显或写入 SQLite。", "Stored in the system credential store after verification; never echoed or written to SQLite.")}</div>
          </div>
          ${c.error ? `<div class="banner danger" role="alert">${icon("alert")}<div><strong>${t("无法完成只读验证", "Read-only verification failed")}</strong><span>${esc(connectErrorText(c.error, selected ? selected.name : ""))}</span></div></div>` : ""}
          <div class="form-foot">
            <div class="form-actions">
              <button class="btn btn-primary ${c.loading ? "loading" : ""}" type="submit" ${c.loading ? "disabled" : ""}>${icon(c.loading ? "refresh" : "shield")}${c.loading ? t("正在验证…", "Verifying…") : t("验证并连接", "Verify & connect")}</button>
              <a class="btn btn-ghost" href="#/dashboard">${t("取消", "Cancel")}</a>
            </div>
            <button type="button" class="link-btn" data-action="connect-demo-error">${t("预览认证失败", "Preview auth failure")}</button>
          </div>
        </form>`
      : `<div class="picker-empty">
          <div class="empty-icon">${icon("key")}</div>
          <h4>${t("先选择一个供应商", "Choose a provider first")}</h4>
          <p>${t("仅接入有官方文档证据与明确授权方式的只读接口。实验性接入在验证其边界前不会标记为 verified。", "Only read-only endpoints with official documentation and clear authorization are listed. Experimental integrations stay unverified until their boundaries are validated.")}</p>
        </div>`;

  return `<div class="page-stack">
    <div class="connect-grid">
      <div class="connect-main">
        <section class="card panel-card" data-enter>
          <div class="panel-title"><h3>${t("选择供应商", "Choose a provider")}</h3><span class="meta">${t("真实账户 · 只读", "Real accounts · read-only")}</span></div>
          <div class="provider-grid">${cards}</div>
          <div class="planned-block">
            <div class="label">${t("更多供应商仍在证据整理或适配计划中：", "More providers are still gathering evidence or planned:")}</div>
            <div class="planned-list">
              <span class="planned-chip">Kimi Code · ${t("CLI 已验证 / 适配器 Planned", "CLI verified / adapter planned")}</span>
              <span class="planned-chip">MiniMax · Planned</span>
              <span class="planned-chip">GLM Coding · Planned</span>
              <span class="planned-chip">Codex · Planned</span>
              <span class="planned-chip">Claude Code · Planned</span>
            </div>
          </div>
        </section>
        <section class="card form-card" id="connect-form-panel" data-enter>
          <div class="form-head">
            <h2>${selected ? t(`连接 ${selected.name}`, `Connect ${selected.name}`) : t("账户信息", "Account details")}</h2>
            ${selected ? `<span class="chip amber">${t("实验性接入", "Experimental")}</span>` : `<span class="meta" style="font-size:11px;color:var(--text-3)">${t("第 2 步", "Step 2")}</span>`}
          </div>
          ${formBody}
        </section>
      </div>
      <aside class="connect-side">
        <section class="card panel-card" data-enter>
          <div class="panel-title"><h3>${t("连接后会发生什么", "What happens next")}</h3></div>
          <div class="steps">
            <div class="step"><span class="step-num">1</span><div><strong>${t("只读验证", "Read-only verification")}</strong><span>${t("用你输入的 Key 向官方只读端点发送一次请求，检查响应结构与授权。", "One request to the official read-only endpoint checks authorization and response shape.")}</span></div></div>
            <div class="step"><span class="step-num">2</span><div><strong>${t("保存凭据引用", "Store the credential reference")}</strong><span>${t("密钥写入系统凭据库（Credential Manager / Keychain），SQLite 只保留引用。", "The key goes to the OS credential store; SQLite keeps only a reference.")}</span></div></div>
            <div class="step"><span class="step-num">3</span><div><strong>${t("写入首个快照", "Persist first snapshot")}</strong><span>${t("规范化响应写入本机 SQLite，并出现在总览与托盘面板。", "The normalized snapshot is saved locally and appears in the overview and tray panel.")}</span></div></div>
          </div>
        </section>
        <section class="card panel-card" data-enter>
          <div class="panel-title"><h3>${t("安全边界", "Security boundaries")}</h3></div>
          <div>
            <div class="info-row"><span class="ir-label">${icon("lock")}${t("存储", "Storage")}</span><span class="ir-val muted">${t("系统凭据库", "OS credential store")}</span></div>
            <div class="info-row"><span class="ir-label">${icon("wifi")}${t("网络", "Network")}</span><span class="ir-val muted">${t("固定 HTTPS 目的地", "Fixed HTTPS host")}</span></div>
            <div class="info-row"><span class="ir-label">${icon("shield")}${t("重定向", "Redirects")}</span><span class="ir-val muted">${t("拒绝", "Rejected")}</span></div>
            <div class="info-row"><span class="ir-label">${icon("gauge")}${t("响应上限", "Body limit")}</span><span class="ir-val muted">512 KiB · 15 s</span></div>
          </div>
        </section>
        <div class="card panel-card" data-enter>
          <div style="display:flex;gap:8px">
            <span style="color:var(--accent-text);flex:none;margin-top:1px">${icon("shield")}</span>
            <div>
              <strong style="display:block;font-size:12.5px;font-weight:600">${t("只做一次只读验证", "One read-only verification request")}</strong>
              <p style="margin:4px 0 0;font-size:11.5px;color:var(--text-2);line-height:1.5">${selected ? t(`只向 ${selected.name} 的官方只读端点发送请求；不调用模型、不读取浏览器数据、不向第三方发送凭据。失败不会保存密钥。`, `Only the official read-only ${selected.name} endpoint is called. No model requests, no browser data, no third-party credential sharing. Failed attempts save nothing.`) : t("仅向你所选供应商的官方只读端点发送请求；不调用模型、不读取浏览器数据、不向第三方发送凭据。", "Only the chosen provider's official read-only endpoint is called. No model requests, no browser data, no third-party credential sharing.")}</p>
            </div>
          </div>
        </div>
      </aside>
    </div>
  </div>`;
}

/* ---------- settings ---------- */

function renderSettings() {
  const section = state.settingsSection;
  const nav = [
    { id: "general", icon: "sliders", label: t("常规", "General") },
    { id: "appearance", icon: "sun", label: t("外观", "Appearance") },
    { id: "accounts", icon: "wallet", label: t("账户", "Accounts") },
    { id: "notifications", icon: "bell", label: t("通知", "Notifications") },
    { id: "privacy", icon: "shield", label: t("数据与隐私", "Data & privacy") },
    { id: "about", icon: "info", label: t("关于", "About") },
  ];
  const navHtml = nav
    .map(
      (n) =>
        `<button class="${section === n.id ? "active" : ""}" data-action="settings-section" data-section="${n.id}">${icon(n.icon)}<span>${n.label}</span></button>`,
    )
    .join("");

  let content = "";
  if (section === "general") {
    content = `<section class="settings-panel" data-enter>
      <div class="settings-panel-head"><h2>${t("常规", "General")}</h2><p>${t("语言、刷新节奏与启动行为。变更会立刻应用到本次原型会话。", "Language, refresh cadence, and launch behavior. Changes apply immediately in this prototype session.")}</p></div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("语言", "Language")}</strong><span>${t("界面文字与日期格式。", "Interface language and date formatting.")}</span></div>
        <div class="sr-control"><select class="setting-select" id="setting-language" aria-label="${t("语言", "Language")}">
          <option value="zh" ${state.lang === "zh" ? "selected" : ""}>简体中文</option>
          <option value="en" ${state.lang === "en" ? "selected" : ""}>English</option>
        </select></div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("刷新周期", "Refresh interval")}</strong><span>${t("仅刷新已启用的账户；手动刷新始终可用。", "Refreshes enabled accounts only; manual refresh is always available.")}</span></div>
        <div class="sr-control"><div class="segmented" role="group" aria-label="${t("刷新周期", "Refresh interval")}">
          ${[
            [60, t("1 分", "1 min")],
            [300, t("5 分", "5 min")],
            [900, t("15 分", "15 min")],
            [0, t("手动", "Manual")],
          ]
            .map(
              ([v, label]) =>
                `<button class="${state.settings.refreshInterval === v ? "active" : ""}" data-action="set-interval" data-value="${v}" aria-pressed="${state.settings.refreshInterval === v}">${label}</button>`,
            )
            .join("")}
        </div></div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("开机启动", "Launch at login")}</strong><span>${t("登录系统后自动启动托盘；需要明确授权（后续版本支持）。", "Starts the tray after login; requires explicit permission (planned).")}</span></div>
        <div class="sr-control"><button class="switch" role="switch" aria-checked="${state.settings.launchAtStartup}" aria-label="${t("开机启动", "Launch at login")}" data-action="toggle-setting" data-key="launchAtStartup"></button></div>
      </div>
    </section>`;
  } else if (section === "appearance") {
    const prefs = [
      { id: "dark", label: t("深色", "Dark"), desc: t("OLED 黑 + 电光蓝焦点", "OLED black + electric blue focus"), sw: "sw-dark" },
      { id: "light", label: t("浅色", "Light"), desc: t("纸灰白 + 墨色文字", "Paper gray + ink text"), sw: "sw-light" },
      { id: "system", label: t("跟随系统", "System"), desc: t("随系统明暗自动切换", "Follow OS appearance"), sw: "sw-system" },
    ];
    content = `<section class="settings-panel" data-enter>
      <div class="settings-panel-head"><h2>${t("外观", "Appearance")}</h2><p>${t("深色为主视觉，浅色为配套主题；两套主题共享同一语义 token。", "Dark is the primary look; light is the companion theme. Both share the same semantic tokens.")}</p></div>
      <div class="theme-tiles" role="radiogroup" aria-label="${t("主题", "Theme")}">
        ${prefs
          .map(
            (p) => `<button class="theme-tile ${state.themePref === p.id ? "active" : ""}" role="radio" aria-checked="${state.themePref === p.id}" data-action="set-theme-pref" data-value="${p.id}">
              <span class="theme-swatch ${p.sw}"><span class="ts-side"></span><span class="ts-main"><span class="ts-bar"></span><span class="ts-card"></span></span></span>
              <span class="tt-text"><strong>${p.label}</strong><span>${p.desc}</span></span>
              <span class="tt-check">${icon("check")}</span>
            </button>`,
          )
          .join("")}
      </div>
      <div class="setting-row" style="border-bottom:0">
        <div class="sr-text"><strong>${t("质感语言", "Material language")}</strong><span>${t("OLED 深黑壳、单一电光蓝焦点卡、Bahnschrift 数字、点阵计量。", "OLED black shell, a single rose focal card, Bahnschrift numerals, dot-matrix meters.")}</span></div>
        <div class="sr-control"><span class="chip brand">Electron Blue</span></div>
      </div>
    </section>`;
  } else if (section === "accounts") {
    const rows = state.accounts
      .map((acc) => {
        const m = accountMetrics(acc);
        const enabled = acc.enabled !== false;
        return `<div class="settings-account-row">
          ${providerMark(acc, "sm")}
          <div class="sa-info"><strong>${esc(acc.providerName)} · ${esc(L(acc.alias))}</strong><span>${esc(sourceLabel(acc))} · ${agoLabel(acc)}</span></div>
          <span class="status-pill ${m.status}">${statusLabel(m.status)}</span>
          <button class="switch" role="switch" aria-checked="${enabled}" aria-label="${t(`启用 ${esc(acc.providerName)}`, `Enable ${esc(acc.providerName)}`)}" data-action="toggle-enable" data-id="${acc.id}"></button>
          <a class="sa-link" href="#/account/${acc.id}">${t("管理", "Manage")}</a>
        </div>`;
      })
      .join("");
    content = `<section class="settings-panel" data-enter>
      <div class="settings-panel-head"><h2>${t("账户", "Accounts")}</h2><p>${t("停用后自动刷新会跳过该账户；凭据引用与快照仍然保留。", "Disabled accounts are skipped by scheduled refreshes; their credential reference and snapshot remain.")}</p></div>
      <div>${rows || `<div class="field-help" style="padding:16px 0">${t("还没有账户。", "No accounts yet.")}</div>`}</div>
      <div style="padding:10px 0 12px"><a class="btn btn-secondary btn-sm" href="#/connect">${icon("plus")}${t("连接账户", "Add account")}</a></div>
    </section>`;
  } else if (section === "notifications") {
    content = `<section class="settings-panel" data-enter>
      <div class="settings-panel-head"><h2>${t("通知", "Notifications")}</h2><p>${t("只对已成功刷新且未过期的快照进行提醒；未知值不触发预警。", "Alerts are driven only by fresh, successfully refreshed snapshots; unknown values never trigger alerts.")}</p></div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("低额度提醒", "Low quota alerts")}</strong><span>${t("任一窗口剩余百分比不高于阈值时标记为偏低。", "Marks an account low when any window's remaining percentage is at or below the threshold.")}</span></div>
        <div class="sr-control"><button class="switch" role="switch" aria-checked="${state.settings.notify}" aria-label="${t("低额度提醒", "Low quota alerts")}" data-action="toggle-setting" data-key="notify"></button></div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("预警阈值", "Alert threshold")}</strong><span>${t("默认 15%；调整后总览的偏低状态与最高已用卡片立即更新。", "Defaults to 15%; adjusting immediately updates low states and the hero focus.")}</span></div>
        <div class="sr-control">
          <input type="range" class="slider" id="threshold-range" min="5" max="40" step="1" value="${state.settings.lowThreshold}" aria-label="${t("预警阈值", "Alert threshold")}" />
          <span class="threshold-val num" id="threshold-value">${state.settings.lowThreshold}%</span>
        </div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("静默时段", "Quiet hours")}</strong><span>${t("23:00 – 08:00 不发送桌面通知（原型占位，不实际调度）。", "No desktop notifications between 23:00 and 08:00 (placeholder, not scheduled).")}</span></div>
        <div class="sr-control"><button class="switch" role="switch" aria-checked="${state.settings.quiet}" aria-label="${t("静默时段", "Quiet hours")}" data-action="toggle-setting" data-key="quiet"></button></div>
      </div>
      <div class="setting-row" style="border-bottom:0">
        <div class="sr-text"><strong>${t("通知去重", "Alert deduplication")}</strong><span>${t("同一账户 · 窗口 · 周期 · 阈值只通知一次；重置后重新武装。", "Notifies once per account, window, cycle, and threshold; re-arms after reset.")}</span></div>
        <div class="sr-control"><span class="chip brand">${t("由后端保证", "Backend enforced")}</span></div>
      </div>
    </section>`;
  } else if (section === "privacy") {
    content = `<section class="settings-panel" data-enter>
      <div class="settings-panel-head"><h2>${t("数据与隐私", "Data & privacy")}</h2><p>${t("所有账户元数据、快照与设置只保存在本机；凭据只进入系统凭据库。", "Account metadata, snapshots, and settings stay local; credentials go only to the OS credential store.")}</p></div>
      <div class="setting-row">
        <div class="sr-text" style="flex:1"><strong>${t("本机数据库", "Local database")}</strong><span>${t("SQLite 单库，仅保存规范化快照与账户元数据，不保存原始 HTTP 响应。", "Single SQLite database with normalized snapshots and account metadata; raw HTTP responses are never stored.")}</span>
          <div style="display:flex;align-items:center;gap:6px;margin-top:10px;background:var(--surface-2);border-radius:8px;padding:6px 8px 6px 10px;font-size:11.5px;color:var(--text-2)">
            <span id="db-path" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">%APPDATA%\\QuotaPrism\\quota.db</span>
            <button class="vault-btn" data-action="copy-path" aria-label="${t("复制路径", "Copy path")}" style="width:26px;height:26px">${icon("copy", "sm")}</button>
          </div>
        </div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("凭据存储", "Credential storage")}</strong><span>${t("Windows Credential Manager / macOS Keychain；失败时不降级为明文。", "Windows Credential Manager / macOS Keychain; never falls back to plaintext.")}</span></div>
        <div class="sr-control"><span class="chip brand">${icon("lock")}${t("系统凭据库", "OS store")}</span></div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("云端同步", "Cloud sync")}</strong><span>${t("关闭：没有任何遥测或上传；导出诊断内容已脱敏。", "Off: no telemetry or uploads; exported diagnostics are redacted.")}</span></div>
        <div class="sr-control"><span class="chip">${t("未启用", "Off")}</span></div>
      </div>
      <div class="setting-row" style="border-bottom:0">
        <div class="sr-text"><strong>${t("维护操作", "Maintenance")}</strong><span>${t("导出脱敏诊断或清除本机缓存快照（原型占位）。", "Export redacted diagnostics or clear cached local snapshots (prototype placeholder).")}</span></div>
        <div class="sr-control">
          <button class="btn btn-secondary btn-sm" data-action="copy-diagnostics">${icon("copy")}${t("导出脱敏诊断", "Export diagnostics")}</button>
          <button class="btn btn-danger-soft btn-sm" data-action="clear-cache">${icon("trash")}${t("清除缓存快照", "Clear cache")}</button>
        </div>
      </div>
    </section>`;
  } else {
    content = `<section class="settings-panel" data-enter>
      <div class="settings-panel-head"><h2>${t("关于", "About")}</h2><p>${t("本地优先的 AI 额度与订阅监控应用。", "A local-first monitor for AI quotas and subscriptions.")}</p></div>
      <div class="about-hero">
        <div class="about-mark">${icon("gauge")}</div>
        <div><h3>QuotaPrism</h3><p style="margin:4px 0 0;font-size:12px;color:var(--text-2)">${t("额度棱镜 · 每一份额度，尽在掌握", "Every quota, in clear view")}</p></div>
        <span class="about-version">v0.1.0-dev · ${t("设计原型", "Prototype")}</span>
      </div>
      <div style="padding-bottom:14px">
        <div class="info-row"><span class="ir-label">${icon("layers")}${t("当前阶段", "Stage")}</span><span class="ir-val">Prism Monitor</span></div>
        <div class="info-row"><span class="ir-label">${icon("key")}${t("接入范围", "Integrations")}</span><span class="ir-val muted">${t("Demo + DeepSeek / OpenRouter（实验性）", "Demo + DeepSeek / OpenRouter (experimental)")}</span></div>
        <div class="info-row"><span class="ir-label">${icon("shield")}${t("数据说明", "Data notice")}</span><span class="ir-val muted">${t("原型内全部数值与账户均为虚构", "All accounts and values are fictional")}</span></div>
        <div class="info-row"><span class="ir-label">${icon("external")}${t("许可", "License")}</span><span class="ir-val muted">MIT</span></div>
      </div>
    </section>`;
  }

  return `<div class="settings-layout">
    <nav class="settings-nav" aria-label="${t("设置分类", "Settings sections")}">${navHtml}<div class="nav-foot">${icon("gauge")}<span>v0.1.0-dev · ${t("设计原型", "Prototype")}</span></div></nav>
    <div class="settings-content">${content}</div>
  </div>`;
}

/* ---------- tray ---------- */

function renderTrayAcc(acc) {
  const m = accountMetrics(acc);
  const threshold = state.settings.lowThreshold;
  const expanded = !!state.tray.expanded[acc.id];
  const windowRows = acc.windows
    .map((w) => {
      const v = state.view === "remaining" ? w.remainingPct : w.usedPct;
      const low = w.remainingPct != null && w.remainingPct <= threshold;
      const unknown = v == null;
      return `<div class="tray-quota">
        <div class="tray-quota-top"><span class="tq-label">${esc(L(w.label))}</span><span class="tq-val ${low ? "low" : ""} ${unknown ? "unknown" : ""}">${percentText(v)}</span></div>
        <div class="meter ${low ? "low" : ""} ${unknown ? "unknown" : ""}"><span style="width:${v == null ? 0 : Math.max(2, Math.round(v))}%"></span></div>
      </div>`;
    })
    .join("");
  let balanceRows = "";
  if (acc.balances.length) {
    const lines = [];
    acc.balances.forEach((bal) => {
      if (bal.kind === "total") {
        lines.push(`<div class="tray-balance-line"><span>${balanceKindLabel("total")} · ${esc(bal.currency)}</span><strong>${esc(money(bal.amount, bal.currency))}</strong></div>`);
      }
    });
    const currencies = [...new Set(acc.balances.map((x) => x.currency))];
    currencies.forEach((code) => {
      const splits = acc.balances.filter((x) => x.currency === code && x.kind !== "total");
      if (splits.length) {
        const text = splits.map((sp) => `${balanceKindLabel(sp.kind)} ${money(sp.amount, code)}`).join(" · ");
        lines.push(`<div class="tray-balance-line"><span>${esc(code)}</span><strong style="font-size:10.5px;font-weight:600">${esc(text)}</strong></div>`);
      }
    });
    balanceRows = lines.join("");
  }
  const lowLine =
    m.status === "low"
      ? `<div class="tray-low-line">${icon("alert")}${t(`剩余偏低 · 低于 ${threshold}% 阈值`, `Low · below ${threshold}% threshold`)}</div>`
      : "";
  const details = expanded
    ? `<div class="tray-acc-details">
        <div class="tad-row"><span>${t("数据来源", "Source")}</span><span>${esc(sourceLabel(acc))}</span></div>
        <div class="tad-row"><span>${t("最近更新", "Last updated")}</span><span>${agoLabel(acc)}</span></div>
        <div class="tad-row"><span>${t("刷新周期", "Interval")}</span><span>${refreshIntervalLabel(state.settings.refreshInterval)}</span></div>
        <a class="tad-link" href="#/account/${acc.id}">${t("打开账户详情", "Open account detail")} →</a>
      </div>`
    : "";
  return `<article class="tray-acc ${m.status === "low" ? "is-low" : ""}">
    <div class="tray-acc-head">
      ${providerMark(acc, "sm")}
      <div class="ta-name"><strong>${esc(acc.providerName)}</strong><span>${esc(L(acc.alias))}</span></div>
      <span class="status-pill ${m.status}">${statusLabel(m.status)}</span>
      <button class="tray-expand" aria-expanded="${expanded}" aria-label="${t(`${expanded ? "收起" : "展开"} ${esc(acc.providerName)} 详情`, `${expanded ? "Collapse" : "Expand"} ${esc(acc.providerName)} details`)}" data-action="tray-expand" data-id="${acc.id}">${icon("chevron-right")}</button>
    </div>
    ${windowRows}
    ${balanceRows}
    ${lowLine}
    ${details}
  </article>`;
}

function renderTray() {
  const list = sortedAccounts();
  const counts = statusSummary();
  const latest = state.accounts.length ? Math.min(...state.accounts.map((a) => minutesAgo(a))) : 0;
  const updatedText = latest <= 0 ? t("更新于刚刚", "Updated just now") : t(`更新于 ${latest} 分钟前`, `Updated ${latest} min ago`);
  const accCount = state.accounts.length;
  const summary = accCount
    ? state.lang === "zh"
      ? `${accCount} 个账户 · ${counts.low} 个预警`
      : `${accCount} ${accCount === 1 ? "account" : "accounts"} · ${counts.low} alert${counts.low === 1 ? "" : "s"}`
    : t("还没有账户", "No accounts yet");
  const listHtml = list.length
    ? list.map(renderTrayAcc).join("")
    : `<div class="empty-state"><div class="empty-icon">${icon("key")}</div><h4>${t("还没有账户", "No accounts yet")}</h4><p>${t("在仪表盘中连接只读账户后，这里会显示快捷额度概览。", "Connect a read-only account from the dashboard to see a quick overview here.")}</p><a class="btn btn-primary btn-sm" href="#/connect">${t("连接账户", "Add account")}</a></div>`;

  return `<div class="tray-stage">
    <div class="tray-notes" data-enter>
      <div class="kicker">TRAY POPOVER · 400 × 580</div>
      <h1>${t("托盘快捷面板", "Tray quick panel")}</h1>
      <p>${t("贴近系统托盘的轻量窗口：一眼查看剩余与预警，展开账户详情，或跳转到完整仪表盘。", "A lightweight panel anchored to the system tray: glance at remaining quota and alerts, expand an account, or jump to the full dashboard.")}</p>
      <div class="tray-points">
        <div class="tray-point">${icon("gauge")}<span>${t("全局切换剩余 / 已用，不推断未知值", "Toggle remaining / used without inventing unknowns")}</span></div>
        <div class="tray-point">${icon("sort")}<span>${t("按最低剩余排序，未知账户排在后面", "Sort by lowest remaining; unknown accounts go last")}</span></div>
        <div class="tray-point">${icon("chevron-right")}<span>${t("展开账户详情，查看来源与更新时间", "Expand an account for source and freshness")}</span></div>
        <div class="tray-point">${icon("pin")}<span>${t("面板可固定，避免失焦自动关闭", "Pin the panel to prevent auto-dismiss")}</span></div>
      </div>
    </div>
    <div class="tray-mock">
      <div class="menubar" aria-hidden="true">
        <span>${icon("wifi")}</span>
        <span>${icon("shield")}</span>
        <span>${icon("bell")}</span>
        <span class="tray-active">${icon("gauge")}</span>
      </div>
      <section class="tray-panel" aria-label="${t("托盘快捷面板", "Tray quick panel")}" data-enter>
        <div class="tray-head">
          <div class="tray-brand-row">${icon("gauge")}<strong>QuotaPrism</strong>${isDemoAnywhere() ? `<span class="chip">${t("Demo", "Demo")}</span>` : ""}
            <div class="tray-h-actions">
              <button class="icon-btn ${state.refreshing ? "spinning" : ""}" data-action="refresh-all" aria-label="${t("刷新全部", "Refresh all")}">${icon("refresh")}</button>
              <button class="icon-btn ${state.tray.pinned ? "active" : ""}" data-action="tray-pin" aria-pressed="${state.tray.pinned}" aria-label="${state.tray.pinned ? t("取消固定面板", "Unpin panel") : t("固定面板", "Pin panel")}">${icon("pin")}</button>
              <a class="icon-btn" href="#/settings" aria-label="${t("设置", "Settings")}">${icon("sliders")}</a>
            </div>
          </div>
          <div class="tray-title-row">
            <div class="tray-title">${summary}</div>
            <span class="tray-updated">${updatedText}</span>
          </div>
          <div class="tray-sub"><span>${t("本地 · 只读监控", "Local · read-only")}</span>${state.tray.pinned ? `<span class="chip brand">${t("已固定", "Pinned")}</span>` : ""}</div>
        </div>
        <div class="tray-controls">
          <div class="segmented" role="tablist" aria-label="${t("额度视图", "Quota view")}">
            <button role="tab" aria-selected="${state.view === "remaining"}" class="${state.view === "remaining" ? "active" : ""}" data-action="set-view" data-view="remaining">${t("剩余", "Remaining")}</button>
            <button role="tab" aria-selected="${state.view === "used"}" class="${state.view === "used" ? "active" : ""}" data-action="set-view" data-view="used">${t("已用", "Used")}</button>
          </div>
          <label class="select-pill">
            ${icon("sort")}
            <select id="tray-sort" aria-label="${t("账户排序", "Sort accounts")}">
              <option value="default" ${state.sort === "default" ? "selected" : ""}>${t("默认顺序", "Default")}</option>
              <option value="lowest" ${state.sort === "lowest" ? "selected" : ""}>${t("最低剩余", "Lowest remaining")}</option>
            </select>
            <span class="chev">${icon("chevron-down")}</span>
          </label>
        </div>
        <div class="tray-list">${listHtml}</div>
        <div class="tray-foot">
          <a class="btn btn-primary" href="#/dashboard">${icon("monitor")}${t("打开仪表盘", "Open dashboard")}</a>
          <a class="tray-icon-btn" href="#/connect" aria-label="${t("连接账户", "Add account")}">${icon("plus")}</a>
          <a class="tray-icon-btn" href="#/settings" aria-label="${t("设置", "Settings")}">${icon("sliders")}</a>
        </div>
      </section>
    </div>
  </div>`;
}

/* ---------- states ---------- */

function renderStates() {
  const retried = !!state.statesRetried;
  return `<div class="page-stack">
    <div class="page-head">
      <h2>${t("状态与数据语义", "States & data semantics")}</h2>
      <p>${t("加载、空态、过期与数据展示边界。", "Loading, empty, stale, and data display boundaries.")}</p>
    </div>
    <div class="state-grid">
      <section class="state-tile" data-enter>
        <div class="state-tile-head"><div><h3>${t("加载中 · Loading", "Loading")}</h3><p>${t("保留骨架尺寸，避免内容跳动；文字与屏幕阅读器同时说明状态。", "Skeletons keep layout stable; text and screen readers both announce state.")}</p></div><span class="chip">loading</span></div>
        <div class="skel-wrap" role="status" aria-label="${t("正在刷新账户", "Refreshing accounts")}">
          <div class="skel a"></div>
          <div class="skel b"></div>
          <div class="skel c"></div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:2px">
            <span class="skel" style="width:26px;height:26px;border-radius:8px"></span>
            <div style="flex:1;display:flex;flex-direction:column;gap:6px"><div class="skel c" style="width:70%"></div><div class="skel c" style="width:40%;height:6px"></div></div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <span class="skel" style="width:26px;height:26px;border-radius:8px"></span>
            <div style="flex:1;display:flex;flex-direction:column;gap:6px"><div class="skel c" style="width:55%"></div><div class="skel c" style="width:30%;height:6px"></div></div>
          </div>
        </div>
      </section>

      <section class="state-tile" data-enter>
        <div class="state-tile-head"><div><h3>${t("空态 · Empty", "Empty")}</h3><p>${t("空数据必须给出可操作出路：连接真实账户或加载 Demo。", "Empty state always offers a next action: connect or load demo data.")}</p></div><span class="chip">empty</span></div>
        <div class="empty-state">
          <div class="empty-icon">${icon("layers")}</div>
          <h4>${t("还没有可显示的账户", "No accounts yet")}</h4>
          <p>${t("连接一个只读账户开始监控，或先加载离线 Demo 体验完整流程。", "Connect a read-only account or load offline demo data to explore the full flow.")}</p>
          <div class="empty-actions">
            <a class="btn btn-primary btn-sm" href="#/connect">${icon("plus")}${t("连接账户", "Add account")}</a>
            <button class="btn btn-secondary btn-sm" data-action="load-demo">${t("加载 Demo 数据", "Load demo data")}</button>
          </div>
        </div>
      </section>

      <section class="state-tile" data-enter>
        <div class="state-tile-head"><div><h3>${t("过期 · Stale", "Stale")}</h3><p>${t("刷新失败时保留上次成功数值，并明确显示来源错误与重试动作。", "On refresh failure keep the last successful values and show the error with a retry action.")}</p></div><span class="chip amber">stale</span></div>
        <div style="display:flex;flex-direction:column;gap:10px">
          ${
            retried
              ? `<div class="banner success" role="status">${icon("check")}<div><strong>${t("刷新成功 · 已恢复最新快照", "Refresh succeeded · latest snapshot restored")}</strong><span>${t("Nova Studio 仍低于预警阈值，已重新武装通知。", "Nova Studio is still below threshold; alert re-armed.")}</span></div></div>`
              : `<div class="banner warn" role="status">${icon("wifi-off")}<div><strong>${t("刷新失败 · 显示上次成功数据", "Refresh failed · showing last successful data")}</strong><span>${t("网络超时 · 5 分钟前成功 · 数值未被清零", "Network timeout · succeeded 5 min ago · values preserved")}</span></div><button class="banner-action" data-action="state-retry">${t("重试", "Retry")}</button></div>`
          }
          <div class="stale-card">
            <div class="sc-info"><strong>Nova Studio</strong><span>Personal · ${t("模拟数据", "Simulated")}</span></div>
            <div style="text-align:right"><div class="wi-val low num" style="font-size:15px">12%</div><div style="font-size:10.5px;color:var(--text-3)">${t("5 分钟前", "5 min ago")}</div></div>
          </div>
        </div>
      </section>

      <section class="state-tile" data-enter>
        <div class="state-tile-head"><div><h3>${t("认证失败 · Auth required", "Auth required")}</h3><p>${t("失败不会伪装成零；保留旧快照，凭据错误给出可执行动作。", "Failure never poses as zero; old snapshots stay and credential errors offer a clear next action.")}</p></div><span class="chip red">error</span></div>
        <div style="display:flex;flex-direction:column;gap:10px">
          <div class="banner danger" role="alert">${icon("alert")}<div><strong>${t("DeepSeek 拒绝了此密钥", "DeepSeek rejected this key")}</strong><span>auth_required · ${t("请重新连接并更新密钥", "Reconnect and update the key")}</span></div><a class="banner-action" href="#/connect">${t("重新连接", "Reconnect")}</a></div>
          <div class="banner warn" role="note">${icon("alert")}<div><span>${t("凭据缺失或失效时暂停自动刷新，直到密钥更新；其他账户不受影响。", "Scheduled refresh pauses until the key is updated; other accounts are unaffected.")}</span></div></div>
        </div>
      </section>

      <section class="state-tile full" data-enter>
        <div class="state-tile-head"><div><h3>${t("数据语义 · 未知 ≠ 零 · 余额独立", "Data semantics · unknown ≠ zero · balances apart")}</h3><p>${t("未知值不显示 0 或推断值；余额独立于配额百分比。", "Unknown values never render as 0 or inferred numbers; balances stay separate from percentages.")}</p></div><span class="chip brand">${t("领域规则", "Domain rules")}</span></div>
        <div>
          <div class="sem-row"><strong>Orbit API · Token 额度</strong><span>${t("供应商没有返回剩余与上限 → 显示 —", "Provider reports neither remaining nor limit → shows —")}</span></div>
          <div class="sem-row"><strong>${t("已用尽窗口（示例）", "Exhausted window (example)")}</strong><span>${t("确实报告剩余为 0 → 显示 0%", "Provider explicitly reports 0 remaining → shows 0%")}</span></div>
          <div class="sem-row"><strong>DeepSeek · ${t("可用余额 CNY", "Available balance CNY")}</strong><span>${t("金额保留原始十进制精度，不生成百分比", "Decimal precision preserved, no percentage derived")}</span></div>
          <div class="sem-row"><strong>Atlas Code · ${t("每周窗口已用", "Weekly used")}</strong><span>${t("只报告剩余百分比时，不反推已用", "Used stays unknown when only remaining % is reported")}</span></div>
        </div>
      </section>

      <section class="state-tile full" data-enter>
        <div class="state-tile-head"><div><h3>${t("状态与来源徽标", "Status & source badges")}</h3><p>${t("状态同时使用颜色、圆点与文字表达，不以颜色作为唯一信息。", "Status uses color, dot, and text together; color is never the only signal.")}</p></div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <span class="status-pill normal">${t("正常", "Normal")}</span>
          <span class="status-pill low">${t("偏低", "Low")}</span>
          <span class="status-pill unknown">${t("未知", "Unknown")}</span>
          <span class="status-pill stale">${t("过期", "Stale")}</span>
          <span class="src-tag">${t("模拟数据", "Simulated")}</span>
          <span class="src-tag exp">${t("官方 API · 实验性", "Official API · Exp.")}</span>
          <span class="src-tag real">${t("官方 API · 已验证", "Official API · Verified")}</span>
          <span class="chip amber">${icon("alert")}${t("低额度提醒", "Low alert")}</span>
          <span class="chip">${icon("clock")}${t("5 分钟前", "5 min ago")}</span>
        </div>
      </section>
    </div>
  </div>`;
}

/* ---------- dock & overlays ---------- */

function renderDock() {
  if (state.clean) return "";
  const active = (name) => {
    if (state.route.name === name) return "active";
    if (name === "dashboard" && state.route.name === "detail") return "active";
    return "";
  };
  return `<nav class="dock" aria-label="${t("原型导览", "Prototype navigation")}">
    <a class="dock-item ${active("dashboard")}" href="#/dashboard">${icon("grid")}<span>${t("总览", "Overview")}</span></a>
    <a class="dock-item ${active("connect")}" href="#/connect">${icon("key")}<span>${t("连接", "Connect")}</span></a>
    <a class="dock-item ${active("settings")}" href="#/settings">${icon("sliders")}<span>${t("设置", "Settings")}</span></a>
    <a class="dock-item ${active("tray")}" href="#/tray">${icon("panel")}<span>${t("托盘", "Tray")}</span></a>
    <a class="dock-item ${active("states")}" href="#/states">${icon("layers")}<span>${t("状态", "States")}</span></a>
    <span class="dock-sep"></span>
    <button class="dock-icon" data-action="toggle-theme" aria-label="${t("切换深浅主题", "Toggle light/dark theme")}" title="${t("切换主题", "Toggle theme")}">${icon(state.theme === "dark" ? "sun" : "moon")}</button>
    <button data-action="toggle-lang" aria-label="${t("切换语言", "Switch language")}">${icon("globe")}<span>${state.lang === "zh" ? "EN" : "中"}</span></button>
    <button class="dock-icon" data-action="reset-demo" aria-label="${t("重置演示数据", "Reset demo data")}" title="${t("重置演示数据", "Reset demo data")}">${icon("rotate")}</button>
  </nav>`;
}

function renderOverlay() {
  const root = document.getElementById("overlay-root");
  if (!state.modal) {
    root.innerHTML = "";
    return;
  }
  const modal = state.modal;
  if (modal.type === "remove") {
    const acc = state.accounts.find((a) => a.id === modal.id);
    if (!acc) {
      root.innerHTML = "";
      return;
    }
    root.innerHTML = `<div class="modal-layer">
      <div class="modal-scrim" data-action="modal-backdrop"></div>
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h3 id="modal-title">${t("移除账户", "Remove account")}</h3>
        <p>${t(
          `确定移除 “${esc(acc.providerName)} · ${esc(L(acc.alias))}” 吗？本地快照会被删除，系统凭据库中的密钥也会一并移除。此操作在原型中仅影响当前会话。`,
          `Remove “${esc(acc.providerName)} · ${esc(L(acc.alias))}”? Its local snapshot and the key in the system credential store will be removed. This only affects the current prototype session.`,
        )}</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" data-action="modal-cancel">${t("取消", "Cancel")}</button>
          <button class="btn btn-danger" data-action="modal-confirm-remove" data-id="${acc.id}">${icon("trash")}${t("确认移除", "Remove")}</button>
        </div>
      </div>
    </div>`;
  } else if (modal.type === "rename") {
    const acc = state.accounts.find((a) => a.id === modal.id);
    if (!acc) {
      root.innerHTML = "";
      return;
    }
    root.innerHTML = `<div class="modal-layer">
      <div class="modal-scrim" data-action="modal-backdrop"></div>
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h3 id="modal-title">${t("重命名账户", "Rename account")}</h3>
        <p>${t("别名只用于本机展示，不影响供应商凭据。", "The alias is only shown locally and does not change provider credentials.")}</p>
        <div class="field">
          <label for="rename-input">${t("账户别名", "Account alias")}</label>
          <input class="input" id="rename-input" type="text" maxlength="100" value="${esc(modal.value ?? L(acc.alias))}" autocomplete="off" />
        </div>
        ${modal.error ? `<div class="modal-error" id="rename-error">${esc(modal.error)}</div>` : ""}
        <div class="modal-actions">
          <button class="btn btn-secondary" data-action="modal-cancel">${t("取消", "Cancel")}</button>
          <button class="btn btn-primary" data-action="modal-confirm-rename" data-id="${acc.id}">${t("保存", "Save")}</button>
        </div>
      </div>
    </div>`;
    const input = document.getElementById("rename-input");
    if (input) {
      input.focus();
      input.select();
    }
  }
  // entrance animation: scrim fades, dialog rises from 94% scale
  const layer = root.querySelector(".modal-layer");
  if (layer) {
    const scrim = layer.querySelector(".modal-scrim");
    const dialog = layer.querySelector(".modal-card");
    motion.modalIn(scrim, dialog);
  }
}

function toastHtml(text) {
  return `<div class="toast">${icon("check")}<span>${esc(text)}</span></div>`;
}
