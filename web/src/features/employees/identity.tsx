import { initials } from "@/lib/initials";
import type { Employee } from "./api";

export function Avatar({
  employee,
  large = false,
}: {
  employee: Pick<Employee, "id" | "fullName">;
  large?: boolean;
}) {
  return (
    <span
      className={large ? "avatar avatar-large" : "avatar"}
      data-tone={parseInt(employee.id.slice(-4), 16) % 5}
      aria-hidden="true"
    >
      {initials(employee.fullName)}
    </span>
  );
}

export function EmployeeStatus({ active }: { active: boolean }) {
  return (
    <span className="employee-status" data-active={active}>
      {active ? "Active" : "Inactive"}
    </span>
  );
}
