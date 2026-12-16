/**
 * R1 review lock tests (F1–F42 review round).
 *
 * jsdom covers DOM/ARIA/events/copy only — layout and size acceptance lives in
 * styles-layout.test.ts / tokens.test.ts (CSS-parse assertions) per the R1
 * test policy. Each test names the finding it locks.
 */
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
import type { AccountSnapshot } from "./generated/types";
import { copy } from "./i18n";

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
  vi.restoreAllMocks();
  delete document.documentElement.dataset.theme;
  document.documentElement.lang = "en";
});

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

const shellAccounts = [
  account("account-1", "Atlas", "First"),
  account("account-2", "Nova", "Second", {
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
          used: "90",
          remaining: "10",
          limit: "100",
          usedPercent: 90,
          remainingPercent: 10,
          resetAt: null,
          nextRecoveryAt: null,
        },
      ],
    },
  }),
];

function mount(
  accounts: AccountSnapshot[] = shellAccounts,
  joins: {
    listAccounts?: Awaited<ReturnType<typeof ipc.listAccounts>>;
    listProviders?: Awaited<ReturnType<typeof ipc.listProviders>>;
  } = {},
) {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: true,
    accounts,
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.listAccounts).mockResolvedValue(joins.listAccounts ?? []);
  vi.mocked(ipc.listProviders).mockResolvedValue(joins.listProviders ?? []);
  return render(<App />);
}

function railButton(name: string) {
  return within(
    screen.getByRole("navigation", { name: "Primary navigation" }),
  ).getByRole("button", { name });
}

function switchToZh() {
  fireEvent.click(railButton("Settings"));
  (screen.getByRole("radio", { name: "Chinese" }) as HTMLInputElement).click();
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "总览" },
    ),
  );
}

test("F6: the local-first shield explains itself with a toast, not a popover", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(screen.getByRole("button", { name: "Local-first status" }));
  expect(
    await screen.findByText(
      "Data is stored locally; credentials stay in your system credential store. Connected accounts request data from the official API only.",
    ),
  ).toBeInTheDocument();
  // no popover/dialog fallback anywhere near the rail
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByText("Private by design")).not.toBeInTheDocument();
});

test("F7: locating a row that cannot be found never fails silently", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  // simulate a concurrent removal: the row id cannot be resolved
  const original = document.getElementById.bind(document);
  const spy = vi
    .spyOn(document, "getElementById")
    .mockImplementation((id: string) =>
      id === "account-account-2" ? null : original(id),
    );

  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  fireEvent.click(screen.getByRole("button", { name: "Locate account" }));

  expect(
    await screen.findByText("Could not locate the account row."),
  ).toBeInTheDocument();
  expect(document.querySelector("[data-notify-trigger]")).toHaveFocus();
  spy.mockRestore();
});

test("F8: search and notifications popovers are a single-slot mutex", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));
  expect(
    screen.getByRole("dialog", { name: "Search accounts" }),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  expect(
    screen.queryByRole("dialog", { name: "Search accounts" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("dialog", { name: "Notifications" }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});

test("F9: the tray list ignores the dashboard search filter", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  // filter the dashboard down to one row…
  fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));
  fireEvent.change(
    screen.getByPlaceholderText("Filter by name, alias, or source"),
    { target: { value: "First" } },
  );
  expect(screen.getAllByRole("article")).toHaveLength(1);
  fireEvent.keyDown(document, { key: "Escape" });

  // …the tray still lists every account
  fireEvent.click(railButton("Tray panel"));
  const panel = screen.getByLabelText("Tray quick panel");
  expect(within(panel).getByText("First")).toBeInTheDocument();
  expect(within(panel).getByText("Second")).toBeInTheDocument();
});

test("F15: dot-chart columns show the short window label", async () => {
  mount([
    account("account-1", "Atlas", "First", {
      snapshot: {
        observedAt: "2026-01-01T00:00:00Z",
        source: "demo",
        balanceSufficient: null,
        balances: [],
        windows: [
          {
            windowId: "usage-total",
            label: "Total usage",
            unit: "credit",
            period: { kind: "unknown" },
            used: "32",
            remaining: "68",
            limit: "100",
            usedPercent: 32,
            remainingPercent: 68,
            resetAt: null,
            nextRecoveryAt: null,
          },
        ],
      },
    }),
  ]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const label = document.querySelector(".dot-col-label");
  expect(label?.textContent).toBe("Total · Atlas");
  expect(label?.textContent).not.toContain("Total usage");
});

test("F16: hero account renders the name plus an alias pill", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const hero = document.querySelector(".hero-account");
  // remaining view focuses the known minimum (Nova at 10%)
  expect(hero).toHaveTextContent("Nova");
  expect(hero?.querySelector(".alias")).toHaveTextContent("Second");
  expect(hero?.textContent).toBe("Nova Second");
});

