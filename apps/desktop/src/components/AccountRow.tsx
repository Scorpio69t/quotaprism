import { Fragment, useState } from "react";
import { ChevronRight, Clock, Trash } from "lucide-react";
import type { AccountSnapshot, QuotaWindow } from "../generated/types";
import { ipc } from "../ipc";
import {
  moneyText,
  agoLabel,
  copy,
  localeFor,
  periodWords,
  pick,
  type Language,
} from "../i18n";
import { Modal } from "./Modal";
import {
  accountStatus,
  balanceLabel,
  isLowWindow,
  markLetterFor,
  quotaLabel,
  sourceLabel,
  sourceTagClass,
  statusLabel,
  windowValueText,
  type EvidenceStatus,
  type QuotaView,
  type ValueStrings,
} from "../accountStatus";

function localTime(value: string, language: Language): string {
  return new Intl.DateTimeFormat(localeFor(language), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

/** Unified period words (F19): periodWords is the only source. */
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

type AccountRowProps = {
  account: AccountSnapshot;
  view: QuotaView;
  language: Language;
  strings: ValueStrings & {
    balance: string;
    source: string;
    lowRemaining: string;
    nextRecovery: string;
    resets: string;
    updated: string;
  };
  evidence: EvidenceStatus | undefined;
  markClass: string;
  /** Window-memory low threshold (R4): never hardcoded. */
  threshold: number;
  removable: boolean;
  onRemoved: () => void | Promise<void>;
  /** Open the account detail page (row [›] or the expanded-region entry). */
  onOpenDetail: () => void;
};

/**
 * Single-layer account list row (DESIGN.md:59): mark · name/alias · source |
 * window lines with meters | primary value + value text | status pill /
 * updated | chevron. The 6-track grid follows the prototype
 * app.css:1339 — no .row-main wrapper, so compact sizes can drop the value
 * column and merge the big value into the quota line (F12/F13/F23).
 * Expanded via aria-expanded shows every window, the source and the
 * observedAt (UTC → local). Balances stay per kind + currency with no meters
 * or percentages.
 */
export function AccountRow({
  account,
  view,
  language,
  strings,
  evidence,
  markClass,
  threshold,
  removable,
  onRemoved,
  onOpenDetail,
}: AccountRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const detailsId = `details-${account.accountId}`;
  const isDemo = account.snapshot.source === "demo";
  const status = accountStatus(account);
  const source = sourceLabel(account, evidence, language);
  const windows = account.snapshot.windows;
  // primary window (data.js primaryWindow): first window with known remaining.
  const primaryIndex = (() => {
    const known = windows.findIndex(
      (window) => window.remainingPercent !== null,
    );
    return known >= 0 ? known : windows.length ? 0 : -1;
  })();
  const primary: QuotaWindow | null =
    primaryIndex >= 0 ? windows[primaryIndex] : null;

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
          ? pick(copy.account_removed_but_the_window_could_not_upd, language)
          : pick(copy.could_not_fully_remove_the_account_check_you, language),
      );
    } finally {
      setRemoving(false);
    }
  };

  return (
    <article
      className={status === "low" ? "account-row is-low" : "account-row"}
      id={`account-${account.accountId}`}
      data-enter
    >
      <div className="row-head">
        <button
          type="button"
          className="provider-toggle"
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={`${expanded ? pick(copy.hide, language) : pick(copy.show, language)} ${pick(copy.details_for, language)} ${account.providerName}, ${account.alias}`}
          onClick={() => setExpanded(!expanded)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setExpanded((open) => !open);
            }
          }}
        >
          <span className="row-grid">
            <span
              className={
                markClass ? `provider-mark ${markClass}` : "provider-mark"
              }
              aria-hidden="true"
            >
              {markLetterFor(account.providerName)}
            </span>
            <span className="row-id">
              <strong title={account.providerName}>
                {account.providerName}
              </strong>
              <span className="row-meta">
                <span className="row-alias" title={account.alias}>
                  {account.alias}
                </span>
                <span className="row-meta-sep" aria-hidden="true">
                  ·
                </span>
                <span
                  className={
                    sourceTagClass(evidence)
                      ? `src-tag ${sourceTagClass(evidence)}`
                      : "src-tag"
                  }
                >
                  {source}
                </span>
              </span>
            </span>
            <span className="row-quota">
              {windows.map((window, index) => {
                const percent =
                  view === "remaining"
                    ? window.remainingPercent
                    : window.usedPercent;
                const low = isLowWindow(window, threshold);
                const isPrimary = index === primaryIndex;
                // One line per window (DESIGN.md:59): label · period | meter | value.
                return (
                  <span
                    className={isPrimary ? "q-line is-primary" : "q-line"}
                    key={`${window.windowId}-${window.label}`}
                  >
                    <span className="q-label">
                      {/* label stays its own text node (exact-text queries) */}
                      <span>{quotaLabel(window, language)}</span>
                      <span> · {periodWord(window.period.kind, language)}</span>
                    </span>
                    {percent !== null ? (
                      <span
                        className="meter"
                        role="progressbar"
                        aria-label={`${quotaLabel(window, language)} ${view === "used" ? strings.used : strings.remaining}`}
                        aria-valuenow={percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span
                          className={low ? "meter-fill low" : "meter-fill"}
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                    ) : (
                      <span className="meter unknown" aria-hidden="true" />
                    )}
                    <span className="q-sub">
                      {/* F13: the big value merges into the primary line at
                        compact sizes (hidden at wide, where .row-val shows it).
                        Split spans keep "N%" unique to .row-big. */}
                      {isPrimary &&
                        (primary === null ? null : (
                          <span
                            className={
                              percent === null
                                ? "q-val num unknown"
                                : low
                                  ? "q-val num low"
                                  : "q-val num"
                            }
                            aria-hidden="true"
                          >
                            {percent === null ? (
                              "—"
                            ) : (
                              <>
                                <span>{Number(percent.toFixed(1))}</span>
                                <span className="pct">%</span>
                              </>
                            )}
                          </span>
                        ))}
                      <span className="q-sub-text">
                        {windowValueText(window, view, language, strings)}
                      </span>
                      {low && (
                        <span className="low-label">
                          {strings.lowRemaining}
                        </span>
                      )}
                    </span>
                  </span>
                );
              })}
            </span>
            <span className="row-val">
              {primary === null ? (
                <strong className="row-big num">—</strong>
              ) : (
                <>
                  {/* the one exact "N%" text node in a row (hero/dots/q-val
                    split theirs so exact-text queries stay unambiguous) */}
                  <strong className="row-big num">
                    {(() => {
                      const percent =
                        view === "remaining"
                          ? primary.remainingPercent
                          : primary.usedPercent;
                      return percent === null
                        ? "—"
                        : `${Number(percent.toFixed(1))}%`;
                    })()}
                  </strong>
                  <span className="row-delta">
                    {view === "used" ? strings.used : strings.remaining}
                  </span>
                </>
              )}
            </span>
            <span className="row-side">
              <span className={`status-pill ${status}`}>
                {statusLabel(status, language)}
              </span>
              {/* F22: relative freshness in the row; the absolute local time
                stays in the title and the expanded details */}
              <span
                className="row-updated"
                title={localTime(account.snapshot.observedAt, language)}
              >
                <Clock size={11} aria-hidden="true" />{" "}
                {agoLabel(account.snapshot.observedAt, language)}
              </span>
            </span>
          </span>
        </button>
        <button
          type="button"
          className="row-go"
          aria-label={pick(copy.viewDetails, language)}
          title={pick(copy.viewDetails, language)}
          onClick={onOpenDetail}
        >
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>

      {account.snapshot.balances.length > 0 && (
        <div className="balance-list">
          {account.snapshot.balances.map((balance) => (
            <div
              className="balance"
              key={`${balance.currency}-${balance.kind ?? "balance"}`}
            >
              <span>
                {balanceLabel(balance.kind, language, strings.balance)}
              </span>
              <span className="balance-val">
                <strong>
                  {balance.amount == null
                    ? pick(copy.notReported, language)
                    : moneyText(balance.amount, balance.currency)}
                </strong>
                {balance.amount != null && (
                  <small className="cur">{balance.currency}</small>
                )}
              </span>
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
            ? pick(copy.balance_sufficient_for_api_calls, language)
            : pick(copy.balance_insufficient_for_api_calls, language)}
          {account.snapshot.balances.length === 0 &&
            pick(copy.no_balance_reported, language)}
        </p>
      )}

      <div className="provider-details" id={detailsId} hidden={!expanded}>
        <div>
          <span>{strings.source}</span>
          {/* same evidence-tiered label as the row tag — never hardcode a tier */}
          <strong>{source}</strong>
        </div>
        {windows.map((window) => (
          <Fragment key={`${window.windowId}-${window.label}-details`}>
            <div>
              <span>{quotaLabel(window, language)}</span>
              <strong>{periodText(window, language)}</strong>
            </div>
            {window.nextRecoveryAt && (
              <div>
                <span>{strings.nextRecovery}</span>
                <strong>{localTime(window.nextRecoveryAt, language)}</strong>
              </div>
            )}
            {window.resetAt && (
              <div>
                <span>{strings.resets}</span>
                <strong>{localTime(window.resetAt, language)}</strong>
              </div>
            )}
          </Fragment>
        ))}
        <div>
          <span>{strings.updated}</span>
          <strong>{localTime(account.snapshot.observedAt, language)}</strong>
        </div>
        <div>
          {/* R2 entry for <=1240px (the [›] column is hidden there) — Tab
              reachable inside the expanded region */}
          <button type="button" className="detail-entry" onClick={onOpenDetail}>
            <ChevronRight size={13} aria-hidden="true" />
            {pick(copy.viewDetails, language)}
          </button>
        </div>
      </div>

      {removable && !isDemo && expanded && (
        <div className="account-removal">
          <button
            type="button"
            className="remove-button"
            onClick={() => setConfirming(true)}
          >
            {pick(copy.remove_account_2, language)}
          </button>
          {removeError && !confirming && (
            <p className="connect-error" role="alert">
              {removeError}
            </p>
          )}
        </div>
      )}
      <Modal
        open={confirming}
        label={pick(copy.remove_account, language)}
        labelledBy={`remove-title-${account.accountId}`}
        onClose={() => setConfirming(false)}
      >
        {/* prototype views.js:1327-1331 — named heading + the account identity
            so a mis-click can be caught before the wrong account is removed */}
        <h3 id={`remove-title-${account.accountId}`}>
          {pick(copy.remove_account, language)}
        </h3>
        <p>
          {pick(copy.remove, language)}
          <strong>{`${account.providerName} · ${account.alias}`}</strong>
          {pick(copy.its_local_snapshot_and_the_key_in_the_system, language)}
        </p>
        {removeError && (
          <p className="modal-error" role="alert">
            {removeError}
          </p>
        )}
        <div className="modal-actions">
          {/* F26 (views.js:1332-1335): secondary cancel, solid danger
              confirm with the trash icon — never a soft outline */}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setConfirming(false)}
            disabled={removing}
          >
            {pick(copy.cancel, language)}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => void remove()}
            disabled={removing}
          >
            <Trash size={15} aria-hidden="true" />
            {removing
              ? pick(copy.removing, language)
              : pick(copy.confirm_removal, language)}
          </button>
        </div>
      </Modal>
    </article>
  );
}
