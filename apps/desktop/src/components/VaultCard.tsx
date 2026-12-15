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
import { t, type Language } from "../i18n";
import { accountStatus } from "../accountStatus";

const APP_VERSION = "v0.1.0-dev";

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
export function redactedDiagnostics(
  accounts: AccountSnapshot[],
  language: Language,
): string {
  const counts = { normal: 0, low: 0, unknown: 0 };
  for (const account of accounts) {
    counts[accountStatus(account)] += 1;
  }
  return [
    `QuotaPrism · ${t(language, "脱敏诊断", "redacted diagnostics")}`,
    `version: ${APP_VERSION}`,
    `${t(language, "账户数", "accounts")}: ${accounts.length}`,
    `${t(language, "状态", "status")}: ${t(language, "正常", "normal")} ${counts.normal} / ${t(language, "偏低", "low")} ${counts.low} / ${t(language, "未知", "unknown")} ${counts.unknown}`,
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
  const copyDiagnostics = async () => {
    const summary = redactedDiagnostics(accounts, language);
    try {
      await navigator.clipboard?.writeText(summary);
      onToast(t(language, "已复制脱敏诊断", "Redacted diagnostics copied"));
    } catch {
      onToast(t(language, "复制失败，请重试", "Copy failed, try again"));
    }
  };

  return (
    <section className="vault-card">
      <div className="vault-top">
        <div className="vault-brand">
          <Gauge size={20} aria-hidden="true" />
          <span>QuotaPrism</span>
        </div>
        <span className="vault-tag">
          <ShieldCheck size={12} aria-hidden="true" />
          {t(language, "本地保险库", "Local vault")}
        </span>
      </div>
      <div className="vault-main">
        <div className="vault-big num">0</div>
        <div className="vault-sub">{t(language, "云端同步", "cloud sync")}</div>
      </div>
      <div className="vault-meta">
        {t(
          language,
          "密钥保存在系统凭据库，快照保存在本机 SQLite；不上传账户数据。",
          "Keys live in the system credential store, snapshots in local SQLite. Nothing is uploaded.",
        )}
      </div>
      <div className="vault-foot">
        <div className="local">
          <Lock size={12} aria-hidden="true" />
          {t(language, "仅限本机", "LOCAL ONLY")}
        </div>
        <div className="vault-actions">
          <button
            type="button"
            className="vault-btn"
            aria-label={t(language, "刷新", "Refresh")}
            title={t(language, "刷新", "Refresh")}
            onClick={onRefresh}
          >
            <RefreshCw size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="vault-btn"
            aria-label={t(
              language,
              "复制脱敏诊断",
              "Copy redacted diagnostics",
            )}
            title={t(language, "复制脱敏诊断", "Copy redacted diagnostics")}
            onClick={() => void copyDiagnostics()}
          >
            <Copy size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="vault-btn"
            aria-label={t(language, "设置", "Settings")}
            title={t(language, "设置", "Settings")}
            onClick={onOpenSettings}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="vault-btn primary"
            aria-label={t(language, "连接账户", "Add account")}
            title={t(language, "连接账户", "Add account")}
            onClick={onAddAccount}
          >
            <Plus size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
