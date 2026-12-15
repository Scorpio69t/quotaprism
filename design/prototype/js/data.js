/* QuotaPrism prototype · state, mock data, i18n helpers */

function b(zh, en) {
  return { zh, en };
}

const now0 = Date.now();

const state = {
  lang: "zh",
  theme: "dark",
  themePref: "dark",
  view: "remaining",
  sort: "default",
  query: "",
  accounts: null,
  settings: {
    refreshInterval: 300,
    launchAtStartup: false,
    lowThreshold: 15,
    notify: true,
    quiet: false,
  },
  connect: {
    provider: null,
    alias: "",
    key: "",
    showKey: false,
    loading: false,
    error: null,
    success: false,
  },
  tray: {
    pinned: false,
    expanded: {},
  },
  settingsSection: "general",
  detailWindow: {},
  popover: null,
  refreshing: false,
  refreshingAccount: null,
  modal: null,
  clean: new URLSearchParams(location.search).has("clean"),
  route: { name: "dashboard", param: null },
};

function initialAccounts() {
  return [
    {
      id: "atlas",
      providerName: "Atlas Code",
      alias: b("Workspace", "Workspace"),
      mark: "atlas",
      markLetter: "A",
      providerId: "demo",
      source: "demo",
      evidence: "demo",
      observedAt: now0 - 2 * 60000,
      windows: [
        {
          id: "rolling",
          label: b("5 小时窗口", "5-hour window"),
          short: b("5h", "5h"),
          unit: b("次", "requests"),
          unitShort: b("次", "req"),
          used: "32",
          remaining: "68",
          limit: "100",
          usedPct: 32,
          remainingPct: 68,
          period: b("滚动", "Rolling"),
          nextRecoveryMin: 78,
        },
        {
          id: "weekly",
          label: b("每周窗口", "Weekly window"),
          short: b("每周", "Weekly"),
          unit: b("%", "%"),
          unitShort: b("%", "%"),
          used: null,
          remaining: null,
          limit: null,
          usedPct: null,
          remainingPct: 45,
          period: b("固定周期", "Fixed period"),
          resetDays: 3,
        },
      ],
      balances: [],
      balanceSufficient: null,
    },
    {
      id: "nova",
      providerName: "Nova Studio",
      alias: b("Personal", "Personal"),
      mark: "nova",
      markLetter: "N",
      providerId: "demo",
      source: "demo",
      evidence: "demo",
      observedAt: now0 - 5 * 60000,
      windows: [
        {
          id: "credits",
          label: b("月度积分", "Monthly credits"),
          short: b("月度", "Monthly"),
          unit: b("积分", "credits"),
          unitShort: b("积分", "cr"),
          used: "88",
          remaining: "12",
          limit: "100",
          usedPct: 88,
          remainingPct: 12,
          period: b("固定周期", "Fixed period"),
        },
      ],
      balances: [],
      balanceSufficient: null,
    },
    {
      id: "orbit",
      providerName: "Orbit API",
      alias: b("Development", "Development"),
      mark: "orbit",
      markLetter: "O",
      providerId: "demo",
      source: "demo",
      evidence: "demo",
      observedAt: now0 - 9 * 60000,
      windows: [
        {
          id: "tokens",
          label: b("Token 额度", "Token allowance"),
          short: b("Token", "Token"),
          unit: b("Token", "tokens"),
          unitShort: b("Token", "tok"),
          used: null,
          remaining: null,
          limit: null,
          usedPct: null,
          remainingPct: null,
          period: b("周期未提供", "Period unavailable"),
        },
      ],
      balances: [{ amount: "24.50", currency: "USD", kind: null }],
      balanceSufficient: null,
    },
    {
      id: "deepseek",
      providerName: "DeepSeek",
      alias: b("个人 API", "Personal API"),
      mark: "deepseek",
      markLetter: "D",
      providerId: "deepseek",
      source: "official",
      evidence: "experimental",
      observedAt: now0 - 1 * 60000,
      windows: [],
      balances: [
        { amount: "49.5889", currency: "CNY", kind: "total" },
        { amount: "10.00", currency: "CNY", kind: "granted" },
        { amount: "39.5889", currency: "CNY", kind: "topped_up" },
        { amount: "0.00123456", currency: "USD", kind: "total" },
      ],
      balanceSufficient: true,
    },
  ];
}

