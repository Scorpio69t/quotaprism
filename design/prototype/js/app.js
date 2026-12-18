/* QuotaPrism prototype · router, interactions, timers */

let toastTimer = null;
let connectedCounter = 1;

function showToast(text) {
  const root = document.getElementById("toast-root");
  root.innerHTML = toastHtml(text);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    root.innerHTML = "";
  }, 2600);
}

function parseRoute() {
  const raw = (location.hash || "#/dashboard").replace(/^#\/?/, "");
  const [name, param] = raw.split("/");
  const known = ["dashboard", "account", "connect", "settings", "tray", "states"];
  if (!known.includes(name)) return { name: "dashboard", param: null };
  if (name === "account") return { name: "detail", param: param || null };
  return { name, param: param || null };
}

function railMarkup(route) {
  const isOverview = route.name === "dashboard" || route.name === "detail";
  return `<aside class="rail">
    <a class="rail-logo" href="#/dashboard" aria-label="QuotaPrism">${brandMark()}</a>
    <nav class="rail-nav" aria-label="${t("主导航", "Primary navigation")}">
      <a class="rail-btn ${isOverview ? "active" : ""}" href="#/dashboard" aria-label="${t("总览", "Overview")}" title="${t("总览", "Overview")}">${icon("grid")}</a>
      <a class="rail-btn ${route.name === "connect" ? "active" : ""}" href="#/connect" aria-label="${t("连接账户", "Connect account")}" title="${t("连接账户", "Connect account")}">${icon("key")}</a>
      <a class="rail-btn" href="#/tray" aria-label="${t("托盘面板", "Tray panel")}" title="${t("托盘面板", "Tray panel")}">${icon("panel")}</a>
      <a class="rail-btn ${route.name === "settings" ? "active" : ""}" href="#/settings" aria-label="${t("设置", "Settings")}" title="${t("设置", "Settings")}">${icon("sliders")}</a>
    </nav>
    <div class="rail-bottom">
      <button class="rail-orb" data-action="show-local-note" aria-label="${t("本地优先状态", "Local-first status")}" title="${t("本地优先 · 数据仅存本机", "Local-first · data stays on device")}">${icon("shield", "sm")}</button>
    </div>
  </aside>`;
}

function render() {
  const route = state.route;
  applyTheme();
  document.body.classList.toggle("is-tray", route.name === "tray");
  document.body.classList.toggle("clean", state.clean);
  document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";

  const app = document.getElementById("app");
  let content = "";
  if (route.name === "dashboard") content = renderDashboard();
  else if (route.name === "detail") content = renderDetail(route.param);
  else if (route.name === "connect") content = renderConnect();
  else if (route.name === "settings") content = renderSettings();
  else if (route.name === "states") content = renderStates();

  if (route.name === "tray") {
    app.innerHTML = renderTray();
  } else {
    const windowCount = state.accounts.reduce((n, a) => n + a.windows.length, 0);
    const pageFoot = `<footer class="page-foot">
      <span class="mark">QuotaPrism Monitor</span>
      <span class="sep">·</span>
      <span>${t("数据仅存本机", "Data stays on this device")}</span>
      <span class="sep">·</span>
      <span>${state.lang === "zh" ? `${state.accounts.length} 个账户 · ${windowCount} 个额度窗口` : `${state.accounts.length} ${state.accounts.length === 1 ? "account" : "accounts"} · ${windowCount} quota ${windowCount === 1 ? "window" : "windows"}`}</span>
    </footer>`;
    app.innerHTML = `<div class="stage">
      <div class="app-window">
        ${railMarkup(route)}
        <div class="workspace">
          ${topbar(route)}
          <main class="main-scroll" id="main-scroll">${content}</main>
          ${pageFoot}
        </div>
      </div>
    </div>`;
  }
  document.getElementById("dock-root").innerHTML = renderDock();
  renderOverlay();

  if (state._focusSearch) {
    state._focusSearch = false;
    const input = document.getElementById("search-input");
    if (input) {
      input.focus();
      const len = input.value.length;
      input.setSelectionRange(len, len);
    }
  }
}

function renderAccountGrid() {
  const grid = document.querySelector(".account-grid");
  if (!grid) return;
  const list = sortedAccounts();
  const emptyText = state.accounts.length
    ? t(`没有匹配 “${esc(state.query)}” 的账户`, `No accounts match “${esc(state.query)}”`)
    : t("还没有账户。连接一个只读账户，或加载 Demo 数据开始体验。", "No accounts yet. Connect a read-only account or load demo data to get started.");
  grid.innerHTML = list.length ? list.map(renderAccountCard).join("") : `<div class="no-results">${emptyText}</div>`;
  const slot = document.getElementById("filter-slot");
  if (slot) slot.innerHTML = filterChipHtml();
}

function handleRouteChange() {
  const previous = state.route.name;
  state.route = parseRoute();
  state.popover = null;
  if (state.route.name === "connect" && previous !== "connect") {
    state.connect = {
      provider: null,
      alias: "",
      key: "",
      showKey: false,
      loading: false,
      error: null,
      success: false,
    };
    if (state.route.param === "deepseek" || state.route.param === "openrouter") {
      state.connect.provider = state.route.param;
    }
  }
  render();
}

function captureConnectInputs() {
  const alias = document.getElementById("connect-alias");
  const key = document.getElementById("connect-api-key");
  if (alias) state.connect.alias = alias.value;
  if (key) state.connect.key = key.value;
}

function newConnectedAccount(providerId, alias) {
  const id = `${providerId}-${connectedCounter++}`;
  if (providerId === "openrouter") {
    return {
      id,
      providerName: "OpenRouter",
      alias,
      mark: "openrouter",
      markLetter: "OR",
      providerId: "openrouter",
      source: "official",
      evidence: "experimental",
      observedAt: Date.now(),
      windows: [
        {
          id: "key-limit",
          label: b("Key 积分上限 · 每日", "Key credit limit · daily"),
          short: b("限额", "Limit"),
          unit: b("积分", "credits"),
          unitShort: b("积分", "cr"),
          used: null,
          remaining: "4.82",
          limit: "10.00",
          usedPct: null,
          remainingPct: null,
          period: b("固定周期 · 每日", "Fixed · daily"),
        },
        {
          id: "usage-total",
          label: b("累计用量", "Usage · all time"),
          short: b("累计", "Total"),
          unit: b("积分", "credits"),
          unitShort: b("积分", "cr"),
          used: "5.18",
          remaining: null,
          limit: null,
          usedPct: null,
          remainingPct: null,
          period: b("累计", "Lifetime"),
        },
      ],
      balances: [],
      balanceSufficient: null,
    };
  }
  return {
    id,
    providerName: "DeepSeek",
    alias,
    mark: "deepseek",
    markLetter: "D",
    providerId: "deepseek",
    source: "official",
    evidence: "experimental",
    observedAt: Date.now(),
    windows: [],
    balances: [
      { amount: "49.5889", currency: "CNY", kind: "total" },
      { amount: "10.00", currency: "CNY", kind: "granted" },
      { amount: "39.5889", currency: "CNY", kind: "topped_up" },
    ],
    balanceSufficient: true,
  };
}

function submitConnectForm() {
  captureConnectInputs();
  const c = state.connect;
  const alias = c.alias.trim();
  if (!alias || alias.length > 100) {
    c.error = "invalid_alias";
    render();
    return;
  }
  if (!c.key || c.key.length > 4096 || /[\s\x00-\x1f\x7f]/.test(c.key)) {
    c.error = "invalid_key";
    render();
    return;
  }
  if (/expired|fail/i.test(c.key)) {
    c.error = "auth_required";
    render();
    return;
  }
  const providerId = c.provider;
  if (!providerId) return;
  c.loading = true;
  c.error = null;
  render();
  setTimeout(() => {
    if (state.route.name !== "connect") return;
    const providerName = providerId === "openrouter" ? "OpenRouter" : "DeepSeek";
    state.accounts = [newConnectedAccount(providerId, alias), ...state.accounts];
    state.connect.loading = false;
    state.connect.success = true;
    state.connect.key = "";
    render();
    showToast(t(`已验证并连接 ${providerName}（演示）`, `${providerName} verified and connected (demo)`));
    setTimeout(() => {
      if (state.route.name === "connect" && state.connect.success) {
        location.hash = "#/dashboard";
      }
    }, 1300);
  }, 850);
}

function closeModal() {
  state.modal = null;
  renderOverlay();
}

document.addEventListener("click", (event) => {
  const actionEl = event.target.closest("[data-action]");
  const action = actionEl ? actionEl.dataset.action : null;

  if (!action && state.popover) {
    const insidePopover = event.target.closest(".popover-wrap");
    if (!insidePopover) {
      state.popover = null;
      render();
      return;
    }
  }

  if (!action) return;

  if (action !== "modal-backdrop") {
    // allow link navigation inside popovers
  }

  switch (action) {
    case "set-view":
      state.view = actionEl.dataset.view;
      render();
      break;
    case "toggle-popover": {
      const which = actionEl.dataset.popover;
      state.popover = state.popover === which ? null : which;
      if (state.popover === "search") state._focusSearch = true;
      render();
      break;
    }
    case "close-popover":
      state.popover = null;
      break;
    case "clear-query":
      state.query = "";
      render();
      break;
    case "refresh-all": {
      if (state.refreshing) break;
      state.refreshing = true;
      render();
      setTimeout(() => {
        state.accounts.forEach((acc) => {
          acc.observedAt = Date.now();
        });
        state.refreshing = false;
        render();
        showToast(t("已刷新全部账户（演示）", "All accounts refreshed (demo)"));
      }, 900);
      break;
    }
    case "refresh-account": {
      const id = actionEl.dataset.id;
      if (state.refreshingAccount) break;
      state.refreshingAccount = id;
      render();
      setTimeout(() => {
        const acc = state.accounts.find((a) => a.id === id);
        if (acc) acc.observedAt = Date.now();
        state.refreshingAccount = null;
        render();
        showToast(t("账户快照已更新（演示）", "Account snapshot updated (demo)"));
      }, 850);
      break;
    }
    case "set-interval":
      state.settings.refreshInterval = Number(actionEl.dataset.value);
      render();
      showToast(t(`刷新周期改为 ${refreshIntervalLabel(state.settings.refreshInterval)}（演示）`, `Refresh interval set to ${refreshIntervalLabel(state.settings.refreshInterval)} (demo)`));
      break;
    case "set-theme-pref":
      state.themePref = actionEl.dataset.value;
      applyTheme();
      render();
      break;
    case "toggle-theme":
      state.themePref = state.theme === "dark" ? "light" : "dark";
      applyTheme();
      render();
      break;
    case "toggle-lang":
      state.lang = state.lang === "zh" ? "en" : "zh";
      render();
      break;
    case "reset-demo":
      resetDemoData();
      state.modal = null;
      state.popover = null;
      state.statesRetried = false;
      if (location.hash === "#/dashboard" || location.hash === "") {
        render();
      } else {
        location.hash = "#/dashboard";
      }
      showToast(t("已重置演示数据", "Demo data reset"));
      break;
    case "select-provider":
      state.connect.provider = actionEl.dataset.provider;
      state.connect.error = null;
      state.connect.success = false;
      state.connect.loading = false;
      render();
      break;
    case "toggle-key":
      captureConnectInputs();
      state.connect.showKey = !state.connect.showKey;
      render();
      break;
    case "connect-demo-error":
      captureConnectInputs();
      state.connect.error = "auth_required";
      state.connect.success = false;
      state.connect.loading = false;
      render();
      break;
    case "toggle-setting": {
      const key = actionEl.dataset.key;
      state.settings[key] = !state.settings[key];
      render();
      break;
    }
    case "toggle-enable": {
      const acc = state.accounts.find((a) => a.id === actionEl.dataset.id);
      if (!acc) break;
      acc.enabled = acc.enabled === false;
      render();
      showToast(
        acc.enabled
          ? t(`${acc.providerName} 已启用`, `${acc.providerName} enabled`)
          : t(`${acc.providerName} 已停用自动刷新`, `${acc.providerName} disabled for scheduled refresh`),
      );
      break;
    }
    case "detail-window":
      state.detailWindow[actionEl.dataset.acc] = actionEl.dataset.window;
      render();
      break;
    case "open-rename": {
      const acc = state.accounts.find((a) => a.id === actionEl.dataset.id);
      if (!acc) break;
      state.modal = { type: "rename", id: acc.id, value: L(acc.alias), error: "" };
      renderOverlay();
      break;
    }
    case "open-remove":
      state.modal = { type: "remove", id: actionEl.dataset.id };
      renderOverlay();
      break;
    case "modal-cancel":
      closeModal();
      break;
    case "modal-backdrop":
      if (event.target === actionEl) closeModal();
      break;
    case "modal-confirm-remove": {
      const id = actionEl.dataset.id;
      const acc = state.accounts.find((a) => a.id === id);
      state.accounts = state.accounts.filter((a) => a.id !== id);
      state.modal = null;
      renderOverlay();
      if (state.route.name === "detail" && state.route.param === id) {
        location.hash = "#/dashboard";
      } else {
        render();
      }
      if (acc) {
        showToast(t(`已移除 ${acc.providerName} · ${L(acc.alias)}（演示）`, `Removed ${acc.providerName} · ${L(acc.alias)} (demo)`));
      }
      break;
    }
    case "modal-confirm-rename": {
      const id = actionEl.dataset.id;
      const input = document.getElementById("rename-input");
      const value = input ? input.value.trim() : "";
      const acc = state.accounts.find((a) => a.id === id);
      if (!acc) {
        closeModal();
        break;
      }
      if (!value || value.length > 100) {
        state.modal = { type: "rename", id, value, error: t("别名需为 1–100 个字符。", "Alias must be 1–100 characters.") };
        renderOverlay();
        const errInput = document.getElementById("rename-input");
        if (errInput) errInput.focus();
        break;
      }
      acc.alias = value;
      closeModal();
      render();
      showToast(t("账户已重命名（演示）", "Account renamed (demo)"));
      break;
    }
    case "tray-expand": {
      const id = actionEl.dataset.id;
      state.tray.expanded[id] = !state.tray.expanded[id];
      render();
      break;
    }
    case "tray-pin":
      state.tray.pinned = !state.tray.pinned;
      render();
      showToast(state.tray.pinned ? t("面板已固定（演示）", "Panel pinned (demo)") : t("面板已取消固定（演示）", "Panel unpinned (demo)"));
      break;
    case "settings-section":
      state.settingsSection = actionEl.dataset.section;
      render();
      break;
    case "open-settings-notifications":
      state.settingsSection = "notifications";
      break;
    case "load-demo":
      state.accounts = initialAccounts();
      state.sort = "default";
      state.view = "remaining";
      state.query = "";
      render();
      showToast(t("已加载离线 Demo 数据", "Offline demo data loaded"));
      break;
    case "copy-diagnostics":
      showToast(t("已生成并复制脱敏诊断（演示）", "Redacted diagnostics generated and copied (demo)"));
      break;
    case "clear-cache":
      showToast(t("原型占位：未实际清除本机快照", "Prototype placeholder: local snapshots were not cleared"));
      break;
    case "copy-path":
      showToast(t("已复制数据库路径（演示）", "Database path copied (demo)"));
      break;
    case "state-retry":
      state.statesRetried = true;
      render();
      showToast(t("刷新成功，已恢复最新快照（演示）", "Refresh succeeded; latest snapshot restored (demo)"));
      break;
    case "show-local-note":
      showToast(t("本地优先 · 数据仅存本机 · 当前为虚构演示数据", "Local-first · data stays on device · fictional demo data"));
      break;
    default:
      break;
  }
});

document.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id === "sort-select" || target.id === "tray-sort") {
    state.sort = target.value;
    render();
  } else if (target.id === "setting-language") {
    state.lang = target.value;
    render();
  } else if (target.id === "threshold-range") {
    state.settings.lowThreshold = Number(target.value);
    render();
    showToast(t(`预警阈值已设为 ${state.settings.lowThreshold}%（演示）`, `Alert threshold set to ${state.settings.lowThreshold}% (demo)`));
  }
});

