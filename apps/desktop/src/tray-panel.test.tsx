import { useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TrayPanel } from "./components/TrayPanel";
import type { AccountSnapshot, Balance, QuotaWindow } from "./generated/types";
import type { Language } from "./i18n";
import {
  accountStatus,
  evidenceStatusFor,
  markClassFor as markClassForId,
  type QuotaView,
} from "./accountStatus";

function windowWith(percent: number): QuotaWindow {
  return {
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
  };
}

function account(
  id: string,
  name: string,
  alias: string,
  over: Partial<AccountSnapshot["snapshot"]> = {},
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
      windows: [windowWith(50)],
      ...over,
    },
  };
}

type HarnessProps = {
  accounts: AccountSnapshot[];
  language?: Language;
  threshold?: number;
  refreshInterval?: number;
  onOpenSettings?: () => void;
  onOpenDashboard?: () => void;
  onAddAccount?: () => void;
  onRefresh?: () => void;
};

function Harness({
  accounts,
  language = "en",
  threshold = 15,
  refreshInterval = 300,
  onOpenSettings = vi.fn(),
  onOpenDashboard = vi.fn(),
  onAddAccount = vi.fn(),
  onRefresh = vi.fn(),
}: HarnessProps) {
  const [view, setView] = useState<QuotaView>("remaining");
  const [sort, setSort] = useState<"default" | "lowest">("default");
  const [pinned, setPinned] = useState(false);
  const evidenceFor = (item: AccountSnapshot) =>
    evidenceStatusFor(item.providerName, []);
  const markClassFor = (item: AccountSnapshot) =>
    markClassForId(undefined, item.providerName);
  const lowCount = accounts.filter(
    (item) => accountStatus(item, threshold) === "low",
  ).length;
  const hasDemo = accounts.some((item) => item.snapshot.source === "demo");
  const updatedAt = accounts.length
    ? accounts.reduce(
        (latest, item) =>
          item.snapshot.observedAt > latest ? item.snapshot.observedAt : latest,
        accounts[0].snapshot.observedAt,
      )
    : null;
  return (
    <TrayPanel
      accounts={accounts}
      language={language}
      view={view}
      onViewChange={setView}
      accountSort={sort}
      onAccountSortChange={setSort}
      hasDemo={hasDemo}
      stale={false}
      lowCount={lowCount}
      threshold={threshold}
      refreshInterval={refreshInterval}
      updatedAt={updatedAt}
      pinned={pinned}
      refreshInFlight={false}
      markClassFor={markClassFor}
      evidenceFor={evidenceFor}
      onRefresh={onRefresh}
      onTogglePin={() => setPinned((value) => !value)}
      onOpenSettings={onOpenSettings}
      onOpenDashboard={onOpenDashboard}
      onAddAccount={onAddAccount}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  document.documentElement.lang = "en";
});

