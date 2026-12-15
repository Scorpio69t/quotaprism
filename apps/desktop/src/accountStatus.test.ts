import { expect, test } from "vitest";
import type { AccountSnapshot, QuotaWindow } from "./generated/types";
import {
  accountStatus,
  focusWindow,
  heroWindowRows,
  markClassFor,
  sourceLabel,
  sourceTagClass,
} from "./accountStatus";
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
  expect(markClassFor(undefined, "Atlas Code")).toBe("mark-atlas");
  expect(markClassFor(undefined, "Nova Studio")).toBe("mark-nova");
  expect(markClassFor(undefined, "Orbit API")).toBe("mark-orbit");
  // neutral fallback plate (no vendor class)
  expect(markClassFor(undefined, "Mystery Vendor")).toBe("");
  expect(markClassFor("other-id", "Mystery Vendor")).toBe("");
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
