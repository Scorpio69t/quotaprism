import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronRight,
  Gauge,
  KeyRound,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  ArrowUpRight,
  Pin,
} from "lucide-react";
import type { AccountSnapshot, Balance } from "../generated/types";
import {
  accountStatus,
  balanceLabel,
  quotaLabel,
  sourceLabel,
  isLowWindow,
  statusLabel,
  type EvidenceStatus,
  type QuotaView,
} from "../accountStatus";
import {
  agoLabel,
  copy,
  intervalLabel,
  localeFor,
  moneyText,
  pick,
  trayEmptyBody,
  type Language,
} from "../i18n";
import { killSpins, spin } from "../motion";

export type AccountSort = "default" | "lowest";

type TrayPanelProps = {
  accounts: AccountSnapshot[];
  language: Language;
  view: QuotaView;
  onViewChange: (view: QuotaView) => void;
  accountSort: AccountSort;
  onAccountSortChange: (sort: AccountSort) => void;
  hasDemo: boolean;
  stale: boolean;
  lowCount: number;
  /** Window-memory low threshold (R4). */
  threshold: number;
  /** Window-memory refresh interval in seconds (0 = manual, R4). */
  refreshInterval: number;
  updatedAt: string | null;
  pinned: boolean;
  refreshInFlight: boolean;
  markClassFor: (account: AccountSnapshot) => string;
  evidenceFor: (account: AccountSnapshot) => EvidenceStatus | undefined;
  onRefresh: () => void;
  onTogglePin: () => void;
  onOpenSettings: () => void;
  onOpenDashboard: () => void;
  onAddAccount: () => void;
};

