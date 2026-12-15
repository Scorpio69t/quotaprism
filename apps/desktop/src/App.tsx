import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  CircleHelp,
  LayoutDashboard,
  Pin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  AccountSnapshot,
  Balance,
  Overview,
  QuotaWindow,
  RefreshStatus,
} from "./generated/types";
import { ConnectProvider } from "./ConnectProvider";
import type { ConnectProviderId } from "./ConnectProvider";
import { ipc } from "./ipc";

const panel = new URLSearchParams(window.location.search).has("panel");

type QuotaView = "remaining" | "used";
type AccountSort = "default" | "lowest";
type Language = "en" | "zh";
type ThemePreference = "system" | "light" | "dark";

type Copy = {
  remaining: string;
  used: string;
  remainingUnavailable: string;
  usedUnavailable: string;
  lowRemaining: string;
  nextRecovery: string;
  resets: string;
  balance: string;
  source: string;
  simulatedDemo: string;
  rolling: string;
  fixedPeriod: string;
  periodUnavailable: string;
  simulatedData: string;
  updated: string;
  emptyTitle: string;
  emptyDescription: string;
  reloadDemo: string;
};

const copy: Record<Language, Copy> = {
  en: {
    remaining: "Remaining",
    used: "Used",
    remainingUnavailable: "Remaining amount unavailable",
    usedUnavailable: "Used amount unavailable",
    lowRemaining: "Low remaining",
    nextRecovery: "Next recovery",
    resets: "Resets",
    balance: "Balance",
    source: "Source",
    simulatedDemo: "Simulated demo",
    rolling: "Rolling",
    fixedPeriod: "Fixed period",
    periodUnavailable: "Period unavailable",
    simulatedData: "Simulated data",
    updated: "Updated",
    emptyTitle: "No accounts to show",
    emptyDescription: "Reload accounts or connect a provider account.",
    reloadDemo: "Reload accounts",
  },
  zh: {
    remaining: "剩余",
    used: "已用",
    remainingUnavailable: "剩余数量不可用",
    usedUnavailable: "已用数量不可用",
    lowRemaining: "剩余偏低",
    nextRecovery: "下次恢复",
    resets: "重置",
    balance: "余额",
    source: "来源",
    simulatedDemo: "模拟演示",
    rolling: "滚动周期",
    fixedPeriod: "固定周期",
    periodUnavailable: "周期不可用",
    simulatedData: "模拟数据",
    updated: "更新于",
    emptyTitle: "没有可显示的账户",
    emptyDescription: "重新加载账户，或连接供应商账户。",
    reloadDemo: "重新加载账户",
  },
};

function message(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  )
    return error.message;
  return String(error);
}

