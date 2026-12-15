import type {
  AccountSnapshot,
  Overview,
  ProviderEvidence,
  ProviderSummary,
  QuotaWindow,
} from "./generated/types";
import type { Language } from "./i18n";

export type AccountStatus = "low" | "unknown" | "normal";
export type QuotaView = "remaining" | "used";

/** Matches the prototype low threshold (data.js accountMetrics, state.settings.lowThreshold). */
export const LOW_THRESHOLD = 15;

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
export function accountStatus(account: AccountSnapshot): AccountStatus {
  const windows = account.snapshot.windows;
  const minRemaining = minRemainingPercent(account);
  if (minRemaining !== null && minRemaining <= LOW_THRESHOLD) return "low";
  if (windows.length > 0 && minRemaining === null) return "unknown";
  if (windows.length === 0 && account.snapshot.balances.length === 0)
    return "unknown";
  if (windows.length === 0 && account.snapshot.balanceSufficient === false)
    return "low";
  return "normal";
}

export function statusLabel(status: AccountStatus, language: Language): string {
  if (status === "normal") return language === "zh" ? "正常" : "Normal";
  if (status === "low") return language === "zh" ? "偏低" : "Low";
  return language === "zh" ? "未知" : "Unknown";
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
  if (account.snapshot.source === "demo")
    return language === "zh" ? "模拟数据" : "Simulated";
  if (evidence === "experimental")
    return language === "zh" ? "官方 API · 实验性" : "Official API · Exp.";
  if (evidence === "verified")
    return language === "zh" ? "官方 API · 已验证" : "Official API · Verified";
  return language === "zh" ? "官方 API" : "Official API";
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
  const name = providerName.toLowerCase();
  if (name.includes("deepseek")) return "mark-deepseek";
  if (name.includes("openrouter")) return "mark-openrouter";
  if (name.includes("atlas")) return "mark-atlas";
  if (name.includes("nova")) return "mark-nova";
  if (name.includes("orbit")) return "mark-orbit";
  return "";
}

export type WindowRef = {
  account: AccountSnapshot;
  window: QuotaWindow;
  value: number | null;
};

/** Localized window label (App copy: windowId table with the provider label fallback). */
export function quotaLabel(quota: QuotaWindow, language: Language): string {
  if (language === "en") return quota.label;
  const labels: Record<string, string> = {
    "usage-total": "总用量",
    "usage-daily": "今日用量（UTC）",
    "usage-weekly": "本周用量（UTC）",
    "usage-monthly": "本月用量（UTC）",
    "free-model-daily": "免费模型等级额度 · 每日（UTC）",
  };
  if (quota.windowId === "key-limit") {
    if (quota.label.endsWith("· daily")) return "密钥积分上限 · 每日";
    if (quota.label.endsWith("· weekly")) return "密钥积分上限 · 每周";
    if (quota.label.endsWith("· monthly")) return "密钥积分上限 · 每月";
    if (quota.label.endsWith("· unlimited")) return "密钥积分上限 · 无限制";
    return "密钥积分上限";
  }
  return labels[quota.windowId] ?? quota.label;
}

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
  const unitFor = (value: string) =>
    quota.unit === "percent"
      ? "%"
      : language === "zh"
        ? { request: "次", token: "Token", credit: "积分" }[quota.unit]
        : `${quota.unit}${value === "1" ? "" : "s"}`;
  const formatAmount = (value: string) => {
    const unit = unitFor(value);
    return `${value}${unit === "%" ? "%" : ` ${unit}`}`;
  };
  const unit = unitFor(amount ?? "");
  if (amount !== null) {
    return language === "zh"
      ? `${view === "used" ? strings.used : strings.remaining} ${amount}${quota.limit !== null ? ` / ${quota.limit}` : ""}${unit === "%" ? "%" : ` ${unit}`}`
      : `${amount}${quota.limit !== null ? ` / ${quota.limit}` : ""} ${unit} ${view}`;
  }
  if (percent === null) {
    return view === "used"
      ? strings.usedUnavailable
      : `${strings.remainingUnavailable}${quota.used !== null ? ` · ${strings.used}: ${formatAmount(quota.used)}` : ""}`;
  }
  return view === "used" ? strings.used : strings.remaining;
}

export function balanceLabel(
  kind: "total" | "granted" | "topped_up" | null,
  language: Language,
  fallback: string,
): string {
  switch (kind) {
    case "total":
      return language === "zh" ? "可用余额" : "Available balance";
    case "granted":
      return language === "zh" ? "赠送余额" : "Granted balance";
    case "topped_up":
      return language === "zh" ? "充值余额" : "Topped-up balance";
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
