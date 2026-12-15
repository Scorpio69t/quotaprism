import type { ReactNode } from "react";
import { AlertTriangle, CircleHelp } from "lucide-react";

/**
 * Credential-class error codes (prism-providers/src/lib.rs:54-73,
 * prism-app/src/lib.rs:561-583, :659) — anything else is retryable.
 */
export const CREDENTIAL_ERROR_CODES: ReadonlySet<string> = new Set([
  "auth_required",
  "permission_denied",
  "credential_missing",
  "invalid_credential",
  "invalid_secret_reference",
  "secret_store_error",
]);

export type BannerTone = "danger" | "warn";

/** Classify a RefreshStatus.error.code: credential issues → danger, else warn. */
export function bannerToneFor(code: string | null | undefined): BannerTone {
  return code && CREDENTIAL_ERROR_CODES.has(code) ? "danger" : "warn";
}

type BannerProps = {
  tone: BannerTone;
  /** Primary action: "Reconnect" for credential issues, retry otherwise. */
  actionLabel: string;
  onAction: () => void;
  actionDisabled?: boolean;
  children: ReactNode;
};

/**
 * Error banner: credential-class problems render as role=alert with a
 * reconnect action; retryable problems render as role=status with a retry
 * action. Colour is never the only signal (icon + role + text differ too).
 */
export function Banner({
  tone,
  actionLabel,
  onAction,
  actionDisabled,
  children,
}: BannerProps) {
  const Icon = tone === "danger" ? AlertTriangle : CircleHelp;
  return (
    <div
      className={`banner ${tone}`}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon size={15} aria-hidden="true" />
      <span>{children}</span>
      <button
        type="button"
        className="banner-action"
        disabled={actionDisabled}
        onClick={onAction}
      >
        {actionLabel}
      </button>
    </div>
  );
}
