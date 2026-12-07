import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CalendarPlus, Clock3, List, Search } from "lucide-react";
import {
  createAppointment,
  listAppointments,
  updateAppointmentStatus,
} from "@/api/appointments";
import { listServices } from "@/api/services";
import { loadStaffAvailability } from "@/api/staffAvailability";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SkeletonLoader } from "@/components/ui/SkeletonLoader";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import type { StaffAvailability } from "@/modules/staff/types";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatCurrency, formatDate } from "@/utils/format";
import {
  addMinutesToTime,
  isPastDate,
  minutesToLabel,
  todayLocalIso,
  toUpperText,
} from "@/utils/forms";
import {
  APPOINTMENT_STATUS_LABELS,
  type Appointment,
  type AppointmentStatus,
} from "./types";

type StatusFilter = "all" | AppointmentStatus;
type ViewMode = "list" | "calendar";
type ServiceOption = {
  id: string;
  name: string;
  durationMin: number;
  priceMxn?: number;
};
type AppointmentForm = {
  date: string;
  start: string;
  end: string;
  customerName: string;
  serviceId: string;
  serviceName: string;
  durationMin: number;
  professionalName: string;
  note: string;
};
type FormErrors = {
  date?: string;
  customerName?: string;
  serviceId?: string;
  start?: string;
  end?: string;
};

const STATUS_TONE: Record<AppointmentStatus, BadgeTone> = {
  pending: "warning",
  confirmed: "info",
  completed: "success",
  cancelled: "neutral",
};

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "pending", label: "Pendientes" },
  { key: "confirmed", label: "Confirmadas" },
  { key: "completed", label: "Completadas" },
  { key: "cancelled", label: "Canceladas" },
];

const BARBER_FALLBACK_SERVICES: ServiceOption[] = [
  { id: "fb-1", name: "CORTE CLÁSICO", durationMin: 40, priceMxn: 180 },
  { id: "fb-2", name: "CORTE + BARBA", durationMin: 60, priceMxn: 280 },
  { id: "fb-3", name: "AFEITADO TRADICIONAL", durationMin: 30, priceMxn: 150 },
];

const FALLBACK_SERVICES: Record<string, ServiceOption[]> = {
  "barberia-elite": BARBER_FALLBACK_SERVICES,
  "veterinaria-petcare": [
    { id: "fb-1", name: "CONSULTA GENERAL", durationMin: 30, priceMxn: 450 },
    { id: "fb-2", name: "VACUNACIÓN", durationMin: 20, priceMxn: 380 },
    { id: "fb-3", name: "BAÑO Y ESTÉTICA", durationMin: 60, priceMxn: 320 },
  ],
  "taller-mecanico": [
    { id: "fb-1", name: "CAMBIO DE ACEITE", durationMin: 60, priceMxn: 850 },
    { id: "fb-2", name: "DIAGNÓSTICO ELÉCTRICO", durationMin: 90, priceMxn: 600 },
    { id: "fb-3", name: "ALINEACIÓN Y BALANCEO", durationMin: 60, priceMxn: 650 },
  ],
};

function defaultProfessional(tenantId: string): string {
  if (tenantId === "barberia-elite") return "MARCO DÍAZ";
  if (tenantId === "veterinaria-petcare") return "DRA. SOFÍA RUIZ";
  return "LUIS ANDRADE";
}

function fallbackServiceOptions(tenantId: string): ServiceOption[] {
  return FALLBACK_SERVICES[tenantId] ?? BARBER_FALLBACK_SERVICES;
}

function toServiceOptions(
  items: {
    id: string;
    name: string;
    durationMin: number;
    priceMxn: number;
    active: boolean;
  }[],
  tenantId: string,
): ServiceOption[] {
  const active = items.filter((s) => s.active);
  if (active.length > 0) {
    return active.map((s) => ({
      id: s.id,
      name: toUpperText(s.name),
      durationMin: s.durationMin > 0 ? s.durationMin : 30,
      priceMxn: s.priceMxn,
    }));
  }
  return fallbackServiceOptions(tenantId);
}

