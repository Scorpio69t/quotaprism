import { useRef } from "react";
import type { Overview } from "../generated/types";
import {
  copy,
  heroFootCounts,
  heroLowChip,
  pick,
  providerShortName,
  quotaShortLabel,
  type Language,
} from "../i18n";
import {
  focusWindow,
  heroWindowRows,
  isLowWindow,
  quotaLabel,
  windowValueText,
  type QuotaView,
} from "../accountStatus";
import type { ValueStrings } from "../accountStatus";
import { DotChart, type DotColumn } from "./DotChart";

type HeroCardProps = {
  overview: Overview;
  view: QuotaView;
  onViewChange: (view: QuotaView) => void;
  language: Language;
  valueStrings: ValueStrings;
  /** Window-memory low threshold (R4). */
  threshold: number;
  onAddAccount: () => void;
  onLoadDemo: () => void;
};

/**
 * Hero quota-focus card (views.js renderHero): kicker + preview chip, the
 * remaining/used segmented control (role=tablist), the 64px focus number with
 * account and window context, the 6×8 dot chart and the footnote. With no
 * accounts it renders the hero empty state (views.js:212-228).
 */
export function HeroCard({
  overview,
  view,
  onViewChange,
  language,
  valueStrings,
  threshold,
  onAddAccount,
  onLoadDemo,
}: HeroCardProps) {
  const tabRefs = useRef<Record<QuotaView, HTMLButtonElement | null>>({
    remaining: null,
    used: null,
  });

  const accounts = overview.accounts;
  const focus = focusWindow(accounts, view);
  const rows = heroWindowRows(accounts, view);
  const hasDemo = accounts.some(
    (account) => account.snapshot.source === "demo",
  );
  const isLow = focus !== null && isLowWindow(focus.window, threshold);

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

  const columns: DotColumn[] = rows.slice(0, 6).map((row) => {
    const low = isLowWindow(row.window, threshold);
    const isFocus =
      focus !== null &&
      focus.account.accountId === row.account.accountId &&
      focus.window.windowId === row.window.windowId;
    return {
      key: `${row.account.accountId}-${row.window.windowId}`,
      // F15: two-line short caption under each column (window over provider);
      // the full label stays on the column title and in the hero focus block
      windowLabel: quotaShortLabel(
        row.window.windowId,
        quotaLabel(row.window, language),
        language,
      ),
      providerLabel: providerShortName(row.account.providerName, language),
      value: row.value,
      low,
      focus: isFocus,
    };
  });

  return (
    <section
      className="hero"
      data-enter
      aria-label={pick(copy.quota_focus, language)}
    >
      <div className="hero-head">
        <div className="kicker">
          {pick(copy.quota_focus, language)}
          <span className="chip">
            {hasDemo
              ? pick(copy.demo_preview, language)
              : pick(copy.local_overview_2, language)}
          </span>
        </div>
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
      </div>
      {accounts.length === 0 ? (
        <div className="hero-empty">
          <div>
            <h2>{pick(copy.emptyHeroTitle, language)}</h2>
            <p>{pick(copy.emptyHeroBody, language)}</p>
          </div>
          <div className="empty-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onAddAccount}
            >
              <span aria-hidden="true">+</span>
              {pick(copy.addAccount, language)}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onLoadDemo}
            >
              {pick(copy.loadDemo, language)}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="hero-body">
            <div className="hero-focus">
              {focus === null ? (
                <>
                  <div className="hero-number is-unknown num">—</div>
                  <div className="hero-meta">
                    <div className="hero-account">
                      {pick(copy.no_window_reports_this_value, language)}
                    </div>
                    <div className="hero-window">
                      {pick(
                        copy.unknown_is_not_zero_stays_as_until_the_provi,
                        language,
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* split spans keep "12%" out of exact text matching (rows own those) */}
                  <div className="hero-number num">
                    <span
                      className="hero-val"
                      data-count={Math.round(focus.value)}
                    >
                      {Math.round(focus.value)}
                    </span>
                    <span className="pct">%</span>
                  </div>
                  <div className="hero-meta">
                    {/* F16 (views.js:250): name as text, alias in its own
                        styled span */}
                    <div className="hero-account">
                      {focus.account.providerName}{" "}
                      <span className="alias">{focus.account.alias}</span>
                    </div>
                    <div className="hero-window">
                      {`${quotaLabel(focus.window, language)} · ${windowValueText(focus.window, view, language, valueStrings)}`}
                      {isLow && (
                        <span className="chip">
                          {heroLowChip(threshold, language)}
                        </span>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
            <DotChart columns={columns} language={language} />
          </div>
          <div className="hero-foot">
            <span
              title={pick(
                copy.one_column_per_window_dots_scale_with_share_,
                language,
              )}
            >
              {pick(copy.dots_one_column_per_window_2_1_each, language)}
            </span>
            <span>
              {heroFootCounts(rows.length, accounts.length, language)}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
