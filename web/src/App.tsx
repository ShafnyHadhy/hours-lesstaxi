import { useQuery } from "@tanstack/react-query";
import { Navigate, Route, Routes } from "react-router";
import { Button } from "@/components/ui/button";
import { WorkspaceLayout } from "@/components/workspace-layout";
import { ChangePassword, HoursCard, Login } from "@/features/auth/screens";
import { sessionQuery } from "@/features/auth/session";
import {
  AttendanceHistory,
  AttendanceToday,
} from "@/features/attendance/screens";
import { EmployeeList } from "@/features/employees/directory";
import { ReportsPage } from "@/features/reports/screen";
import { EmployeeCreate, EmployeeProfile } from "@/features/employees/profile";

export default function App() {
  const session = useQuery(sessionQuery);

  if (session.isPending) {
    return (
      <HoursCard title="Hours">
        <p role="status">Checking your session…</p>
      </HoursCard>
    );
  }
  if (session.isError) {
    return (
      <HoursCard title="Hours">
        <p role="alert">{session.error.message}</p>
        <Button
          type="button"
          disabled={session.isFetching}
          onClick={() => void session.refetch()}
        >
          Retry connection
        </Button>
      </HoursCard>
    );
  }

  const account = session.data;
  if (!account) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  if (account.mustChangePassword) {
    return (
      <Routes>
        <Route path="/change-password" element={<ChangePassword />} />
        <Route path="*" element={<Navigate to="/change-password" replace />} />
      </Routes>
    );
  }
  if (account.role === "ADMIN") {
    return (
      <Routes>
        <Route element={<WorkspaceLayout key={account.id} admin />}>
          <Route path="/employees">
            <Route index element={<EmployeeList />} />
            <Route path="new" element={<EmployeeCreate />} />
            <Route path=":id" element={<EmployeeProfile />} />
            <Route
              path=":id/edit"
              element={<EmployeeProfile key="edit" edit />}
            />
          </Route>
          <Route path="/reports" element={<ReportsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/employees" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<WorkspaceLayout key={account.id} />}>
        <Route path="/today" element={<AttendanceToday />} />
        <Route path="/history" element={<AttendanceHistory />} />
      </Route>
      <Route path="*" element={<Navigate to="/today" replace />} />
    </Routes>
  );
}
