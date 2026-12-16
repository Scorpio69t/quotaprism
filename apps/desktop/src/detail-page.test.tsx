/**
 * R2-account-detail acceptance tests (frontend mock level):
 * detail page renders hero / window details / source & freshness / actions;
 * unknown renders "—"; balances render per currency; rename/toggle/remove/refresh
 * hit the typed IPC; both detail entries (row [›] and the expanded-region
 * button) work; keyboard: back, segmented arrows, modal focus trap, switch.
 * Notification entries stay locate-only — see App.test.tsx "notification entry
 * locates the account row without a detail route" and r1-review.test.tsx "F7".
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { ipc } from "./ipc";
import type {
  AccountDetail,
  AccountSnapshot,
  Overview,
  QuotaWindow,
} from "./generated/types";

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
    onRefresh: vi.fn(),
    onRefreshStatus: vi.fn().mockResolvedValue(() => {}),
    onAccountsChanged: vi.fn().mockResolvedValue(() => {}),
    connectOpenRouter: vi.fn(),
    connectDeepSeek: vi.fn(),
    listAccounts: vi.fn(),
    listProviders: vi.fn(),
    getAccount: vi.fn(),
    addAccount: vi.fn(),
    updateAccount: vi.fn(),
    removeAccount: vi.fn(),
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

const rollingWindow: QuotaWindow = {
  windowId: "rolling",
  label: "5-hour window",
  unit: "request",
  period: { kind: "rolling", seconds: 18000 },
  used: "32",
  remaining: "68",
  limit: "100",
  usedPercent: 32,
  remainingPercent: 68,
  resetAt: "2026-01-02T00:00:00Z",
  nextRecoveryAt: "2026-01-01T01:18:00Z",
};

const unknownWindow: QuotaWindow = {
  windowId: "other",
  label: "Weekly window",
  unit: "percent",
  period: { kind: "unknown" },
  used: null,
  remaining: null,
  limit: null,
  usedPercent: null,
  remainingPercent: 45,
  resetAt: null,
  nextRecoveryAt: null,
};

const atlasSnapshot: AccountSnapshot["snapshot"] = {
  observedAt: "2026-01-01T00:00:00Z",
  source: "demo",
  windows: [rollingWindow, unknownWindow],
  balances: [],
  balanceSufficient: null,
};

const atlasDetail: AccountDetail = {
  summary: {
    accountId: "account-1",
    providerId: "demo",
    providerName: "Atlas",
    alias: "First",
    credentialRef: null,
    enabled: true,
    createdAt: "2026-01-01T00:00:00Z",
  },
  snapshot: atlasSnapshot,
  evidence: {
    status: "verified",
    sourceUrl: null,
    evidenceNote: "Offline synthetic fixture",
    verifiedAt: null,
  },
};

const deepseekDetail: AccountDetail = {
  summary: {
    accountId: "account-2",
    providerId: "deepseek",
    providerName: "DeepSeek",
    alias: "Personal",
    credentialRef: "account:account-2",
    enabled: true,
    createdAt: "2026-01-01T00:00:00Z",
  },
  snapshot: {
    observedAt: "2026-01-01T00:00:00Z",
    source: "official_api",
    windows: [],
    balances: [
      { amount: "49.5889", currency: "CNY", kind: "total" },
      { amount: "10.00", currency: "CNY", kind: "granted" },
      { amount: "39.5889", currency: "CNY", kind: "topped_up" },
      { amount: "0.00123456", currency: "USD", kind: "total" },
      { amount: null, currency: "USD", kind: null },
    ],
    balanceSufficient: true,
  },
  evidence: {
    status: "experimental",
    sourceUrl: null,
    evidenceNote: "",
    verifiedAt: null,
  },
};

function account(
  id: string,
  name: string,
  alias: string,
  over: Partial<AccountSnapshot> = {},
): AccountSnapshot {
  return {
    accountId: id,
    providerName: name,
    alias,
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
          period: { kind: "fixed" },
          used: "50",
          remaining: "50",
          limit: "100",
          usedPercent: 50,
          remainingPercent: 50,
          resetAt: null,
          nextRecoveryAt: null,
        },
      ],
      ...over.snapshot,
    },
    ...over,
  };
}

function mount(accounts: AccountSnapshot[]) {
  const overview: Overview = { demo: true, accounts };
  vi.mocked(ipc.getOverview).mockResolvedValue(overview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.listAccounts).mockResolvedValue([]);
  vi.mocked(ipc.listProviders).mockResolvedValue([]);
  vi.mocked(ipc.updateAccount).mockResolvedValue(atlasDetail.summary);
  vi.mocked(ipc.removeAccount).mockResolvedValue(true);
  vi.mocked(ipc.refresh).mockResolvedValue(undefined);
  return render(<App />);
}

async function openViaRowGo() {
  fireEvent.click(screen.getByRole("button", { name: "View details" }));
  await screen.findByRole("heading", { name: "Account detail" });
}

test("detail top bar groups the back button with the title (preview layout)", async () => {
  // detail-*.png keep back + title at the left; a bare 3-child space-between
  // topbar floats the title to the center
  vi.mocked(ipc.getAccount).mockResolvedValue(atlasDetail);
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();
  const group = document.querySelector(".topbar-left");
  expect(group).not.toBeNull();
  expect(group?.querySelector(".topbar-back")).not.toBeNull();
  expect(group?.querySelector("h1")).toHaveTextContent("Account detail");
});

test("detail page renders hero, window details, source & freshness and actions", async () => {
  vi.mocked(ipc.getAccount).mockResolvedValue(atlasDetail);
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();

  // hero: identity + window tabs + big figure + 28-dot meter
  expect(screen.getByRole("heading", { name: "Atlas" })).toBeInTheDocument();
  const hero = document.querySelector(".detail-hero");
  if (!hero) throw new Error("detail hero missing");
  const heroText = hero.textContent ?? "";
  expect(heroText).toContain("First");
  expect(heroText).toContain("Simulated");
  const tablist = screen.getByRole("tablist", { name: "Select window" });
  const tabs = within(tablist).getAllByRole("tab");
  expect(tabs.map((tab) => tab.textContent)).toEqual([
    "5-hour window",
    "Weekly window",
  ]);
  expect(tabs[0]).toHaveAttribute("aria-selected", "true");
  expect(document.querySelector(".detail-big")?.textContent).toContain("68");
  expect(document.querySelectorAll(".big-dots .dot")).toHaveLength(28);

  // three-cell info grid: Remaining / Used / Next recovery (all known)
  const meta = document.querySelector(".detail-meta-grid");
  if (!meta) throw new Error("meta grid missing");
  const metaText = meta.textContent ?? "";
  expect(metaText).toContain("Remaining");
  expect(metaText).toContain("68 / 100 requests");
  expect(metaText).toContain("Used");
  expect(metaText).toContain("32 / 100 requests");
  expect(metaText).toContain("Next recovery");

  // window detail card: per-window values, period, and the unknown = — rule
  expect(screen.getByText("Window details")).toBeInTheDocument();
  expect(screen.getByText("2 windows")).toBeInTheDocument();
  const items = document.querySelectorAll(".window-item");
  expect(items).toHaveLength(2);
  const first = items[0].textContent ?? "";
  expect(first).toContain("5-hour window");
  expect(first).toContain("Rolling");
  expect(first).toContain("68 / 100 requests");
  expect(first).toContain("100"); // limit
  expect(first).toContain("Rolling · 18000 seconds");
  expect(first).toContain("2026"); // absolute reset/next-recovery times
  const second = items[1].textContent ?? "";
  expect(second).toContain("Weekly window");
  expect(second).toContain("45%");
  // used / limit / resets / next recovery are unknown -> "—"
  expect(second).toContain("—");

  // source & freshness: source label, evidence tier, relative + absolute time
  const side = document.querySelector(".detail-side");
  if (!side) throw new Error("detail side missing");
  const sideText = side.textContent ?? "";
  expect(sideText).toContain("Source & freshness");
  expect(sideText).toContain("Source");
  expect(sideText).toContain("Simulated");
  expect(sideText).toContain("Evidence");
  expect(sideText).toContain("Offline demo data");
  expect(sideText).toContain("Last success");
  expect(sideText).toMatch(/ago|just now/); // relative
  expect(sideText).toContain("2026"); // absolute
  expect(sideText).toContain("Interval");
  expect(sideText).toContain("Manual");
  expect(sideText).toContain("Freshness");
  expect(sideText).toContain("Fresh");
  expect(sideText).toContain("Last error");
  expect(sideText).toContain("None");

  // account actions
  expect(sideText).toContain("Account actions");
  expect(
    within(side as HTMLElement).getByRole("button", { name: "Refresh now" }),
  ).toBeInTheDocument();
  expect(
    within(side as HTMLElement).getByRole("button", { name: "Rename alias" }),
  ).toBeInTheDocument();
  expect(
    within(side as HTMLElement).getByRole("switch", { name: "Enabled" }),
  ).toHaveAttribute("aria-checked", "true");
  expect(
    within(side as HTMLElement).getByRole("button", { name: "Remove account" }),
  ).toBeInTheDocument();
});

test("the balance chip rides the identity row with its green semantics", async () => {
  // prototype views.js:631-646: chip green + check in .detail-head (top-right),
  // never inside .detail-note
  vi.mocked(ipc.getAccount).mockResolvedValue(deepseekDetail);
  mount([
    account("account-2", "DeepSeek", "Personal", {
      snapshot: deepseekDetail.snapshot!,
    }),
  ]);
  await screen.findByText("DeepSeek", { selector: ".row-id strong" });
  await openViaRowGo();
  const chip = document.querySelector(".detail-head .chip.green");
  expect(chip).not.toBeNull();
  expect(chip).toHaveTextContent("Funds available");
  expect(chip?.querySelector("svg")).not.toBeNull();
  expect(document.querySelector(".detail-note .chip")).toBeNull();
});

test("an insufficient balance shows the amber chip in the identity row", async () => {
  const detail: AccountDetail = {
    ...deepseekDetail,
    snapshot: { ...deepseekDetail.snapshot!, balanceSufficient: false },
  };
  vi.mocked(ipc.getAccount).mockResolvedValue(detail);
  mount([
    account("account-2", "DeepSeek", "Personal", {
      snapshot: detail.snapshot!,
    }),
  ]);
  await screen.findByText("DeepSeek", { selector: ".row-id strong" });
  await openViaRowGo();
  const chip = document.querySelector(".detail-head .chip.amber");
  expect(chip).not.toBeNull();
  expect(chip).toHaveTextContent("Insufficient");
  expect(document.querySelector(".detail-head .chip.green")).toBeNull();
  expect(document.querySelector(".detail-note .chip")).toBeNull();
});

test("balance account renders per-currency rows and the data notes", async () => {
  vi.mocked(ipc.getAccount).mockResolvedValue(deepseekDetail);
  mount([
    account("account-2", "DeepSeek", "Personal", {
      snapshot: deepseekDetail.snapshot!,
    }),
  ]);
  await screen.findByText("DeepSeek", { selector: ".row-id strong" });
  await openViaRowGo();

  // hero big amount + per-currency rows (independent, never summed)
  expect(screen.getAllByText("¥49.5889")).toHaveLength(2);
  const rows = document.querySelectorAll(".balance-currency");
  expect(rows).toHaveLength(2);
  expect(rows[0].textContent).toContain("CNY");
  expect(rows[0].textContent).toContain("Granted balance");
  expect(rows[0].textContent).toContain("¥10.00");
  expect(rows[0].textContent).toContain("¥39.5889");
  expect(rows[1].textContent).toContain("USD");
  expect(rows[1].textContent).toContain("$0.00123456");
  // the kind-less split falls back to the language-correct Balance word
  expect(rows[1].textContent).toContain("Balance");
  expect(rows[1].textContent).toContain("—");

  // three-cell grid: currencies / quota percentage / API availability
  const meta = document.querySelector(".detail-meta-grid");
  const metaText = meta?.textContent ?? "";
  expect(metaText).toContain("Currencies");
  expect(metaText).toContain("CNY · USD");
  expect(metaText).toContain("Not applicable");
  expect(metaText).toContain("Sufficient");

  // data notes instead of a window card
  expect(screen.getByText("Data notes")).toBeInTheDocument();
  expect(screen.getByText("Balance composition")).toBeInTheDocument();
  expect(
    screen.getByText("A balance is not a credit quota; no percentages"),
  ).toBeInTheDocument();
  expect(screen.queryByText("Window details")).not.toBeInTheDocument();

  // experimental evidence tier is labelled honestly
  expect(document.querySelector(".detail-side")?.textContent).toContain(
    "Experimental integration",
  );
});

test("row [›] opens the detail page and Back returns to the overview", async () => {
  vi.mocked(ipc.getAccount).mockResolvedValue(atlasDetail);
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();
  expect(ipc.getAccount).toHaveBeenCalledWith("account-1");

  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  expect(screen.queryByRole("heading", { name: "Account detail" })).toBeNull();
  expect(
    screen.getByRole("heading", { level: 1, name: "Dashboard" }),
  ).toBeInTheDocument();
});

test("the expanded-region view-details button is the <=1240px entry", async () => {
  vi.mocked(ipc.getAccount).mockResolvedValue(atlasDetail);
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  // the wide-screen arrow entry exists as its own labelled button
  expect(
    document.querySelector("button.row-go[aria-label='View details']"),
  ).not.toBeNull();

  fireEvent.click(
    screen.getByRole("button", { name: "Show details for Atlas, First" }),
  );
  const details = document.querySelector(".provider-details");
  if (!details) throw new Error("expanded region missing");
  // keyboard-reachable text button inside the expanded region
  const entry = within(details as HTMLElement).getByRole("button", {
    name: "View details",
  });
  fireEvent.click(entry);
  await screen.findByRole("heading", { name: "Account detail" });
  expect(ipc.getAccount).toHaveBeenCalledWith("account-1");
});

test("rename, enable toggle and remove drive the typed IPC", async () => {
  vi.mocked(ipc.getAccount).mockResolvedValue(atlasDetail);
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();

  // rename -> update_account { alias }
  fireEvent.click(screen.getByRole("button", { name: "Rename alias" }));
  const dialog = screen.getByRole("dialog", { name: "Rename alias" });
  fireEvent.change(within(dialog).getByLabelText("Account alias"), {
    target: { value: "Renamed" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(ipc.updateAccount).toHaveBeenCalledWith("account-1", {
      alias: "Renamed",
      enabled: null,
    }),
  );

  // enable switch -> update_account { enabled }
  const toggle = screen.getByRole("switch", { name: "Enabled" });
  fireEvent.click(toggle);
  await waitFor(() =>
    expect(ipc.updateAccount).toHaveBeenCalledWith("account-1", {
      alias: null,
      enabled: false,
    }),
  );
});

test("the enable switch toggles from the keyboard", async () => {
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  // stateful mocks (installed after mount(), which resets them): each toggle
  // flips the stored enabled flag so the reload reflects it and the second
  // keystroke toggles back
  let enabled = true;
  vi.mocked(ipc.updateAccount).mockImplementation(async (_id, input) => {
    if (input.enabled !== null) enabled = input.enabled;
    return { ...atlasDetail.summary, enabled };
  });
  vi.mocked(ipc.getAccount).mockImplementation(async () => ({
    ...atlasDetail,
    summary: { ...atlasDetail.summary, enabled },
  }));
  await openViaRowGo();

  const toggle = screen.getByRole("switch", { name: "Enabled" });
  toggle.focus();
  expect(toggle).toHaveFocus();
  fireEvent.keyDown(toggle, { key: " " });
  await waitFor(() =>
    expect(ipc.updateAccount).toHaveBeenCalledWith("account-1", {
      alias: null,
      enabled: false,
    }),
  );
  // the reload must land before the second keystroke, or it would re-toggle
  // from the stale value
  await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "false"));
  fireEvent.keyDown(toggle, { key: "Enter" });
  await waitFor(() =>
    expect(ipc.updateAccount).toHaveBeenCalledWith("account-1", {
      alias: null,
      enabled: true,
    }),
  );
});

test("remove confirmation calls remove_account and the modal traps focus", async () => {
  vi.mocked(ipc.getAccount).mockResolvedValue(atlasDetail);
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();

  fireEvent.click(screen.getByRole("button", { name: "Remove account" }));
  const dialog = screen.getByRole("dialog", { name: "Remove account" });
  // identity line keeps the R1 F25 modal contract
  expect(within(dialog).getByText("Atlas · First")).toBeInTheDocument();
  expect(dialog).toContainElement(document.activeElement as HTMLElement | null);
  const cancel = within(dialog).getByRole("button", { name: "Cancel" });
  expect(cancel.className).toContain("btn-secondary");
  const confirm = within(dialog).getByRole("button", {
    name: "Confirm removal",
  });
  expect(confirm.className).toContain("btn-danger");
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(ipc.removeAccount).toHaveBeenCalledWith("account-1"),
  );
});

test("refresh now drives ipc.refresh", async () => {
  vi.mocked(ipc.getAccount).mockResolvedValue(atlasDetail);
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();
  const actions = document.querySelector(".action-stack");
  if (!actions) throw new Error("actions panel missing");
  fireEvent.click(
    within(actions as HTMLElement).getByRole("button", {
      name: "Refresh now",
    }),
  );
  expect(ipc.refresh).toHaveBeenCalled();
});

test("window tabs switch with arrow keys and move the focus", async () => {
  vi.mocked(ipc.getAccount).mockResolvedValue(atlasDetail);
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();

  const tablist = screen.getByRole("tablist", { name: "Select window" });
  const [first, second] = within(tablist).getAllByRole("tab");
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  expect(second).toHaveAttribute("aria-selected", "true");
  expect(second).toHaveFocus();
  fireEvent.keyDown(second, { key: "ArrowLeft" });
  expect(first).toHaveAttribute("aria-selected", "true");
  expect(first).toHaveFocus();
});

test("first paint shows the loading state, not the not-found card", async () => {
  // deferred getAccount: the first frame must not claim the account is gone
  let resolveDetail: (value: AccountDetail) => void = () => {};
  vi.mocked(ipc.getAccount).mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveDetail = resolve;
      }),
  );
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();
  expect(screen.getByText("Loading accounts…")).toBeInTheDocument();
  expect(screen.queryByText("Account not found")).toBeNull();

  resolveDetail(atlasDetail);
  expect(await screen.findByText("Window details")).toBeInTheDocument();
  expect(screen.queryByText("Loading accounts…")).toBeNull();
});

test("an unknown account shows the not-found card (account_not_found)", async () => {
  vi.mocked(ipc.getAccount).mockRejectedValue({
    code: "account_not_found",
    message: "Account 'account-1' was not found",
  });
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();
  expect(await screen.findByText("Account not found")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Back to dashboard" }),
  ).toBeInTheDocument();
});

test("a load failure shows the captured error, not the not-found card", async () => {
  vi.mocked(ipc.getAccount).mockRejectedValue({
    code: "storage_error",
    message: "storage unavailable",
  });
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Could not load the account");
  expect(alert).toHaveTextContent("storage unavailable");
  expect(screen.queryByText("Account not found")).toBeNull();
});

test("a finished refresh reloads the detail snapshot", async () => {
  let calls = 0;
  vi.mocked(ipc.getAccount).mockImplementation(async () => {
    calls += 1;
    return calls === 1
      ? atlasDetail
      : {
          ...atlasDetail,
          summary: { ...atlasDetail.summary, alias: "Renamed live" },
        };
  });
  mount([account("account-1", "Atlas", "First", { snapshot: atlasSnapshot })]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  await openViaRowGo();
  expect(screen.queryByText("Renamed live")).toBeNull();

  // the backend announces finished refreshes with quota://updated — the detail
  // page must re-fetch, not keep the pre-refresh snapshot
  const handler = vi.mocked(ipc.onRefresh).mock.calls.at(-1)?.[0];
  expect(handler).toBeDefined();
  handler?.();
  expect(await screen.findByText("Renamed live")).toBeInTheDocument();
  expect(ipc.getAccount).toHaveBeenCalledTimes(2);
});
