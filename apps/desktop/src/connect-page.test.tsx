/**
 * R3-connect-v3 / chooser-flow acceptance tests (frontend mock level):
 * the connect view is a dedicated provider-chooser page (selectable read-only
 * providers from the connectProviders catalog, a static planned block with no
 * click handling, no demo card, no credential form on the chooser), and
 * choosing a provider navigates to its credential form page. Covers the
 * select → fill → verify flow through the typed IPC (never
 * add_account("demo")), inputs cleared on submit with no key echo, the
 * advancing step indicator, Change provider / Cancel / Back affordances and
 * zh/en copy.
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
    connectProvider: vi.fn(),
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
  vi.mocked(ipc.getOverview).mockResolvedValue({ demo: false, accounts });
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.listAccounts).mockResolvedValue([]);
  vi.mocked(ipc.listProviders).mockResolvedValue([]);
  vi.mocked(ipc.connectProvider).mockResolvedValue(connected);
  return render(<App />);
}

function openConnectPage() {
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Connect account" }),
  );
  return screen.findByRole("heading", { name: "Choose a provider" });
}

function overviewHeading() {
  return screen.findByRole("heading", { level: 1, name: "Dashboard" });
}

function providerCards(): HTMLButtonElement[] {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>("button.provider-option"),
  );
}

function stepItems(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".steps .step"));
}

test("the chooser page offers read-only providers plus a static planned block", async () => {
  mount();
  await openConnectPage();

  const cards = providerCards();
  expect(cards).toHaveLength(8);
  expect(cards.map((card) => card.textContent ?? "")).toEqual([
    expect.stringContaining("DeepSeek"),
    expect.stringContaining("OpenRouter"),
    expect.stringContaining("Kimi Code"),
    expect.stringContaining("Kimi Open Platform"),
    expect.stringContaining("MiniMax M Plan"),
    expect.stringContaining("GLM Coding Plan"),
    expect.stringContaining("Xiaomi MiMo"),
    expect.stringContaining("MiMo Token Plan"),
  ]);
  for (const card of cards) {
    expect(card.tagName).toBe("BUTTON");
    expect(card).toHaveAttribute("type", "button");
  }

  // The chooser is a dedicated page step: no credential form is laid out yet.
  expect(document.querySelector(".form-card")).toBeNull();
  expect(screen.queryByLabelText("API Key")).toBeNull();
  expect(screen.queryByLabelText("Account alias")).toBeNull();

  // planned vendors are static chips — spans, never buttons, no click handler
  const planned = document.querySelector(".planned-block");
  if (!planned) throw new Error("planned block missing");
  expect(planned.querySelectorAll("button")).toHaveLength(0);
  const chips = planned.querySelectorAll(".planned-chip");
  expect(chips).toHaveLength(4);
  expect(planned.textContent).toContain("通义千问 / 百炼");
  expect(planned.textContent).toContain("腾讯混元 TokenHub");
  expect(planned.textContent).toContain(
    "Quota query needs a console session; no API-key endpoint yet",
  );
  expect(planned.textContent).toContain(
    "Cloud API needs SecretId/SecretKey (TC3 signing); adapter pending",
  );

  // no demo card: connecting a demo account would create a ghost account
  expect(document.querySelector(".connect-main")?.textContent).not.toMatch(
    /demo/i,
  );
  expect(ipc.addAccount).not.toHaveBeenCalled();
});

test("choosing a provider opens its credential form page and Change provider returns", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: /OpenRouter/ }));

  // the chooser is replaced by the form page — no flat provider cards remain
  expect(providerCards()).toHaveLength(0);
  expect(document.querySelector(".planned-block")).toBeNull();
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

  // Change provider returns to the chooser page (and not the overview)
  fireEvent.click(screen.getByRole("button", { name: "Change provider" }));
  expect(
    await screen.findByRole("heading", { name: "Choose a provider" }),
  ).toBeInTheDocument();
  expect(providerCards()).toHaveLength(8);
  expect(screen.queryByLabelText("API Key")).toBeNull();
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
  vi.mocked(ipc.connectProvider).mockImplementation(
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
  await overviewHeading();
});

test("verify and connect uses the typed IPC and clears both inputs", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: /DeepSeek/ }));

  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Personal" },
  });
  const key = screen.getByLabelText("API Key");
  fireEvent.change(key, { target: { value: "synthetic-deepseek-key" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));

  expect(ipc.connectProvider).toHaveBeenCalledWith(
    "deepseek",
    "Personal",
    "synthetic-deepseek-key",
  );
  expect(ipc.connectProvider).toHaveBeenCalledTimes(1);
  // both inputs clear on submit (nothing kept, nothing echoed)
  expect(screen.getByLabelText("Account alias")).toHaveValue("");
  expect(key).toHaveValue("");
  // the connect flow never creates accounts itself — no ghost demo account
  expect(ipc.addAccount).not.toHaveBeenCalled();
  await overviewHeading();
});

test("a rejected key shows the error banner without echoing the key", async () => {
  mount();
  await openConnectPage();
  // installed after mount(), which resets the connect mocks
  vi.mocked(ipc.connectProvider).mockRejectedValue({
    code: "auth_required",
    message: "OpenRouter rejected the API key",
  });
  fireEvent.click(screen.getByRole("button", { name: /OpenRouter/ }));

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

test("cancel and the top-bar back arrow return to the overview", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await overviewHeading();

  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: /DeepSeek/ }));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  await overviewHeading();
});

test("the key visibility toggle reveals and hides the key", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: /DeepSeek/ }));
  const key = screen.getByLabelText("API Key");
  expect(key).toHaveAttribute("type", "password");

  fireEvent.click(screen.getByRole("button", { name: "Show key" }));
  expect(key).toHaveAttribute("type", "text");
  expect(screen.getByRole("button", { name: "Hide key" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Hide key" }));
  expect(key).toHaveAttribute("type", "password");
});

test("the provider cards are keyboard-operable native buttons", async () => {
  mount();
  await openConnectPage();
  const deepseek = providerCards()[0];

  deepseek.focus();
  expect(deepseek).toHaveFocus();
  // native button: Enter/Space activation arrives as a click
  fireEvent.click(deepseek);
  expect(providerCards()).toHaveLength(0);
  expect(
    screen.getByRole("heading", { name: "Connect DeepSeek" }),
  ).toBeInTheDocument();

  // returning to the chooser restores real buttons, none of them pressed-toggles
  fireEvent.click(screen.getByRole("button", { name: "Change provider" }));
  await screen.findByRole("heading", { name: "Choose a provider" });
  expect(providerCards()).toHaveLength(8);
  expect(document.querySelector("[aria-pressed]")).toBeNull();
});

test("regional providers default to China and submit the chosen adapter id", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: /MiniMax M Plan/ }));

  const china = screen.getByRole("radio", { name: "China" });
  const global = screen.getByRole("radio", { name: "Global" });
  expect(china).toBeChecked();
  expect(global).not.toBeChecked();
  expect(
    screen.getByText(/China and Global accounts and API keys are independent/),
  ).toBeInTheDocument();

  fireEvent.click(global);
  expect(global).toBeChecked();
  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Team" },
  });
  fireEvent.change(screen.getByLabelText("API Key"), {
    target: { value: "synthetic-minimax-key" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));

  expect(ipc.connectProvider).toHaveBeenCalledWith(
    "minimax-global",
    "Team",
    "synthetic-minimax-key",
  );
  await overviewHeading();
});

test("providers without regional accounts do not show the region selector", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: /MiMo Token Plan/ }));
  expect(screen.queryByRole("radio", { name: "China" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Plan" },
  });
  fireEvent.change(screen.getByLabelText("API Key"), {
    target: { value: "synthetic-tp-key" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));
  expect(ipc.connectProvider).toHaveBeenCalledWith(
    "mimo-token-plan",
    "Plan",
    "synthetic-tp-key",
  );
  await overviewHeading();
});

test("provider forms show provider-specific API key placeholders", async () => {
  mount();
  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: /MiniMax M Plan/ }));
  expect(screen.getByLabelText("API Key")).toHaveAttribute(
    "placeholder",
    "Paste your M Plan subscription key (not PAYG)",
  );
  fireEvent.click(screen.getByRole("button", { name: "Change provider" }));
  await screen.findByRole("heading", { name: "Choose a provider" });
  fireEvent.click(screen.getByRole("button", { name: /MiMo Token Plan/ }));
  expect(screen.getByLabelText("API Key")).toHaveAttribute(
    "placeholder",
    "Paste your Token Plan tp- key",
  );
});

test("zh copy renders across the chooser, form and right column", async () => {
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
  expect(
    screen.getByRole("button", { name: "更换供应商" }),
  ).toBeInTheDocument();
});

test("the connect form keeps credentials out of web storage", async () => {
  // range constraint: neither the alias, the key, nor the provider choice may
  // land in localStorage/sessionStorage
  const setItem = vi.spyOn(Storage.prototype, "setItem");
  mount();
  await openConnectPage();
  fireEvent.click(screen.getByRole("button", { name: /DeepSeek/ }));
  fireEvent.change(screen.getByLabelText("Account alias"), {
    target: { value: "Personal" },
  });
  fireEvent.change(screen.getByLabelText("API Key"), {
    target: { value: "synthetic-storage-key" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify and connect" }));
  await overviewHeading();
  expect(setItem).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
  expect(document.body).not.toHaveTextContent("synthetic-storage-key");
  setItem.mockRestore();
});
