import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { AccountMenu } from "@/components/account-menu";
import { HoursHomeLink } from "@/components/hours-brand";

const adminLinks = [
  { to: "/employees", label: "Employees" },
  { to: "/reports", label: "Attendance reports" },
];

const employeeLinks = [
  { to: "/today", label: "Today" },
  { to: "/history", label: "History" },
];

export function WorkspaceLayout({ admin = false }: { admin?: boolean }) {
  const [dirty, setDirty] = useState(false);
  const links = admin ? adminLinks : employeeLinks;

  return (
    <div className="app-shell">
      <header className="workspace-header">
        <HoursHomeLink to={links[0].to} />
        <nav
          className="workspace-nav"
          aria-label={admin ? "Administration" : "Attendance"}
        >
          {links.map(({ to, label }) => (
            <NavLink
              to={to}
              key={to}
              className={({ isActive }) => (isActive ? "is-active" : undefined)}
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <AccountMenu editing={dirty} />
      </header>
      <main className="workspace-content">
        <Outlet context={setDirty} />
      </main>
    </div>
  );
}
