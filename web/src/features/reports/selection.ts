export const reportingMonth = /^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/;
export const reportingEmployeeId = /^[a-f0-9]{24}$/i;

export function currentReportingMonth(instant = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(instant);
  const year = parts.find(({ type }) => type === "year")?.value;
  const month = parts.find(({ type }) => type === "month")?.value;
  if (!year || !month) throw new Error("Could not determine the local month.");
  return `${year}-${month}`;
}

export function missingReportEmployee(employeeId: string, status?: number) {
  return (
    (Boolean(employeeId) && !reportingEmployeeId.test(employeeId)) ||
    status === 404
  );
}

export function withReportFilter(
  filters: URLSearchParams,
  key: "employeeId" | "month",
  value: string,
) {
  const next = new URLSearchParams(filters);
  if (value) next.set(key, value);
  else next.delete(key);
  return next;
}

export function resolveReportingMonth(
  requested: string | null,
  current = currentReportingMonth(),
) {
  return requested && reportingMonth.test(requested) ? requested : current;
}
