import { PanelLeft, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { copy, pick, type Language } from "../i18n";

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
    <section className="card quick-card" data-enter>
      <div className="card-head">
        <h2>{pick(copy.quick_actions, language)}</h2>
      </div>
      <div className="quick-grid">
        <button type="button" className="quick-btn" onClick={onRefresh}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>{pick(copy.refresh, language)}</span>
        </button>
        <button type="button" className="quick-btn" onClick={onAddAccount}>
          <Plus size={16} aria-hidden="true" />
          <span>{pick(copy.addAccount, language)}</span>
        </button>
        <button type="button" className="quick-btn" onClick={onOpenTray}>
          <PanelLeft size={16} aria-hidden="true" />
          <span>{pick(copy.tray_panel, language)}</span>
        </button>
        <button type="button" className="quick-btn" onClick={onOpenSettings}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>{pick(copy.settings, language)}</span>
        </button>
      </div>
    </section>
  );
}
