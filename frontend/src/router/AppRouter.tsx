import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { NotFoundView } from "@/components/feedback/NotFoundView";
import { SkeletonLoader } from "@/components/ui/SkeletonLoader";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { useTenant } from "@/hooks/useTenant";
import LoginView from "@/modules/auth/LoginView";
import { getAllowedModules, getModulePath } from "@/utils/tenant";
import { ModuleOutlet, ModulesEmptyState } from "./ModuleOutlet";
import { RequireAuth, TenantGate } from "./guards";

// Página del QR del profesional: pública, sin negocio en la URL ni sesión (el token es la credencial).
const StaffQrView = lazy(() => import("@/modules/public/StaffQrView"));
const AppointmentLinkView = lazy(() => import("@/modules/public/AppointmentLinkView"));
// Configuración del negocio: no es un módulo del bootstrap; entrada fija del menú, solo admin (decisión del 2026-12-09).
const SettingsView = lazy(() => import("@/modules/settings/SettingsView"));

function SettingsRoute() {
  return (
    <Suspense fallback={<SkeletonLoader variant="table" />}>
      <SettingsView />
    </Suspense>
  );
}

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
        path="/p/:token"
        element={
          <Suspense fallback={null}>
            <StaffQrView />
          </Suspense>
        }
      />
      <Route
        path="/c/:token"
        element={
          <Suspense fallback={null}>
            <AppointmentLinkView />
          </Suspense>
        }
      />
      <Route path="/t/:tenantId" element={<DashboardShell />}>
        <Route index element={<ModuleIndexRedirect />} />
        <Route path="configuracion" element={<SettingsRoute />} />
        <Route path=":moduleSlug" element={<ModuleOutlet />} />
      </Route>
      <Route path="/" element={<DashboardShell />}>
        <Route index element={<ModuleIndexRedirect />} />
        <Route path="configuracion" element={<SettingsRoute />} />
        <Route path=":moduleSlug" element={<ModuleOutlet />} />
      </Route>
      <Route path="*" element={<NotFoundView />} />
    </Routes>
  );
}
