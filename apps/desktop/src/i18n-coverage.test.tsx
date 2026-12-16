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

const accounts: Overview["accounts"] = [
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
    },
  },
  {
    accountId: "account-2",
    providerName: "DeepSeek",
    alias: "Second",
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
];

function mount(data: Overview["accounts"] = accounts) {
  vi.mocked(ipc.getOverview).mockResolvedValue({ demo: true, accounts: data });
  return render(<App />);
}

function switchToZh() {
  // F10: language is a settings preference — the top-bar select is gone.
  // Native click toggles the controlled radio (fireEvent.change does not).
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );
  (screen.getByRole("radio", { name: "Chinese" }) as HTMLInputElement).click();
  // the rail is Chinese now — return to the overview with its zh names
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "总览" },
    ),
  );
}

test("en copy renders across shell, top bar, hero, rows and right column", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  // shell (rail)
  expect(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Overview" }),
  ).toBeInTheDocument();
  // top bar
  expect(
    screen.getByRole("heading", { name: "Dashboard" }),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole("banner")).getByRole("button", {
      name: "Add account",
    }),
  ).toBeInTheDocument();
  // hero
  expect(screen.getByText("Quota focus")).toBeInTheDocument();
  expect(screen.getByText("Demo preview")).toBeInTheDocument();
  expect(
    screen.getByText("Dots · one column per window · ~2.1% each"),
  ).toBeInTheDocument();
  // rows
  expect(screen.getAllByText("Simulated").length).toBeGreaterThan(0);
  expect(screen.getByText("Low remaining")).toBeInTheDocument();
  // right column
  expect(screen.getByText("Status overview")).toBeInTheDocument();
  expect(screen.getByText("Quick actions")).toBeInTheDocument();
  expect(screen.getByText("Local vault")).toBeInTheDocument();
});

test("zh copy renders across shell, top bar, hero, rows and right column", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  switchToZh();
  expect(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "总览" },
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "仪表盘" })).toBeInTheDocument();
  // "连接账户" names both the rail item and the top-bar pill
  expect(
    screen.getAllByRole("button", { name: "连接账户" }).length,
  ).toBeGreaterThanOrEqual(1);
  expect(screen.getByText("额度焦点")).toBeInTheDocument();
  expect(screen.getByText("Demo 预览")).toBeInTheDocument();
  expect(
    screen.getByText("点阵 · 每列一个窗口 · 每点约 2.1%"),
  ).toBeInTheDocument();
  expect(screen.getAllByText("模拟数据").length).toBeGreaterThan(0);
  expect(screen.getByText("剩余偏低")).toBeInTheDocument();
  expect(screen.getByText("状态概览")).toBeInTheDocument();
  expect(screen.getByText("快捷操作")).toBeInTheDocument();
  expect(screen.getByText("本地保险库")).toBeInTheDocument();
});

test("zh copy covers the five-state layer and popovers", async () => {
  // loading
  vi.mocked(ipc.getOverview).mockReturnValue(new Promise(() => {}));
  render(<App />);
  expect(
    await screen.findByRole("status", { name: "Loading accounts…" }),
  ).toBeInTheDocument();
  switchToZh();
  expect(
    screen.getByRole("status", { name: "正在加载账户…" }),
  ).toBeInTheDocument();
  cleanup();

  // empty
  vi.mocked(ipc.getOverview).mockResolvedValue({ demo: true, accounts: [] });
  render(<App />);
  await screen.findByText("No accounts yet");
  switchToZh();
  expect(screen.getByText("还没有可显示的账户")).toBeInTheDocument();
  cleanup();

  // stale banner
  vi.mocked(ipc.getOverview).mockResolvedValue({ demo: true, accounts });
  vi.mocked(ipc.getRefreshStatus).mockResolvedValue({
    inFlight: false,
    lastAttemptAt: null,
    lastSuccessAt: null,
    retryAfter: null,
    error: { code: "network_error", message: "Connection unavailable" },
    stale: true,
    revision: 1n,
  });
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  switchToZh();
  expect(screen.getByText(/正在显示上次成功的数据。/)).toBeInTheDocument();
  cleanup();
  vi.mocked(ipc.getRefreshStatus).mockResolvedValue({
    inFlight: false,
    lastAttemptAt: null,
    lastSuccessAt: null,
    retryAfter: null,
    error: null,
    stale: false,
    revision: 0n,
  });

  // popover (search)
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  switchToZh();
  fireEvent.click(screen.getByRole("button", { name: "搜索账户" }));
  expect(screen.getByRole("dialog", { name: "搜索账户" })).toBeInTheDocument();
  expect(
    screen.getByPlaceholderText("按名称、别名或来源筛选"),
  ).toBeInTheDocument();
  expect(screen.getByText("仅筛选账户卡片，不改变排序")).toBeInTheDocument();
});

