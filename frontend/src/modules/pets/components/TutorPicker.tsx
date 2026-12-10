import { useEffect, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { useCustomerSearch } from "@/modules/appointments/hooks";
import { formatPhone } from "@/utils/format";
import { useTutors } from "../hooks";

export interface TutorPickerProps {
  value: string[];
  onChange: (ids: string[]) => void;
  /** Etiqueta del cliente en singular ("Tutor"). */
  tutorLabel: string;
  /** En plural ("Tutores"). */
  tutorsLabel: string;
  error?: string;
  disabled?: boolean;
}

/**
 * Tutores elegidos (al menos uno) y buscador para agregar más. Solo ofrece clientes activos;
 * uno desactivado que ya estaba se conserva (la API lo permite) y se marca.
 */
export function TutorPicker({ value, onChange, tutorLabel, tutorsLabel, error, disabled }: TutorPickerProps) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const tutors = useTutors(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const search = useCustomerSearch(debounced, debounced.length >= 2 && !disabled);
  const options = (search.data ?? []).filter((c) => !value.includes(c.id));
  const label = tutorLabel.toLowerCase();

  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-zinc-700">{tutorsLabel}</p>
      {value.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-2">
          {value.map((id) => {
            const customer = tutors.byId.get(id);
            const missing = tutors.missing.has(id);
            const name = customer?.name ?? (missing ? `${tutorLabel} no encontrado` : "Cargando…");
            return (
              <li key={id} className="flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 py-1 pl-3 pr-1 text-sm text-zinc-800">
                <span className="max-w-[14rem] truncate">{name}</span>
                {customer && !customer.active ? <span className="text-[11px] text-amber-700">(desactivado)</span> : null}
                <button
                  type="button"
                  disabled={disabled || value.length === 1}
                  onClick={() => onChange(value.filter((v) => v !== id))}
                  className="rounded-full p-1 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={`Quitar a ${name}`}
                  title={value.length === 1 ? `Debe tener al menos un ${label}` : `Quitar a ${name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <Input
        placeholder={`Buscar ${label} por nombre o teléfono...`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        leadingIcon={<Search className="h-4 w-4" />}
        aria-label={`Buscar ${label}`}
        disabled={disabled}
        error={error}
        hint={error ? undefined : value.length === 0 ? `Elige al menos un ${label}.` : "Puedes agregar a más de uno (por ejemplo, la familia)."}
      />

      {debounced.length >= 2 ? (
        <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-zinc-200">
          {search.isLoading ? (
            <p className="px-3 py-2 text-sm text-zinc-500">Buscando…</p>
          ) : search.isError ? (
            <p className="px-3 py-2 text-sm text-rose-600">No pudimos buscar. Intenta de nuevo.</p>
          ) : options.length === 0 ? (
            <p className="px-3 py-2 text-sm text-zinc-500">
              No encontramos {tutorsLabel.toLowerCase()} activos con “{debounced}”. Regístralo primero en {tutorsLabel}.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {options.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => { onChange([...value, c.id]); setQuery(""); setDebounced(""); }}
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
