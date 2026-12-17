import { useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  Gauge,
  Lock,
  Plus,
  ShieldCheck,
  Trash,
} from "lucide-react";
import type { AccountSnapshot } from "../generated/types";
import { ipc } from "../ipc";
import { copy, intervalLabel, isZh, pick, type Language } from "../i18n";
import {
  accountStatus,
  markLetterFor,
  sourceLabel,
  statusLabel,
  type EvidenceStatus,
} from "../accountStatus";
import { Modal } from "./Modal";
import { copyDiagnosticsToClipboard } from "./VaultCard";
import { APP_VERSION } from "../version";

type ThemePreference = "system" | "light" | "dark";

type SettingsPageProps = {
  language: Language;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  onLanguageChange: (language: Language) => void;
  settingsSection: string;
  onSettingsSectionChange: (id: string) => void;
  /** Persisted low threshold in percent. */
  lowThreshold: number;
  onLowThresholdChange: (value: number) => void;
  /** Persisted refresh interval in seconds, 0 = manual. */
  refreshInterval: number;
  onRefreshIntervalChange: (value: number) => void;
  notificationsEnabled: boolean;
  onNotificationsEnabledChange: (enabled: boolean) => void;
  quietHours: boolean;
  onQuietHoursChange: (enabled: boolean) => void;
  accounts: AccountSnapshot[];
  evidenceFor: (account: AccountSnapshot) => EvidenceStatus | undefined;
  markClassFor: (account: AccountSnapshot) => string;
  onOpenDetail: (accountId: string) => void;
  onAddAccount: () => void;
  /** Reload after a removal (shares the overview reload path). */
  onAccountsChanged: () => void | Promise<void>;
  onToast: (message: string) => void;
};

/**
 * Settings page (prototype renderSettings, views.js:899-1063): six sections —
 * General / Appearance / Accounts / Notifications / Data & privacy / About.
 * Preferences are persisted by the backend (SQLite) and synced across the
 * main window and tray panel. Unimplemented capabilities still show a
 * Planned badge instead of a control that pretends to work.
 */
