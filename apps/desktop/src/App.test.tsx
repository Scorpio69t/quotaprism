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
  delete document.documentElement.dataset.theme;
  document.documentElement.lang = "en";
});

/** F10: switch the UI language via settings → general (top-bar select is gone). */
function switchToZh() {
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );
  (screen.getByRole("radio", { name: "Chinese" }) as HTMLInputElement).click();
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "总览" },
    ),
  );
}

test("shows unknown quotas separately from zero and displays balance without a percentage", async () => {
  const data: Overview = {
    demo: true,
    accounts: [
      {
        accountId: "demo-1",
        providerName: "Example",
        alias: "Test",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "demo",
          balanceSufficient: null,
          balances: [{ amount: "24.50", currency: "USD", kind: null }],
          windows: [
            {
              windowId: "zero",
              label: "Empty",
              unit: "request",
              period: { kind: "fixed" },
              used: "100",
              remaining: "0",
              limit: "100",
              usedPercent: 100,
              remainingPercent: 0,
              resetAt: null,
              nextRecoveryAt: null,
            },
            {
              windowId: "unknown",
              label: "Unknown",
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
      },
    ],
  };
  vi.mocked(ipc.getOverview).mockResolvedValue(data);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  expect(await screen.findByText("0%")).toBeInTheDocument();
  expect(screen.getByText("Remaining amount unavailable")).toBeInTheDocument();
  expect(screen.getByText("$24.50")).toBeInTheDocument();
  expect(screen.getAllByRole("progressbar")).toHaveLength(1);
});

test("switches quota view without inventing used values, sorts known limits first and expands details", async () => {
  const data: Overview = {
    demo: true,
    accounts: [
      {
        accountId: "unknown",
        providerName: "Unknown",
        alias: "A",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "demo",
          balanceSufficient: null,
          balances: [{ amount: "24.50", currency: "USD", kind: null }],
          windows: [
            {
              windowId: "unknown",
              label: "Tokens",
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
      },
      {
        accountId: "working",
        providerName: "Working",
        alias: "B",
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
              windowId: "weekly",
              label: "Weekly",
              unit: "percent",
              period: { kind: "fixed" },
              used: null,
              remaining: null,
              limit: null,
              usedPercent: null,
              remainingPercent: 45,
              resetAt: null,
              nextRecoveryAt: null,
            },
            {
              windowId: "large",
              label: "Large",
              unit: "token",
              period: { kind: "unknown" },
              used: "9007199254740993",
              remaining: null,
              limit: null,
              usedPercent: null,
              remainingPercent: null,
              resetAt: null,
              nextRecoveryAt: null,
            },
          ],
        },
      },
      {
        accountId: "alert",
        providerName: "Alert",
        alias: "C",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "demo",
          balanceSufficient: null,
          balances: [],
          windows: [
            {
              windowId: "credits",
              label: "Credits",
              unit: "credit",
              period: { kind: "fixed" },
              used: "88",
              remaining: "12",
              limit: "100",
              usedPercent: 88,
              remainingPercent: 12,
              resetAt: null,
              nextRecoveryAt: null,
            },
          ],
        },
      },
    ],
  };
  vi.mocked(ipc.getOverview).mockResolvedValue(data);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("Working", { selector: ".row-id strong" });

  // migrated in S3-hero-list: the quota-view control is now the hero's
  // role=tablist segmented control (acceptance 3)
  fireEvent.click(screen.getByRole("tab", { name: "Used" }));
  expect(
    screen.getByRole("progressbar", { name: "Main Used" }),
  ).toHaveAttribute("aria-valuenow", "32");
  expect(screen.getByText("Low remaining")).toBeInTheDocument();
  expect(screen.getByText("32 / 100 requests")).toBeInTheDocument();
  const workingCard = screen
    .getByText("Working", { selector: ".row-id strong" })
    .closest("article");
  if (!workingCard) throw new Error("Working account card not found");
  expect(
    within(workingCard).getByText("Used amount unavailable"),
  ).toBeInTheDocument();
  expect(screen.getByText("9007199254740993 tokens")).toBeInTheDocument();
  expect(screen.queryByText("55%")).not.toBeInTheDocument();
  expect(screen.getByText("$24.50")).toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox", { name: "Sort accounts" }), {
    target: { value: "lowest" },
  });
  const cards = screen.getAllByRole("article");
  expect(within(cards[0]).getByText("Alert")).toBeInTheDocument();
  expect(within(cards[1]).getByText("Working")).toBeInTheDocument();
  // the name is scoped to .row-id strong: the account is also named "Unknown"
  // and its status pill (correctly) reads "Unknown" too
  expect(
    within(cards[2]).getByText("Unknown", { selector: ".row-id strong" }),
  ).toBeInTheDocument();
  const expand = screen.getByRole("button", {
    name: "Show details for Working, B",
  });
  expect(expand).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(expand);
  expect(
    screen.getByRole("button", { name: "Hide details for Working, B" }),
  ).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("Rolling · 18000 seconds")).toBeVisible();
});

test("switches language and applies the selected theme", async () => {
  const data: Overview = {
    demo: true,
    accounts: [
      {
        accountId: "demo-1",
        providerName: "示例",
        alias: "测试",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "demo",
          balanceSufficient: null,
          balances: [],
          windows: [],
        },
      },
    ],
  };
  vi.mocked(ipc.getOverview).mockResolvedValue(data);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("示例", { selector: ".row-id strong" });

  // F10: the top bar no longer carries language/theme selects
  expect(
    screen.queryByRole("combobox", { name: "Language" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("combobox", { name: "Theme" }),
  ).not.toBeInTheDocument();

  // language lives in settings → general (native click toggles the radio)
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );
  (screen.getByRole("radio", { name: "Chinese" }) as HTMLInputElement).click();
  expect(document.documentElement.lang).toBe("zh-CN");
  // back on the overview the copy is Chinese
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "总览" },
    ),
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "仪表盘" }),
  ).toBeInTheDocument();

  // theme lives in settings → appearance
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "设置" },
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "外观" }));
  (
    within(screen.getByRole("radiogroup", { name: "主题" })).getByRole(
      "radio",
      { name: "浅色" },
    ) as HTMLInputElement
  ).click();
  expect(document.documentElement).toHaveAttribute("data-theme", "light");
});