document.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id === "search-input") {
    state.query = target.value;
    renderAccountGrid();
  } else if (target.id === "threshold-range") {
    state.settings.lowThreshold = Number(target.value);
    const label = document.getElementById("threshold-value");
    if (label) label.textContent = `${state.settings.lowThreshold}%`;
  } else if (target.id === "connect-alias") {
    state.connect.alias = target.value;
  } else if (target.id === "connect-api-key") {
    state.connect.key = target.value;
  } else if (target.id === "rename-input" && state.modal && state.modal.type === "rename") {
    state.modal.value = target.value;
  }
});

document.addEventListener("submit", (event) => {
  if (event.target && event.target.id === "connect-form") {
    event.preventDefault();
    submitConnectForm();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target instanceof HTMLElement && event.target.id === "rename-input") {
    event.preventDefault();
    const confirm = document.querySelector('[data-action="modal-confirm-rename"]');
    if (confirm) confirm.click();
    return;
  }
  if (event.key !== "Escape") return;
  if (state.modal) {
    closeModal();
    return;
  }
  if (state.popover) {
    state.popover = null;
    render();
  }
});

window.addEventListener("hashchange", handleRouteChange);

(function init() {
  state.route = parseRoute();
  state.statesRetried = false;
  if (state.route.name === "connect" && (state.route.param === "deepseek" || state.route.param === "openrouter")) {
    state.connect.provider = state.route.param;
  }
  applyTheme();
  render();
})();
