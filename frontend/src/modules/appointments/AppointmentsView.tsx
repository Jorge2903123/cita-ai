import { useMemo, useState } from "react";
import { AlertCircle, CalendarPlus, CheckCircle2, Clock3, List, Search, X } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { minutesToLabel } from "@/utils/forms";
import { addDays, todayInZone } from "@/utils/timezone";
import { CancelPaymentModal } from "@/modules/billing/components/CancelPaymentModal";
import { RegisterPaymentModal } from "@/modules/billing/components/RegisterPaymentModal";
import { useCancelPayment } from "@/modules/billing/hooks";
import type { PaymentRecord } from "@/modules/billing/types";
import { formatCurrency, formatDate } from "@/utils/format";
import { getAvailabilityIssue, toMinutes } from "./availability";
import { AppointmentActions } from "./components/AppointmentActions";
import { AppointmentDetailModal } from "./components/AppointmentDetailModal";
import { CancelAppointmentModal } from "./components/CancelAppointmentModal";
import { NewAppointmentModal } from "./components/NewAppointmentModal";
import { RescheduleModal } from "./components/RescheduleModal";
import { TodaySummary } from "./components/TodaySummary";
import {
  useAppointments,
  useAppointmentsContext,
  useBookingProfessionals,
  useChangeAppointmentStatus,
} from "./hooks";
import {
  ACTIVE_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  type Appointment,
  type AppointmentStatus,
  type CreateAppointmentResult,
} from "./types";

type StatusFilter = "all" | AppointmentStatus;
type ViewMode = "list" | "calendar";
type Notice = { tone: "success" | "warning" | "error"; title: string; details?: string[] };

/** Días que carga la agenda a partir de la fecha elegida (la lista los muestra todos; la agenda, uno). */
const RANGE_DAYS = 7;

const STATUS_TONE: Record<AppointmentStatus, BadgeTone> = {
  pending: "warning",
  confirmed: "info",
  in_progress: "brand",
  completed: "success",
  cancelled: "neutral",
  no_show: "danger",
};
const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "pending", label: "Pendientes" },
  { key: "confirmed", label: "Confirmadas" },
  { key: "in_progress", label: "En curso" },
  { key: "completed", label: "Completadas" },
  { key: "cancelled", label: "Canceladas" },
  { key: "no_show", label: "No asistió" },
];
const SUMMARY: { key: AppointmentStatus; label: string; dot: string }[] = [
  { key: "pending", label: "Pendientes", dot: "bg-amber-400" },
  { key: "confirmed", label: "Confirmadas", dot: "bg-sky-400" },
  { key: "in_progress", label: "En curso", dot: "bg-[var(--tenant-primary)]" },
  { key: "completed", label: "Completadas", dot: "bg-emerald-400" },
  { key: "cancelled", label: "Canceladas", dot: "bg-zinc-300" },
];

function statusAccent(status: AppointmentStatus): string {
  if (status === "confirmed") return "border-l-sky-400";
  if (status === "pending") return "border-l-amber-400";
  if (status === "in_progress") return "border-l-[var(--tenant-primary)]";
  if (status === "completed") return "border-l-emerald-400";
  if (status === "no_show") return "border-l-rose-300";
  return "border-l-zinc-300";
}

function durationMinutes(item: Appointment): number {
  const diff = toMinutes(item.end) - toMinutes(item.start);
  return diff > 0 ? diff : 30;
}