function emptyForm(
  tenantId: string,
  options: ServiceOption[],
  date?: string,
): AppointmentForm {
  const first = options[0];
  const start = "09:00";
  const durationMin = first?.durationMin ?? 30;
  return {
    date: date ?? todayLocalIso(),
    start,
    end: addMinutesToTime(start, durationMin),
    customerName: "",
    serviceId: first?.id ?? "",
    serviceName: first?.name ?? "",
    durationMin,
    professionalName: defaultProfessional(tenantId),
    note: "",
  };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function durationMinutes(item: Appointment): number {
  const diff = toMinutes(item.end) - toMinutes(item.start);
  return diff > 0 ? diff : 30;
}

type AvailabilityIssue = { tone: "warn" | "off"; message: string };

function getAvailabilityIssue(
  availability: StaffAvailability | null,
  dateIso: string,
  start: string,
  end: string,
): AvailabilityIssue | null {
  if (!availability) return null;
  if (availability.status === "off") {
    return {
      tone: "off",
      message: "Este especialista está marcado como no disponible.",
    };
  }
  if (availability.status === "break") {
    return {
      tone: "warn",
      message:
        "Este especialista está en descanso (puede requerir confirmación).",
    };
  }
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return null;
  const day = new Date(`${dateIso}T00:00:00`).getDay();
  if (!availability.activeDays.includes(day)) {
    return {
      tone: "warn",
      message:
        "La fecha seleccionada está fuera de los días activos del especialista.",
    };
  }
  if (!start || !end) return null;
  const s = toMinutes(start);
  const e = toMinutes(end);
  const ws = toMinutes(availability.start);
  const we = toMinutes(availability.end);
  if (s < ws || e > we) {
    return {
      tone: "warn",
      message: `Fuera del horario disponible (${availability.start}–${availability.end}).`,
    };
  }
  return null;
}

function statusAccent(status: AppointmentStatus): string {
  if (status === "confirmed") return "border-l-sky-400";
  if (status === "pending") return "border-l-amber-400";
  if (status === "completed") return "border-l-emerald-400";
  return "border-l-zinc-300";
}

export default function AppointmentsView() {
  const { tenant, tenantId } = useTenant();
  const t = useDynamicLabel();
  const effectiveTenantId = tenantId ?? "barberia-elite";
  const hasServicesModule = tenant?.modules.includes("services") ?? false;

  const [items, setItems] = useState<Appointment[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [serviceOptions, setServiceOptions] = useState<ServiceOption[]>(() =>
    fallbackServiceOptions(effectiveTenantId),
  );
  const [form, setForm] = useState<AppointmentForm>(() =>
    emptyForm(effectiveTenantId, fallbackServiceOptions(effectiveTenantId)),
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [viewMode, setViewMode] = useState<ViewMode>("calendar");
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    todayLocalIso(),
  );
  const [staffAvailability, setStaffAvailability] = useState<
    StaffAvailability[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    setActionError(null);
    setErrors({});

    void (async () => {
      try {
        const [nextItems, availability, services] = await Promise.all([
          listAppointments(effectiveTenantId),
          loadStaffAvailability(effectiveTenantId),
          hasServicesModule
            ? listServices(effectiveTenantId)
            : Promise.resolve([]),
        ]);
        if (!active) return;

        const options = hasServicesModule
          ? toServiceOptions(services, effectiveTenantId)
          : fallbackServiceOptions(effectiveTenantId);

        setItems(nextItems);
        setServiceOptions(options);
        setForm(emptyForm(effectiveTenantId, options));
        setStaffAvailability(availability);

        const today = todayLocalIso();
        const preferred =
          nextItems.find((i) => i.date >= today && i.status !== "cancelled")
            ?.date ??
          nextItems[0]?.date ??
          today;
        setSelectedDate(preferred);
      } catch (caught) {
        if (!active) return;
        setLoadError(toApiError(caught).message);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [effectiveTenantId, hasServicesModule, reloadTick]);

  useEffect(() => {
    function refresh() {
      void loadStaffAvailability(effectiveTenantId)
        .then(setStaffAvailability)
        .catch(() => {
          // Ignorar fallo silencioso en refresco secundario por foco
        });
    }
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [effectiveTenantId]);

  const appointmentLabel = t("appointment", "Cita");
  const appointmentsLabel = t("appointments", "Citas");
  const customerLabel = t("customer", "Cliente");
  const serviceLabel = t("service", "Servicio");
  const professionalLabel = t("professional", "Profesional");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;
      const matchesQuery =
        !q ||
        item.customerName.toLowerCase().includes(q) ||
        item.serviceName.toLowerCase().includes(q) ||
        item.professionalName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [items, query, statusFilter]);

  const sorted = useMemo(
    () =>
      [...filtered].sort((a, b) =>
        (a.date + a.start).localeCompare(b.date + b.start),
      ),
    [filtered],
  );

  const counts = useMemo(
    () => ({
      all: items.length,
      pending: items.filter((i) => i.status === "pending").length,
      confirmed: items.filter((i) => i.status === "confirmed").length,
      completed: items.filter((i) => i.status === "completed").length,
      cancelled: items.filter((i) => i.status === "cancelled").length,
    }),
    [items],
  );

  const dayItems = useMemo(
    () => sorted.filter((i) => i.date === selectedDate),
    [sorted, selectedDate],
  );

  const nextAppointment = useMemo(() => {
    const now = new Date();
    const nowIso = todayLocalIso();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const upcoming = [...items]
      .filter((i) => i.status === "pending" || i.status === "confirmed")
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    return (
      upcoming.find(
        (i) =>
          i.date > nowIso ||
          (i.date === nowIso && toMinutes(i.start) >= nowMin),
      ) ??
      upcoming[0] ??
      null
    );
  }, [items]);

  const selectedProfessionalAvailability = useMemo(() => {
    const name = form.professionalName.trim().toLocaleUpperCase("es-MX");
    if (!name) return null;
    return (
      staffAvailability.find(
        (s) => s.name.trim().toLocaleUpperCase("es-MX") === name,
      ) ?? null
    );
  }, [form.professionalName, staffAvailability]);

  const availabilityIssue = useMemo(
    () =>
      getAvailabilityIssue(
        selectedProfessionalAvailability,
        form.date,
        form.start,
        form.end,
      ),
    [selectedProfessionalAvailability, form.date, form.start, form.end],
  );

  const professionalOptions = useMemo(() => {
    return Array.from(
      new Set(
        [
          ...staffAvailability.map((s) => s.name),
          ...items.map((i) => i.professionalName),
          defaultProfessional(effectiveTenantId),
        ]
          .map((n) => n.trim())
          .filter(Boolean),
      ),
    );
  }, [staffAvailability, items, effectiveTenantId]);

  async function setStatus(id: string, status: AppointmentStatus) {
    setActionError(null);
    try {
      const updated = await updateAppointmentStatus(effectiveTenantId, id, {
        status,
      });
      setItems((prev) => prev.map((it) => (it.id === id ? updated : it)));
    } catch (caught) {
      setActionError(toApiError(caught).message);
    }
  }

  function openModal(date?: string) {
    const next = emptyForm(
      effectiveTenantId,
      serviceOptions,
      date ?? selectedDate ?? todayLocalIso(),
    );
    const firstAvailable = staffAvailability.find(
      (s) => s.status === "available",
    );
    setForm(
      firstAvailable
        ? { ...next, professionalName: firstAvailable.name }
        : next,
    );
    setErrors({});
    setActionError(null);
    setModalOpen(true);
  }

  function handleServiceChange(serviceId: string) {
    const option = serviceOptions.find((s) => s.id === serviceId);
    if (!option) {
      setForm((p) => ({
        ...p,
        serviceId: "",
        serviceName: "",
        durationMin: 30,
        end: addMinutesToTime(p.start, 30),
      }));
      return;
    }
    setForm((p) => ({
      ...p,
      serviceId: option.id,
      serviceName: option.name,
      durationMin: option.durationMin,
      end: addMinutesToTime(p.start, option.durationMin),
    }));
  }

  function handleStartChange(start: string) {
    setForm((p) => ({
      ...p,
      start,
      end: addMinutesToTime(start, p.durationMin || 30),
    }));
  }

  function validateForm(next: AppointmentForm): FormErrors {
    const nextErrors: FormErrors = {};
    if (!next.date) nextErrors.date = "La fecha es obligatoria.";
    else if (isPastDate(next.date)) {
      nextErrors.date = "No se permite agendar en una fecha anterior a hoy.";
    }
    if (!next.customerName.trim()) {
      nextErrors.customerName = `El nombre del ${customerLabel.toLowerCase()} es obligatorio.`;
    }
    if (!next.serviceId || !next.serviceName.trim()) {
      nextErrors.serviceId = `Selecciona un ${serviceLabel.toLowerCase()}.`;
    }
    if (!next.start) nextErrors.start = "La hora de inicio es obligatoria.";
    if (!next.end) nextErrors.end = "La hora de término es obligatoria.";
    if (next.start && next.end && next.end <= next.start) {
      nextErrors.end =
        "La hora de término debe ser posterior a la hora de inicio.";
    }
    return nextErrors;
  }

  async function handleCreate() {
    const normalized: AppointmentForm = {
      ...form,
      customerName: toUpperText(form.customerName.trim()),
      professionalName: toUpperText(form.professionalName.trim()),
      note: toUpperText(form.note.trim()),
      serviceName: toUpperText(form.serviceName.trim()),
    };
    const nextErrors = validateForm(normalized);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      const created = await createAppointment(effectiveTenantId, {
        date: normalized.date,
        start: normalized.start,
        end: normalized.end,
        customerName: normalized.customerName,
        serviceName: normalized.serviceName,
        professionalName:
          normalized.professionalName || toUpperText(professionalLabel),
        status: "pending",
        note: normalized.note || undefined,
      });
      setItems((prev) => [created, ...prev]);
      setSelectedDate(normalized.date);
      setModalOpen(false);
      setForm(emptyForm(effectiveTenantId, serviceOptions, normalized.date));
    } catch (caught) {
      setActionError(toApiError(caught).message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
            {tenant?.name ?? "Agenda"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
            {appointmentsLabel}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Agenda operativa y seguimiento por {customerLabel.toLowerCase()}.
          </p>
        </div>
        <Button
          onClick={() => openModal()}
          leftIcon={<CalendarPlus className="h-4 w-4" />}
          className="self-start shadow-sm"
          disabled={isLoading}
        >
          Agendar {appointmentLabel.toLowerCase()}
        </Button>
      </div>

      {actionError && !modalOpen ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-semibold underline"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <SkeletonLoader variant="table" />
      ) : loadError ? (
        <Card className="border-zinc-200/90 shadow-none">
          <ErrorState
            compact
            title={`No pudimos cargar ${appointmentsLabel.toLowerCase()}`}
            message={loadError}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-zinc-200/80 bg-white/70 px-4 py-2.5 backdrop-blur-[1px]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              Resumen
            </span>
            <div
              className="hidden h-4 w-px bg-zinc-200/80 sm:block"
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
              <button
                type="button"
                onClick={() => setStatusFilter("pending")}
                className={cn(
                  "inline-flex items-center gap-2 text-zinc-600 transition-colors hover:text-zinc-900",
                  statusFilter === "pending" && "text-zinc-900",
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <span className="text-zinc-500">Pendientes</span>
                <span className="font-semibold tabular-nums text-zinc-800">
                  {counts.pending}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("confirmed")}
                className={cn(
                  "inline-flex items-center gap-2 text-zinc-600 transition-colors hover:text-zinc-900",
                  statusFilter === "confirmed" && "text-zinc-900",
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                <span className="text-zinc-500">Confirmadas</span>
                <span className="font-semibold tabular-nums text-zinc-800">
                  {counts.confirmed}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("completed")}
                className={cn(
                  "inline-flex items-center gap-2 text-zinc-600 transition-colors hover:text-zinc-900",
                  statusFilter === "completed" && "text-zinc-900",
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="text-zinc-500">Completadas</span>
                <span className="font-semibold tabular-nums text-zinc-800">
                  {counts.completed}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("cancelled")}
                className={cn(
                  "inline-flex items-center gap-2 text-zinc-600 transition-colors hover:text-zinc-900",
                  statusFilter === "cancelled" && "text-zinc-900",
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-300" />
                <span className="text-zinc-500">Canceladas</span>
                <span className="font-semibold tabular-nums text-zinc-800">
                  {counts.cancelled}
                </span>
              </button>
              {statusFilter !== "all" ? (
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className="ml-1 text-xs font-medium text-[var(--tenant-primary)] underline-offset-2 hover:underline"
                >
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
                    placeholder={`Buscar ${customerLabel.toLowerCase()}, servicio o ${professionalLabel.toLowerCase()}...`}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    leadingIcon={<Search className="h-4 w-4" />}
                    aria-label="Buscar citas"
                    className="h-9"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="status-filter">
                    Estado
                  </label>
                  <select
                    id="status-filter"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as StatusFilter)
                    }
                    className="h-9 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
                  >
                    {STATUS_FILTERS.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("calendar")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all",
                        viewMode === "calendar"
                          ? "bg-zinc-900 text-white shadow-sm"
                          : "text-zinc-600 hover:text-zinc-900",
                      )}
                    >
                      <Clock3 className="h-3.5 w-3.5" />
                      Agenda
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("list")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all",
                        viewMode === "list"
                          ? "bg-zinc-900 text-white shadow-sm"
                          : "text-zinc-600 hover:text-zinc-900",
                      )}
                    >
                      <List className="h-3.5 w-3.5" />
                      Lista
                    </button>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5">
              {viewMode === "calendar" ? (
                <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)]">
                  <div className="space-y-3">
                    <div className="rounded-xl border border-zinc-200/90 bg-white p-3">
                      <label className="block">
                        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                          Ir a fecha
                        </span>
                        <input
                          type="date"
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                          className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
                        />
                      </label>
                    </div>

                    <div className="rounded-xl border border-zinc-200/90 bg-[var(--tenant-primary-soft)]/25 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                          Próxima cita
                        </p>
                        {nextAppointment ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--tenant-primary)]" />
                        ) : null}
                      </div>
                      {nextAppointment ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(nextAppointment.date);
                            setStatusFilter("all");
                          }}
                          className="mt-2 block w-full rounded-lg text-left transition-colors hover:bg-white/60"
                        >
                          <p className="truncate text-sm font-semibold text-zinc-900">
                            {nextAppointment.customerName}
                          </p>
                          <p className="mt-0.5 text-xs tabular-nums text-zinc-700">
                            {nextAppointment.start} – {nextAppointment.end}
                            <span className="mx-1.5 text-zinc-300">·</span>
                            <span className="tabular-nums text-zinc-500">
                              {formatDate(nextAppointment.date)}
                            </span>
                          </p>
                          <p className="mt-1 truncate text-xs text-zinc-500">
                            {nextAppointment.serviceName}
                          </p>
                        </button>
                      ) : (
                        <p className="mt-2 text-sm text-zinc-500">
                          No hay citas próximas activas.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-200/90 bg-white">
                    <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-zinc-900">
                          {formatDate(selectedDate)}
                        </p>
                        <p className="text-xs text-zinc-500">
                          <span className="tabular-nums">
                            {dayItems.length}
                          </span>{" "}
                          {dayItems.length === 1 ? "cita" : "citas"}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openModal(selectedDate)}
                        leftIcon={<CalendarPlus className="h-3.5 w-3.5" />}
                      >
                        Agendar aquí
                      </Button>
                    </div>
                    <div className="space-y-2 p-3">
                      {dayItems.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50/50 px-4 py-10 text-center">
                          <p className="text-sm font-medium text-zinc-700">
                            Sin citas para este día
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">
                            Cambia la fecha o agenda una nueva{" "}
                            {appointmentLabel.toLowerCase()}.
                          </p>
                        </div>
                      ) : (
                        dayItems.map((item) => {
                          const isNext = nextAppointment?.id === item.id;
                          return (
                            <div
                              key={item.id}
                              className={cn(
                                "rounded-lg border border-zinc-200/90 border-l-4 bg-white px-3 py-2.5 transition-all hover:border-zinc-300 hover:bg-zinc-50/40",
                                statusAccent(item.status),
                                isNext &&
                                  "bg-[var(--tenant-primary-soft)]/10 ring-1 ring-[var(--tenant-primary)]/15",
                              )}
                            >
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="text-sm font-semibold tabular-nums text-zinc-900">
                                      {item.start} – {item.end}
                                    </span>
                                    <span className="truncate text-sm font-medium text-zinc-800">
                                      {item.customerName}
                                    </span>
                                    <span className="text-zinc-300">·</span>
                                    <span className="truncate text-sm text-zinc-600">
                                      {item.serviceName}
                                    </span>
                                    <Badge
                                      tone={STATUS_TONE[item.status]}
                                      dot
                                    >
                                      {APPOINTMENT_STATUS_LABELS[item.status]}
                                    </Badge>
                                    {isNext ? (
                                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--tenant-primary)]">
                                        Próxima
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">
                                      <span className="font-medium text-zinc-500">
                                        {professionalLabel}:
                                      </span>{" "}
                                      {item.professionalName}
                                    </span>
                                    {(() => {
                                      const name = item.professionalName
                                        .trim()
                                        .toLocaleUpperCase("es-MX");
                                      const av =
                                        staffAvailability.find(
                                          (s) =>
                                            s.name
                                              .trim()
                                              .toLocaleUpperCase("es-MX") ===
                                            name,
                                        ) ?? null;
                                      if (!av) return null;
                                      const issue = getAvailabilityIssue(
                                        av,
                                        item.date,
                                        item.start,
                                        item.end,
                                      );
                                      const label =
                                        av.status === "available" && !issue
                                          ? "Disponible"
                                          : av.status === "break"
                                            ? "Descanso"
                                            : av.status === "off"
                                              ? "No disponible"
                                              : "Fuera de horario";
                                      const cls =
                                        av.status === "available" && !issue
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                                          : av.status === "break"
                                            ? "bg-amber-50 text-amber-700 border-amber-100"
                                            : "bg-rose-50 text-rose-700 border-rose-100";
                                      return (
                                        <span
                                          className={cn(
                                            "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
                                            cls,
                                          )}
                                        >
                                          {label}
                                        </span>
                                      );
                                    })()}
                                    <span className="tabular-nums text-zinc-400">
                                      {minutesToLabel(durationMinutes(item))}
                                    </span>
                                    {item.note ? (
                                      <span className="truncate text-zinc-400">
                                        · {item.note}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                                <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
                                  {item.status === "pending" ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void setStatus(item.id, "confirmed")
                                      }
                                      className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition-all hover:border-zinc-300 hover:bg-zinc-50"
                                    >
                                      Confirmar
                                    </button>
                                  ) : null}
                                  {item.status === "confirmed" ||
                                  item.status === "pending" ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void setStatus(item.id, "completed")
                                      }
                                      className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition-all hover:border-zinc-300 hover:bg-zinc-50"
                                    >
                                      Completar
                                    </button>
                                  ) : null}
                                  {item.status !== "cancelled" &&
                                  item.status !== "completed" ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void setStatus(item.id, "cancelled")
                                      }
                                      className="rounded-md border border-transparent px-2 py-1 text-[11px] font-medium text-zinc-500 transition-all hover:bg-zinc-100 hover:text-zinc-700"
                                    >
                                      Cancelar
                                    </button>
                                  ) : null}
                                </div>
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
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                          Hora
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                          {customerLabel}
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                          {serviceLabel}
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                          {professionalLabel}
                        </th>
                        <th className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                          Estado
                        </th>
                        <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sorted.map((item) => {
                        const isNext = nextAppointment?.id === item.id;
                        return (
                          <tr
                            key={item.id}
                            className={cn(
                              "border-b border-zinc-100 bg-white last:border-0 transition-colors hover:bg-zinc-50/70",
                              isNext && "bg-[var(--tenant-primary-soft)]/10",
                            )}
                          >
                            <td className="px-4 py-3 align-top">
                              <p className="font-medium tabular-nums text-zinc-900">
                                {item.start} – {item.end}
                              </p>
                              <p className="mt-0.5 text-xs tabular-nums text-zinc-500">
                                {formatDate(item.date)}
                              </p>
                            </td>
                            <td className="px-4 py-3 align-top font-medium text-zinc-900">
                              {item.customerName}
                            </td>
                            <td className="px-4 py-3 align-top text-zinc-700">
                              <p>{item.serviceName}</p>
                              <p className="mt-0.5 text-[11px] tabular-nums text-zinc-400">
                                {minutesToLabel(durationMinutes(item))}
                              </p>
                            </td>
                            <td className="px-4 py-3 align-top text-zinc-700">
                              {item.professionalName}
                            </td>
                            <td className="px-4 py-3 align-top">
                              <div className="flex items-center gap-2">
                                <Badge tone={STATUS_TONE[item.status]} dot>
                                  {APPOINTMENT_STATUS_LABELS[item.status]}
                                </Badge>
                                {isNext ? (
                                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--tenant-primary)]">
                                    Próxima
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 align-top">
                              <div className="flex justify-end gap-1.5">
                                {item.status === "pending" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void setStatus(item.id, "confirmed")
                                    }
                                    className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 transition-all hover:border-zinc-300 hover:bg-zinc-50"
                                  >
                                    Confirmar
                                  </button>
                                ) : null}
                                {item.status === "confirmed" ||
                                item.status === "pending" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void setStatus(item.id, "completed")
                                    }
                                    className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 transition-all hover:border-zinc-300 hover:bg-zinc-50"
                                  >
                                    Completar
                                  </button>
                                ) : null}
                                {item.status !== "cancelled" &&
                                item.status !== "completed" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void setStatus(item.id, "cancelled")
                                    }
                                    className="rounded-md border border-transparent px-2 py-1 text-[11px] font-medium text-zinc-500 transition-all hover:bg-zinc-100 hover:text-zinc-700"
                                  >
                                    Cancelar
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {sorted.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-10 text-center text-sm text-zinc-500"
                          >
                            No hay {appointmentsLabel.toLowerCase()} para este
                            filtro.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Nueva ${appointmentLabel.toLowerCase()}`}
        description={`Registra una ${appointmentLabel.toLowerCase()}. La hora de término se calcula automáticamente según la duración del ${serviceLabel.toLowerCase()}.`}
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button onClick={() => void handleCreate()} isLoading={isSubmitting}>
              Guardar
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {actionError ? (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 sm:col-span-2"
            >
              {actionError}
            </p>
          ) : null}
          <Input
            label="Fecha"
            type="date"
            min={todayLocalIso()}
            value={form.date}
            onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
            error={errors.date}
          />
          <Input
            label={customerLabel}
            value={form.customerName}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                customerName: toUpperText(e.target.value),
              }))
            }
            placeholder={`NOMBRE DEL ${customerLabel.toUpperCase()}`}
            error={errors.customerName}
          />
          <div className="sm:col-span-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                {serviceLabel}
              </span>
              <select
                value={form.serviceId}
                onChange={(e) => handleServiceChange(e.target.value)}
                className={cn(
                  "h-10 w-full rounded-xl border bg-white px-3 text-sm text-zinc-900 shadow-sm outline-none transition",
                  "focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]",
                  errors.serviceId ? "border-rose-300" : "border-zinc-200",
                )}
                aria-invalid={Boolean(errors.serviceId)}
              >
                <option value="">
                  SELECCIONA UN {serviceLabel.toUpperCase()}
                </option>
                {serviceOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} · {minutesToLabel(option.durationMin)}
                    {typeof option.priceMxn === "number"
                      ? ` · ${formatCurrency(option.priceMxn)}`
                      : ""}
                  </option>
                ))}
              </select>
              {errors.serviceId ? (
                <p className="mt-1.5 text-xs text-rose-600">
                  {errors.serviceId}
                </p>
              ) : null}
            </label>
          </div>
          <Input
            label="Hora inicio"
            type="time"
            value={form.start}
            onChange={(e) => handleStartChange(e.target.value)}
            error={errors.start}
          />
          <Input
            label="Hora término (estimada)"
            type="time"
            value={form.end}
            onChange={(e) => setForm((p) => ({ ...p, end: e.target.value }))}
            error={errors.end}
            hint={`Duración aplicada: ${minutesToLabel(form.durationMin || 30)}.`}
          />
          <div>
            <Input
              label={professionalLabel}
              value={form.professionalName}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  professionalName: toUpperText(e.target.value),
                }))
              }
              placeholder={`NOMBRE DEL ${professionalLabel.toUpperCase()}`}
              list="professionals-availability-list"
            />
            <datalist id="professionals-availability-list">
              {professionalOptions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            {selectedProfessionalAvailability ? (
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Disponibilidad:{" "}
                <span
                  className={cn(
                    "font-medium",
                    selectedProfessionalAvailability.status === "available"
                      ? "text-emerald-700"
                      : selectedProfessionalAvailability.status === "break"
                        ? "text-amber-700"
                        : "text-zinc-700",
                  )}
                >
                  {selectedProfessionalAvailability.status === "available"
                    ? "DISPONIBLE"
                    : selectedProfessionalAvailability.status === "break"
                      ? "DESCANSANDO"
                      : "NO DISPONIBLE"}
                </span>
                <span className="mx-1.5 text-zinc-300">·</span>
                <span className="tabular-nums">
                  {selectedProfessionalAvailability.start}–
                  {selectedProfessionalAvailability.end}
                </span>
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-zinc-400">
                Sin registro de disponibilidad para este nombre.
              </p>
            )}
          </div>
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
              Resumen de horario
            </p>
            <p className="mt-1 text-sm text-zinc-800">
              <span className="tabular-nums font-semibold">
                {form.start || "--:--"}
              </span>
              <span className="mx-2 text-zinc-400">→</span>
              <span className="tabular-nums font-semibold">
                {form.end || "--:--"}
              </span>
              <span className="ml-2 text-zinc-500">
                ({minutesToLabel(form.durationMin || 30)})
              </span>
            </p>
            {availabilityIssue ? (
              <div
                className={cn(
                  "mt-2 flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px]",
                  availabilityIssue.tone === "off"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-amber-200 bg-amber-50 text-amber-800",
                )}
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {availabilityIssue.message} Puedes ajustar el horario o
                  elegir otro {professionalLabel.toLowerCase()}.
                </span>
              </div>
            ) : selectedProfessionalAvailability ? (
              <p className="mt-2 text-[11px] text-emerald-700">
                Horario dentro de la disponibilidad registrada.
              </p>
            ) : null}
          </div>
          <div className="sm:col-span-2">
            <Input
              label="Nota (opcional)"
              value={form.note}
              onChange={(e) =>
                setForm((p) => ({ ...p, note: toUpperText(e.target.value) }))
              }
              placeholder="DETALLE ÚTIL PARA LA ATENCIÓN"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}