test("tray panel rows expand with source details, balances and the low line", () => {
  const balances: Balance[] = [
    { amount: "24.50", currency: "USD", kind: "total" },
    { amount: "10.00", currency: "USD", kind: "granted" },
    { amount: "5.00", currency: "USD", kind: "topped_up" },
  ];
  render(
    <Harness
      accounts={[
        {
          accountId: "account-1",
          providerName: "Atlas",
          alias: "First",
          snapshot: {
            observedAt: "2026-01-01T00:00:00Z",
            source: "demo",
            balanceSufficient: true,
            balances,
            windows: [windowWith(10)],
          },
        },
      ]}
    />,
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
  expect(
    within(panel).getByText("Available balance · USD"),
  ).toBeInTheDocument();
  expect(
    within(panel).getByText("Granted balance $10.00 · Topped-up balance $5.00"),
  ).toBeInTheDocument();
  expect(
    within(panel).getByText("Low · below 15% threshold"),
  ).toBeInTheDocument();
  // expanded details never link to an account detail page
  expect(within(panel).queryByRole("link")).toBeNull();

  // pin toggles aria-pressed and the accessible name
  const pin = within(panel).getByRole("button", { name: "Pin panel" });
  expect(pin).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(pin);
  expect(
    within(panel).getByRole("button", { name: "Unpin panel" }),
  ).toHaveAttribute("aria-pressed", "true");

  expect(
    within(panel).getByRole("button", { name: "Open dashboard" }),
  ).toBeInTheDocument();
  expect(
    within(panel).getByRole("button", { name: "Add account" }),
  ).toBeInTheDocument();
});

test("tray alert count matches the row status pills including balance-only lows", () => {
  render(
    <Harness
      accounts={[
        account("account-1", "DeepSeek", "Balance", {
          source: "official_api",
          balanceSufficient: false,
          balances: [{ currency: "USD", amount: "0", kind: "total" }],
          windows: [],
        }),
        account("account-2", "Atlas", "Fine"),
      ]}
    />,
  );
  const panel = screen.getByLabelText("Tray quick panel");
  expect(within(panel).getByText("2 accounts · 1 alert")).toBeInTheDocument();
  expect(within(panel).getByText("Low")).toBeInTheDocument();
  expect(within(panel).getByText("Normal")).toBeInTheDocument();
});

test("tray quota-view tabs switch with arrow keys", () => {
  render(<Harness accounts={[account("account-1", "Atlas", "First")]} />);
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

test("tray panel copy renders in en and zh", () => {
  render(<Harness accounts={[account("account-1", "Atlas", "First")]} />);
  const panel = screen.getByLabelText("Tray quick panel");
  expect(within(panel).getByText("Local · read-only")).toBeInTheDocument();
  expect(
    within(panel).getByRole("button", { name: "Open dashboard" }),
  ).toBeInTheDocument();
  expect(
    within(panel).getByRole("button", { name: "Refresh all" }),
  ).toBeInTheDocument();
  fireEvent.click(
    within(panel).getByRole("button", { name: "Expand Atlas details" }),
  );
  const atlasRow = within(panel)
    .getByRole("button", { name: "Collapse Atlas details" })
    .closest(".tray-acc") as HTMLElement;
  expect(within(atlasRow).getByText("Source")).toBeInTheDocument();
  expect(within(atlasRow).getByText("Last updated")).toBeInTheDocument();
  expect(within(atlasRow).getByText("Interval")).toBeInTheDocument();
  cleanup();

  render(
    <Harness
      language="zh"
      accounts={[account("account-1", "Atlas", "First")]}
    />,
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

test("tray head shows relative freshness and kind-less balances use the localized label", () => {
  render(
    <Harness
      accounts={[
        account("account-1", "Atlas", "First", {
          balances: [{ amount: "5.00", currency: "USD", kind: null }],
          windows: [],
        }),
      ]}
    />,
  );
  const panel = screen.getByLabelText("Tray quick panel");
  const updated = panel.querySelector(".tray-updated");
  expect(updated?.textContent?.trim()).toMatch(
    /^Updated (just now|\d+ (min|hr|d) ago)$/,
  );
  expect(within(panel).getByText("Balance $5.00")).toBeInTheDocument();
});

test("the empty tray offers an actionable empty state", () => {
  const onAddAccount = vi.fn();
  render(<Harness accounts={[]} onAddAccount={onAddAccount} />);
  const panel = screen.getByLabelText("Tray quick panel");
  const empty = panel.querySelector(".empty-state") as HTMLElement;
  expect(empty).not.toBeNull();
  expect(
    within(empty).getByRole("heading", { name: "No accounts yet" }),
  ).toBeInTheDocument();
  fireEvent.click(within(empty).getByRole("button", { name: "Add account" }));
  expect(onAddAccount).toHaveBeenCalledTimes(1);
});

test("tray sort pill carries an icon and the threshold drives the alert count", () => {
  const accounts = [
    account("account-1", "Atlas", "First", { windows: [windowWith(20)] }),
  ];
  render(<Harness accounts={accounts} threshold={15} />);
  const panel = screen.getByLabelText("Tray quick panel");
  expect(
    within(panel)
      .getByRole("combobox", { name: "Sort accounts" })
      .closest(".select-pill")
      ?.querySelector("svg"),
  ).not.toBeNull();
  expect(within(panel).getByText("1 account · 0 alerts")).toBeInTheDocument();
  cleanup();

  render(<Harness accounts={accounts} threshold={25} />);
  expect(
    within(screen.getByLabelText("Tray quick panel")).getByText(
      "1 account · 1 alert",
    ),
  ).toBeInTheDocument();
});
