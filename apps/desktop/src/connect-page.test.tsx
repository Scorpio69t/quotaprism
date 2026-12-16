/**
 * R3-connect-v3 acceptance tests (frontend mock level):
 * exactly two selectable provider cards (DeepSeek / OpenRouter) with pressed
 * semantics, a static planned block with no click handling and no demo card,
 * the select → fill → verify flow through the typed IPC (never
 * add_account("demo")), inputs cleared on submit with no key echo, the
 * advancing step indicator, cancel/keyboard affordances and zh/en copy.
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
import type { AccountSummary, Overview } from "./generated/types";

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

const connected: AccountSummary = {
  accountId: "account-1",
  providerId: "openrouter",
  providerName: "OpenRouter",
  alias: "Personal",
  credentialRef: "account:account-1",
  enabled: true,
  createdAt: "2026-01-01T00:00:00Z",
};

function mount(accounts: Overview["accounts"] = []) {
  vi.mocked(ipc.getOverview).mockResolvedValue({ demo: true, accounts });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.listAccounts).mockResolvedValue([]);
  vi.mocked(ipc.listProviders).mockResolvedValue([]);
  vi.mocked(ipc.connectOpenRouter).mockResolvedValue(connected);
  vi.mocked(ipc.connectDeepSeek).mockResolvedValue(connected);
  return render(<App />);
}

async function openConnectPage() {
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Connect account" }),
  );
  await screen.findByRole("heading", { name: "Choose a provider" });
}

function providerCards(): HTMLButtonElement[] {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>("button.provider-option"),
  );
}

function stepItems(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".steps .step"));
}

test("the picker offers exactly two selectable providers plus a static planned block", async () => {
  mount();
  await openConnectPage();

  const cards = providerCards();
  expect(cards).toHaveLength(2);
  expect(cards.map((card) => card.textContent ?? "")).toEqual([
    expect.stringContaining("DeepSeek"),
    expect.stringContaining("OpenRouter"),
  ]);
  expect(cards[0]).toHaveAttribute("aria-pressed", "false");
  expect(cards[1]).toHaveAttribute("aria-pressed", "false");

  // planned vendors are static chips — spans, never buttons, no click handler
  const planned = document.querySelector(".planned-block");
  if (!planned) throw new Error("planned block missing");
  expect(planned.querySelectorAll("button")).toHaveLength(0);
  const chips = planned.querySelectorAll(".planned-chip");
  expect(chips).toHaveLength(5);
  expect(planned.textContent).toContain(
    "Kimi Code · CLI verified / adapter planned",
  );
  expect(planned.textContent).toContain("MiniMax · Planned");

  // no demo card: connecting a demo account would create a ghost account
  expect(document.querySelector(".connect-main")?.textContent).not.toMatch(
    /demo/i,
  );
  expect(ipc.addAccount).not.toHaveBeenCalled();
});

test("selecting a provider marks it pressed, shows the check and opens the form", async () => {
  mount();
  await openConnectPage();
  const [deepseek, openrouter] = providerCards();

  fireEvent.click(openrouter);
  expect(openrouter).toHaveAttribute("aria-pressed", "true");
  expect(openrouter.className).toContain("selected");
  expect(openrouter.querySelector(".po-check svg")).not.toBeNull();
  expect(deepseek).toHaveAttribute("aria-pressed", "false");
  expect(deepseek.querySelector(".po-check svg")).toBeNull();

  // form head carries the provider title and the experimental chip
  const head = document.querySelector(".form-head");
  if (!head) throw new Error("form head missing");
  expect(head.textContent).toContain("Connect OpenRouter");
  expect(head.textContent).toContain("Experimental");

  // the credential form is present (alias + API Key + verify pill)
  expect(screen.getByLabelText("Account alias")).toBeInTheDocument();
  expect(screen.getByLabelText("API Key")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Verify and connect" }),
  ).toBeInTheDocument();
});

test("the step indicator advances with the connect flow", async () => {
  mount();
  await openConnectPage();
  let steps = stepItems();
  expect(steps[0]).toHaveAttribute("aria-current", "step");
  expect(steps[1]).not.toHaveAttribute("aria-current");

  fireEvent.click(providerCards()[1]);
  steps = stepItems();
  expect(steps[1]).toHaveAttribute("aria-current", "step");
  expect(steps[0]).not.toHaveAttribute("aria-current");

  // step 3 while the verification request is in flight
  let finish: (() => void) | undefined;
  vi.mocked(ipc.connectOpenRouter).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = () => resolve(connected);
      }),
  );
  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Personal" },
  });
  fireEvent.change(screen.getByLabelText("API Key"), {
    target: { value: "synthetic-key" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));
  steps = stepItems();
  expect(steps[2]).toHaveAttribute("aria-current", "step");
  expect(screen.getByRole("button", { name: "Connecting…" })).toBeDisabled();

  finish?.();
  await screen.findByRole("heading", {
    name: "A clearer view of your quotas.",
  });
});

test("verify and connect uses the typed IPC and clears both inputs", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(providerCards()[0]); // DeepSeek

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
  // both inputs clear on submit (nothing kept, nothing echoed)
  expect(screen.getByLabelText("Account alias")).toHaveValue("");
  expect(key).toHaveValue("");
  // the connect flow never creates accounts itself — no ghost demo account
  expect(ipc.addAccount).not.toHaveBeenCalled();
  await screen.findByRole("heading", {
    name: "A clearer view of your quotas.",
  });
});

test("a rejected key shows the error banner without echoing the key", async () => {
  mount();
  await openConnectPage();
  // installed after mount(), which resets the connect mocks
  vi.mocked(ipc.connectOpenRouter).mockRejectedValue({
    code: "auth_required",
    message: "OpenRouter rejected the API key",
  });
  fireEvent.click(providerCards()[1]); // OpenRouter

  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Personal" },
  });
  const key = screen.getByLabelText("API Key");
  fireEvent.change(key, { target: { value: "synthetic-bad-key" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));

  const banner = await screen.findByRole("alert");
  expect(banner).toHaveTextContent("Read-only verification failed");
  expect(banner).toHaveTextContent(
    "OpenRouter rejected this key. Check it and try again.",
  );
  expect(key).toHaveValue("");
  expect(document.body).not.toHaveTextContent("synthetic-bad-key");
  // the form stays open for a retry
  expect(
    screen.getByRole("button", { name: "Verify and connect" }),
  ).toBeInTheDocument();
});

test("cancel returns to the overview", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(providerCards()[0]);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await screen.findByRole("heading", {
    name: "A clearer view of your quotas.",
  });
});

test("the key visibility toggle reveals and hides the key", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(providerCards()[0]);
  const key = screen.getByLabelText("API Key");
  expect(key).toHaveAttribute("type", "password");

  fireEvent.click(screen.getByRole("button", { name: "Show key" }));
  expect(key).toHaveAttribute("type", "text");
  expect(screen.getByRole("button", { name: "Hide key" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Hide key" }));
  expect(key).toHaveAttribute("type", "password");
});

test("the provider cards are keyboard operable", async () => {
  mount();
  await openConnectPage();
  const [deepseek, openrouter] = providerCards();

  deepseek.focus();
  expect(deepseek).toHaveFocus();
  fireEvent.keyDown(deepseek, { key: "Enter" });
  expect(deepseek).toHaveAttribute("aria-pressed", "true");

  fireEvent.keyDown(openrouter, { key: " " });
  expect(openrouter).toHaveAttribute("aria-pressed", "true");
  expect(deepseek).toHaveAttribute("aria-pressed", "false");
});

test("zh copy renders across the picker, form and right column", async () => {
  mount();
  // switch to zh via settings, then open the connect page
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );
  (screen.getByRole("radio", { name: "Chinese" }) as HTMLInputElement).click();
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: "连接账户" },
    ),
  );
  await screen.findByRole("heading", { name: "选择供应商" });

  const main = document.querySelector(".connect-main");
  expect(main?.textContent).toContain("真实账户 · 只读");
  expect(main?.textContent).toContain("更多供应商仍在证据整理或适配计划中：");
  expect(main?.textContent).toContain("不调用模型");
  const side = document.querySelector(".connect-side");
  expect(side?.textContent).toContain("连接流程");
  expect(side?.textContent).toContain("安全边界");
  expect(side?.textContent).toContain("只做一次只读验证");
  expect(side?.textContent).toContain("系统凭据库");

  fireEvent.click(providerCards()[0]);
  // the step-3 label shares this wording — scope to the submit button
  expect(
    screen.getByRole("button", { name: "验证并连接" }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("账户名称")).toBeInTheDocument();
});

test("the connect form keeps credentials out of web storage", async () => {
  // range constraint: neither the alias, the key, nor the provider choice may
  // land in localStorage/sessionStorage
  const setItem = vi.spyOn(Storage.prototype, "setItem");
  mount();
  await openConnectPage();
  fireEvent.click(providerCards()[0]);
  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Personal" },
  });
  fireEvent.change(screen.getByLabelText("API Key"), {
    target: { value: "synthetic-storage-key" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));
  await screen.findByRole("heading", {
    name: "A clearer view of your quotas.",
  });
  expect(setItem).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
  expect(document.body).not.toHaveTextContent("synthetic-storage-key");
  setItem.mockRestore();
});
