import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
} from "lucide-react";
import { copy, pick, shellContexts, shellTitles, type Language } from "../i18n";
import { Popover } from "./Popover";
import type { ShellView } from "./IconRail";

/** One actionable low-quota alert for the notifications popover. */
export type LowAlert = {
  accountId: string;
  title: string;
  description: string;
};

type TopBarProps = {
  view: ShellView;
  language: Language;
  onLanguageChange: (language: Language) => void;
  theme: "system" | "light" | "dark";
  onThemeChange: (theme: "system" | "light" | "dark") => void;
  /** Quick dark/light switch; applied immediately. */
  onToggleTheme: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  lowAlerts: LowAlert[];
  onLocateAccount: (accountId: string) => void;
  onRefresh: () => void;
  refreshInFlight: boolean;
  hasDemo: boolean;
  hasReal: boolean;
  onAddAccount: () => void;
};

/**
 * Window top bar (DESIGN.md:56): page title + context subtitle on the left,
 * then 38px round icon buttons (search / notifications / refresh / theme) and
 * the white primary pill. Search filters the account list only; notification
 * entries locate an account row (no detail navigation).
 */
export function TopBar({
  view,
  language,
  onLanguageChange,
  theme,
  onThemeChange,
  onToggleTheme,
  query,
  onQueryChange,
  lowAlerts,
  onLocateAccount,
  onRefresh,
  refreshInFlight,
  hasDemo,
  hasReal,
  onAddAccount,
}: TopBarProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const title = pick(shellTitles[view], language);
  const resolvedDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      !window.matchMedia?.("(prefers-color-scheme: light)").matches);

  return (
    <header className="topbar">
      <div className="topbar-title">
        <h1>{title}</h1>
        <div className="topbar-sub">
          <nav
            className="breadcrumb"
            aria-label={pick(copy.breadcrumb, language)}
          >
            {pick(copy.workspace, language)} <span aria-hidden="true">/</span>{" "}
            <strong>{title}</strong>
          </nav>
          <span className="topbar-context">
            {pick(shellContexts[view], language)}
          </span>
          {hasDemo && (
            <span className="chip">
              <Sparkles size={11} aria-hidden="true" />
              {hasReal
                ? pick(copy.includes_demo, language)
                : pick(copy.demo_mode, language)}
            </span>
          )}
        </div>
      </div>
      <div className="top-actions">
        <label className="appearance-control">
          <span className="sr-only">{pick(copy.languageLabel, language)}</span>
          <select
            aria-label={pick(copy.languageLabel, language)}
            value={language}
            onChange={(event) =>
              onLanguageChange(event.target.value === "zh" ? "zh" : "en")
            }
          >
            <option value="en">
              {pick(copy.language_option_en, language)}
            </option>
            <option value="zh">
              {pick(copy.language_option_zh, language)}
            </option>
          </select>
        </label>
        <label className="appearance-control">
          <span className="sr-only">{pick(copy.themeLabel, language)}</span>
          <select
            aria-label={pick(copy.themeLabel, language)}
            value={theme}
            onChange={(event) => {
              const value = event.target.value;
              onThemeChange(
                value === "light"
                  ? "light"
                  : value === "dark"
                    ? "dark"
                    : "system",
              );
            }}
          >
            <option value="system">{pick(copy.themeSystem, language)}</option>
            <option value="light">{pick(copy.themeLight, language)}</option>
            <option value="dark">{pick(copy.themeDark, language)}</option>
          </select>
        </label>
        <Popover
          label={pick(copy.search_accounts, language)}
          open={searchOpen}
          onOpenChange={setSearchOpen}
          trigger={
            <button
              type="button"
              className={searchOpen ? "icon-btn active" : "icon-btn"}
              aria-label={pick(copy.search_accounts, language)}
            >
              <Search size={17} aria-hidden="true" />
            </button>
          }
        >
          <h3>{pick(copy.search_accounts, language)}</h3>
          <div className="search-field">
            <Search size={14} aria-hidden="true" />
            <input
              id="search-input"
              ref={searchInputRef}
              type="search"
              placeholder={pick(copy.filter_by_name_alias_or_source, language)}
              value={query}
              autoComplete="off"
              onChange={(event) => onQueryChange(event.target.value)}
            />
          </div>
          <p className="search-hint">
            {pick(copy.filters_account_cards_without_changing_sort, language)}
          </p>
        </Popover>
        <Popover
          label={pick(copy.notifications, language)}
          open={notifyOpen}
          onOpenChange={setNotifyOpen}
          trigger={
            <button
              type="button"
              className={notifyOpen ? "icon-btn active" : "icon-btn"}
              aria-label={pick(copy.notifications, language)}
              data-notify-trigger=""
            >
              <Bell size={17} aria-hidden="true" />
              {lowAlerts.length > 0 && <span className="notify-dot" />}
            </button>
          }
        >
          <h3>{pick(copy.quota_alerts, language)}</h3>
          {lowAlerts.length > 0 ? (
            lowAlerts.map((alert) => (
              <div className="notify-item" key={alert.accountId}>
                <AlertTriangle size={16} aria-hidden="true" />
                <div>
                  <strong>{alert.title}</strong>
                  <p>{alert.description}</p>
                  <button
                    type="button"
                    className="notify-action"
                    onClick={() => {
                      setNotifyOpen(false);
                      onLocateAccount(alert.accountId);
                    }}
                  >
                    {pick(copy.locate_account, language)}
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="popover-text">
              {pick(copy.no_quota_alerts_right_now, language)}
            </p>
          )}
        </Popover>
        <button
          type="button"
          className="icon-btn"
          title={
            hasReal
              ? pick(copy.refresh_accounts, language)
              : pick(copy.refresh_demo, language)
          }
          aria-label={
            hasReal
              ? pick(copy.refresh_accounts, language)
              : pick(copy.refresh_demo, language)
          }
          disabled={refreshInFlight}
          onClick={onRefresh}
        >
          <RefreshCw size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          title={pick(copy.toggle_theme, language)}
          aria-label={pick(copy.toggle_theme, language)}
          onClick={onToggleTheme}
        >
          {resolvedDark ? (
            <Sun size={17} aria-hidden="true" />
          ) : (
            <Moon size={17} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onAddAccount}
        >
          <Plus size={15} aria-hidden="true" />
          {pick(copy.addAccount, language)}
        </button>
      </div>
    </header>
  );
}
