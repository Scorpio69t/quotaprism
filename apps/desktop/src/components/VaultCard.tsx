import {
  Copy,
  Gauge,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import type { AccountSnapshot } from "../generated/types";
import { copy, pick, type Language } from "../i18n";
import { accountStatus } from "../accountStatus";
import { APP_VERSION } from "../version";

type VaultCardProps = {
  accounts: AccountSnapshot[];
  language: Language;
  onRefresh: () => void;
  onAddAccount: () => void;
  onOpenSettings: () => void;
  /** Toast sink for the copy-diagnostics feedback. */
  onToast: (message: string) => void;
};

/**
 * Redacted diagnostics summary — frontend-visible counts and version only.
 * Never includes secrets, auth headers, or raw API responses.
 */
/** F27 semantics: a missing clipboard API or a rejected write is a failure. */
export async function copyDiagnosticsToClipboard(
  accounts: AccountSnapshot[],
  language: Language,
  onToast: (message: string) => void,
): Promise<void> {
  const summary = redactedDiagnostics(accounts, language);
  const writeText = navigator.clipboard?.writeText;
  if (!writeText) {
    onToast(pick(copy.copy_failed_try_again, language));
    return;
  }
  try {
    await navigator.clipboard!.writeText(summary);
    onToast(pick(copy.redacted_diagnostics_copied, language));
  } catch {
    onToast(pick(copy.copy_failed_try_again, language));
  }
}

export function redactedDiagnostics(
  accounts: AccountSnapshot[],
  language: Language,
): string {
  const counts = { normal: 0, low: 0, unknown: 0 };
  for (const account of accounts) {
    counts[accountStatus(account)] += 1;
  }
  return [
    `QuotaPrism · ${pick(copy.redacted_diagnostics, language)}`,
    `version: ${APP_VERSION}`,
    `${pick(copy.accounts_2, language)}: ${accounts.length}`,
    `${pick(copy.status, language)}: ${pick(copy.normal_2, language)} ${counts.normal} / ${pick(copy.low_2, language)} ${counts.low} / ${pick(copy.unknown_2, language)} ${counts.unknown}`,
  ].join("\n");
}

/**
 * Local vault card (views.js renderVaultCard): glass card with the brand,
 * the local-vault tag, "0 cloud sync", the storage note and four round
 * action buttons (refresh / copy redacted diagnostics / settings / add).
 */
export function VaultCard({
  accounts,
  language,
  onRefresh,
  onAddAccount,
  onOpenSettings,
  onToast,
}: VaultCardProps) {
  const copyDiagnostics = () =>
    copyDiagnosticsToClipboard(accounts, language, onToast);

  return (
    <section className="vault-card" data-enter>
      <div className="vault-top">
        <div className="vault-brand">
          <Gauge size={20} aria-hidden="true" />
          <span>QuotaPrism</span>
        </div>
        <span className="vault-tag">
          <ShieldCheck size={12} aria-hidden="true" />
          {pick(copy.local_vault, language)}
        </span>
      </div>
      <div className="vault-main">
        <div className="vault-big num">0</div>
        <div className="vault-sub">{pick(copy.cloud_sync, language)}</div>
      </div>
      <div className="vault-meta">
        {pick(copy.keys_live_in_the_system_credential_store_sna, language)}
      </div>
      <div className="vault-foot">
        <div className="local">
          <Lock size={12} aria-hidden="true" />
          {pick(copy.local_only, language)}
        </div>
        <div className="vault-actions">
          <button
            type="button"
            className="vault-btn"
            aria-label={pick(copy.refresh_2, language)}
            title={pick(copy.refresh_2, language)}
            onClick={onRefresh}
          >
            <RefreshCw size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="vault-btn"
            aria-label={pick(copy.copy_redacted_diagnostics, language)}
            title={pick(copy.copy_redacted_diagnostics, language)}
            onClick={() => void copyDiagnostics()}
          >
            <Copy size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="vault-btn"
            aria-label={pick(copy.settings, language)}
            title={pick(copy.settings, language)}
            onClick={onOpenSettings}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="vault-btn primary"
            aria-label={pick(copy.addAccount, language)}
            title={pick(copy.addAccount, language)}
            onClick={onAddAccount}
          >
            <Plus size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