test("F18: a query without matches shows the no-results line", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));
  fireEvent.change(
    screen.getByPlaceholderText("Filter by name, alias, or source"),
    { target: { value: "zzz" } },
  );
  expect(screen.getByText("No accounts match “zzz”")).toBeInTheDocument();
  expect(screen.queryAllByRole("article")).toHaveLength(0);
});

test("F19: period words come from the unified periodWords table", async () => {
  mount([
    account("account-1", "Atlas", "First", {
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
          {
            windowId: "other",
            label: "Other",
            unit: "token",
            period: { kind: "unknown" },
            used: null,
            remaining: null,
            limit: null,
            usedPercent: null,
            remainingPercent: null,
            resetAt: null,
            nextRecoveryAt: null,
          },
        ],
      },
    }),
  ]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(
    screen.getByRole("button", { name: "Show details for Atlas, First" }),
  );
  expect(screen.getByText("Rolling · 18000 seconds")).toBeInTheDocument();
  expect(screen.getByText("Period unavailable")).toBeInTheDocument();

  switchToZh();
  fireEvent.click(
    screen.getByRole("button", { name: "显示 详情： Atlas, First" }),
  );
  // 周期未提供 replaces the old 周期不可用 wording
  expect(screen.getByText("周期未提供")).toBeInTheDocument();
  expect(screen.queryByText("周期不可用")).not.toBeInTheDocument();
  expect(screen.getByText("滚动 · 18000 秒")).toBeInTheDocument();
});

test("F20: search matches the displayed source label", async () => {
  mount(
    [
      account("account-alpha", "Alpha", "One"),
      account("account-beta", "Beta", "Two", {
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "official_api",
          balanceSufficient: null,
          balances: [],
          windows: [],
        },
      }),
    ],
    {
      listAccounts: [
        {
          accountId: "account-beta",
          providerId: "openrouter",
          providerName: "Beta",
          alias: "Two",
          credentialRef: null,
          enabled: true,
          createdAt: "2026-01-01T00:00:00Z",
        },
      ],
      listProviders: [
        {
          id: "openrouter",
          name: "Beta",
          description: "",
          quotaRead: true,
          balanceRead: true,
          demo: false,
          evidence: {
            status: "verified",
            sourceUrl: null,
            evidenceNote: "",
            verifiedAt: null,
          },
        },
      ],
    },
  );
  await screen.findByText("Alpha", { selector: ".row-id strong" });

  fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));
  fireEvent.change(
    screen.getByPlaceholderText("Filter by name, alias, or source"),
    { target: { value: "Verified" } },
  );
  const rows = screen.getAllByRole("article");
  expect(rows).toHaveLength(1);
  expect(
    within(rows[0]).getByText("Two", { selector: ".row-alias" }),
  ).toBeInTheDocument();
  // the verified tier is visible on the row (F14 at render level)
  expect(
    within(rows[0]).getByText("Official API · Verified", {
      selector: ".src-tag",
    }),
  ).toBeInTheDocument();

  // close the search popover before the settings round trip
  fireEvent.keyDown(document, { key: "Escape" });
  switchToZh();
  fireEvent.click(screen.getByRole("button", { name: "搜索账户" }));
  fireEvent.change(screen.getByPlaceholderText("按名称、别名或来源筛选"), {
    target: { value: "已验证" },
  });
  const zhRows = screen.getAllByRole("article");
  expect(zhRows).toHaveLength(1);
  expect(
    within(zhRows[0]).getByText("官方 API · 已验证", { selector: ".src-tag" }),
  ).toBeInTheDocument();
});

