import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Lock,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import {
  connectErrorFallback,
  connectErrors,
  connectProviders,
  connectTitle,
  copy,
  pick,
  plannedProviders,
  readOnlyNote,
} from "./i18n";
// F42: one Language type — imported from the dictionary module, never re-declared
import type { ConnectProviderId, Language } from "./i18n";
import type { FormEvent } from "react";
import { ipc } from "./ipc";

function connectionError(
  reason: unknown,
  language: Language,
  providerName: string,
): string {
  const code =
    typeof reason === "object" &&
    reason !== null &&
    "code" in reason &&
    typeof reason.code === "string"
      ? reason.code
      : "";
  const message = pick(
    (connectErrors[code] ?? connectErrorFallback)(providerName),
    language,
  );
  if (
    code === "secret_cleanup_failed" &&
    typeof reason === "object" &&
    reason !== null &&
    "message" in reason &&
    typeof reason.message === "string"
  ) {
    const reference = reason.message.match(
      /SecretRef\((account:account-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/i,
    )?.[1];
    if (reference) return `${message} ${reference}`;
  }
  return message;
}

type ConnectProviderProps = {
  language: Language;
  onClose: () => void;
  onConnected: () => Promise<void>;
};

/**
 * Connect flow (prototype views.js renderConnect + preview/connect-*.png):
 * step 1 is a dedicated provider-chooser page (read-only providers come from
 * the connectProviders catalog — no demo card; the remaining vendors are a
 * static planned block), step 2 is the credential form page for the chosen
 * provider, including a region choice for vendors whose China and Global
 * accounts use separate keys and hosts. A "Change provider" action returns to
 * the chooser; the top-bar back arrow and Cancel return to the overview. Keys
 * are cleared on submit and never persisted.
 */
export function ConnectProvider({
  language,
  onClose,
  onConnected,
}: ConnectProviderProps) {
  const [selected, setSelected] = useState<ConnectProviderId | null>(null);
  const [regionId, setRegionId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const aliasRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef<HTMLInputElement>(null);

  const entry = connectProviders.find((item) => item.id === selected) ?? null;
  const providerName = entry?.name ?? "";

  useEffect(() => {
    if (selected) aliasRef.current?.focus();
  }, [selected]);

  const choose = (id: ConnectProviderId) => {
    const next = connectProviders.find((item) => item.id === id);
    setSelected(id);
    setRegionId(next?.regions?.[0]?.id ?? "");
    setError(null);
    setShowKey(false);
  };

  const chooseAnother = () => {
    setSelected(null);
    setRegionId("");
    setError(null);
    setShowKey(false);
    requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(".provider-option")?.focus();
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!entry) return;
    const aliasInput = aliasRef.current;
    const keyInput = keyRef.current;
    const alias = aliasInput?.value.trim() ?? "";
    const key = keyInput?.value ?? "";
    // both inputs clear on submit — nothing is echoed back or kept in storage
    if (aliasInput) aliasInput.value = "";
    if (keyInput) keyInput.value = "";
    if (!alias || !key) {
      setError(pick(copy.enter_an_alias_and_api_key, language));
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const adapter =
        entry.regions?.find((region) => region.id === regionId)?.adapter ??
        entry.id;
      await ipc.connectProvider(adapter, alias, key);
      await onConnected();
      onClose();
    } catch (reason) {
      setError(connectionError(reason, language, providerName));
    } finally {
      setSubmitting(false);
    }
  };

  // step indicator advances with the flow: 1 pick a provider, 2 fill in the
  // credential form, 3 verify & connect
  const stepIndex = submitting ? 2 : entry ? 1 : 0;
  const flowSteps = [
    copy.flowStepProvider,
    copy.flowStepCredentials,
    copy.flowStepVerify,
  ];

  const side = (
    <aside className="connect-side">
      <section className="card panel-card">
        <div className="panel-title">
          <h3>{pick(copy.connectFlowTitle, language)}</h3>
        </div>
        <ol className="steps">
          {flowSteps.map((label, index) => (
            <li
              key={label.en}
              className={
                index === stepIndex
                  ? "step current"
                  : index < stepIndex
                    ? "step done"
                    : "step"
              }
              aria-current={index === stepIndex ? "step" : undefined}
            >
              <span className="step-num" aria-hidden="true">
                {index < stepIndex ? <Check size={12} /> : index + 1}
              </span>
              <strong>{pick(label, language)}</strong>
            </li>
          ))}
        </ol>
      </section>

      <section className="card panel-card">
        <div className="panel-title">
          <h3>{pick(copy.securityTitle, language)}</h3>
        </div>
        <div>
          <div className="info-row">
            <span className="ir-label">
              <Lock size={15} aria-hidden="true" />
              {pick(copy.securityStorage, language)}
            </span>
            <span className="ir-val muted">
              {pick(copy.securityStorageValue, language)}
            </span>
          </div>
          <div className="info-row">
            <span className="ir-label">
              <Wifi size={15} aria-hidden="true" />
              {pick(copy.securityNetwork, language)}
            </span>
            <span className="ir-val muted">
              {pick(copy.securityNetworkValue, language)}
            </span>
          </div>
          <div className="info-row">
            <span className="ir-label">
              <ShieldCheck size={15} aria-hidden="true" />
              {pick(copy.securityRedirects, language)}
            </span>
            <span className="ir-val muted">
              {pick(copy.securityRedirectsValue, language)}
            </span>
          </div>
          <div className="info-row">
            <span className="ir-label">
              <Gauge size={15} aria-hidden="true" />
              {pick(copy.securityBodyLimit, language)}
            </span>
            <span className="ir-val muted">
              {pick(copy.securityBodyLimitValue, language)}
            </span>
          </div>
        </div>
      </section>

      <div className="card panel-card">
        <div className="connect-note">
          <span className="note-icon" aria-hidden="true">
            <ShieldCheck size={15} />
          </span>
          <div>
            <strong>{pick(copy.readOnlyNoteTitle, language)}</strong>
            <p>{readOnlyNote(entry ? entry.name : null, language)}</p>
          </div>
        </div>
      </div>
    </aside>
  );

  if (!entry) {
    return (
      <div className="connect-grid">
        <div className="connect-main">
          <section className="card panel-card" data-enter>
            <div className="panel-title">
              <h3>{pick(copy.chooseProvider, language)}</h3>
              <span className="meta">
                {pick(copy.realAccountsReadonly, language)}
              </span>
            </div>
            <div className="provider-grid">
              {connectProviders.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="provider-option"
                  onClick={() => choose(item.id as ConnectProviderId)}
                >
                  <div className="po-head">
                    <div
                      className={`provider-mark sm mark-${item.mark}`}
                      aria-hidden="true"
                    >
                      {item.letter}
                    </div>
                    <div className="po-name">
                      <strong>{item.name}</strong>
                      <span>{pick(item.tagline, language)}</span>
                    </div>
                    <span className="po-arrow" aria-hidden="true">
                      <ChevronRight size={15} />
                    </span>
                  </div>
                  <p className="po-desc">{pick(item.desc, language)}</p>
                  <div className="po-foot">
                    <span className="chip amber">
                      {pick(copy.chipExperimental, language)}
                    </span>
                    <span className="chip brand">
                      <Lock size={11} aria-hidden="true" />
                      {pick(copy.chipReadonly, language)}
                    </span>
                    <span className="chip">
                      {pick(copy.chipNoModelCalls, language)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
            <div className="planned-block">
              <div className="label">
                {pick(copy.moreProvidersPlanned, language)}
              </div>
              <div className="planned-list">
                {plannedProviders.map((item) => (
                  <span className="planned-chip" key={item.name}>
                    {item.name} · {pick(item.note, language)}
                  </span>
                ))}
              </div>
            </div>
            <div className="chooser-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                {pick(copy.cancel, language)}
              </button>
            </div>
          </section>
        </div>
        {side}
      </div>
    );
  }

  return (
    <div className="connect-grid">
      <div className="connect-main">
        <section className="card form-card" data-enter>
          <div className="form-head">
            <div className="form-title-stack">
              <button
                type="button"
                className="provider-switch"
                onClick={chooseAnother}
                disabled={submitting}
              >
                <ArrowLeft size={13} aria-hidden="true" />
                {pick(copy.chooseAnotherProvider, language)}
              </button>
              <h2>{connectTitle(entry.name, language)}</h2>
            </div>
            <span className="chip amber">
              {pick(copy.experimentalAccess, language)}
            </span>
          </div>
          <div className="chosen-provider">
            <div
              className={`provider-mark sm mark-${entry.mark}`}
              aria-hidden="true"
            >
              {entry.letter}
            </div>
            <div>
              <strong>{pick(entry.tagline, language)}</strong>
              <p>{pick(entry.desc, language)}</p>
            </div>
          </div>
          <form
            className="connect-form"
            noValidate
            onSubmit={(event) => void submit(event)}
          >
            {entry.regions && (
              <fieldset className="field region-field">
                <legend>{pick(copy.regionLabel, language)}</legend>
                <div className="region-options">
                  {entry.regions.map((region) => (
                    <label
                      key={region.id}
                      className={
                        regionId === region.id
                          ? "region-option selected"
                          : "region-option"
                      }
                    >
                      <input
                        type="radio"
                        name="connect-region"
                        value={region.id}
                        checked={regionId === region.id}
                        disabled={submitting}
                        onChange={() => setRegionId(region.id)}
                      />
                      <span>{pick(region.label, language)}</span>
                    </label>
                  ))}
                </div>
                <div className="field-help">
                  {pick(copy.regionHelp, language)}
                </div>
              </fieldset>
            )}
            <div className="field">
              <label htmlFor="connect-alias">
                {pick(copy.account_alias, language)}
                <span className="opt">{pick(copy.aliasOpt, language)}</span>
              </label>
              <div className="input-wrap">
                <Edit3 size={15} className="icon" aria-hidden="true" />
                <input
                  ref={aliasRef}
                  id="connect-alias"
                  className="input"
                  name="alias"
                  type="text"
                  maxLength={100}
                  autoComplete="off"
                  aria-label={pick(copy.account_alias, language)}
                  placeholder={pick(copy.aliasPlaceholder, language)}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="connect-api-key">
                {pick(copy.apiKeyLabel, language)}
                <span className="opt">{pick(copy.keyOpt, language)}</span>
              </label>
              <div className="input-wrap has-toggle">
                <KeyRound size={15} className="icon" aria-hidden="true" />
                <input
                  ref={keyRef}
                  id="connect-api-key"
                  className="input"
                  name="apiKey"
                  type={showKey ? "text" : "password"}
                  maxLength={4096}
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={pick(copy.apiKeyLabel, language)}
                  aria-describedby="connect-key-help"
                  placeholder={pick(
                    entry.keyPlaceholder ?? copy.keyPlaceholder,
                    language,
                  )}
                />
                <button
                  type="button"
                  className="input-toggle"
                  aria-label={
                    showKey
                      ? pick(copy.hideKey, language)
                      : pick(copy.showKey, language)
                  }
                  onClick={() => setShowKey((visible) => !visible)}
                >
                  {showKey ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className="field-help" id="connect-key-help">
                {pick(copy.keyHelp, language)}
              </div>
            </div>
            {error && (
              <div className="banner danger" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <div>
                  <strong>{pick(copy.verificationFailed, language)}</strong>
                  <span>{error}</span>
                </div>
              </div>
            )}
            <div className="form-foot">
              <div className="form-actions">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  <ShieldCheck size={15} aria-hidden="true" />
                  {submitting
                    ? pick(copy.connecting, language)
                    : pick(copy.verify_and_connect, language)}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={onClose}
                  disabled={submitting}
                >
                  {pick(copy.cancel, language)}
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
      {side}
    </div>
  );
}
