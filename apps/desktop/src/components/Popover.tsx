import {
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  type ReactElement,
  type ReactNode,
} from "react";
import { popoverIn } from "../motion";

type PopoverProps = {
  /** Accessible name for the popover dialog. */
  label: string;
  open: boolean;
  /** Request an open/close transition; the parent owns the state. */
  onOpenChange: (open: boolean) => void;
  /** Single trigger element; receives aria-expanded / toggle onClick. */
  trigger: ReactElement;
  children: ReactNode;
};

/**
 * Anchored popover base (slice S2-shell):
 * - Esc closes and returns focus to the trigger button.
 * - A click outside the wrap closes without stealing focus.
 * - The trigger carries aria-expanded / aria-haspopup="dialog".
 * - Programmatic close via `onOpenChange(false)` leaves focus to the caller,
 *   so flows like "locate account" can focus the target row instead.
 */
export function Popover({
  label,
  open,
  onOpenChange,
  trigger,
  children,
}: PopoverProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  // fresh callback without re-running the open effect: callers may pass inline
  // arrows, and re-running would replay the entrance tween on every parent
  // render (R5 review: typing in the search field re-ran popoverIn per key)
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;
    // R5: popover scales in from its trigger — once per open transition
    popoverIn(
      wrapRef.current?.querySelector(".popover"),
      wrapRef.current?.querySelector("[data-popover-trigger]"),
    );
    const focusTrigger = () => {
      wrapRef.current
        ?.querySelector<HTMLElement>("[data-popover-trigger]")
        ?.focus();
    };
    const onDocumentPointer = (event: MouseEvent | TouchEvent) => {
      const wrap = wrapRef.current;
      if (
        wrap &&
        event.target instanceof Node &&
        !wrap.contains(event.target)
      ) {
        onOpenChangeRef.current(false);
      }
    };
    const onDocumentKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onOpenChangeRef.current(false);
      focusTrigger();
    };
    document.addEventListener("mousedown", onDocumentPointer);
    document.addEventListener("keydown", onDocumentKey);
    return () => {
      document.removeEventListener("mousedown", onDocumentPointer);
      document.removeEventListener("keydown", onDocumentKey);
    };
  }, [open]);

  if (!isValidElement(trigger)) return null;

  const triggerElement = trigger as ReactElement<Record<string, unknown>>;

  return (
    <div className="popover-wrap" ref={wrapRef}>
      {cloneElement(triggerElement, {
        "aria-expanded": open,
        "aria-haspopup": "dialog",
        "data-popover-trigger": true,
        onClick: () => onOpenChange(!open),
      })}
      {open && (
        <div className="popover" role="dialog" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}
