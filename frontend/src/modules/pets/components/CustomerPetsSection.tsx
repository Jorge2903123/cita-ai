import { ArrowRight, PawPrint } from "lucide-react";
import { Link } from "react-router-dom";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { toApiError } from "@/utils/errors";
import { canAccessModule, getModulePath } from "@/utils/tenant";
import { usePets } from "../hooks";

/**
 * Mascotas de un cliente dentro de su detalle (`GET /mascotas?clienteId=`). Solo si el negocio tiene el módulo
 * y el rol lo ve. El enlace abre la pantalla de mascotas filtrada por ese tutor.
 */
export function CustomerPetsSection({ customerId }: { customerId: string }) {
  const { tenant, role } = useTenant();
  const t = useDynamicLabel();
  const enabled = Boolean(tenant && canAccessModule(tenant, role, "pets"));
  const pets = usePets(customerId, enabled);

  if (!tenant || !enabled) return null;

  const petsLabel = t("items", "Mascotas");
  const href = `${getModulePath(tenant, "pets")}?tutor=${encodeURIComponent(customerId)}`;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{petsLabel}</p>
        <Link to={href} className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tenant-primary)] hover:underline">
          Abrir en {petsLabel} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {pets.isLoading ? (
        <p className="mt-1.5 text-sm text-zinc-500">Cargando…</p>
      ) : pets.isError ? (
        <p className="mt-1.5 text-xs text-rose-600">{toApiError(pets.error).message}</p>
      ) : (pets.data ?? []).length === 0 ? (
        <p className="mt-1.5 text-sm text-zinc-500">Aún no tiene {petsLabel.toLowerCase()} registradas.</p>
      ) : (
        <ul className="mt-1.5 flex flex-wrap gap-2">
          {(pets.data ?? []).map((p) => (
            <li
              key={p.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-sm text-zinc-800"
            >
              <PawPrint className="h-3.5 w-3.5 text-zinc-400" />
              {p.name}
              <span className="text-xs text-zinc-500">· {p.species}</span>
              {!p.active ? <span className="text-[11px] text-zinc-400">(baja)</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
