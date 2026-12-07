import { Navigate, Route, Routes } from "react-router-dom";
import { NotFoundView } from "@/components/feedback/NotFoundView";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useTenant } from "@/hooks/useTenant";
import PublicAppointmentConfirmView from "@/modules/appointments/PublicAppointmentConfirmView";
import LoginView from "@/modules/auth/LoginView";
import { getAllowedModules, getModulePath } from "@/utils/tenant";
import { ModuleOutlet, ModulesEmptyState } from "./ModuleOutlet";
import { RequireAuth, TenantGate } from "./guards";

function ModuleIndexRedirect() {
  const { tenant, role } = useTenant();

  if (!tenant) {
    return null;
  }

  const allowed = getAllowedModules(tenant, role);
  if (allowed.length === 0) {
    return <ModulesEmptyState />;
  }

  const preferred = role === "staff" && allowed.includes("staff-availability")
    ? "staff-availability"
    : allowed[0];

  if (!preferred) return <ModulesEmptyState />;
  return <Navigate to={getModulePath(tenant, preferred)} replace />;
}

function DashboardShell() {
  return (
    <TenantGate>
      <RequireAuth>
        <DashboardLayout />
      </RequireAuth>
    </TenantGate>
  );
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginView />} />
      <Route
        path="/confirm/:token"
        element={<PublicAppointmentConfirmView />}
      />
      <Route
        path="/t/:tenantId/confirm/:token"
        element={<PublicAppointmentConfirmView />}
      />
      <Route path="/t/:tenantId" element={<DashboardShell />}>
        <Route index element={<ModuleIndexRedirect />} />
        <Route path=":moduleSlug" element={<ModuleOutlet />} />
      </Route>
      <Route path="/" element={<DashboardShell />}>
        <Route index element={<ModuleIndexRedirect />} />
        <Route path=":moduleSlug" element={<ModuleOutlet />} />
      </Route>
      <Route path="*" element={<NotFoundView />} />
    </Routes>
  );
}