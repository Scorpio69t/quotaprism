import { Search, SlidersHorizontal, X } from "lucide-react";
import type { ReactNode } from "react";
import type { AccountSnapshot } from "../generated/types";
import { t, type Language } from "../i18n";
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
    rolling: string;
    fixedPeriod: string;
    periodUnavailable: string;
    lowRemaining: string;
    nextRecovery: string;
    resets: string;
    updated: string;
  };
  evidenceFor: (account: AccountSnapshot) => EvidenceStatus | undefined;
  markClassFor: (account: AccountSnapshot) => string;
  removable: boolean;
  onRemoved: () => void | Promise<void>;
  /** Live status line (awaiting data / needs attention / …). */
  status: ReactNode;
};

/**
 * Account list (views.js renderDashboard:479-495): 「账户」 heading with count
 * badge, the clear-filter chip while a search query is active (filterChipHtml
 * semantics — clearing restores the full list) and the sort select pill, then
 * the single-layer rows.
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
  evidenceFor,
  markClassFor,
  removable,
  onRemoved,
  status,
}: AccountListProps) {
  return (
    <>
      <div className="section-heading">
        <div>
          <h2>
            {t(language, "账户", "Accounts")}{" "}
            <span className="count-badge">{total}</span>
          </h2>
          <p>
            {t(
              language,
              "把所有限制集中在一处",
              "All your limits, in one place",
            )}
          </p>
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
              title={t(language, "清除筛选", "Clear filter")}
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
            aria-label={t(language, "账户排序", "Sort accounts")}
            value={accountSort}
            onChange={(event) => {
              const value = event.target.value;
              if (value === "default" || value === "lowest") {
                onAccountSortChange(value);
              }
            }}
          >
            <option value="default">
              {t(language, "默认顺序", "Default order")}
            </option>
            <option value="lowest">
              {t(language, "最低剩余优先", "Lowest remaining first")}
            </option>
          </select>
          <span className="chev">▾</span>
        </label>
      </div>
      <div className="account-list">
        {accounts.map(({ account }) => (
          <AccountRow
            key={account.accountId}
            account={account}
            view={view}
            language={language}
            strings={strings}
            evidence={evidenceFor(account)}
            markClass={markClassFor(account)}
            removable={removable}
            onRemoved={onRemoved}
          />
        ))}
      </div>
    </>
  );
}
