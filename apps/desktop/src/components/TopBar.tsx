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
import { t, type Language } from "../i18n";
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

const titles: Record<ShellView, { zh: string; en: string }> = {
  overview: { zh: "仪表盘", en: "Dashboard" },
  connect: { zh: "连接账户", en: "Connect account" },
  tray: { zh: "托盘面板", en: "Tray panel" },
  settings: { zh: "设置", en: "Settings" },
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

  const title = t(language, titles[view].zh, titles[view].en);
  const context: Record<ShellView, { zh: string; en: string }> = {
    overview: {
      zh: "本地优先 · 数据仅存本机",
      en: "Local-first · data stays on this device",
    },
    connect: {
      zh: "只读查询 · 不调用模型",
      en: "Read-only · no model calls",
    },
    tray: { zh: "本地 · 只读监控", en: "Local · read-only" },
    settings: {
      zh: "偏好仅在本次会话生效",
      en: "Preferences live in this session",
    },
  };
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
            aria-label={t(language, "面包屑导航", "Breadcrumb")}
          >
            {t(language, "工作区", "Workspace")}{" "}
            <span aria-hidden="true">/</span> <strong>{title}</strong>
          </nav>
          <span className="topbar-context">
            {t(language, context[view].zh, context[view].en)}
          </span>
          {hasDemo && (
            <span className="chip">
              <Sparkles size={11} aria-hidden="true" />
              {hasReal
                ? t(language, "包含演示", "INCLUDES DEMO")
                : t(language, "演示模式", "DEMO MODE")}
            </span>
          )}
        </div>
      </div>
      <div className="top-actions">
        <label className="appearance-control">
          <span className="sr-only">{t(language, "语言", "Language")}</span>
          <select
            aria-label={t(language, "语言", "Language")}
            value={language}
            onChange={(event) =>
              onLanguageChange(event.target.value === "zh" ? "zh" : "en")
            }
          >
            <option value="en">English</option>
            <option value="zh">中文</option>
          </select>
        </label>
        <label className="appearance-control">
          <span className="sr-only">{t(language, "主题", "Theme")}</span>
          <select
            aria-label={t(language, "主题", "Theme")}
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
            <option value="system">{t(language, "跟随系统", "System")}</option>
            <option value="light">{t(language, "浅色", "Light")}</option>
            <option value="dark">{t(language, "深色", "Dark")}</option>
          </select>
        </label>
        <Popover
          label={t(language, "搜索账户", "Search accounts")}
          open={searchOpen}
          onOpenChange={setSearchOpen}
          trigger={
            <button
              type="button"
              className={searchOpen ? "icon-btn active" : "icon-btn"}
              aria-label={t(language, "搜索账户", "Search accounts")}
            >
              <Search size={17} aria-hidden="true" />
            </button>
          }
        >
          <h3>{t(language, "搜索账户", "Search accounts")}</h3>
          <div className="search-field">
            <Search size={14} aria-hidden="true" />
            <input
              id="search-input"
              ref={searchInputRef}
              type="search"
              placeholder={t(
                language,
                "按名称、别名或来源筛选",
                "Filter by name, alias, or source",
              )}
              value={query}
              autoComplete="off"
              onChange={(event) => onQueryChange(event.target.value)}
            />
          </div>
          <p className="search-hint">
            {t(
              language,
              "仅筛选账户卡片，不改变排序",
              "Filters account cards without changing sort",
            )}
          </p>
        </Popover>
        <Popover
          label={t(language, "通知", "Notifications")}
          open={notifyOpen}
          onOpenChange={setNotifyOpen}
          trigger={
            <button
              type="button"
              className={notifyOpen ? "icon-btn active" : "icon-btn"}
              aria-label={t(language, "通知", "Notifications")}
              data-notify-trigger=""
            >
              <Bell size={17} aria-hidden="true" />
              {lowAlerts.length > 0 && <span className="notify-dot" />}
            </button>
          }
        >
          <h3>{t(language, "额度通知", "Quota alerts")}</h3>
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
                    {t(language, "定位到账户", "Locate account")}
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="popover-text">
              {t(language, "暂无额度预警。", "No quota alerts right now.")}
            </p>
          )}
        </Popover>
        <button
          type="button"
          className="icon-btn"
          title={
            hasReal
              ? t(language, "刷新账户", "Refresh accounts")
              : t(language, "刷新演示数据", "Refresh demo")
          }
          aria-label={
            hasReal
              ? t(language, "刷新账户", "Refresh accounts")
              : t(language, "刷新演示数据", "Refresh demo")
          }
          disabled={refreshInFlight}
          onClick={onRefresh}
        >
          <RefreshCw size={17} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          title={t(language, "切换主题", "Toggle theme")}
          aria-label={t(language, "切换主题", "Toggle theme")}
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
          {t(language, "连接账户", "Add account")}
        </button>
      </div>
    </header>
  );
}
