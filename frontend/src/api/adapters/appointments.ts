// Traducción del contrato v1 de citas (y del catálogo que usa el modal) a los tipos internos.
// Funciones puras: sin axios ni variables de entorno.

import type {
  AvailableSlot,
  Appointment,
  AppointmentStatus,
  BookingCustomerOption,
  BookingProfessionalOption,
  BookingServiceOption,
  AppointmentHistoryEntry,
  AppointmentLink,
  HistoryActor,
  ProfessionalAvailability,
  PublicAppointment,
  PublicSlot,
  RescheduleInput,
} from "@/modules/appointments/types";
import type {
  CitaPublicaV1,
  CitaV1,
  ClienteV1,
  EnlaceEmitidoV1,
  EntradaHistorialV1,
  ReprogramacionV1,
  DisponibilidadV1,
  EstadoCitaV1,
  HorarioDisponibleV1,
  ProfesionalV1,
  ServicioV1,
} from "@/types/api";
import { toZoned, zonedToIso } from "@/utils/timezone";

const STATUS_BY_ESTADO: Record<EstadoCitaV1, AppointmentStatus> = {
  pendiente: "pending",
  confirmada: "confirmed",
  en_curso: "in_progress",
  completada: "completed",
  cancelada: "cancelled",
  no_asistio: "no_show",
};

const ESTADO_BY_STATUS: Record<AppointmentStatus, EstadoCitaV1> = {
  pending: "pendiente",
  confirmed: "confirmada",
  in_progress: "en_curso",
  completed: "completada",
  cancelled: "cancelada",
  no_show: "no_asistio",
};

const AVAILABILITY_BY_DISPONIBILIDAD: Record<DisponibilidadV1, ProfessionalAvailability> = {
  disponible: "available",
  descanso: "break",
  no_disponible: "off",
};

export function toAppointmentStatus(estado: EstadoCitaV1): AppointmentStatus {
  return STATUS_BY_ESTADO[estado] ?? "pending";
}

export function toEstadoCita(status: AppointmentStatus): EstadoCitaV1 {
  return ESTADO_BY_STATUS[status];
}

/** `Cita` → `Appointment`. Fecha y horas en la zona del negocio. */
export function toAppointment(cita: CitaV1, timeZone: string | undefined): Appointment {
  const start = toZoned(cita.inicio, timeZone);
  const end = toZoned(cita.fin, timeZone);
  return {
    id: String(cita.id),
    date: start.date,
    start: start.time,
    end: end.time,
    startsAt: cita.inicio,
    customerId: String(cita.clienteId),
    customerName: cita.clienteNombre ?? "",
    serviceId: String(cita.servicioId),
    serviceName: cita.servicioNombre ?? "",
    professionalId: String(cita.profesionalId),
    professionalName: cita.profesionalNombre ?? "",
    status: toAppointmentStatus(cita.estado),
    priceMxn: cita.precioMxn,
    ...(cita.nota ? { note: cita.nota } : {}),
    ...(cita.motivoCancelacion ? { cancelReason: cita.motivoCancelacion } : {}),
  };
}

export function toServiceOption(servicio: ServicioV1): BookingServiceOption {
  return {
    id: String(servicio.id),
    name: servicio.nombre,
    durationMin: servicio.duracionMin,
    priceMxn: servicio.precioMxn,
  };
}

/** `diaSemana` del backend (0 = lunes) → `Date.getDay` (0 = domingo). */
export function toWeekday(diaSemana: number): number {
  return (diaSemana + 1) % 7;
}

export function toProfessionalOption(profesional: ProfesionalV1): BookingProfessionalOption {
  return {
    id: String(profesional.id),
    name: profesional.nombre,
    availability: AVAILABILITY_BY_DISPONIBILIDAD[profesional.disponibilidad] ?? "available",
    schedule: profesional.horarios.map((h) => ({
      weekday: toWeekday(h.diaSemana),
      start: h.inicio,
      end: h.fin,
    })),
  };
}

export function toCustomerOption(cliente: ClienteV1): BookingCustomerOption {
  return { id: String(cliente.id), name: cliente.nombre, phone: cliente.telefono };
}

export function toAvailableSlot(slot: HorarioDisponibleV1, timeZone: string | undefined): AvailableSlot {
  return {
    professionalId: String(slot.profesionalId),
    professionalName: slot.profesionalNombre,
    start: toZoned(slot.inicio, timeZone).time,
    end: toZoned(slot.fin, timeZone).time,
  };
}

// ── detalle de cita y enlace del cliente ──

/**
 * Fecha y hora "de reloj" de un instante que la API ya manda en la zona del negocio (`2026-12-09T10:00:00-06:00`).
 * La página pública no conoce la zona del negocio: se respeta la hora tal como viene.
 */
export function wallClock(iso: string): { date: string; time: string } {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  if (match?.[1] && match[2]) return { date: match[1], time: match[2] };
  return toZoned(iso, undefined);
}

const ACTOR_BY_TIPO: Record<EntradaHistorialV1["actorTipo"], HistoryActor> = {
  usuario: "user",
  cliente: "customer",
  profesional_qr: "staff_qr",
  sistema: "system",
};

function isEstado(value: unknown): value is EstadoCitaV1 {
  return typeof value === "string" && value in STATUS_BY_ESTADO;
}

export function toHistoryEntry(entry: EntradaHistorialV1, timeZone: string | undefined): AppointmentHistoryEntry {
  const at = toZoned(entry.creacion, timeZone);
  const previousStart = entry.datos?.inicioAnterior;
  const previous = typeof previousStart === "string" ? toZoned(previousStart, timeZone) : null;
  return {
    ...(isEstado(entry.estadoAnterior) ? { previousStatus: toAppointmentStatus(entry.estadoAnterior) } : {}),
    newStatus: isEstado(entry.estadoNuevo) ? toAppointmentStatus(entry.estadoNuevo) : "pending",
    ...(entry.motivo ? { reason: entry.motivo } : {}),
    actor: ACTOR_BY_TIPO[entry.actorTipo] ?? "system",
    ...(entry.actorNombre ? { actorName: entry.actorNombre } : {}),
    date: at.date,
    time: at.time,
    ...(previous ? { previousDate: previous.date, previousStart: previous.time } : {}),
  };
}

export function toReprogramacionBody(input: RescheduleInput, timeZone: string | undefined): ReprogramacionV1 {
  const reason = input.reason?.trim();
  return {
    inicio: zonedToIso(input.date, input.start, timeZone),
    ...(input.professionalId ? { profesionalId: Number(input.professionalId) } : {}),
    ...(reason ? { motivo: reason } : {}),
  };
}

export function toAppointmentLink(enlace: EnlaceEmitidoV1, timeZone: string | undefined): AppointmentLink {
  const expires = enlace.expira ? toZoned(enlace.expira, timeZone) : null;
  return { url: enlace.url, ...(expires ? { expiresDate: expires.date, expiresTime: expires.time } : {}) };
}

export function toPublicAppointment(cita: CitaPublicaV1): PublicAppointment {
  const start = wallClock(cita.inicio);
  const end = wallClock(cita.fin);
  const deadline = wallClock(cita.limiteCambios);
  return {
    businessName: cita.negocio,
    serviceName: cita.servicio,
    professionalName: cita.profesional,
    date: start.date,
    start: start.time,
    end: end.time,
    status: toAppointmentStatus(cita.estado),
    canChange: cita.puedeModificar,
    changeDeadlineDate: deadline.date,
    changeDeadlineTime: deadline.time,
  };
}

export function toPublicSlot(iso: string): PublicSlot {
  return { start: wallClock(iso).time, iso };
}
