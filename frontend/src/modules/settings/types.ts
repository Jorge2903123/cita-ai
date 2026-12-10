// Configuración del negocio (spec 007): lo que el dueño ajusta sin ayuda técnica.

/** Módulos del catálogo del backend. `vehicles` y `orders` aún no tienen pantalla en el front. */
export type BusinessModule =
  | "appointments"
  | "customers"
  | "services"
  | "staff"
  | "billing"
  | "pets"
  | "vehicles"
  | "orders";

export const BUSINESS_MODULES: readonly BusinessModule[] = [
  "appointments", "customers", "services", "staff", "billing", "pets", "vehicles", "orders",
];

export const MODULE_INFO: Record<BusinessModule, { label: string; description: string; hasScreen: boolean }> = {
  appointments: { label: "Agenda", description: "Citas, horas libres y enlace para el cliente.", hasScreen: true },
  customers: { label: "Clientes", description: "Directorio con teléfono y WhatsApp.", hasScreen: true },
  services: { label: "Servicios", description: "Catálogo con duración y precio.", hasScreen: true },
  staff: { label: "Equipo", description: "Disponibilidad, horarios, QR y accesos.", hasScreen: true },
  billing: { label: "Caja", description: "Cobros, anticipos y saldos.", hasScreen: true },
  pets: { label: "Mascotas", description: "Expediente, vacunas y notas clínicas.", hasScreen: true },
  vehicles: { label: "Vehículos", description: "Vehículos de cada propietario.", hasScreen: false },
  orders: { label: "Órdenes de trabajo", description: "Refacciones, mano de obra, anticipo y saldo.", hasScreen: false },
};

/** Vocabulario editable (siempre en singular). `subject` solo existe en los giros que atienden algo distinto del cliente. */
export type LabelKey = "customer" | "subject" | "professional" | "appointment" | "service" | "payment";

export const LABEL_INFO: Record<LabelKey, { title: string; example: string }> = {
  customer: { title: "A quién atiendes", example: "Cliente, Tutor, Paciente" },
  subject: { title: "Lo que se atiende", example: "Mascota, Vehículo" },
  professional: { title: "Quién atiende", example: "Barbero, Veterinario" },
  appointment: { title: "La cita", example: "Cita, Consulta, Ingreso" },
  service: { title: "Lo que ofreces", example: "Servicio, Tratamiento" },
  payment: { title: "El cobro", example: "Cobro, Pago" },
};

export interface BusinessTheme {
  primary: string;
  secondary: string;
  accent: string;
}

/** Tema neutro del backend (`App/core/giros.py`, `TEMA_POR_DEFECTO`). */
export const DEFAULT_THEME: BusinessTheme = { primary: "#1F2937", secondary: "#F3F4F6", accent: "#2563EB" };

export interface BusinessSettings {
  slug: string;
  name: string;
  /** Giro en texto para mostrar (no se edita aquí). */
  businessTypeLabel: string;
  timeZone: string;
  /** Minutos antes de la cita en que el cliente ya no puede cambiarla desde su enlace. */
  changeNoticeMin: number;
  logoUrl: string | null;
  theme: BusinessTheme;
  modules: BusinessModule[];
  /** Los exige el giro: no se pueden quitar. */
  requiredModules: BusinessModule[];
  labels: Partial<Record<LabelKey, string>>;
}

/** Lo que se edita (todo menos slug, giro y obligatorios). */
export type BusinessSettingsInput = Pick<
  BusinessSettings,
  "name" | "timeZone" | "changeNoticeMin" | "logoUrl" | "theme" | "modules" | "labels"
>;

/** Máximo de la API para `anticipacionCambiosMin` (una semana). */
export const MAX_CHANGE_NOTICE_MIN = 10080;