state.accounts = initialAccounts();

function L(value) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  return value[state.lang] ?? value.zh;
}

function t(zh, en) {
  return state.lang === "en" ? en : zh;
}

function icon(name, cls = "") {
  return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function brandMark(cls = "brand-mark") {
  return `<svg class="${cls}" viewBox="0 0 40 40" aria-hidden="true">
    <rect x="1.5" y="1.5" width="37" height="37" rx="12" fill="var(--logo-tile, rgba(18,32,52,.72))" stroke="var(--logo-stroke, rgba(170,212,255,.28))" stroke-width="1"/>
    <path d="M20 8.6 31 29.6H9L20 8.6Z" fill="none" stroke="url(#gPrism)" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M20 8.6v21M9 29.6l8.1-9.3M31 29.6l-8.1-9.3" fill="none" stroke="url(#gPrism)" stroke-width="1.1" opacity=".62"/>
    <circle cx="31.4" cy="12.6" r="1.5" fill="#CFEFFF"/>
    <circle cx="34.6" cy="17.2" r="1" fill="#8FD6FF" opacity=".75"/>
  </svg>`;
}

function providerMark(acc, cls = "") {
  return `<div class="provider-mark mark-${acc.mark} ${cls}" aria-hidden="true">${acc.markLetter}</div>`;
}

function minutesAgo(acc) {
  return Math.max(0, Math.round((Date.now() - acc.observedAt) / 60000));
}

function agoLabel(acc) {
  const m = minutesAgo(acc);
  if (m <= 0) return t("刚刚", "just now");
  if (m < 60) return t(`${m} 分钟前`, `${m} min ago`);
  return t(`${Math.floor(m / 60)} 小时前`, `${Math.floor(m / 60)} h ago`);
}

function countdownLabel(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (state.lang === "en") {
    if (h === 0) return `in ${m} min`;
    return m === 0 ? `in ${h} h` : `in ${h} h ${m} m`;
  }
  if (h === 0) return `${m} 分钟后`;
  return m === 0 ? `${h} 小时后` : `${h} 小时 ${m} 分钟后`;
}

function daysLabel(days) {
  return state.lang === "en" ? `in ${days} d` : `${days} 天后`;
}

function currencySymbol(code) {
  if (code === "CNY") return "¥";
  if (code === "USD") return "$";
  return `${code} `;
}

function money(amount, currency) {
  if (amount == null) return "—";
  return `${currencySymbol(currency)}${amount}`;
}

function accountMetrics(acc) {
  const known = acc.windows.filter((w) => w.remainingPct != null);
  const minRemaining = known.length ? Math.min(...known.map((w) => w.remainingPct)) : null;
  const usedKnown = acc.windows.filter((w) => w.usedPct != null);
  const maxUsed = usedKnown.length ? Math.max(...usedKnown.map((w) => w.usedPct)) : null;
  let status = "normal";
  if (minRemaining != null && minRemaining <= state.settings.lowThreshold) {
    status = "low";
  } else if (acc.windows.length > 0 && known.length === 0) {
    status = "unknown";
  } else if (acc.windows.length === 0 && acc.balances.length === 0) {
    status = "unknown";
  } else if (acc.windows.length === 0 && acc.balanceSufficient === false) {
    status = "low";
  }
  return { minRemaining, maxUsed, status, known };
}

function statusLabel(status) {
  if (status === "normal") return t("正常", "Normal");
  if (status === "low") return t("偏低", "Low");
  return t("未知", "Unknown");
}

function sourceLabel(acc) {
  if (acc.source === "demo") return t("模拟数据", "Simulated");
  if (acc.evidence === "experimental") return t("官方 API · 实验性", "Official API · Exp.");
  return t("官方 API", "Official API");
}

function evidenceChip(acc) {
  if (acc.source === "demo") return `<span class="chip chip-demo">${t("Demo", "Demo")}</span>`;
  if (acc.evidence === "experimental") {
    return `<span class="chip chip-amber">${t("实验性", "Experimental")}</span>`;
  }
  return `<span class="chip chip-ice">${t("已验证", "Verified")}</span>`;
}

function sortedAccounts() {
  const q = state.query.trim().toLowerCase();
  let list = state.accounts.filter((acc) => {
    if (!q) return true;
    return (
      acc.providerName.toLowerCase().includes(q) ||
      L(acc.alias).toLowerCase().includes(q) ||
      sourceLabel(acc).toLowerCase().includes(q)
    );
  });
  if (state.sort === "lowest") {
    const rank = (acc) => {
      const m = accountMetrics(acc);
      return m.minRemaining == null ? Number.POSITIVE_INFINITY : m.minRemaining;
    };
    list = list
      .map((acc, idx) => ({ acc, idx }))
      .sort((a, b2) => {
        const ra = rank(a.acc);
        const rb = rank(b2.acc);
        if (ra === rb) return a.idx - b2.idx;
        return ra - rb;
      })
      .map((x) => x.acc);
  }
  return list;
}

function statusSummary() {
  const counts = { normal: 0, low: 0, unknown: 0 };
  state.accounts.forEach((acc) => {
    counts[accountMetrics(acc).status] += 1;
  });
  return counts;
}

function focusWindow() {
  let best = null;
  state.accounts.forEach((acc) => {
    acc.windows.forEach((w) => {
      const val = state.view === "remaining" ? w.remainingPct : w.usedPct;
      if (val == null) return;
      if (!best) {
        best = { acc, w, val };
        return;
      }
      if (state.view === "remaining" ? val < best.val : val > best.val) {
        best = { acc, w, val };
      }
    });
  });
  return best;
}

function windowRowsForHero() {
  const rows = [];
  state.accounts.forEach((acc) => {
    acc.windows.forEach((w) => {
      const val = state.view === "remaining" ? w.remainingPct : w.usedPct;
      rows.push({ acc, w, val });
    });
  });
  if (state.view === "remaining") {
    rows.sort((a, b2) => {
      if (a.val == null && b2.val == null) return 0;
      if (a.val == null) return 1;
      if (b2.val == null) return -1;
      return a.val - b2.val;
    });
  } else {
    rows.sort((a, b2) => {
      if (a.val == null && b2.val == null) return 0;
      if (a.val == null) return 1;
      if (b2.val == null) return -1;
      return b2.val - a.val;
    });
  }
  return rows;
}

function refreshIntervalLabel(sec) {
  if (sec === 60) return t("1 分钟", "1 minute");
  if (sec === 300) return t("5 分钟", "5 minutes");
  if (sec === 900) return t("15 分钟", "15 minutes");
  return t("手动", "Manual");
}

function checkmark() {
  return icon("check");
}

function formatAliasInput(acc) {
  return L(acc.alias);
}

function applyTheme() {
  let theme = state.themePref;
  if (theme === "system") {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  state.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
}

function resetDemoData() {
  state.accounts = initialAccounts();
  state.settings = {
    refreshInterval: 300,
    launchAtStartup: false,
    lowThreshold: 15,
    notify: true,
    quiet: false,
  };
  state.sort = "default";
  state.view = "remaining";
  state.query = "";
  state.tray = { pinned: false, expanded: {} };
  state.connect = {
    provider: null,
    alias: "",
    key: "",
    showKey: false,
    loading: false,
    error: null,
    success: false,
  };
}
