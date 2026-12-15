import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { ipc } from "./ipc";

type Language = "en" | "zh";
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
  const messages: Record<string, [string, string]> = {
    auth_required: [
      `${providerName} rejected this key. Check it and try again.`,
      `${providerName} 拒绝了此密钥，请检查后重试。`,
    ],
    permission_denied: [
      `This key cannot read ${providerName} account data.`,
      `此密钥没有读取 ${providerName} 账户数据的权限。`,
    ],
    rate_limited: [
      `${providerName} is rate limiting requests. Wait and try again.`,
      `${providerName} 请求过于频繁，请稍后重试。`,
    ],
    network_error: [
      `Could not connect to ${providerName}. Check your connection.`,
      `无法连接 ${providerName}，请检查网络。`,
    ],
    timeout: [
      `${providerName} did not respond in time. Try again.`,
      `${providerName} 响应超时，请重试。`,
    ],
    tls_error: [
      `Could not verify the ${providerName} connection.`,
      `无法验证 ${providerName} 连接。`,
    ],
    invalid_provider_response: [
      `${providerName} returned an unsupported response.`,
      `${providerName} 返回的数据格式不受支持。`,
    ],
    invalid_credential: [
      "Enter a key without spaces or line breaks.",
      "请输入不含空格或换行的密钥。",
    ],
    invalid_account_alias: [
      "Enter an alias of 1–100 characters.",
      "请输入 1–100 个字符的账户名称。",
    ],
    secret_store_error: [
      "The system credential store is unavailable. Unlock it and retry.",
      "系统凭据库不可用，请解锁后重试。",
    ],
    secret_cleanup_failed: [
      "The account could not be saved and credential cleanup failed. Check the QuotaPrism entry in your system credential store.",
      "账户保存及凭据清理失败，请检查系统凭据库中的 QuotaPrism 条目。",
    ],
    event_error: [
      "The account was connected, but the window could not update. Reload it.",
      "账户已连接，但窗口未能更新，请重新加载。",
    ],
  };
  const fallback: [string, string] = [
    "Connection failed. Check the account and try again.",
    "连接失败，请检查账户后重试。",
  ];
  const message = (messages[code] ?? fallback)[language === "zh" ? 1 : 0];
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
      setError(
        language === "zh"
          ? "请输入账户名称和密钥。"
          : "Enter an alias and API key.",
      );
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
          <h3>
            {language === "zh"
              ? `连接 ${providerName}`
              : `Connect ${providerName}`}
          </h3>
          <p>
            {provider === "deepseek"
              ? language === "zh"
                ? "实验性接入，仅查询 API 账户余额。"
                : "Experimental · read your API account balance."
              : language === "zh"
                ? "实验性接入，仅查询 API Key 的额度和用量。"
                : "Experimental · read your API key limits and usage."}
          </p>
        </div>
      </div>
      <div className="connect-fields">
        <label>
          <span>{language === "zh" ? "账户名称" : "Account alias"}</span>
          <input
            ref={aliasRef}
            name="alias"
            autoComplete="off"
            maxLength={100}
            placeholder={language === "zh" ? "例如：个人账户" : "e.g. Personal"}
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
        {language === "zh"
          ? `密钥发送至 ${providerName} 验证，并保存在系统凭据库中；不会调用模型。`
          : `The key is sent to ${providerName} for verification and stored in your system credential store. No model requests are made.`}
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
          {language === "zh" ? "取消" : "Cancel"}
        </button>
        <button type="submit" className="primary-button" disabled={submitting}>
          {submitting
            ? language === "zh"
              ? "正在连接…"
              : "Connecting…"
            : language === "zh"
              ? "验证并连接"
              : "Verify and connect"}
        </button>
      </div>
    </form>
  );
}
