import { useEffect, useId, useRef, type ReactNode } from "react";

export function ConfirmationDialog({
  title,
  children,
  onDismiss,
  busy = false,
}: {
  title: string;
  children: (close: () => void) => ReactNode;
  onDismiss: () => void;
  busy?: boolean;
}) {
  const label = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={label}
      className="employee-dialog"
      onClose={onDismiss}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const modal = event.currentTarget;
        const stops = Array.from(
          modal.querySelectorAll<HTMLElement>(
            "button, a[href], input, select, textarea, [tabindex]",
          ),
        ).filter(
          (element) =>
            !element.matches(":disabled") &&
            element.tabIndex >= 0 &&
            element.getClientRects().length > 0,
        );
        const first = stops[0];
        const last = stops.at(-1);
        const active = document.activeElement;
        if (!first || !last) {
          event.preventDefault();
        } else if (
          !stops.some((stop) => stop === active) ||
          active === (event.shiftKey ? first : last)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
    >
      <h2 id={label}>{title}</h2>
      {children(() => dialog.current?.close())}
    </dialog>
  );
}
