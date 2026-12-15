/* QuotaPrism prototype · views: settings, tray, states */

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
    content = `<section class="settings-panel">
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
      { id: "dark", label: t("深色", "Dark"), desc: t("深墨黑 + 冰蓝霜银", "Deep ink + ice silver"), sw: "sw-dark" },
      { id: "light", label: t("浅色", "Light"), desc: t("冰蓝霜白 + 墨色文字", "Frost white + ink text"), sw: "sw-light" },
      { id: "system", label: t("跟随系统", "System"), desc: t("随系统明暗自动切换", "Follow OS appearance"), sw: "sw-system" },
    ];
    content = `<section class="settings-panel">
      <div class="settings-panel-head"><h2>${t("外观", "Appearance")}</h2><p>${t("深色为主视觉，浅色为配套主题；两套主题共享同一语义 token。", "Dark is the primary look; light is the companion theme. Both share the same semantic tokens.")}</p></div>
      <div class="theme-tiles" role="radiogroup" aria-label="${t("主题", "Theme")}">
        ${prefs
          .map(
            (p) => `<button class="theme-tile ${state.themePref === p.id ? "active" : ""}" role="radio" aria-checked="${state.themePref === p.id}" data-action="set-theme-pref" data-value="${p.id}">
              <span class="theme-swatch ${p.sw}"><span class="ts-card ts-a"></span><span class="ts-card ts-b"></span><span class="ts-pill"></span></span>
              <span class="tt-text"><strong>${p.label}</strong><span>${p.desc}</span></span>
              ${state.themePref === p.id ? `<span class="tt-check">${icon("check")}</span>` : ""}
            </button>`,
          )
          .join("")}
      </div>
      <div class="setting-row" style="border-bottom:0">
        <div class="sr-text"><strong>${t("质感语言", "Material language")}</strong><span>${t("玻璃面板、柔和边缘高光、点阵计量与层叠光晕。", "Glass panels, soft edge highlights, dot-matrix meters, and layered glows.")}</span></div>
        <div class="sr-control"><span class="chip chip-ice">Ice-glass Ink</span></div>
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
    content = `<section class="settings-panel">
      <div class="settings-panel-head"><h2>${t("账户", "Accounts")}</h2><p>${t("停用后自动刷新会跳过该账户；凭据引用与快照仍然保留。", "Disabled accounts are skipped by scheduled refreshes; their credential reference and snapshot remain.")}</p></div>
      <div class="account-list">${rows || `<div class="field-help" style="padding:16px 0">${t("还没有账户。", "No accounts yet.")}</div>`}</div>
      <div class="data-actions"><a class="btn btn-ghost btn-sm" href="#/connect">${icon("plus")}${t("连接账户", "Add account")}</a></div>
    </section>`;
  } else if (section === "notifications") {
    content = `<section class="settings-panel">
      <div class="settings-panel-head"><h2>${t("通知", "Notifications")}</h2><p>${t("只对已成功刷新且未过期的快照进行提醒；未知值不触发预警。", "Alerts are driven only by fresh, successfully refreshed snapshots; unknown values never trigger alerts.")}</p></div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("低额度提醒", "Low quota alerts")}</strong><span>${t("任一窗口剩余百分比不高于阈值时标记为偏低。", "Marks an account low when any window's remaining percentage is at or below the threshold.")}</span></div>
        <div class="sr-control"><button class="switch" role="switch" aria-checked="${state.settings.notify}" aria-label="${t("低额度提醒", "Low quota alerts")}" data-action="toggle-setting" data-key="notify"></button></div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("预警阈值", "Alert threshold")}</strong><span>${t("默认 15%；调整后总览的偏低状态与最高已用卡片立即更新。", "Defaults to 15%; adjusting immediately updates low states and the hero focus.")}</span></div>
        <div class="sr-control threshold-control">
          <input type="range" id="threshold-range" min="5" max="40" step="1" value="${state.settings.lowThreshold}" aria-label="${t("预警阈值", "Alert threshold")}" />
          <span class="threshold-value num" id="threshold-value">${state.settings.lowThreshold}%</span>
        </div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("静默时段", "Quiet hours")}</strong><span>${t("23:00 – 08:00 不发送桌面通知（原型占位，不实际调度）。", "No desktop notifications between 23:00 and 08:00 (placeholder, not scheduled).")}</span></div>
        <div class="sr-control"><button class="switch" role="switch" aria-checked="${state.settings.quiet}" aria-label="${t("静默时段", "Quiet hours")}" data-action="toggle-setting" data-key="quiet"></button></div>
      </div>
      <div class="setting-row" style="border-bottom:0">
        <div class="sr-text"><strong>${t("通知去重", "Alert deduplication")}</strong><span>${t("同一账户 · 窗口 · 周期 · 阈值只通知一次；重置后重新武装。", "Notifies once per account, window, cycle, and threshold; re-arms after reset.")}</span></div>
        <div class="sr-control"><span class="chip chip-ice">${t("由后端保证", "Backend enforced")}</span></div>
      </div>
    </section>`;
  } else if (section === "privacy") {
    content = `<section class="settings-panel">
      <div class="settings-panel-head"><h2>${t("数据与隐私", "Data & privacy")}</h2><p>${t("所有账户元数据、快照与设置只保存在本机；凭据只进入系统凭据库。", "Account metadata, snapshots, and settings stay local; credentials go only to the OS credential store.")}</p></div>
      <div class="setting-row">
        <div class="sr-text" style="flex:1"><strong>${t("本机数据库", "Local database")}</strong><span>${t("SQLite 单库，仅保存规范化快照与账户元数据，不保存原始 HTTP 响应。", "Single SQLite database with normalized snapshots and account metadata; raw HTTP responses are never stored.")}</span>
          <div class="path-box" style="margin-top:10px"><span id="db-path">%APPDATA%\\QuotaPrism\\quota.db</span><button class="vault-btn" data-action="copy-path" aria-label="${t("复制路径", "Copy path")}" style="width:28px;height:28px;flex:none">${icon("copy", "sm")}</button></div>
        </div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><strong>${t("凭据存储", "Credential storage")}</strong><span>${t("Windows Credential Manager / macOS Keychain；失败时不降级为明文。", "Windows Credential Manager / macOS Keychain; never falls back to plaintext.")}</span></div>
        <div class="sr-control"><span class="chip chip-ice">${icon("lock")}${t("系统凭据库", "OS store")}</span></div>
      </div>
      <div class="setting-row" style="border-bottom:0">
        <div class="sr-text"><strong>${t("云端同步", "Cloud sync")}</strong><span>${t("关闭：没有任何遥测或上传；导出诊断内容已脱敏。", "Off: no telemetry or uploads; exported diagnostics are redacted.")}</span></div>
        <div class="sr-control"><span class="chip chip-neutral">${t("未启用", "Off")}</span></div>
      </div>
      <div class="data-actions">
        <button class="btn btn-ghost btn-sm" data-action="copy-diagnostics">${icon("copy")}${t("导出脱敏诊断", "Export redacted diagnostics")}</button>
        <button class="btn btn-danger btn-sm" data-action="clear-cache">${icon("trash")}${t("清除缓存快照", "Clear cached snapshots")}</button>
      </div>
    </section>`;
  } else {
    content = `<section class="settings-panel">
      <div class="settings-panel-head"><h2>${t("关于", "About")}</h2><p>${t("本地优先的 AI 额度与订阅监控应用。", "A local-first monitor for AI quotas and subscriptions.")}</p></div>
      <div class="about-hero">
        ${brandMark()}
        <div><h3>QuotaPrism</h3><p>${t("额度棱镜 · 每一份额度，尽在掌握", "Every quota, in clear view")}</p></div>
        <span class="about-version">v0.1.0-dev · ${t("设计原型", "Prototype")}</span>
      </div>
      <div class="info-list" style="padding-bottom:14px">
        <div class="info-row"><span class="ir-label">${icon("layers")}${t("当前阶段", "Stage")}</span><span class="ir-val">Prism Monitor</span></div>
        <div class="info-row"><span class="ir-label">${icon("key")}${t("接入范围", "Integrations")}</span><span class="ir-val muted">${t("Demo + DeepSeek / OpenRouter（实验性）", "Demo + DeepSeek / OpenRouter (experimental)")}</span></div>
        <div class="info-row"><span class="ir-label">${icon("shield")}${t("数据说明", "Data notice")}</span><span class="ir-val muted">${t("原型内全部数值与账户均为虚构", "All accounts and values are fictional")}</span></div>
        <div class="info-row"><span class="ir-label">${icon("external")}${t("许可", "License")}</span><span class="ir-val muted">MIT</span></div>
      </div>
    </section>`;
  }

  return `<div class="settings-layout">
    <nav class="settings-nav" aria-label="${t("设置分类", "Settings sections")}">${navHtml}<div class="nav-foot">${brandMark()}<span>v0.1.0-dev · ${t("设计原型", "Prototype")}</span></div></nav>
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
    const seen = new Set();
    const lines = [];
    acc.balances.forEach((bal) => {
      if (bal.kind === "total") {
        lines.push(`<div class="tray-balance-line"><span>${balanceKindLabel("total")} · ${esc(bal.currency)}</span><strong>${esc(money(bal.amount, bal.currency))}</strong></div>`);
      } else if (!seen.has(bal.currency) && bal.kind !== "total") {
        // handled below in a compact split line
      } else {
        seen.add(bal.currency);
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
    : `<div class="empty-demo" style="padding:20px 6px"><div class="empty-art">${icon("key")}</div><h4>${t("还没有账户", "No accounts yet")}</h4><p>${t("在仪表盘中连接只读账户后，这里会显示快捷额度概览。", "Connect a read-only account from the dashboard to see a quick overview here.")}</p><a class="btn btn-primary btn-sm" href="#/connect">${t("连接账户", "Add account")}</a></div>`;

  return `<div class="tray-stage">
    <div class="tray-notes">
      <div class="eyebrow">TRAY POPOVER · 400 × 580</div>
      <h1>${t("托盘快捷面板", "Tray quick panel")}</h1>
      <p>${t("贴近系统托盘的轻量窗口：一眼查看剩余与预警，展开账户详情，或跳转到完整仪表盘。", "A lightweight panel anchored to the system tray: glance at remaining quota and alerts, expand an account, or jump to the full dashboard.")}</p>
      <div class="tray-tips">
        <div class="tray-tip">${icon("gauge")}<span>${t("全局切换剩余 / 已用，不推断未知值", "Toggle remaining / used without inventing unknowns")}</span></div>
        <div class="tray-tip">${icon("sort")}<span>${t("按最低剩余排序，未知账户排在后面", "Sort by lowest remaining; unknown accounts go last")}</span></div>
        <div class="tray-tip">${icon("chevron-right")}<span>${t("展开账户详情，查看来源与更新时间", "Expand an account for source and freshness")}</span></div>
        <div class="tray-tip">${icon("pin")}<span>${t("面板可固定，避免失焦自动关闭", "Pin the panel to prevent auto-dismiss")}</span></div>
      </div>
    </div>
    <div class="tray-mock">
      <div class="tray-strip" aria-hidden="true">
        <span class="strip-icon">${icon("wifi")}</span>
        <span class="strip-icon">${icon("shield")}</span>
        <span class="strip-icon">${icon("bell")}</span>
        <span class="strip-icon active">${brandMark()}</span>
      </div>
      <section class="tray-panel" aria-label="${t("托盘快捷面板", "Tray quick panel")}">
        <div class="tray-head">
          <div class="tray-brand">${brandMark()}<strong>QuotaPrism</strong>${isDemoAnywhere() ? `<span class="chip chip-demo">${t("Demo", "Demo")}</span>` : ""}</div>
          <div class="tray-head-actions">
            <button class="tray-icon-btn ${state.refreshing ? "spinning" : ""}" data-action="refresh-all" aria-label="${t("刷新全部", "Refresh all")}">${icon("refresh", "sm")}</button>
            <button class="tray-icon-btn ${state.tray.pinned ? "active" : ""}" data-action="tray-pin" aria-pressed="${state.tray.pinned}" aria-label="${state.tray.pinned ? t("取消固定面板", "Unpin panel") : t("固定面板", "Pin panel")}">${icon("pin", "sm")}</button>
            <a class="tray-icon-btn" href="#/settings" aria-label="${t("设置", "Settings")}">${icon("sliders", "sm")}</a>
          </div>
        </div>
        <div class="tray-summary">
          <div>
            <h2>${summary}</h2>
            <div class="sub"><span class="live-dot"></span><span>${t("本地 · 只读监控", "Local · read-only")}</span>${state.tray.pinned ? `<span class="chip chip-ice">${t("已固定", "Pinned")}</span>` : ""}</div>
          </div>
          <span class="updated">${updatedText}</span>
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
        <div class="tray-footer">
          <a class="btn btn-primary" href="#/dashboard">${icon("monitor")}${t("打开仪表盘", "Open dashboard")}</a>
          <a class="icon-btn" href="#/connect" aria-label="${t("连接账户", "Add account")}">${icon("plus")}</a>
          <a class="icon-btn" href="#/settings" aria-label="${t("设置", "Settings")}">${icon("sliders")}</a>
        </div>
      </section>
    </div>
  </div>`;
}

/* ---------- states ---------- */

function renderStates() {
  const retried = !!state.statesRetried;
  return `<div class="page-stack">
    <div class="states-grid">
      <section class="state-tile">
        <div class="state-tile-head"><div><h3>${t("加载中 · Loading", "Loading")}</h3><p>${t("保留骨架尺寸，避免内容跳动；文字与屏幕阅读器同时说明状态。", "Skeletons keep layout stable; text and screen readers both announce state.")}</p></div><span class="chip chip-neutral">loading</span></div>
        <div class="state-sample">
          <div class="skeleton-card" role="status" aria-label="${t("正在刷新账户", "Refreshing accounts")}">
            <div class="skeleton sk-title"></div>
            <div class="skeleton sk-big"></div>
            <div class="skeleton sk-bar"></div>
            <div class="sk-row"><span class="skeleton sk-avatar"></span><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div></div>
            <div class="sk-row"><span class="skeleton sk-avatar"></span><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div></div>
          </div>
        </div>
      </section>

      <section class="state-tile">
        <div class="state-tile-head"><div><h3>${t("空态 · Empty", "Empty")}</h3><p>${t("空数据必须给出可操作出路：连接真实账户或加载 Demo。", "Empty state always offers a next action: connect or load demo data.")}</p></div><span class="chip chip-neutral">empty</span></div>
        <div class="state-sample">
          <div class="empty-demo">
            <div class="empty-art">${icon("layers")}</div>
            <h4>${t("还没有可显示的账户", "No accounts yet")}</h4>
            <p>${t("连接一个只读账户开始监控，或先加载离线 Demo 体验完整流程。", "Connect a read-only account or load offline demo data to explore the full flow.")}</p>
            <div class="empty-actions">
              <a class="btn btn-primary btn-sm" href="#/connect">${icon("plus")}${t("连接账户", "Add account")}</a>
              <button class="btn btn-ghost btn-sm" data-action="load-demo">${t("加载 Demo 数据", "Load demo data")}</button>
            </div>
          </div>
        </div>
      </section>

      <section class="state-tile">
        <div class="state-tile-head"><div><h3>${t("过期 · Stale", "Stale")}</h3><p>${t("刷新失败时保留上次成功数值，并明确显示来源错误与重试动作。", "On refresh failure keep the last successful values and show the error with a retry action.")}</p></div><span class="chip chip-amber">stale</span></div>
        <div class="state-sample" style="display:flex;flex-direction:column;gap:12px">
          ${
            retried
              ? `<div class="banner banner-success" style="box-shadow:none">${icon("check")}<div class="banner-body"><strong>${t("刷新成功 · 已恢复最新快照", "Refresh succeeded · latest snapshot restored")}</strong><span>${t("Nova Studio 仍低于预警阈值，已重新武装通知。", "Nova Studio is still below threshold; alert re-armed.")}</span></div></div>`
              : `<div class="banner banner-warn" style="box-shadow:none">${icon("wifi-off")}<div class="banner-body"><strong>${t("刷新失败 · 显示上次成功数据", "Refresh failed · showing last successful data")}</strong><span>${t("网络超时 · 5 分钟前成功 · 数值未被清零", "Network timeout · succeeded 5 min ago · values preserved")}</span></div><button class="banner-action" data-action="state-retry">${t("重试", "Retry")}</button></div>`
          }
          <div class="mini-acc-sample">
            <div class="mini-acc-row">
              <div class="acc-id"><strong>Nova Studio</strong><span>Personal · ${t("模拟数据", "Simulated")}</span></div>
              <div style="margin-left:auto;text-align:right"><div class="ma-val low">12%</div><div class="ma-sub">${t("5 分钟前", "5 min ago")}</div></div>
            </div>
          </div>
        </div>
      </section>

      <section class="state-tile">
        <div class="state-tile-head"><div><h3>${t("认证失败 · Auth required", "Auth required")}</h3><p>${t("失败不会伪装成零；保留旧快照，凭据错误给出可执行动作。", "Failure never poses as zero; old snapshots stay and credential errors offer a clear next action.")}</p></div><span class="chip chip-danger">error</span></div>
        <div class="state-sample" style="display:flex;flex-direction:column;gap:12px">
          <div class="banner banner-danger" style="box-shadow:none">${icon("alert")}<div class="banner-body"><strong>${t("DeepSeek 拒绝了此密钥", "DeepSeek rejected this key")}</strong><span>auth_required · ${t("请重新连接并更新密钥", "Reconnect and update the key")}</span></div><a class="banner-action" href="#/connect">${t("重新连接", "Reconnect")}</a></div>
          <div class="connect-error" role="note">${icon("alert", "sm")}<span>${t("凭据缺失或失效时暂停自动刷新，直到密钥更新；其他账户不受影响。", "Scheduled refresh pauses until the key is updated; other accounts are unaffected.")}</span></div>
        </div>
      </section>

      <section class="state-tile wide">
        <div class="state-tile-head"><div><h3>${t("数据语义 · 未知 ≠ 零 · 余额独立", "Data semantics · unknown ≠ zero · balances apart")}</h3><p>${t("未知值不显示 0 或推断值；余额独立于配额百分比。", "Unknown values never render as 0 or inferred numbers; balances stay separate from percentages.")}</p></div><span class="chip chip-ice">${t("领域规则", "Domain rules")}</span></div>
        <div class="state-sample">
          <div class="semantic-row"><div class="sem-label">Orbit API · Token 额度<span>${t("供应商没有返回剩余与上限", "Provider reports neither remaining nor limit")}</span></div><span class="sem-value unknown">—</span></div>
          <div class="semantic-row"><div class="sem-label">${t("已用尽窗口（示例）", "Exhausted window (example)")}<span>${t("确实报告剩余为 0", "Provider explicitly reports 0 remaining")}</span></div><span class="sem-value">0%</span></div>
          <div class="semantic-row"><div class="sem-label">DeepSeek · ${t("可用余额 CNY", "Available balance CNY")}<span>${t("金额保留原始十进制精度，不生成百分比", "Decimal precision preserved, no percentage derived")}</span></div><span class="sem-value">¥49.5889</span></div>
          <div class="semantic-row"><div class="sem-label">Atlas Code · ${t("每周窗口已用", "Weekly used")}<span>${t("只报告剩余百分比时，不反推已用", "Used stays unknown when only remaining % is reported")}</span></div><span class="sem-value unknown">—</span></div>
        </div>
      </section>

      <section class="state-tile wide">
        <div class="state-tile-head"><div><h3>${t("状态与来源徽标", "Status & source badges")}</h3><p>${t("状态同时使用颜色、圆点与文字表达，不以颜色作为唯一信息。", "Status uses color, dot, and text together; color is never the only signal.")}</p></div></div>
        <div class="state-sample">
          <div class="badge-row">
            <span class="status-pill normal">${t("正常", "Normal")}</span>
            <span class="status-pill low">${t("偏低", "Low")}</span>
            <span class="status-pill unknown">${t("未知", "Unknown")}</span>
            <span class="status-pill stale">${t("过期", "Stale")}</span>
            <span class="chip chip-demo">${t("模拟数据", "Simulated")}</span>
            <span class="chip chip-amber">${t("官方 API · 实验性", "Official API · Exp.")}</span>
            <span class="chip chip-ice">${t("官方 API · 已验证", "Official API · Verified")}</span>
            <span class="chip chip-amber">${icon("alert")}${t("低额度提醒", "Low alert")}</span>
            <span class="chip chip-neutral">${icon("clock")}${t("5 分钟前", "5 min ago")}</span>
          </div>
        </div>
      </section>
    </div>
  </div>`;
}
