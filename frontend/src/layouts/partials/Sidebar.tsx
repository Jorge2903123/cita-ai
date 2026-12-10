import { Building2, Scissors, Settings, Stethoscope, Wrench, X } from "lucide-react";
import { NavLink } from "react-router-dom";
import { APP_ENV } from "@/config/env";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { MODULE_REGISTRY } from "@/router/ModuleRegistry";
import { ROLE_LABELS } from "@/types/tenant";
import { cn } from "@/utils/cn";
import {
  getAllowedModules,
  getTenantBasePath,
  getTenantSlug,
  humanize,
} from "@/utils/tenant";

export interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

function tenantIcon(slug: string) {
  if (slug === "barberia-elite") return Scissors;
  if (slug === "veterinaria-petcare") return Stethoscope;
  if (slug === "taller-mecanico") return Wrench;
  return Building2;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const { tenant, role } = useTenant();
  const label = useDynamicLabel();

  if (!tenant) {
    return null;
  }

  const modules = getAllowedModules(tenant, role);
  const basePath = getTenantBasePath(tenant);
  const BrandIcon = tenantIcon(getTenantSlug(tenant));

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-30 bg-black/20 transition-opacity lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-zinc-200 bg-white transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Navegación principal"
      >
        <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[var(--tenant-primary)] text-sm font-semibold text-white shadow-sm">
              {tenant.logo_url ? (
                <img
                  src={tenant.logo_url}
                  alt={tenant.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <BrandIcon className="h-4.5 w-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-900">
                {tenant.name}
              </p>
              <p className="truncate text-[11px] text-zinc-500">{humanize(tenant.business_type)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <p className="px-2 pb-2 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
            Módulos
          </p>
          <nav className="space-y-1">
            {modules.map((module) => {
              const definition = MODULE_REGISTRY[module];
              const Icon = definition.icon;

              return (
                <NavLink
                  key={module}
                  to={`${basePath}/${module}`}
                  onClick={onClose}
                  className={({ isActive }) =>
                    cn(
                      "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition",
                      isActive
                        ? "bg-[var(--tenant-primary-soft)] font-medium text-[var(--tenant-primary)]"
                        : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          "absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition",
                          isActive ? "bg-[var(--tenant-primary)]" : "bg-transparent",
                        )}
                        aria-hidden="true"
                      />
                      <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-[var(--tenant-primary)]" : "text-zinc-400 group-hover:text-zinc-600")} />
                      <span className="truncate">
                        {label(definition.labelKey, definition.labelFallback ?? humanize(module))}
                      </span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {role === "admin" ? (
          <div className="border-t border-zinc-200 px-3 py-2">
            <NavLink
              to={`${basePath}/configuracion`}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition",
                  isActive
                    ? "bg-[var(--tenant-primary-soft)] font-medium text-[var(--tenant-primary)]"
                    : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Settings className={cn("h-4 w-4 shrink-0", isActive ? "text-[var(--tenant-primary)]" : "text-zinc-400")} />
                  <span>Configuración</span>
                </>
              )}
            </NavLink>
          </div>
        ) : null}

        <div className="border-t border-zinc-200 px-4 py-4">
          <div className="px-1">
            <p className="text-xs text-zinc-500">
              Rol: <span className="font-medium text-zinc-700">{ROLE_LABELS[role]}</span>
            </p>
            <p className="mt-1 text-[11px] text-zinc-400">
              {APP_ENV.appName}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
