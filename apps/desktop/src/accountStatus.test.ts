import { expect, test } from "vitest";
import type { AccountSnapshot, QuotaWindow } from "./generated/types";
import {
  accountStatus,
  balanceLabel,
  focusWindow,
  isLowWindow,
  heroWindowRows,
  markClassFor,
  markLetterFor,
  sourceLabel,
  sourceTagClass,
  windowValueText,
  type ValueStrings,
} from "./accountStatus";
import {
  providerShortName,
  quotaLabelFor,
  quotaShortLabel,
  rowCopy,
} from "./i18n";
import { litDotCount, DOT_COUNT } from "./components/DotChart";

function window(over: Partial<QuotaWindow> = {}): QuotaWindow {
  return {
    windowId: "main",
    label: "Main",
    unit: "request",
    period: { kind: "fixed" },
    used: null,
    remaining: null,
    limit: null,
    usedPercent: null,
    remainingPercent: null,
    resetAt: null,
    nextRecoveryAt: null,
    ...over,
  };
}

function account(
  windows: QuotaWindow[],
  balances: AccountSnapshot["snapshot"]["balances"] = [],
  balanceSufficient: boolean | null = null,
): AccountSnapshot {
  return {
    accountId: "account-x",
    providerName: "Example",
    alias: "Test",
    snapshot: {
      observedAt: "2026-01-01T00:00:00Z",
      source: "demo",
      balanceSufficient,
      balances,
      windows,
    },
  };
}

// data.js:240-249 — ordered else-if chain; order is priority.
test("status: no windows, no balances, balanceSufficient false is unknown (rule 3 beats rule 4)", () => {
  expect(accountStatus(account([], [], false))).toBe("unknown");
});

test("status: no windows, no balances, balanceSufficient null is unknown", () => {
  expect(accountStatus(account([], [], null))).toBe("unknown");
});

test("status: no windows with balances and balanceSufficient false is low", () => {
  const acc = account(
    [],
    [{ amount: "0", currency: "USD", kind: "total" }],
    false,
  );
  expect(accountStatus(acc)).toBe("low");
});

test("status: no windows with balances and null/true sufficiency is normal", () => {
  expect(
    accountStatus(
      account([], [{ amount: "1", currency: "USD", kind: null }], null),
    ),
  ).toBe("normal");
  expect(
    accountStatus(
      account([], [{ amount: "1", currency: "USD", kind: null }], true),
    ),
  ).toBe("normal");
});

test("status: windows present with every remaining unknown is unknown", () => {
  expect(
    accountStatus(
      account([
        window({ usedPercent: 10, used: "9" }),
        window({ windowId: "b" }),
      ]),
    ),
  ).toBe("unknown");
});

test("status: minimum known remaining at or below 15 is low", () => {
  expect(
    accountStatus(
      account([
        window({ remainingPercent: 40 }),
        window({ windowId: "b", remainingPercent: 15 }),
      ]),
    ),
  ).toBe("low");
});

test("status: known remaining above 15 is normal", () => {
  expect(accountStatus(account([window({ remainingPercent: 15.1 })]))).toBe(
    "normal",
  );
});

// Overlap: windows exist, some unknown, one known low — rule 1 fires first.
test("status: overlapping low + unknown windows resolves to low", () => {
  expect(
    accountStatus(
      account([
        window({ windowId: "unknown" }),
        window({ windowId: "low", remainingPercent: 10 }),
      ]),
    ),
  ).toBe("low");
});

// Overlap: no windows, no balances, sufficiency false must NOT be low (DeepSeek
// empty balance_infos case: balance_sufficient still Some(false)).
test("status: empty balance_infos with sufficiency false stays unknown", () => {
  expect(accountStatus(account([], [], false))).toBe("unknown");
});

