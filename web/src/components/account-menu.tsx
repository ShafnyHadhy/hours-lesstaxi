import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { sessionQuery } from "@/features/auth/session";
import { SignOutAction } from "@/features/auth/sign-out";
import { initials } from "@/lib/initials";

export function AccountMenu({ editing }: { editing: boolean }) {
  const { data: account } = useQuery(sessionQuery);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        root.current &&
        !root.current.contains(event.target)
      ) {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!account) return null;
  const role = account.role === "ADMIN" ? "Administrator" : "Employee";

  return (
    <div
      className="account-menu"
      ref={root}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setOpen(false);
      }}
    >
      <button
        className="account-trigger"
        type="button"
        ref={trigger}
        aria-label={`Account: ${account.fullName}, ${role}`}
        aria-expanded={open}
        aria-controls={open ? "account-popover" : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="avatar" aria-hidden="true">
          {initials(account.fullName)}
        </span>
        <span className="account-identity">
          <strong>{account.fullName}</strong>
          <span>{role}</span>
        </span>
      </button>

      <section
        className="account-popover"
        hidden={!open}
        id="account-popover"
        aria-label="Account details"
      >
        <strong className="account-name">{account.fullName}</strong>
        <span className="account-email">{account.email}</span>
        <span className="account-role">{role}</span>
        <div className="account-divider" />
        <SignOutAction editing={editing} />
      </section>
    </div>
  );
}
