import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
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
    removeAccount: vi.fn(),
    loadDemo: vi.fn(),
    removeDemo: vi.fn(),
    refresh: vi.fn(),
    hidePanel: vi.fn().mockResolvedValue(undefined),
    showDashboard: vi.fn(),
    openMainView: vi.fn().mockResolvedValue(undefined),
    setPanelPinned: vi.fn(),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/");
});

const overview: Overview = {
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
};

test("panel window (?panel=1) renders the shared tray panel and hides on Escape", async () => {
  window.history.replaceState({}, "", "/?panel=1");
  vi.resetModules();
  const { App } = await import("./App");
  const { ipc } = await import("./ipc");
  vi.mocked(ipc.getOverview).mockResolvedValue(overview);
  render(<App />);
  await screen.findByText("Atlas", { selector: ".ta-name strong" });

  // panel renders the shared tray panel
  expect(screen.getByLabelText("Tray quick panel")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Open dashboard" }),
  ).toBeInTheDocument();

  // the panel's settings / add-account buttons must open the right main view
  fireEvent.click(
    screen.getAllByRole("button", { name: "Settings" })[0] as HTMLElement,
  );
  expect(ipc.openMainView).toHaveBeenCalledWith("settings");
  fireEvent.click(
    screen.getAllByRole("button", { name: "Add account" })[0] as HTMLElement,
  );
  expect(ipc.openMainView).toHaveBeenCalledWith("connect");
  fireEvent.click(screen.getByRole("button", { name: "Open dashboard" }));
  expect(ipc.openMainView).toHaveBeenCalledWith("overview");

  fireEvent.keyDown(document, { key: "Escape" });
  expect(ipc.hidePanel).toHaveBeenCalled();
});