test("source labels: demo / experimental / verified / fallback", () => {
  const demo = account([]);
  expect(sourceLabel(demo, undefined, "en")).toBe("Simulated");
  expect(sourceLabel(demo, "verified", "zh")).toBe("模拟数据");

  const official = {
    ...account([]),
    snapshot: { ...account([]).snapshot, source: "official_api" as const },
  };
  expect(sourceLabel(official, "experimental", "en")).toBe(
    "Official API · Exp.",
  );
  expect(sourceLabel(official, "experimental", "zh")).toBe("官方 API · 实验性");
  expect(sourceLabel(official, "verified", "en")).toBe(
    "Official API · Verified",
  );
  expect(sourceLabel(official, "verified", "zh")).toBe("官方 API · 已验证");
  // unresolvable evidence never claims verified
  expect(sourceLabel(official, undefined, "en")).toBe("Official API");
  expect(sourceLabel(official, "planned", "en")).toBe("Official API");
  expect(sourceLabel(official, undefined, "zh")).toBe("官方 API");
  expect(sourceTagClass("experimental")).toBe("exp");
  expect(sourceTagClass("verified")).toBe("real");
  expect(sourceTagClass(undefined)).toBe("");
});

test("mark classes: providerId wins, name is the fallback, unknown falls back to neutral", () => {
  expect(markClassFor("deepseek", "Whatever")).toBe("mark-deepseek");
  expect(markClassFor("openrouter", "Whatever")).toBe("mark-openrouter");
  expect(markClassFor(undefined, "DeepSeek")).toBe("mark-deepseek");
  expect(markClassFor(undefined, "OpenRouter")).toBe("mark-openrouter");
  expect(markClassFor("kimi-code-cn", "Kimi Code (CN)")).toBe("mark-kimi");
  expect(markClassFor("minimax-global", "MiniMax M Plan (Global)")).toBe(
    "mark-minimax",
  );
  expect(markClassFor("glm-coding-cn", "GLM Coding Plan (CN)")).toBe(
    "mark-glm",
  );
  expect(markClassFor("mimo-token-plan", "Xiaomi MiMo Token Plan")).toBe(
    "mark-mimo",
  );
  expect(markClassFor(undefined, "Kimi Open Platform (CN)")).toBe("mark-kimi");
  expect(markClassFor(undefined, "GLM Coding Plan (Global)")).toBe("mark-glm");
  expect(markClassFor(undefined, "Atlas Code")).toBe("mark-atlas");
  expect(markClassFor(undefined, "Nova Studio")).toBe("mark-nova");
  expect(markClassFor(undefined, "Orbit API")).toBe("mark-orbit");
  // neutral fallback plate (no vendor class)
  expect(markClassFor(undefined, "Mystery Vendor")).toBe("");
  expect(markClassFor("other-id", "Mystery Vendor")).toBe("");
});

test("provider monograms and short chart captions cover mainstream providers", () => {
  expect(markLetterFor("DeepSeek")).toBe("D");
  expect(markLetterFor("OpenRouter")).toBe("OR");
  expect(markLetterFor("Kimi Code (CN)")).toBe("KC");
  expect(markLetterFor("Kimi Open Platform (Global)")).toBe("KP");
  expect(markLetterFor("MiniMax M Plan (CN)")).toBe("MM");
  expect(markLetterFor("GLM Coding Plan (CN)")).toBe("GL");
  expect(markLetterFor("Xiaomi MiMo Balance")).toBe("Mi");
  expect(markLetterFor("Xiaomi MiMo Token Plan")).toBe("TP");
  expect(markLetterFor("Atlas Code")).toBe("A");
  expect(providerShortName("GLM Coding Plan (CN)", "zh")).toBe("GLM");
  expect(providerShortName("MiniMax M Plan (Global)", "zh")).toBe("MiniMax");
  expect(providerShortName("Kimi Open Platform (CN)", "zh")).toBe("Kimi 平台");
  expect(providerShortName("Kimi Open Platform (CN)", "en")).toBe(
    "Kimi Platform",
  );
  expect(providerShortName("Xiaomi MiMo Token Plan", "zh")).toBe("MiMo Plan");
  expect(providerShortName("Xiaomi MiMo Balance", "zh")).toBe("MiMo");
});

