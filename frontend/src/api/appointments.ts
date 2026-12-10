import { APP_ENV } from "@/config/env";
import type {
  Appointment,
  AppointmentStatus,
  AvailableSlot,
  BookingProfessionalOption,
  BookingServiceOption,
  CreateAppointmentResult,
  DateRange,
  NewAppointmentInput,
  AppointmentHistoryEntry,
  AppointmentLink,
  RescheduleInput,
} from "@/modules/appointments/types";
import type {
  CambioEstadoCitaV1,
  CitaConWarningsV1,
  CitaEntradaV1,
  CitaV1,
  EnlaceEmitidoV1,
  EntradaHistorialV1,
  HorarioDisponibleV1,
  PaginaV1,
  ProfesionalV1,
  ServicioV1,
} from "@/types/api";
import { ApiError } from "@/utils/errors";
import { addDays, zonedToIso } from "@/utils/timezone";
import {
  toAppointment,
  toAppointmentLink,
  toAvailableSlot,
  toHistoryEntry,
  toReprogramacionBody,
  toEstadoCita,
  toProfessionalOption,
  toServiceOption,
} from "./adapters/appointments";
import { apiClient } from "./client";
import {
  changeMockAppointmentStatus,
  createMockAppointment,
  getMockProfessionalOptions,
  getMockServiceOptions,
  getMockAppointment,
  getMockAppointmentHistory,
  issueMockAppointmentLink,
  listMockAppointments,
  rescheduleMockAppointment,
  listMockSlots,
} from "./mock/appointments";
import { wait } from "./mock/shared";

/** Contexto del negocio que necesitan las llamadas: slug (mock) y zona horaria (fechas de la API). */
export interface AppointmentsContext {
  tenantId: string;
  timeZone?: string;
}

const PAGE_SIZE = 100; // máximo de `perPage` en la API

/**
 * Citas con inicio dentro del rango (días del negocio, `to` incluido).
 * `GET /citas` (operationId `listarCitas`, permiso `citas:read`). El staff solo recibe las de su profesional.
 */
export async function listAppointments(ctx: AppointmentsContext, range: DateRange): Promise<Appointment[]> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return listMockAppointments(ctx.tenantId, range);
  }

  const desde = zonedToIso(range.from, "00:00", ctx.timeZone);
  const hasta = zonedToIso(addDays(range.to, 1), "00:00", ctx.timeZone); // la API usa [desde, hasta)
  const result: Appointment[] = [];

  for (let page = 1; ; page += 1) {
    const { data } = await apiClient.get<PaginaV1<CitaV1>>("/citas", {
      params: { desde, hasta, page, perPage: PAGE_SIZE },
    });
    result.push(...data.data.map((cita) => toAppointment(cita, ctx.timeZone)));
    if (page >= data.pages || data.data.length === 0) break;
  }

  return result;
}

/**
 * Una cita por id (también canceladas o pasadas). La caja la usa para mostrar servicio y cliente de cada cobro.
 * `GET /citas/{id}` (operationId `obtenerCita`, permiso `citas:read`). Inexistente → 404.
 */
export async function getAppointment(ctx: AppointmentsContext, id: string): Promise<Appointment> {
  if (APP_ENV.useMockApi) {
    await wait(60);
    const found = getMockAppointment(ctx.tenantId, id);
    if (!found) throw new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
    return found;
  }

  const { data } = await apiClient.get<CitaV1>(`/citas/${encodeURIComponent(id)}`);
  return toAppointment(data, ctx.timeZone);
}

/**
 * `POST /citas` (operationId `crearCita`, permiso `citas:create`).
 * Traslape → 409 `CITA_TRASLAPE`; fecha u hora pasada → 422; fuera de horario → se guarda con avisos.
 */
export async function createAppointment(
  ctx: AppointmentsContext,
  input: NewAppointmentInput,
): Promise<CreateAppointmentResult> {
  if (APP_ENV.useMockApi) {
    await wait(200);
    return createMockAppointment(ctx.tenantId, input);
  }

  const body: CitaEntradaV1 = {
    clienteId: Number(input.customerId),
    servicioId: Number(input.serviceId),
    profesionalId: Number(input.professionalId),
    inicio: zonedToIso(input.date, input.start, ctx.timeZone),
    nota: input.note?.trim() ? input.note.trim() : null,
  };
  const { data } = await apiClient.post<CitaConWarningsV1>("/citas", body);
  return {
    appointment: toAppointment(data.cita, ctx.timeZone),
    warnings: data.warnings.map((w) => w.message),
  };
}

