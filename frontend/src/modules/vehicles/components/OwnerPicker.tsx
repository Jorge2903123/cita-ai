import { useEffect, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { useCustomerSearch } from "@/modules/appointments/hooks";
import { formatPhone } from "@/utils/format";
import { useVehicleOwners } from "../hooks";

export interface OwnerPickerProps {
  /** Cliente elegido (o `null`). */
  value: string | null;
  onChange: (customerId: string | null) => void;
  /** Etiqueta singular del cliente ("Propietario"). */
  ownerLabel: string;
  error?: string;
  disabled?: boolean;
}

/**
 * Propietario del vehículo (uno solo). Busca en clientes activos; uno desactivado que ya estaba se conserva
 * y se marca. La API exige que exista y esté activo.
 */
export function OwnerPicker({ value, onChange, ownerLabel, error, disabled }: OwnerPickerProps) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const selected = useVehicleOwners(value ? [value] : []);
  const search = useCustomerSearch(debounced, debounced.length >= 2 && !disabled);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const label = ownerLabel.toLowerCase();
  const current = value ? selected.byId.get(value) : undefined;
  const missing = value ? selected.missing.has(value) : false;

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-zinc-700">{ownerLabel}</p>
      {value ? (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-3 pr-2 text-sm text-zinc-800">
          <span className="min-w-0 flex-1 truncate">
            {current?.name ?? (missing ? `${ownerLabel} no encontrado` : "Cargando…")}
            {current && !current.active ? <span className="ml-1 text-[11px] text-amber-700">(desactivado)</span> : null}
          </span>
          {current ? <span className="text-xs tabular-nums text-zinc-500">{formatPhone(current.phone)}</span> : null}
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(null)}
            className="rounded-full p-1 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={`Quitar ${label}`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <Input
        placeholder={`Buscar ${label} por nombre o teléfono...`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        leadingIcon={<Search className="h-4 w-4" />}
        aria-label={`Buscar ${label}`}
        disabled={disabled}
        error={error}
        hint={error ? undefined : value ? undefined : `Elige al ${label}. Regístralo primero en Clientes si no existe.`}
      />

      {!value && debounced.length >= 2 ? (
        <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-zinc-200">
          {search.isLoading ? (
            <p className="px-3 py-2 text-sm text-zinc-500">Buscando…</p>
          ) : search.isError ? (
            <p className="px-3 py-2 text-sm text-rose-600">No pudimos buscar. Intenta de nuevo.</p>
          ) : (search.data ?? []).length === 0 ? (
            <p className="px-3 py-2 text-sm text-zinc-500">No encontramos clientes activos con “{debounced}”. Regístralo primero en Clientes.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {(search.data ?? []).map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => { onChange(c.id); setQuery(""); setDebounced(""); }}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-zinc-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-zinc-900">{c.name}</span>
                      <span className="block text-xs tabular-nums text-zinc-500">{formatPhone(c.phone)}</span>
                    </span>
                    <Plus className="h-4 w-4 shrink-0 text-zinc-500" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
