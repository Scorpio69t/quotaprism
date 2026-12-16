/**
 * R5 wiring locks: the interactive surfaces hand their elements to the single
 * motion entry — scene parameters are locked in motion.test.ts.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("./motion", () => ({
  enter: vi.fn(),
  themeFade: vi.fn(),
  popoverIn: vi.fn(),
  modalIn: vi.fn(),
  toastIn: vi.fn(),
  toastOut: vi.fn(),
  spin: vi.fn(),
  killSpins: vi.fn(),
  motionEnabled: () => true,
  setMotionEnabled: vi.fn(),
}));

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
    removeDemo: vi.fn(),
    refresh: vi.fn(),
    hidePanel: vi.fn(),
    showDashboard: vi.fn(),
    setPanelPinned: vi.fn(),
  },
}));

import { App } from "./App";
import { Modal } from "./components/Modal";
import { Popover } from "./components/Popover";
import { Toast, type ToastItem } from "./components/Toast";
import { ipc } from "./ipc";
import * as motion from "./motion";
import type { Overview } from "./generated/types";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  delete document.documentElement.dataset.theme;
  document.documentElement.lang = "en";
});

function mountApp() {
  const overview: Overview = { demo: true, accounts: [] };
  vi.mocked(ipc.getOverview).mockResolvedValue(overview);
  vi.mocked(ipc.onRefresh).mockResolvedValue(() => {});
  vi.mocked(ipc.listAccounts).mockResolvedValue([]);
  vi.mocked(ipc.listProviders).mockResolvedValue([]);
  return render(<App />);
}

test("opening a modal hands the scrim and card to modalIn", () => {
  render(
    <Modal open label="Remove account" onClose={() => {}}>
      <p>body</p>
    </Modal>,
  );
  expect(motion.modalIn).toHaveBeenCalledTimes(1);
  const [scrim, card] = vi.mocked(motion.modalIn).mock.calls[0];
  expect((scrim as Element)?.className).toContain("modal-scrim");
  expect((card as Element)?.className).toContain("modal-card");
});

test("mounting a toast hands the entry to toastIn", () => {
  const items: ToastItem[] = [{ id: 1, message: "Copied" }];
  render(<Toast items={items} onDismiss={() => {}} />);
  expect(motion.toastIn).toHaveBeenCalledTimes(1);
  expect(
    (vi.mocked(motion.toastIn).mock.calls[0][0] as Element)?.className,
  ).toContain("toast");
});

test("route changes drive enter() and the theme toggle drives themeFade()", async () => {
  mountApp();
  await screen.findByText("No accounts yet");
  await waitFor(() => expect(motion.enter).toHaveBeenCalled());
  // settle first, then count: the loading transition also plays enter()
  vi.mocked(motion.enter).mockClear();

  fireEvent.click(screen.getByRole("button", { name: "Toggle theme" }));
  expect(motion.themeFade).toHaveBeenCalledTimes(1);

  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).getByRole("button", { name: "Settings" }),
  );
  expect(motion.enter).toHaveBeenCalledTimes(1);
});

test("the search popover hands its panel to popoverIn", async () => {
  mountApp();
  await screen.findByText("No accounts yet");
  fireEvent.click(screen.getByRole("button", { name: "Search accounts" }));
  expect(motion.popoverIn).toHaveBeenCalledTimes(1);
  const [panel, trigger] = vi.mocked(motion.popoverIn).mock.calls[0];
  expect((panel as Element)?.className).toContain("popover");
  expect((trigger as Element)?.getAttribute("aria-label")).toBe(
    "Search accounts",
  );
});

test("refresh in flight spins the glyph and stopping kills the spins", async () => {
  vi.mocked(ipc.getRefreshStatus).mockResolvedValue({
    inFlight: true,
    lastAttemptAt: null,
    lastSuccessAt: null,
    retryAfter: null,
    error: null,
    stale: false,
    revision: 1n,
  });
  mountApp();
  await screen.findByText("No accounts yet");
  await waitFor(() => expect(motion.spin).toHaveBeenCalledTimes(1));
  expect(vi.mocked(motion.spin).mock.calls[0][0]?.nodeName).toBe("svg");
  cleanup();
  expect(motion.killSpins).toHaveBeenCalled();
});

test("popoverIn replays only on the open transition, never on parent re-renders", () => {
  // regression: TopBar passes an inline onOpenChange; the old effect deps
  // [open, onOpenChange] re-ran per keystroke and replayed the entrance tween
  function Harness() {
    const [value, setValue] = useState("");
    return (
      <div>
        <input
          aria-label="filter"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <Popover
          label="Search accounts"
          open
          onOpenChange={() => {}}
          trigger={<button type="button">Open</button>}
        >
          <p>panel</p>
        </Popover>
      </div>
    );
  }
  render(<Harness />);
  expect(motion.popoverIn).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("filter"), {
    target: { value: "a" },
  });
  fireEvent.change(screen.getByLabelText("filter"), {
    target: { value: "ab" },
  });
  expect(motion.popoverIn).toHaveBeenCalledTimes(1);
});
