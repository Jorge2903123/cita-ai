import { useMemo, useState, type FormEvent } from "react";
import {
  Calendar,
  CalendarDays,
  Car,
  Check,
  Clock,
  List,
  PawPrint,
  Plus,
  Scissors,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/hooks/useAuth";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import type { BusinessType, TenantConfig, UserRole } from "@/types/tenant";
import { cn } from "@/utils/cn";

type AppointmentStatus = "pending" | "confirmed" | "completed" | "cancelled";
type ViewMode = "day" | "week";
type WeekDayKey = "lun" | "mar" | "mie" | "jue" | "vie" | "sab";
type TenantMockKey = "barberia-elite" | "veterinaria-petcare" | "taller-mecanico";

interface AppointmentItem {
  id: string;
  day: WeekDayKey;
  time: string;
  durationMinutes: number;
  customerName: string;
  itemDetail: string;
  serviceName: string;
  professionalName: string;
  status: AppointmentStatus;
  notes?: string;
}

interface DayOption {
  key: WeekDayKey;
  shortLabel: string;
  fullLabel: string;
  dateNumber: string;
}

interface TenantPresetCatalog {
  services: string[];
  professionals: string[];
  itemPlaceholder: string;
  customerPlaceholder: string;
}

const WEEK_DAYS: readonly DayOption[] = [
  { key: "lun", shortLabel: "Lun", fullLabel: "Lunes (Hoy)", dateNumber: "07" },
  { key: "mar", shortLabel: "Mar", fullLabel: "Martes", dateNumber: "08" },
  { key: "mie", shortLabel: "Mié", fullLabel: "Miércoles", dateNumber: "09" },
  { key: "jue", shortLabel: "Jue", fullLabel: "Jueves", dateNumber: "10" },
  { key: "vie", shortLabel: "Vie", fullLabel: "Viernes", dateNumber: "11" },
  { key: "sab", shortLabel: "Sáb", fullLabel: "Sábado", dateNumber: "12" },
] as const;

const STATUS_META: Record<
  AppointmentStatus,
  { label: string; tone: BadgeTone; pillClass: string }
> = {
  pending: {
    label: "Pendiente",
    tone: "warning",
    pillClass: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  confirmed: {
    label: "Confirmada",
    tone: "info",
    pillClass: "bg-sky-50 text-sky-800 ring-sky-200",
  },
  completed: {
    label: "Completada",
    tone: "success",
    pillClass: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  },
  cancelled: {
    label: "Cancelada",
    tone: "danger",
    pillClass: "bg-rose-50 text-rose-800 ring-rose-200",
  },
};

const TENANT_CATALOGS: Record<TenantMockKey, TenantPresetCatalog> = {
  "barberia-elite": {
    services: [
      "Corte + Barba Premium",
      "Fade Clásico",
      "Ritual de Barba con Toalla Caliente",
      "Corte Caballero + Ceja",
    ],
    professionals: ["Diego Morales", "Andrés Silva", "Fernando Ríos"],
    itemPlaceholder: "Ej. Fade clásico con navaja",
    customerPlaceholder: "Ej. Mateo Hernández",
  },
  "veterinaria-petcare": {
    services: [
      "Consulta General + Vacuna",
      "Desparasitación y Revisión",
      "Baño Medicado y Estética",
      "Ultrasonido Preventivo",
    ],
    professionals: ["Dra. Valeria Mendoza", "Dr. Javier Ríos", "Dra. Camila Soto"],
    itemPlaceholder: "Ej. Toby - Perro Pug (3 años)",
    customerPlaceholder: "Ej. Sofía Ramírez",
  },
  "taller-mecanico": {
    services: [
      "Afinación Mayor + Cambio de Aceite",
      "Diagnóstico de Frenos ABS",
      "Alineación y Balanceo",
      "Escaneo Electrónico General",
    ],
    professionals: [
      "Ing. Héctor Domínguez",
      "Mtro. Raúl Salazar",
      "Téc. Arturo Méndez",
    ],
    itemPlaceholder: "Ej. Nissan Versa - ABC-123",
    customerPlaceholder: "Ej. Roberto Navarro",
  },
};

const INITIAL_MOCK_APPOINTMENTS: Record<TenantMockKey, AppointmentItem[]> = {
  "barberia-elite": [
    {
      id: "barb-1",
      day: "lun",
      time: "09:30",
      durationMinutes: 45,
      customerName: "Mateo Hernández",
      itemDetail: "Fade clásico + perfilado",
      serviceName: "Corte + Barba Premium",
      professionalName: "Diego Morales",
      status: "completed",
      notes: "Cliente frecuente, prefiere acabado natural.",
    },
    {
      id: "barb-2",
      day: "lun",
      time: "11:00",
      durationMinutes: 30,
      customerName: "Sebastián Cruz",
      itemDetail: "Crop texturizado",
      serviceName: "Fade Clásico",
      professionalName: "Andrés Silva",
      status: "confirmed",
    },
    {
      id: "barb-3",
      day: "lun",
      time: "13:00",
      durationMinutes: 40,
      customerName: "Luis Fernando Ortiz",
      itemDetail: "Barba completa y vapor",
      serviceName: "Ritual de Barba con Toalla Caliente",
      professionalName: "Diego Morales",
      status: "pending",
    },
    {
      id: "barb-4",
      day: "lun",
      time: "16:30",
      durationMinutes: 30,
      customerName: "Emiliano Paredes",
      itemDetail: "Taper fade medio",
      serviceName: "Corte Caballero + Ceja",
      professionalName: "Fernando Ríos",
      status: "cancelled",
    },
    {
      id: "barb-5",
      day: "mar",
      time: "10:30",
      durationMinutes: 45,
      customerName: "Gabriel Vázquez",
      itemDetail: "Mullet moderno",
      serviceName: "Corte + Barba Premium",
      professionalName: "Diego Morales",
      status: "confirmed",
    },
    {
      id: "barb-6",
      day: "mie",
      time: "12:00",
      durationMinutes: 30,
      customerName: "Rodrigo Luna",
      itemDetail: "Corte ejecutivo",
      serviceName: "Fade Clásico",
      professionalName: "Andrés Silva",
      status: "pending",
    },
    {
      id: "barb-7",
      day: "vie",
      time: "17:00",
      durationMinutes: 45,
      customerName: "Daniel Navarro",
      itemDetail: "Low fade + barba",
      serviceName: "Corte + Barba Premium",
      professionalName: "Fernando Ríos",
      status: "confirmed",
    },
  ],
  "veterinaria-petcare": [
    {
      id: "vet-1",
      day: "lun",
      time: "09:00",
      durationMinutes: 40,
      customerName: "Sofía Ramírez",
      itemDetail: "Toby - Perro Pug",
      serviceName: "Consulta General + Vacuna",
      professionalName: "Dra. Valeria Mendoza",
      status: "confirmed",
      notes: "Refuerzo anual séxtuple.",
    },
    {
      id: "vet-2",
      day: "lun",
      time: "11:15",
      durationMinutes: 30,
      customerName: "Alejandro Vega",
      itemDetail: "Luna - Gato Siamés",
      serviceName: "Desparasitación y Revisión",
      professionalName: "Dr. Javier Ríos",
      status: "pending",
    },
    {
      id: "vet-3",
      day: "lun",
      time: "14:00",
      durationMinutes: 60,
      customerName: "Mariana Castro",
      itemDetail: "Max - Golden Retriever",
      serviceName: "Baño Medicado y Estética",
      professionalName: "Dra. Camila Soto",
      status: "completed",
    },
    {
      id: "vet-4",
      day: "mar",
      time: "10:00",
      durationMinutes: 45,
      customerName: "Jorge Luis Soto",
      itemDetail: "Kira - Husky Siberiano",
      serviceName: "Ultrasonido Preventivo",
      professionalName: "Dra. Valeria Mendoza",
      status: "confirmed",
    },
    {
      id: "vet-5",
      day: "jue",
      time: "12:30",
      durationMinutes: 30,
      customerName: "Paola Guerrero",
      itemDetail: "Milo - Bulldog Francés",
      serviceName: "Consulta General + Vacuna",
      professionalName: "Dr. Javier Ríos",
      status: "pending",
    },
    {
      id: "vet-6",
      day: "sab",
      time: "10:30",
      durationMinutes: 50,
      customerName: " Fernanda León",
      itemDetail: "Nala - Cocker Spaniel",
      serviceName: "Baño Medicado y Estética",
      professionalName: "Dra. Camila Soto",
      status: "confirmed",
    },
  ],
  "taller-mecanico": [
    {
      id: "tall-1",
      day: "lun",
      time: "08:30",
      durationMinutes: 90,
      customerName: "Roberto Navarro",
      itemDetail: "Nissan Versa - ABC-123",
      serviceName: "Afinación Mayor + Cambio de Aceite",
      professionalName: "Ing. Héctor Domínguez",
      status: "confirmed",
      notes: "Aceite sintético 5W-30 solicitado.",
    },
    {
      id: "tall-2",
      day: "lun",
      time: "11:00",
      durationMinutes: 60,
      customerName: "Patricia Jiménez",
      itemDetail: "Volkswagen Jetta - XYZ-987",
      serviceName: "Diagnóstico de Frenos ABS",
      professionalName: "Mtro. Raúl Salazar",
      status: "pending",
    },
    {
      id: "tall-3",
      day: "lun",
      time: "14:30",
      durationMinutes: 45,
      customerName: "Carlos Mendoza",
      itemDetail: "Chevrolet Aveo - MNO-456",
      serviceName: "Alineación y Balanceo",
      professionalName: "Téc. Arturo Méndez",
      status: "cancelled",
    },
    {
      id: "tall-4",
      day: "mie",
      time: "09:30",
      durationMinutes: 60,
      customerName: "Laura Campos",
      itemDetail: "Mazda 3 - PQR-321",
      serviceName: "Escaneo Electrónico General",
      professionalName: "Ing. Héctor Domínguez",
      status: "confirmed",
    },
    {
      id: "tall-5",
      day: "vie",
      time: "10:00",
      durationMinutes: 120,
      customerName: "Ricardo Torres",
      itemDetail: "Honda Civic - STU-654",
      serviceName: "Afinación Mayor + Cambio de Aceite",
      professionalName: "Mtro. Raúl Salazar",
      status: "pending",
    },
  ],
};

function resolveTenantMockKey(tenant: TenantConfig | null): TenantMockKey {
  const id = (tenant?.tenant_id ?? tenant?.slug ?? "").toLowerCase();
  if (id.includes("veterinaria") || tenant?.business_type === "veterinary") {
    return "veterinaria-petcare";
  }
  if (id.includes("taller") || tenant?.business_type === "auto_repair") {
    return "taller-mecanico";
  }
  return "barberia-elite";
}

function renderBusinessItemIcon(businessType: BusinessType | undefined) {
  switch (businessType) {
    case "veterinary":
      return <PawPrint className="h-3.5 w-3.5 text-emerald-700" />;
    case "auto_repair":
      return <Car className="h-3.5 w-3.5 text-amber-700" />;
    default:
      return <Scissors className="h-3.5 w-3.5 text-slate-600" />;
  }
}

export function AppointmentsView() {
  const { tenant } = useTenant();
  const { user } = useAuth();
  const label = useDynamicLabel();

  const tenantKey = resolveTenantMockKey(tenant);
  const catalog = TENANT_CATALOGS[tenantKey];

  const customerLabel = label("customer", "Cliente");
  const professionalLabel = label("professional", "Profesional");
  const appointmentLabel = label("appointment", "Cita");
  const appointmentsLabel = label("appointments", "Citas");
  const itemLabel = label("item", "Registro");
  const serviceLabel = label("service", "Servicio");

  const currentRole: UserRole = user?.role ?? "admin";
  const roleActions = tenant?.role_permissions?.[currentRole]?.actions;

  const canCreateAppointment = useMemo(() => {
    if (!roleActions) {
      return true;
    }
    return roleActions.includes("create") || roleActions.includes("manage");
  }, [roleActions]);

  const canManageStatus = useMemo(() => {
    if (currentRole === "customer") {
      return false;
    }
    if (!roleActions) {
      return true;
    }
    return roleActions.includes("update") || roleActions.includes("manage");
  }, [currentRole, roleActions]);

  const [appointmentsByTenant, setAppointmentsByTenant] = useState<
    Record<TenantMockKey, AppointmentItem[]>
  >(INITIAL_MOCK_APPOINTMENTS);

  const [viewMode, setViewMode] = useState<ViewMode>("day");
  const [selectedDay, setSelectedDay] = useState<WeekDayKey>("lun");
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | "all">(
    "all",
  );

  // Estado del Modal de creación
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formDay, setFormDay] = useState<WeekDayKey>("lun");
  const [formTime, setFormTime] = useState("12:00");
  const [formCustomer, setFormCustomer] = useState("");
  const [formItemDetail, setFormItemDetail] = useState("");
  const [formService, setFormService] = useState("");
  const [formProfessional, setFormProfessional] = useState("");
  const [formStatus, setFormStatus] = useState<AppointmentStatus>("confirmed");
  const [formNotes, setFormNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const currentAppointments = useMemo(() => {
    const list = appointmentsByTenant[tenantKey] ?? [];
    return [...list].sort((a, b) => a.time.localeCompare(b.time));
  }, [appointmentsByTenant, tenantKey]);

  const dayAppointments = useMemo(() => {
    return currentAppointments.filter((item) => {
      const matchesDay = item.day === selectedDay;
      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;
      return matchesDay && matchesStatus;
    });
  }, [currentAppointments, selectedDay, statusFilter]);

  const dayStats = useMemo(() => {
    const forDay = currentAppointments.filter((item) => item.day === selectedDay);
    return {
      total: forDay.length,
      confirmed: forDay.filter((item) => item.status === "confirmed").length,
      pending: forDay.filter((item) => item.status === "pending").length,
      completed: forDay.filter((item) => item.status === "completed").length,
    };
  }, [currentAppointments, selectedDay]);

  const openCreateModal = (presetDay?: WeekDayKey) => {
    setFormDay(presetDay ?? selectedDay);
    setFormTime("12:00");
    setFormCustomer(currentRole === "customer" && user?.name ? user.name : "");
    setFormItemDetail("");
    setFormService(catalog.services[0] ?? "");
    setFormProfessional(catalog.professionals[0] ?? "");
    setFormStatus(currentRole === "customer" ? "pending" : "confirmed");
    setFormNotes("");
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleCreateAppointment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanCustomer = formCustomer.trim();
    const cleanItem = formItemDetail.trim();
    const cleanService = formService.trim();
    const cleanProfessional = formProfessional.trim();

    if (!cleanCustomer || !cleanItem || !cleanService || !cleanProfessional) {
      setFormError(
        `Completa ${customerLabel.toLowerCase()}, ${itemLabel.toLowerCase()}, ${serviceLabel.toLowerCase()} y ${professionalLabel.toLowerCase()}.`,
      );
      return;
    }

    const newAppointment: AppointmentItem = {
      id: `${tenantKey}-${Date.now()}`,
      day: formDay,
      time: formTime || "12:00",
      durationMinutes: tenant?.business_type === "auto_repair" ? 60 : 40,
      customerName: cleanCustomer,
      itemDetail: cleanItem,
      serviceName: cleanService,
      professionalName: cleanProfessional,
      status: formStatus,
      notes: formNotes.trim() || undefined,
    };

    setAppointmentsByTenant((prev) => ({
      ...prev,
      [tenantKey]: [...(prev[tenantKey] ?? []), newAppointment],
    }));

    setSelectedDay(formDay);
    setIsModalOpen(false);
  };

  const handleStatusChange = (
    appointmentId: string,
    nextStatus: AppointmentStatus,
  ) => {
    setAppointmentsByTenant((prev) => ({
      ...prev,
      [tenantKey]: (prev[tenantKey] ?? []).map((item) =>
        item.id === appointmentId ? { ...item, status: nextStatus } : item,
      ),
    }));
  };

  const selectedDayMeta =
    WEEK_DAYS.find((day) => day.key === selectedDay) ?? WEEK_DAYS[0];

  return (
    <div className="space-y-6">
      {/* Barra superior de acciones y selector de vista */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => setViewMode("day")}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:flex-initial",
              viewMode === "day"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            <List className="h-4 w-4" />
            Lista de turnos del día
          </button>
          <button
            type="button"
            onClick={() => setViewMode("week")}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:flex-initial",
              viewMode === "week"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900",
            )}
          >
            <CalendarDays className="h-4 w-4" />
            Agenda semanal
          </button>
        </div>

        {canCreateAppointment ? (
          <Button
            onClick={() => openCreateModal()}
            leftIcon={<Plus className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Nueva {appointmentLabel}
          </Button>
        ) : null}
      </div>

      {/* Tarjetas resumen del día activo */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">
            Total ({selectedDayMeta?.shortLabel ?? "Hoy"})
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {dayStats.total}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Confirmadas</p>
          <p className="mt-1 text-2xl font-bold text-sky-700">
            {dayStats.confirmed}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Pendientes</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">
            {dayStats.pending}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-slate-500">Completadas</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {dayStats.completed}
          </p>
        </Card>
      </div>

      {viewMode === "day" ? (
        <div className="space-y-4">
          {/* Selector de día y filtro por estado */}
          <Card>
            <CardContent className="flex flex-col gap-3 py-3.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                {WEEK_DAYS.map((day) => {
                  const isActive = day.key === selectedDay;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => setSelectedDay(day.key)}
                      className={cn(
                        "flex min-w-[64px] flex-col items-center rounded-xl border px-3 py-2 text-xs transition",
                        isActive
                          ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <span className="font-medium">{day.shortLabel}</span>
                      <span
                        className={cn(
                          "mt-0.5 text-sm font-bold",
                          isActive ? "text-white" : "text-slate-900",
                        )}
                      >
                        {day.dateNumber}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { value: "all", text: "Todas" },
                    { value: "pending", text: "Pendientes" },
                    { value: "confirmed", text: "Confirmadas" },
                    { value: "completed", text: "Completadas" },
                    { value: "cancelled", text: "Canceladas" },
                  ] as const
                ).map((filterOption) => (
                  <button
                    key={filterOption.value}
                    type="button"
                    onClick={() => setStatusFilter(filterOption.value)}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
                      statusFilter === filterOption.value
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70",
                    )}
                  >
                    {filterOption.text}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Listado de turnos del día */}
          {dayAppointments.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <Calendar className="h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  No hay {appointmentsLabel.toLowerCase()} registradas para este
                  filtro
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Cambia el día o crea una nueva{" "}
                  {appointmentLabel.toLowerCase()} en la agenda.
                </p>
                {canCreateAppointment ? (
                  <Button
                    size="sm"
                    className="mt-4"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => openCreateModal()}
                  >
                    Nueva {appointmentLabel}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {dayAppointments.map((appointment) => {
                const statusInfo = STATUS_META[appointment.status];
                return (
                  <Card
                    key={appointment.id}
                    className="transition hover:border-slate-300"
                  >
                    <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                      {/* Bloque Hora + Datos Principales */}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 sm:min-w-[104px] sm:flex-col sm:items-center sm:gap-0.5">
                          <span className="inline-flex items-center gap-1 text-sm font-bold text-slate-900">
                            <Clock className="h-3.5 w-3.5 text-slate-500 sm:hidden" />
                            {appointment.time}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {appointment.durationMinutes} min
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-slate-500">
                              {customerLabel}:
                            </span>
                            <h4 className="text-sm font-semibold text-slate-900">
                              {appointment.customerName}
                            </h4>
                            <Badge
                              tone={statusInfo.tone}
                              dot
                              className={statusInfo.pillClass}
                            >
                              {statusInfo.label}
                            </Badge>
                          </div>

                          <p className="text-sm font-medium text-slate-700">
                            {appointment.serviceName}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-800">
                              {renderBusinessItemIcon(tenant?.business_type)}
                              <span>
                                {itemLabel}: {appointment.itemDetail}
                              </span>
                            </span>

                            <span className="inline-flex items-center gap-1.5">
                              <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                              <span>
                                {professionalLabel}:{" "}
                                <strong className="font-medium text-slate-800">
                                  {appointment.professionalName}
                                </strong>
                              </span>
                            </span>
                          </div>

                          {appointment.notes ? (
                            <p className="text-xs text-slate-500">
                              Nota: {appointment.notes}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Acciones rápidas según permisos RBAC */}
                      {canManageStatus &&
                      appointment.status !== "completed" &&
                      appointment.status !== "cancelled" ? (
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
                          {appointment.status === "pending" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              leftIcon={<Check className="h-3.5 w-3.5" />}
                              onClick={() =>
                                handleStatusChange(appointment.id, "confirmed")
                              }
                            >
                              Confirmar
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                            onClick={() =>
                              handleStatusChange(appointment.id, "completed")
                            }
                          >
                            Completar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Cancelar ${appointmentLabel}`}
                            onClick={() =>
                              handleStatusChange(appointment.id, "cancelled")
                            }
                          >
                            <X className="h-4 w-4 text-slate-500" />
                          </Button>
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Vista de Agenda Semanal */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
          {WEEK_DAYS.map((day) => {
            const itemsForDay = currentAppointments.filter(
              (item) => item.day === day.key,
            );
            return (
              <Card key={day.key} className="flex flex-col">
                <CardHeader className="px-3.5 py-3">
                  <div>
                    <CardTitle className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      {day.shortLabel} {day.dateNumber}
                    </CardTitle>
                    <CardDescription className="text-[11px]">
                      {itemsForDay.length}{" "}
                      {itemsForDay.length === 1
                        ? appointmentLabel.toLowerCase()
                        : appointmentsLabel.toLowerCase()}
                    </CardDescription>
                  </div>
                  {canCreateAppointment ? (
                    <button
                      type="button"
                      onClick={() => openCreateModal(day.key)}
                      title={`Nueva ${appointmentLabel} el ${day.fullLabel}`}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  ) : null}
                </CardHeader>

                <CardContent className="flex-1 space-y-2.5 p-3">
                  {itemsForDay.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      Sin turnos
                    </p>
                  ) : (
                    itemsForDay.map((appointment) => {
                      const statusInfo = STATUS_META[appointment.status];
                      return (
                        <div
                          key={appointment.id}
                          className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs transition hover:border-slate-300 hover:bg-white"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-slate-900">
                              {appointment.time}
                            </span>
                            <Badge
                              tone={statusInfo.tone}
                              className={cn(
                                "px-2 py-0 text-[10px]",
                                statusInfo.pillClass,
                              )}
                            >
                              {statusInfo.label}
                            </Badge>
                          </div>

                          <p className="font-semibold text-slate-800">
                            {appointment.customerName}
                          </p>

                          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-700">
                            {renderBusinessItemIcon(tenant?.business_type)}
                            <span className="truncate">
                              {appointment.itemDetail}
                            </span>
                          </div>

                          <p className="truncate text-[11px] text-slate-500">
                            {appointment.serviceName}
                          </p>

                          <p className="truncate border-t border-slate-200/60 pt-1 text-[11px] text-slate-500">
                            {professionalLabel}: {appointment.professionalName}
                          </p>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal para agregar nueva cita/reserva al estado local */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`Nueva ${appointmentLabel}`}
        description={`Registra una ${appointmentLabel.toLowerCase()} en la agenda de ${tenant?.name ?? "este negocio"}.`}
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              type="button"
              onClick={() => setIsModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" form="new-appointment-form">
              Guardar {appointmentLabel}
            </Button>
          </>
        }
      >
        <form
          id="new-appointment-form"
          onSubmit={handleCreateAppointment}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="appointment-day"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Día de la semana <span className="text-gray-500">*</span>
              </label>
              <select
                id="appointment-day"
                value={formDay}
                onChange={(event) =>
                  setFormDay(event.target.value as WeekDayKey)
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-gray-500 focus:ring-2 focus:ring-gray-200"
              >
                {WEEK_DAYS.map((day) => (
                  <option key={day.key} value={day.key}>
                    {day.fullLabel}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Horario"
              type="time"
              required
              value={formTime}
              onChange={(event) => setFormTime(event.target.value)}
            />
          </div>

          <Input
            label={`Nombre del ${customerLabel}`}
            placeholder={catalog.customerPlaceholder}
            required
            value={formCustomer}
            onChange={(event) => setFormCustomer(event.target.value)}
          />

          <Input
            label={itemLabel}
            placeholder={catalog.itemPlaceholder}
            required
            value={formItemDetail}
            onChange={(event) => setFormItemDetail(event.target.value)}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="appointment-service"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                {serviceLabel} <span className="text-gray-500">*</span>
              </label>
              <select
                id="appointment-service"
                value={formService}
                onChange={(event) => setFormService(event.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-gray-500 focus:ring-2 focus:ring-gray-200"
              >
                {catalog.services.map((service) => (
                  <option key={service} value={service}>
                    {service}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="appointment-professional"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                {professionalLabel} <span className="text-gray-500">*</span>
              </label>
              <select
                id="appointment-professional"
                value={formProfessional}
                onChange={(event) => setFormProfessional(event.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-gray-500 focus:ring-2 focus:ring-gray-200"
              >
                {catalog.professionals.map((professional) => (
                  <option key={professional} value={professional}>
                    {professional}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {canManageStatus ? (
            <div>
              <label
                htmlFor="appointment-status"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Estado inicial
              </label>
              <select
                id="appointment-status"
                value={formStatus}
                onChange={(event) =>
                  setFormStatus(event.target.value as AppointmentStatus)
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none focus:border-gray-500 focus:ring-2 focus:ring-gray-200"
              >
                <option value="pending">Pendiente</option>
                <option value="confirmed">Confirmada</option>
                <option value="completed">Completada</option>
              </select>
            </div>
          ) : null}

          <Input
            label="Notas adicionales (opcional)"
            placeholder="Indicaciones especiales..."
            value={formNotes}
            onChange={(event) => setFormNotes(event.target.value)}
          />

          {formError ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </p>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
export default AppointmentsView;