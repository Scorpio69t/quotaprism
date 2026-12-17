/**
 * R4-settings-full lock tests: the six settings categories, the window-memory
 * annotations, and the threshold parameterization (slider retunes low states
 * across the app; the 15% default stays the regression baseline).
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
import { copy } from "./i18n";
import type { AccountSnapshot, Overview } from "./generated/types";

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
    updateSettings: vi.fn(),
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

function accountWithRemaining(percent: number): AccountSnapshot {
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
          period: { kind: "fixed" },
          used: String(100 - percent),
          remaining: String(percent),
          limit: "100",
          usedPercent: 100 - percent,
          remainingPercent: percent,
          resetAt: null,
          nextRecoveryAt: null,
        },
      ],
    },
  };
}

function mount(accounts: AccountSnapshot[]) {
  const overview: Overview = { demo: true, accounts };
  vi.mocked(ipc.getOverview).mockResolvedValue(overview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.listAccounts).mockResolvedValue([]);
  vi.mocked(ipc.listProviders).mockResolvedValue([]);
  vi.mocked(ipc.removeAccount).mockResolvedValue(true);
  vi.mocked(ipc.getAccount).mockImplementation(async (accountId: string) => ({
    summary: {
      accountId,
      providerId: "demo",
      providerName: "Atlas",
      alias: "First",
      credentialRef: null,
      enabled: true,
      createdAt: "2026-01-01T00:00:00Z",
    },
    snapshot: accounts[0]?.snapshot ?? null,
    evidence: null,
  }));
  return render(<App />);
}

function openSettings() {
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );
}

function sectionButton(name: string) {
  const nav =
    screen.queryByRole("navigation", { name: "Settings sections" }) ??
    screen.getByRole("navigation", { name: "设置分类" });
  return within(nav).getByRole("button", { name });
}

function legendCount(section: HTMLElement, label: string): string {
  const row = within(section)
    .getByText(label)
    .closest(".legend-row") as HTMLElement;
  return row.querySelector("b")?.textContent ?? "";
}

test("all six settings categories are reachable with the persisted-settings note", async () => {
  mount([accountWithRemaining(50)]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  openSettings();

  // the constraint is annotated once, visibly
  expect(screen.getAllByText(copy.settingsNote.en)).toHaveLength(1);

  const names = [
    "General",
    "Appearance",
    "Accounts",
    "Notifications",
    "Data & privacy",
    "About",
  ];
  for (const name of names) {
    fireEvent.click(sectionButton(name));
    expect(
      screen.getByRole("navigation", { name: "Settings sections" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(name).length).toBeGreaterThanOrEqual(1);
  }
});

test("general keeps language, adds the interval group and a Planned autostart row", async () => {
  mount([accountWithRemaining(50)]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  openSettings();

  // language radios (unchanged semantics)
  expect(
    screen.getByRole("radiogroup", { name: "Language" }),
  ).toBeInTheDocument();

  // refresh interval: four options, persisted by the backend
  const group = screen.getByRole("group", { name: "Refresh interval" });
  for (const label of ["1 min", "5 min", "15 min", "Manual"]) {
    expect(
      within(group).getByRole("button", { name: label }),
    ).toBeInTheDocument();
  }
  fireEvent.click(within(group).getByRole("button", { name: "5 min" }));
  expect(within(group).getByRole("button", { name: "5 min" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // launch at login: Planned badge, never a dead switch
  expect(screen.getByText(copy.launchAtStartup.en)).toBeInTheDocument();
  expect(screen.getByText("Planned")).toBeInTheDocument();
  expect(screen.queryByRole("switch")).not.toBeInTheDocument();
});

test("the threshold slider retunes low states across status card, hero and tray", async () => {
  // 20% remaining: normal under the 15% default
  mount([accountWithRemaining(20)]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  let status = screen
    .getByText("Status overview")
    .closest("section") as HTMLElement;
  expect(legendCount(status, "Normal")).toBe("1");
  expect(legendCount(status, "Low")).toBe("0");

  openSettings();
  fireEvent.click(sectionButton("Notifications"));
  const slider = screen.getByRole("slider", { name: "Alert threshold" });
  expect(slider).toHaveAttribute("min", "5");
  expect(slider).toHaveAttribute("max", "40");

  // 25% threshold: the same 20% account is now low
  fireEvent.change(slider, { target: { value: "25" } });
  expect(screen.getByText("25%")).toBeInTheDocument();
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Overview" }),
  );
  status = screen
    .getByText("Status overview")
    .closest("section") as HTMLElement;
  expect(legendCount(status, "Low")).toBe("1");
  expect(legendCount(status, "Normal")).toBe("0");
  expect(screen.getByText("Below 25% threshold")).toBeInTheDocument();

  // tray summary follows the same threshold
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Tray panel" }),
  );
  const panel = screen.getByLabelText("Tray quick panel");
  expect(within(panel).getByText(/1 alert/)).toBeInTheDocument();

  // 15% default regression: the account is normal again
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );
  fireEvent.click(sectionButton("Notifications"));
  fireEvent.change(screen.getByRole("slider", { name: "Alert threshold" }), {
    target: { value: "15" },
  });
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Overview" }),
  );
  status = screen
    .getByText("Status overview")
    .closest("section") as HTMLElement;
  expect(legendCount(status, "Low")).toBe("0");
  expect(legendCount(status, "Normal")).toBe("1");
});

test("the accounts category lists rows and drives detail and remove", async () => {
  mount([accountWithRemaining(50)]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  openSettings();
  fireEvent.click(sectionButton("Accounts"));

  const row = screen
    .getByText("Atlas · First")
    .closest(".settings-account-row") as HTMLElement;
  expect(within(row).getByText("Simulated")).toBeInTheDocument();
  expect(within(row).getByText("Normal")).toBeInTheDocument();

  // detail entry (R2 route) and back
  fireEvent.click(within(row).getByRole("button", { name: "View details" }));
  expect(
    await screen.findByRole("heading", { name: "Account detail" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  // remove entry: confirm modal drives the typed IPC
  openSettings();
  fireEvent.click(sectionButton("Accounts"));
  fireEvent.click(
    within(
      screen
        .getByText("Atlas · First")
        .closest(".settings-account-row") as HTMLElement,
    ).getByRole("button", { name: "Remove account" }),
  );
  const dialog = screen.getByRole("dialog", { name: "Remove account" });
  expect(within(dialog).getByText("Atlas · First")).toBeInTheDocument();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm removal" }),
  );
  await vi.waitFor(() =>
    expect(ipc.removeAccount).toHaveBeenCalledWith("account-1"),
  );
});

test("privacy and about show real information only, and zh renders every label", async () => {
  mount([accountWithRemaining(50)]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  openSettings();
  fireEvent.click(sectionButton("Data & privacy"));
  expect(screen.getByText(copy.localDatabaseDesc.en)).toBeInTheDocument();
  expect(screen.getByText(copy.credentialStorageDesc.en)).toBeInTheDocument();
  expect(screen.getByText("OS store")).toBeInTheDocument();
  expect(screen.getByText("Off")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Copy redacted diagnostics" }),
  ).toBeInTheDocument();

  fireEvent.click(sectionButton("About"));
  expect(screen.getAllByText("0.1.0").length).toBeGreaterThanOrEqual(1);
  // no build metadata channel exists — the value is honestly unknown
  expect(screen.getByText("Build info")).toBeInTheDocument();
  expect(screen.getByText("Unknown")).toBeInTheDocument();

  // zh coverage across the settings surface
  fireEvent.click(sectionButton("General"));
  (
    within(screen.getByRole("radiogroup", { name: "Language" })).getByRole(
      "radio",
      { name: "Chinese" },
    ) as HTMLInputElement
  ).click();
  expect(screen.getByText(copy.settingsNote.zh)).toBeInTheDocument();
  fireEvent.click(sectionButton("通知"));
  expect(screen.getByRole("slider", { name: "预警阈值" })).toBeInTheDocument();
  expect(screen.getByText(copy.notificationsEnabled.zh)).toBeInTheDocument();
  expect(screen.getByText(copy.quietHoursLabel.zh)).toBeInTheDocument();
});

test("settings controls are keyboard reachable", async () => {
  mount([accountWithRemaining(50)]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  openSettings();

  // native buttons: focusable and operable with Enter/Space by the browser
  const interval = screen.getByRole("button", { name: "15 min" });
  interval.focus();
  expect(interval).toHaveFocus();
  fireEvent.click(interval);
  expect(interval).toHaveAttribute("aria-pressed", "true");

  fireEvent.click(sectionButton("Notifications"));
  const slider = screen.getByRole("slider", { name: "Alert threshold" });
  slider.focus();
  expect(slider).toHaveFocus();
});

test("the notification bell follows the threshold slider (lowAlerts gate)", async () => {
  // regression: the lowAlertsFor gate once ignored the threshold and fell
  // back to the 15% default — alerts and the slider silently diverged
  mount([accountWithRemaining(20)]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  // scope to the top bar: the settings nav has its own Notifications button
  const bell = () =>
    within(screen.getByRole("banner")).getByRole("button", {
      name: "Notifications",
    });

  // 15% default: a 20% account is normal — no dot, no alerts
  expect(bell().querySelector(".notify-dot")).toBeNull();

  // slider 25: the same account is low — the bell must alert too
  openSettings();
  fireEvent.click(sectionButton("Notifications"));
  fireEvent.change(screen.getByRole("slider", { name: "Alert threshold" }), {
    target: { value: "25" },
  });
  expect(bell().querySelector(".notify-dot")).not.toBeNull();
  fireEvent.click(bell());
  expect(
    screen.getByText("20% remaining, below the 25% threshold."),
  ).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "Escape" });

  // slider 5: the account is normal again — and the unparameterized gate
  // used to fall through to the balance-only branch here, misreporting
  // "Balance insufficient for API calls" for a window-percentage account
  openSettings();
  fireEvent.click(sectionButton("Notifications"));
  fireEvent.change(screen.getByRole("slider", { name: "Alert threshold" }), {
    target: { value: "5" },
  });
  expect(bell().querySelector(".notify-dot")).toBeNull();
  fireEvent.click(bell());
  expect(screen.getByText("No quota alerts right now.")).toBeInTheDocument();
  expect(
    screen.queryByText("Balance insufficient for API calls"),
  ).not.toBeInTheDocument();
});

test("notification switches persist through the settings IPC", async () => {
  mount([accountWithRemaining(50)]);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  openSettings();
  fireEvent.click(sectionButton("Notifications"));

  const alertSwitch = screen.getByRole("switch", { name: "Low quota alerts" });
  expect(alertSwitch).toHaveAttribute("aria-checked", "true");
  fireEvent.click(alertSwitch);
  expect(alertSwitch).toHaveAttribute("aria-checked", "false");
  expect(ipc.updateSettings).toHaveBeenCalledWith(
    expect.objectContaining({ notificationsEnabled: false }),
  );

  const quietSwitch = screen.getByRole("switch", { name: "Quiet hours" });
  expect(quietSwitch).toHaveAttribute("aria-checked", "false");
  fireEvent.click(quietSwitch);
  expect(quietSwitch).toHaveAttribute("aria-checked", "true");
  expect(ipc.updateSettings).toHaveBeenCalledWith(
    expect.objectContaining({ quietHours: true }),
  );
});
