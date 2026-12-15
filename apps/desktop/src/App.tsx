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
import {
  copy,
  isZh,
  localeFor,
  locateFailed,
  lowWindowAlert,
  needsAttention,
  pick,
  rowCopy,
  type Copy,
  type Language,
} from "./i18n";
import {
  accountStatus,
  evidenceStatusFor,
  markClassFor as markClassForId,
  sourceLabel,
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
import { AccountDetailPage } from "./components/AccountDetailPage";

const panel = new URLSearchParams(window.location.search).has("panel");

type AccountSort = "default" | "lowest";
type ThemePreference = "system" | "light" | "dark";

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
 * and the displayed source label (F20 — the row's src-tag text, so searching
 * "Verified"/"已验证" finds the verified tier). Pure visibility filter —
 * relative order is preserved, so sorting is never affected.
 */
export function filterAccounts(
  accounts: AccountSnapshot[],
  query: string,
  language: Language,
  evidenceFor: (account: AccountSnapshot) => EvidenceStatus | undefined,
): AccountSnapshot[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return accounts;
  return accounts.filter((account) => {
    const sourceText = sourceLabel(account, evidenceFor(account), language);
    return `${account.providerName} ${account.alias} ${sourceText}`
      .toLowerCase()
      .includes(needle);
  });
}

/**
 * Decorate accounts with their lowest known remaining percent and sort them
 * (lowest first with nulls last). Visibility filtering happens first and never
 * reorders; the tray list sorts the same way but skips the query filter (F9).
 */
function sortedRows(
  accounts: AccountSnapshot[],
  accountSort: AccountSort,
): Array<{
  account: AccountSnapshot;
  index: number;
  lowest: number | null;
}> {
  const rows = accounts.map((account, index) => {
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
  });
  if (accountSort === "lowest") {
    rows.sort((a, b) => {
      if (a.lowest === null) return b.lowest === null ? a.index - b.index : 1;
      if (b.lowest === null) return -1;
      return a.lowest - b.lowest || a.index - b.index;
    });
  }
  return rows;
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
        description: pick(copy.balance_insufficient_for_api_calls, language),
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
      description: lowWindowAlert(percent, language),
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
  onOpenDetail: (accountId: string) => void;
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
        {pick(copy.connect_deepseek, language)}
      </button>
      <button
        ref={openRouterTrigger}
        type="button"
        className="connect-trigger"
        onClick={() => onConnect("openrouter")}
      >
        {pick(copy.connect_openrouter, language)}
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
  onOpenDetail,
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
            {pick(copy.local_overview, language)}
          </div>
          <h2>
            {panel
              ? pick(copy.your_quotas, language)
              : pick(copy.a_clearer_view_of_your_quotas, language)}
          </h2>
          <p>
            {panel
              ? pick(copy.your_usage_at_a_glance, language)
              : pick(
                  copy.a_little_more_clarity_for_your_next_big_idea,
                  language,
                )}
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
                <strong>{pick(copy.includes_demo_data, language)}</strong>{" "}
                {pick(
                  copy.demo_accounts_are_simulated_connected_accoun,
                  language,
                )}
              </>
            ) : panel ? (
              <>
                <strong>{pick(copy.demo_data, language)}</strong>{" "}
                {pick(copy.all_accounts_and_values_are_simulated, language)}
              </>
            ) : (
              <>
                <strong>
                  {pick(copy.you_re_exploring_with_demo_data, language)}
                </strong>{" "}
                {pick(copy.these_accounts_and_values_are_simulated, language)}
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
        onOpenDetail={onOpenDetail}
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
              ? pick(copy.refreshing_accounts, language)
              : lowCount === null
                ? pick(copy.awaiting_data, language)
                : !hasPercentage
                  ? pick(copy.no_percentage_reported, language)
                  : lowCount > 0
                    ? needsAttention(lowCount ?? 0, language)
                    : hasUnknownPercentage
                      ? pick(copy.some_percentages_unavailable, language)
                      : pick(copy.no_low_limits_reported, language)}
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
            ? pick(copy.connected_accounts_request_data_from_the_off, language)
            : pick(
                copy.no_credentials_or_network_connection_needed_,
                language,
              )}{" "}
          <span>{pick(copy.built_for_a_little_peace_of_mind, language)}</span>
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
  // in-memory route: "account/detail" carries the detail page (no URL routing)
  const [view, setView] = useState<ShellView | "account/detail">("overview");
  const [detailAccountId, setDetailAccountId] = useState<string | null>(null);
  const [settingsSection, setSettingsSection] = useState("general");
  const [query, setQuery] = useState("");
  const [providerIdByAccount, setProviderIdByAccount] = useState<
    Map<string, string>
  >(new Map());
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const toastSeq = useRef(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const locateSeq = useRef(0);
  const handledLocate = useRef(0);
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

  // Join helpers: evidence status comes from list_providers by provider name;
  // provider ids come from the listAccounts join (AccountSnapshot has none).
  const evidenceFor = (account: AccountSnapshot) =>
    evidenceStatusFor(account.providerName, providers);
  const markClassFor = (account: AccountSnapshot) =>
    markClassForId(
      providerIdByAccount.get(account.accountId),
      account.providerName,
    );

  // Visibility filter only: it never reorders, so the sort below is unaffected.
  const visible = overview
    ? filterAccounts(overview.accounts, query, language, evidenceFor)
    : null;
  const accounts = visible ? sortedRows(visible, accountSort) : null;

  const lowAlerts = lowAlertsFor(overview, language);

  // F9: the tray shows every account — the dashboard's search filter is a
  // dashboard concern; only the sort applies here.
  const trayAccountList = overview
    ? sortedRows(overview.accounts, accountSort).map(({ account }) => account)
    : [];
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
      filterAccounts(overview.accounts, query, language, evidenceFor).every(
        (account) => account.accountId !== accountId,
      )
    ) {
      setQuery("");
    }
    locateSeq.current += 1;
    setPendingLocate({ id: accountId, seq: locateSeq.current });
  };

  // Pure DOM side effect once the locate commit renders the row (see
  // locateAccount). F7: a locate that cannot find the row is never silent —
  // it keeps focus on the notifications trigger and says so in a toast.
  useEffect(() => {
    if (!pendingLocate) return;
    if (handledLocate.current === pendingLocate.seq) return;
    handledLocate.current = pendingLocate.seq;
    const row = document.getElementById(`account-${pendingLocate.id}`);
    if (row) {
      row.scrollIntoView?.({ block: "nearest" });
      row.querySelector<HTMLElement>(".provider-toggle")?.focus();
      return;
    }
    // Defensive fallback (e.g. the account was removed concurrently): keep
    // focus on the notifications trigger instead of letting it die at body.
    pushToast(pick(locateFailed, language));
    document.querySelector<HTMLElement>("[data-notify-trigger]")?.focus();
  }, [pendingLocate, pushToast, language]);

  const openDetail = (accountId: string) => {
    setDetailAccountId(accountId);
    setView("account/detail");
  };
  const closeDetail = () => {
    setDetailAccountId(null);
    setView("overview");
  };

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
      onOpenDetail={openDetail}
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
          <IconRail
            view={view === "account/detail" ? "overview" : view}
            onViewChange={setView}
            language={language}
            onToast={pushToast}
          />
          <div className="workspace">
            <TopBar
              view={view === "account/detail" ? "overview" : view}
              language={language}
              detail={
                view === "account/detail" && detailAccountId
                  ? (() => {
                      const account = overview?.accounts.find(
                        (item) => item.accountId === detailAccountId,
                      );
                      return account
                        ? {
                            name: account.providerName,
                            alias: account.alias,
                          }
                        : undefined;
                    })()
                  : undefined
              }
              onBack={closeDetail}
              theme={theme}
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
                {view === "account/detail" &&
                  (detailAccountId ? (
                    <AccountDetailPage
                      accountId={detailAccountId}
                      language={language}
                      view={quotaView}
                      refreshStatus={refreshStatus}
                      onRefresh={() => void action(ipc.refresh)}
                      onBack={closeDetail}
                      onChanged={() => load()}
                    />
                  ) : null)}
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
                                  checked={!isZh(language)}
                                  onChange={() => onLanguageChange("en")}
                                />
                                <span>{pick(copy.english, language)}</span>
                              </label>
                              <label className="radio-option">
                                <input
                                  type="radio"
                                  name="settings-language"
                                  checked={isZh(language)}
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
                          // F34: the section head already carries the
                          // description — the planned block adds only the badge
                          <div className="settings-planned">
                            <span className="chip amber">
                              {pick(copy.plannedBadge, language)}
                            </span>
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
            {pick(copy.your_space_your_data, language)}
          </div>
        </div>
      </div>
      <Toast items={toasts} onDismiss={dismissToast} />
    </>
  );
}
