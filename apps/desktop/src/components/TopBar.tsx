import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
} from "lucide-react";
import { copy, pick, shellContexts, shellTitles, type Language } from "../i18n";
import { Popover } from "./Popover";
import { killSpins, spin } from "../motion";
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
  theme: "system" | "light" | "dark";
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
  /** R2: account-detail mode — back button, identity context, refresh pill. */
  detail?: { name: string; alias: string };
  onBack?: () => void;
};

/**
 * Window top bar (DESIGN.md:56): page title + context subtitle on the left,
 * then 38px round icon buttons (search / notifications / refresh / theme) and
 * the white primary pill. Search filters the account list only; notification
 * entries locate an account row (no detail navigation). Language and theme
 * preference live on the settings page (F10) — the top bar keeps only the
 * quick theme toggle. The search and notifications popovers are a single-slot
 * mutex (F8): opening one closes the other.
 */
export function TopBar({
  view,
  language,
  theme,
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
  detail,
  onBack,
}: TopBarProps) {
  // F8: one popover at a time — "search" | "bell" | null.
  const [openPopover, setOpenPopover] = useState<"search" | "bell" | null>(
    null,
  );
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const refreshRef = useRef<HTMLButtonElement | null>(null);
  // R5: the refresh glyph spins while a refresh is in flight
  useEffect(() => {
    if (refreshInFlight) spin(refreshRef.current?.querySelector("svg"));
    else killSpins();
    return () => killSpins();
  }, [refreshInFlight]);

  useEffect(() => {
    if (openPopover === "search") searchInputRef.current?.focus();
  }, [openPopover]);

  const title = detail
    ? pick(copy.accountDetail, language)
    : pick(shellTitles[view], language);
  // Connect is a focused flow: back arrow + title/context, then only the
  // read-only chip (no search / bell / refresh / add-account cluster).
  const isConnect = view === "connect" && !detail;
  const showBack = Boolean(detail) || isConnect;
  const resolvedDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      !window.matchMedia?.("(prefers-color-scheme: light)").matches);

  return (
    <header className="topbar">
      {/* back + title hug the left together (detail previews group them; a
          bare 3-child space-between row would float the title to the center) */}
      <div className="topbar-left">
        {showBack && (
          <button
            type="button"
            className="topbar-back"
            aria-label={pick(copy.back, language)}
            title={pick(copy.back, language)}
            onClick={onBack}
          >
            <ArrowLeft size={17} aria-hidden="true" />
          </button>
        )}
        <div className="topbar-title">
          <h1>{title}</h1>
          <div className="topbar-sub">
            <span className="topbar-context">
              {detail
                ? `${detail.name} · ${detail.alias}`
                : pick(shellContexts[view], language)}
            </span>
            {hasDemo && !detail && !isConnect && (
              <span className="chip">
                <Sparkles size={11} aria-hidden="true" />
                {hasReal
                  ? pick(copy.includes_demo, language)
                  : pick(copy.demo_mode, language)}
              </span>
            )}
          </div>
        </div>
      </div>
      {detail ? (
        <div className="top-actions">
          <button
            type="button"
            className="icon-btn"
            ref={refreshRef}
            title={pick(copy.refreshNow, language)}
            aria-label={pick(copy.refreshNow, language)}
            disabled={refreshInFlight}
            onClick={onRefresh}
          >
            <RefreshCw size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={refreshInFlight}
            onClick={onRefresh}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {refreshInFlight
              ? pick(copy.refreshingNow, language)
              : pick(copy.refreshNow, language)}
          </button>
        </div>
      ) : isConnect ? (
        <div className="top-actions">
          <span className="chip brand">
            <Lock size={11} aria-hidden="true" />
            {pick(copy.chipReadonly, language)}
          </span>
        </div>
      ) : (
        <div className="top-actions">
          <Popover
            label={pick(copy.search_accounts, language)}
            open={openPopover === "search"}
            onOpenChange={(open) => setOpenPopover(open ? "search" : null)}
            trigger={
              <button
                type="button"
                className={
                  openPopover === "search" ? "icon-btn active" : "icon-btn"
                }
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
                placeholder={pick(
                  copy.filter_by_name_alias_or_source,
                  language,
                )}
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
            open={openPopover === "bell"}
            onOpenChange={(open) => setOpenPopover(open ? "bell" : null)}
            trigger={
              <button
                type="button"
                className={
                  openPopover === "bell" ? "icon-btn active" : "icon-btn"
                }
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
                        setOpenPopover(null);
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
            ref={refreshRef}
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
            data-add-account=""
            onClick={onAddAccount}
          >
            <Plus size={15} aria-hidden="true" />
            {pick(copy.addAccount, language)}
          </button>
        </div>
      )}
    </header>
  );
}
