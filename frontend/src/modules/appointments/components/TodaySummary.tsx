import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertCircle, ArrowRight, CalendarDays, CircleDollarSign, Clock3, Users } from "lucide-react";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useBillingSummary } from "@/modules/billing/hooks";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatCurrency, formatDate } from "@/utils/format";
import { weekdayOf } from "@/utils/timezone";
import { useAppointments, useBookingProfessionals } from "../hooks";
import type { Appointment } from "../types";

export interface TodaySummaryProps {
  /** "Hoy" en la zona del negocio. */
  today: string;
  isAdmin: boolean;
  /** Si la agenda ya está en hoy, el botón "Ver en la agenda" no hace falta. */
  showingToday: boolean;
  onGoToday: () => void;
  onOpenDetail: (appointment: Appointment) => void;
}

/** "Ahora" que se mueve solo cada minuto, para que "Siguiente" y "ya pasó su hora" no se queden viejos. */
function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Resumen del día arriba de la agenda. Solo junta datos que ya trae la API (no hay endpoint de resumen):
 * `listarCitas` de hoy, `listarProfesionales` (estado y horario) y, para el admin, las métricas de la caja.
 * El staff solo ve sus propias citas (la API las filtra) y no ve la caja.
 */
export function TodaySummary({ today, isAdmin, showingToday, onGoToday, onOpenDetail }: TodaySummaryProps) {
  const t = useDynamicLabel();
  const now = useNow();
  const appointmentLabel = t("appointment", "Cita");
  const appointmentsLabel = t("appointments", "Citas");
  const range = useMemo(() => ({ from: today, to: today }), [today]);
  const todayQuery = useAppointments(range);
  const professionalsQuery = useBookingProfessionals();
  const billing = useBillingSummary(isAdmin);

  const items = useMemo(() => todayQuery.data ?? [], [todayQuery.data]);

  const stats = useMemo(() => {
    const count = (status: Appointment["status"]) => items.filter((i) => i.status === status).length;
    const open = items.filter((i) => i.status === "pending" || i.status === "confirmed");
    const upcoming = open
      .filter((i) => new Date(i.startsAt).getTime() >= now)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    // Pendientes o confirmadas cuya hora ya pasó y nadie marcó Iniciar ni No asistió.
    const late = open.filter((i) => new Date(i.startsAt).getTime() < now);
    // [SUPUESTO] "Esperado hoy" = precio congelado de las citas que siguen en pie (sin canceladas ni no asistió).
    const expected = items
      .filter((i) => i.status !== "cancelled" && i.status !== "no_show")
      .reduce((sum, i) => sum + (i.priceMxn ?? 0), 0);
    return {
      total: items.filter((i) => i.status !== "cancelled").length,
      pending: count("pending"),
      confirmed: count("confirmed"),
      inProgress: items.filter((i) => i.status === "in_progress"),
      completed: count("completed"),
      cancelled: count("cancelled"),
      noShow: count("no_show"),
      next: upcoming[0] ?? null,
      late,
      expected,
    };
  }, [items, now]);

  const team = useMemo(() => {
    const weekday = weekdayOf(today);
    const list = professionalsQuery.data ?? [];
    const worksToday = (p: (typeof list)[number]) => p.schedule.some((h) => h.weekday === weekday);
    return {
      available: list.filter((p) => p.availability === "available" && worksToday(p)),
      onBreak: list.filter((p) => p.availability === "break"),
      out: list.filter((p) => p.availability === "off" || (p.availability === "available" && !worksToday(p))),
      total: list.length,
    };
  }, [professionalsQuery.data, today]);

  const loadError = todayQuery.isError ? toApiError(todayQuery.error) : null;

  return (
    <section aria-label="Resumen de hoy" className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
          Hoy · <span className="normal-case tracking-normal">{formatDate(today)}</span>
        </p>
        {!showingToday ? (
          <button
            type="button"
            onClick={onGoToday}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tenant-primary)] underline-offset-2 hover:underline"
          >
            Ver en la agenda <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {loadError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-600">
          <span>No pudimos cargar el resumen de hoy. {loadError.message}</span>
          <button type="button" className="shrink-0 font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => void todayQuery.refetch()}>
            Reintentar
          </button>
        </div>
      ) : (
        <div className={cn("grid gap-3 sm:grid-cols-2", isAdmin ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
          <Tile icon={<CalendarDays className="h-4 w-4" />} label={`${appointmentsLabel} de hoy`} loading={todayQuery.isLoading}>
            <p className="text-2xl font-semibold tabular-nums text-zinc-900">{stats.total}</p>
            <p className="mt-1 text-xs text-zinc-500">
              {[
                stats.pending ? `${stats.pending} por confirmar` : null,
                stats.confirmed ? plural(stats.confirmed, "confirmada", "confirmadas") : null,
                stats.inProgress.length ? `${stats.inProgress.length} en curso` : null,
                stats.completed ? plural(stats.completed, "completada", "completadas") : null,
              ].filter(Boolean).join(" · ") || `Sin ${appointmentsLabel.toLowerCase()} hoy.`}
            </p>
            {stats.cancelled || stats.noShow ? (
              <p className="mt-0.5 text-xs text-zinc-400">
                {[
                  stats.cancelled ? plural(stats.cancelled, "cancelada", "canceladas") : null,
                  stats.noShow ? `${stats.noShow} no asistió` : null,
                ].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            {stats.late.length > 0 ? (
              <button
                type="button"
                onClick={() => stats.late[0] && onOpenDetail(stats.late[0])}
                className="mt-2 flex items-start gap-1.5 text-left text-xs font-medium text-amber-800 hover:underline"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {stats.late.length === 1
                  ? `1 ${appointmentLabel.toLowerCase()} ya pasó su hora sin iniciarse. Ábrela para iniciarla o marcar "No asistió".`
                  : `${stats.late.length} ${appointmentsLabel.toLowerCase()} ya pasaron su hora sin iniciarse. Abre la primera.`}
              </button>
            ) : null}
          </Tile>

          <Tile icon={<Clock3 className="h-4 w-4" />} label="Siguiente" loading={todayQuery.isLoading}>
            {stats.next ? (
              <button type="button" onClick={() => stats.next && onOpenDetail(stats.next)} className="block w-full text-left">
                <p className="text-2xl font-semibold tabular-nums text-zinc-900">{stats.next.start}</p>
                <p className="mt-1 truncate text-sm font-medium text-zinc-800">{stats.next.customerName}</p>
                <p className="truncate text-xs text-zinc-500">{stats.next.serviceName} · {stats.next.professionalName}</p>
              </button>
            ) : (
              <>
                <p className="text-2xl font-semibold text-zinc-300">—</p>
                <p className="mt-1 text-xs text-zinc-500">No quedan {appointmentsLabel.toLowerCase()} por atender hoy.</p>
              </>
            )}
            {stats.inProgress.length > 0 ? (
              <p className="mt-2 truncate text-xs text-zinc-500">
                En curso: {stats.inProgress.map((i) => i.customerName).join(", ")}
              </p>
            ) : null}
          </Tile>

          <Tile icon={<Users className="h-4 w-4" />} label="Equipo hoy" loading={professionalsQuery.isLoading}>
            {professionalsQuery.isError ? (
              <p className="text-xs text-zinc-500">
                No pudimos cargar el equipo.{" "}
                <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => void professionalsQuery.refetch()}>Reintentar</button>
              </p>
            ) : (
              <>
                <p className="text-2xl font-semibold tabular-nums text-zinc-900">
                  {team.available.length}
                  <span className="ml-1 text-sm font-normal text-zinc-500">de {team.total} disponibles</span>
                </p>
                {team.onBreak.length > 0 ? (
                  <p className="mt-1 truncate text-xs text-zinc-600">En descanso: {team.onBreak.map((p) => p.name).join(", ")}</p>
                ) : null}
                {team.out.length > 0 ? (
                  <p className="mt-0.5 truncate text-xs text-zinc-500">No trabajan hoy o no disponibles: {team.out.map((p) => p.name).join(", ")}</p>
                ) : null}
                {team.total === 0 ? <p className="mt-1 text-xs text-zinc-500">Aún no hay equipo dado de alta.</p> : null}
              </>
            )}
          </Tile>

          {isAdmin ? (
            <Tile icon={<CircleDollarSign className="h-4 w-4" />} label="Caja de hoy" loading={billing.isLoading}>
              {billing.isError ? (
                <p className="text-xs text-zinc-500">
                  No pudimos cargar la caja.{" "}
                  <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => void billing.refetch()}>Reintentar</button>
                </p>
              ) : (
                <>
                  <p className="text-2xl font-semibold tabular-nums text-zinc-900">{formatCurrency(billing.data?.collectedTodayMxn ?? 0)}</p>
                  <p className="mt-1 text-xs text-zinc-500">cobrado hoy</p>
                  <dl className="mt-2 space-y-0.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-zinc-500">Esperado por {appointmentsLabel.toLowerCase()} de hoy</dt>
                      <dd className="tabular-nums text-zinc-700">{todayQuery.isLoading ? "…" : formatCurrency(stats.expected)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-zinc-500">Pendiente por cobrar (todo)</dt>
                      <dd className="tabular-nums text-zinc-700">{formatCurrency(billing.data?.pendingMxn ?? 0)}</dd>
                    </div>
                  </dl>
                </>
              )}
            </Tile>
          ) : null}
        </div>
      )}
    </section>
  );
}

function Tile({ icon, label, loading, children }: { icon: ReactNode; label: string; loading?: boolean; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-zinc-200/90 bg-white p-4">
      <div className="flex items-center gap-2 text-zinc-500">
        {icon}
        <p className="text-xs font-medium">{label}</p>
      </div>
      <div className="mt-2">
        {loading ? <p className="text-2xl font-semibold text-zinc-300">…</p> : children}
      </div>
    </div>
  );
}
