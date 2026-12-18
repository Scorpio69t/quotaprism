import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Toast, TOAST_MS, type ToastItem } from "./Toast";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("toast is announced as status and auto-dismisses at 2.4s", () => {
  vi.useFakeTimers();
  const onDismiss = vi.fn();
  render(
    <Toast
      items={[{ id: 1, message: "Redacted diagnostics copied" }]}
      onDismiss={onDismiss}
    />,
  );
  expect(screen.getByRole("status")).toHaveTextContent(
    "Redacted diagnostics copied",
  );

  act(() => {
    vi.advanceTimersByTime(TOAST_MS - 100);
  });
  expect(screen.getByRole("status")).toBeInTheDocument();
  expect(onDismiss).not.toHaveBeenCalled();

  act(() => {
    vi.advanceTimersByTime(100);
  });
  expect(onDismiss).toHaveBeenCalledWith(1);
});

test("toasts queue and dismiss independently", () => {
  vi.useFakeTimers();
  const onDismiss = vi.fn();
  const items: ToastItem[] = [
    { id: 1, message: "first" },
    { id: 2, message: "second" },
  ];
  const { rerender } = render(<Toast items={items} onDismiss={onDismiss} />);
  expect(screen.getAllByRole("status")).toHaveLength(2);

  act(() => {
    vi.advanceTimersByTime(TOAST_MS);
  });
  expect(onDismiss).toHaveBeenCalledWith(1);
  expect(onDismiss).toHaveBeenCalledWith(2);

  rerender(
    <Toast items={[{ id: 2, message: "second" }]} onDismiss={onDismiss} />,
  );
  expect(screen.getByRole("status")).toHaveTextContent("second");
});
