// Piezas comunes de las pestañas del expediente.

import type { ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { useId } from "react";
import { AlertTriangle, Lock, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { toZoned } from "@/utils/timezone";

const FIELD = cn(
  "w-full rounded-xl border bg-white px-3 text-sm text-zinc-900 shadow-sm outline-none transition",
  "focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:bg-zinc-50",
);

export function TextArea({ label, error, hint, className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-zinc-700">{label}</label>
      <textarea id={id} aria-invalid={Boolean(error)} className={cn(FIELD, "py-2", error ? "border-rose-300" : "border-zinc-200", className)} {...props} />
      {error ? <p className="mt-1.5 text-xs text-rose-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-zinc-500">{hint}</p> : null}
    </div>
  );
}

export function SelectField({ label, error, hint, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-zinc-700">{label}</label>
      <select id={id} aria-invalid={Boolean(error)} className={cn(FIELD, "h-10", error ? "border-rose-300" : "border-zinc-200")} {...props}>
        {children}
      </select>
      {error ? <p className="mt-1.5 text-xs text-rose-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-zinc-500">{hint}</p> : null}
    </div>
  );
}

/** Instante ISO → "09 dic 2026 · 10:15" en la zona del negocio. */
export function formatInstant(iso: string, timeZone: string | undefined): string {
  const zoned = toZoned(iso, timeZone);
  return `${formatDay(zoned.date)} · ${zoned.time}`;
}

const dayFormatter = new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short", year: "numeric" });

/** Día de calendario `YYYY-MM-DD` → "09 dic 2027" (con año: vacunas y nacimientos están lejos de hoy). */
export function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return dayFormatter.format(new Date(y, m - 1, d)).replace(/\./g, "");
}

/** Aviso de solo lectura para una mascota dada de baja. */
export function InactiveNotice({ petLabel }: { petLabel: string }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      Esta {petLabel.toLowerCase()} está dada de baja: puedes consultar su expediente, pero no agregarle nada. Reactívala para registrar algo nuevo.
    </p>
  );
}

export function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{message}</p>
  ) : null;
}

export function TabLoading() {
  return <p className="py-6 text-center text-sm text-zinc-500">Cargando…</p>;
}

/** Error compacto dentro de una pestaña (el `ErrorState` de página es muy alto para un modal). */
export function TabError({ error, what, onRetry }: { error: unknown; what: string; onRetry: () => void }) {
  const apiError = toApiError(error);
  const forbidden = apiError.status === 403;
  return (
    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-center">
      <AlertTriangle className="mx-auto h-5 w-5 text-rose-600" />
      <p className="mt-2 text-sm font-medium text-rose-800">No pudimos cargar {what}</p>
      <p className="mt-1 text-xs text-rose-700">
        {forbidden ? "No tienes permiso para ver el expediente. Pídeselo al administrador." : apiError.message}
      </p>
      {forbidden ? null : (
        <Button size="sm" variant="outline" className="mt-3" leftIcon={<RefreshCcw className="h-3.5 w-3.5" />} onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}

export function EmptyTab({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-zinc-200 px-4 py-6 text-center text-sm text-zinc-500">{children}</p>;
}
