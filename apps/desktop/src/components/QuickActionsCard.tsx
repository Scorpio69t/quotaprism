import { PanelLeft, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { t, type Language } from "../i18n";

type QuickActionsCardProps = {
  language: Language;
  onRefresh: () => void;
  onAddAccount: () => void;
  onOpenTray: () => void;
  onOpenSettings: () => void;
};

/**
 * Quick actions card (views.js renderQuickCard): 2×2 pills — refresh all,
 * add account, tray panel, settings.
 */
export function QuickActionsCard({
  language,
  onRefresh,
  onAddAccount,
  onOpenTray,
  onOpenSettings,
}: QuickActionsCardProps) {
  return (
    <section className="card quick-card">
      <div className="card-head">
        <h2>{t(language, "快捷操作", "Quick actions")}</h2>
      </div>
      <div className="quick-grid">
        <button type="button" className="quick-btn" onClick={onRefresh}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>{t(language, "刷新全部", "Refresh")}</span>
        </button>
        <button type="button" className="quick-btn" onClick={onAddAccount}>
          <Plus size={16} aria-hidden="true" />
          <span>{t(language, "连接账户", "Add account")}</span>
        </button>
        <button type="button" className="quick-btn" onClick={onOpenTray}>
          <PanelLeft size={16} aria-hidden="true" />
          <span>{t(language, "托盘面板", "Tray panel")}</span>
        </button>
        <button type="button" className="quick-btn" onClick={onOpenSettings}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>{t(language, "设置", "Settings")}</span>
        </button>
      </div>
    </section>
  );
}
