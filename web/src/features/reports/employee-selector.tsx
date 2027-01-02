import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { NameSearch, useNameSearch } from "@/features/employees/search";
import { Avatar, EmployeeStatus } from "@/features/employees/identity";
import { listEmployees } from "@/features/employees/api";

export function ReportEmployeeSelector({
  monthControl,
  employeeId,
  select,
  focusSearch,
  cancel,
}: {
  monthControl: ReactNode;
  employeeId: string;
  select: (id: string) => void;
  focusSearch: boolean;
  cancel?: () => void;
}) {
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const directory = useQuery(listEmployees(term, "", page));
  const input = useRef<HTMLInputElement>(null);
  const search = useNameSearch(term, (name) => {
    setTerm(name);
    setPage(1);
  });
  useEffect(() => {
    if (focusSearch) input.current?.focus();
  }, [focusSearch]);
  return (
    <>
      <div className="report-filters">
        <div className="picker-field">
          <NameSearch
            search={search}
            label="Choose an employee"
            inputRef={input}
          />
          {cancel && (
            <Button type="button" variant="ghost" onClick={cancel}>
              Cancel
            </Button>
          )}
        </div>
        {monthControl}
      </div>
      {(search.pending || directory.isPending) && (
        <p role="status">Loading employees…</p>
      )}
      {!search.pending && directory.isError && (
        <>
          <p role="alert" className="auth-error">
            {directory.error.message}
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void directory.refetch()}
          >
            Retry employee search
          </Button>
        </>
      )}
      {!search.pending && directory.isSuccess && (
        <>
          {directory.isFetching && <p role="status">Refreshing employees…</p>}
          {directory.data.employees.length === 0 ? (
            <div className="empty-state" role="status">
              <h3>No matching employees.</h3>
              <p>Try a different name.</p>
              {term && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    search.change("");
                    input.current?.focus();
                  }}
                >
                  Clear search
                </Button>
              )}
            </div>
          ) : (
            <ul className="report-employees" aria-label="Employees">
              {directory.data.employees.map((employee) => (
                <li key={employee.id}>
                  <button
                    type="button"
                    aria-pressed={employee.id === employeeId}
                    onClick={() => select(employee.id)}
                  >
                    <Avatar employee={employee} />
                    <span className="employee-identity">
                      <strong>{employee.fullName}</strong>
                      <small>
                        {employee.employeeCode} · {employee.designation}
                      </small>
                    </span>
                    <EmployeeStatus active={employee.active} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {directory.data.pagination.totalPages > 1 && (
            <nav
              className="directory-pagination"
              aria-label="Employee result pages"
            >
              <Button
                type="button"
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span role="status">
                Page {page} of {directory.data.pagination.totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={
                  page >= Math.min(directory.data.pagination.totalPages, 10_000)
                }
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </>
  );
}
