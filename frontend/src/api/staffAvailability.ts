import { APP_ENV } from "@/config/env";
import type { WorkingHours } from "@/modules/appointments/types";
import type { StaffAvailabilityStatus, StaffMember, StaffMemberInput, StaffQrLink } from "@/modules/staff/types";
import type { EnlaceEmitidoV1, HorarioV1, ProfesionalV1 } from "@/types/api";
import { toDisponibilidad, toHorariosBody, toProfesionalBody, toStaffMember, toWorkingHours } from "./adapters/staff";
import { apiClient } from "./client";
import { wait } from "./mock/shared";
import {
  createMockStaff,
  getMockStaff,
  issueMockStaffQr,
  replaceMockStaffSchedule,
  setMockStaffActive,
  setMockStaffStatus,
  updateMockStaff,
} from "./mock/staffAvailability";

const path = (id: string) => `/profesionales/${encodeURIComponent(id)}`;

/**
 * Todo el equipo (activos e inactivos) con su horario. Sin paginación.
 * `GET /profesionales` (operationId `listarProfesionales`, permiso `profesionales:read`; el staff también lo tiene).
 */
export async function listStaff(tenantId: string): Promise<StaffMember[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return getMockStaff(tenantId);
  }

  const { data } = await apiClient.get<ProfesionalV1[]>("/profesionales");
  return data.map(toStaffMember);
}

/** `POST /profesionales` (operationId `crearProfesional`, permiso `profesionales:create`). Nace activo y sin horario. */
export async function createStaff(tenantId: string, input: StaffMemberInput): Promise<StaffMember> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockStaff(tenantId, input);
  }

  const { data } = await apiClient.post<ProfesionalV1>("/profesionales", toProfesionalBody(input));
  return toStaffMember(data);
}

/** Nombre y puesto. `PATCH /profesionales/{id}` (operationId `actualizarProfesional`, permiso `profesionales:update`). */
export async function updateStaff(tenantId: string, id: string, input: StaffMemberInput): Promise<StaffMember> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return updateMockStaff(tenantId, id, input);
  }

  const { data } = await apiClient.patch<ProfesionalV1>(path(id), toProfesionalBody(input));
  return toStaffMember(data);
}

/** Estado del momento. `PATCH /profesionales/{id}` con `{disponibilidad}` (permiso `profesionales:update`). */
export async function setStaffStatus(tenantId: string, id: string, status: StaffAvailabilityStatus): Promise<StaffMember> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return setMockStaffStatus(tenantId, id, status);
  }

  const { data } = await apiClient.patch<ProfesionalV1>(path(id), { disponibilidad: toDisponibilidad(status) });
  return toStaffMember(data);
}

/**
 * Reemplaza el horario semanal completo. Fin antes del inicio o franjas encimadas → 422 con `details.campos`
 * por posición (`0.fin`, `1.inicio`). No mueve citas ya agendadas.
 * `PUT /profesionales/{id}/horarios` (operationId `reemplazarHorarios`, permiso `profesionales:update`).
 */
export async function replaceStaffSchedule(tenantId: string, id: string, schedule: WorkingHours[]): Promise<WorkingHours[]> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return replaceMockStaffSchedule(tenantId, id, schedule);
  }

  const { data } = await apiClient.put<HorarioV1[]>(`${path(id)}/horarios`, toHorariosBody(schedule));
  return toWorkingHours(data);
}

/**
 * Baja lógica o reactivación; nunca se borra. Con citas futuras activas → 409 `PROFESIONAL_CON_CITAS_ACTIVAS`.
 * `POST /profesionales/{id}/desactivar` (`desactivarProfesional`, permiso `profesionales:delete`) y
 * `POST /profesionales/{id}/activar` (`activarProfesional`, permiso `profesionales:restore`).
 */
export async function setStaffActive(tenantId: string, id: string, active: boolean): Promise<StaffMember> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return setMockStaffActive(tenantId, id, active);
  }

  const { data } = await apiClient.post<ProfesionalV1>(`${path(id)}/${active ? "activar" : "desactivar"}`);
  return toStaffMember(data);
}

/**
 * Emite o rota el QR del profesional: el anterior deja de funcionar (410). El enlace solo se recibe aquí.
 * Profesional inactivo → 409. `POST /profesionales/{id}/token-qr` (`emitirTokenQr`, permiso `profesionales:qr`).
 */
export async function issueStaffQr(tenantId: string, id: string): Promise<StaffQrLink> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return issueMockStaffQr(tenantId, id);
  }

  const { data } = await apiClient.post<EnlaceEmitidoV1>(`${path(id)}/token-qr`);
  return { url: data.url };
}