function localTime(value: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

/**
 * Vendor mark class for a provider, keyed by provider name (the DTO has no
 * provider id on AccountSnapshot). Unknown providers return "" and fall back to
 * the neutral .provider-mark plate — never derive classes from account ids:
 * real ids are account-{uuid} and would only match by accident.
 */
function markClass(providerName: string): string {
  const name = providerName.toLowerCase();
  if (name.includes("atlas")) return "mark-atlas";
  if (name.includes("nova")) return "mark-nova";
  if (name.includes("orbit")) return "mark-orbit";
  if (name.includes("deepseek")) return "mark-deepseek";
  if (name.includes("openrouter")) return "mark-openrouter";
  return "";
}

function quotaLabel(quota: QuotaWindow, language: Language): string {
  if (language === "en") return quota.label;
  const labels: Record<string, string> = {
    "usage-total": "总用量",
    "usage-daily": "今日用量（UTC）",
    "usage-weekly": "本周用量（UTC）",
    "usage-monthly": "本月用量（UTC）",
    "free-model-daily": "免费模型等级额度 · 每日（UTC）",
  };
  if (quota.windowId === "key-limit") {
    if (quota.label.endsWith("· daily")) return "密钥积分上限 · 每日";
    if (quota.label.endsWith("· weekly")) return "密钥积分上限 · 每周";
    if (quota.label.endsWith("· monthly")) return "密钥积分上限 · 每月";
    if (quota.label.endsWith("· unlimited")) return "密钥积分上限 · 无限制";
    return "密钥积分上限";
  }
  return labels[quota.windowId] ?? quota.label;
}

function balanceLabel(
  balance: Balance,
  language: Language,
  fallback: string,
): string {
  switch (balance.kind) {
    case "total":
      return language === "zh" ? "可用余额" : "Available balance";
    case "granted":
      return language === "zh" ? "赠送余额" : "Granted balance";
    case "topped_up":
      return language === "zh" ? "充值余额" : "Topped-up balance";
    case null:
      return fallback;
  }
}

function QuotaRow({
  quota,
  view,
  language,
  t,
}: {
  quota: QuotaWindow;
  view: QuotaView;
  language: Language;
  t: Copy;
}) {
  const percent =
    view === "remaining" ? quota.remainingPercent : quota.usedPercent;
  const amount = view === "remaining" ? quota.remaining : quota.used;
  const low = quota.remainingPercent !== null && quota.remainingPercent <= 15;
  const unitFor = (value: string) =>
    quota.unit === "percent"
      ? "%"
      : language === "zh"
        ? { request: "次", token: "Token", credit: "积分" }[quota.unit]
        : `${quota.unit}${value === "1" ? "" : "s"}`;
  const formatAmount = (value: string) => {
    const unit = unitFor(value);
    return `${value}${unit === "%" ? "%" : ` ${unit}`}`;
  };
  const unit = unitFor(amount ?? "");
  const amountLabel =
    amount !== null
      ? language === "zh"
        ? `${view === "used" ? t.used : t.remaining} ${amount}${quota.limit !== null ? ` / ${quota.limit}` : ""}${unit === "%" ? "%" : ` ${unit}`}`
        : `${amount}${quota.limit !== null ? ` / ${quota.limit}` : ""} ${unit} ${view}`
      : percent === null
        ? view === "used"
          ? t.usedUnavailable
          : `${t.remainingUnavailable}${quota.used !== null ? ` · ${t.used}: ${formatAmount(quota.used)}` : ""}`
        : view === "used"
          ? t.used
          : t.remaining;
  return (
    <div className="quota-row">
      <div className="quota-label">
        <span>{quotaLabel(quota, language)}</span>
        <strong className={low ? "warning-text" : ""}>
          {percent === null ? "—" : `${Number(percent.toFixed(1))}%`}
        </strong>
      </div>
      {percent !== null && (
        <div
          className="meter"
          role="progressbar"
          aria-label={`${quotaLabel(quota, language)} ${view === "used" ? t.used : t.remaining}`}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span
            className={low ? "meter-fill low" : "meter-fill"}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
      <div className="quota-meta">
        <span>{amountLabel}</span>
        {low && <span className="low-label">{t.lowRemaining}</span>}
        {quota.nextRecoveryAt && (
          <span>
            {t.nextRecovery} {localTime(quota.nextRecoveryAt, language)}
          </span>
        )}
        {quota.resetAt && (
          <span>
            {t.resets} {localTime(quota.resetAt, language)}
          </span>
        )}
      </div>
      {quota.windowId === "free-model-daily" && (
        <p className="quota-hint">
          {language === "zh"
            ? "这是等级策略，部分账户或请求可能不受此限制。"
            : "Tier policy; some accounts or requests may be exempt."}
        </p>
      )}
    </div>
  );
}

function ProviderCard({
  account,
  view,
  language,
  t,
  onRemoved,
}: {
  account: AccountSnapshot;
  view: QuotaView;
  language: Language;
  t: Copy;
  onRemoved: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const detailsId = `details-${account.accountId}`;
  const isDemo = account.snapshot.source === "demo";
  const remove = async () => {
    setRemoving(true);
    setRemoveError(null);
    try {
      if (!(await ipc.removeAccount(account.accountId))) {
        throw new Error("Account was not removed");
      }
      await onRemoved();
    } catch (reason) {
      const eventError =
        typeof reason === "object" &&
        reason !== null &&
        "code" in reason &&
        reason.code === "event_error";
      setRemoveError(
        eventError
          ? language === "zh"
            ? "账户已删除，但窗口未能更新，请重新加载。"
            : "Account removed, but the window could not update. Reload it."
          : language === "zh"
            ? "无法完整删除账户，请检查系统凭据库后重试。"
            : "Could not fully remove the account. Check your system credential store and retry.",
      );
    } finally {
      setRemoving(false);
    }
  };
  return (
    <article className="provider-card">
      <div className="provider-header">
        <button
          className="provider-toggle"
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={`${expanded ? (language === "zh" ? "隐藏" : "Hide") : language === "zh" ? "显示" : "Show"} ${language === "zh" ? "详情：" : "details for"} ${account.providerName}, ${account.alias}`}
          onClick={() => setExpanded(!expanded)}
        >
          <span
            className={
              markClass(account.providerName)
                ? `provider-mark ${markClass(account.providerName)}`
                : "provider-mark"
            }
            aria-hidden="true"
          >
            {account.providerName.charAt(0)}
          </span>
          <span className="provider-title">
            <strong>{account.providerName}</strong>
            <span>{account.alias}</span>
          </span>
          <ChevronDown
            size={16}
            className={expanded ? "chevron expanded" : "chevron"}
            aria-hidden="true"
          />
        </button>
        <span className="source-tag">
          {isDemo ? "Demo" : language === "zh" ? "实验性" : "Experimental"}
        </span>
      </div>
      {account.snapshot.windows.length > 0 && (
        <div className="quota-list">
          {account.snapshot.windows.map((quota) => (
            <QuotaRow
              key={quota.windowId}
              quota={quota}
              view={view}
              language={language}
              t={t}
            />
          ))}
        </div>
      )}
      {account.snapshot.balances.length > 0 && (
        <div className="balance-list">
          {account.snapshot.balances.map((balance) => (
            <div
              className="balance"
              key={`${balance.currency}-${balance.kind ?? "balance"}`}
            >
              <span>{balanceLabel(balance, language, t.balance)}</span>
              <strong>
                {balance.currency}{" "}
                {balance.amount ??
                  (language === "zh" ? "未报告" : "Not reported")}
              </strong>
            </div>
          ))}
        </div>
      )}
      {account.snapshot.balanceSufficient !== null && (
        <p
          className={
            account.snapshot.balanceSufficient
              ? "balance-state"
              : "balance-state insufficient"
          }
        >
          {account.snapshot.balanceSufficient
            ? language === "zh"
              ? "余额足以调用 API"
              : "Balance sufficient for API calls"
            : language === "zh"
              ? "余额不足以调用 API"
              : "Balance insufficient for API calls"}
          {account.snapshot.balances.length === 0 &&
            (language === "zh" ? " · 未报告余额" : " · No balance reported")}
        </p>
      )}
      <div className="provider-details" id={detailsId} hidden={!expanded}>
        <div>
          <span>{t.source}</span>
          <strong>
            {isDemo
              ? t.simulatedDemo
              : language === "zh"
                ? "官方 API · 实验性"
                : "Official API · experimental"}
          </strong>
        </div>
        {account.snapshot.windows.map((quota) => (
          <div key={quota.windowId}>
            <span>{quotaLabel(quota, language)}</span>
            <strong>
              {quota.period.kind === "rolling"
                ? `${t.rolling} · ${quota.period.seconds}${language === "zh" ? " 秒" : " seconds"}`
                : quota.period.kind === "fixed"
                  ? t.fixedPeriod
                  : t.periodUnavailable}
            </strong>
          </div>
        ))}
      </div>
      {!panel && !isDemo && expanded && (
        <div className="account-removal">
          {confirming ? (
            <div className="removal-confirmation">
              <span>
                {language === "zh"
                  ? "删除此账户及其系统凭据？"
                  : "Remove this account and its system credential?"}
              </span>
              <div>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  disabled={removing}
                >
                  {language === "zh" ? "取消" : "Cancel"}
                </button>
                <button
                  type="button"
                  className="remove-button"
                  onClick={() => void remove()}
                  disabled={removing}
                >
                  {removing
                    ? language === "zh"
                      ? "正在删除…"
                      : "Removing…"
                    : language === "zh"
                      ? "确认删除"
                      : "Confirm removal"}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="remove-button"
              onClick={() => setConfirming(true)}
            >
              {language === "zh" ? "删除账户" : "Remove account"}
            </button>
          )}
          {removeError && (
            <p className="connect-error" role="alert">
              {removeError}
            </p>
          )}
        </div>
      )}
      <div className="card-footer">
        <span>
          <span className={isDemo ? "status-dot" : "neutral-dot"} />{" "}
          {isDemo
            ? t.simulatedData
            : language === "zh"
              ? "已保存 · 官方 API"
              : "Saved data · official API"}
        </span>
        <span>
          {t.updated} {localTime(account.snapshot.observedAt, language)}
        </span>
      </div>
    </article>
  );
}

export function App() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showConnect, setShowConnect] = useState<ConnectProviderId | null>(
    null,
  );
  const deepSeekTrigger = useRef<HTMLButtonElement>(null);
  const openRouterTrigger = useRef<HTMLButtonElement>(null);
  const [quotaView, setQuotaView] = useState<QuotaView>("remaining");
  const [accountSort, setAccountSort] = useState<AccountSort>("default");
  const [language, setLanguage] = useState<Language>("en");
  const [theme, setTheme] = useState<ThemePreference>("system");
  const [refreshStatus, setRefreshStatus] = useState<RefreshStatus | null>(
    null,
  );
  const t = copy[language];

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: light)");
    const applyTheme = () => {
      const resolved =
        theme === "system" ? (media?.matches ? "light" : "dark") : theme;
      document.documentElement.dataset.theme = resolved;
    };
    applyTheme();
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
    media?.addEventListener?.("change", applyTheme);
    return () => media?.removeEventListener?.("change", applyTheme);
  }, [language, theme]);

  const load = useCallback(async () => {
    try {
      const data = await ipc.getOverview();
      setOverview(data);
      setError(null);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;
    ipc
      .onRefresh(() => {
        void load();
      })
      .then((dispose) => {
        if (active) {
          unlisten = dispose;
          void load();
        } else dispose();
      })
      .catch((reason: unknown) => {
        setError(message(reason));
        setLoading(false);
      });
    return () => {
      active = false;
      unlisten?.();
    };
  }, [load]);

  useEffect(() => {
    let active = true;
    let disposeStatus: (() => void) | undefined;
    let disposeAccounts: (() => void) | undefined;
    Promise.all([
      ipc.getRefreshStatus(),
      ipc.onRefreshStatus((event) => {
        if (active)
          setRefreshStatus((current) =>
            current && current.revision > event.payload.revision
              ? current
              : event.payload,
          );
      }),
      ipc.onAccountsChanged(() => {
        if (active) void load();
      }),
    ])
      .then(([status, statusDispose, accountsDispose]) => {
        if (active) {
          setRefreshStatus((current) =>
            current && current.revision > status.revision ? current : status,
          );
          disposeStatus = statusDispose;
          disposeAccounts = accountsDispose;
        } else {
          statusDispose();
          accountsDispose();
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(message(reason));
      });
    return () => {
      active = false;
      disposeStatus?.();
      disposeAccounts?.();
    };
  }, [load]);

  useEffect(() => {
    if (!panel) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape")
        void ipc
          .hidePanel()
          .catch((reason: unknown) => setError(message(reason)));
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const action = async (operation: () => Promise<void>) => {
    try {
      await operation();
    } catch (reason) {
      setError(message(reason));
    }
  };
  const lowCount = overview
    ? overview.accounts.filter((account) =>
        account.snapshot.windows.some(
          (item) =>
            item.remainingPercent !== null && item.remainingPercent <= 15,
        ),
      ).length
    : null;
  const hasDemo =
    overview?.accounts.some((account) => account.snapshot.source === "demo") ??
    false;
  const hasReal =
    overview?.accounts.some((account) => account.snapshot.source !== "demo") ??
    false;
  const hasPercentage =
    overview?.accounts.some((account) =>
      account.snapshot.windows.some((item) => item.remainingPercent !== null),
    ) ?? false;
  const hasUnknownPercentage =
    overview?.accounts.some(
      (account) =>
        account.snapshot.windows.length === 0 ||
        account.snapshot.windows.some((item) => item.remainingPercent === null),
    ) ?? false;
  const accounts = overview?.accounts.map((account, index) => {
    const known = account.snapshot.windows
      .map((quota) => quota.remainingPercent)
      .filter(
        (percent): percent is number =>
          percent !== null &&
          Number.isFinite(percent) &&
          percent >= 0 &&
          percent <= 100,
      );
    return { account, index, lowest: known.length ? Math.min(...known) : null };
  });
  if (accountSort === "lowest") {
    accounts?.sort((a, b) => {
      if (a.lowest === null) return b.lowest === null ? a.index - b.index : 1;
      if (b.lowest === null) return -1;
      return a.lowest - b.lowest || a.index - b.index;
    });
  }
  return (
    <div className={panel ? "app panel" : "app dashboard"}>
      {!panel && (
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-icon">◇</div>
            <div>
              <strong>QuotaPrism</strong>
              <small>MONITOR</small>
            </div>
          </div>
          <div className="nav-caption">WORKSPACE</div>
          <div className="nav-active">
            <LayoutDashboard size={17} />{" "}
            {language === "zh" ? "总览" : "Overview"}
          </div>
          <div className="sidebar-bottom">
            <ShieldCheck size={17} />
            <div>
              <strong>
                {language === "zh" ? "本地优先" : "Private by design"}
              </strong>
              <span>
                {language === "zh"
                  ? "数据保存在本机。"
                  : "Data is stored locally."}
              </span>
            </div>
          </div>
        </aside>
      )}
      <main className="content">
        <header className="topbar">
          {panel ? (
            <div className="compact-brand">
              <span className="brand-icon">◇</span>
              <strong>QuotaPrism</strong>
            </div>
          ) : (
            <div className="breadcrumb">
              {language === "zh" ? "工作区" : "Workspace"} <span>/</span>{" "}
              <strong>{language === "zh" ? "总览" : "Overview"}</strong>
            </div>
          )}
          <div className="top-actions">
            <label className="appearance-control">
              <span className="sr-only">
                {language === "zh" ? "语言" : "Language"}
              </span>
              <select
                aria-label={language === "zh" ? "语言" : "Language"}
                value={language}
                onChange={(event) =>
                  setLanguage(event.target.value === "zh" ? "zh" : "en")
                }
              >
                <option value="en">English</option>
                <option value="zh">中文</option>
              </select>
            </label>
            <label className="appearance-control">
              <span className="sr-only">
                {language === "zh" ? "主题" : "Theme"}
              </span>
              <select
                aria-label={language === "zh" ? "主题" : "Theme"}
                value={theme}
                onChange={(event) =>
                  setTheme(
                    event.target.value === "light"
                      ? "light"
                      : event.target.value === "dark"
                        ? "dark"
                        : "system",
                  )
                }
              >
                <option value="system">
                  {language === "zh" ? "跟随系统" : "System"}
                </option>
                <option value="light">
                  {language === "zh" ? "浅色" : "Light"}
                </option>
                <option value="dark">
                  {language === "zh" ? "深色" : "Dark"}
                </option>
              </select>
            </label>
            {hasDemo && (
              <span className="demo-pill">
                <Sparkles size={12} />{" "}
                {hasReal
                  ? language === "zh"
                    ? "包含演示"
                    : "INCLUDES DEMO"
                  : language === "zh"
                    ? "演示模式"
                    : "DEMO MODE"}
              </span>
            )}
            {panel && (
              <button
                className={`icon-button ${pinned ? "selected" : ""}`}
                title={
                  pinned
                    ? language === "zh"
                      ? "取消固定面板"
                      : "Unpin panel"
                    : language === "zh"
                      ? "固定面板"
                      : "Pin panel"
                }
                aria-label={
                  pinned
                    ? language === "zh"
                      ? "取消固定面板"
                      : "Unpin panel"
                    : language === "zh"
                      ? "固定面板"
                      : "Pin panel"
                }
                aria-pressed={pinned}
                onClick={() =>
                  void action(async () => {
                    await ipc.setPanelPinned(!pinned);
                    setPinned(!pinned);
                  })
                }
              >
                <Pin size={16} />
              </button>
            )}
            <button
              className="icon-button"
              title={
                hasReal
                  ? language === "zh"
                    ? "刷新账户"
                    : "Refresh accounts"
                  : language === "zh"
                    ? "刷新演示数据"
                    : "Refresh demo"
              }
              aria-label={
                hasReal
                  ? language === "zh"
                    ? "刷新账户"
                    : "Refresh accounts"
                  : language === "zh"
                    ? "刷新演示数据"
                    : "Refresh demo"
              }
              disabled={refreshStatus?.inFlight}
              onClick={() => void action(ipc.refresh)}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </header>
        <div className="content-scroll">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span className="status-dot" />{" "}
                {language === "zh" ? "本地总览" : "LOCAL OVERVIEW"}
              </div>
              <h1>
                {panel
                  ? language === "zh"
                    ? "你的额度"
                    : "Your quotas"
                  : language === "zh"
                    ? "更清晰地查看额度。"
                    : "A clearer view of your quotas."}
              </h1>
              <p>
                {panel
                  ? language === "zh"
                    ? "一目了然的使用情况。"
                    : "Your usage, at a glance."
                  : language === "zh"
                    ? "让下一个创意多一点把握。"
                    : "A little more clarity for your next big idea."}
              </p>
            </div>
            {!panel && (
              <div className="heading-art" aria-hidden="true">
                ◇
              </div>
            )}
          </div>
          {hasDemo && (
            <div className="demo-notice">
              <Sparkles size={16} />
              <span>
                {hasReal ? (
                  <>
                    <strong>
                      {language === "zh"
                        ? "包含演示数据。"
                        : "Includes demo data."}
                    </strong>{" "}
                    {language === "zh"
                      ? "Demo 账户为模拟数据；已连接账户来自官方 API。"
                      : "Demo accounts are simulated; connected accounts use the official API."}
                  </>
                ) : panel ? (
                  <>
                    <strong>
                      {language === "zh" ? "演示数据。" : "Demo data."}
                    </strong>{" "}
                    {language === "zh"
                      ? "所有账户和值均为模拟数据。"
                      : "All accounts and values are simulated."}
                  </>
                ) : (
                  <>
                    <strong>
                      {language === "zh"
                        ? "你正在查看演示数据。"
                        : "You're exploring with demo data."}
                    </strong>{" "}
                    {language === "zh"
                      ? "这些账户和值均为模拟数据。"
                      : "These accounts and values are simulated."}
                  </>
                )}
              </span>
            </div>
          )}
          {refreshStatus?.stale && refreshStatus.error && (
            <div className="error-notice stale-notice" role="status">
              <CircleHelp size={17} />
              <span>
                {language === "zh"
                  ? "正在显示上次成功的数据。"
                  : "Showing the last successful data."}{" "}
                {refreshStatus.error.message}
              </span>
              <button
                type="button"
                disabled={refreshStatus.inFlight}
                onClick={() => void action(ipc.refresh)}
              >
                {language === "zh" ? "重试刷新" : "Retry refresh"}
              </button>
            </div>
          )}
          <div className="section-heading">
            <div>
              <h2>
                {language === "zh" ? "账户" : "Accounts"}{" "}
                <span>{overview?.accounts.length ?? "—"}</span>
              </h2>
              <p>
                {language === "zh"
                  ? "把所有限制集中在一处"
                  : "All your limits, in one place"}
              </p>
            </div>
            <div className="section-status" role="status" aria-live="polite">
              <span
                className={
                  refreshStatus?.inFlight ||
                  lowCount === null ||
                  !hasPercentage ||
                  (lowCount === 0 && hasUnknownPercentage)
                    ? "neutral-dot"
                    : lowCount > 0
                      ? "warning-dot"
                      : "status-dot"
                }
              />{" "}
              {refreshStatus?.inFlight
                ? language === "zh"
                  ? "正在刷新账户…"
                  : "Refreshing accounts…"
                : lowCount === null
                  ? language === "zh"
                    ? "等待数据"
                    : "Awaiting data"
                  : !hasPercentage
                    ? language === "zh"
                      ? "未报告百分比"
                      : "No percentage reported"
                    : lowCount > 0
                      ? language === "zh"
                        ? `${lowCount} 项需要关注`
                        : `${lowCount} needs attention`
                      : hasUnknownPercentage
                        ? language === "zh"
                          ? "部分百分比不可用"
                          : "Some percentages unavailable"
                        : language === "zh"
                          ? "未报告低额度"
                          : "No low limits reported"}
            </div>
          </div>
          {!panel &&
            (showConnect ? (
              <ConnectProvider
                provider={showConnect}
                language={language}
                onClose={() => {
                  const trigger =
                    showConnect === "deepseek"
                      ? deepSeekTrigger
                      : openRouterTrigger;
                  setShowConnect(null);
                  requestAnimationFrame(() => trigger.current?.focus());
                }}
                onConnected={load}
              />
            ) : (
              <div className="connect-triggers">
                <button
                  ref={deepSeekTrigger}
                  type="button"
                  className="connect-trigger"
                  onClick={() => setShowConnect("deepseek")}
                >
                  {language === "zh" ? "连接 DeepSeek" : "Connect DeepSeek"}
                </button>
                <button
                  ref={openRouterTrigger}
                  type="button"
                  className="connect-trigger"
                  onClick={() => setShowConnect("openrouter")}
                >
                  {language === "zh" ? "连接 OpenRouter" : "Connect OpenRouter"}
                </button>
              </div>
            ))}
          {error && error !== refreshStatus?.error?.message && (
            <div className="error-notice" role="alert">
              <CircleHelp size={17} />
              <span>
                {overview
                  ? language === "zh"
                    ? "正在显示之前的数据。"
                    : "Showing previous data. "
                  : ""}
                {language === "zh"
                  ? "无法更新账户："
                  : "Could not update accounts: "}
                {error}
              </span>
              <button
                onClick={() =>
                  void (refreshStatus?.stale ? action(ipc.refresh) : load())
                }
              >
                {language === "zh" ? "重试" : "Try again"}
              </button>
            </div>
          )}
          {loading && !overview && (
            <p className="loading" role="status">
              {language === "zh" ? "正在加载账户…" : "Loading accounts…"}
            </p>
          )}
          {overview && overview.accounts.length === 0 && !loading && !error && (
            <div className="empty-state" role="status">
              <div className="empty-state-mark" aria-hidden="true">
                ◇
              </div>
              <strong>{t.emptyTitle}</strong>
              <p>{t.emptyDescription}</p>
              <button
                className="empty-state-action"
                onClick={() => void load()}
              >
                <RefreshCw size={14} />
                {t.reloadDemo}
              </button>
            </div>
          )}
          {overview && overview.accounts.length > 0 && (
            <div className="quota-controls">
              <fieldset className="quota-view">
                <legend className="sr-only">
                  {language === "zh" ? "额度视图" : "Quota view"}
                </legend>
                {(["remaining", "used"] as const).map((view) => (
                  <label key={view}>
                    <input
                      type="radio"
                      name="quota-view"
                      value={view}
                      checked={quotaView === view}
                      onChange={() => setQuotaView(view)}
                    />
                    <span>{view === "remaining" ? t.remaining : t.used}</span>
                  </label>
                ))}
              </fieldset>
              <label className="sort-control">
                <span className="sr-only">
                  {language === "zh" ? "账户排序" : "Sort accounts"}
                </span>
                <select
                  aria-label={language === "zh" ? "账户排序" : "Sort accounts"}
                  value={accountSort}
                  onChange={(event) => {
                    if (
                      event.target.value === "default" ||
                      event.target.value === "lowest"
                    ) {
                      setAccountSort(event.target.value);
                    } else {
                      setError(
                        language === "zh"
                          ? "不支持的排序选项"
                          : "Unsupported sort option",
                      );
                    }
                  }}
                >
                  <option value="default">
                    {language === "zh" ? "默认顺序" : "Default order"}
                  </option>
                  <option value="lowest">
                    {language === "zh" ? "最低剩余" : "Lowest remaining"}
                  </option>
                </select>
              </label>
            </div>
          )}
          {accounts && (
            <div className="cards">
              {accounts.map(({ account }) => (
                <ProviderCard
                  key={account.accountId}
                  account={account}
                  view={quotaView}
                  language={language}
                  t={t}
                  onRemoved={load}
                />
              ))}
            </div>
          )}
          {!panel && (
            <div className="footnote">
              <ShieldCheck size={15} />{" "}
              {hasReal
                ? language === "zh"
                  ? "已连接账户仅向官方 API 请求数据。"
                  : "Connected accounts request data from the official API only."
                : language === "zh"
                  ? "此演示无需凭据或网络连接。"
                  : "No credentials or network connection needed for this demo."}{" "}
              <span>
                {language === "zh"
                  ? "为安心使用而设计。"
                  : "Built for a little peace of mind."}
              </span>
            </div>
          )}
        </div>
        {panel && (
          <footer className="panel-footer">
            <span>
              <span className="status-dot" />{" "}
              {hasReal
                ? language === "zh"
                  ? "已保存的账户"
                  : "Saved accounts"
                : language === "zh"
                  ? "离线演示"
                  : "Offline demo"}
            </span>
            <button
              className="open-button"
              onClick={() => void action(ipc.showDashboard)}
            >
              {language === "zh" ? "打开仪表盘" : "Open dashboard"}{" "}
              <ArrowUpRight size={15} />
            </button>
          </footer>
        )}
      </main>
      {!panel && (
        <div className="corner-detail" aria-hidden="true">
          <ArrowDownRight size={14} />{" "}
          {language === "zh" ? "你的空间，你的数据" : "YOUR SPACE, YOUR DATA"}
        </div>
      )}
    </div>
  );
}
