import { useRef } from "react";
import type { Overview } from "../generated/types";
import { copy, pick, t, type Language } from "../i18n";
import {
  focusWindow,
  heroWindowRows,
  LOW_THRESHOLD,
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
  const isLow =
    focus !== null &&
    focus.window.remainingPercent !== null &&
    focus.window.remainingPercent <= LOW_THRESHOLD;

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
    const low =
      row.window.remainingPercent !== null &&
      row.window.remainingPercent <= LOW_THRESHOLD;
    const isFocus =
      focus !== null &&
      focus.account.accountId === row.account.accountId &&
      focus.window.windowId === row.window.windowId;
    return {
      key: `${row.account.accountId}-${row.window.windowId}`,
      label: `${quotaLabel(row.window, language)} · ${row.account.providerName.split(" ")[0]}`,
      value: row.value,
      low,
      focus: isFocus,
    };
  });

  return (
    <section
      className="hero"
      aria-label={t(language, "额度焦点", "Quota focus")}
    >
      <div className="hero-head">
        <div className="kicker">
          {t(language, "额度焦点", "Quota focus")}
          <span className="chip">
            {hasDemo
              ? t(language, "Demo 预览", "Demo preview")
              : t(language, "本地总览", "Local overview")}
          </span>
        </div>
        <div
          className="segmented"
          role="tablist"
          aria-label={t(language, "额度视图", "Quota view")}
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
                ? t(language, "剩余", "Remaining")
                : t(language, "已用", "Used")}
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
                      {t(
                        language,
                        "所有窗口的剩余与已用均未报告",
                        "No window reports this value",
                      )}
                    </div>
                    <div className="hero-window">
                      {t(
                        language,
                        "未知不等于零：保持 — 显示，等待供应商返回可用数据。",
                        "Unknown is not zero: stays as — until the provider reports a value.",
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* split spans keep "12%" out of exact text matching (rows own those) */}
                  <div className="hero-number num">
                    <span className="hero-val">{Math.round(focus.value)}</span>
                    <span className="pct">%</span>
                  </div>
                  <div className="hero-meta">
                    {/* one text node: provider names and aliases must stay unique
                    to the rows for exact-text queries */}
                    <div className="hero-account">
                      {`${focus.account.providerName} · ${focus.account.alias}`}
                    </div>
                    <div className="hero-window">
                      {`${quotaLabel(focus.window, language)} · ${windowValueText(focus.window, view, language, valueStrings)}`}
                      {isLow && (
                        <span className="chip">
                          {t(
                            language,
                            `低于 ${LOW_THRESHOLD}% 预警线`,
                            `Below ${LOW_THRESHOLD}% threshold`,
                          )}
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
              title={t(
                language,
                "每列一个窗口，点数与占比成正比（每点约 2.1%）",
                "One column per window; dots scale with share (~2.1% each)",
              )}
            >
              {t(
                language,
                "点阵 · 每列一个窗口 · 每点约 2.1%",
                "Dots · one column per window · ~2.1% each",
              )}
            </span>
            <span>
              {language === "zh"
                ? `${rows.length} 个窗口 · ${accounts.length} 个账户`
                : `${rows.length} ${rows.length === 1 ? "window" : "windows"} · ${accounts.length} ${accounts.length === 1 ? "account" : "accounts"}`}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
