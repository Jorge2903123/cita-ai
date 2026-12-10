// Página pública de la cita (spec 005): lo que abre el cliente desde el enlace que le manda el negocio.
// Sin sesión: el token de la URL es la credencial. Desconocido → 404; vencido, revocado o cita cancelada → 410.

import type { AxiosRequestConfig } from "axios";
import { APP_ENV } from "@/config/env";
import type { PublicAppointment, PublicSlot } from "@/modules/appointments/types";
import type { CitaPublicaV1 } from "@/types/api";
import { toPublicAppointment, toPublicSlot } from "./adapters/appointments";
import { apiClient } from "./client";
import {
  cancelMockPublicAppointment,
  confirmMockPublicAppointment,
  getMockPublicAppointment,
  listMockPublicSlots,
  rescheduleMockPublicAppointment,
} from "./mock/appointments";
import { wait } from "./mock/shared";

const PUBLIC: AxiosRequestConfig = { skipAuth: true, skipUnauthorizedEvent: true };
const path = (token: string) => `/public/citas/${encodeURIComponent(token)}`;

/** `GET /public/citas/{token}` (operationId `verCitaPublica`). */
export async function getPublicAppointment(token: string): Promise<PublicAppointment> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockPublicAppointment(token);
  }
  const { data } = await apiClient.get<CitaPublicaV1>(path(token), PUBLIC);
  return toPublicAppointment(data);
}

/** Confirmar una ya confirmada no cambia nada. Pasado el límite → 409 `FUERA_DE_ANTICIPACION`. `confirmarCitaPublica`. */
export async function confirmPublicAppointment(token: string): Promise<PublicAppointment> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return confirmMockPublicAppointment(token);
  }
  const { data } = await apiClient.post<CitaPublicaV1>(`${path(token)}/confirmar`, undefined, PUBLIC);
  return toPublicAppointment(data);
}

/** Motivo obligatorio (3 a 500). El enlace queda revocado después. `cancelarCitaPublica`. */
export async function cancelPublicAppointment(token: string, reason: string): Promise<PublicAppointment> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return cancelMockPublicAppointment(token, reason);
  }
  const { data } = await apiClient.post<CitaPublicaV1>(`${path(token)}/cancelar`, { motivo: reason.trim() }, PUBLIC);
  return toPublicAppointment(data);
}

/** Inicios libres ese día (mismo servicio y profesional). `horariosDisponiblesPublico`. */
export async function listPublicSlots(token: string, date: string): Promise<PublicSlot[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return listMockPublicSlots(token, date);
  }
  const { data } = await apiClient.get<string[]>(`${path(token)}/horarios-disponibles`, { ...PUBLIC, params: { fecha: date } });
  return data.map(toPublicSlot);
}

/**
 * Sin avisos: fuera de horario → 409 `HORARIO_NO_DISPONIBLE`; traslape → 409 `CITA_TRASLAPE`. El enlace no cambia.
 * `POST /public/citas/{token}/reprogramar` (operationId `reprogramarCitaPublica`).
 */
export async function reschedulePublicAppointment(token: string, slot: PublicSlot): Promise<PublicAppointment> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return rescheduleMockPublicAppointment(token, slot.iso);
  }
  const { data } = await apiClient.post<CitaPublicaV1>(`${path(token)}/reprogramar`, { inicio: slot.iso }, PUBLIC);
  return toPublicAppointment(data);
}