export function SettingsPage({
  language,
  theme,
  onThemeChange,
  onLanguageChange,
  settingsSection,
  onSettingsSectionChange,
  lowThreshold,
  onLowThresholdChange,
  refreshInterval,
  onRefreshIntervalChange,
  notificationsEnabled,
  onNotificationsEnabledChange,
  quietHours,
  onQuietHoursChange,
  accounts,
  evidenceFor,
  markClassFor,
  onOpenDetail,
  onAddAccount,
  onAccountsChanged,
  onToast,
}: SettingsPageProps) {
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const removingAccount = accounts.find(
    (account) => account.accountId === removingId,
  );

  const remove = async () => {
    if (!removingId) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      if (!(await ipc.removeAccount(removingId))) {
        throw new Error("Account was not removed");
      }
      setRemovingId(null);
      await onAccountsChanged();
    } catch {
      setRemoveError(
        pick(copy.could_not_fully_remove_the_account_check_you, language),
      );
    } finally {
      setRemoving(false);
    }
  };

  const currentSection =
    copy.settingsSections.find((section) => section.id === settingsSection) ??
    copy.settingsSections[0];

  return (
    <div className="settings-layout" data-enter>
      <nav
        className="settings-nav"
        aria-label={pick(copy.settingsNavLabel, language)}
      >
        {copy.settingsSections.map((section) => (
          <button
            key={section.id}
            type="button"
            className={settingsSection === section.id ? "active" : ""}
            aria-current={settingsSection === section.id ? "true" : undefined}
            onClick={() => onSettingsSectionChange(section.id)}
          >
            {pick(section.label, language)}
          </button>
        ))}
        <div className="nav-foot">
          <Gauge size={13} aria-hidden="true" />
          <span>{APP_VERSION}</span>
        </div>
      </nav>
      <div className="settings-content">
        <p className="settings-note">{pick(copy.settingsNote, language)}</p>
        <section className="settings-panel">
          <div className="settings-panel-head">
            <h2>{pick(currentSection.label, language)}</h2>
            <p>{pick(currentSection.desc, language)}</p>
          </div>

          {currentSection.id === "general" && (
            <>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.languageLabel, language)}</strong>
                </div>
                <div
                  className="setting-control"
                  role="radiogroup"
                  aria-label={pick(copy.languageLabel, language)}
                >
                  <label className="radio-option">
                    <input
                      type="radio"
                      name="settings-language"
                      checked={!isZh(language)}
                      onChange={() => onLanguageChange("en")}
                    />
                    <span>{pick(copy.english, language)}</span>
                  </label>
                  <label className="radio-option">
                    <input
                      type="radio"
                      name="settings-language"
                      checked={isZh(language)}
                      onChange={() => onLanguageChange("zh")}
                    />
                    <span>{pick(copy.chinese, language)}</span>
                  </label>
                </div>
              </div>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.refreshIntervalLabel, language)}</strong>
                  <span>{pick(copy.intervalHint, language)}</span>
                </div>
                <div className="sr-control">
                  <div
                    className="segmented"
                    role="group"
                    aria-label={pick(copy.refreshIntervalLabel, language)}
                  >
                    {[60, 300, 900, 0].map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={refreshInterval === value ? "active" : ""}
                        aria-pressed={refreshInterval === value}
                        onClick={() => onRefreshIntervalChange(value)}
                      >
                        {intervalLabel(value, language)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.launchAtStartup, language)}</strong>
                  <span>{pick(copy.launchHint, language)}</span>
                </div>
                <div className="sr-control">
                  {/* Planned: needs OS authorization — no dead switch that
                      pretends to write a config (AGENTS.md) */}
                  <span className="chip amber">
                    {pick(copy.plannedBadge, language)}
                  </span>
                </div>
              </div>
            </>
          )}

          {currentSection.id === "appearance" && (
            <>
              <div
                className="theme-tiles"
                role="radiogroup"
                aria-label={pick(copy.themeLabel, language)}
              >
                {(["dark", "light", "system"] as const).map((option) => {
                  const label =
                    option === "dark"
                      ? copy.themeDark
                      : option === "light"
                        ? copy.themeLight
                        : copy.themeSystem;
                  const desc =
                    option === "dark"
                      ? copy.themeDarkDesc
                      : option === "light"
                        ? copy.themeLightDesc
                        : copy.themeSystemDesc;
                  const sw =
                    option === "dark"
                      ? "sw-dark"
                      : option === "light"
                        ? "sw-light"
                        : "sw-system";
                  return (
                    <div className="theme-tile" key={option}>
                      <label className="tt-label">
                        <input
                          type="radio"
                          name="settings-theme"
                          checked={theme === option}
                          onChange={() => onThemeChange(option)}
                        />
                        <span
                          className={`theme-swatch ${sw}`}
                          aria-hidden="true"
                        >
                          <span className="ts-side" />
                          <span className="ts-main">
                            <span className="ts-bar" />
                            <span className="ts-card" />
                          </span>
                        </span>
                        <span className="tt-text">
                          <strong>{pick(label, language)}</strong>
                        </span>
                        <span className="tt-check" aria-hidden="true">
                          <Check size={12} />
                        </span>
                      </label>
                      <span className="tt-desc">{pick(desc, language)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.materialLanguage, language)}</strong>
                  <span>{pick(copy.materialDesc, language)}</span>
                </div>
                <div className="sr-control">
                  <span className="chip brand">Electron Blue</span>
                </div>
              </div>
            </>
          )}

          {currentSection.id === "accounts" && (
            <>
              <div className="settings-accounts">
                {accounts.length === 0 ? (
                  <p className="field-help">
                    {pick(copy.trayNoAccounts, language)}
                  </p>
                ) : (
                  accounts.map((account) => {
                    const status = accountStatus(account, lowThreshold);
                    return (
                      <div
                        className="settings-account-row"
                        key={account.accountId}
                      >
                        <span
                          className={
                            markClassFor(account)
                              ? `provider-mark sm ${markClassFor(account)}`
                              : "provider-mark sm"
                          }
                          aria-hidden="true"
                        >
                          {markLetterFor(account.providerName)}
                        </span>
                        <div className="sa-info">
                          <strong>{`${account.providerName} · ${account.alias}`}</strong>
                          <span>
                            {sourceLabel(
                              account,
                              evidenceFor(account),
                              language,
                            )}
                          </span>
                        </div>
                        <span className={`status-pill ${status}`}>
                          {statusLabel(status, language)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOpenDetail(account.accountId)}
                        >
                          <ChevronRight size={13} aria-hidden="true" />
                          {pick(copy.viewDetails, language)}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-soft btn-sm"
                          onClick={() => {
                            setRemoveError(null);
                            setRemovingId(account.accountId);
                          }}
                        >
                          <Trash size={13} aria-hidden="true" />
                          {pick(copy.remove_account, language)}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="settings-accounts-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onAddAccount}
                >
                  <Plus size={13} aria-hidden="true" />
                  {pick(copy.addAccount, language)}
                </button>
              </div>
            </>
          )}

          {currentSection.id === "notifications" && (
            <>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.notificationsEnabled, language)}</strong>
                  <span>{pick(copy.notificationsEnabledDesc, language)}</span>
                </div>
                <div className="sr-control">
                  <button
                    type="button"
                    className="switch"
                    role="switch"
                    aria-checked={notificationsEnabled}
                    aria-label={pick(copy.notificationsEnabled, language)}
                    onClick={() =>
                      onNotificationsEnabledChange(!notificationsEnabled)
                    }
                  />
                </div>
              </div>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.alertThreshold, language)}</strong>
                  <span>{pick(copy.thresholdHint, language)}</span>
                </div>
                <div className="sr-control">
                  <input
                    type="range"
                    className="slider"
                    min={5}
                    max={40}
                    step={1}
                    value={lowThreshold}
                    aria-label={pick(copy.alertThreshold, language)}
                    onChange={(event) =>
                      onLowThresholdChange(Number(event.target.value))
                    }
                  />
                  <span className="threshold-val num">{lowThreshold}%</span>
                </div>
              </div>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.quietHoursLabel, language)}</strong>
                  <span>{pick(copy.quietHoursDesc, language)}</span>
                </div>
                <div className="sr-control">
                  <button
                    type="button"
                    className="switch"
                    role="switch"
                    aria-checked={quietHours}
                    aria-label={pick(copy.quietHoursLabel, language)}
                    onClick={() => onQuietHoursChange(!quietHours)}
                  />
                </div>
              </div>
            </>
          )}

          {currentSection.id === "privacy" && (
            <>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.localDatabase, language)}</strong>
                  <span>{pick(copy.localDatabaseDesc, language)}</span>
                </div>
              </div>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.credentialStorage, language)}</strong>
                  <span>{pick(copy.credentialStorageDesc, language)}</span>
                </div>
                <div className="sr-control">
                  <span className="chip brand">
                    <Lock size={11} aria-hidden="true" />
                    {pick(copy.osStoreChip, language)}
                  </span>
                </div>
              </div>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>{pick(copy.cloudSyncLabel, language)}</strong>
                  <span>{pick(copy.cloudSyncDesc, language)}</span>
                </div>
                <div className="sr-control">
                  <span className="chip">
                    {pick(copy.notEnabled, language)}
                  </span>
                </div>
              </div>
              <div className="setting-row">
                <div className="sr-text">
                  <strong>
                    {pick(copy.copy_redacted_diagnostics, language)}
                  </strong>
                  <span>{pick(copy.diagnosticsDesc, language)}</span>
                </div>
                <div className="sr-control">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      void copyDiagnosticsToClipboard(
                        accounts,
                        language,
                        onToast,
                      )
                    }
                  >
                    <Copy size={13} aria-hidden="true" />
                    {pick(copy.copy_redacted_diagnostics, language)}
                  </button>
                </div>
              </div>
            </>
          )}

          {currentSection.id === "about" && (
            <>
              <div className="about-hero">
                <div className="about-mark" aria-hidden="true">
                  <Gauge size={20} />
                </div>
                <div>
                  <h3>QuotaPrism</h3>
                  <p>{pick(copy.aboutTagline, language)}</p>
                </div>
                <span className="about-version num">{APP_VERSION}</span>
              </div>
              <div>
                <div className="info-row">
                  <span className="ir-label">
                    <ShieldCheck size={12} aria-hidden="true" />
                    {pick(copy.versionLabel, language)}
                  </span>
                  <span className="ir-val num">{APP_VERSION}</span>
                </div>
                <div className="info-row">
                  <span className="ir-label">
                    <Gauge size={12} aria-hidden="true" />
                    {pick(copy.buildInfo, language)}
                  </span>
                  {/* real information only — there is no build metadata channel */}
                  <span className="ir-val muted">
                    {pick(copy.unknown, language)}
                  </span>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <Modal
        open={removingId !== null}
        label={pick(copy.remove_account, language)}
        labelledBy="remove-title-settings"
        onClose={() => setRemovingId(null)}
      >
        <h3 id="remove-title-settings">
          {pick(copy.remove_account, language)}
        </h3>
        <p>
          {pick(copy.remove, language)}
          <strong>
            {removingAccount
              ? `${removingAccount.providerName} · ${removingAccount.alias}`
              : ""}
          </strong>
          {pick(copy.its_local_snapshot_and_the_key_in_the_system, language)}
        </p>
        {removeError && (
          <p className="modal-error" role="alert">
            {removeError}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setRemovingId(null)}
            disabled={removing}
          >
            {pick(copy.cancel, language)}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => void remove()}
            disabled={removing}
          >
            <Trash size={15} aria-hidden="true" />
            {removing
              ? pick(copy.removing, language)
              : pick(copy.confirm_removal, language)}
          </button>
        </div>
      </Modal>
    </div>
  );
}
