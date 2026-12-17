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
import { copy } from "./i18n";
import type { AppSettings, Overview } from "./generated/types";

const defaultSettings: AppSettings = {
  language: "zh",
  theme: "system",
  refreshIntervalSecs: 300,
  lowThreshold: 15,
  notificationsEnabled: true,
  quietHours: false,
  trayHintSeen: false,
};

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
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    onSettingsChanged: vi.fn().mockResolvedValue(() => {}),
    onNavigate: vi.fn().mockResolvedValue(() => {}),
    refreshAccount: vi.fn().mockResolvedValue(undefined),
    onRefresh: vi.fn().mockResolvedValue(() => {}),
    onRefreshStatus: vi.fn().mockResolvedValue(() => {}),
    onAccountsChanged: vi.fn().mockResolvedValue(() => {}),
    connectOpenRouter: vi.fn(),
    connectDeepSeek: vi.fn(),
    listAccounts: vi.fn().mockResolvedValue([]),
    listProviders: vi.fn().mockResolvedValue([]),
    getAccount: vi.fn(),
    addAccount: vi.fn(),
    updateAccount: vi.fn(),
    removeAccount: vi.fn().mockResolvedValue(true),
    loadDemo: vi.fn(),
    removeDemo: vi.fn(),
    refresh: vi.fn(),
    openMainView: vi.fn(),
    hidePanel: vi.fn(),
    showDashboard: vi.fn(),
    setPanelPinned: vi.fn(),
  },
}));

const overview: Overview = { demo: false, accounts: [] };

function mount(settings: AppSettings = defaultSettings) {
  vi.mocked(ipc.getOverview).mockResolvedValue(overview);
  vi.mocked(ipc.getSettings).mockResolvedValue(settings);
  vi.mocked(ipc.updateSettings).mockImplementation(async (next) => next);
  return render(<App />);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  delete document.documentElement.dataset.theme;
  document.documentElement.lang = "en";
});

test("a fresh install loads the Chinese defaults and persists a language change", async () => {
  mount();
  expect(
    await screen.findByRole("heading", { level: 1, name: "仪表盘" }),
  ).toBeInTheDocument();
  expect(ipc.getSettings).toHaveBeenCalled();

  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "设置" },
    ),
  );
  (
    within(screen.getByRole("radiogroup", { name: "语言" })).getByRole(
      "radio",
      { name: "英文" },
    ) as HTMLInputElement
  ).click();
  await waitFor(() =>
    expect(ipc.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ language: "en" }),
    ),
  );
  expect(
    screen.getByRole("heading", { level: 1, name: "Settings" }),
  ).toBeInTheDocument();
});

test("settings events from the other window update this window", async () => {
  mount();
  await screen.findByRole("heading", { level: 1, name: "仪表盘" });
  const handler = vi.mocked(ipc.onSettingsChanged).mock.calls[0]?.[0];
  expect(handler).toBeTypeOf("function");
  handler?.({
    payload: {
      ...defaultSettings,
      language: "en",
      theme: "dark",
    },
  });
  expect(
    await screen.findByRole("heading", { level: 1, name: "Dashboard" }),
  ).toBeInTheDocument();
  expect(document.documentElement.dataset.theme).toBe("dark");
});

test("the tray hint is shown once and dismissing it persists trayHintSeen", async () => {
  mount();
  expect(await screen.findByText(copy.trayHintTitle.zh)).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: copy.trayHintDismiss.zh }),
  );
  await waitFor(() =>
    expect(ipc.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ trayHintSeen: true }),
    ),
  );
  expect(screen.queryByText(copy.trayHintTitle.zh)).not.toBeInTheDocument();
  cleanup();

  mount({ ...defaultSettings, trayHintSeen: true });
  await screen.findByRole("heading", { level: 1, name: "仪表盘" });
  expect(screen.queryByText(copy.trayHintTitle.zh)).not.toBeInTheDocument();
});

test("navigate events from the tray open the requested main view", async () => {
  mount();
  await screen.findByRole("heading", { level: 1, name: "仪表盘" });
  const handler = vi.mocked(ipc.onNavigate).mock.calls[0]?.[0];
  expect(handler).toBeTypeOf("function");
  handler?.({ payload: "settings" });
  expect(
    await screen.findByRole("heading", { level: 1, name: "设置" }),
  ).toBeInTheDocument();
  handler?.({ payload: "connect" });
  expect(
    await screen.findByRole("heading", { level: 1, name: "连接账户" }),
  ).toBeInTheDocument();
});
