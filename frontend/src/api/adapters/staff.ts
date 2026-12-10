// Traducción del contrato v1 de profesionales (specs 001 y 006) a los tipos internos. Funciones puras.

import type { WorkingHours } from "@/modules/appointments/types";
import type {
  PublicStaffProfile,
  StaffAvailabilityStatus,
  StaffMember,
  StaffMemberInput,
} from "@/modules/staff/types";
import type { DisponibilidadV1, HorarioV1, ProfesionalEntradaV1, ProfesionalQrV1, ProfesionalV1 } from "@/types/api";
import { toWeekday } from "./appointments";

const STATUS_BY_DISPONIBILIDAD: Record<DisponibilidadV1, StaffAvailabilityStatus> = {
  disponible: "available",
  descanso: "break",
  no_disponible: "off",
};

const DISPONIBILIDAD_BY_STATUS: Record<StaffAvailabilityStatus, DisponibilidadV1> = {
  available: "disponible",
  break: "descanso",
  off: "no_disponible",
};

export function toStaffStatus(disponibilidad: DisponibilidadV1): StaffAvailabilityStatus {
  return STATUS_BY_DISPONIBILIDAD[disponibilidad] ?? "available";
}

export function toDisponibilidad(status: StaffAvailabilityStatus): DisponibilidadV1 {
  return DISPONIBILIDAD_BY_STATUS[status];
}

/** `Date.getDay` (0 = domingo) → `diaSemana` del backend (0 = lunes). Inverso de `toWeekday`. */
export function toDiaSemana(weekday: number): number {
  return (weekday + 6) % 7;
}

export function toWorkingHours(horarios: HorarioV1[]): WorkingHours[] {
  return horarios.map((h) => ({ weekday: toWeekday(h.diaSemana), start: h.inicio, end: h.fin }));
}

/** Horario interno → body de `PUT .../horarios`, ordenado por día del backend y hora de inicio. */
export function toHorariosBody(schedule: WorkingHours[]): HorarioV1[] {
  return schedule
    .map((s) => ({ diaSemana: toDiaSemana(s.weekday), inicio: s.start, fin: s.end }))
    .sort((a, b) => a.diaSemana - b.diaSemana || a.inicio.localeCompare(b.inicio));
}

export function toStaffMember(profesional: ProfesionalV1): StaffMember {
  return {
    id: String(profesional.id),
    name: profesional.nombre,
    roleLabel: profesional.puesto ?? "",
    active: profesional.activo,
    status: toStaffStatus(profesional.disponibilidad),
    schedule: toWorkingHours(profesional.horarios),
    ...(profesional.usuarioId != null ? { userId: String(profesional.usuarioId) } : {}),
  };
}

export function toProfesionalBody(input: StaffMemberInput): ProfesionalEntradaV1 {
  const puesto = input.roleLabel?.trim() ?? "";
  return { nombre: input.name.trim(), puesto: puesto || null };
}

export function toPublicStaffProfile(qr: ProfesionalQrV1): PublicStaffProfile {
  return {
    name: qr.nombre,
    businessName: qr.negocio,
    status: toStaffStatus(qr.disponibilidad),
    schedule: toWorkingHours(qr.horarios),
  };
}
