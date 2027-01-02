import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { listEmployees } from "@/features/employees/api";

export function ReportEmployeeSelector({
  employeeId,
  select,
}: {
  employeeId: string;
  select: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const directory = useQuery(listEmployees(term, "", page));

  return (
    <section className="attendance-card" aria-labelledby="report-employees">
      <h2 id="report-employees">Choose an employee</h2>
      <form
        className="directory-filters"
        onSubmit={(event) => {
          event.preventDefault();
          setTerm(search.trim());
          setPage(1);
        }}
      >
        <label>
          Search employees by name
          <input
            type="search"
            value={search}
            maxLength={120}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      {directory.isPending && <p role="status">Loading employees…</p>}
      {directory.isError && (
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
      {directory.isSuccess && (
        <>
          {directory.data.employees.length === 0 ? (
            <p role="status">No employees found.</p>
          ) : (
            <ul className="report-employees" aria-label="Employees">
              {directory.data.employees.map((employee) => (
                <li key={employee.id}>
                  <button
                    type="button"
                    aria-pressed={employee.id === employeeId}
                    onClick={() => select(employee.id)}
                  >
                    <strong>{employee.fullName}</strong>
                    <span>
                      {employee.employeeCode} ·{" "}
                      {employee.active ? "Active" : "Inactive"}
                    </span>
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
    </section>
  );
}
