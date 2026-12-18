import type {
  AccountSnapshot,
  Overview,
  ProviderEvidence,
  ProviderSummary,
  QuotaWindow,
} from "./generated/types";
import {
  amountLine,
  copy,
  pick,
  quotaLabelFor,
  unitLabel,
  type Language,
} from "./i18n";

export type AccountStatus = "low" | "unknown" | "normal";
export type QuotaView = "remaining" | "used";

/**
 * Default low threshold (data.js accountMetrics, state.settings.lowThreshold).
 * Only the default: the notifications slider threads a per-window-memory value
 * through accountStatus() and every low indicator (R4-settings-full).
 */
export const LOW_THRESHOLD = 15;

/** A window is low when its known remaining is at or below the threshold. */
export function isLowWindow(
  window: QuotaWindow,
  threshold: number = LOW_THRESHOLD,
): boolean {
  return (
    window.remainingPercent !== null && window.remainingPercent <= threshold
  );
}

export function minRemainingPercent(account: AccountSnapshot): number | null {
  const known = account.snapshot.windows
    .map((window) => window.remainingPercent)
    .filter((percent): percent is number => percent !== null);
  return known.length ? Math.min(...known) : null;
}

export function maxUsedPercent(account: AccountSnapshot): number | null {
  const known = account.snapshot.windows
    .map((window) => window.usedPercent)
    .filter((percent): percent is number => percent !== null);
  return known.length ? Math.max(...known) : null;
}

/**
 * Account status — the ordered else-if chain of data.js:240-249 verbatim.
 * Order IS priority: overlapping combinations resolve to the first match.
 *  ① known minimum remaining ≤ 15 → low
 *  ② windows present but every remainingPercent unknown → unknown
 *  ③ no windows and no balances → unknown   (before ④: {no windows, no
 *     balances, balanceSufficient:false} is unknown — DeepSeek can return an
 *     empty balance_infos array with balance_sufficient set)
 *  ④ no windows and balanceSufficient === false → low
 *  ⑤ otherwise → normal
 */
export function accountStatus(
  account: AccountSnapshot,
  threshold: number = LOW_THRESHOLD,
): AccountStatus {
  const windows = account.snapshot.windows;
  const minRemaining = minRemainingPercent(account);
  if (minRemaining !== null && minRemaining <= threshold) return "low";
  if (windows.length > 0 && minRemaining === null) return "unknown";
  if (windows.length === 0 && account.snapshot.balances.length === 0)
    return "unknown";
  if (windows.length === 0 && account.snapshot.balanceSufficient === false)
    return "low";
  return "normal";
}

export function statusLabel(status: AccountStatus, language: Language): string {
  if (status === "normal") return pick(copy.normal, language);
  if (status === "low") return pick(copy.low, language);
  return pick(copy.unknown, language);
}

export type EvidenceStatus = ProviderEvidence["status"];

/** Evidence status for a provider name from list_providers; unknown stays undefined. */
export function evidenceStatusFor(
  providerName: string,
  providers: ProviderSummary[],
): EvidenceStatus | undefined {
  return providers.find((provider) => provider.name === providerName)?.evidence
    .status;
}

/**
 * Source label (data.js:258-262 plus the verified tier of views.js:1279-1281).
 * Without a resolvable evidence status the official API label is shown —
 * never "verified".
 */
export function sourceLabel(
  account: AccountSnapshot,
  evidence: EvidenceStatus | undefined,
  language: Language,
): string {
  if (account.snapshot.source === "demo") return pick(copy.simulated, language);
  if (evidence === "experimental") return pick(copy.official_api_exp, language);
  if (evidence === "verified")
    return pick(copy.official_api_verified, language);
  return pick(copy.official_api, language);
}

/** src-tag modifier class for the evidence tier. */
export function sourceTagClass(evidence: EvidenceStatus | undefined): string {
  if (evidence === "experimental") return "exp";
  if (evidence === "verified") return "real";
  return "";
}

/**
 * Vendor mark class. AccountSnapshot carries no provider id (types.ts:3), so
 * callers join AccountSummary.providerId via listAccounts first; the provider
 * name is the fallback. Unknown vendors return "" and fall back to the neutral
 * .provider-mark plate — never derive classes from account ids (real ids are
 * account-{uuid}).
 */
export function markClassFor(
  providerId: string | undefined,
  providerName: string,
): string {
  const id = (providerId ?? "").toLowerCase();
  if (id === "deepseek") return "mark-deepseek";
  if (id === "openrouter") return "mark-openrouter";
  if (id.startsWith("kimi")) return "mark-kimi";
  if (id.startsWith("minimax")) return "mark-minimax";
  if (id.startsWith("glm")) return "mark-glm";
  if (id.startsWith("mimo")) return "mark-mimo";
  const name = providerName.toLowerCase();
  if (name.includes("deepseek")) return "mark-deepseek";
  if (name.includes("openrouter")) return "mark-openrouter";
  if (name.includes("kimi")) return "mark-kimi";
  if (name.includes("minimax")) return "mark-minimax";
  if (name.includes("glm")) return "mark-glm";
  if (name.includes("mimo")) return "mark-mimo";
  if (name.includes("atlas")) return "mark-atlas";
  if (name.includes("nova")) return "mark-nova";
  if (name.includes("orbit")) return "mark-orbit";
  return "";
}

