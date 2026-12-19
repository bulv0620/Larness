import { Navigate, Route, Routes } from "react-router";
import { HomeRoute } from "@/features/auth/HomeRoute";
import { useUnauthorizedRedirect } from "@/features/auth/useAuth";
import { USE_MOCKS } from "@/lib/env";
import { AppShell } from "./AppShell";

function MockRoutes() {
  return (
    <Routes>
      <Route path="/" element={<AppShell />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function AuthRoutes() {
  useUnauthorizedRedirect();

  return (
    <Routes>
      <Route path="/" element={<HomeRoute />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/pair" element={<Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return USE_MOCKS ? <MockRoutes /> : <AuthRoutes />;
}
