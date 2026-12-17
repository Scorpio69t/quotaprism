import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownRight, Monitor, ShieldCheck, Sparkles } from "lucide-react";
import type {
  AccountSnapshot,
  AccountSummary,
  AppSettings,
  Overview,
  ProviderSummary,
  RefreshStatus,
} from "./generated/types";
import { ConnectProvider } from "./ConnectProvider";
import { ipc } from "./ipc";
import {
  asLanguage,
  copy,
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
  LOW_THRESHOLD,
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
import { SettingsPage } from "./components/SettingsPage";
import { enter, themeFade } from "./motion";
import { AccountDetailPage } from "./components/AccountDetailPage";

const panel = new URLSearchParams(window.location.search).has("panel");

type AccountSort = "default" | "lowest";
type ThemePreference = "system" | "light" | "dark";

/**
 * New installs default to Chinese (persisted backend default). Older test
 * doubles may omit the settings IPC entirely; those keep the legacy English
 * first paint until a settings payload arrives.
 */
function initialSettings(): AppSettings {
  return {
    language: typeof ipc.getSettings === "function" ? "zh" : "en",
    theme: "system",
    refreshIntervalSecs: 300,
    lowThreshold: LOW_THRESHOLD,
    notificationsEnabled: true,
    quietHours: false,
    trayHintSeen: false,
  };
}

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
  threshold: number,
): LowAlert[] {
  if (!overview) return [];
  const alerts: LowAlert[] = [];
  for (const account of overview.accounts) {
    if (accountStatus(account, threshold) !== "low") continue;
    const lows = account.snapshot.windows.filter(
      (window) =>
        window.remainingPercent !== null &&
        window.remainingPercent <= threshold,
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
      description: lowWindowAlert(percent, threshold, language),
    });
  }
  return alerts;
}

type OverviewBodyProps = {
  language: Language;
  t: Copy;
  quotaView: QuotaView;
  setQuotaView: (view: QuotaView) => void;
  accountSort: AccountSort;
  setAccountSort: (sort: AccountSort) => void;
  query: string;
  onClearQuery: () => void;
  threshold: number;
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
  onRetry: () => void;
  onRetryRefresh: () => void;
  onReload: () => void;
  onLoadDemo: () => void;
  onRemoveDemo: () => void;
  onRefreshAll: () => void;
  onAddAccount: () => void;
  onOpenTray: () => void;
  onOpenSettings: () => void;
  onOpenDetail: (accountId: string) => void;
  onToast: (message: string) => void;
  trayHintSeen: boolean;
  onDismissTrayHint: () => void;
};

