import { useEffect, useRef, useState } from "react";
import { toastIn, toastOut } from "../motion";

export type ToastItem = {
  id: number;
  message: string;
};

/** Auto-dismiss moment (DESIGN.md:89: slide up, fade out at 2.4s). */
export const TOAST_MS = 2400;
/** Fade-out runs over the final stretch so the toast is gone at TOAST_MS. */
const TOAST_FADE_MS = 200;

type ToastProps = {
  items: ToastItem[];
  onDismiss: (id: number) => void;
};

function ToastEntry({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const entryRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    toastIn(entryRef.current);
  }, []);
  useEffect(() => {
    const fadeTimer = setTimeout(() => {
      toastOut(entryRef.current);
      setLeaving(true);
    }, TOAST_MS - TOAST_FADE_MS);
    const removeTimer = setTimeout(() => onDismiss(item.id), TOAST_MS);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, [item.id, onDismiss]);

  return (
    <div
      ref={entryRef}
      className={leaving ? "toast toast--out" : "toast"}
      role="status"
      aria-live="polite"
    >
      {item.message}
    </div>
  );
}

/**
 * Toast host (prototype css/app.css ".toast"): pill toasts that slide up and
 * fade in, then fade out and auto-dismiss at 2.4s. Multiple messages queue.
 */
export function Toast({ items, onDismiss }: ToastProps) {
  return (
    <div className="toast-root">
      {items.map((item) => (
        <ToastEntry key={item.id} item={item} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