function formatTime(value: string, language: Language): string {
  return new Intl.DateTimeFormat(localeFor(language), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function amountText(balance: Balance, language: Language): string {
  return balance.amount == null
    ? pick(copy.notReported, language)
    : moneyText(balance.amount, balance.currency);
}

/** balanceRows: one total line per currency + one aggregate splits line (views.js:1093-1108). */
function balanceRows(
  account: AccountSnapshot,
  language: Language,
): Array<{ key: string; label: string; value: string; small?: boolean }> {
  const lines: Array<{
    key: string;
    label: string;
    value: string;
    small?: boolean;
  }> = [];
  for (const balance of account.snapshot.balances) {
    if (balance.kind === "total") {
      lines.push({
        key: `total-${balance.currency}`,
        label: `${pick(copy.available, language)} · ${balance.currency}`,
        value: amountText(balance, language),
      });
    }
  }
  const currencies = [
    ...new Set(account.snapshot.balances.map((item) => item.currency)),
  ];
  for (const code of currencies) {
    const splits = account.snapshot.balances.filter(
      (item) => item.currency === code && item.kind !== "total",
    );
    if (splits.length) {
      lines.push({
        key: `splits-${code}`,
        label: code,
        value: splits
          .map(
            (split) =>
              // F32: the kind-less fallback is the language-correct "Balance"
              `${balanceLabel(split.kind, language, pick(copy.balance, language))} ${amountText(split, language)}`,
          )
          .join(" · "),
        small: true,
      });
    }
  }
  return lines;
}

function TrayRow({
  account,
  view,
  language,
  markClass,
  evidence,
  threshold,
  intervalText,
  updatedAt,
}: {
  account: AccountSnapshot;
  view: QuotaView;
  language: Language;
  markClass: string;
  evidence: EvidenceStatus | undefined;
  threshold: number;
  intervalText: string;
  updatedAt: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const status = accountStatus(account);
  const detailsId = `tray-details-${account.accountId}`;
  return (
    <article className={status === "low" ? "tray-acc is-low" : "tray-acc"}>
      <div className="tray-acc-head">
        <span
          className={
            markClass ? `provider-mark sm ${markClass}` : "provider-mark sm"
          }
          aria-hidden="true"
        >
          {account.providerName.charAt(0)}
        </span>
        <div className="ta-name">
          <strong>{account.providerName}</strong>
          <span>{account.alias}</span>
        </div>
        <span className={`status-pill ${status}`}>
          {statusLabel(status, language)}
        </span>
        <button
          type="button"
          className="tray-expand"
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={copy.expand(account.providerName, expanded, language)}
          onClick={() => setExpanded((open) => !open)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setExpanded((open) => !open);
            }
          }}
        >
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
      {account.snapshot.windows.map((window) => {
        const value =
          view === "remaining" ? window.remainingPercent : window.usedPercent;
        const low = isLowWindow(window, threshold);
        return (
          <div
            className="tray-quota"
            key={`${window.windowId}-${window.label}`}
          >
            <div className="tray-quota-top">
              <span className="tq-label">{quotaLabel(window, language)}</span>
              <span
                className={
                  value === null
                    ? "tq-val num unknown"
                    : low
                      ? "tq-val num low"
                      : "tq-val num"
                }
              >
                {value === null ? "—" : `${Math.round(value)}%`}
              </span>
            </div>
            <div
              className={
                value === null ? "meter unknown" : low ? "meter low" : "meter"
              }
            >
              <span
                style={{
                  width:
                    value === null ? 0 : `${Math.max(2, Math.round(value))}%`,
                }}
              />
            </div>
          </div>
        );
      })}
      {balanceRows(account, language).map((line) => (
        <div className="tray-balance-line" key={line.key}>
          <span>{line.label}</span>
          <strong className={line.small ? "num small" : "num"}>
            {line.value}
          </strong>
        </div>
      ))}
      {status === "low" && (
        <div className="tray-low-line">
          <AlertTriangle size={13} aria-hidden="true" />
          {copy.lowLine(threshold, language)}
        </div>
      )}
      <div className="tray-acc-details" id={detailsId} hidden={!expanded}>
        <div className="tad-row">
          <span>{pick(copy.source, language)}</span>
          <span>{sourceLabel(account, evidence, language)}</span>
        </div>
        <div className="tad-row">
          <span>{pick(copy.lastUpdated, language)}</span>
          <span title={updatedAt ? formatTime(updatedAt, language) : undefined}>
            {updatedAt
              ? agoLabel(updatedAt, language)
              : pick(copy.notReported, language)}
          </span>
        </div>
        <div className="tad-row">
          <span>{pick(copy.interval, language)}</span>
          <span>{intervalText}</span>
        </div>
        {/* no account-detail link here: the detail page is still pending */}
      </div>
    </article>
  );
}

/**
 * Tray panel v3 (views.js renderTray + renderTrayAcc): shared by the ?panel=1
 * window and the in-window tray view. 400×580 head / controls / expandable
 * rows / footer.
 */
export function TrayPanel({
  accounts,
  language,
  view,
  onViewChange,
  accountSort,
  onAccountSortChange,
  hasDemo,
  stale,
  lowCount,
  threshold,
  refreshInterval,
  updatedAt,
  pinned,
  refreshInFlight,
  markClassFor,
  evidenceFor,
  onRefresh,
  onTogglePin,
  onOpenSettings,
  onOpenDashboard,
  onAddAccount,
}: TrayPanelProps) {
  const tabRefs = useRef<Record<QuotaView, HTMLButtonElement | null>>({
    remaining: null,
    used: null,
  });
  const refreshRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (refreshInFlight) spin(refreshRef.current?.querySelector("svg"));
    else killSpins();
    return () => killSpins();
  }, [refreshInFlight]);
  const switchTab = (next: QuotaView) => {
    onViewChange(next);
    tabRefs.current[next]?.focus();
  };
  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      switchTab("used");
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      switchTab("remaining");
    }
  };

  return (
    <section
      className="tray-panel"
      data-enter
      aria-label={pick(copy.trayPanel, language)}
    >
      <div className="tray-head">
        <div className="tray-brand-row">
          <Gauge size={18} aria-hidden="true" />
          <strong>QuotaPrism</strong>
          {hasDemo && <span className="chip">{pick(copy.demo, language)}</span>}
          <div className="tray-h-actions">
            <button
              type="button"
              className="icon-btn"
              ref={refreshRef}
              aria-label={pick(copy.refreshAll, language)}
              disabled={refreshInFlight}
              onClick={onRefresh}
            >
              <RefreshCw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={pinned ? "icon-btn active" : "icon-btn"}
              aria-pressed={pinned}
              aria-label={
                pinned
                  ? pick(copy.unpinPanel, language)
                  : pick(copy.pinPanel, language)
              }
              onClick={onTogglePin}
            >
              <Pin size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={pick(copy.settings, language)}
              onClick={onOpenSettings}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="tray-title-row">
          <div className="tray-title">
            {accounts.length
              ? `${copy.trayAccounts(accounts.length, language)} · ${copy.trayAlerts(lowCount, language)}`
              : pick(copy.trayNoAccounts, language)}
            {stale && (
              <span className="status-pill stale">
                {pick(copy.stale, language)}
              </span>
            )}
          </div>
          {updatedAt && (
            // F31: relative freshness in the head (prototype renderTray);
            // the expanded row keeps the absolute local time
            <span className="tray-updated">
              {pick(copy.updated, language)} {agoLabel(updatedAt, language)}
            </span>
          )}
        </div>
        <div className="tray-sub">
          <span>{pick(copy.localReadonly, language)}</span>
          {pinned && (
            <span className="chip brand">
              {pick(copy.pinnedChip, language)}
            </span>
          )}
        </div>
      </div>
      <div className="tray-controls">
        <div
          className="segmented"
          role="tablist"
          aria-label={pick(copy.quota_view, language)}
        >
          {(["remaining", "used"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              ref={(node) => {
                tabRefs.current[option] = node;
              }}
              aria-selected={view === option}
              tabIndex={view === option ? 0 : -1}
              className={view === option ? "active" : ""}
              onClick={() => onViewChange(option)}
              onKeyDown={onTabKeyDown}
            >
              {option === "remaining"
                ? pick(copy.remaining, language)
                : pick(copy.used, language)}
            </button>
          ))}
        </div>
        <label className="select-pill">
          {/* F36: same leading icon as the dashboard sort pill */}
          <SlidersHorizontal size={14} aria-hidden="true" />
          <select
            aria-label={pick(copy.sort_accounts, language)}
            value={accountSort}
            onChange={(event) => {
              const value = event.target.value;
              if (value === "default" || value === "lowest") {
                onAccountSortChange(value);
              }
            }}
          >
            <option value="default">
              {pick(copy.default_order, language)}
            </option>
            <option value="lowest">
              {pick(copy.lowest_remaining_first, language)}
            </option>
          </select>
          <span className="chev">▾</span>
        </label>
      </div>
      <div className="tray-list">
        {accounts.length === 0 ? (
          // F35 (views.js:1137-1138): the panel explains the empty state and
          // offers the connect action instead of a blank list
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true">
              <KeyRound size={18} />
            </div>
            <h4>{pick(copy.trayNoAccounts, language)}</h4>
            <p>{pick(trayEmptyBody, language)}</p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onAddAccount}
            >
              {pick(copy.addAccount, language)}
            </button>
          </div>
        ) : (
          accounts.map((account) => (
            <TrayRow
              key={account.accountId}
              account={account}
              view={view}
              language={language}
              markClass={markClassFor(account)}
              evidence={evidenceFor(account)}
              threshold={threshold}
              intervalText={intervalLabel(refreshInterval, language)}
              updatedAt={account.snapshot.observedAt}
            />
          ))
        )}
      </div>
      <div className="tray-foot">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onOpenDashboard}
        >
          <ArrowUpRight size={15} aria-hidden="true" />
          {pick(copy.openDashboard, language)}
        </button>
        <button
          type="button"
          className="tray-icon-btn"
          aria-label={pick(copy.addAccount, language)}
          onClick={onAddAccount}
        >
          <Plus size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tray-icon-btn"
          aria-label={pick(copy.settings, language)}
          onClick={onOpenSettings}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
