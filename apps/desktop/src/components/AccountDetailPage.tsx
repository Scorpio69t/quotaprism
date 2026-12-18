import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Database,
  Info,
  KeyRound,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash,
  Wifi,
} from "lucide-react";
import type {
  AccountDetail as AccountDetailDto,
  Balance,
  BalanceKind,
  QuotaWindow,
  RefreshStatus,
} from "../generated/types";
import { ipc } from "../ipc";
import {
  agoLabel,
  copy,
  detailNoteLine,
  evidenceText,
  heroLowChip,
  localeFor,
  moneyText,
  periodWords,
  pick,
  rowCopy,
  windowsCount,
  type Language,
} from "../i18n";
import {
  accountStatus,
  balanceLabel,
  markClassFor,
  markLetterFor,
  quotaLabel,
  sourceLabel,
  statusLabel,
  windowValueText,
  isLowWindow,
  type QuotaView,
  type ValueStrings,
} from "../accountStatus";
import { Modal } from "./Modal";

const DETAIL_DOTS = 28;

function localTime(value: string, language: Language): string {
  return new Intl.DateTimeFormat(localeFor(language), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function periodWord(
  kind: QuotaWindow["period"]["kind"],
  language: Language,
): string {
  if (kind === "rolling") return pick(periodWords.rolling, language);
  if (kind === "fixed") return pick(periodWords.fixed, language);
  return pick(periodWords.unknown, language);
}

function periodText(quota: QuotaWindow, language: Language): string {
  if (quota.period.kind === "rolling")
    return `${periodWord("rolling", language)} · ${quota.period.seconds}${pick(copy.seconds, language)}`;
  return periodWord(quota.period.kind, language);
}

function errorMessage(reason: unknown): string {
  if (
    typeof reason === "object" &&
    reason !== null &&
    "message" in reason &&
    typeof reason.message === "string"
  ) {
    return reason.message;
  }
  return String(reason);
}

/** PublicError code of a rejected IPC call, if the failure carries one. */
function errorCode(reason: unknown): string | null {
  if (
    typeof reason === "object" &&
    reason !== null &&
    "code" in reason &&
    typeof reason.code === "string"
  ) {
    return reason.code;
  }
  return null;
}

/** 28-dot detail meter (views.js bigDots): lights bottom-left share of 28. */
function DetailDots({ value, low }: { value: number | null; low: boolean }) {
  const share = value === null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  const onCount = Math.round(share * DETAIL_DOTS);
  return (
    <div className={low ? "big-dots is-low" : "big-dots"} aria-hidden="true">
      {Array.from({ length: DETAIL_DOTS }, (_, index) => (
        <span key={index} className={index < onCount ? "dot on" : "dot"} />
      ))}
    </div>
  );
}

function balanceRows(balances: Balance[]): Array<{
  code: string;
  total: Balance;
  splits: Balance[];
}> {
  const groups = new Map<string, Balance[]>();
  for (const balance of balances) {
    const list = groups.get(balance.currency) ?? [];
    list.push(balance);
    groups.set(balance.currency, list);
  }
  return [...groups.entries()].map(([code, list]) => {
    const total = list.find((item) => item.kind === "total") ?? list[0];
    return { code, total, splits: list.filter((item) => item !== total) };
  });
}

function balanceKindLabel(
  kind: BalanceKind | null,
  language: Language,
  strings: ValueStrings & { balance: string },
): string {
  return balanceLabel(kind, language, strings.balance);
}

type AccountDetailPageProps = {
  /** Window-memory low threshold (R4). */
  threshold: number;
  accountId: string;
  language: Language;
  view: QuotaView;
  refreshStatus: RefreshStatus | null;
  onRefresh: () => void;
  onBack: () => void;
  onChanged: () => void | Promise<void>;
};

/**
 * Account detail page (R2-account-detail, prototype views.js renderDetail +
 * preview/detail-atlas-dark.png / detail-deepseek-dark.png): hero with the
 * account identity, window segmented control, big figure, 28-dot meter and a
 * three-cell info grid; a window-details card (per-currency rows for balance
 * accounts); right column with source & freshness and the account actions
 * (refresh / rename / enable switch / remove). All values are read-only DTO
 * data — unknown renders "—", balances stay per currency, times render UTC
 * data in local format.
 */
export function AccountDetailPage({
  accountId,
  threshold,
  language,
  view,
  refreshStatus,
  onRefresh,
  onBack,
  onChanged,
}: AccountDetailPageProps) {
  const strings = rowCopy[language];
  // loading | ready | missing (account_not_found) | error (any other failure —
  // the captured message is rendered, never masked as not-found)
  const [phase, setPhase] = useState<"loading" | "ready" | "missing" | "error">(
    "loading",
  );
  const [detail, setDetail] = useState<AccountDetailDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedWindow, setSelectedWindow] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const loadSeq = useRef(0);

  // explicit promise callbacks: state writes land in .then/.catch callbacks
  // (the react-hooks set-state-in-effect rule cannot follow async/await)
  const reload = useCallback(() => {
    loadSeq.current += 1;
    const seq = loadSeq.current;
    return ipc
      .getAccount(accountId)
      .then((value): void => {
        if (loadSeq.current !== seq) return;
        setLoadError(null);
        setPhase("ready");
        setDetail(value);
        setSelectedWindow((current) => {
          if (
            current &&
            value.snapshot?.windows.some(
              (window) => window.windowId === current,
            )
          ) {
            return current;
          }
          const known = value.snapshot?.windows.find(
            (window) => window.remainingPercent !== null,
          );
          return (
            known?.windowId ?? value.snapshot?.windows[0]?.windowId ?? null
          );
        });
      })
      .catch((reason: unknown): void => {
        if (loadSeq.current !== seq) return;
        setDetail(null);
        setLoadError(errorMessage(reason));
        setPhase(
          errorCode(reason) === "account_not_found" ? "missing" : "error",
        );
      });
  }, [accountId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // the backend announces finished refreshes with quota://updated — reload the
  // detail snapshot too, or the page would keep showing the pre-refresh data
  useEffect(() => {
    let dispose: (() => void) | undefined;
    let active = true;
    ipc
      .onRefresh(() => {
        void reload();
      })
      .then((unlisten) => {
        if (active) dispose = unlisten;
        else unlisten();
      });
    return () => {
      active = false;
      dispose?.();
    };
  }, [reload]);

  if (phase === "loading") {
    return (
      <div className="empty-state" role="status">
        <strong>{pick(copy.loading, language)}</strong>
      </div>
    );
  }

  if (phase === "missing") {
    return (
      <div className="empty-state" role="status">
        <div className="empty-state-mark" aria-hidden="true">
          ◇
        </div>
        <strong>{pick(copy.accountNotFound, language)}</strong>
        <p>{pick(copy.accountNotFoundBody, language)}</p>
        <button className="empty-state-action" onClick={onBack}>
          {pick(copy.backToDashboard, language)}
        </button>
      </div>
    );
  }

  if (phase === "error" || detail === null) {
    return (
      <div className="empty-state" role="alert">
        <strong>{pick(copy.detailLoadError, language)}</strong>
        <p>{loadError ?? pick(copy.detailLoadError, language)}</p>
        <button className="empty-state-action" onClick={onBack}>
          {pick(copy.backToDashboard, language)}
        </button>
      </div>
    );
  }

  const summary = detail.summary;
  const snapshot = detail.snapshot;
  const evidence = detail.evidence;
  const windows = snapshot?.windows ?? [];
  const balances = snapshot?.balances ?? [];
  const markClass = markClassFor(summary.providerId, summary.providerName);
  const sourceKind =
    snapshot?.source ??
    (summary.providerId === "demo" ? "demo" : "official_api");
  const sourceText = snapshot
    ? sourceLabel(
        {
          accountId: summary.accountId,
          providerName: summary.providerName,
          alias: summary.alias,
          snapshot,
        },
        evidence?.status,
        language,
      )
    : "—";
  const low =
    snapshot !== null &&
    snapshot.windows.some((window) => isLowWindow(window, threshold));

  // value cell text — unknown renders "—" (R2 acceptance: 未知=—)
  const cellText = (window: QuotaWindow, side: QuotaView): string => {
    const amount = side === "remaining" ? window.remaining : window.used;
    const percent =
      side === "remaining" ? window.remainingPercent : window.usedPercent;
    return amount !== null || percent !== null
      ? windowValueText(window, side, language, strings)
      : "—";
  };

  const selected =
    windows.find((window) => window.windowId === selectedWindow) ?? windows[0];

  const switchTab = (next: string) => {
    setSelectedWindow(next);
  };
  const onTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = windows[(index + delta + windows.length) % windows.length];
    switchTab(next.windowId);
    document.getElementById(`detail-tab-${next.windowId}`)?.focus();
  };

  const rename = async () => {
    setRenameBusy(true);
    setRenameError(null);
    try {
      await ipc.updateAccount(summary.accountId, {
        alias: renameValue.trim() || null,
        enabled: null,
      });
      await onChanged();
      await reload();
      setRenameOpen(false);
    } catch (reason) {
      setRenameError(errorMessage(reason));
    } finally {
      setRenameBusy(false);
    }
  };

  const toggleEnabled = async () => {
    setToggleBusy(true);
    try {
      await ipc.updateAccount(summary.accountId, {
        alias: null,
        enabled: !summary.enabled,
      });
      await onChanged();
      await reload();
    } finally {
      setToggleBusy(false);
    }
  };

  const remove = async () => {
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      if (!(await ipc.removeAccount(summary.accountId))) {
        throw new Error("Account was not removed");
      }
      await onChanged();
      onBack();
    } catch (reason) {
      setRemoveError(errorMessage(reason));
    } finally {
      setRemoveBusy(false);
    }
  };

  const mark = (
    <span
      className={markClass ? `provider-mark ${markClass}` : "provider-mark"}
      aria-hidden="true"
    >
      {markLetterFor(summary.providerName)}
    </span>
  );

  // prototype views.js:631-646 — the balance chip rides the identity row's
  // top-right (.detail-head is space-between), never inside the note
  const balanceChip =
    snapshot?.balanceSufficient === true ? (
      <span className="chip green">
        <Check size={11} aria-hidden="true" />
        {pick(copy.fundsAvailable, language)}
      </span>
    ) : snapshot?.balanceSufficient === false ? (
      <span className="chip amber">
        {pick(copy.balanceInsufficientValue, language)}
      </span>
    ) : null;

  const identityHead = (
    <div className="detail-head">
      <div className="detail-id">
        {mark}
        <div>
          <h2>{summary.providerName}</h2>
          <div className="sub">
            <span className="alias">{summary.alias}</span>
            <span aria-hidden="true">·</span>
            <span>{sourceText}</span>
            {snapshot && (
              <span
                className={`status-pill ${accountStatus({ accountId: summary.accountId, providerName: summary.providerName, alias: summary.alias, snapshot })}`}
              >
                {statusLabel(
                  accountStatus({
                    accountId: summary.accountId,
                    providerName: summary.providerName,
                    alias: summary.alias,
                    snapshot,
                  }),
                  language,
                )}
              </span>
            )}
          </div>
        </div>
      </div>
      {balanceChip}
    </div>
  );

  const heroWindows =
    windows.length > 0 && selected ? (
      <>
        <div className="detail-head">
          <div className="detail-id">
            {mark}
            <div>
              <h2>{summary.providerName}</h2>
              <div className="sub">
                <span className="alias">{summary.alias}</span>
                <span aria-hidden="true">·</span>
                <span>{sourceText}</span>
                <span
                  className={`status-pill ${accountStatus({
                    accountId: summary.accountId,
                    providerName: summary.providerName,
                    alias: summary.alias,
                    snapshot: snapshot!,
                  })}`}
                >
                  {statusLabel(
                    accountStatus({
                      accountId: summary.accountId,
                      providerName: summary.providerName,
                      alias: summary.alias,
                      snapshot: snapshot!,
                    }),
                    language,
                  )}
                </span>
              </div>
            </div>
          </div>
          {windows.length > 1 && (
            <div
              className="segmented"
              role="tablist"
              aria-label={pick(copy.selectWindow, language)}
            >
              {windows.map((window, index) => (
                <button
                  key={window.windowId}
                  id={`detail-tab-${window.windowId}`}
                  type="button"
                  role="tab"
                  aria-selected={window.windowId === selected.windowId}
                  tabIndex={window.windowId === selected.windowId ? 0 : -1}
                  className={
                    window.windowId === selected.windowId ? "active" : ""
                  }
                  onClick={() => switchTab(window.windowId)}
                  onKeyDown={(event) => onTabKeyDown(event, index)}
                >
                  {quotaLabel(window, language)}
                </button>
              ))}
            </div>
          )}
        </div>
        {(() => {
          const percent =
            view === "remaining"
              ? selected.remainingPercent
              : selected.usedPercent;
          const unknown = percent === null;
          return (
            <div className="detail-figure">
              <div
                className={
                  unknown
                    ? "detail-big is-unknown num"
                    : low
                      ? "detail-big is-low num"
                      : "detail-big num"
                }
              >
                {unknown ? (
                  "—"
                ) : (
                  <>
                    <span
                      className="detail-val"
                      data-count={Math.round(percent)}
                    >
                      {Math.round(percent)}
                    </span>
                    <span className="pct">%</span>
                  </>
                )}
              </div>
              <div className="detail-note">
                <strong>
                  {detailNoteLine(
                    quotaLabel(selected, language),
                    view,
                    language,
                  )}
                </strong>
                <span>{cellText(selected, view)}</span>
                {low && (
                  <div className="chips">
                    <span className="chip">
                      {heroLowChip(threshold, language)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
        <DetailDots
          value={
            view === "remaining"
              ? selected.remainingPercent
              : selected.usedPercent
          }
          low={low}
        />
        <div className="detail-meta-grid">
          <div className="detail-meta-cell">
            <span>{strings.remaining}</span>
            <strong>{cellText(selected, "remaining")}</strong>
          </div>
          <div className="detail-meta-cell">
            <span>{strings.used}</span>
            <strong>{cellText(selected, "used")}</strong>
          </div>
          <div className="detail-meta-cell">
            <span>
              {selected.nextRecoveryAt ? strings.nextRecovery : strings.resets}
            </span>
            <strong>
              {selected.nextRecoveryAt
                ? localTime(selected.nextRecoveryAt, language)
                : selected.resetAt
                  ? localTime(selected.resetAt, language)
                  : "—"}
            </strong>
          </div>
        </div>
      </>
    ) : (
      identityHead
    );

  const currencyRows = balanceRows(balances);
  const heroBalances =
    windows.length > 0 ? null : (
      <>
        {identityHead}
        <div className="detail-figure">
          <div className="detail-big num">
            <span className="detail-val">
              {currencyRows.length
                ? moneyText(currencyRows[0].total.amount, currencyRows[0].code)
                : "—"}
            </span>
          </div>
          <div className="detail-note">
            <strong>
              {currencyRows.length
                ? `${pick(copy.available, language)} · ${currencyRows[0].code}`
                : pick(copy.balance, language)}
            </strong>
            <span>{pick(copy.balancesApartFromQuota, language)}</span>
          </div>
        </div>
        <div className="balance-pairs">
          {currencyRows.map((row) => (
            <div className="balance-currency" key={row.code}>
              <div className="balance-currency-head">
                <span>{row.code}</span>
                <strong>{moneyText(row.total.amount, row.code)}</strong>
              </div>
              <div className="balance-split">
                {row.splits.length ? (
                  row.splits.map((split) => (
                    <span key={`${row.code}-${split.kind ?? "balance"}`}>
                      {balanceKindLabel(split.kind, language, strings)}
                      <strong>{moneyText(split.amount, row.code)}</strong>
                    </span>
                  ))
                ) : (
                  <span>
                    {balanceKindLabel(row.total.kind, language, strings)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="detail-meta-grid">
          <div className="detail-meta-cell">
            <span>{pick(copy.currenciesLabel, language)}</span>
            <strong>
              {currencyRows.map((row) => row.code).join(" · ") || "—"}
            </strong>
          </div>
          <div className="detail-meta-cell">
            <span>{pick(copy.quotaPercentage, language)}</span>
            <strong>{pick(copy.notApplicable, language)}</strong>
          </div>
          <div className="detail-meta-cell">
            <span>{pick(copy.apiAvailability, language)}</span>
            <strong>
              {snapshot?.balanceSufficient === true
                ? pick(copy.balanceSufficientValue, language)
                : snapshot?.balanceSufficient === false
                  ? pick(copy.balanceInsufficientValue, language)
                  : pick(copy.notReported, language)}
            </strong>
          </div>
        </div>
      </>
    );

  return (
    <>
      <div className="detail-grid">
        <div className="detail-main">
          <section className="card detail-hero" data-enter>
            {windows.length > 0 ? heroWindows : heroBalances}
          </section>
          {windows.length > 0 ? (
            <section className="card panel-card" data-enter>
              <div className="panel-title">
                <h3>{pick(copy.windowDetails, language)}</h3>
                <span className="meta">
                  {windowsCount(windows.length, language)}
                </span>
              </div>
              <div>
                {windows.map((window) => {
                  const percent =
                    view === "remaining"
                      ? window.remainingPercent
                      : window.usedPercent;
                  const windowLow = isLowWindow(window, threshold);
                  return (
                    <div
                      className="window-item"
                      key={`${window.windowId}-${window.label}`}
                    >
                      <div className="wi-top">
                        <span className="wi-name">
                          {quotaLabel(window, language)}
                        </span>
                        <span
                          className={
                            percent === null
                              ? "wi-val num unknown"
                              : windowLow
                                ? "wi-val num low"
                                : "wi-val num"
                          }
                        >
                          {percent === null
                            ? "—"
                            : `${Number(percent.toFixed(1))}%`}
                        </span>
                      </div>
                      <div
                        className={
                          percent === null
                            ? "meter unknown"
                            : windowLow
                              ? "meter low"
                              : "meter"
                        }
                      >
                        <span
                          style={{
                            width:
                              percent === null
                                ? 0
                                : `${Math.max(2, Math.round(percent))}%`,
                          }}
                        />
                      </div>
                      <div className="wi-sub">
                        {periodWord(window.period.kind, language)} ·{" "}
                        {cellText(window, view)}
                      </div>
                      <div className="wi-fields">
                        <div className="wi-field">
                          <span>{strings.used}</span>
                          <strong>{cellText(window, "used")}</strong>
                        </div>
                        <div className="wi-field">
                          <span>{strings.remaining}</span>
                          <strong>{cellText(window, "remaining")}</strong>
                        </div>
                        <div className="wi-field">
                          <span>{pick(copy.limitLabel, language)}</span>
                          <strong>{window.limit ?? "—"}</strong>
                        </div>
                        <div className="wi-field">
                          <span>{pick(copy.interval, language)}</span>
                          <strong>{periodText(window, language)}</strong>
                        </div>
                        <div className="wi-field">
                          <span>{strings.resets}</span>
                          <strong>
                            {window.resetAt
                              ? localTime(window.resetAt, language)
                              : "—"}
                          </strong>
                        </div>
                        <div className="wi-field">
                          <span>{strings.nextRecovery}</span>
                          <strong>
                            {window.nextRecoveryAt
                              ? localTime(window.nextRecoveryAt, language)
                              : "—"}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className="card panel-card" data-enter>
              <div className="panel-title">
                <h3>{pick(copy.dataNotes, language)}</h3>
              </div>
              <div>
                <div className="info-row">
                  <span className="ir-label">
                    <KeyRound size={15} aria-hidden="true" />
                    {pick(copy.balanceComposition, language)}
                  </span>
                  <span className="ir-val muted">
                    {pick(copy.availableIncludesGranted, language)}
                  </span>
                </div>
                <div className="info-row">
                  <span className="ir-label">
                    <Info size={15} aria-hidden="true" />
                    {pick(copy.percentagesNote, language)}
                  </span>
                  <span className="ir-val muted">
                    {pick(copy.balanceNotCreditQuota, language)}
                  </span>
                </div>
                <div className="info-row">
                  <span className="ir-label">
                    <ShieldCheck size={15} aria-hidden="true" />
                    {pick(copy.requestScope, language)}
                  </span>
                  <span className="ir-val muted">
                    {pick(copy.getBalanceOnly, language)}
                  </span>
                </div>
              </div>
            </section>
          )}
        </div>
        <aside className="detail-side">
          <section className="card panel-card" data-enter>
            <div className="panel-title">
              <h3>{pick(copy.sourceFreshness, language)}</h3>
            </div>
            <div>
              <div className="info-row">
                <span className="ir-label">
                  <Database size={15} aria-hidden="true" />
                  {pick(copy.source, language)}
                </span>
                <span className="ir-val">{sourceText}</span>
              </div>
              <div className="info-row">
                <span className="ir-label">
                  <ShieldCheck size={15} aria-hidden="true" />
                  {pick(copy.evidence, language)}
                </span>
                <span className="ir-val">
                  {evidenceText(sourceKind, evidence?.status, language)}
                </span>
              </div>
              <div className="info-row">
                <span className="ir-label">
                  <Clock size={15} aria-hidden="true" />
                  {pick(copy.lastSuccess, language)}
                </span>
                <span className="ir-val">
                  {snapshot ? (
                    <>
                      <span>{agoLabel(snapshot.observedAt, language)}</span>
                      <span className="muted">
                        {localTime(snapshot.observedAt, language)}
                      </span>
                    </>
                  ) : (
                    "—"
                  )}
                </span>
              </div>
              <div className="info-row">
                <span className="ir-label">
                  <RefreshCw size={15} aria-hidden="true" />
                  {pick(copy.interval, language)}
                </span>
                <span className="ir-val">
                  {pick(copy.manualInterval, language)}
                </span>
              </div>
              <div className="info-row">
                <span className="ir-label">
                  <Wifi size={15} aria-hidden="true" />
                  {pick(copy.freshnessLabel, language)}
                </span>
                <span className="ir-val">
                  <span
                    className={
                      refreshStatus?.stale
                        ? "status-pill stale"
                        : "status-pill normal"
                    }
                  >
                    {refreshStatus?.stale
                      ? pick(copy.stale, language)
                      : pick(copy.fresh, language)}
                  </span>
                </span>
              </div>
              <div className="info-row">
                <span className="ir-label">
                  <Info size={15} aria-hidden="true" />
                  {pick(copy.lastError, language)}
                </span>
                <span className="ir-val muted">
                  {refreshStatus?.error?.message ??
                    pick(copy.noneValue, language)}
                </span>
              </div>
            </div>
          </section>
          <section className="card panel-card" data-enter>
            <div className="panel-title">
              <h3>{pick(copy.accountActions, language)}</h3>
            </div>
            <div className="action-stack">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={refreshStatus?.inFlight ?? false}
                onClick={onRefresh}
              >
                <RefreshCw size={15} aria-hidden="true" />
                {refreshStatus?.inFlight
                  ? pick(copy.refreshingNow, language)
                  : pick(copy.refreshNow, language)}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setRenameValue(summary.alias);
                  setRenameError(null);
                  setRenameOpen(true);
                }}
              >
                <Pencil size={15} aria-hidden="true" />
                {pick(copy.renameAlias, language)}
              </button>
              <div className="switch-row">
                <div className="txt">
                  <strong>{pick(copy.enabledAccount, language)}</strong>
                  <span>{pick(copy.skipScheduledRefreshes, language)}</span>
                </div>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-checked={summary.enabled}
                  aria-label={pick(copy.enabledAccount, language)}
                  disabled={toggleBusy}
                  onClick={() => void toggleEnabled()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      void toggleEnabled();
                    }
                  }}
                />
              </div>
              <p className="danger-hint">
                {pick(copy.removeDangerHint, language)}
              </p>
              <button
                type="button"
                className="btn btn-danger-soft"
                onClick={() => {
                  setRemoveError(null);
                  setRemoveOpen(true);
                }}
              >
                <Trash size={15} aria-hidden="true" />
                {pick(copy.remove_account, language)}
              </button>
            </div>
          </section>
        </aside>
      </div>

      <Modal
        open={renameOpen}
        label={pick(copy.renameAlias, language)}
        labelledBy="rename-title-detail"
        onClose={() => setRenameOpen(false)}
      >
        <h3 id="rename-title-detail">{pick(copy.renameAlias, language)}</h3>
        <label className="rename-field">
          <span>{pick(copy.account_alias, language)}</span>
          <input
            className="input"
            type="text"
            value={renameValue}
            maxLength={100}
            onChange={(event) => setRenameValue(event.target.value)}
          />
        </label>
        {renameError && (
          <p className="modal-error" role="alert">
            {renameError}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setRenameOpen(false)}
            disabled={renameBusy}
          >
            {pick(copy.cancel, language)}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void rename()}
            disabled={renameBusy}
          >
            {pick(copy.save, language)}
          </button>
        </div>
      </Modal>

      <Modal
        open={removeOpen}
        label={pick(copy.remove_account, language)}
        labelledBy="remove-title-detail"
        onClose={() => setRemoveOpen(false)}
      >
        {/* R1 F25/F26 modal shape: named heading + account identity, secondary
            cancel, solid danger confirm with the trash icon */}
        <h3 id="remove-title-detail">{pick(copy.remove_account, language)}</h3>
        <p>
          {pick(copy.remove, language)}
          <strong>{`${summary.providerName} · ${summary.alias}`}</strong>
          {pick(copy.its_local_snapshot_and_the_key_in_the_system, language)}
        </p>
        {removeError && (
          <p className="modal-error" role="alert">
            {removeError}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setRemoveOpen(false)}
            disabled={removeBusy}
          >
            {pick(copy.cancel, language)}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => void remove()}
            disabled={removeBusy}
          >
            <Trash size={15} aria-hidden="true" />
            {removeBusy
              ? pick(copy.removing, language)
              : pick(copy.confirm_removal, language)}
          </button>
        </div>
      </Modal>
    </>
  );
}
