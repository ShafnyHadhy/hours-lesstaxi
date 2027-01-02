import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet } from "react-router";
import { Button } from "@/components/ui/button";
import { SignOut } from "@/features/auth/screens";
import { listEmployees } from "./api";

export function AdminLayout() {
  return (
    <main className="directory">
      <header className="directory-header">
        <div>
          <Link className="eyebrow directory-brand" to="/employees">
            Hours · LessTaxi
          </Link>
          <nav className="attendance-nav" aria-label="Admin workspace">
            <NavLink to="/employees">Employees</NavLink>
            <NavLink to="/reports">Attendance reports</NavLink>
          </nav>
        </div>
        <SignOut />
      </header>
      <Outlet />
    </main>
  );
}

export function EmployeeList() {
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const employees = useQuery(listEmployees(name, status, page));

  return (
    <section aria-labelledby="employees-title">
      <div className="directory-title">
        <h1 id="employees-title">Employees</h1>
        <Link className="directory-action" to="/employees/new">
          Add employee
        </Link>
      </div>

      <form
        className="directory-filters"
        onSubmit={(event) => {
          event.preventDefault();
          setName(search.trim());
          setPage(1);
        }}
      >
        <label>
          Search by name
          <input
            type="search"
            value={search}
            maxLength={120}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      {employees.isPending && <p role="status">Loading employees…</p>}
      {employees.isError && (
        <div>
          <p role="alert" className="auth-error">
            {employees.error.message}
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void employees.refetch()}
          >
            Retry
          </Button>
        </div>
      )}
      {employees.isSuccess && (
        <>
          {employees.data.employees.length === 0 ? (
            <p role="status">
              {name || status
                ? "No employees match your search."
                : "No employees on this page."}
            </p>
          ) : (
            <ul className="employee-list" aria-label="Employee results">
              {employees.data.employees.map((employee) => (
                <li key={employee.id}>
                  <div>
                    <Link to={employee.id}>{employee.fullName}</Link>
                    <p>
                      {employee.employeeCode} · {employee.designation}
                    </p>
                  </div>
                  <span
                    className="employee-status"
                    data-active={employee.active}
                  >
                    {employee.active ? "Active" : "Inactive"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <nav className="directory-pagination" aria-label="Employee pages">
            <Button
              type="button"
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span role="status">
              {employees.data.pagination.total}{" "}
              {employees.data.pagination.total === 1 ? "employee" : "employees"}
              {employees.data.pagination.totalPages > 0 &&
                ` · Page ${page} of ${employees.data.pagination.totalPages}`}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={page >= employees.data.pagination.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </nav>
        </>
      )}
    </section>
  );
}
