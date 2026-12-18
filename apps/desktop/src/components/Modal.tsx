import { useEffect, useRef, type ReactNode } from "react";
import { modalIn } from "../motion";

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

type ModalProps = {
  open: boolean;
  /** Accessible name for the dialog (used when no labelledBy heading). */
  label: string;
  /** Id of the visible heading to name the dialog (prototype: aria-labelledby). */
  labelledBy?: string;
  /** Esc / scrim click / explicit close. Focus returns to the trigger. */
  onClose: () => void;
  children: ReactNode;
};

/**
 * Modal dialog (prototype css/app.css "Modal"): frosted scrim + 24px card,
 * role=dialog aria-modal, focus moves in on open and is trapped inside (Tab
 * wraps), Esc closes and focus returns to the element that opened it.
 */
export function Modal({
  open,
  label,
  labelledBy,
  onClose,
  children,
}: ModalProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const card = cardRef.current;
    // R5: scrim fades in, the card scales .94 → 1
    modalIn(card?.parentElement?.querySelector(".modal-scrim"), card);
    const focusables = () =>
      Array.from(card?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
        (element) => !element.hasAttribute("disabled"),
      );
    (focusables()[0] ?? card)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === card)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || active === card)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      returnFocusRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-layer">
      <div
        className="modal-scrim"
        aria-hidden="true"
        onClick={() => onCloseRef.current()}
      />
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        ref={cardRef}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}
