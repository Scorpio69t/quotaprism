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
    removeAccount: vi.fn(),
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
  expect(screen.getByText("USD 24.50")).toBeInTheDocument();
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
  await screen.findByText("Working");

  fireEvent.click(screen.getByRole("radio", { name: "Used" }));
  expect(
    screen.getByRole("progressbar", { name: "Main Used" }),
  ).toHaveAttribute("aria-valuenow", "32");
  expect(screen.getByText("Low remaining")).toBeInTheDocument();
  expect(screen.getByText("32 / 100 requests used")).toBeInTheDocument();
  const workingCard = screen.getByText("Working").closest("article");
  if (!workingCard) throw new Error("Working account card not found");
  expect(
    within(workingCard).getByText("Used amount unavailable"),
  ).toBeInTheDocument();
  expect(screen.getByText("9007199254740993 tokens used")).toBeInTheDocument();
  expect(screen.queryByText("55%")).not.toBeInTheDocument();
  expect(screen.getByText("USD 24.50")).toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox", { name: "Sort accounts" }), {
    target: { value: "lowest" },
  });
  const cards = screen.getAllByRole("article");
  expect(within(cards[0]).getByText("Alert")).toBeInTheDocument();
  expect(within(cards[1]).getByText("Working")).toBeInTheDocument();
  expect(within(cards[2]).getByText("Unknown")).toBeInTheDocument();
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
  await screen.findByText("示例");

  fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
    target: { value: "zh" },
  });
  expect(
    screen.getByRole("heading", { name: "更清晰地查看额度。" }),
  ).toBeInTheDocument();
  expect(screen.getByText("把所有限制集中在一处")).toBeInTheDocument();
  expect(document.documentElement.lang).toBe("zh-CN");

  fireEvent.change(screen.getByRole("combobox", { name: "主题" }), {
    target: { value: "light" },
  });
  expect(document.documentElement).toHaveAttribute("data-theme", "light");
});

test("shows an actionable empty account state", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({
    demo: true,
    accounts: [],
  });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  render(<App />);

  expect(await screen.findByText("No accounts to show")).toBeInTheDocument();
  expect(
    screen.getByText("Reload accounts or connect a provider account."),
  ).toBeInTheDocument();
  const callCount = vi.mocked(ipc.getOverview).mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Reload accounts" }));
  await waitFor(() =>
    expect(ipc.getOverview).toHaveBeenCalledTimes(callCount + 1),
  );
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

  expect(await screen.findByText("Example")).toBeInTheDocument();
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
  expect(screen.queryByText("Simulated data")).not.toBeInTheDocument();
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
  expect(await screen.findByText("Example")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Refresh demo" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Showing previous data",
  );
  expect(screen.getByText("Example")).toBeInTheDocument();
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
  render(<App />);

  const realCard = (await screen.findByText("Personal")).closest("article");
  if (!realCard) throw new Error("OpenRouter card not found");
  expect(screen.getByText("INCLUDES DEMO")).toBeInTheDocument();
  expect(within(realCard).getByText("Experimental")).toBeInTheDocument();
  expect(
    within(realCard).getByText("Saved data · official API"),
  ).toBeInTheDocument();
  expect(
    within(realCard).queryByText("Simulated data"),
  ).not.toBeInTheDocument();
  expect(
    within(realCard).getByText(/Used: 0\.123456789 credits/),
  ).toBeInTheDocument();
  expect(within(realCard).queryByRole("progressbar")).not.toBeInTheDocument();
  expect(screen.getByText("No percentage reported")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Refresh accounts" }),
  ).toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
    target: { value: "zh" },
  });
  expect(within(realCard).getAllByText("总用量")[0]).toBeVisible();
  expect(
    within(realCard).getByText(/已用: 0\.123456789 积分/),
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

  const card = (await screen.findByText("DeepSeek")).closest("article");
  if (!card) throw new Error("DeepSeek card not found");
  expect(within(card).getAllByText("Available balance")).toHaveLength(2);
  expect(within(card).getAllByText("Granted balance")).toHaveLength(2);
  expect(within(card).getByText("Topped-up balance")).toBeVisible();
  expect(within(card).getByText("USD 0.00123456789012345678")).toBeVisible();
  expect(within(card).getByText("USD Not reported")).toBeVisible();
  expect(
    within(card).getByText("Balance insufficient for API calls"),
  ).toBeVisible();
  expect(within(card).queryByRole("progressbar")).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
    target: { value: "zh" },
  });
  expect(within(card).getAllByText("赠送余额")).toHaveLength(2);
  expect(within(card).getByText("充值余额")).toBeVisible();
  expect(within(card).getByText("余额不足以调用 API")).toBeVisible();
  expect(within(card).getByText("USD 未报告")).toBeVisible();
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
  await screen.findByText("Sample");
  fireEvent.click(screen.getByRole("button", { name: "Connect OpenRouter" }));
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
  expect(await screen.findByText("Personal")).toBeInTheDocument();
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
  await screen.findByText("Personal");
  fireEvent.click(screen.getByRole("button", { name: "Connect OpenRouter" }));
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
  await screen.findByText("Personal");
  fireEvent.click(screen.getByRole("button", { name: "Connect DeepSeek" }));
  expect(screen.getByText(/read your API account balance/)).toBeVisible();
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
  await screen.findByText("Personal");
  fireEvent.click(
    screen.getByRole("button", {
      name: "Show details for OpenRouter, Personal",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove account" }));
  expect(ipc.removeAccount).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm removal" }));
  await waitFor(() =>
    expect(ipc.removeAccount).toHaveBeenCalledWith("account-1"),
  );
  await waitFor(() =>
    expect(screen.queryByText("Personal")).not.toBeInTheDocument(),
  );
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
  await screen.findByText("DeepSeek");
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
