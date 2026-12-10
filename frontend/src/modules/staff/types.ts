import type { WorkingHours } from "@/modules/appointments/types";

export type StaffAvailabilityStatus = "available" | "break" | "off";

export const STAFF_STATUS_LABELS: Record<StaffAvailabilityStatus, string> = {
  available: "Disponible",
  break: "Descansando",
  off: "No disponible",
};

/** Profesional del negocio con su estado y su horario semanal (franjas; `weekday` 0 = domingo). */
export interface StaffMember {
  id: string;
  name: string;
  /** Puesto; vacío si no tiene. */
  roleLabel: string;
  active: boolean;
  status: StaffAvailabilityStatus;
  schedule: WorkingHours[];
  /** Usuario con sesión ligado (staff). */
  userId?: string;
}

/** Alta o edición de nombre y puesto. Estado, horario y activo se cambian aparte. */
export interface StaffMemberInput {
  name: string;
  roleLabel?: string;
}

/** Enlace del QR recién emitido. El token no se vuelve a mostrar: si se pierde, se emite otro. */
export interface StaffQrLink {
  url: string;
}

/** Vista pública del QR (`/p/:token`). */
export interface PublicStaffProfile {
  name: string;
  businessName: string;
  status: StaffAvailabilityStatus;
  schedule: WorkingHours[];
}

/** Horario "simple": la misma entrada y salida para los días marcados. */
export interface SimpleSchedule {
  days: number[];
  start: string;
  end: string;
}

export const DEFAULT_SIMPLE_SCHEDULE: SimpleSchedule = { days: [1, 2, 3, 4, 5], start: "09:00", end: "18:00" };

/**
 * Lee un horario como "simple". Devuelve `null` si no lo es: horas distintas entre días o más de una franja por día.
 * Sin franjas → días vacíos con las horas por defecto.
 */
export function toSimpleSchedule(schedule: WorkingHours[]): SimpleSchedule | null {
  const first = schedule[0];
  if (!first) return { ...DEFAULT_SIMPLE_SCHEDULE, days: [] };
  const days = new Set<number>();
  for (const slot of schedule) {
    if (slot.start !== first.start || slot.end !== first.end || days.has(slot.weekday)) return null;
    days.add(slot.weekday);
  }
  return { days: [...days].sort((a, b) => a - b), start: first.start, end: first.end };
}

export function fromSimpleSchedule(simple: SimpleSchedule): WorkingHours[] {
  return [...new Set(simple.days)]
    .sort((a, b) => a - b)
    .map((weekday) => ({ weekday, start: simple.start, end: simple.end }));
}

// ── accesos al sistema: usuarios del negocio (spec 008) ──

export type TeamRole = "admin" | "staff";

export const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  admin: "Administrador",
  staff: "Equipo",
};

/** Persona con correo y contraseña para entrar al dashboard. */
export interface TeamUser {
  id: string;
  firstName: string;
  lastName: string;
  /** "Nombres Apellidos". */
  fullName: string;
  email: string;
  role: TeamRole;
  active: boolean;
  /** Profesional ligado: sus citas son las que ve al entrar. */
  professionalId?: string;
  /** Alta (ISO), si la API la manda. */
  createdAt?: string;
}

export interface TeamUserInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: TeamRole;
}

export interface TeamUserUpdate {
  firstName: string;
  lastName: string;
  email: string;
}

/** Mínimo de la API para una contraseña (`UsuarioEquipoEntrada.password`, `CambioPassword.password`). */
export const MIN_PASSWORD_LENGTH = 8;