/**
 * `POST /citas/{id}/estado` (operationId `cambiarEstadoCita`, permiso `citas:estado`).
 * Cancelar exige motivo. Transición no permitida → 409 `TRANSICION_INVALIDA`.
 */
export async function changeAppointmentStatus(
  ctx: AppointmentsContext,
  id: string,
  status: AppointmentStatus,
  reason?: string,
): Promise<Appointment> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return changeMockAppointmentStatus(ctx.tenantId, id, status, reason);
  }

  const body: CambioEstadoCitaV1 = {
    estado: toEstadoCita(status),
    ...(reason?.trim() ? { motivo: reason.trim() } : {}),
  };
  const { data } = await apiClient.post<CitaV1>(`/citas/${encodeURIComponent(id)}/estado`, body);
  return toAppointment(data, ctx.timeZone);
}

/**
 * Inicios libres de un día para un servicio, cada 15 min, sin traslapes y dentro del horario del profesional.
 * `GET /citas/horarios-disponibles` (operationId `horariosDisponibles`, permiso `citas:read`).
 */
export async function listAvailableSlots(
  ctx: AppointmentsContext,
  params: { date: string; serviceId: string; professionalId?: string },
): Promise<AvailableSlot[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return listMockSlots(ctx.tenantId, params);
  }

  const { data } = await apiClient.get<HorarioDisponibleV1[]>("/citas/horarios-disponibles", {
    params: {
      fecha: params.date,
      servicioId: Number(params.serviceId),
      ...(params.professionalId ? { profesionalId: Number(params.professionalId) } : {}),
    },
  });
  return data.map((slot) => toAvailableSlot(slot, ctx.timeZone));
}

/** Servicios activos para agendar. `GET /servicios?activo=true` (operationId `listarServicios`). */
export async function listBookingServices(ctx: AppointmentsContext): Promise<BookingServiceOption[]> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return getMockServiceOptions(ctx.tenantId);
  }

  const { data } = await apiClient.get<ServicioV1[]>("/servicios", { params: { activo: true } });
  return data.filter((s) => s.activo).map(toServiceOption);
}

/** Profesionales activos, con disponibilidad y horario. `GET /profesionales?activo=true` (operationId `listarProfesionales`). */
export async function listBookingProfessionals(ctx: AppointmentsContext): Promise<BookingProfessionalOption[]> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return getMockProfessionalOptions(ctx.tenantId);
  }

  const { data } = await apiClient.get<ProfesionalV1[]>("/profesionales", { params: { activo: true } });
  return data.filter((p) => p.activo).map(toProfessionalOption);
}

/**
 * Mueve la cita (y opcionalmente cambia de profesional). Solo desde pendiente o confirmada; una confirmada vuelve a
 * pendiente. Rota el enlace del cliente. Traslape → 409 `CITA_TRASLAPE`; fuera de horario → 200 con avisos.
 * `POST /citas/{id}/reprogramar` (operationId `reprogramarCita`, permiso `citas:update`).
 */
export async function rescheduleAppointment(
  ctx: AppointmentsContext,
  id: string,
  input: RescheduleInput,
): Promise<CreateAppointmentResult> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return rescheduleMockAppointment(ctx.tenantId, id, input);
  }

  const { data } = await apiClient.post<CitaConWarningsV1>(
    `/citas/${encodeURIComponent(id)}/reprogramar`,
    toReprogramacionBody(input, ctx.timeZone),
  );
  return { appointment: toAppointment(data.cita, ctx.timeZone), warnings: data.warnings.map((w) => w.message) };
}

/** Cambios de estado y reprogramaciones, del más antiguo al más reciente. `GET /citas/{id}/historial` (`historialCita`). */
export async function getAppointmentHistory(ctx: AppointmentsContext, id: string): Promise<AppointmentHistoryEntry[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return getMockAppointmentHistory(ctx.tenantId, id);
  }

  const { data } = await apiClient.get<EntradaHistorialV1[]>(`/citas/${encodeURIComponent(id)}/historial`);
  return data.map((entry) => toHistoryEntry(entry, ctx.timeZone));
}

/**
 * Emite (o rota) el enlace del cliente; el anterior queda revocado. Vence `fin + 24 h`. Estado final → 409.
 * `POST /citas/{id}/enlace` (operationId `emitirEnlaceCita`, permiso `citas:enlace`; el staff también lo tiene).
 */
export async function issueAppointmentLink(ctx: AppointmentsContext, id: string): Promise<AppointmentLink> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return issueMockAppointmentLink(ctx.tenantId, id);
  }

  const { data } = await apiClient.post<EnlaceEmitidoV1>(`/citas/${encodeURIComponent(id)}/enlace`);
  return toAppointmentLink(data, ctx.timeZone);
}
