import { readFileSync } from "node:fs";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { ipc } from "./ipc";
import type { Overview } from "./generated/types";

vi.mock("./ipc", () => ({
  ipc: {
    getOverview: vi.fn(),
    getRefreshStatus: vi.fn().mockResolvedValue({
      inFlight: false,
      lastAttemptAt: null,
      lastSuccessAt: null,
      retryAfter: null,
      error: null,
      stale: false,
      revision: 0n,
    }),
    onRefresh: vi.fn().mockResolvedValue(() => {}),
    onRefreshStatus: vi.fn().mockResolvedValue(() => {}),
    onAccountsChanged: vi.fn().mockResolvedValue(() => {}),
    connectOpenRouter: vi.fn(),
    connectDeepSeek: vi.fn(),
    listAccounts: vi.fn(),
    listProviders: vi.fn(),
    removeAccount: vi.fn().mockResolvedValue(true),
    loadDemo: vi.fn(),
    removeDemo: vi.fn(),
    refresh: vi.fn(),
    hidePanel: vi.fn(),
    showDashboard: vi.fn(),
    setPanelPinned: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  delete document.documentElement.dataset.theme;
  document.documentElement.lang = "en";
});

function account(over: Partial<Overview["accounts"][number]> = {}) {
  return {
    accountId: "account-1",
    providerName: "Atlas",
    alias: "First",
    snapshot: {
      observedAt: "2026-01-01T00:00:00Z",
      source: "demo",
      balanceSufficient: null,
      balances: [],
      windows: [
        {
          windowId: "main",
          label: "Main",
          unit: "request",
          period: { kind: "rolling", seconds: 18000 },
          used: "32",
          remaining: "68",
          limit: "100",
          usedPercent: 32,
          remainingPercent: 68,
          resetAt: null,
          nextRecoveryAt: null,
        },
      ],
      ...over.snapshot,
    },
    ...over,
  } as Overview["accounts"][number];
}

function mount(accounts: Overview["accounts"] = [account()]) {
  vi.mocked(ipc.getOverview).mockResolvedValue({ demo: true, accounts });
  return render(<App />);
}

test("tab order runs icon rail → top bar → content", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const focusables = Array.from(
    document.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  );
  const railIdx = focusables.findIndex((el) => el.closest(".rail"));
  const topbarIdx = focusables.findIndex((el) => el.closest(".topbar"));
  const contentIdx = focusables.findIndex((el) =>
    el.closest(".content-scroll"),
  );
  expect(railIdx).toBeGreaterThanOrEqual(0);
  expect(topbarIdx).toBeGreaterThan(railIdx);
  expect(contentIdx).toBeGreaterThan(topbarIdx);
});

test("row expansion toggles with Enter and Space", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const toggle = screen.getByRole("button", {
    name: "Show details for Atlas, First",
  });
  fireEvent.keyDown(toggle, { key: "Enter" });
  expect(
    screen.getByRole("button", { name: "Hide details for Atlas, First" }),
  ).toHaveAttribute("aria-expanded", "true");
  fireEvent.keyDown(toggle, { key: " " });
  expect(
    screen.getByRole("button", { name: "Show details for Atlas, First" }),
  ).toHaveAttribute("aria-expanded", "false");
});

test("hero segmented and sort select are keyboard-operable", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const tablist = screen.getByRole("tablist", { name: "Quota view" });
  const usedTab = within(tablist).getByRole("tab", { name: "Used" });
  fireEvent.keyDown(within(tablist).getByRole("tab", { name: "Remaining" }), {
    key: "ArrowRight",
  });
  expect(usedTab).toHaveAttribute("aria-selected", "true");
  expect(usedTab).toHaveFocus();
  // native select: browser arrow keys operate it
  const sort = screen.getByRole("combobox", { name: "Sort accounts" });
  sort.focus();
  expect(sort).toHaveFocus();
});

test("aria matrix: tablist/tab, img, status, expanded/current, icon labels", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  expect(
    screen.getByRole("tablist", { name: "Quota view" }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("tab")).toHaveLength(2);
  expect(
    screen.getByRole("img", { name: "Window quota dot chart" }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
  expect(
    screen.getByRole("button", { name: "Show details for Atlas, First" }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(
    screen.getByRole("button", { name: "Search accounts" }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Overview" }),
  ).toHaveAttribute("aria-current", "page");

  // every icon-only button carries an accessible name
  for (const button of screen.getAllByRole("button")) {
    if ((button.textContent ?? "").trim().length === 0) {
      expect(button).toHaveAccessibleName();
    }
  }

  // tray panel: aria-pressed on pin
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Tray panel" }),
  );
  expect(
    within(screen.getByLabelText("Tray quick panel")).getByRole("button", {
      name: "Pin panel",
    }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("aria matrix: dialog + aria-modal on the removal flow", async () => {
  mount([
    account({
      snapshot: {
        observedAt: "2026-01-01T00:00:00Z",
        source: "official_api",
        balanceSufficient: null,
        balances: [],
        windows: [],
      },
    }),
  ]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(
    screen.getByRole("button", { name: "Show details for Atlas, First" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove account" }));
  const dialog = screen.getByRole("dialog", { name: "Remove account" });
  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(dialog).toContainElement(document.activeElement as HTMLElement | null);
});

test("focus-visible ring is defined globally in the stylesheet", () => {
  // :focus-visible coverage: one global rule covers every interactive skin
  const css = readFileSync("src/styles.css", "utf8");
  expect(css).toMatch(
    /:focus-visible\s*\{[^}]*outline: 2px solid var\(--focus-ring\)/,
  );
  expect(css).toMatch(/:focus-visible\s*\{[^}]*outline-offset: 2px/);
});
