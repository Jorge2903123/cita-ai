import { ArrowRight, Car } from "lucide-react";
import { Link } from "react-router-dom";
import { useTenant } from "@/hooks/useTenant";
import { toApiError } from "@/utils/errors";
import { canAccessModule, getModulePath } from "@/utils/tenant";
import { useVehicles } from "../hooks";
import { vehicleTitle } from "../types";

/**
 * Vehículos de un cliente dentro de su detalle (`GET /vehiculos?clienteId=`). Solo si el negocio tiene el módulo
 * y el rol lo ve. El enlace abre la pantalla de vehículos filtrada por ese propietario.
 */
export function CustomerVehiclesSection({ customerId }: { customerId: string }) {
  const { tenant, role } = useTenant();
  const enabled = Boolean(tenant && canAccessModule(tenant, role, "vehicles"));
  const vehicles = useVehicles(customerId, enabled);

  if (!tenant || !enabled) return null;

  const vehiclesLabel = "Vehículos";
  const href = `${getModulePath(tenant, "vehicles")}?cliente=${encodeURIComponent(customerId)}`;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{vehiclesLabel}</p>
        <Link to={href} className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tenant-primary)] hover:underline">
          Abrir en {vehiclesLabel} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {vehicles.isLoading ? (
        <p className="mt-1.5 text-sm text-zinc-500">Cargando…</p>
      ) : vehicles.isError ? (
        <p className="mt-1.5 text-xs text-rose-600">{toApiError(vehicles.error).message}</p>
      ) : (vehicles.data ?? []).length === 0 ? (
        <p className="mt-1.5 text-sm text-zinc-500">Aún no tiene {vehiclesLabel.toLowerCase()} registrados.</p>
      ) : (
        <ul className="mt-1.5 flex flex-wrap gap-2">
          {(vehicles.data ?? []).map((v) => (
            <li
              key={v.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-sm text-zinc-800"
            >
              <Car className="h-3.5 w-3.5 text-zinc-400" />
              {vehicleTitle(v)}
              <span className="text-xs text-zinc-500">· {v.plates}</span>
              {!v.active ? <span className="text-[11px] text-zinc-400">(baja)</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
