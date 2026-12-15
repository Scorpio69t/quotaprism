import { Fragment, useState } from "react";
import { ChevronRight, Clock } from "lucide-react";
import type { AccountSnapshot, QuotaWindow } from "../generated/types";
import { ipc } from "../ipc";
import { t, type Language } from "../i18n";
import { Modal } from "./Modal";
import {
  accountStatus,
  balanceLabel,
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
  return new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function periodText(
  quota: QuotaWindow,
  language: Language,
  strings: { rolling: string; fixedPeriod: string; periodUnavailable: string },
): string {
  if (quota.period.kind === "rolling")
    return `${strings.rolling} · ${quota.period.seconds}${language === "zh" ? " 秒" : " seconds"}`;
  if (quota.period.kind === "fixed") return strings.fixedPeriod;
  return strings.periodUnavailable;
}

type AccountRowProps = {
  account: AccountSnapshot;
  view: QuotaView;
  language: Language;
  strings: ValueStrings & {
    balance: string;
    source: string;
    rolling: string;
    fixedPeriod: string;
    periodUnavailable: string;
    lowRemaining: string;
    nextRecovery: string;
    resets: string;
    updated: string;
  };
  evidence: EvidenceStatus | undefined;
  markClass: string;
  removable: boolean;
  onRemoved: () => void | Promise<void>;
};

/**
 * Single-layer account list row (DESIGN.md:59): mark · name/alias · source |
 * window lines with meters | primary value + value text | status pill /
 * updated | chevron. Expanded via aria-expanded shows every window, the source
 * and the observedAt (UTC → local). Balances stay per kind + currency with no
 * meters or percentages.
 */
export function AccountRow({
  account,
  view,
  language,
  strings,
  evidence,
  markClass,
  removable,
  onRemoved,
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
    <article
      className={status === "low" ? "account-row is-low" : "account-row"}
      id={`account-${account.accountId}`}
    >
      <button
        type="button"
        className="provider-toggle"
        aria-expanded={expanded}
        aria-controls={detailsId}
        aria-label={`${expanded ? (language === "zh" ? "隐藏" : "Hide") : language === "zh" ? "显示" : "Show"} ${language === "zh" ? "详情：" : "details for"} ${account.providerName}, ${account.alias}`}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="row-grid">
          <span
            className={
              markClass ? `provider-mark ${markClass}` : "provider-mark"
            }
            aria-hidden="true"
          >
            {account.providerName.charAt(0)}
          </span>
          <span className="row-id">
            <strong>{account.providerName}</strong>
            <span>
              <span className="row-alias">{account.alias}</span> ·{" "}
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
          <span className="row-main">
            <span className="row-quota">
              {windows.map((window, index) => {
                const percent =
                  view === "remaining"
                    ? window.remainingPercent
                    : window.usedPercent;
                const low =
                  window.remainingPercent !== null &&
                  window.remainingPercent <= 15;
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
                      <span>
                        {" "}
                        ·{" "}
                        {window.period.kind === "rolling"
                          ? language === "zh"
                            ? "滚动"
                            : "Rolling"
                          : window.period.kind === "fixed"
                            ? language === "zh"
                              ? "固定"
                              : "Fixed"
                            : language === "zh"
                              ? "未知"
                              : "Unknown"}
                      </span>
                      {/* per-window percent; the primary's duplicate .row-big is
                          split spans so this stays the only exact "N%" node */}
                      <strong className={low ? "q-pct warning-text" : "q-pct"}>
                        {percent === null
                          ? "—"
                          : `${Number(percent.toFixed(1))}%`}
                      </strong>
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
                  {/* split spans keep "N%" unique to .q-pct (exact-text queries) */}
                  <strong className="row-big num">
                    {(() => {
                      const percent =
                        view === "remaining"
                          ? primary.remainingPercent
                          : primary.usedPercent;
                      return percent === null ? (
                        "—"
                      ) : (
                        <>
                          <span>{Number(percent.toFixed(1))}</span>
                          <span className="pct">%</span>
                        </>
                      );
                    })()}
                  </strong>
                  <span className="row-delta">
                    {view === "used" ? strings.used : strings.remaining}
                  </span>
                </>
              )}
            </span>
          </span>
          <span className="row-side">
            <span className={`status-pill ${status}`}>
              {statusLabel(status, language)}
            </span>
            <span className="row-updated">
              <Clock size={11} aria-hidden="true" /> {strings.updated}{" "}
              {localTime(account.snapshot.observedAt, language)}
            </span>
          </span>
          <ChevronRight size={14} className="row-go" aria-hidden="true" />
        </span>
      </button>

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
          <span>{strings.source}</span>
          {/* same evidence-tiered label as the row tag — never hardcode a tier */}
          <strong>{source}</strong>
        </div>
        {windows.map((window) => (
          <Fragment key={`${window.windowId}-${window.label}-details`}>
            <div>
              <span>{quotaLabel(window, language)}</span>
              <strong>{periodText(window, language, strings)}</strong>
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
      </div>

      {removable && !isDemo && expanded && (
        <div className="account-removal">
          <button
            type="button"
            className="remove-button"
            onClick={() => setConfirming(true)}
          >
            {language === "zh" ? "删除账户" : "Remove account"}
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
        label={t(language, "移除账户", "Remove account")}
        labelledBy={`remove-title-${account.accountId}`}
        onClose={() => setConfirming(false)}
      >
        {/* prototype views.js:1327-1331 — named heading + the account identity
            so a mis-click can be caught before the wrong account is removed */}
        <h3 id={`remove-title-${account.accountId}`}>
          {t(language, "移除账户", "Remove account")}
        </h3>
        <p>
          {language === "zh" ? "确定移除 “" : "Remove “"}
          <strong>{`${account.providerName} · ${account.alias}`}</strong>
          {language === "zh"
            ? "” 吗？本地快照会被删除，系统凭据库中的密钥也会一并移除。"
            : "”? Its local snapshot and the key in the system credential store will be removed."}
        </p>
        {removeError && (
          <p className="modal-error" role="alert">
            {removeError}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setConfirming(false)}
            disabled={removing}
          >
            {t(language, "取消", "Cancel")}
          </button>
          <button
            type="button"
            className="btn btn-danger-soft btn-sm"
            onClick={() => void remove()}
            disabled={removing}
          >
            {removing
              ? t(language, "正在删除…", "Removing…")
              : t(language, "确认删除", "Confirm removal")}
          </button>
        </div>
      </Modal>
    </article>
  );
}
