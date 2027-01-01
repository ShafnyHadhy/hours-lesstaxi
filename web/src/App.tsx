import { useQuery } from "@tanstack/react-query";
import { Navigate, Route, Routes } from "react-router";
import { Button } from "@/components/ui/button";
import {
  ChangePassword,
  Dashboard,
  HoursCard,
  Login,
} from "@/features/auth/screens";
import { sessionQuery } from "@/features/auth/session";
import { EmployeeLayout, EmployeeList } from "@/features/employees/directory";
import {
  EmployeeCreate,
  EmployeeEdit,
  EmployeeProfile,
} from "@/features/employees/profile";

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
        <Route path="/employees" element={<EmployeeLayout />}>
          <Route index element={<EmployeeList />} />
          <Route path="new" element={<EmployeeCreate />} />
          <Route path=":id" element={<EmployeeProfile />} />
          <Route path=":id/edit" element={<EmployeeEdit />} />
        </Route>
        <Route path="*" element={<Navigate to="/employees" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/today" element={<Dashboard account={account} />} />
      <Route path="*" element={<Navigate to="/today" replace />} />
    </Routes>
  );
}