test("zh copy covers settings, toast, modal and the connect form", async () => {
  vi.mocked(ipc.getOverview).mockResolvedValue({ demo: true, accounts });
  vi.mocked(ipc.getRefreshStatus).mockResolvedValue({
    inFlight: false,
    lastAttemptAt: null,
    lastSuccessAt: null,
    retryAfter: null,
    error: null,
    stale: false,
    revision: 0n,
  });
  render(<App />);
  await screen.findByText("Atlas", { selector: ".row-id strong" });
  switchToZh();

  // settings
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "设置" },
    ),
  );
  expect(
    screen.getByRole("navigation", { name: "设置分类" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "外观" }));
  expect(screen.getByRole("radiogroup", { name: "主题" })).toBeInTheDocument();

  // toast (F27: the success path needs a working clipboard — jsdom has none)
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "总览" },
    ),
  );
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
  fireEvent.click(
    within(
      screen.getByText("本地保险库").closest("section") as HTMLElement,
    ).getByRole("button", { name: "复制脱敏诊断" }),
  );
  expect(await screen.findByText("已复制脱敏诊断")).toBeInTheDocument();

  // modal (removal flow on the non-demo account)
  fireEvent.click(
    screen.getByRole("button", {
      name: "显示 详情： DeepSeek, Second",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "删除账户" }));
  expect(screen.getByRole("dialog", { name: "移除账户" })).toBeInTheDocument();
  fireEvent.keyDown(document, { key: "Escape" });

  // connect flow: provider chooser page → credential form page
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "连接账户" },
    ),
  );
  expect(
    screen.getByRole("heading", { name: "选择供应商" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /DeepSeek/ }));
  expect(screen.getByText(/读取官方 API 账户余额/)).toBeInTheDocument();
  expect(screen.getByText("账户名称")).toBeInTheDocument();
});

test("tray panel copy renders in en and zh", async () => {
  mount();
  await screen.findByText("Atlas", { selector: ".row-id strong" });

  // EN — the tray view hosts the same TrayPanel the ?panel=1 window renders
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Tray panel" }),
  );
  const panel = screen.getByLabelText("Tray quick panel");
  expect(within(panel).getByText("Local · read-only")).toBeInTheDocument();
  expect(
    within(panel).getByRole("button", { name: "Open dashboard" }),
  ).toBeInTheDocument();
  expect(
    within(panel).getByRole("button", { name: "Refresh all" }),
  ).toBeInTheDocument();
  // expanded rows speak the dictionary too
  fireEvent.click(
    within(panel).getByRole("button", { name: "Expand Atlas details" }),
  );
  const atlasRow = within(panel)
    .getByRole("button", { name: "Collapse Atlas details" })
    .closest(".tray-acc") as HTMLElement;
  expect(within(atlasRow).getByText("Source")).toBeInTheDocument();
  expect(within(atlasRow).getByText("Last updated")).toBeInTheDocument();
  expect(within(atlasRow).getByText("Interval")).toBeInTheDocument();

  // ZH
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Overview" }),
  );
  switchToZh();
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "托盘面板" },
    ),
  );
  const zhPanel = screen.getByLabelText("托盘快捷面板");
  expect(within(zhPanel).getByText("本地 · 只读监控")).toBeInTheDocument();
  expect(
    within(zhPanel).getByRole("button", { name: "打开仪表盘" }),
  ).toBeInTheDocument();
  expect(
    within(zhPanel).getByRole("button", { name: "刷新全部" }),
  ).toBeInTheDocument();
  fireEvent.click(
    within(zhPanel).getByRole("button", { name: "展开 Atlas 详情" }),
  );
  const zhRow = within(zhPanel)
    .getByRole("button", { name: "收起 Atlas 详情" })
    .closest(".tray-acc") as HTMLElement;
  expect(within(zhRow).getByText("数据来源")).toBeInTheDocument();
  expect(within(zhRow).getByText("最近更新")).toBeInTheDocument();
  expect(within(zhRow).getByText("刷新周期")).toBeInTheDocument();
});