/** Compact two-letter monogram shown inside provider marks (rows/tray/detail). */
export function markLetterFor(providerName: string): string {
  const name = providerName.toLowerCase();
  if (name.includes("openrouter")) return "OR";
  if (name.includes("kimi") && name.includes("open platform")) return "KP";
  if (name.includes("kimi code") || name === "kimi") return "KC";
  if (name.includes("minimax")) return "MM";
  if (name.includes("glm")) return "GL";
  if (name.includes("mimo")) {
    return name.includes("token plan") ? "TP" : "Mi";
  }
  if (name.includes("deepseek")) return "D";
  const trimmed = providerName.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : "?";
}

function resetTimestamp(window: QuotaWindow): number | null {
  const raw = window.resetAt ?? window.nextRecoveryAt;
  if (!raw) return null;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export type WindowRef = {
  account: AccountSnapshot;
  window: QuotaWindow;
  value: number | null;
};

export type ValueStrings = {
  used: string;
  remaining: string;
  remainingUnavailable: string;
  usedUnavailable: string;
};

/**
 * Per-window value text. Amounts are read from the matching side only —
 * used and remaining are never inferred from each other (types.ts:6).
 */
export function windowValueText(
  quota: QuotaWindow,
  view: QuotaView,
  language: Language,
  strings: ValueStrings,
): string {
  const percent =
    view === "remaining" ? quota.remainingPercent : quota.usedPercent;
  const amount = view === "remaining" ? quota.remaining : quota.used;
  const unitFor = (value: string) => unitLabel(quota.unit, value, language);
  const formatAmount = (value: string) => {
    const unit = unitFor(value);
    return `${value}${unit === "%" ? "%" : ` ${unit}`}`;
  };
  const unit = unitFor(amount ?? "");
  if (amount !== null) {
    // F17 / views.js:20-34: amount + limit + unit, no view word; amount known
    // without a limit still shows the number
    return amountLine({
      word: "",
      amount,
      limit: quota.limit,
      unit,
      view: "",
      hasLimit: quota.limit !== null,
    });
  }
  if (percent === null) {
    return view === "used"
      ? strings.usedUnavailable
      : `${strings.remainingUnavailable}${quota.used !== null ? ` · ${strings.used}: ${formatAmount(quota.used)}` : ""}`;
  }
  // percent known without amounts — show the percent (never the bare word)
  return `${Number(percent.toFixed(1))}%`;
}

export function balanceLabel(
  kind: "total" | "granted" | "topped_up" | null,
  language: Language,
  fallback: string,
): string {
  switch (kind) {
    case "total":
      return pick(copy.available, language);
    case "granted":
      return pick(copy.granted_balance, language);
    case "topped_up":
      return pick(copy.topped_up_balance, language);
    case null:
      return fallback;
  }
}

/**
 * Hero focus window (data.js:301-317): known minimum for the remaining view,
 * known maximum for the used view. Windows without a value for the view are
 * skipped; all-unknown yields null and the hero shows —.
 */
export function focusWindow(
  accounts: Overview["accounts"],
  view: QuotaView,
): { account: AccountSnapshot; window: QuotaWindow; value: number } | null {
  let best: {
    account: AccountSnapshot;
    window: QuotaWindow;
    value: number;
  } | null = null;
  for (const account of accounts) {
    for (const window of account.snapshot.windows) {
      const value =
        view === "remaining" ? window.remainingPercent : window.usedPercent;
      if (value === null) continue;
      if (!best) {
        best = { account, window, value };
        continue;
      }
      if (view === "remaining" ? value < best.value : value > best.value) {
        best = { account, window, value };
        continue;
      }
      // Equal percentages: focus the window that resets next so the hero
      // points at the most time-sensitive quota instead of array order.
      if (value === best.value) {
        const candidateReset = resetTimestamp(window);
        const bestReset = resetTimestamp(best.window);
        if (
          candidateReset !== null &&
          (bestReset === null || candidateReset < bestReset)
        ) {
          best = { account, window, value };
        }
      }
    }
  }
  return best;
}

/**
 * All windows ranked for the hero dot chart (data.js:319-344): remaining
 * ascending / used descending, unknown values last. Stable for equal values.
 */
export function heroWindowRows(
  accounts: Overview["accounts"],
  view: QuotaView,
): WindowRef[] {
  const rows: WindowRef[] = [];
  for (const account of accounts) {
    for (const window of account.snapshot.windows) {
      const value =
        view === "remaining" ? window.remainingPercent : window.usedPercent;
      rows.push({ account, window, value });
    }
  }
  rows.sort((a, b) => {
    if (a.value === null && b.value === null) return 0;
    if (a.value === null) return 1;
    if (b.value === null) return -1;
    return view === "remaining" ? a.value - b.value : b.value - a.value;
  });
  return rows;
}

/** Thin delegate: the label table lives in i18n.ts (copy consolidation). */
export function quotaLabel(quota: QuotaWindow, language: Language): string {
  return quotaLabelFor(quota, language);
}
