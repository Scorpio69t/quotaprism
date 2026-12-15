import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDownRight,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  AccountSnapshot,
  AccountSummary,
  Overview,
  ProviderSummary,
  RefreshStatus,
} from "./generated/types";
import { ConnectProvider } from "./ConnectProvider";
import type { ConnectProviderId } from "./ConnectProvider";
import { ipc } from "./ipc";
import { localeFor, type Language } from "./i18n";
import {
  accountStatus,
  evidenceStatusFor,
  markClassFor as markClassForId,
  type EvidenceStatus,
  type QuotaView,
} from "./accountStatus";
import { IconRail, type ShellView } from "./components/IconRail";
import { TopBar, type LowAlert } from "./components/TopBar";
import { HeroCard } from "./components/HeroCard";
import { AccountList } from "./components/AccountList";
import { StatusOverviewCard } from "./components/StatusOverviewCard";
import { QuickActionsCard } from "./components/QuickActionsCard";
import { VaultCard } from "./components/VaultCard";
import { Toast, type ToastItem } from "./components/Toast";
import { Banner, bannerToneFor } from "./components/Banner";
import { Skeleton } from "./components/Skeleton";
import { TrayPanel } from "./components/TrayPanel";
import { copy, pick } from "./i18n";

const panel = new URLSearchParams(window.location.search).has("panel");

type AccountSort = "default" | "lowest";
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

