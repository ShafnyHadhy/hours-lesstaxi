import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { sessionQuery } from "@/features/auth/session";
import { Avatar, EmployeeStatus } from "./identity";
import { NameSearch, useNameSearch } from "./search";
import { listEmployees } from "./api";
import {
  directoryFilters,
  directoryLocation,
  emptyDirectoryFilters,
  type DirectoryFilters,
} from "./directory-filters";

export function EmployeeList() {
  const { data: account } = useQuery(sessionQuery);
  const owner = account?.id ?? "";
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const filters = directoryFilters(params, state, owner);
  const { search, status, page } = filters;
  const employees = useQuery(listEmployees(search, status, page));
  const pagination = employees.data?.pagination;
  const lastPage = Math.max(1, Math.min(pagination?.totalPages ?? 1, 10_000));
  const origin = directoryLocation(filters, owner);

  useEffect(() => {
    const nextPage = pagination ? Math.min(page, lastPage) : page;
    if (owner && (state?.directory?.owner !== owner || page !== nextPage)) {
      const next = directoryLocation({ search, status, page: nextPage }, owner);
      void navigate(next.to, { replace: true, state: next.state });
    }
  }, [lastPage, navigate, owner, page, pagination, search, state, status]);

  function change(nextFilters: DirectoryFilters) {
    const next = directoryLocation(nextFilters, owner);
    void navigate(next.to, { state: next.state });
  }
  const input = useRef<HTMLInputElement>(null);
  const name = useNameSearch(search, (value) =>
    change({ ...filters, search: value, page: 1 }),
  );
  function clearFilters() {
    change(emptyDirectoryFilters);
    input.current?.focus();
  }
  const loading =
    name.pending || employees.isPending || (pagination && page > lastPage);
  return (
    <section aria-labelledby="employees-title">
      <div className="directory-title">
        <h1 id="employees-title">
          Employees
          {!loading && lastPage > 1 && pagination && (
            <span className="count" aria-hidden="true">
              {pagination.total}
            </span>
          )}
        </h1>
        <Link
          className="directory-action"
          to="/employees/new"
          state={origin.state}
        >
          Add employee
        </Link>
      </div>
      <div className="directory-filters">
        <NameSearch search={name} inputRef={input} />
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => {
            const value = event.target.value;
            if (value === "" || value === "active" || value === "inactive")
              change({ search: name.draft.trim(), status: value, page: 1 });
          }}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>
      {loading && <p role="status">Loading employees…</p>}
      {!loading && employees.isError && (
        <div>
          <p role="alert" className="auth-error">
            {employees.error.message}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void employees.refetch()}
          >
            Retry
          </Button>
        </div>
      )}
      {!loading && employees.isSuccess && (
        <>
          {employees.data.employees.length === 0 ? (
            employees.data.pagination.total === 0 && !search && !status ? (
              <section className="empty-state" role="status">
                <h2>No employees yet.</h2>
                <p>Add an employee to start building your directory.</p>
                <Link
                  className="directory-action"
                  to="/employees/new"
                  state={origin.state}
                >
                  Add employee
                </Link>
              </section>
            ) : (
              <section className="empty-state" role="status">
                <h2>No matching employees.</h2>
                <p>Try a different name or clear the status filter.</p>
                <Button type="button" variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              </section>
            )
          ) : (
            <>
              <div className="employee-table-wrap">
                <table className="employee-table">
                  <thead>
                    <tr>
                      <th scope="col">Employee</th>
                      <th scope="col">Code</th>
                      <th scope="col">Department &amp; role</th>
                      <th scope="col">Status</th>
                      <th scope="col">
                        <span className="sr-only">Profile</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.data.employees.map((employee) => (
                      <tr key={employee.id}>
                        <td>
                          <Link
                            className="employee-table-link"
                            to={employee.id}
                            state={origin.state}
                            aria-label={`View ${employee.fullName}, ${employee.email}`}
                          >
                            <Avatar employee={employee} />
                            <span className="employee-table-identity">
                              <strong>{employee.fullName}</strong>
                              <span>{employee.email}</span>
                            </span>
                          </Link>
                        </td>
                        <td>{employee.employeeCode}</td>
                        <td>
                          {employee.department}
                          <small>{employee.designation}</small>
                        </td>
                        <td>
                          <EmployeeStatus active={employee.active} />
                        </td>
                        <td>
                          <span className="employee-row-affordance">
                            <ChevronRight aria-hidden="true" />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul
                className="employee-mobile-list"
                aria-label="Employee results"
              >
                {employees.data.employees.map((employee) => (
                  <li key={employee.id}>
                    <Link to={employee.id} state={origin.state}>
                      <Avatar employee={employee} />
                      <span className="employee-mobile-identity">
                        <strong>{employee.fullName}</strong>
                        <span>
                          {employee.employeeCode} · {employee.designation}
                        </span>
                      </span>
                      <EmployeeStatus active={employee.active} />
                      <ChevronRight aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="directory-footer">
            <p className="directory-count" role="status">
              {employees.isFetching ? "Refreshing… " : ""}
              {pagination?.total}{" "}
              {pagination?.total === 1 ? "employee" : "employees"}
            </p>
            {lastPage > 1 && (
              <nav className="directory-pagination" aria-label="Employee pages">
                <Button
                  type="button"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => change({ ...filters, page: page - 1 })}
                >
                  Previous
                </Button>
                <span role="status">
                  Page {page} of {lastPage}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={page >= lastPage}
                  onClick={() => change({ ...filters, page: page + 1 })}
                >
                  Next
                </Button>
              </nav>
            )}
          </div>
        </>
      )}
    </section>
  );
}