test("known provider windows localize in zh and keep provider labels in en", () => {
  const five = window({
    windowId: "five-hour",
    label: "5-hour window",
    unit: "percent",
  });
  const monthly = window({
    windowId: "monthly-code",
    label: "Monthly Code quota",
    unit: "percent",
  });
  const credits = window({
    windowId: "token-plan-period",
    label: "Token Plan credits",
    unit: "credit",
  });
  const legacy = window({
    windowId: "legacy-id",
    label: "5-hour window",
    unit: "percent",
  });
  expect(quotaLabelFor(five, "zh")).toBe("5 小时窗口");
  expect(quotaLabelFor(monthly, "zh")).toBe("月度 Code 额度");
  expect(quotaLabelFor(credits, "zh")).toBe("Token Plan 周期积分");
  expect(quotaLabelFor(legacy, "zh")).toBe("5 小时窗口");
  expect(quotaLabelFor(five, "en")).toBe("5-hour window");
  expect(quotaShortLabel("five-hour", "5-hour window", "zh")).toBe("5 小时");
  expect(quotaShortLabel("five-hour", "5-hour window", "en")).toBe("5h");
  expect(quotaShortLabel("monthly-code", "Monthly Code quota", "zh")).toBe(
    "月 Code",
  );
  expect(quotaShortLabel("legacy-id", "5-hour window", "zh")).toBe("5 小时");
});

test("focus window tie-break prefers the sooner reset, then array order", () => {
  const accounts = [
    account([
      window({
        windowId: "later",
        remainingPercent: 20,
        usedPercent: 80,
        resetAt: "2026-01-02T00:00:00Z",
      }),
    ]),
    account([
      window({
        windowId: "sooner",
        remainingPercent: 20,
        usedPercent: 80,
        resetAt: "2026-01-01T06:00:00Z",
      }),
    ]),
    account([
      window({
        windowId: "no-reset",
        remainingPercent: 20,
        usedPercent: 80,
      }),
    ]),
  ];
  expect(focusWindow(accounts, "remaining")?.window.windowId).toBe("sooner");
  expect(focusWindow(accounts, "used")?.window.windowId).toBe("sooner");
  const noResets = [
    account([window({ windowId: "first", remainingPercent: 5 })]),
    account([window({ windowId: "second", remainingPercent: 5 })]),
  ];
  expect(focusWindow(noResets, "remaining")?.window.windowId).toBe("first");
});

test("focus window: remaining takes the known minimum, used the known maximum", () => {
  const accounts = [
    account([window({ windowId: "a", remainingPercent: 50, usedPercent: 50 })]),
    account([window({ windowId: "b", remainingPercent: 12, usedPercent: 88 })]),
    account([window({ windowId: "c" })]),
  ];
  const forRemaining = focusWindow(accounts, "remaining");
  expect(forRemaining?.window.windowId).toBe("b");
  expect(forRemaining?.value).toBe(12);
  const forUsed = focusWindow(accounts, "used");
  expect(forUsed?.window.windowId).toBe("b");
  expect(forUsed?.value).toBe(88);
  expect(focusWindow([account([window()])], "remaining")).toBeNull();
});

test("hero rows: remaining ascending / used descending with unknown last", () => {
  const accounts = [
    account([window({ windowId: "a", remainingPercent: 50, usedPercent: 50 })]),
    account([window({ windowId: "b", remainingPercent: 12, usedPercent: 88 })]),
    account([window({ windowId: "c" })]),
    account([window({ windowId: "d", remainingPercent: 30, usedPercent: 20 })]),
  ];
  expect(
    heroWindowRows(accounts, "remaining").map((row) => row.window.windowId),
  ).toEqual(["b", "d", "a", "c"]);
  expect(
    heroWindowRows(accounts, "used").map((row) => row.window.windowId),
  ).toEqual(["b", "a", "d", "c"]);
});

test("dot chart lighting is round(pct / 100 * 48)", () => {
  expect(DOT_COUNT).toBe(48);
  expect(litDotCount(100)).toBe(48);
  expect(litDotCount(0)).toBe(0);
  expect(litDotCount(50)).toBe(24);
  expect(litDotCount(68)).toBe(33);
  expect(litDotCount(null)).toBe(0);
  expect(litDotCount(150)).toBe(48);
  expect(litDotCount(-5)).toBe(0);
});

// F17: window value text is "amount / limit unit" — never a view word.
const enStrings: ValueStrings = {
  used: rowCopy.en.used,
  remaining: rowCopy.en.remaining,
  remainingUnavailable: rowCopy.en.remainingUnavailable,
  usedUnavailable: rowCopy.en.usedUnavailable,
};
const zhStrings: ValueStrings = {
  used: rowCopy.zh.used,
  remaining: rowCopy.zh.remaining,
  remainingUnavailable: rowCopy.zh.remainingUnavailable,
  usedUnavailable: rowCopy.zh.usedUnavailable,
};

