import {
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  type ReactElement,
  type ReactNode,
} from "react";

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

  useEffect(() => {
    if (!open) return;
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
        onOpenChange(false);
      }
    };
    const onDocumentKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onOpenChange(false);
      focusTrigger();
    };
    document.addEventListener("mousedown", onDocumentPointer);
    document.addEventListener("keydown", onDocumentKey);
    return () => {
      document.removeEventListener("mousedown", onDocumentPointer);
      document.removeEventListener("keydown", onDocumentKey);
    };
  }, [open, onOpenChange]);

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
