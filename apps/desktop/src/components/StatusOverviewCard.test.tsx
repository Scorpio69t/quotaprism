import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { AccountSnapshot, QuotaWindow } from "../generated/types";
import { StatusOverviewCard } from "./StatusOverviewCard";

afterEach(cleanup);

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
    accountId: `account-${Math.random().toString(36).slice(2)}`,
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

/** Render the card and read the legend as { label: count }. */
function legendCounts(accounts: AccountSnapshot[]): Record<string, string> {
  render(<StatusOverviewCard accounts={accounts} language="en" />);
  const section = screen
    .getByRole("heading", { name: "Status overview" })
    .closest("section");
  if (!section) throw new Error("status card not found");
  const out: Record<string, string> = {};
  for (const row of section.querySelectorAll(".legend-row")) {
    const label = row.querySelector("strong")?.textContent ?? "";
    const count = row.querySelector(".num")?.textContent ?? "";
    out[label] = count;
  }
  return out;
}

test("counts follow the accountStatus rule chain, overlap combos included", () => {
  // ③ before ④: {no windows, no balances, sufficiency false} is unknown, not low
  expect(legendCounts([account([], [], false)])).toEqual({
    Normal: "0",
    Low: "0",
    Unknown: "1",
  });
});

test("balance-only account with insufficient funds counts as low", () => {
  expect(
    legendCounts([
      account([], [{ amount: "0", currency: "USD", kind: "total" }], false),
    ]),
  ).toEqual({ Normal: "0", Low: "1", Unknown: "0" });
});

test("balance-only account without insufficiency counts as normal", () => {
  expect(
    legendCounts([
      account([], [{ amount: "1", currency: "USD", kind: null }], null),
    ]),
  ).toEqual({ Normal: "1", Low: "0", Unknown: "0" });
});

test("windows present with every remaining unknown counts as unknown", () => {
  expect(
    legendCounts([account([window({ usedPercent: 10, used: "9" })])]),
  ).toEqual({ Normal: "0", Low: "0", Unknown: "1" });
});

test("a low window wins over an unknown window (rule 1 has priority)", () => {
  expect(
    legendCounts([
      account([
        window({ windowId: "unknown" }),
        window({ windowId: "low", remainingPercent: 10 }),
      ]),
    ]),
  ).toEqual({ Normal: "0", Low: "1", Unknown: "0" });
});

test("known remaining above the threshold counts as normal", () => {
  expect(legendCounts([account([window({ remainingPercent: 50 })])])).toEqual({
    Normal: "1",
    Low: "0",
    Unknown: "0",
  });
});

test("mixed accounts render bar segments with dot, label and count per row", () => {
  cleanup();
  const accounts = [
    account([window({ remainingPercent: 50 })]),
    account([window({ remainingPercent: 20 })]),
    account([], [{ amount: "0", currency: "USD", kind: "total" }], false),
    account([window()]),
    account([], [], false),
    account([], [{ amount: "5", currency: "USD", kind: null }], true),
  ];
  render(<StatusOverviewCard accounts={accounts} language="en" />);
  const section = screen
    .getByRole("heading", { name: "Status overview" })
    .closest("section");
  if (!section) throw new Error("status card not found");

  // card head carries the alert threshold
  expect(within(section).getByText("Threshold 15%")).toBeInTheDocument();

  // distribution bar: one colored segment per non-zero class
  const segments = section.querySelectorAll(".segbar > span");
  expect(segments).toHaveLength(3);
  expect(segments[0]).toHaveClass("s-normal");
  expect(segments[1]).toHaveClass("s-low");
  expect(segments[2]).toHaveClass("s-unknown");
  expect((segments[0] as HTMLElement).style.flexGrow).toBe("3");
  expect((segments[1] as HTMLElement).style.flexGrow).toBe("1");
  expect((segments[2] as HTMLElement).style.flexGrow).toBe("2");

  // legend: color dot + text label + count per row
  const rows = section.querySelectorAll(".legend-row");
  expect(rows).toHaveLength(3);
  const expectRow = (
    row: Element,
    label: string,
    dot: string,
    count: string,
    share: string,
  ) => {
    expect(row.querySelector(`.legend-dot.${dot}`)).not.toBeNull();
    expect(within(row as HTMLElement).getByText(label)).toBeInTheDocument();
    expect(row.querySelector(".num")).toHaveTextContent(count);
    expect(row.querySelector(".mono")).toHaveTextContent(share);
  };
  expectRow(rows[0], "Normal", "normal", "3", "50%");
  expectRow(rows[1], "Low", "low", "1", "17%");
  expectRow(rows[2], "Unknown", "unknown", "2", "33%");
});