test("F17: value text formats amount / limit unit without a view word", () => {
  const main = window({
    used: "32",
    remaining: "68",
    limit: "100",
    usedPercent: 32,
    remainingPercent: 68,
    unit: "request",
  });
  expect(windowValueText(main, "used", "en", enStrings)).toBe(
    "32 / 100 requests",
  );
  expect(windowValueText(main, "remaining", "en", enStrings)).toBe(
    "68 / 100 requests",
  );
  expect(windowValueText(main, "used", "zh", zhStrings)).toBe("32 / 100 次");
});

test("F17: a large amount without a limit keeps its number and unit", () => {
  const large = window({
    used: "9007199254740993",
    unit: "token",
    period: { kind: "unknown" },
  });
  expect(windowValueText(large, "used", "en", enStrings)).toBe(
    "9007199254740993 tokens",
  );
});

test("F17: percent-only windows show the percent, never the bare word", () => {
  const weekly = window({
    windowId: "weekly",
    label: "Weekly",
    unit: "percent",
    remainingPercent: 45,
    usedPercent: null,
    period: { kind: "fixed" },
  });
  expect(windowValueText(weekly, "remaining", "en", enStrings)).toBe("45%");
  // used side has nothing known — the unavailable word is the honest answer
  expect(windowValueText(weekly, "used", "en", enStrings)).toBe(
    "Used amount unavailable",
  );
});

test("F17: all-unknown windows say unavailable and never zero", () => {
  const unknown = window({ windowId: "unknown", unit: "token" });
  expect(windowValueText(unknown, "remaining", "en", enStrings)).toBe(
    "Remaining amount unavailable",
  );
  expect(windowValueText(unknown, "used", "en", enStrings)).toBe(
    "Used amount unavailable",
  );
  // a known opposite-side amount is disclosed, still without inventing values
  const partial = window({
    windowId: "partial",
    unit: "credit",
    used: "0.123456789",
  });
  expect(windowValueText(partial, "remaining", "en", enStrings)).toBe(
    "Remaining amount unavailable · Used: 0.123456789 credits",
  );
});

test("F32: balance labels fall back to the language-correct Balance word", () => {
  expect(balanceLabel(null, "en", "Balance")).toBe("Balance");
  expect(balanceLabel(null, "zh", "余额")).toBe("余额");
  expect(balanceLabel("total", "en", "Balance")).toBe("Available balance");
  expect(balanceLabel("granted", "en", "Balance")).toBe("Granted balance");
  expect(balanceLabel("topped_up", "en", "Balance")).toBe("Topped-up balance");
});

test("R4: accountStatus takes the low threshold as a parameter", () => {
  const at = (percent: number) =>
    account([window({ remainingPercent: percent })]);
  // 15% default regression
  expect(accountStatus(at(20))).toBe("normal");
  expect(accountStatus(at(15))).toBe("low");
  expect(accountStatus(at(16))).toBe("normal");
  // window-memory thresholds apply to the same chain, inclusive boundary (<=)
  expect(accountStatus(at(20), 25)).toBe("low");
  expect(accountStatus(at(20), 20)).toBe("low");
  expect(accountStatus(at(20), 19)).toBe("normal");
  expect(accountStatus(at(40), 40)).toBe("low");
  expect(accountStatus(at(41), 40)).toBe("normal");
});

test("R4: isLowWindow shares the threshold semantics", () => {
  expect(isLowWindow(window({ remainingPercent: 20 }), 25)).toBe(true);
  expect(isLowWindow(window({ remainingPercent: 20 }), 20)).toBe(true);
  expect(isLowWindow(window({ remainingPercent: 20 }), 19)).toBe(false);
  expect(isLowWindow(window({ remainingPercent: null }), 25)).toBe(false);
  expect(isLowWindow(window({ remainingPercent: 15 }))).toBe(true);
  expect(isLowWindow(window({ remainingPercent: 16 }))).toBe(false);
});
