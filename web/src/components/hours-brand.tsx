import { Link, type To } from "react-router";

export function HoursMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="36"
      height="36"
      viewBox="0 0 36 36"
      aria-hidden="true"
    >
      <path fill="#074b3a" d="M6 2h9L9 34H0zm21 0h9l-6 32h-9z" />
      <path fill="#66aa43" d="m11 14 15-6-2 11-15 7z" />
    </svg>
  );
}

export function HoursWordmark({ className }: { className?: string }) {
  return (
    <span className={className}>
      <HoursMark />
      <span>Hours</span>
    </span>
  );
}

export function HoursHomeLink({ to }: { to: To }) {
  return (
    <Link to={to} className="hours-home" aria-label="Hours home">
      <HoursWordmark className="hours-wordmark" />
    </Link>
  );
}
