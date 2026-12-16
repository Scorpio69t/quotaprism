import { Search, SlidersHorizontal, X } from "lucide-react";
import type { ReactNode } from "react";
import type { AccountSnapshot } from "../generated/types";
import { copy, noMatch, pick, type Language } from "../i18n";
import type { EvidenceStatus, QuotaView, ValueStrings } from "../accountStatus";
import { AccountRow } from "./AccountRow";

export type AccountSort = "default" | "lowest";

type AccountListProps = {
  /** Filtered + sorted rows (visibility filter never reorders). */
  accounts: Array<{ account: AccountSnapshot }>;
  /** Unfiltered account count for the count badge. */
  total: number | string;
  query: string;
  onClearQuery: () => void;
  accountSort: AccountSort;
  onAccountSortChange: (sort: AccountSort) => void;
  language: Language;
  view: QuotaView;
  strings: ValueStrings & {
    balance: string;
    source: string;
    lowRemaining: string;
    nextRecovery: string;
    resets: string;
    updated: string;
  };
  threshold: number;
  evidenceFor: (account: AccountSnapshot) => EvidenceStatus | undefined;
  markClassFor: (account: AccountSnapshot) => string;
  removable: boolean;
  onRemoved: () => void | Promise<void>;
  onOpenDetail: (accountId: string) => void;
  /** Live status line (awaiting data / needs attention / …). */
  status: ReactNode;
};

/**
 * Account list (views.js renderDashboard:479-495): 「账户」 heading with count
 * badge, the clear-filter chip while a search query is active (filterChipHtml
 * semantics — clearing restores the full list) and the sort select pill, then
 * the single-layer rows. A query that matches nothing gets the prototype's
 * no-results line (F18, views.js:471-474) — never a silently empty list.
 */
export function AccountList({
  accounts,
  total,
  query,
  onClearQuery,
  accountSort,
  onAccountSortChange,
  language,
  view,
  strings,
  threshold,
  evidenceFor,
  markClassFor,
  removable,
  onRemoved,
  onOpenDetail,
  status,
}: AccountListProps) {
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>
            {pick(copy.accounts, language)}{" "}
            <span className="count-badge">{total}</span>
          </h2>
          <p>{pick(copy.all_your_limits_in_one_place, language)}</p>
        </div>
        <div className="section-status" role="status" aria-live="polite">
          {status}
        </div>
      </div>
      <div className="list-controls">
        <span id="filter-slot">
          {query.trim() !== "" && (
            <button
              type="button"
              className="chip brand"
              title={pick(copy.clear_filter, language)}
              onClick={onClearQuery}
            >
              <Search size={11} aria-hidden="true" />
              {query}
              <X size={11} aria-hidden="true" />
            </button>
          )}
        </span>
        <label className="select-pill">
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
      <div className="account-list">
        {accounts.length === 0 && query.trim() !== "" ? (
          <div className="no-results">{noMatch(query, language)}</div>
        ) : (
          accounts.map(({ account }) => (
            <AccountRow
              key={account.accountId}
              account={account}
              view={view}
              language={language}
              strings={strings}
              threshold={threshold}
              evidence={evidenceFor(account)}
              markClass={markClassFor(account)}
              removable={removable}
              onRemoved={onRemoved}
              onOpenDetail={() => onOpenDetail(account.accountId)}
            />
          ))
        )}
      </div>
    </>
  );
}