const rowCopy: Record<Language, Copy> = {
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

/** Best-effort IPC helper: missing or failing joins fall back instead of breaking the load. */
async function safeInvoke<T>(
  fn: (() => Promise<T>) | undefined,
  fallback: T,
): Promise<T> {
  try {
    return (await fn?.()) ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Search filter for the top-bar search popover: matches provider name, alias
 * and source label. Pure visibility filter — relative order is preserved, so
 * sorting is never affected.
 */
export function filterAccounts(
  accounts: AccountSnapshot[],
  query: string,
  language: Language,
): AccountSnapshot[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return accounts;
  return accounts.filter((account) => {
    const isDemo = account.snapshot.source === "demo";
    const sourceText = isDemo
      ? `demo ${language === "zh" ? "模拟数据 模拟演示 演示" : "simulated data simulated demo"}`
      : `official ${language === "zh" ? "官方 API 实验性" : "official api experimental"}`;
    return `${account.providerName} ${account.alias} ${sourceText}`
      .toLowerCase()
      .includes(needle);
  });
}

/**
 * Low-quota alerts for the notifications popover — one entry per account whose
 * accountStatus() is low (same source as the status pills and the tray/overview
 * counters): window lows describe the worst percentage, balance-only lows
 * (rule ④) surface the insufficient-balance note.
 */
function lowAlertsFor(
  overview: Overview | null,
  language: Language,
): LowAlert[] {
  if (!overview) return [];
  const alerts: LowAlert[] = [];
  for (const account of overview.accounts) {
    if (accountStatus(account) !== "low") continue;
    const lows = account.snapshot.windows.filter(
      (window) =>
        window.remainingPercent !== null && window.remainingPercent <= 15,
    );
    const title = `${account.providerName} · ${account.alias}`;
    if (lows.length === 0) {
      alerts.push({
        accountId: account.accountId,
        title,
        description:
          language === "zh"
            ? "余额不足以调用 API"
            : "Balance insufficient for API calls",
      });
      continue;
    }
    const worst = lows.reduce((min, window) =>
      (window.remainingPercent ?? 101) < (min.remainingPercent ?? 101)
        ? window
        : min,
    );
    const percent = Math.round(worst.remainingPercent ?? 0);
    alerts.push({
      accountId: account.accountId,
      title,
      description:
        language === "zh"
          ? `剩余 ${percent}%，低于 15% 预警阈值。`
          : `${percent}% remaining, below the 15% threshold.`,
    });
  }
  return alerts;
}

type OverviewBodyProps = {
  panel: boolean;
  language: Language;
  t: Copy;
  quotaView: QuotaView;
  setQuotaView: (view: QuotaView) => void;
  accountSort: AccountSort;
  setAccountSort: (sort: AccountSort) => void;
  query: string;
  onClearQuery: () => void;
  evidenceFor: (account: AccountSnapshot) => EvidenceStatus | undefined;
  markClassFor: (account: AccountSnapshot) => string;
  overview: Overview | null;
  accounts: Array<{ account: AccountSnapshot }> | null;
  loading: boolean;
  error: string | null;
  refreshStatus: RefreshStatus | null;
  lowCount: number | null;
  hasDemo: boolean;
  hasReal: boolean;
  hasPercentage: boolean;
  hasUnknownPercentage: boolean;
  onConnect: (provider: ConnectProviderId) => void;
  onRetry: () => void;
  onRetryRefresh: () => void;
  onReload: () => void;
  onRefreshAll: () => void;
  onAddAccount: () => void;
  onOpenTray: () => void;
  onOpenSettings: () => void;
  onToast: (message: string) => void;
  deepSeekTrigger: React.RefObject<HTMLButtonElement | null>;
  openRouterTrigger: React.RefObject<HTMLButtonElement | null>;
};

function ConnectTriggers({
  language,
  onConnect,
  deepSeekTrigger,
  openRouterTrigger,
}: Pick<
  OverviewBodyProps,
  "language" | "onConnect" | "deepSeekTrigger" | "openRouterTrigger"
>) {
  return (
    <div className="connect-triggers">
      <button
        ref={deepSeekTrigger}
        type="button"
        className="connect-trigger"
        onClick={() => onConnect("deepseek")}
      >
        {language === "zh" ? "连接 DeepSeek" : "Connect DeepSeek"}
      </button>
      <button
        ref={openRouterTrigger}
        type="button"
        className="connect-trigger"
        onClick={() => onConnect("openrouter")}
      >
        {language === "zh" ? "连接 OpenRouter" : "Connect OpenRouter"}
      </button>
    </div>
  );
}

function OverviewBody({
  panel,
  language,
  t,
  quotaView,
  setQuotaView,
  accountSort,
  setAccountSort,
  query,
  onClearQuery,
  evidenceFor,
  markClassFor,
  overview,
  accounts,
  loading,
  error,
  refreshStatus,
  lowCount,
  hasDemo,
  hasReal,
  hasPercentage,
  hasUnknownPercentage,
  onConnect,
  onRetry,
  onRetryRefresh,
  onReload,
  onRefreshAll,
  onAddAccount,
  onOpenTray,
  onOpenSettings,
  onToast,
  deepSeekTrigger,
  openRouterTrigger,
}: OverviewBodyProps) {
  const mainContent = (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="status-dot" />{" "}
            {language === "zh" ? "本地总览" : "LOCAL OVERVIEW"}
          </div>
          <h2>
            {panel
              ? language === "zh"
                ? "你的额度"
                : "Your quotas"
              : language === "zh"
                ? "更清晰地查看额度。"
                : "A clearer view of your quotas."}
          </h2>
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
                  {language === "zh" ? "包含演示数据。" : "Includes demo data."}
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
      {refreshStatus?.error && (
        <Banner
          tone={bannerToneFor(refreshStatus.error.code)}
          actionLabel={
            bannerToneFor(refreshStatus.error.code) === "danger"
              ? pick(copy.reconnect, language)
              : pick(copy.retryRefresh, language)
          }
          actionDisabled={refreshStatus.inFlight}
          onAction={
            bannerToneFor(refreshStatus.error.code) === "danger"
              ? onAddAccount
              : onRetryRefresh
          }
        >
          {`${refreshStatus.stale ? `${pick(copy.stalePrefix, language)} ` : ""}${refreshStatus.error.message}`}
        </Banner>
      )}
      {overview && (
        <HeroCard
          overview={overview}
          view={quotaView}
          onViewChange={setQuotaView}
          language={language}
          valueStrings={t}
          onAddAccount={onAddAccount}
          onLoadDemo={onReload}
        />
      )}
      <AccountList
        accounts={accounts ?? []}
        total={overview?.accounts.length ?? "—"}
        query={query}
        onClearQuery={onClearQuery}
        accountSort={accountSort}
        onAccountSortChange={setAccountSort}
        language={language}
        view={quotaView}
        strings={t}
        evidenceFor={evidenceFor}
        markClassFor={markClassFor}
        removable={!panel}
        onRemoved={onReload}
        status={
          <>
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
          </>
        }
      />
      {!panel && (
        <ConnectTriggers
          language={language}
          onConnect={onConnect}
          deepSeekTrigger={deepSeekTrigger}
          openRouterTrigger={openRouterTrigger}
        />
      )}
      {error && error !== refreshStatus?.error?.message && (
        <Banner
          tone="danger"
          actionLabel={pick(copy.tryAgain, language)}
          onAction={onRetry}
        >
          {`${overview ? pick(copy.previousPrefix, language) : ""}${pick(copy.couldNotUpdate, language)}${error}`}
        </Banner>
      )}
      {loading && !overview && <Skeleton language={language} />}
      {overview && overview.accounts.length === 0 && !loading && !error && (
        <div className="empty-state" role="status">
          <div className="empty-state-mark" aria-hidden="true">
            ◇
          </div>
          <strong>{t.emptyTitle}</strong>
          <p>{t.emptyDescription}</p>
          <button className="empty-state-action" onClick={onAddAccount}>
            <Plus size={14} />
            {pick(copy.addAccount, language)}
          </button>
          <button className="empty-state-action" onClick={onReload}>
            <RefreshCw size={14} />
            {t.reloadDemo}
          </button>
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
    </>
  );
  if (panel) return mainContent;
  return (
    <div className="dash-grid">
      <div className="dash-main">{mainContent}</div>
      <aside className="dash-side">
        <StatusOverviewCard
          accounts={overview?.accounts ?? []}
          language={language}
        />
        <QuickActionsCard
          language={language}
          onRefresh={onRefreshAll}
          onAddAccount={onAddAccount}
          onOpenTray={onOpenTray}
          onOpenSettings={onOpenSettings}
        />
        <VaultCard
          accounts={overview?.accounts ?? []}
          language={language}
          onRefresh={onRefreshAll}
          onAddAccount={onAddAccount}
          onOpenSettings={onOpenSettings}
          onToast={onToast}
        />
      </aside>
    </div>
  );
}

export function App() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ShellView>("overview");
  const [settingsSection, setSettingsSection] = useState("general");
  const [query, setQuery] = useState("");
  const [providerIdByAccount, setProviderIdByAccount] = useState<
    Map<string, string>
  >(new Map());
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const toastSeq = useRef(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const locateSeq = useRef(0);
  const [pendingLocate, setPendingLocate] = useState<{
    id: string;
    seq: number;
  } | null>(null);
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
  const t = rowCopy[language];

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: light)");
    const applyTheme = () => {
      const resolved =
        theme === "system" ? (media?.matches ? "light" : "dark") : theme;
      document.documentElement.dataset.theme = resolved;
    };
    applyTheme();
    document.documentElement.lang = localeFor(language);
    media?.addEventListener?.("change", applyTheme);
    return () => media?.removeEventListener?.("change", applyTheme);
  }, [language, theme]);

  const load = useCallback(async () => {
    try {
      // listAccounts joins AccountSummary.providerId onto snapshots (the DTO
      // carries none); listProviders supplies evidence for the source labels.
      // Both are best-effort: a missing/failing join must not lose the overview.
      const [data, summaries, providerList] = await Promise.all([
        ipc.getOverview(),
        safeInvoke(ipc.listAccounts, [] as AccountSummary[]),
        safeInvoke(ipc.listProviders, [] as ProviderSummary[]),
      ]);
      setOverview(data);
      setProviderIdByAccount(
        new Map(
          summaries.map((summary) => [summary.accountId, summary.providerId]),
        ),
      );
      setProviders(providerList);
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
  // Account-level low count — same accountStatus() source as the row status
  // pills and the status-overview card (window-only counting missed the
  // balance-only low case of rule ④).
  const lowCount = overview
    ? overview.accounts.filter((account) => accountStatus(account) === "low")
        .length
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

  // Visibility filter only: it never reorders, so the sort below is unaffected.
  const visible = overview
    ? filterAccounts(overview.accounts, query, language)
    : null;
  const accounts = visible
    ? visible.map((account, index) => {
        const known = account.snapshot.windows
          .map((quota) => quota.remainingPercent)
          .filter(
            (percent): percent is number =>
              percent !== null &&
              Number.isFinite(percent) &&
              percent >= 0 &&
              percent <= 100,
          );
        return {
          account,
          index,
          lowest: known.length ? Math.min(...known) : null,
        };
      })
    : null;
  if (accountSort === "lowest") {
    accounts?.sort((a, b) => {
      if (a.lowest === null) return b.lowest === null ? a.index - b.index : 1;
      if (b.lowest === null) return -1;
      return a.lowest - b.lowest || a.index - b.index;
    });
  }

  const lowAlerts = lowAlertsFor(overview, language);

  const trayAccountList = (accounts ?? []).map(({ account }) => account);
  const latestObservedAt =
    overview && overview.accounts.length
      ? overview.accounts.reduce(
          (latest, account) =>
            account.snapshot.observedAt > latest
              ? account.snapshot.observedAt
              : latest,
          overview.accounts[0].snapshot.observedAt,
        )
      : null;

  const pushToast = useCallback((message: string) => {
    toastSeq.current += 1;
    const id = toastSeq.current;
    setToasts((list) => [...list, { id, message }]);
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToasts((list) => list.filter((item) => item.id !== id));
  }, []);

  // Join helpers: evidence status comes from list_providers by provider name;
  // provider ids come from the listAccounts join (AccountSnapshot has none).
  const evidenceFor = (account: AccountSnapshot) =>
    evidenceStatusFor(account.providerName, providers);
  const markClassFor = (account: AccountSnapshot) =>
    markClassForId(
      providerIdByAccount.get(account.accountId),
      account.providerName,
    );

  /**
   * Notification action: locate the account row and focus its expand button
   * (no detail route). The row only exists on the overview view and only when
   * the search filter keeps it visible, so switching views / clearing the
   * filter is part of "locate" — focus must never be dropped to body.
   */
  const locateAccount = (accountId: string) => {
    setView("overview");
    if (
      overview &&
      query &&
      filterAccounts(overview.accounts, query, language).every(
        (account) => account.accountId !== accountId,
      )
    ) {
      setQuery("");
    }
    locateSeq.current += 1;
    setPendingLocate({ id: accountId, seq: locateSeq.current });
  };

  // Pure DOM side effect once the locate commit renders the row (see locateAccount).
  useEffect(() => {
    if (!pendingLocate) return;
    const row = document.getElementById(`account-${pendingLocate.id}`);
    if (row) {
      row.scrollIntoView?.({ block: "nearest" });
      row.querySelector<HTMLElement>(".provider-toggle")?.focus();
      return;
    }
    // Defensive fallback (e.g. the account was removed concurrently): keep
    // focus on the notifications trigger instead of letting it die at body.
    document.querySelector<HTMLElement>("[data-notify-trigger]")?.focus();
  }, [pendingLocate]);

  const openConnect = (provider: ConnectProviderId | null) => {
    setShowConnect(provider);
    setView("connect");
  };

  const closeConnect = () => {
    const trigger =
      showConnect === "deepseek" ? deepSeekTrigger : openRouterTrigger;
    setShowConnect(null);
    setView("overview");
    requestAnimationFrame(() => trigger.current?.focus());
  };

  const toggleTheme = () => {
    const media = window.matchMedia?.("(prefers-color-scheme: light)");
    const resolved =
      theme === "system" ? (media?.matches ? "light" : "dark") : theme;
    setTheme(resolved === "dark" ? "light" : "dark");
  };

  const currentSection =
    copy.settingsSections.find((section) => section.id === settingsSection) ??
    copy.settingsSections[0];
  const onLanguageChange = setLanguage;
  const onThemeChange = setTheme;

  const overviewBody = (
    <OverviewBody
      panel={panel}
      language={language}
      t={t}
      quotaView={quotaView}
      setQuotaView={setQuotaView}
      accountSort={accountSort}
      setAccountSort={setAccountSort}
      query={query}
      onClearQuery={() => setQuery("")}
      evidenceFor={evidenceFor}
      markClassFor={markClassFor}
      overview={overview}
      accounts={accounts}
      loading={loading}
      error={error}
      refreshStatus={refreshStatus}
      lowCount={lowCount}
      hasDemo={hasDemo}
      hasReal={hasReal}
      hasPercentage={hasPercentage}
      hasUnknownPercentage={hasUnknownPercentage}
      onConnect={(provider) => openConnect(provider)}
      onRetry={() => void (refreshStatus?.stale ? action(ipc.refresh) : load())}
      onRetryRefresh={() => void action(ipc.refresh)}
      onReload={() => void load()}
      onRefreshAll={() => void action(ipc.refresh)}
      onAddAccount={() => openConnect(null)}
      onOpenTray={() => setView("tray")}
      onOpenSettings={() => setView("settings")}
      onToast={pushToast}
      deepSeekTrigger={deepSeekTrigger}
      openRouterTrigger={openRouterTrigger}
    />
  );

  if (panel) {
    return (
      <>
        <div className="app panel">
          <TrayPanel
            accounts={trayAccountList}
            language={language}
            view={quotaView}
            onViewChange={setQuotaView}
            accountSort={accountSort}
            onAccountSortChange={setAccountSort}
            hasDemo={hasDemo}
            stale={refreshStatus?.stale ?? false}
            lowCount={lowCount ?? 0}
            updatedAt={latestObservedAt}
            pinned={pinned}
            refreshInFlight={refreshStatus?.inFlight ?? false}
            markClassFor={markClassFor}
            evidenceFor={evidenceFor}
            onRefresh={() => void action(ipc.refresh)}
            onTogglePin={() =>
              void action(async () => {
                await ipc.setPanelPinned(!pinned);
                setPinned(!pinned);
              })
            }
            onOpenSettings={() => void action(ipc.showDashboard)}
            onOpenDashboard={() => void action(ipc.showDashboard)}
            onAddAccount={() => void action(ipc.showDashboard)}
          />
        </div>
        <Toast items={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <div className="stage">
        <div className="app-window">
          <IconRail view={view} onViewChange={setView} language={language} />
          <div className="workspace">
            <TopBar
              view={view}
              language={language}
              onLanguageChange={setLanguage}
              theme={theme}
              onThemeChange={setTheme}
              onToggleTheme={toggleTheme}
              query={query}
              onQueryChange={setQuery}
              lowAlerts={lowAlerts}
              onLocateAccount={locateAccount}
              onRefresh={() => void action(ipc.refresh)}
              refreshInFlight={refreshStatus?.inFlight ?? false}
              hasDemo={hasDemo}
              hasReal={hasReal}
              onAddAccount={() => openConnect(null)}
            />
            <main className="content">
              <div className="content-scroll">
                {view === "overview" && overviewBody}
                {view === "connect" &&
                  (showConnect ? (
                    <ConnectProvider
                      provider={showConnect}
                      language={language}
                      onClose={closeConnect}
                      onConnected={async () => {
                        await load();
                        setShowConnect(null);
                        setView("overview");
                      }}
                    />
                  ) : (
                    <ConnectTriggers
                      language={language}
                      onConnect={(provider) => openConnect(provider)}
                      deepSeekTrigger={deepSeekTrigger}
                      openRouterTrigger={openRouterTrigger}
                    />
                  ))}
                {view === "tray" && (
                  <div className="tray-stage">
                    <div className="tray-notes">
                      <h2>{pick(copy.trayPanel, language)}</h2>
                      <p>{pick(copy.trayNotes, language)}</p>
                    </div>
                    <TrayPanel
                      accounts={trayAccountList}
                      language={language}
                      view={quotaView}
                      onViewChange={setQuotaView}
                      accountSort={accountSort}
                      onAccountSortChange={setAccountSort}
                      hasDemo={hasDemo}
                      stale={refreshStatus?.stale ?? false}
                      lowCount={lowCount ?? 0}
                      updatedAt={latestObservedAt}
                      pinned={pinned}
                      refreshInFlight={refreshStatus?.inFlight ?? false}
                      markClassFor={markClassFor}
                      evidenceFor={evidenceFor}
                      onRefresh={() => void action(ipc.refresh)}
                      onTogglePin={() =>
                        void action(async () => {
                          await ipc.setPanelPinned(!pinned);
                          setPinned(!pinned);
                        })
                      }
                      onOpenSettings={() => setView("settings")}
                      onOpenDashboard={() => setView("overview")}
                      onAddAccount={() => openConnect(null)}
                    />
                  </div>
                )}
                {view === "settings" && (
                  <div className="settings-layout">
                    <nav
                      className="settings-nav"
                      aria-label={pick(copy.settingsNavLabel, language)}
                    >
                      {copy.settingsSections.map((section) => (
                        <button
                          key={section.id}
                          type="button"
                          className={
                            settingsSection === section.id ? "active" : ""
                          }
                          aria-current={
                            settingsSection === section.id ? "true" : undefined
                          }
                          onClick={() => setSettingsSection(section.id)}
                        >
                          {pick(section.label, language)}
                        </button>
                      ))}
                    </nav>
                    <div className="settings-content">
                      <section className="settings-panel">
                        <div className="settings-panel-head">
                          <h2>{pick(currentSection.label, language)}</h2>
                          <p>{pick(currentSection.desc, language)}</p>
                        </div>
                        {currentSection.implemented &&
                        currentSection.id === "general" ? (
                          <div className="setting-row">
                            <div className="sr-text">
                              <strong>
                                {pick(copy.languageLabel, language)}
                              </strong>
                            </div>
                            <div
                              className="setting-control"
                              role="radiogroup"
                              aria-label={pick(copy.languageLabel, language)}
                            >
                              <label className="radio-option">
                                <input
                                  type="radio"
                                  name="settings-language"
                                  checked={language === "en"}
                                  onChange={() => onLanguageChange("en")}
                                />
                                <span>{pick(copy.english, language)}</span>
                              </label>
                              <label className="radio-option">
                                <input
                                  type="radio"
                                  name="settings-language"
                                  checked={language === "zh"}
                                  onChange={() => onLanguageChange("zh")}
                                />
                                <span>{pick(copy.chinese, language)}</span>
                              </label>
                            </div>
                          </div>
                        ) : currentSection.implemented ? (
                          <div
                            className="theme-cards"
                            role="radiogroup"
                            aria-label={pick(copy.themeLabel, language)}
                          >
                            {(["dark", "light", "system"] as const).map(
                              (option) => (
                                <label className="theme-card" key={option}>
                                  <input
                                    type="radio"
                                    name="settings-theme"
                                    checked={theme === option}
                                    onChange={() => onThemeChange(option)}
                                  />
                                  <span
                                    className={`theme-preview tp-${option}`}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {pick(
                                      option === "dark"
                                        ? copy.themeDark
                                        : option === "light"
                                          ? copy.themeLight
                                          : copy.themeSystem,
                                      language,
                                    )}
                                  </span>
                                </label>
                              ),
                            )}
                          </div>
                        ) : (
                          <div className="settings-planned">
                            <span className="chip amber">
                              {pick(copy.plannedBadge, language)}
                            </span>
                            <p>{pick(currentSection.desc, language)}</p>
                          </div>
                        )}
                      </section>
                    </div>
                  </div>
                )}
              </div>
            </main>
          </div>
          <div className="corner-detail" aria-hidden="true">
            <ArrowDownRight size={14} />{" "}
            {language === "zh" ? "你的空间，你的数据" : "YOUR SPACE, YOUR DATA"}
          </div>
        </div>
      </div>
      <Toast items={toasts} onDismiss={dismissToast} />
    </>
  );
}