test("empty state offers connect and explicit demo loading — nothing is seeded", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: false,
    accounts: [],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.loadDemo).mockResolvedValue({ demo: true, accounts: [] });
  render(<App />);

  expect(await screen.findByText("No accounts yet")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Connect a provider account, or load Demo data to get started.",
    ),
  ).toBeInTheDocument();
  // No demo accounts appear until the user asks for them.
  expect(ipc.loadDemo).not.toHaveBeenCalled();
  const callCount = vi.mocked(ipc.getOverview).mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Load demo data" }));
  await waitFor(() => expect(ipc.loadDemo).toHaveBeenCalledTimes(1));
  await waitFor(() =>
    expect(ipc.getOverview).toHaveBeenCalledTimes(callCount + 1),
  );
});

test("demo banner can remove the explicit demo data again", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: true,
    accounts: [mixedOverview.accounts[0]],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.removeDemo).mockResolvedValue({ demo: false, accounts: [] });
  render(<App />);
  await screen.findByText("Sample", { selector: ".row-alias" });
  fireEvent.click(screen.getByRole("button", { name: "Remove demo data" }));
  await waitFor(() => expect(ipc.removeDemo).toHaveBeenCalledTimes(1));
});

test("shows stale cached data with its refresh error", async () => {
  vi.mocked(ipc.getRefreshStatus).mockResolvedValue({
    inFlight: false,
    lastAttemptAt: "2026-11-27T02:00:00Z",
    lastSuccessAt: "2026-11-27T01:59:00Z",
    retryAfter: null,
    error: {
      code: "network_error",
      message: "Connection unavailable",
    },
    stale: true,
    revision: 2n,
  });
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: true,
    accounts: [
      {
        accountId: "demo-1",
        providerName: "Example",
        alias: "Cached",
        snapshot: {
          observedAt: "2026-11-27T01:59:00Z",
          source: "demo",
          balanceSufficient: null,
          windows: [],
          balances: [],
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);

  expect(
    await screen.findByText("Example", { selector: ".row-id strong" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      /Showing the last successful data.*Connection unavailable/,
    ),
  ).toBeInTheDocument();
});

test("reports IPC errors rather than inventing demo data", async () => {
  vi.mocked(ipc.getOverview).mockRejectedValue({
    message: "Backend unavailable",
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Backend unavailable"),
  );
  expect(screen.getByText("Awaiting data")).toBeInTheDocument();
  expect(screen.queryByText("No low limits reported")).not.toBeInTheDocument();
  expect(screen.queryByText("Simulated")).not.toBeInTheDocument();
});

test("keeps the previous snapshot and reports a failed refresh", async () => {
  const data: Overview = {
    demo: true,
    accounts: [
      {
        accountId: "demo-1",
        providerName: "Example",
        alias: "Test",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "demo",
          balanceSufficient: null,
          windows: [],
          balances: [],
        },
      },
    ],
  };
  let onRefresh: (() => void) | undefined;
  vi.mocked(ipc.onRefresh).mockImplementation(async (handler) => {
    onRefresh = handler;
    return () => {};
  });
  vi.mocked(ipc.getOverview)
    .mockResolvedValueOnce(data)
    .mockRejectedValueOnce({ message: "Refresh failed" });
  vi.mocked(ipc.refresh).mockImplementation(async () => {
    onRefresh?.();
  });
  render(<App />);
  expect(
    await screen.findByText("Example", { selector: ".row-id strong" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Refresh demo" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Showing previous data",
  );
  expect(
    screen.getByText("Example", { selector: ".row-id strong" }),
  ).toBeInTheDocument();
});

const mixedOverview: Overview = {
  demo: false,
  accounts: [
    {
      accountId: "demo-1",
      providerName: "Example",
      alias: "Sample",
      snapshot: {
        observedAt: "2026-01-01T00:00:00Z",
        source: "demo",
        balanceSufficient: null,
        windows: [],
        balances: [],
      },
    },
    {
      accountId: "account-1",
      providerName: "OpenRouter",
      alias: "Personal",
      snapshot: {
        observedAt: "2026-01-01T00:00:00Z",
        source: "official_api",
        balanceSufficient: null,
        balances: [],
        windows: [
          {
            windowId: "usage-total",
            label: "Usage · all time",
            unit: "credit",
            period: { kind: "unknown" },
            used: "0.123456789",
            remaining: null,
            limit: null,
            usedPercent: null,
            remainingPercent: null,
            resetAt: null,
            nextRecoveryAt: null,
          },
        ],
      },
    },
  ],
};

test("distinguishes official cached data from demo and does not invent a percentage", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue(mixedOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  // joins: provider id for the mark class, evidence tier for the source label
  vi.mocked(ipc.listAccounts).mockResolvedValue([
    {
      accountId: "account-1",
      providerId: "openrouter",
      providerName: "OpenRouter",
      alias: "Personal",
      credentialRef: null,
      enabled: true,
      createdAt: "2026-01-01T00:00:00Z",
    },
  ]);
  vi.mocked(ipc.listProviders).mockResolvedValue([
    {
      id: "openrouter",
      name: "OpenRouter",
      description: "",
      quotaRead: true,
      balanceRead: true,
      demo: false,
      evidence: {
        status: "experimental",
        sourceUrl: null,
        evidenceNote: "",
        verifiedAt: null,
      },
    },
  ]);
  render(<App />);

  const realCard = (
    await screen.findByText("Personal", { selector: ".row-alias" })
  ).closest("article");
  if (!realCard) throw new Error("OpenRouter card not found");
  expect(screen.getByText("INCLUDES DEMO")).toBeInTheDocument();
  // migrated in S3-hero-list: source label is evidence-based ("Official API · Exp.");
  // scoped to the row tag — the expanded details repeat the same label
  expect(
    within(realCard).getByText("Official API · Exp.", { selector: ".src-tag" }),
  ).toBeInTheDocument();
  // migrated: "Saved data · official API" → [source label][updated] segments
  expect(
    within(realCard).getAllByText("Official API · Exp.").length,
  ).toBeGreaterThanOrEqual(1);
  expect(
    within(realCard).getByText(/(just now|min ago|hr ago|d ago)/, {
      selector: ".row-updated",
    }),
  ).toBeInTheDocument();
  expect(within(realCard).queryByText("Simulated")).not.toBeInTheDocument();
  expect(
    within(realCard).getByText(/Used: 0\.123456789 credits/),
  ).toBeInTheDocument();
  expect(within(realCard).queryByRole("progressbar")).not.toBeInTheDocument();
  expect(screen.getByText("No percentage reported")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Refresh accounts" }),
  ).toBeInTheDocument();

  switchToZh();
  // the settings round trip remounts the rows — re-find the card
  const zhCard = (
    await screen.findByText("Personal", { selector: ".row-alias" })
  ).closest("article");
  if (!zhCard)
    throw new Error("OpenRouter card not found after language switch");
  expect(within(zhCard).getAllByText("总用量")[0]).toBeVisible();
  expect(
    within(zhCard).getByText(/已用: 0\.123456789 积分/),
  ).toBeInTheDocument();
});

test("shows DeepSeek balances by type and currency without inventing a quota", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: false,
    accounts: [
      {
        ...mixedOverview.accounts[1],
        providerName: "DeepSeek",
        snapshot: {
          ...mixedOverview.accounts[1].snapshot,
          windows: [],
          balanceSufficient: false,
          balances: [
            { currency: "CNY", amount: "49.5889", kind: "total" },
            { currency: "CNY", amount: "46.5889", kind: "granted" },
            { currency: "CNY", amount: "3.0000", kind: "topped_up" },
            {
              currency: "USD",
              amount: "0.00123456789012345678",
              kind: "total",
            },
            { currency: "USD", amount: null, kind: "granted" },
          ],
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);

  const card = (
    await screen.findByText("DeepSeek", { selector: ".row-id strong" })
  ).closest("article");
  if (!card) throw new Error("DeepSeek card not found");
  expect(within(card).getAllByText("Available balance")).toHaveLength(2);
  expect(within(card).getAllByText("Granted balance")).toHaveLength(2);
  expect(within(card).getByText("Topped-up balance")).toBeVisible();
  expect(within(card).getByText("$0.00123456789012345678")).toBeVisible();
  expect(
    within(card).getByText("Not reported", { selector: "strong" }),
  ).toBeVisible();
  expect(
    within(card).getByText("Balance insufficient for API calls"),
  ).toBeVisible();
  expect(within(card).queryByRole("progressbar")).not.toBeInTheDocument();

  switchToZh();
  const zhCard = (
    await screen.findByText("DeepSeek", { selector: ".row-id strong" })
  ).closest("article");
  if (!zhCard) throw new Error("DeepSeek card not found after language switch");
  expect(within(zhCard).getAllByText("赠送余额")).toHaveLength(2);
  expect(within(zhCard).getByText("充值余额")).toBeVisible();
  expect(within(zhCard).getByText("余额不足以调用 API")).toBeVisible();
  expect(
    within(zhCard).getByText("未报告", { selector: "strong" }),
  ).toBeVisible();
});

test("reports an empty DeepSeek balance response without displaying zero", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: false,
    accounts: [
      {
        ...mixedOverview.accounts[1],
        providerName: "DeepSeek",
        snapshot: {
          ...mixedOverview.accounts[1].snapshot,
          windows: [],
          balances: [],
          balanceSufficient: false,
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  expect(await screen.findByText(/No balance reported/)).toBeVisible();
  expect(screen.queryByText("CNY 0")).not.toBeInTheDocument();
});

test("does not imply a balance-only account has healthy limits when a demo percentage is known", async () => {
  const demo = mixedOverview.accounts[0];
  const quota = mixedOverview.accounts[1].snapshot.windows[0];
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: false,
    accounts: [
      {
        ...demo,
        snapshot: {
          ...demo.snapshot,
          windows: [
            {
              ...quota,
              windowId: "demo-limit",
              label: "Demo limit",
              remainingPercent: 68,
            },
          ],
        },
      },
      {
        ...mixedOverview.accounts[1],
        providerName: "DeepSeek",
        snapshot: {
          ...mixedOverview.accounts[1].snapshot,
          windows: [],
          balances: [{ currency: "CNY", amount: "0", kind: "total" }],
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);

  expect(await screen.findByText("Some percentages unavailable")).toBeVisible();
  expect(screen.queryByText("No low limits reported")).not.toBeInTheDocument();
});

test("retries a stale account refresh instead of only reloading the saved snapshot", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue(mixedOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.getRefreshStatus).mockResolvedValue({
    inFlight: false,
    lastAttemptAt: "2026-11-27T02:00:00Z",
    lastSuccessAt: "2026-11-27T01:59:00Z",
    retryAfter: null,
    error: { code: "network_error", message: "Connection unavailable" },
    stale: true,
    revision: 3n,
  });
  vi.mocked(ipc.refresh).mockResolvedValue();
  render(<App />);

  const retry = await screen.findByRole("button", { name: "Retry refresh" });
  fireEvent.click(retry);
  await waitFor(() => expect(ipc.refresh).toHaveBeenCalledTimes(1));
});

test("clears the key while connecting and loads the newly connected account", async () => {
  vi.mocked(ipc.getOverview)
    .mockResolvedValueOnce({
      demo: true,
      accounts: [mixedOverview.accounts[0]],
    })
    .mockResolvedValue(mixedOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  let finish: (() => void) | undefined;
  vi.mocked(ipc.connectOpenRouter).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = () =>
          resolve({
            accountId: "account-1",
            providerId: "openrouter",
            providerName: "OpenRouter",
            alias: "Personal",
            credentialRef: "account:account-1",
            enabled: true,
            createdAt: "2026-01-01T00:00:00Z",
          });
      }),
  );
  render(<App />);
  await screen.findByText("Sample", { selector: ".row-alias" });
  fireEvent.click(
    within(screen.getByRole("banner")).getByRole("button", {
      name: "Add account",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: /OpenRouter/ }));
  expect(screen.getByLabelText("Account alias")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: " Personal " },
  });
  const key = screen.getByLabelText("API Key");
  fireEvent.change(key, { target: { value: "synthetic-openrouter-key" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));

  expect(ipc.connectOpenRouter).toHaveBeenCalledWith(
    "Personal",
    "synthetic-openrouter-key",
  );
  expect(key).toHaveValue("");
  expect(screen.getByRole("button", { name: "Connecting…" })).toBeDisabled();
  finish?.();
  expect(
    await screen.findByText("Personal", { selector: ".row-alias" }),
  ).toBeInTheDocument();
  expect(screen.queryByLabelText("API Key")).not.toBeInTheDocument();
  expect(document.body).not.toHaveTextContent("synthetic-openrouter-key");
});

test("reports a rejected key without displaying or retaining the key", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue(mixedOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.connectOpenRouter).mockRejectedValueOnce({
    code: "auth_required",
    message: "synthetic-openrouter-key",
  });
  render(<App />);
  await screen.findByText("Personal", { selector: ".row-alias" });
  fireEvent.click(
    within(screen.getByRole("banner")).getByRole("button", {
      name: "Add account",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: /OpenRouter/ }));
  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Another" },
  });
  const key = screen.getByLabelText("API Key");
  fireEvent.change(key, { target: { value: "synthetic-openrouter-key" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "OpenRouter rejected this key",
  );
  expect(key).toHaveValue("");
  expect(document.body).not.toHaveTextContent("synthetic-openrouter-key");
});

test("connects DeepSeek using the dedicated command and clears the key", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue(mixedOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.connectDeepSeek).mockResolvedValue({
    accountId: "account-2",
    providerId: "deepseek",
    providerName: "DeepSeek",
    alias: "Personal",
    credentialRef: "account:account-2",
    enabled: true,
    createdAt: "2026-01-01T00:00:00Z",
  });
  render(<App />);
  await screen.findByText("Personal", { selector: ".row-alias" });
  fireEvent.click(
    within(screen.getByRole("banner")).getByRole("button", {
      name: "Add account",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: /DeepSeek/ }));
  expect(screen.getByText(/Reads official account balances/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Personal" },
  });
  const key = screen.getByLabelText("API Key");
  fireEvent.change(key, { target: { value: "synthetic-deepseek-key" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));

  expect(ipc.connectDeepSeek).toHaveBeenCalledWith(
    "Personal",
    "synthetic-deepseek-key",
  );
  expect(ipc.connectOpenRouter).not.toHaveBeenCalled();
  expect(key).toHaveValue("");
  await waitFor(() =>
    expect(screen.queryByLabelText("API Key")).not.toBeInTheDocument(),
  );
  expect(document.body).not.toHaveTextContent("synthetic-deepseek-key");
});

test("requires confirmation before removing a connected account", async () => {
  vi.mocked(ipc.getOverview)
    .mockResolvedValueOnce(mixedOverview)
    .mockResolvedValue({ demo: true, accounts: [mixedOverview.accounts[0]] });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.removeAccount).mockResolvedValue(true);
  render(<App />);
  await screen.findByText("Personal", { selector: ".row-alias" });
  fireEvent.click(
    screen.getByRole("button", {
      name: "Show details for OpenRouter, Personal",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove account" }));

  // migrated in S4: the confirmation is now a modal dialog; S4-review sync:
  // the dialog is named by its visible heading (aria-labelledby) and the body
  // names the account being removed
  const dialog = screen.getByRole("dialog", { name: "Remove account" });
  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(within(dialog).getByText("OpenRouter · Personal")).toBeInTheDocument();
  expect(dialog).toContainElement(document.activeElement as HTMLElement | null);
  expect(ipc.removeAccount).not.toHaveBeenCalled();

  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm removal" }),
  );
  await waitFor(() =>
    expect(ipc.removeAccount).toHaveBeenCalledWith("account-1"),
  );
  await waitFor(() =>
    expect(
      screen.queryByText("Personal", { selector: ".row-alias" }),
    ).not.toBeInTheDocument(),
  );
});

test("removal dialog traps Tab and returns focus on Esc or cancel", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue(mixedOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.removeAccount).mockResolvedValue(true);
  render(<App />);
  await screen.findByText("Personal", { selector: ".row-alias" });
  fireEvent.click(
    screen.getByRole("button", {
      name: "Show details for OpenRouter, Personal",
    }),
  );
  const trigger = screen.getByRole("button", { name: "Remove account" });
  // browsers focus a button on click; jsdom's fireEvent does not
  trigger.focus();
  fireEvent.click(trigger);

  const dialog = screen.getByRole("dialog", { name: "Remove account" });
  const cancel = within(dialog).getByRole("button", { name: "Cancel" });
  const confirm = within(dialog).getByRole("button", {
    name: "Confirm removal",
  });
  expect(cancel).toHaveFocus();

  // Tab from the last control wraps back into the dialog
  confirm.focus();
  fireEvent.keyDown(document, { key: "Tab" });
  expect(cancel).toHaveFocus();
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(confirm).toHaveFocus();

  // Esc closes and returns focus to the trigger
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();

  // cancel closes the same way
  trigger.focus();
  fireEvent.click(trigger);
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Remove account" })).getByRole(
      "button",
      { name: "Cancel" },
    ),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(ipc.removeAccount).not.toHaveBeenCalled();
});

test("quick actions are keyboard reachable and drive their flows", async () => {
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  // the quick card lives on the overview and unmounts on navigation — re-query
  const quickButton = (name: string) => {
    const card = screen.getByText("Quick actions").closest("section");
    if (!card) throw new Error("quick actions card not found");
    return within(card).getByRole("button", { name });
  };
  const railNav = screen.getByRole("navigation", {
    name: "Primary navigation",
  });

  for (const name of ["Refresh", "Add account", "Tray panel", "Settings"]) {
    const button = quickButton(name);
    button.focus();
    expect(button).toHaveFocus();
  }

  fireEvent.click(quickButton("Refresh"));
  expect(ipc.refresh).toHaveBeenCalled();

  fireEvent.click(quickButton("Tray panel"));
  expect(screen.getByLabelText("Tray quick panel")).toBeInTheDocument();

  fireEvent.click(within(railNav).getByRole("button", { name: "Overview" }));
  fireEvent.click(quickButton("Settings"));
  expect(
    screen.getByRole("navigation", { name: "Settings sections" }),
  ).toBeInTheDocument();

  fireEvent.click(within(railNav).getByRole("button", { name: "Overview" }));
  fireEvent.click(quickButton("Add account"));
  expect(screen.getByRole("button", { name: /DeepSeek/ })).toBeInTheDocument();
});

test("vault copy-diagnostics copies only a redacted summary and toasts", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const vault = screen.getByText("Local vault").closest("section");
  if (!vault) throw new Error("vault card not found");
  fireEvent.click(
    within(vault).getByRole("button", { name: "Copy redacted diagnostics" }),
  );
  expect(
    await screen.findByText("Redacted diagnostics copied"),
  ).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledTimes(1);
  const copied = writeText.mock.calls[0][0] as string;
  expect(copied).toContain("0.1.0");
  expect(copied).toContain("accounts: 3");
  // redacted: no credentials, auth headers or raw responses
  expect(copied).not.toMatch(/api[- ]?key|authorization|bearer|secret|sk-/i);
});

test("assigns vendor mark classes by provider name, not account id suffix", async () => {
  const uuidSuffix = "a"; // real ids are account-{uuid}; suffix is hex and meaningless
  const data: Overview = {
    demo: false,
    accounts: [
      {
        accountId: `account-a1b2c3d4-e5f6-7890-abcd-ef012345678${uuidSuffix}`,
        providerName: "DeepSeek",
        alias: "Personal",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "official_api",
          balanceSufficient: null,
          balances: [],
          windows: [],
        },
      },
      {
        accountId: "account-00000000-0000-4000-8000-000000000000",
        providerName: "Unknown Vendor",
        alias: "Other",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "demo",
          balanceSufficient: null,
          balances: [],
          windows: [],
        },
      },
    ],
  };
  vi.mocked(ipc.getOverview).mockResolvedValue(data);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("DeepSeek", { selector: ".row-id strong" });
  const deepseekMark = screen
    .getByRole("button", { name: "Show details for DeepSeek, Personal" })
    .querySelector(".provider-mark");
  expect(deepseekMark).not.toBeNull();
  expect(deepseekMark).toHaveClass("provider-mark", "mark-deepseek");
  const unknownMark = screen
    .getByRole("button", { name: "Show details for Unknown Vendor, Other" })
    .querySelector(".provider-mark");
  expect(unknownMark).not.toBeNull();
  // unknown vendor keeps the base class only — the CSS fallback plate paints it
  expect(unknownMark?.className).toBe("provider-mark");
});

const shellOverview: Overview = {
  demo: true,
  accounts: [
    {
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
      },
    },
    {
      accountId: "account-2",
      providerName: "Nova",
      alias: "Second",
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
    },
    {
      accountId: "account-3",
      providerName: "Orbit",
      alias: "Third",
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
            used: "70",
            remaining: "30",
            limit: "100",
            usedPercent: 70,
            remainingPercent: 30,
            resetAt: null,
            nextRecoveryAt: null,
          },
        ],
      },
    },
  ],
};

