import type { AccountSnapshot } from "../generated/types";
import { copy, pick, thresholdMeta, type Language } from "../i18n";
import {
  accountStatus,
  statusLabel,
  type AccountStatus,
  LOW_THRESHOLD,
} from "../accountStatus";

type StatusOverviewCardProps = {
  accounts: AccountSnapshot[];
  language: Language;
  /** Window-memory low threshold (R4); defaults to the 15% default. */
  threshold?: number;
};

const ORDER: AccountStatus[] = ["normal", "low", "unknown"];

/**
 * Status overview card (views.js renderStatusCard): the account-level statuses
 * counted with the shared accountStatus() rule chain — never re-derived here —
 * rendered as a three-segment distribution bar plus legend rows
 * [color dot · label · share · count].
 */
export function StatusOverviewCard({
  accounts,
  language,
  threshold = LOW_THRESHOLD,
}: StatusOverviewCardProps) {
  const counts: Record<AccountStatus, number> = {
    normal: 0,
    low: 0,
    unknown: 0,
  };
  for (const account of accounts) {
    counts[accountStatus(account, threshold)] += 1;
  }
  const total = Math.max(1, accounts.length);

  return (
    <section className="card status-card" data-enter>
      <div className="card-head">
        <h2>{pick(copy.status_overview, language)}</h2>
        <span className="meta">{thresholdMeta(threshold, language)}</span>
      </div>
      <div className="segbar" aria-hidden="true">
        {ORDER.filter((key) => counts[key] > 0).map((key) => (
          <span
            key={key}
            className={`s-${key}`}
            style={{ flex: counts[key] }}
          />
        ))}
      </div>
      <div className="segbar-legend">
        {ORDER.map((key) => (
          <div className="legend-row" key={key}>
            <span className={`legend-dot ${key}`} aria-hidden="true" />
            <div className="legend-text">
              <strong>{statusLabel(key, language)}</strong>
              {/* split spans: legend shares must not collide with the exact
                  "N%" text nodes owned by the account rows */}
              <span className="mono">
                <span>{Math.round((counts[key] / total) * 100)}</span>
                <span>%</span>
              </span>
            </div>
            <span className="legend-val">
              <b className="num">{counts[key]}</b>
              {pick(copy.copy, language)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
