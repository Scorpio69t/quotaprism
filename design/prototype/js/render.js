/* QuotaPrism prototype · shell, dock, dashboard, overlays */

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

function dotRow({ label, val, low, unknown, focus }) {
  const count = 24;
  const onCount = val == null ? 0 : Math.round((Math.max(0, Math.min(100, val)) / 100) * count);
  let dots = "";
  for (let i = 0; i < count; i += 1) {
    if (val == null) dots += '<span class="dot unknown"></span>';
    else dots += `<span class="dot ${i < onCount ? "on" : ""}"></span>`;
  }
  return `<div class="dot-row ${low ? "is-low" : ""} ${unknown ? "is-unknown" : ""} ${focus ? "is-focus" : ""}">
    <span class="dot-label">${esc(label)}</span>
    <div class="dots" aria-hidden="true">${dots}</div>
    <span class="dot-val num">${percentText(val)}</span>
  </div>`;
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

function isDemoAnywhere() {
  return state.accounts.some((a) => a.source === "demo");
}

/* ---------- topbar ---------- */

function topbarActions(route) {
  if (route.name === "dashboard") {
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
                    : `<p style="font-size:12.5px;color:var(--text-2)">${t("暂无额度预警。", "No quota alerts right now.")}</p>`
                }
              </div>`
            : ""
        }
      </div>
      <button class="icon-btn ${state.refreshing ? "spinning" : ""}" data-action="refresh-all" aria-label="${t("刷新全部账户", "Refresh all accounts")}">${icon("refresh")}</button>
      <a class="btn btn-primary" href="#/connect">${icon("plus")}<span class="label">${t("连接账户", "Add account")}</span></a>
    `;
  }
  if (route.name === "detail") {
    const acc = state.accounts.find((a) => a.id === route.param);
    if (!acc) return "";
    return `
      <button class="icon-btn ${state.refreshingAccount === acc.id ? "spinning" : ""}" data-action="refresh-account" data-id="${acc.id}" aria-label="${t("刷新账户", "Refresh account")}">${icon("refresh")}</button>
      <button class="btn btn-primary" data-action="refresh-account" data-id="${acc.id}">${icon("refresh")}<span class="label">${state.refreshingAccount === acc.id ? t("刷新中…", "Refreshing…") : t("立即刷新", "Refresh")}</span></button>
    `;
  }
  if (route.name === "settings") {
    return `<button class="icon-btn" data-action="toggle-theme" aria-label="${t("切换主题", "Toggle theme")}">${icon(state.theme === "dark" ? "sun" : "moon")}</button>`;
  }
  if (route.name === "connect") {
    return `<span class="chip chip-ice">${icon("lock")}${t("只读访问", "Read-only")}</span>`;
  }
  return "";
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

function topbar(route) {
  let title = "";
  let sub = "";
  let left = "";
  if (route.name === "dashboard") {
    left = "";
    title = t("仪表盘", "Dashboard");
    sub = `<span class="live-dot"></span><span>${t("本地优先 · 数据仅存本机", "Local-first · data stays on this device")}</span>${isDemoAnywhere() ? `<span class="topbar-sub-tag">${t("演示数据", "Demo data")}</span>` : ""}`;
  } else if (route.name === "detail") {
    const acc = state.accounts.find((a) => a.id === route.param);
    left = `<a class="back-btn" href="#/dashboard" aria-label="${t("返回仪表盘", "Back to dashboard")}">${icon("arrow-left")}</a>`;
    title = t("账户详情", "Account detail");
    sub = acc ? `${acc.providerName} · ${esc(L(acc.alias))}` : "";
  } else if (route.name === "connect") {
    left = `<a class="back-btn" href="#/dashboard" aria-label="${t("返回仪表盘", "Back to dashboard")}">${icon("arrow-left")}</a>`;
    title = t("连接账户", "Connect account");
    sub = t("只读查询 · 不调用模型 · 密钥存入系统凭据库", "Read-only · no model calls · key stored in the system credential store");
  } else if (route.name === "settings") {
    title = t("设置", "Settings");
    sub = t("偏好与阈值仅在本次原型会话生效", "Preferences and thresholds stay in this prototype session");
  } else if (route.name === "states") {
    left = `<a class="back-btn" href="#/dashboard" aria-label="${t("返回仪表盘", "Back to dashboard")}">${icon("arrow-left")}</a>`;
    title = t("状态与数据语义", "States & data semantics");
    sub = t("加载、空态、过期与数据展示边界", "Loading, empty, stale, and data display boundaries");
  }
  return `
    <header class="topbar">
      <div class="topbar-title">
        ${left}
        <div>
          <h1>${title}</h1>
          ${sub ? `<div class="sub">${sub}</div>` : ""}
        </div>
      </div>
      <div class="topbar-actions">${topbarActions(route)}</div>
    </header>
  `;
}

/* ---------- dashboard ---------- */

function renderHero() {
  const seg = `<div class="segmented on-hero" role="tablist" aria-label="${t("额度视图", "Quota view")}">
    <button role="tab" aria-selected="${state.view === "remaining"}" class="${state.view === "remaining" ? "active" : ""}" data-action="set-view" data-view="remaining">${t("剩余", "Remaining")}</button>
    <button role="tab" aria-selected="${state.view === "used"}" class="${state.view === "used" ? "active" : ""}" data-action="set-view" data-view="used">${t("已用", "Used")}</button>
  </div>`;

  if (!state.accounts.length) {
    return `<section class="hero">
      <div class="hero-top">
        <div class="hero-kicker"><span class="live-dot"></span>${t("额度焦点", "Quota focus")}</div>
        ${seg}
      </div>
      <div class="hero-empty">
        <div>
          <h2>${t("还没有可显示的账户", "No accounts yet")}</h2>
          <p>${t("连接一个只读的真实账户，或加载离线 Demo 数据来体验额度总览。", "Connect a read-only provider account, or load offline demo data to explore the overview.")}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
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
    const lowCls = isLow ? "is-low" : "";
    bigHtml = `<div class="hero-number ${lowCls} num">${Math.round(val)}<span class="pct">%</span></div>`;
    let chips = "";
    if (isLow) {
      chips += `<span class="chip chip-amber">${t(`低于 ${threshold}% 预警线`, `Below ${threshold}% threshold`)}</span>`;
    }
    metaHtml = `<div class="hero-meta">
      <div class="hero-account">${esc(acc.providerName)} <span class="alias">${esc(L(acc.alias))}</span></div>
      <div class="hero-window">${esc(L(w.label))} · ${esc(windowDetailText(acc, w))} ${chips}</div>
    </div>`;
  }

  const dotRows = rows
    .slice(0, 6)
    .map(({ acc, w, val }) => {
      const low = w.remainingPct != null && w.remainingPct <= threshold;
      const isFocus = focus && focus.acc.id === acc.id && focus.w.id === w.id;
      return dotRow({
        label: `${L(w.short)} · ${acc.providerName}`,
        val,
        low,
        unknown: val == null,
        focus: isFocus,
      });
    })
    .join("");

  return `<section class="hero">
    <div class="hero-top">
      <div class="hero-kicker"><span class="live-dot"></span>${t("额度焦点", "Quota focus")}<span class="kicker-note">${isDemoAnywhere() ? t("Demo 预览", "Demo preview") : t("本地总览", "Local overview")}</span></div>
      ${seg}
    </div>
    <div class="hero-focus">
      ${bigHtml}
      ${metaHtml}
    </div>
    <div class="dot-rows" aria-label="${t("各窗口占比点阵", "Window quota dot matrix")}">${dotRows}</div>
    <div class="hero-foot">
      <span title="${t("每个点代表约 4% 的窗口占比", "Each dot is about 4% of a window")}">${t(`点阵 · 每点约 4%`, `Dots · ~4% each`) }</span>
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
  let body = "";
  let sub = "";

  if (p) {
    const val = state.view === "remaining" ? p.remainingPct : p.usedPct;
    const low = p.remainingPct != null && p.remainingPct <= threshold;
    const unknown = val == null;
    const bigCls = low ? "is-low" : unknown ? "is-unknown" : "";
    const detail = windowDetailText(acc, p);
    const showAmount = unknown && p.remaining != null;
    const bigHtml = showAmount
      ? `<span class="acc-big ${bigCls} num" style="font-size:24px">${esc(p.remaining)}<span class="pct" style="font-size:12px"> ${esc(L(p.unitShort || p.unit))}</span></span>`
      : `<span class="acc-big ${bigCls} num">${unknown ? "—" : `${Math.round(val)}<span class="pct">%</span>`}</span>`;
    body = `<div class="acc-primary">
      <div class="acc-label-row"><span>${esc(L(p.label))}</span><span class="unit">${esc(L(p.period))}</span></div>
      <div class="acc-big-row">
        ${bigHtml}
        <span class="acc-detail">${esc(detail)}</span>
      </div>
      <div class="meter ${low ? "low" : ""} ${unknown ? "unknown" : ""}" role="img" aria-label="${esc(L(p.label))} ${state.view === "remaining" ? t("剩余", "remaining") : t("已用", "used")} ${unknown ? t("未知", "unknown") : `${Math.round(val)}%`}">
        <span style="width:${unknown ? 0 : Math.max(2, Math.round(val))}%"></span>
      </div>
    </div>`;
    const extras = [];
    acc.windows
      .filter((w) => w.id !== p.id)
      .forEach((w) => {
        const v = state.view === "remaining" ? w.remainingPct : w.usedPct;
        const wLow = w.remainingPct != null && w.remainingPct <= threshold;
        extras.push(`<div class="subrow">
          <span class="sub-label">${esc(L(w.label))}</span>
          <div class="meter ${wLow ? "low" : ""} ${v == null ? "unknown" : ""}"><span style="width:${v == null ? 0 : Math.max(2, Math.round(v))}%"></span></div>
          <span class="sub-val ${wLow ? "low" : ""} ${v == null ? "unknown" : ""} num">${percentText(v)}</span>
        </div>`);
      });
    acc.balances.slice(0, 1).forEach((bal) => {
      extras.push(`<div class="balance-line">
        <span class="bl-left"><span class="bl-dot"></span><span>${t("余额", "Balance")}</span></span>
        <strong>${esc(money(bal.amount, bal.currency))} <small>${esc(bal.currency)}</small></strong>
      </div>`);
    });
    if (extras.length) sub = `<div class="acc-subrows">${extras.join("")}</div>`;
    if (low) {
      sub += `<div class="tray-low-line" style="font-size:11px">${icon("alert")}${t(`剩余偏低 · 低于 ${threshold}% 预警阈值`, `Low remaining · below ${threshold}% threshold`)}</div>`;
    }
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
    const note =
      acc.balanceSufficient === true
        ? t("余额可用", "Funds available")
        : acc.balanceSufficient === false
          ? t("余额不足", "Insufficient")
          : t("余额", "Balance");
    body = `<div class="acc-primary">
      <div class="acc-label-row"><span>${balanceKindLabel(total.kind)}</span><span class="unit">${esc(total.currency)}</span></div>
      <div class="acc-big-row">
        <span class="acc-big num" style="font-size:23px">${esc(money(total.amount, total.currency))}</span>
        <span class="acc-detail">${note}</span>
      </div>
    </div>`;
    const extras = [];
    const splits = mainList.filter((bal) => bal !== total);
    if (splits.length) {
      extras.push(`<div class="balance-chips">${splits
        .map((bal) => {
          const cls = bal.kind === "granted" ? "granted" : bal.kind === "topped_up" ? "topped" : "";
          return `<span class="bchip"><span class="bl-dot ${cls}"></span>${balanceKindLabel(bal.kind)} <strong>${esc(money(bal.amount, bal.currency))}</strong></span>`;
        })
        .join("")}</div>`);
    }
    codes.slice(1).forEach((code) => {
      groups[code].forEach((bal) => {
        extras.push(`<div class="balance-line">
          <span class="bl-left"><span class="bl-dot"></span><span>${balanceKindLabel(bal.kind)} · ${esc(code)}</span></span>
          <strong>${esc(money(bal.amount, code))}</strong>
        </div>`);
      });
    });
    if (extras.length) sub = `<div class="acc-subrows">${extras.join("")}</div>`;
  }

  return `<a class="account-card ${m.status === "low" ? "is-low" : ""}" href="#/account/${acc.id}" aria-label="${esc(acc.providerName)} ${esc(L(acc.alias))} ${t("详情", "details")}">
    <div class="acc-head">
      ${providerMark(acc)}
      <div class="acc-id"><strong>${esc(acc.providerName)}</strong><span>${esc(L(acc.alias))}</span></div>
      <span class="status-pill ${m.status}">${statusLabel(m.status)}</span>
    </div>
    ${body}
    ${sub}
    <div class="acc-foot">
      <span class="src-tag ${acc.source === "demo" ? "demo" : acc.evidence === "experimental" ? "exp" : "real"}">${esc(sourceLabel(acc))}</span>
      <span class="updated">${icon("clock", "sm")}${agoLabel(acc)}</span>
      <span class="go">${t("详情", "Details")}${icon("chevron-right")}</span>
    </div>
  </a>`;
}

function renderStatusCard() {
  const counts = statusSummary();
  const rows = [
    { key: "normal", label: t("正常", "Normal") },
    { key: "low", label: t("偏低", "Low") },
    { key: "unknown", label: t("未知", "Unknown") },
  ];
  const list = rows
    .map(
      (r) => `<div class="status-row">
        <span class="dotk ${r.key}"></span>
        <div class="sr-label"><strong>${r.label}</strong></div>
        <span class="sr-value">${state.lang === "zh" ? `${counts[r.key]} 个账户` : `${counts[r.key]} ${counts[r.key] === 1 ? "account" : "accounts"}`}</span>
      </div>`,
    )
    .join("");
  return `<section class="panel status-card">
    <div class="panel-head"><h2>${t("状态概览", "Status overview")}</h2><span class="meta">${t(`预警线 ${state.settings.lowThreshold}%`, `Threshold ${state.settings.lowThreshold}%`)}</span></div>
    <div class="status-list">${list}</div>
  </section>`;
}

function renderQuickCard() {
  return `<section class="panel quick-card">
    <div class="panel-head"><h2>${t("快捷操作", "Quick actions")}</h2></div>
    <div class="quick-grid">
      <button class="quick-btn" data-action="refresh-all">${icon("refresh")}<span>${t("刷新全部", "Refresh")}</span></button>
      <a class="quick-btn" href="#/connect">${icon("plus")}<span>${t("连接账户", "Add account")}</span></a>
      <a class="quick-btn" href="#/tray">${icon("panel")}<span>${t("托盘面板", "Tray panel")}</span></a>
      <a class="quick-btn" href="#/settings">${icon("sliders")}<span>${t("设置", "Settings")}</span></a>
    </div>
  </section>`;
}

function renderVaultCard() {
  return `<section class="vault-card">
    <div class="vault-orbit" aria-hidden="true"><span></span><span></span><span></span></div>
    <div class="vault-top">
      <div class="vault-brand">${brandMark()}<span>QuotaPrism</span></div>
      <span class="vault-chip">${t("本地保险库", "Local vault")}</span>
    </div>
    <div class="vault-main">
      <div class="vault-big num">0</div>
      <div class="vault-caption">${t("云端同步", "cloud sync")}</div>
    </div>
    <div class="vault-meta">${t("密钥保存在系统凭据库，快照保存在本机 SQLite；不上传账户数据。", "Keys live in the system credential store, snapshots in local SQLite. Nothing is uploaded.")}</div>
    <div class="vault-foot">
      <div class="vault-dots">•••• ${t("仅限本机", "LOCAL ONLY")}</div>
      <div class="vault-actions">
        <button class="vault-btn" data-action="refresh-all" aria-label="${t("刷新", "Refresh")}">${icon("refresh")}</button>
        <button class="vault-btn" data-action="copy-diagnostics" aria-label="${t("复制脱敏诊断", "Copy redacted diagnostics")}">${icon("copy")}</button>
        <a class="vault-btn" href="#/settings" aria-label="${t("设置", "Settings")}">${icon("sliders")}</a>
        <a class="vault-btn primary" href="#/connect" aria-label="${t("连接账户", "Add account")}">${icon("plus")}</a>
      </div>
    </div>
  </section>`;
}

function filterChipHtml() {
  const q = state.query.trim();
  if (!q) return "";
  return `<button class="chip chip-ice" data-action="clear-query" title="${t("清除筛选", "Clear filter")}">${icon("search")}${esc(q)}${icon("x")}</button>`;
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
            <span class="count-chip">${state.accounts.length}</span>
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
        <div class="account-grid">${cards}</div>
      </section>
    </div>
    <aside class="dash-side">
      ${renderStatusCard()}
      ${renderQuickCard()}
      ${renderVaultCard()}
    </aside>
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
    <a class="dock-brand" href="#/dashboard" aria-label="QuotaPrism">${brandMark()}</a>
    <a class="${active("dashboard")}" href="#/dashboard">${icon("grid")}<span>${t("总览", "Overview")}</span></a>
    <a class="${active("connect")}" href="#/connect">${icon("key")}<span>${t("连接", "Connect")}</span></a>
    <a class="${active("settings")}" href="#/settings">${icon("sliders")}<span>${t("设置", "Settings")}</span></a>
    <a class="${active("tray")}" href="#/tray">${icon("panel")}<span>${t("托盘", "Tray")}</span></a>
    <a class="${active("states")}" href="#/states">${icon("layers")}<span>${t("状态", "States")}</span></a>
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
    root.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title">${t("移除账户", "Remove account")}</h2>
        <p>${t(
          `确定移除 “${esc(acc.providerName)} · ${esc(L(acc.alias))}” 吗？本地快照会被删除，系统凭据库中的密钥也会一并移除。此操作在原型中仅影响当前会话。`,
          `Remove “${esc(acc.providerName)} · ${esc(L(acc.alias))}”? Its local snapshot and the key in the system credential store will be removed. This only affects the current prototype session.`,
        )}</p>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-action="modal-cancel">${t("取消", "Cancel")}</button>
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
    root.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title">${t("重命名账户", "Rename account")}</h2>
        <p>${t("别名只用于本机展示，不影响供应商凭据。", "The alias is only shown locally and does not change provider credentials.")}</p>
        <div class="modal-field">
          <label for="rename-input">${t("账户别名", "Account alias")}</label>
          <input class="input" id="rename-input" type="text" maxlength="100" value="${esc(modal.value ?? L(acc.alias))}" autocomplete="off" />
          <div class="field-error" id="rename-error" ${modal.error ? "" : "hidden"}>${esc(modal.error || "")}</div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-action="modal-cancel">${t("取消", "Cancel")}</button>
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
}

function toastHtml(text) {
  return `<div class="toast">${icon("check")}<span>${esc(text)}</span></div>`;
}
