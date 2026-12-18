import { Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { copy, pick, type Language } from "../i18n";

type QuickActionsCardProps = {
  language: Language;
  onRefresh: () => void;
  onAddAccount: () => void;
  onOpenSettings: () => void;
};

/**
 * Quick actions card: refresh all, add account, settings. The tray panel is
 * reached from the system tray icon, never from a dashboard page.
 */
export function QuickActionsCard({
  language,
  onRefresh,
  onAddAccount,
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
        <button type="button" className="quick-btn" onClick={onOpenSettings}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>{pick(copy.settings, language)}</span>
        </button>
      </div>
    </section>
  );
}
