/* QuotaPrism prototype · views: account detail, connect */

function bigDots(val, low) {
  const count = 26;
  const onCount = val == null ? 0 : Math.round((Math.max(0, Math.min(100, val)) / 100) * count);
  let out = "";
  for (let i = 0; i < count; i += 1) {
    if (val == null) out += '<span class="dot unknown"></span>';
    else out += `<span class="dot ${i < onCount ? "on" : ""}"></span>`;
  }
  return `<div class="big-dots ${low ? "is-low" : ""} ${val == null ? "is-unknown" : ""}" aria-hidden="true">${out}</div>`;
}

function evidenceStatusLabel(acc) {
  if (acc.source === "demo") return t("离线模拟数据", "Offline simulated data");
  if (acc.evidence === "experimental") return t("Experimental · 实验性接入", "Experimental integration");
  return t("Verified", "Verified");
}

function renderDetail(accId) {
  const acc = state.accounts.find((a) => a.id === accId);
  if (!acc) {
    return `<div class="page-stack">
      <div class="state-tile">
        <div class="empty-demo">
          <div class="empty-art">${icon("layers")}</div>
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
        ? `<div class="detail-tabs" role="tablist" aria-label="${t("选择窗口", "Select window")}">${acc.windows
            .map(
              (x) =>
                `<button role="tab" aria-selected="${x.id === w.id}" class="${x.id === w.id ? "active" : ""}" data-action="detail-window" data-acc="${acc.id}" data-window="${x.id}">${esc(L(x.label))}</button>`,
            )
            .join("")}</div>`
        : "";
    const bigCls = low ? "is-low" : unknown ? "is-unknown" : "";
    const chips = [];
    if (low) {
      chips.push(`<span class="chip chip-amber">${t(`剩余偏低 · 低于 ${threshold}%`, `Low · below ${threshold}%`)}</span>`);
    }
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

    const figureBig = unknown ? `<div class="detail-big is-unknown num">—</div>` : `<div class="detail-big ${bigCls} num">${Math.round(val)}<span class="pct">%</span></div>`;
    heroInner = `
      <div class="detail-hero-head">
        <div class="detail-identity">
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
        <div class="detail-big-note">
          <strong>${esc(L(w.label))} · ${state.view === "remaining" ? t("剩余", "remaining") : t("已用", "used")}</strong>
          <span>${esc(windowDetailText(acc, w))}</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${chips.join("")}</div>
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
          <div class="wi-main">
            <div class="wi-top">
              <span class="wi-name">${esc(L(x.label))}</span>
              <span class="wi-val ${xLow ? "low" : ""} ${xUnknown ? "unknown" : ""}">${percentText(v)}</span>
            </div>
            <div class="meter ${xLow ? "low" : ""} ${xUnknown ? "unknown" : ""}"><span style="width:${v == null ? 0 : Math.max(2, Math.round(v))}%"></span></div>
            <div class="wi-sub">${esc(L(x.period))} · ${esc(windowDetailText(acc, x))}</div>
          </div>
        </div>`;
      })
      .join("");
    windowsPanel = `<section class="panel">
      <div class="panel-title"><h3>${t("窗口明细", "Window details")}</h3><span class="meta">${t(`${acc.windows.length} 个窗口`, `${acc.windows.length} windows`)}</span></div>
      <div class="window-list">${items}</div>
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
        ? `<span class="chip chip-ice">${icon("check")}${t("余额可用", "Funds available")}</span>`
        : acc.balanceSufficient === false
          ? `<span class="chip chip-amber">${t("余额不足", "Insufficient")}</span>`
          : "";
    heroInner = `
      <div class="detail-hero-head">
        <div class="detail-identity">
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
        <div class="detail-big-note">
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
              <div class="balance-currency-head"><strong>${esc(code)}</strong><span class="total">${esc(money(t0.amount, code))}</span></div>
              ${
                splits.length
                  ? `<div class="balance-split">${splits
                      .map((sp) => `<div><span>${balanceKindLabel(sp.kind)}</span><strong>${esc(money(sp.amount, code))}</strong></div>`)
                      .join("")}</div>`
                  : `<div class="balance-split"><div><span>${balanceKindLabel(t0.kind)}</span></div></div>`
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
    windowsPanel = `<section class="panel">
      <div class="panel-title"><h3>${t("数据说明", "Data notes")}</h3></div>
      <div class="info-list">
        <div class="info-row"><span class="ir-label">${icon("wallet")}${t("余额构成", "Balance composition")}</span><span class="ir-val muted">${t("可用余额包含赠送与充值部分，不重复求和", "Available includes granted and topped-up; not summed again")}</span></div>
        <div class="info-row"><span class="ir-label">${icon("gauge")}${t("百分比", "Percentages")}</span><span class="ir-val muted">${t("余额不是积分配额，不生成百分比", "A balance is not a credit quota; no percentages")}</span></div>
        <div class="info-row"><span class="ir-label">${icon("lock")}${t("请求范围", "Request scope")}</span><span class="ir-val muted">${t("仅 GET 余额接口，不调用模型", "GET balance endpoint only; no model calls")}</span></div>
      </div>
    </section>`;
  }

  let disabledBanner = enabled
    ? ""
    : `<div class="banner banner-warn">${icon("info")}<div class="banner-body"><strong>${t("账户已停用", "Account disabled")}</strong><span>${t("自动刷新会跳过该账户；手动刷新仍可执行。", "Scheduled refreshes skip this account; manual refresh still works.")}</span></div><button class="banner-action" data-action="toggle-enable" data-id="${acc.id}">${t("重新启用", "Enable")}</button></div>`;

  return `<div class="page-stack">
    ${disabledBanner}
    ${isLowAccount && enabled ? `<div class="banner banner-warn">${icon("alert")}<div class="banner-body"><strong>${t(`剩余低于 ${threshold}% 预警阈值`, `Remaining below the ${threshold}% threshold`)}</strong><span>${t("可在设置中调整阈值；通知去重由后端按账户与窗口维护。", "Adjust the threshold in Settings; the backend deduplicates alerts per account and window.")}</span></div><a class="banner-action" href="#/settings" data-action="open-settings-notifications">${t("调整阈值", "Adjust threshold")}</a></div>` : ""}
    <div class="detail-grid">
      <div class="detail-main">
        <section class="detail-hero">${heroInner}</section>
        ${windowsPanel}
      </div>
      <aside class="detail-side">
        <section class="panel">
          <div class="panel-title"><h3>${t("来源与新鲜度", "Source & freshness")}</h3></div>
          <div class="info-list">
            <div class="info-row"><span class="ir-label">${icon("database")}${t("数据来源", "Source")}</span><span class="ir-val">${esc(sourceLabel(acc))}</span></div>
            <div class="info-row"><span class="ir-label">${icon("shield")}${t("接入状态", "Evidence")}</span><span class="ir-val">${esc(evidenceStatusLabel(acc))}</span></div>
            <div class="info-row"><span class="ir-label">${icon("clock")}${t("最近成功", "Last success")}</span><span class="ir-val">${agoLabel(acc)}</span></div>
            <div class="info-row"><span class="ir-label">${icon("refresh")}${t("刷新周期", "Interval")}</span><span class="ir-val">${refreshIntervalLabel(state.settings.refreshInterval)}</span></div>
            <div class="info-row"><span class="ir-label">${icon("wifi")}${t("数据新鲜度", "Freshness")}</span><span class="ir-val"><span class="status-pill normal">${t("新鲜", "Fresh")}</span></span></div>
            <div class="info-row"><span class="ir-label">${icon("info")}${t("最近错误", "Last error")}</span><span class="ir-val muted">${t("无", "None")}</span></div>
          </div>
        </section>
        <section class="panel">
          <div class="panel-title"><h3>${t("账户操作", "Account actions")}</h3></div>
          <div class="action-stack">
            <button class="btn btn-ghost" data-action="refresh-account" data-id="${acc.id}">${icon("refresh")}${state.refreshingAccount === acc.id ? t("刷新中…", "Refreshing…") : t("立即刷新", "Refresh now")}</button>
            <button class="btn btn-ghost" data-action="open-rename" data-id="${acc.id}">${icon("edit")}${t("重命名", "Rename alias")}</button>
            <div class="setting-row" style="padding:12px 0;border-bottom:0">
              <div class="sr-text"><strong style="font-size:12.5px">${t("启用账户", "Enabled")}</strong><span>${t("停用后跳过自动刷新", "Skip scheduled refreshes")}</span></div>
              <div class="sr-control"><button class="switch" role="switch" aria-checked="${enabled}" aria-label="${t("启用账户", "Enabled")}" data-action="toggle-enable" data-id="${acc.id}"></button></div>
            </div>
          </div>
          ${acc.source === "demo" ? "" : `<div class="danger-zone"><span class="danger-hint">${t("移除账户会删除本机快照与系统凭据库中的密钥引用；跨存储操作不具备原子性。", "Removing deletes the local snapshot and credential reference; cross-store removal is not atomic.")}</span></div>`}
          <div class="danger-zone" ${acc.source === "demo" ? 'style="margin-top:4px;padding-top:10px"' : 'style="border-top:0;padding-top:0"'}>
            <button class="btn btn-danger btn-sm" data-action="open-remove" data-id="${acc.id}">${icon("trash")}${t("移除账户", "Remove account")}</button>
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
  return `<div class="connect-success">
    <div class="success-mark">${icon("check")}</div>
    <h3>${t(`已连接 ${providerName}`, `${providerName} connected`)}</h3>
    <p>${t(
      "凭据已写入系统凭据库，首个规范化快照已保存到本机 SQLite。正在返回仪表盘…",
      "The key is stored in the system credential store and the first normalized snapshot is saved to local SQLite. Returning to the dashboard…",
    )}</p>
    <div class="empty-actions" style="display:flex;gap:8px;margin-top:4px">
      <a class="btn btn-primary" href="#/dashboard">${t("返回仪表盘", "Go to dashboard")}</a>
    </div>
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
        ${isSelected ? `<span class="po-check">${icon("check")}</span>` : ""}
        <div class="po-head">
          <div class="provider-mark mark-${p.mark} sm">${p.letter}</div>
          <div class="po-name"><strong>${p.name}</strong><span>${p.tagline}</span></div>
        </div>
        <div class="po-desc">${p.desc}</div>
        <div class="po-foot">
          <span class="chip chip-amber">${t("Experimental · 实验性", "Experimental")}</span>
          <span class="chip chip-ice">${icon("lock")}${t("只读", "Read-only")}</span>
          <span class="chip chip-neutral">${t("不调用模型", "No model calls")}</span>
        </div>
      </button>`;
    })
    .join("");

  const formBody = c.success
    ? renderConnectSuccess()
    : selected
      ? `<form class="connect-form" id="connect-form" novalidate>
          <div class="form-field">
            <label for="connect-alias">${t("账户别名", "Account alias")}<span class="opt">${t("仅本机展示", "Local display only")}</span></label>
            <div class="input-wrap">${icon("edit")}<input class="input" id="connect-alias" type="text" maxlength="100" placeholder="${t("例如：个人 API / 团队账户", "e.g. Personal API / Team")}" value="${esc(c.alias)}" autocomplete="off" /></div>
          </div>
          <div class="form-field">
            <label for="connect-api-key">${t("API Key", "API key")}<span class="opt">${t("只读查询权限即可", "Read-only scope is enough")}</span></label>
            <div class="input-wrap has-toggle">${icon("key")}<input class="input" id="connect-api-key" type="${c.showKey ? "text" : "password"}" maxlength="4096" placeholder="${t("粘贴只读 API Key", "Paste your read-only API key")}" value="${esc(c.key)}" autocomplete="off" spellcheck="false" /><button type="button" class="input-toggle" data-action="toggle-key" aria-label="${c.showKey ? t("隐藏密钥", "Hide key") : t("显示密钥", "Show key")}">${icon(c.showKey ? "eye-off" : "eye", "sm")}</button></div>
            <div class="field-help">${t("验证成功后写入系统凭据库；不会回显或写入 SQLite。", "Stored in the system credential store after verification; never echoed or written to SQLite.")}</div>
          </div>
          ${c.error ? `<div class="connect-error" role="alert">${icon("alert", "sm")}<span>${esc(connectErrorText(c.error, selected ? selected.name : ""))}</span></div>` : ""}
          <div class="connect-actions">
            <button class="btn btn-primary ${c.loading ? "loading" : ""}" type="submit" ${c.loading ? "disabled" : ""}>${icon(c.loading ? "refresh" : "shield")}${c.loading ? t("正在验证…", "Verifying…") : t("验证并连接", "Verify & connect")}</button>
            <a class="btn btn-ghost" href="#/dashboard">${t("取消", "Cancel")}</a>
            <button type="button" class="btn btn-ghost btn-sm" data-action="connect-demo-error" style="margin-left:auto">${t("预览认证失败", "Preview auth failure")}</button>
          </div>
        </form>`
      : `<div class="empty-demo">
          <div class="empty-art">${icon("key")}</div>
          <h4>${t("先选择一个供应商", "Choose a provider first")}</h4>
          <p>${t("仅接入有官方文档证据与明确授权方式的只读接口。实验性接入在验证其边界前不会标记为 verified。", "Only read-only endpoints with official documentation and clear authorization are listed. Experimental integrations stay unverified until their boundaries are validated.")}</p>
        </div>`;

  return `<div class="page-stack">
    <div class="connect-grid">
      <div class="connect-main">
        <section class="panel">
          <div class="panel-title"><h3>${t("选择供应商", "Choose a provider")}</h3><span class="meta">${t("真实账户 · 只读", "Real accounts · read-only")}</span></div>
          <div class="provider-grid">${cards}</div>
          <div style="margin-top:16px">
            <div class="field-help" style="margin-bottom:8px">${t("更多供应商仍在证据整理或适配计划中：", "More providers are still gathering evidence or planned:")}</div>
            <div class="planned-list">
              <span class="planned-chip"><span class="dot-mini"></span>Kimi Code · ${t("CLI 已验证 / 适配器 Planned", "CLI verified / adapter planned")}</span>
              <span class="planned-chip"><span class="dot-mini"></span>MiniMax · Planned</span>
              <span class="planned-chip"><span class="dot-mini"></span>GLM Coding · Planned</span>
              <span class="planned-chip"><span class="dot-mini"></span>Codex · Planned</span>
              <span class="planned-chip"><span class="dot-mini"></span>Claude Code · Planned</span>
            </div>
          </div>
        </section>
        <section class="panel" id="connect-form-panel">
          <div class="panel-title">
            <h3>${selected ? t(`连接 ${selected.name}`, `Connect ${selected.name}`) : t("账户信息", "Account details")}</h3>
            ${selected ? `<span class="chip chip-amber">${t("实验性接入", "Experimental")}</span>` : `<span class="meta">${t("第 2 步", "Step 2")}</span>`}
          </div>
          ${formBody}
        </section>
      </div>
      <aside class="connect-side">
        <section class="panel">
          <div class="panel-title"><h3>${t("连接后会发生什么", "What happens next")}</h3></div>
          <div class="steps-list">
            <div class="step-item"><span class="step-num">1</span><div><strong>${t("只读验证", "Read-only verification")}</strong><span>${t("用你输入的 Key 向官方只读端点发送一次请求，检查响应结构与授权。", "One request to the official read-only endpoint checks authorization and response shape.")}</span></div></div>
            <div class="step-item"><span class="step-num">2</span><div><strong>${t("保存凭据引用", "Store the credential reference")}</strong><span>${t("密钥写入系统凭据库（Credential Manager / Keychain），SQLite 只保留引用。", "The key goes to the OS credential store; SQLite keeps only a reference.")}</span></div></div>
            <div class="step-item"><span class="step-num">3</span><div><strong>${t("写入首个快照", "Persist first snapshot")}</strong><span>${t("规范化响应写入本机 SQLite，并出现在总览与托盘面板。", "The normalized snapshot is saved locally and appears in the overview and tray panel.")}</span></div></div>
          </div>
        </section>
        <section class="panel">
          <div class="panel-title"><h3>${t("安全边界", "Security boundaries")}</h3></div>
          <div class="info-list">
            <div class="info-row"><span class="ir-label">${icon("lock")}${t("存储", "Storage")}</span><span class="ir-val muted">${t("系统凭据库", "OS credential store")}</span></div>
            <div class="info-row"><span class="ir-label">${icon("wifi")}${t("网络", "Network")}</span><span class="ir-val muted">${t("固定 HTTPS 目的地", "Fixed HTTPS host")}</span></div>
            <div class="info-row"><span class="ir-label">${icon("shield")}${t("重定向", "Redirects")}</span><span class="ir-val muted">${t("拒绝", "Rejected")}</span></div>
            <div class="info-row"><span class="ir-label">${icon("gauge")}${t("响应上限", "Body limit")}</span><span class="ir-val muted">512 KiB · 15 s</span></div>
          </div>
        </section>
        <div class="privacy-note">
          ${icon("shield")}
          <div><strong>${t("只做一次只读验证", "One read-only verification request")}</strong>
          <p>${selected ? t(`只向 ${selected.name} 的官方只读端点发送请求；不调用模型、不读取浏览器数据、不向第三方发送凭据。失败不会保存密钥。`, `Only the official read-only ${selected.name} endpoint is called. No model requests, no browser data, no third-party credential sharing. Failed attempts save nothing.`) : t("仅向你所选供应商的官方只读端点发送请求；不调用模型、不读取浏览器数据、不向第三方发送凭据。", "Only the chosen provider's official read-only endpoint is called. No model requests, no browser data, no third-party credential sharing.")}</p></div>
        </div>
      </aside>
    </div>
  </div>`;
}
