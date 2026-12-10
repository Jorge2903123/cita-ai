import { LogOut, Menu } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { APP_ENV } from "@/config/env";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/hooks/useTenant";
import { ROLE_LABELS } from "@/types/tenant";
import { getInitials } from "@/utils/format";
import { humanize } from "@/utils/tenant";

export interface NavbarProps {
  onMenuClick: () => void;
}

const TENANT_OPTIONS = [
  { id: "barberia-elite", name: "Barbería Elite" },
  { id: "veterinaria-petcare", name: "Veterinaria PetCare" },
  { id: "taller-mecanico", name: "Taller MotorLab" },
] as const;

export function Navbar({ onMenuClick }: NavbarProps) {
  const { tenant, role } = useTenant();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (!tenant) {
    return null;
  }

  const handleLogout = () => {
    logout();
    navigate(`/login?tenant=${encodeURIComponent(tenant.tenant_id)}`, {
      replace: true,
    });
  };

  const handleTenantSwitch = (nextTenantId: string) => {
    if (nextTenantId === tenant.tenant_id) return;
    const roleParam = new URLSearchParams(location.search).get("role");
    const suffix = roleParam ? `?role=${encodeURIComponent(roleParam)}` : "";
    navigate(`/t/${encodeURIComponent(nextTenantId)}/appointments${suffix}`);
  };

  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/90">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-md p-2 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 lg:hidden"
          aria-label="Abrir menú"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold text-zinc-900 sm:text-base">
              {tenant.name}
            </h1>
            {APP_ENV.useMockApi ? (
              <span className="hidden rounded-full bg-[var(--tenant-primary-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--tenant-primary)] sm:inline-flex">
                Demo
              </span>
            ) : null}
          </div>
          <p className="text-xs text-zinc-500">
            {humanize(tenant.business_type)} · {ROLE_LABELS[role]}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Selector de negocios demo: solo con datos simulados. Con la API real, el negocio sale de la URL. */}
          {APP_ENV.useMockApi ? (
            <label className="hidden md:block">
              <span className="sr-only">Cambiar negocio demo</span>
              <select
                value={tenant.tenant_id}
                onChange={(e) => handleTenantSwitch(e.target.value)}
                className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 outline-none transition hover:border-zinc-300 focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--tenant-primary)_15%,white)]"
              >
                {TENANT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="hidden items-center gap-2 sm:flex">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--tenant-primary-soft)] text-[11px] font-semibold text-[var(--tenant-primary)] ring-1 ring-inset ring-[color-mix(in_srgb,var(--tenant-primary)_15%,white)]">
              {getInitials(user?.name ?? tenant.name)}
            </span>
            <div className="min-w-0">
              <p className="max-w-[160px] truncate text-xs font-medium text-zinc-900">
                {user?.name ?? "Invitado"}
              </p>
              <p className="max-w-[160px] truncate text-[11px] text-zinc-500">
                {user?.email ?? "Sin sesión"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
            aria-label="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>
    </header>
  );
}