function OverviewBody({
  language,
  t,
  quotaView,
  setQuotaView,
  accountSort,
  setAccountSort,
  query,
  onClearQuery,
  threshold,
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
  onRetry,
  onRetryRefresh,
  onReload,
  onLoadDemo,
  onRemoveDemo,
  onRefreshAll,
  onAddAccount,
  onOpenTray,
  onOpenSettings,
  onOpenDetail,
  onToast,
  trayHintSeen,
  onDismissTrayHint,
}: OverviewBodyProps) {
  const mainContent = (
    <>
      {!trayHintSeen && (
        <div className="demo-notice tray-hint" data-enter role="note">
          <Monitor size={16} aria-hidden="true" />
          <span>
            <strong>{pick(copy.trayHintTitle, language)}</strong>{" "}
            {pick(copy.trayHintBody, language)}
          </span>
          <button
            type="button"
            className="demo-remove"
            onClick={onDismissTrayHint}
          >
            {pick(copy.trayHintDismiss, language)}
          </button>
        </div>
      )}
      {hasDemo && (
        <div className="demo-notice" data-enter>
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
            ) : (
              <>
                <strong>
                  {pick(copy.you_re_exploring_with_demo_data, language)}
                </strong>{" "}
                {pick(copy.these_accounts_and_values_are_simulated, language)}
              </>
            )}
          </span>
          <button type="button" className="demo-remove" onClick={onRemoveDemo}>
            {pick(copy.removeDemo, language)}
          </button>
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
          threshold={threshold}
          onAddAccount={onAddAccount}
          onLoadDemo={onLoadDemo}
        />
      )}
      <AccountList
        accounts={accounts ?? []}
        total={overview?.accounts.length ?? "—"}
        query={query}
        onClearQuery={onClearQuery}
        threshold={threshold}
        accountSort={accountSort}
        onAccountSortChange={setAccountSort}
        language={language}
        view={quotaView}
        strings={t}
        evidenceFor={evidenceFor}
        markClassFor={markClassFor}
        removable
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
          <p>{t.emptyDescription}</p>
        </div>
      )}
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
    </>
  );
  return (
    <div className="dash-grid">
      <div className="dash-main" data-enter>
        {mainContent}
      </div>
      <aside className="dash-side">
        <StatusOverviewCard
          accounts={overview?.accounts ?? []}
          language={language}
          threshold={threshold}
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
  // persisted settings (SQLite) — synced between the main and tray windows
  const [settings, setSettings] = useState<AppSettings>(initialSettings);
  const settingsRef = useRef(settings);
  const language: Language = asLanguage(settings.language);
  const theme: ThemePreference =
    settings.theme === "light"
      ? "light"
      : settings.theme === "dark"
        ? "dark"
        : "system";
  const lowThreshold = settings.lowThreshold;
  const refreshInterval = settings.refreshIntervalSecs;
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
  const contentRef = useRef<HTMLDivElement | null>(null);
  const themeInit = useRef(true);
  const [quotaView, setQuotaView] = useState<QuotaView>("remaining");
  const [accountSort, setAccountSort] = useState<AccountSort>("default");
  const [refreshStatus, setRefreshStatus] = useState<RefreshStatus | null>(
    null,
  );
  const t = rowCopy[language];

  // R5: route-enter cascade (skipped wholesale under reduced motion)
  useEffect(() => {
    enter(contentRef.current);
  }, [view, detailAccountId, loading]);

  // R5: theme cross-fade so light/dark never flashes (first paint skips)
  useEffect(() => {
    if (themeInit.current) {
      themeInit.current = false;
      return;
    }
    themeFade();
  }, [theme]);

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

  const applySettings = useCallback((next: AppSettings) => {
    settingsRef.current = next;
    setSettings(next);
  }, []);

  useEffect(() => {
    let active = true;
    let dispose: (() => void) | undefined;
    const loadSettings =
      typeof ipc.getSettings === "function"
        ? safeInvoke<AppSettings | null>(() => ipc.getSettings(), null).then(
            (loaded) => {
              if (active && loaded) applySettings(loaded);
            },
          )
        : Promise.resolve();
    void loadSettings;
    const listen = ipc.onSettingsChanged;
    if (typeof listen === "function") {
      Promise.resolve(listen((event) => applySettings(event.payload)))
        .then((off) => {
          if (active) dispose = off;
          else off();
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      dispose?.();
    };
  }, [applySettings]);

  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistSettings = useCallback(
    (next: AppSettings) => {
      const update = ipc.updateSettings;
      if (typeof update !== "function") return;
      void Promise.resolve(update(next))
        .then((saved) => {
          if (saved) applySettings(saved);
        })
        .catch((reason: unknown) => setError(message(reason)));
    },
    [applySettings],
  );
  const saveSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      if (persistTimer.current) clearTimeout(persistTimer.current);
      if (Object.keys(patch).length === 1 && "lowThreshold" in patch) {
        persistTimer.current = setTimeout(() => {
          persistTimer.current = null;
          persistSettings(settingsRef.current);
        }, 200);
      } else {
        persistSettings(next);
      }
    },
    [persistSettings],
  );

  useEffect(() => {
    if (panel) return;
    let active = true;
    let dispose: (() => void) | undefined;
    const listen = ipc.onNavigate;
    if (typeof listen !== "function") return;
    Promise.resolve(
      listen((event) => {
        if (!active) return;
        if (event.payload === "settings") setView("settings");
        else if (event.payload === "connect") setView("connect");
        else setView("overview");
      }),
    )
      .then((off) => {
        if (active) dispose = off;
        else off();
      })
      .catch(() => {});
    return () => {
      active = false;
      dispose?.();
    };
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
    ? overview.accounts.filter(
        (account) => accountStatus(account, lowThreshold) === "low",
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

  const lowAlerts = lowAlertsFor(overview, language, lowThreshold);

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

  const openConnect = () => {
    setView("connect");
  };

  // Connecting always starts on the provider chooser page; "+ Add account"
  // only opens that page — it never lays provider buttons on the dashboard.
  const closeConnect = () => {
    setView("overview");
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>("[data-add-account]")?.focus(),
    );
  };

  const loadDemo = () =>
    void action(async () => {
      await ipc.loadDemo();
      await load();
    });

  const removeDemo = () =>
    void action(async () => {
      await ipc.removeDemo();
      await load();
    });

  const toggleTheme = () => {
    const media = window.matchMedia?.("(prefers-color-scheme: light)");
    const resolved =
      theme === "system" ? (media?.matches ? "light" : "dark") : theme;
    saveSettings({ theme: resolved === "dark" ? "light" : "dark" });
  };

  const openMainView = (target: "overview" | "settings" | "connect") =>
    void action(async () => {
      if (typeof ipc.openMainView === "function") {
        await ipc.openMainView(target);
      } else {
        await ipc.showDashboard();
      }
    });

  const refreshDetail = () => {
    if (!detailAccountId) return Promise.resolve();
    if (typeof ipc.refreshAccount === "function") {
      return ipc.refreshAccount(detailAccountId);
    }
    return ipc.refresh();
  };

  const overviewBody = (
    <OverviewBody
      language={language}
      t={t}
      quotaView={quotaView}
      setQuotaView={setQuotaView}
      accountSort={accountSort}
      setAccountSort={setAccountSort}
      query={query}
      onClearQuery={() => setQuery("")}
      threshold={lowThreshold}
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
      onRetry={() => void (refreshStatus?.stale ? action(ipc.refresh) : load())}
      onRetryRefresh={() => void action(ipc.refresh)}
      onReload={() => void load()}
      onLoadDemo={loadDemo}
      onRemoveDemo={removeDemo}
      onRefreshAll={() => void action(ipc.refresh)}
      onAddAccount={openConnect}
      onOpenTray={() => setView("tray")}
      onOpenSettings={() => setView("settings")}
      onOpenDetail={openDetail}
      onToast={pushToast}
      trayHintSeen={settings.trayHintSeen}
      onDismissTrayHint={() => saveSettings({ trayHintSeen: true })}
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
            threshold={lowThreshold}
            refreshInterval={refreshInterval}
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
            onOpenSettings={() => openMainView("settings")}
            onOpenDashboard={() => openMainView("overview")}
            onAddAccount={() => openMainView("connect")}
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
              onBack={view === "connect" ? closeConnect : closeDetail}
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
              onAddAccount={openConnect}
            />
            <main className="content">
              <div className="content-scroll" ref={contentRef}>
                {view === "account/detail" &&
                  (detailAccountId ? (
                    <AccountDetailPage
                      accountId={detailAccountId}
                      threshold={lowThreshold}
                      language={language}
                      view={quotaView}
                      refreshStatus={refreshStatus}
                      onRefresh={() => void action(refreshDetail)}
                      onBack={closeDetail}
                      onChanged={() => load()}
                    />
                  ) : null)}
                {view === "overview" && overviewBody}
                {view === "connect" && (
                  <ConnectProvider
                    language={language}
                    onClose={closeConnect}
                    onConnected={async () => {
                      await load();
                      setView("overview");
                    }}
                  />
                )}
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
                      threshold={lowThreshold}
                      refreshInterval={refreshInterval}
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
                      onAddAccount={openConnect}
                    />
                  </div>
                )}
                {view === "settings" && (
                  <SettingsPage
                    language={language}
                    theme={theme}
                    onThemeChange={(next) => saveSettings({ theme: next })}
                    onLanguageChange={(next) =>
                      saveSettings({ language: next })
                    }
                    settingsSection={settingsSection}
                    onSettingsSectionChange={setSettingsSection}
                    lowThreshold={lowThreshold}
                    onLowThresholdChange={(value) =>
                      saveSettings({ lowThreshold: value })
                    }
                    refreshInterval={refreshInterval}
                    onRefreshIntervalChange={(value) =>
                      saveSettings({ refreshIntervalSecs: value })
                    }
                    notificationsEnabled={settings.notificationsEnabled}
                    onNotificationsEnabledChange={(enabled) =>
                      saveSettings({ notificationsEnabled: enabled })
                    }
                    quietHours={settings.quietHours}
                    onQuietHoursChange={(enabled) =>
                      saveSettings({ quietHours: enabled })
                    }
                    accounts={overview?.accounts ?? []}
                    evidenceFor={evidenceFor}
                    markClassFor={markClassFor}
                    onOpenDetail={openDetail}
                    onAddAccount={openConnect}
                    onAccountsChanged={load}
                    onToast={pushToast}
                  />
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