function mockShellOverview() {
  vi.mocked(ipc.getOverview).mockResolvedValue(shellOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
}

test("switches shell views from the icon rail and marks the active nav item", async () => {
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  // the quick-actions card repeats Settings/Tray panel labels — scope to the rail
  const railNav = screen.getByRole("navigation", {
    name: "Primary navigation",
  });
  const overviewNav = within(railNav).getByRole("button", { name: "Overview" });
  expect(overviewNav).toHaveAttribute("aria-current", "page");

  fireEvent.click(within(railNav).getByRole("button", { name: "Settings" }));
  expect(
    screen.getByRole("navigation", { name: "Settings sections" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 1, name: "Settings" }),
  ).toBeInTheDocument();
  expect(overviewNav).not.toHaveAttribute("aria-current");

  fireEvent.click(within(railNav).getByRole("button", { name: "Tray panel" }));
  expect(screen.getByLabelText("Tray quick panel")).toBeInTheDocument();

  fireEvent.click(
    within(railNav).getByRole("button", { name: "Connect account" }),
  );
  expect(screen.getByRole("button", { name: /DeepSeek/ })).toBeInTheDocument();

  fireEvent.click(within(railNav).getByRole("button", { name: "Overview" }));
  expect(
    screen.getByRole("heading", { level: 1, name: "Dashboard" }),
  ).toBeInTheDocument();
});

test("the dashboard has no flat provider buttons; Add account opens the chooser page", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue(mixedOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("Sample", { selector: ".row-alias" });
  expect(screen.queryByRole("button", { name: "Connect DeepSeek" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Connect OpenRouter" }),
  ).toBeNull();

  fireEvent.click(
    within(screen.getByRole("banner")).getByRole("button", {
      name: "Add account",
    }),
  );
  expect(
    screen.getByRole("heading", { name: "Choose a provider" }),
  ).toBeInTheDocument();
  // the chooser page is a distinct step: provider cards, no credential form yet
  expect(screen.queryByLabelText("API Key")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /OpenRouter/ }));
  expect(
    screen.getByRole("heading", { name: "Connect OpenRouter" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Change provider" }));
  expect(
    screen.getByRole("heading", { name: "Choose a provider" }),
  ).toBeInTheDocument();
});

test("search filters visible accounts without changing sort order", async () => {
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.change(screen.getByRole("combobox", { name: "Sort accounts" }), {
    target: { value: "lowest" },
  });
  let cards = screen.getAllByRole("article");
  expect(within(cards[0]).getByText("Second")).toBeInTheDocument();
  expect(within(cards[1]).getByText("Third")).toBeInTheDocument();
  expect(within(cards[2]).getByText("First")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));
  fireEvent.change(
    screen.getByPlaceholderText("Filter by name, alias, or source"),
    { target: { value: "ir" } },
  );
  // "ir" matches the aliases First + Third only; their relative order is kept.
  cards = screen.getAllByRole("article");
  expect(cards).toHaveLength(2);
  expect(within(cards[0]).getByText("Third")).toBeInTheDocument();
  expect(within(cards[1]).getByText("First")).toBeInTheDocument();
  expect(
    screen.queryByText("Second", { selector: ".row-alias" }),
  ).not.toBeInTheDocument();
  // data is untouched — the account count still reports every account
  expect(
    screen.getByRole("heading", { name: "Accounts 3" }),
  ).toBeInTheDocument();

  fireEvent.change(
    screen.getByPlaceholderText("Filter by name, alias, or source"),
    { target: { value: "" } },
  );
  cards = screen.getAllByRole("article");
  expect(cards).toHaveLength(3);
  expect(within(cards[0]).getByText("Second")).toBeInTheDocument();
});

test("popover closes on Escape and returns focus to its trigger", async () => {
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const trigger = screen.getByRole("button", { name: "Search accounts" });
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(
    screen.getByRole("dialog", { name: "Search accounts" }),
  ).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(
    screen.queryByRole("dialog", { name: "Search accounts" }),
  ).not.toBeInTheDocument();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(trigger).toHaveFocus();
});

test("notification entry locates the account row without a detail route", async () => {
  const scrollSpy = vi.fn();
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    value: scrollSpy,
    configurable: true,
    writable: true,
  });
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  const bell = screen.getByRole("button", { name: "Notifications" });
  // the lavender dot only appears while a low-quota account exists (Nova at 10%)
  expect(bell.querySelector(".notify-dot")).not.toBeNull();
  fireEvent.click(bell);
  expect(
    screen.getByText("10% remaining, below the 15% threshold."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Locate account" }));

  expect(
    screen.queryByRole("dialog", { name: "Notifications" }),
  ).not.toBeInTheDocument();
  expect(scrollSpy).toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Show details for Nova, Second" }),
  ).toHaveFocus();
  // locating is not navigation — no detail route is opened
  expect(window.location.hash).toBe("");
  expect(screen.queryByText("Account detail")).not.toBeInTheDocument();
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

test("quick theme toggle applies dark and light immediately", async () => {
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  fireEvent.click(screen.getByRole("button", { name: "Toggle theme" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "light");
  fireEvent.click(screen.getByRole("button", { name: "Toggle theme" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
});

test("hides the notification dot while no account is low", async () => {
  const healthy: Overview = {
    ...shellOverview,
    accounts: shellOverview.accounts.map((entry) => ({
      ...entry,
      snapshot: {
        ...entry.snapshot,
        windows: entry.snapshot.windows.map((window) => ({
          ...window,
          used: "10",
          remaining: "90",
          usedPercent: 10,
          remainingPercent: 90,
        })),
      },
    })),
  };
  vi.mocked(ipc.getOverview).mockResolvedValue(healthy);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const bell = screen.getByRole("button", { name: "Notifications" });
  expect(bell.querySelector(".notify-dot")).toBeNull();
  fireEvent.click(bell);
  expect(screen.getByText("No quota alerts right now.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Locate account" })).toBeNull();
});

test("locate from a non-overview view switches to overview and focuses the row", async () => {
  const scrollSpy = vi.fn();
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    value: scrollSpy,
    configurable: true,
    writable: true,
  });
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );
  expect(
    screen.getByRole("navigation", { name: "Settings sections" }),
  ).toBeInTheDocument();

  // the settings view has its own "Notifications" nav button — scope to the top bar
  const bell = within(screen.getByRole("banner")).getByRole("button", {
    name: "Notifications",
  });
  fireEvent.click(bell);
  fireEvent.click(screen.getByRole("button", { name: "Locate account" }));

  // the row only exists on the overview view — locating must switch there
  expect(
    screen.getByRole("heading", { level: 1, name: "Dashboard" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Show details for Nova, Second" }),
  ).toHaveFocus();
  expect(scrollSpy).toHaveBeenCalled();
  expect(window.location.hash).toBe("");
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

test("locate reveals an account hidden by the search filter", async () => {
  const scrollSpy = vi.fn();
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    value: scrollSpy,
    configurable: true,
    writable: true,
  });
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));
  fireEvent.change(
    screen.getByPlaceholderText("Filter by name, alias, or source"),
    { target: { value: "First" } },
  );
  // the low account (Nova / Second) is filtered out — its row is not rendered
  expect(
    screen.queryByText("Second", { selector: ".row-alias" }),
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  fireEvent.click(screen.getByRole("button", { name: "Locate account" }));

  expect(
    screen.getByText("Second", { selector: ".row-alias" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Show details for Nova, Second" }),
  ).toHaveFocus();
  expect(scrollSpy).toHaveBeenCalled();
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

test("maps vendor marks through the listAccounts join and falls back to neutral", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: false,
    accounts: [
      {
        // the DTO has no providerId — only the listAccounts join provides one
        accountId: "account-aaaa1111-2222-3333-4444-555566667777",
        providerName: "Weird Name",
        alias: "Joined",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "official_api",
          balanceSufficient: null,
          balances: [],
          windows: [],
        },
      },
      {
        accountId: "account-bbbb1111-2222-3333-4444-555566667777",
        providerName: "Mystery Vendor",
        alias: "Unjoined",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "official_api",
          balanceSufficient: null,
          balances: [],
          windows: [],
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.listAccounts).mockResolvedValue([
    {
      accountId: "account-aaaa1111-2222-3333-4444-555566667777",
      providerId: "deepseek",
      providerName: "Weird Name",
      alias: "Joined",
      credentialRef: null,
      enabled: true,
      createdAt: "2026-01-01T00:00:00Z",
    },
    // no summary row for the second account — the join misses
  ]);
  vi.mocked(ipc.listProviders).mockResolvedValue([]);
  render(<App />);
  await screen.findByText("Weird Name", { selector: ".row-id strong" });

  const joined = screen
    .getByRole("button", { name: "Show details for Weird Name, Joined" })
    .querySelector(".provider-mark");
  expect(joined).toHaveClass("mark-deepseek");

  const unjoined = screen
    .getByRole("button", { name: "Show details for Mystery Vendor, Unjoined" })
    .querySelector(".provider-mark");
  expect(unjoined).not.toBeNull();
  // unmatched vendors keep the neutral fallback plate (no vendor class)
  expect(unjoined?.className).toBe("provider-mark");
});

test("lights round(pct / 100 * 48) dots in the hero chart", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: true,
    accounts: [
      {
        accountId: "demo-1",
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
              period: { kind: "fixed" },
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
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  const column = document.querySelector(".dot-col");
  expect(column).not.toBeNull();
  expect(column?.querySelectorAll(".dot").length).toBe(48);
  expect(column?.querySelectorAll(".dot.on").length).toBe(33);
});

test("hero segmented control switches with arrow keys and moves the focus window", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: true,
    accounts: [
      {
        accountId: "demo-1",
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
        },
      },
      {
        accountId: "demo-2",
        providerName: "Nova",
        alias: "Second",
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
              used: "20",
              remaining: "12",
              limit: "100",
              usedPercent: 20,
              remainingPercent: 12,
              resetAt: null,
              nextRecoveryAt: null,
            },
          ],
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  const tablist = screen.getByRole("tablist", { name: "Quota view" });
  const remainingTab = within(tablist).getByRole("tab", { name: "Remaining" });
  const usedTab = within(tablist).getByRole("tab", { name: "Used" });
  expect(remainingTab).toHaveAttribute("aria-selected", "true");
  // remaining view focuses the known minimum (Nova at 12%)
  // F16: name text + alias pill (views.js:250)
  expect(document.querySelector(".hero-account")).toHaveTextContent("Nova");
  expect(document.querySelector(".hero-account .alias")).toHaveTextContent(
    "Second",
  );

  fireEvent.keyDown(remainingTab, { key: "ArrowRight" });
  expect(usedTab).toHaveAttribute("aria-selected", "true");
  expect(usedTab).toHaveFocus();
  // used view focuses the known maximum (Atlas at 50%)
  expect(document.querySelector(".hero-account")).toHaveTextContent("Atlas");
  expect(document.querySelector(".hero-account .alias")).toHaveTextContent(
    "First",
  );
});

test("clear-filter chip empties the query and restores the list", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue(shellOverview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));
  fireEvent.change(
    screen.getByPlaceholderText("Filter by name, alias, or source"),
    { target: { value: "ir" } },
  );
  expect(screen.getAllByRole("article")).toHaveLength(2);

  const chip = screen.getByRole("button", { name: "ir" });
  fireEvent.click(chip);
  expect(
    screen.getByPlaceholderText("Filter by name, alias, or source"),
  ).toHaveValue("");
  expect(screen.getAllByRole("article")).toHaveLength(3);
});

test("classifies a balance-only account with insufficient funds as low", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: false,
    accounts: [
      {
        accountId: "account-1",
        providerName: "DeepSeek",
        alias: "Personal",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "official_api",
          balanceSufficient: false,
          balances: [{ amount: "0", currency: "USD", kind: "total" }],
          windows: [],
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  const card = (
    await screen.findByText("DeepSeek", { selector: ".row-id strong" })
  ).closest("article");
  if (!card) throw new Error("DeepSeek row not found");
  expect(within(card).getByText("Low")).toBeInTheDocument();
  expect(
    within(card).getByText("Balance insufficient for API calls"),
  ).toBeInTheDocument();
  expect(within(card).queryByRole("progressbar")).not.toBeInTheDocument();
});

test("expanded details reuse the evidence-tiered source label", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: false,
    accounts: [
      {
        accountId: "account-1",
        providerName: "OpenRouter",
        alias: "Verified",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "official_api",
          balanceSufficient: null,
          balances: [],
          windows: [
            {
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
            },
          ],
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.listAccounts).mockResolvedValue([
    {
      accountId: "account-1",
      providerId: "openrouter",
      providerName: "OpenRouter",
      alias: "Verified",
      credentialRef: null,
      enabled: true,
      createdAt: "2026-01-01T00:00:00Z",
    },
  ]);
  vi.mocked(ipc.listProviders).mockResolvedValue([
    {
      id: "openrouter",
      name: "OpenRouter",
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
  ]);
  render(<App />);
  const card = (
    await screen.findByText("Verified", { selector: ".row-alias" })
  ).closest("article");
  if (!card) throw new Error("OpenRouter row not found");
  // row tag shows the verified tier…
  expect(
    within(card).getByText("Official API · Verified", {
      selector: ".src-tag",
    }),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", {
      name: "Show details for OpenRouter, Verified",
    }),
  );
  // …and the expanded source row shows the same tier (no hardcoded tier)
  expect(
    within(card).getByText("Official API · Verified", {
      selector: ".provider-details strong",
    }),
  ).toBeInTheDocument();
  expect(within(card).queryByText(/experimental/i)).not.toBeInTheDocument();
});

function refreshStatusWith(
  error: { code: string; message: string } | null,
  stale = false,
) {
  return {
    inFlight: false,
    lastAttemptAt: "2026-11-27T02:00:00Z",
    lastSuccessAt: "2026-11-27T01:59:00Z",
    retryAfter: null,
    error,
    stale,
    revision: 2n,
  };
}

test.each([
  "auth_required",
  "permission_denied",
  "credential_missing",
  "invalid_credential",
  "invalid_secret_reference",
  "secret_store_error",
])(
  "credential error %s renders a danger alert with a reconnect action",
  async (code) => {
    vi.mocked(ipc.getOverview).mockResolvedValue(shellOverview);
    vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
    vi.mocked(ipc.getRefreshStatus).mockResolvedValue(
      refreshStatusWith({ code, message: "Credential problem" }),
    );
    render(<App />);
    await screen.findByText("Atlas", { selector: ".row-id strong" });

    const banner = screen.getByRole("alert");
    expect(banner).toHaveTextContent("Credential problem");
    expect(
      within(banner).getByRole("button", { name: "Reconnect" }),
    ).toBeInTheDocument();

    // reconnect routes to the connect flow
    fireEvent.click(within(banner).getByRole("button", { name: "Reconnect" }));
    expect(
      screen.getByRole("button", { name: /DeepSeek/ }),
    ).toBeInTheDocument();
  },
);

test.each(["timeout", "network_error", "rate_limited", "provider_http_error"])(
  "retryable error %s renders a warn status banner whose retry calls ipc.refresh",
  async (code) => {
    vi.mocked(ipc.getOverview).mockResolvedValue(shellOverview);
    vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
    vi.mocked(ipc.getRefreshStatus).mockResolvedValue(
      refreshStatusWith({ code, message: "Temporary problem" }),
    );
    render(<App />);
    await screen.findByText("Atlas", { selector: ".row-id strong" });

    // role=status — but the account status line is one too; scope via the text
    const banner = screen.getByText("Temporary problem").closest(".banner");
    expect(banner).toHaveAttribute("role", "status");
    const retry = within(banner as HTMLElement).getByRole("button", {
      name: "Retry refresh",
    });
    fireEvent.click(retry);
    expect(ipc.refresh).toHaveBeenCalled();
  },
);

test("loading state renders the layout-preserving skeleton", async () => {
  vi.mocked(ipc.getOverview).mockReturnValue(new Promise(() => {}));
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  expect(
    await screen.findByRole("status", { name: "Loading accounts…" }),
  ).toBeInTheDocument();
});

test("hero empty state offers add-account and load-demo alongside the list empty card", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({ demo: false, accounts: [] });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  expect(await screen.findByText("No accounts yet")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Connect a read-only provider account, or load offline demo data to explore the overview.",
    ),
  ).toBeInTheDocument();
  // the list empty card copy stays (single line, prototype dashboard-empty)
  expect(
    screen.getByText(
      "Connect a provider account, or load Demo data to get started.",
    ),
  ).toBeInTheDocument();
});

test("tray panel rows expand with source details, balances and the low line", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: true,
    accounts: [
      {
        accountId: "account-1",
        providerName: "Atlas",
        alias: "First",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "demo",
          balanceSufficient: true,
          balances: [
            { amount: "24.50", currency: "USD", kind: "total" },
            { amount: "10.00", currency: "USD", kind: "granted" },
            { amount: "5.00", currency: "USD", kind: "topped_up" },
          ],
          windows: [
            {
              windowId: "main",
              label: "Main",
              unit: "request",
              period: { kind: "rolling", seconds: 18000 },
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
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Tray panel" }),
  );

  const panel = screen.getByLabelText("Tray quick panel");
  const expand = within(panel).getByRole("button", {
    name: "Expand Atlas details",
  });
  expect(expand).toHaveAttribute("aria-expanded", "false");

  fireEvent.click(expand);
  expect(
    within(panel).getByRole("button", { name: "Collapse Atlas details" }),
  ).toHaveAttribute("aria-expanded", "true");
  expect(within(panel).getByText("Source")).toBeVisible();
  expect(within(panel).getByText("Last updated")).toBeVisible();
  expect(within(panel).getByText("Interval")).toBeVisible();
  // balances: one total line per currency + one aggregate splits line
  expect(
    within(panel).getByText("Available balance · USD"),
  ).toBeInTheDocument();
  expect(within(panel).getByText("USD")).toBeInTheDocument();
  expect(
    within(panel).getByText("Granted balance $10.00 · Topped-up balance $5.00"),
  ).toBeInTheDocument();
  // low quota hint row
  expect(
    within(panel).getByText("Low · below 15% threshold"),
  ).toBeInTheDocument();
  // expanded details must not link to an account detail page
  expect(within(panel).queryByRole("link")).toBeNull();
  expect(
    within(panel).queryByText(/open account detail/i),
  ).not.toBeInTheDocument();

  // pin button drives set_panel_pinned with aria-pressed
  const pin = within(panel).getByRole("button", { name: "Pin panel" });
  expect(pin).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(pin);
  expect(ipc.setPanelPinned).toHaveBeenCalledWith(true);

  // footer actions
  expect(
    within(panel).getByRole("button", { name: "Open dashboard" }),
  ).toBeInTheDocument();
  expect(
    within(panel).getByRole("button", { name: "Add account" }),
  ).toBeInTheDocument();
});

test("settings appearance cards and language choice apply immediately", async () => {
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );

  // general panel: language radios (native click toggles radio state)
  const languageGroup = screen.getByRole("radiogroup", { name: "Language" });
  const chinese = within(languageGroup).getByRole("radio", {
    name: "Chinese",
  }) as HTMLInputElement;
  chinese.click();
  expect(document.documentElement.lang).toBe("zh-CN");
  // UI is Chinese now — the English radio is labelled 英文
  (
    within(languageGroup).getByRole("radio", {
      name: "英文",
    }) as HTMLInputElement
  ).click();
  expect(document.documentElement.lang).toBe("en-US");

  // appearance panel: three theme preview cards, applied immediately
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Settings sections" }),
    ).getByRole("button", { name: "Appearance" }),
  );
  const themeGroup = screen.getByRole("radiogroup", { name: "Theme" });
  (
    within(themeGroup).getByRole("radio", {
      name: "Light",
    }) as HTMLInputElement
  ).click();
  expect(document.documentElement).toHaveAttribute("data-theme", "light");

  // R4: Planned capabilities badge the row instead of a dead control
  // (launch at login needs OS authorization — nothing pretends to work)
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Settings sections" }),
    ).getByRole("button", { name: "General" }),
  );
  expect(screen.getByText("Planned")).toBeInTheDocument();
  expect(screen.queryByRole("switch")).not.toBeInTheDocument();
});

test("tray alert count matches the row status pills including balance-only lows", async () => {
  // DeepSeek shape from the review: no windows, balances present,
  // balanceSufficient false — accountStatus rule ④ says low
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: true,
    accounts: [
      {
        accountId: "account-1",
        providerName: "DeepSeek",
        alias: "Balance",
        snapshot: {
          observedAt: "2026-01-01T00:00:00Z",
          source: "official_api",
          balanceSufficient: false,
          balances: [{ currency: "USD", amount: "0", kind: "total" }],
          windows: [],
        },
      },
      {
        accountId: "account-2",
        providerName: "Atlas",
        alias: "Fine",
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
        },
      },
    ],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);
  await screen.findByText("DeepSeek", { selector: ".row-id strong" });
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Tray panel" }),
  );

  const panel = screen.getByLabelText("Tray quick panel");
  // summary counts by accountStatus — the balance-only low must be counted
  expect(within(panel).getByText("2 accounts · 1 alert")).toBeInTheDocument();
  // …and the row pill agrees (same rule chain)
  expect(within(panel).getByText("Low")).toBeInTheDocument();
  expect(within(panel).getByText("Normal")).toBeInTheDocument();
  // the notification dot + entry use the same account-level source
  expect(
    document.querySelector("[data-notify-trigger] .notify-dot"),
  ).not.toBeNull();
});

test("tray quota-view tabs switch with arrow keys", async () => {
  mockShellOverview();
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Tray panel" }),
  );
  const tablist = within(screen.getByLabelText("Tray quick panel")).getByRole(
    "tablist",
    { name: "Quota view" },
  );
  const remainingTab = within(tablist).getByRole("tab", { name: "Remaining" });
  const usedTab = within(tablist).getByRole("tab", { name: "Used" });
  expect(remainingTab).toHaveAttribute("aria-selected", "true");

  fireEvent.keyDown(remainingTab, { key: "ArrowRight" });
  expect(usedTab).toHaveAttribute("aria-selected", "true");
  expect(usedTab).toHaveFocus();

  fireEvent.keyDown(usedTab, { key: "ArrowLeft" });
  expect(remainingTab).toHaveAttribute("aria-selected", "true");
  expect(remainingTab).toHaveFocus();
});
