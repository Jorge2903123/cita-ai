// Ciclo de una cita (AGENTS.md §10): pending → confirmed → in_progress → completed; salidas: cancelled, no_show.
export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show";

export interface Appointment {
  id: string;
  /** Fecha y horas en la zona del negocio. */
  date: string; // YYYY-MM-DD
  start: string; // HH:mm
  end: string; // HH:mm
  /** Inicio como instante ISO (para comparar con "ahora"). */
  startsAt: string;
  customerId: string;
  customerName: string;
  serviceId: string;
  serviceName: string;
  professionalId: string;
  professionalName: string;
  status: AppointmentStatus;
  /** Precio congelado al agendar. */
  priceMxn?: number;
  note?: string;
  cancelReason?: string;
}

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: "Pendiente",
  confirmed: "Confirmada",
  in_progress: "En curso",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No asistió",
};

/** Estados que ocupan agenda (no se pueden traslapar). */
export const ACTIVE_STATUSES: readonly AppointmentStatus[] = ["pending", "confirmed", "in_progress"];

/**
 * Transiciones permitidas (backend, docs/MODELO_DATOS.md §5). `completed`, `cancelled` y `no_show` son finales.
 * Cancelar exige motivo; `no_show` solo a partir de la hora de inicio.
 */
export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  pending: ["confirmed", "in_progress", "cancelled", "no_show"],
  confirmed: ["pending", "in_progress", "cancelled", "no_show"],
  in_progress: ["completed"],
  completed: [],
  cancelled: [],
  no_show: [],
};

export function canTransition(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return APPOINTMENT_TRANSITIONS[from].includes(to);
}

/** Rango de fechas del negocio, `to` incluido (YYYY-MM-DD). */
export interface DateRange {
  from: string;
  to: string;
}

// ── modal de nueva cita ──

export interface BookingServiceOption {
  id: string;
  name: string;
  durationMin: number;
  priceMxn: number;
}

export type ProfessionalAvailability = "available" | "break" | "off";

export interface WorkingHours {
  /** 0 = domingo … 6 = sábado (convención de `Date.getDay`). */
  weekday: number;
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface BookingProfessionalOption {
  id: string;
  name: string;
  availability: ProfessionalAvailability;
  schedule: WorkingHours[];
}

export interface BookingCustomerOption {
  id: string;
  name: string;
  phone: string;
}

export interface AvailableSlot {
  professionalId: string;
  professionalName: string;
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface NewAppointmentInput {
  customerId: string;
  serviceId: string;
  professionalId: string;
  date: string;
  start: string;
  note?: string;
}

export interface NewCustomerInput {
  name: string;
  /** E.164. */
  phone: string;
  acceptsWhatsapp: boolean;
}

export interface CreateAppointmentResult {
  appointment: Appointment;
  /** Avisos que no impiden guardar (fuera de horario, día no laboral, profesional no disponible). */
  warnings: string[];
}

// ── detalle de cita (spec 004) y enlace del cliente (spec 005) ──

/** Estados en los que la cita se puede mover o cambiar desde el enlace. */
export const RESCHEDULABLE_STATUSES: readonly AppointmentStatus[] = ["pending", "confirmed"];

/** Estados finales: ya no se emite enlace ni se cambia nada. */
export const FINAL_STATUSES: readonly AppointmentStatus[] = ["completed", "cancelled", "no_show"];

export interface RescheduleInput {
  date: string; // YYYY-MM-DD, en la zona del negocio
  start: string; // HH:mm
  /** Si se omite, conserva el profesional. */
  professionalId?: string;
  reason?: string;
}

export type HistoryActor = "user" | "customer" | "staff_qr" | "system";

export const HISTORY_ACTOR_LABELS: Record<HistoryActor, string> = {
  user: "Equipo",
  customer: "Cliente (desde su enlace)",
  staff_qr: "Profesional (QR)",
  system: "Sistema",
};

export interface AppointmentHistoryEntry {
  previousStatus?: AppointmentStatus;
  newStatus: AppointmentStatus;
  reason?: string;
  actor: HistoryActor;
  actorName?: string;
  /** Fecha y hora del cambio, en la zona del negocio. */
  date: string;
  time: string;
  /** Si fue una reprogramación: fecha y hora anteriores. */
  previousDate?: string;
  previousStart?: string;
}

/** Enlace público de la cita (`/c/:token`). Solo se recibe al emitirlo; emitir otro revoca el anterior. */
export interface AppointmentLink {
  url: string;
  /** Vence `fin + 24 h` (fecha y hora del negocio). */
  expiresDate?: string;
  expiresTime?: string;
}

/** Lo que ve el cliente en su enlace: sin notas internas ni datos de otros clientes. */
export interface PublicAppointment {
  businessName: string;
  serviceName: string;
  professionalName: string;
  date: string;
  start: string;
  end: string;
  status: AppointmentStatus;
  /** False si ya pasó el límite de cambios o la cita está en curso o terminada. */
  canChange: boolean;
  changeDeadlineDate: string;
  changeDeadlineTime: string;
}

/** Hora libre en la página pública: se manda tal cual (`iso`) al reprogramar. */
export interface PublicSlot {
  start: string; // HH:mm
  iso: string;
}
