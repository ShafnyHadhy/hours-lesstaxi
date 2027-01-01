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
  const home = account.role === "ADMIN" ? "/employees" : "/today";

  return (
    <Routes>
      <Route path={home} element={<Dashboard account={account} />} />
      <Route path="*" element={<Navigate to={home} replace />} />
    </Routes>
  );
}
