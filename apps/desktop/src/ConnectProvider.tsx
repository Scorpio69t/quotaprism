import { useEffect, useRef, useState } from "react";
import {
  connectErrorFallback,
  connectErrors,
  connectSecurity,
  connectTitle,
  copy,
  pick,
} from "./i18n";
// F42: one Language type — imported from the dictionary module, never re-declared
import type { Language } from "./i18n";
import type { FormEvent } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { ipc } from "./ipc";

export type ConnectProviderId = "deepseek" | "openrouter";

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

export function ConnectProvider({
  provider,
  language,
  onClose,
  onConnected,
}: {
  provider: ConnectProviderId;
  language: Language;
  onClose: () => void;
  onConnected: () => Promise<void>;
}) {
  const providerName = provider === "deepseek" ? "DeepSeek" : "OpenRouter";
  const aliasRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    aliasRef.current?.focus();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const alias = aliasRef.current?.value.trim() ?? "";
    const keyInput = keyRef.current;
    const key = keyInput?.value ?? "";
    if (keyInput) keyInput.value = "";
    if (!alias || !key) {
      setError(pick(copy.enter_an_alias_and_api_key, language));
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      if (provider === "deepseek") await ipc.connectDeepSeek(alias, key);
      else await ipc.connectOpenRouter(alias, key);
      await onConnected();
      onClose();
    } catch (reason) {
      setError(connectionError(reason, language, providerName));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="connect-panel" onSubmit={(event) => void submit(event)}>
      <div className="connect-heading">
        <span className="connect-icon" aria-hidden="true">
          <KeyRound size={17} />
        </span>
        <div>
          <h3>{connectTitle(providerName, language)}</h3>
          <p>
            {provider === "deepseek"
              ? pick(copy.experimental_read_your_api_account_balance, language)
              : pick(
                  copy.experimental_read_your_api_key_limits_and_us,
                  language,
                )}
          </p>
        </div>
      </div>
      <div className="connect-fields">
        <label>
          <span>{pick(copy.account_alias, language)}</span>
          <input
            ref={aliasRef}
            name="alias"
            autoComplete="off"
            maxLength={100}
            placeholder={pick(copy.e_g_personal, language)}
            required
          />
        </label>
        <label>
          <span>API Key</span>
          <input
            ref={keyRef}
            name="apiKey"
            type="password"
            autoComplete="off"
            spellCheck={false}
            maxLength={4096}
            aria-describedby="credential-explanation"
            required
          />
        </label>
      </div>
      <p className="credential-explanation" id="credential-explanation">
        <ShieldCheck size={15} aria-hidden="true" />
        {connectSecurity(providerName, language)}
      </p>
      {error && (
        <p className="connect-error" role="alert">
          {error}
        </p>
      )}
      <div className="connect-actions">
        <button
          type="button"
          className="secondary-button"
          onClick={onClose}
          disabled={submitting}
        >
          {pick(copy.cancel, language)}
        </button>
        <button type="submit" className="primary-button" disabled={submitting}>
          {submitting
            ? pick(copy.connecting, language)
            : pick(copy.verify_and_connect, language)}
        </button>
      </div>
    </form>
  );
}
