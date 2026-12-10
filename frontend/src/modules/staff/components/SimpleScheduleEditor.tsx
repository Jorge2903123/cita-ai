import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { WorkingHours } from "@/modules/appointments/types";
import { cn } from "@/utils/cn";
import type { ApiError } from "@/utils/errors";
import { DEFAULT_SIMPLE_SCHEDULE, fromSimpleSchedule, toSimpleSchedule, type SimpleSchedule } from "../types";

/** Lunes primero; `day` sigue `Date.getDay` (0 = domingo). */
export const WEEK_DAYS: { day: number; short: string }[] = [
  { day: 1, short: "LUN" },
  { day: 2, short: "MAR" },
  { day: 3, short: "MIÉ" },
  { day: 4, short: "JUE" },
  { day: 5, short: "VIE" },
  { day: 6, short: "SÁB" },
  { day: 0, short: "DOM" },
];

const INPUT = "h-10 w-full rounded-xl border bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:bg-zinc-50 disabled:text-zinc-500";

/** Horario guardado, día por día (sirve también para horarios con varias franjas). */
export function ScheduleSummary({ schedule }: { schedule: WorkingHours[] }) {
  if (schedule.length === 0) {
    return <p className="text-sm text-zinc-500">Sin horario: no se le pueden agendar citas en horario.</p>;
  }
  return (
    <ul className="grid gap-1 text-sm sm:grid-cols-2">
      {WEEK_DAYS.map(({ day, short }) => {
        const slots = schedule.filter((s) => s.weekday === day).sort((a, b) => a.start.localeCompare(b.start));
        return (
          <li key={day} className="flex items-center gap-3 rounded-lg px-2 py-1 odd:bg-zinc-50/70">
            <span className="w-9 text-[11px] font-semibold text-zinc-500">{short}</span>
            <span className={cn("tabular-nums", slots.length ? "text-zinc-800" : "text-zinc-400")}>
              {slots.length ? slots.map((s) => `${s.start}–${s.end}`).join(", ") : "Descansa"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

type FieldErrors = { start?: string; end?: string; days?: string };

/** Errores del backend por posición (`0.fin`, `2.inicio`): en el horario simple todas las franjas son iguales. */
function fieldErrorsFrom(error: ApiError | null): { fields: FieldErrors; general: string | null } {
  if (!error) return { fields: {}, general: null };
  const fields: FieldErrors = {};
  for (const [key, message] of Object.entries(error.fields ?? {})) {
    if (key.endsWith(".fin") && !fields.end) fields.end = message;
    else if (key.endsWith(".inicio") && !fields.start) fields.start = message;
  }
  return Object.keys(fields).length ? { fields, general: null } : { fields, general: error.message };
}

export interface SimpleScheduleEditorProps {
  schedule: WorkingHours[];
  /** Cambia al elegir a otro profesional: descarta lo no guardado. */
  resetKey: string;
  onSave: (schedule: WorkingHours[]) => void;
  isSaving: boolean;
  error: ApiError | null;
}

/**
 * Horario simple (decisión del 2026-12-09): una entrada y una salida para los días marcados.
 * Si el horario guardado tiene horas distintas por día o varias franjas, se muestra y se avisa antes de reemplazarlo.
 */
export function SimpleScheduleEditor({ schedule, resetKey, onSave, isSaving, error }: SimpleScheduleEditorProps) {
  const saved = useMemo(() => toSimpleSchedule(schedule), [schedule]);
  const isComplex = saved === null;
  const [draft, setDraft] = useState<SimpleSchedule>(saved ?? DEFAULT_SIMPLE_SCHEDULE);
  const [editingComplex, setEditingComplex] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    setDraft(saved ?? DEFAULT_SIMPLE_SCHEDULE);
    setEditingComplex(false);
    setErrors({});
    // Al cambiar de profesional o cuando llega el horario guardado.
  }, [resetKey, schedule]);

  const apiErrors = fieldErrorsFrom(error);
  const shown: FieldErrors = { ...apiErrors.fields, ...errors };

  const dirty = isComplex
    ? editingComplex
    : draft.start !== saved.start || draft.end !== saved.end || draft.days.join() !== saved.days.join();

  function toggleDay(day: number) {
    setDraft((prev) => ({
      ...prev,
      days: prev.days.includes(day) ? prev.days.filter((d) => d !== day) : [...prev.days, day].sort((a, b) => a - b),
    }));
    setErrors((prev) => ({ ...prev, days: undefined }));
  }

  function submit() {
    const next: FieldErrors = {};
    if (!draft.start) next.start = "Escribe la hora de entrada.";
    if (!draft.end) next.end = "Escribe la hora de salida.";
    if (draft.start && draft.end && draft.end <= draft.start) next.end = "La salida debe ser después de la entrada.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    onSave(fromSimpleSchedule(draft));
  }

  if (isComplex && !editingComplex) {
    return (
      <div className="space-y-3">
        <ScheduleSummary schedule={schedule} />
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Este horario tiene horas distintas por día o varias franjas. Aquí solo se edita un horario igual para todos los días: si lo cambias, se reemplaza completo.
          </p>
          <Button variant="outline" size="sm" onClick={() => setEditingComplex(true)} className="shrink-0">
            Reemplazar horario
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-zinc-700">Hora de entrada</span>
          <input
            type="time"
            value={draft.start}
            onChange={(e) => { setDraft((p) => ({ ...p, start: e.target.value })); setErrors((p) => ({ ...p, start: undefined })); }}
            className={cn(INPUT, shown.start ? "border-rose-300" : "border-zinc-200")}
            aria-invalid={Boolean(shown.start)}
          />
          {shown.start ? <span className="mt-1 block text-xs text-rose-600">{shown.start}</span> : null}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-zinc-700">Hora de salida</span>
          <input
            type="time"
            value={draft.end}
            onChange={(e) => { setDraft((p) => ({ ...p, end: e.target.value })); setErrors((p) => ({ ...p, end: undefined })); }}
            className={cn(INPUT, shown.end ? "border-rose-300" : "border-zinc-200")}
            aria-invalid={Boolean(shown.end)}
          />
          {shown.end ? <span className="mt-1 block text-xs text-rose-600">{shown.end}</span> : null}
        </label>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-zinc-700">Días que trabaja</p>
        <div className="flex flex-wrap gap-2">
          {WEEK_DAYS.map(({ day, short }) => {
            const active = draft.days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                onClick={() => toggleDay(day)}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all",
                  active
                    ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)]"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50",
                )}
              >
                {short}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          {draft.days.length === 0
            ? "Sin días marcados no se le podrán agendar citas en horario."
            : "Las citas fuera de este horario se pueden agendar, pero se avisa."}
        </p>
      </div>

      {apiErrors.general ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{apiErrors.general}</p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {dirty ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={isSaving}
            onClick={() => { setDraft(saved ?? DEFAULT_SIMPLE_SCHEDULE); setEditingComplex(false); setErrors({}); }}
          >
            Descartar
          </Button>
        ) : null}
        <Button size="sm" onClick={submit} isLoading={isSaving} disabled={!dirty}>
          Guardar horario
        </Button>
      </div>
    </div>
  );
}