test("F22: row freshness is relative; the absolute time stays in the title", async () => {
  mount([account("account-1", "Atlas", "First")]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const updated = document.querySelector(".row-updated");
  expect(updated?.textContent?.trim()).toMatch(
    /^(just now|\d+ (min|hr|d) ago)$/,
  );
  const title = updated?.getAttribute("title") ?? "";
  expect(title).toMatch(/\d{4}/);
  expect(title).not.toBe(updated?.textContent?.trim());
});

test("F25+F26: removal modal keeps the identity line and prototype action buttons", async () => {
  mount([
    account("account-1", "Atlas", "First", {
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
  // F25: the dialog names the exact account being removed
  expect(dialog).toHaveAttribute("aria-labelledby", "remove-title-account-1");
  expect(within(dialog).getByText("Atlas · First")).toBeInTheDocument();

  // F26 (views.js:1332-1335): secondary cancel, solid danger confirm + trash
  const cancel = within(dialog).getByRole("button", { name: "Cancel" });
  const confirm = within(dialog).getByRole("button", {
    name: "Confirm removal",
  });
  expect(cancel.className).toContain("btn-secondary");
  expect(cancel.className).not.toContain("btn-ghost");
  expect(confirm.className).toContain("btn-danger");
  expect(confirm.className).not.toContain("btn-danger-soft");
  expect(confirm.querySelector("svg")).not.toBeNull();
});

test("F27: copying diagnostics fails loudly without a working clipboard", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const vault = screen.getByText("Local vault").closest("section");
  if (!vault) throw new Error("vault card not found");
  const copyButton = within(vault).getByRole("button", {
    name: "Copy redacted diagnostics",
  });

  // no clipboard API at all — must not claim success
  Object.defineProperty(navigator, "clipboard", {
    value: undefined,
    configurable: true,
  });
  fireEvent.click(copyButton);
  expect(await screen.findByText("Copy failed, try again")).toBeInTheDocument();
  expect(
    screen.queryByText("Redacted diagnostics copied"),
  ).not.toBeInTheDocument();
});

test("F27: a rejected clipboard write reports the failure", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const vault = screen.getByText("Local vault").closest("section");
  if (!vault) throw new Error("vault card not found");
  Object.defineProperty(navigator, "clipboard", {
    value: {
      writeText: vi.fn().mockRejectedValue(new Error("denied")),
    },
    configurable: true,
  });
  fireEvent.click(
    within(vault).getByRole("button", {
      name: "Copy redacted diagnostics",
    }),
  );
  expect(await screen.findByText("Copy failed, try again")).toBeInTheDocument();
  expect(
    screen.queryByText("Redacted diagnostics copied"),
  ).not.toBeInTheDocument();
});

test("F31: the tray head shows relative freshness", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(railButton("Tray panel"));
  const updated = screen
    .getByLabelText("Tray quick panel")
    .querySelector(".tray-updated");
  expect(updated?.textContent?.trim()).toMatch(
    /^Updated (just now|\d+ (min|hr|d) ago)$/,
  );
});

test("F32: kind-less tray balances fall back to the language-correct label", async () => {
  mount([
    account("account-1", "Atlas", "First", {
      snapshot: {
        observedAt: "2026-01-01T00:00:00Z",
        source: "demo",
        balanceSufficient: null,
        balances: [{ amount: "5.00", currency: "USD", kind: null }],
        windows: [],
      },
    }),
  ]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(railButton("Tray panel"));
  const panel = screen.getByLabelText("Tray quick panel");
  expect(within(panel).getByText("Balance $5.00")).toBeInTheDocument();
});

test("F34: every settings section renders its description exactly once", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(railButton("Settings"));
  const nav = screen.getByRole("navigation", { name: "Settings sections" });
  for (const section of copy.settingsSections) {
    fireEvent.click(
      within(nav).getByRole("button", { name: section.label.en }),
    );
    expect(screen.getAllByText(section.desc.en)).toHaveLength(1);
  }
  // a Planned capability badges the row — it never renders a dead control
  fireEvent.click(within(nav).getByRole("button", { name: "General" }));
  expect(screen.getByText("Planned")).toBeInTheDocument();
  expect(screen.queryByRole("switch")).not.toBeInTheDocument();
});

test("F35: the empty tray offers an actionable empty state", async () => {
  mount([]);
  fireEvent.click(railButton("Tray panel"));
  const panel = screen.getByLabelText("Tray quick panel");
  const empty = panel.querySelector(".empty-state");
  if (!empty) throw new Error("tray empty state missing");
  expect(
    within(empty as HTMLElement).getByRole("heading", {
      name: "No accounts yet",
    }),
  ).toBeInTheDocument();
  expect(
    within(empty as HTMLElement).getByText(
      "Connect a read-only account from the dashboard to see a quick overview here.",
    ),
  ).toBeInTheDocument();
  expect(
    within(empty as HTMLElement).getByRole("button", { name: "Add account" }),
  ).toBeInTheDocument();
});

test("F36: the tray sort pill carries the same leading icon as the list", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(railButton("Tray panel"));
  const panel = screen.getByLabelText("Tray quick panel");
  expect(
    within(panel)
      .getByRole("combobox", { name: "Sort accounts" })
      .closest(".select-pill")
      ?.querySelector("svg"),
  ).not.toBeNull();
});