export default function AppointmentsView() {
  const { tenant, role } = useTenant();
  const t = useDynamicLabel();
  const ctx = useAppointmentsContext();
  const today = todayInZone(ctx.timeZone);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("calendar");
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState<string>(today);
  const [toCancel, setToCancel] = useState<Appointment | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  // Detalle: se guarda la cita abierta y se refresca con la lista (si sale del rango, queda la última copia).
  const [detailSnapshot, setDetailSnapshot] = useState<Appointment | null>(null);
  const [toReschedule, setToReschedule] = useState<Appointment | null>(null);
  // Cobros desde el detalle (solo admin).
  const [toCharge, setToCharge] = useState<Appointment | null>(null);
  const [paymentToCancel, setPaymentToCancel] = useState<{ payment: PaymentRecord; appointment: Appointment } | null>(null);
  const cancelPayment = useCancelPayment();

  const range = useMemo(
    () => ({ from: selectedDate, to: addDays(selectedDate, RANGE_DAYS - 1) }),
    [selectedDate],
  );
  const appointmentsQuery = useAppointments(range);
  const professionalsQuery = useBookingProfessionals();
  const changeStatus = useChangeAppointmentStatus();

  const items = useMemo(() => appointmentsQuery.data ?? [], [appointmentsQuery.data]);
  const professionals = useMemo(() => professionalsQuery.data ?? [], [professionalsQuery.data]);
  const detail = detailSnapshot ? items.find((i) => i.id === detailSnapshot.id) ?? detailSnapshot : null;

  const appointmentLabel = t("appointment", "Cita");
  const appointmentsLabel = t("appointments", "Citas");
  const customerLabel = t("customer", "Cliente");
  const serviceLabel = t("service", "Servicio");
  const professionalLabel = t("professional", "Profesional");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesStatus = statusFilter === "all" || item.status === statusFilter;
      const matchesQuery =
        !q ||
        item.customerName.toLowerCase().includes(q) ||
        item.serviceName.toLowerCase().includes(q) ||
        item.professionalName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [items, query, statusFilter]);

  const sorted = useMemo(
    () => [...filtered].sort((a, b) => a.startsAt.localeCompare(b.startsAt) || (a.date + a.start).localeCompare(b.date + b.start)),
    [filtered],
  );
  const counts = useMemo(() => {
    const result: Record<AppointmentStatus, number> = {
      pending: 0, confirmed: 0, in_progress: 0, completed: 0, cancelled: 0, no_show: 0,
    };
    for (const item of items) result[item.status] += 1;
    return result;
  }, [items]);

  const dayItems = useMemo(() => sorted.filter((i) => i.date === selectedDate), [sorted, selectedDate]);
  const nextAppointment = useMemo(() => {
    const now = Date.now();
    return (
      [...items]
        .filter((i) => i.status === "pending" || i.status === "confirmed")
        .filter((i) => new Date(i.startsAt).getTime() >= now)
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0] ?? null
    );
  }, [items]);

  function openModal(date?: string) {
    setModalDate(date ?? selectedDate);
    setModalOpen(true);
  }

  function handleCreated(result: CreateAppointmentResult) {
    setModalOpen(false);
    setSelectedDate(result.appointment.date);
    setStatusFilter("all");
    setNotice(
      result.warnings.length > 0
        ? { tone: "warning", title: `${appointmentLabel} agendada, con avisos:`, details: result.warnings }
        : { tone: "success", title: `${appointmentLabel} agendada para el ${formatDate(result.appointment.date)} a las ${result.appointment.start}.` },
    );
  }

  function handleRescheduled(result: CreateAppointmentResult) {
    setToReschedule(null);
    setDetailSnapshot(result.appointment);
    setSelectedDate(result.appointment.date);
    const title = `${appointmentLabel} movida al ${formatDate(result.appointment.date)} a las ${result.appointment.start}. Si el cliente tenía enlace, genera uno nuevo.`;
    setNotice(
      result.warnings.length > 0
        ? { tone: "warning", title: `${title} Avisos:`, details: result.warnings }
        : { tone: "success", title },
    );
  }

  function handlePaymentRegistered(payment: PaymentRecord) {
    setToCharge(null);
    setNotice({
      tone: "success",
      title: `Cobro de ${formatCurrency(payment.amountMxn)} registrado como ${payment.status === "paid" ? "pagado" : "pendiente"}.`,
    });
  }

  function handleCancelPayment(reason: string) {
    if (!paymentToCancel) return;
    cancelPayment.mutate(
      { id: paymentToCancel.payment.id, reason },
      {
        onSuccess: (updated) => {
          setPaymentToCancel(null);
          setNotice({ tone: "success", title: `Cobro de ${formatCurrency(updated.amountMxn)} anulado. Queda en el historial con su motivo.` });
        },
      },
    );
  }

  function openDetail(appointment: Appointment) {
    setDetailSnapshot(appointment);
  }

  function handleChangeStatus(appointment: Appointment, status: AppointmentStatus) {
    setBusyId(appointment.id);
    setNotice(null);
    changeStatus.mutate(
      { id: appointment.id, status },
      {
        onError: (error) => setNotice({ tone: "error", title: toApiError(error).message }),
        onSettled: () => setBusyId(null),
      },
    );
  }

  function handleCancel(reason: string) {
    if (!toCancel) return;
    const target = toCancel;
    setBusyId(target.id);
    setCancelError(null);
    changeStatus.mutate(
      { id: target.id, status: "cancelled", reason },
      {
        onSuccess: (updated) => {
          setToCancel(null);
          if (detailSnapshot?.id === updated.id) setDetailSnapshot(updated);
          setNotice({ tone: "success", title: `${appointmentLabel} de ${target.customerName} cancelada.` });
        },
        onError: (error) => {
          const apiError = toApiError(error);
          setCancelError(apiError.fields?.motivo ?? apiError.message);
        },
        onSettled: () => setBusyId(null),
      },
    );
  }

  function availabilityBadge(item: Appointment) {
    if (!ACTIVE_STATUSES.includes(item.status) || item.status === "in_progress") return null;
    const professional = professionals.find((p) => p.id === item.professionalId);
    if (!professional) return null;
    const issue = getAvailabilityIssue(professional, item.date, item.start, item.end);
    if (!issue) return null;
    const label =
      professional.availability === "break" ? "En descanso" : professional.availability === "off" ? "No disponible" : "Fuera de horario";
    const cls = professional.availability === "break"
      ? "bg-amber-50 text-amber-700 border-amber-100"
      : "bg-rose-50 text-rose-700 border-rose-100";
    return <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium", cls)}>{label}</span>;
  }

  const loadError = appointmentsQuery.isError ? toApiError(appointmentsQuery.error) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{tenant?.name ?? "Agenda"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{appointmentsLabel}</h1>
          <p className="mt-1 text-sm text-zinc-500">Agenda operativa y seguimiento por {customerLabel.toLowerCase()}.</p>
        </div>
        <Button onClick={() => openModal()} leftIcon={<CalendarPlus className="h-4 w-4" />} className="self-start shadow-sm">
          Agendar {appointmentLabel.toLowerCase()}
        </Button>
      </div>

      {notice ? (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm",
            notice.tone === "success" && "border-emerald-200 bg-emerald-50 text-emerald-800",
            notice.tone === "warning" && "border-amber-200 bg-amber-50 text-amber-800",
            notice.tone === "error" && "border-rose-200 bg-rose-50 text-rose-700",
          )}
        >
          {notice.tone === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <div className="min-w-0 flex-1">
            <p>{notice.title}</p>
            {notice.details ? (
              <ul className="mt-1 list-disc pl-4 text-xs">
                {notice.details.map((d) => <li key={d}>{d}</li>)}
              </ul>
            ) : null}
          </div>
          <button type="button" onClick={() => setNotice(null)} className="rounded p-0.5 opacity-70 hover:opacity-100" aria-label="Cerrar aviso">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <TodaySummary
        today={today}
        isAdmin={role === "admin"}
        showingToday={selectedDate === today}
        onGoToday={() => { setSelectedDate(today); setStatusFilter("all"); setViewMode("calendar"); }}
        onOpenDetail={openDetail}
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-zinc-200/80 bg-white/70 px-4 py-2.5 backdrop-blur-[1px]">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
          Del {formatDate(range.from)} al {formatDate(range.to)}
        </span>
        <div className="hidden h-4 w-px bg-zinc-200/80 sm:block" aria-hidden="true" />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          {SUMMARY.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setStatusFilter(s.key)}
              className={cn("inline-flex items-center gap-2 text-zinc-600 transition-colors hover:text-zinc-900", statusFilter === s.key && "text-zinc-900")}
            >
              <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />
              <span className="text-zinc-500">{s.label}</span>
              <span className="font-semibold tabular-nums text-zinc-800">{counts[s.key]}</span>
            </button>
          ))}
          {statusFilter !== "all" ? (
            <button type="button" onClick={() => setStatusFilter("all")} className="ml-1 text-xs font-medium text-[var(--tenant-primary)] underline-offset-2 hover:underline">
              Ver todas
            </button>
          ) : null}
        </div>
      </div>

      <Card className="overflow-hidden border-zinc-200/90 shadow-none">
        <CardHeader className="gap-3 border-zinc-200/80 bg-white px-4 py-3 sm:px-5">
          <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-center">
            <div className="min-w-0 flex-1">
              <Input
                placeholder={`Buscar ${customerLabel.toLowerCase()}, ${serviceLabel.toLowerCase()} o ${professionalLabel.toLowerCase()}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label={`Buscar ${appointmentsLabel.toLowerCase()}`}
                className="h-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="status-filter">Estado</label>
              <select
                id="status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="h-9 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
              >
                {STATUS_FILTERS.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
              <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("calendar")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all",
                    viewMode === "calendar" ? "bg-zinc-900 text-white shadow-sm" : "text-zinc-600 hover:text-zinc-900",
                  )}
                >
                  <Clock3 className="h-3.5 w-3.5" />Agenda
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all",
                    viewMode === "list" ? "bg-zinc-900 text-white shadow-sm" : "text-zinc-600 hover:text-zinc-900",
                  )}
                >
                  <List className="h-3.5 w-3.5" />Lista
                </button>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5">
          {loadError ? (
            <ErrorState
              title={`No pudimos cargar las ${appointmentsLabel.toLowerCase()}`}
              message={loadError.message}
              onRetry={() => void appointmentsQuery.refetch()}
            />
          ) : viewMode === "calendar" ? (
            <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)]">
              <div className="space-y-3">
                <div className="rounded-xl border border-zinc-200/90 bg-white p-3">
                  <label className="block">
                    <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">Ir a fecha</span>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => { if (e.target.value) setSelectedDate(e.target.value); }}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
                    />
                  </label>
                  <div className="mt-2 flex gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setSelectedDate(addDays(selectedDate, -1))}>Anterior</Button>
                    <Button size="sm" variant="outline" onClick={() => setSelectedDate(today)} disabled={selectedDate === today}>Hoy</Button>
                    <Button size="sm" variant="outline" onClick={() => setSelectedDate(addDays(selectedDate, 1))}>Siguiente</Button>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200/90 bg-[var(--tenant-primary-soft)]/25 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">Próxima {appointmentLabel.toLowerCase()}</p>
                    {nextAppointment ? <span className="h-1.5 w-1.5 rounded-full bg-[var(--tenant-primary)]" /> : null}
                  </div>
                  {nextAppointment ? (
                    <button
                      type="button"
                      onClick={() => { setSelectedDate(nextAppointment.date); setStatusFilter("all"); }}
                      className="mt-2 block w-full rounded-lg text-left transition-colors hover:bg-white/60"
                    >
                      <p className="truncate text-sm font-semibold text-zinc-900">{nextAppointment.customerName}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-zinc-700">
                        {nextAppointment.start} – {nextAppointment.end}
                        <span className="mx-1.5 text-zinc-300">·</span>
                        <span className="tabular-nums text-zinc-500">{formatDate(nextAppointment.date)}</span>
                      </p>
                      <p className="mt-1 truncate text-xs text-zinc-500">{nextAppointment.serviceName}</p>
                    </button>
                  ) : (
                    <p className="mt-2 text-sm text-zinc-500">No hay {appointmentsLabel.toLowerCase()} próximas en estos días.</p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/90 bg-white">
                <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{formatDate(selectedDate)}</p>
                    <p className="text-xs text-zinc-500">
                      <span className="tabular-nums">{dayItems.length}</span> {(dayItems.length === 1 ? appointmentLabel : appointmentsLabel).toLowerCase()}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openModal(selectedDate)} leftIcon={<CalendarPlus className="h-3.5 w-3.5" />} disabled={selectedDate < today}>
                    Agendar aquí
                  </Button>
                </div>
                <div className="space-y-2 p-3">
                  {appointmentsQuery.isLoading ? (
                    <p className="px-4 py-10 text-center text-sm text-zinc-500">Cargando {appointmentsLabel.toLowerCase()}...</p>
                  ) : dayItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/50 px-4 py-10 text-center">
                      <p className="text-sm font-medium text-zinc-700">Sin {appointmentsLabel.toLowerCase()} este día</p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {selectedDate < today
                          ? "Cambia la fecha para ver otros días."
                          : `Cambia la fecha o agenda una nueva ${appointmentLabel.toLowerCase()}.`}
                      </p>
                    </div>
                  ) : (
                    dayItems.map((item) => {
                      const isNext = nextAppointment?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "rounded-lg border border-l-4 border-zinc-200/90 bg-white px-3 py-2.5 transition-all hover:border-zinc-300 hover:bg-zinc-50/40",
                            statusAccent(item.status),
                            isNext && "bg-[var(--tenant-primary-soft)]/10 ring-1 ring-[var(--tenant-primary)]/15",
                          )}
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="text-sm font-semibold tabular-nums text-zinc-900">{item.start} – {item.end}</span>
                                <span className="truncate text-sm font-medium text-zinc-800">{item.customerName}</span>
                                <span className="text-zinc-300">·</span>
                                <span className="truncate text-sm text-zinc-600">{item.serviceName}</span>
                                <Badge tone={STATUS_TONE[item.status]} dot>{APPOINTMENT_STATUS_LABELS[item.status]}</Badge>
                                {isNext ? <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--tenant-primary)]">Próxima</span> : null}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
                                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">
                                  <span className="font-medium text-zinc-500">{professionalLabel}:</span> {item.professionalName}
                                </span>
                                {availabilityBadge(item)}
                                <span className="tabular-nums text-zinc-400">{minutesToLabel(durationMinutes(item))}</span>
                                {item.note ? <span className="truncate text-zinc-400">· {item.note}</span> : null}
                                {item.cancelReason ? <span className="truncate text-zinc-400">· Motivo: {item.cancelReason}</span> : null}
                              </div>
                            </div>
                            <AppointmentActions
                              appointment={item}
                              busy={busyId === item.id}
                              onChangeStatus={handleChangeStatus}
                              onCancel={(a) => { setCancelError(null); setToCancel(a); }}
                              onOpenDetail={openDetail}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-zinc-200/90">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/80 text-left">
                    <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Hora</th>
                    <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{customerLabel}</th>
                    <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{serviceLabel}</th>
                    <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{professionalLabel}</th>
                    <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Estado</th>
                    <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((item) => {
                    const isNext = nextAppointment?.id === item.id;
                    return (
                      <tr key={item.id} className={cn("border-b border-zinc-100 bg-white transition-colors last:border-0 hover:bg-zinc-50/70", isNext && "bg-[var(--tenant-primary-soft)]/10")}>
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium tabular-nums text-zinc-900">{item.start} – {item.end}</p>
                          <p className="mt-0.5 text-xs tabular-nums text-zinc-500">{formatDate(item.date)}</p>
                        </td>
                        <td className="px-4 py-3 align-top font-medium text-zinc-900">{item.customerName}</td>
                        <td className="px-4 py-3 align-top text-zinc-700">
                          <p>{item.serviceName}</p>
                          <p className="mt-0.5 text-[11px] tabular-nums text-zinc-400">{minutesToLabel(durationMinutes(item))}</p>
                        </td>
                        <td className="px-4 py-3 align-top text-zinc-700">{item.professionalName}</td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex items-center gap-2">
                            <Badge tone={STATUS_TONE[item.status]} dot>{APPOINTMENT_STATUS_LABELS[item.status]}</Badge>
                            {isNext ? <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--tenant-primary)]">Próxima</span> : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <AppointmentActions
                            appointment={item}
                            busy={busyId === item.id}
                            onChangeStatus={handleChangeStatus}
                            onCancel={(a) => { setCancelError(null); setToCancel(a); }}
                            onOpenDetail={openDetail}
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {appointmentsQuery.isLoading ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-zinc-500">Cargando {appointmentsLabel.toLowerCase()}...</td></tr>
                  ) : sorted.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-zinc-500">
                        {items.length === 0
                          ? `No hay ${appointmentsLabel.toLowerCase()} del ${formatDate(range.from)} al ${formatDate(range.to)}. Agenda una o cambia la fecha.`
                          : `No hay ${appointmentsLabel.toLowerCase()} para este filtro.`}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <NewAppointmentModal
        open={modalOpen}
        initialDate={modalDate}
        onClose={() => setModalOpen(false)}
        onCreated={handleCreated}
      />

      <AppointmentDetailModal
        appointment={toCancel || toReschedule || toCharge || paymentToCancel ? null : detail}
        statusTone={STATUS_TONE}
        busy={Boolean(detail) && busyId === detail?.id}
        onClose={() => setDetailSnapshot(null)}
        onChangeStatus={handleChangeStatus}
        onCancel={(a) => { setCancelError(null); setToCancel(a); }}
        onReschedule={setToReschedule}
        onRegisterPayment={setToCharge}
        onCancelPayment={(payment, appointment) => { cancelPayment.reset(); setPaymentToCancel({ payment, appointment }); }}
      />

      <RegisterPaymentModal
        open={Boolean(toCharge)}
        appointment={toCharge}
        appointmentLabel={appointmentLabel}
        onClose={() => setToCharge(null)}
        onSaved={handlePaymentRegistered}
      />

      <CancelPaymentModal
        payment={paymentToCancel?.payment ?? null}
        summary={paymentToCancel ? `${paymentToCancel.appointment.serviceName} · ${paymentToCancel.appointment.customerName}` : ""}
        isSaving={cancelPayment.isPending}
        error={cancelPayment.isError ? toApiError(cancelPayment.error).fields?.motivo ?? toApiError(cancelPayment.error).message : null}
        onClose={() => setPaymentToCancel(null)}
        onConfirm={handleCancelPayment}
      />

      <RescheduleModal
        appointment={toReschedule}
        onClose={() => setToReschedule(null)}
        onDone={handleRescheduled}
      />

      <CancelAppointmentModal
        appointment={toCancel}
        appointmentLabel={appointmentLabel}
        isSaving={Boolean(toCancel) && busyId === toCancel?.id}
        error={cancelError}
        onClose={() => setToCancel(null)}
        onConfirm={handleCancel}
      />
    </div>
  );
}
