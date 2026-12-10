// Página pública del QR del profesional (spec 006). Sin sesión: el token de la URL es la credencial.
// Token desconocido → 404; rotado o profesional inactivo → 410 `ENLACE_VENCIDO`.

import type { AxiosRequestConfig } from "axios";
import { APP_ENV } from "@/config/env";
import type { WorkingHours } from "@/modules/appointments/types";
import type { PublicStaffProfile, StaffAvailabilityStatus } from "@/modules/staff/types";
import type { ProfesionalQrV1 } from "@/types/api";
import { toDisponibilidad, toHorariosBody, toPublicStaffProfile } from "./adapters/staff";
import { apiClient } from "./client";
import { wait } from "./mock/shared";
import { getMockPublicStaff, replaceMockPublicStaffSchedule, setMockPublicStaffStatus } from "./mock/staffAvailability";

const PUBLIC: AxiosRequestConfig = { skipAuth: true, skipUnauthorizedEvent: true };
const path = (token: string) => `/public/profesionales/${encodeURIComponent(token)}`;

/** `GET /public/profesionales/{token}` (operationId `verProfesionalQr`). */
export async function getPublicStaff(token: string): Promise<PublicStaffProfile> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockPublicStaff(token);
  }

  const { data } = await apiClient.get<ProfesionalQrV1>(path(token), PUBLIC);
  return toPublicStaffProfile(data);
}

/** `PUT /public/profesionales/{token}/disponibilidad` (operationId `actualizarDisponibilidadQr`). */
export async function setPublicStaffStatus(token: string, status: StaffAvailabilityStatus): Promise<PublicStaffProfile> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return setMockPublicStaffStatus(token, status);
  }

  const { data } = await apiClient.put<ProfesionalQrV1>(
    `${path(token)}/disponibilidad`,
    { disponibilidad: toDisponibilidad(status) },
    PUBLIC,
  );
  return toPublicStaffProfile(data);
}

/** `PUT /public/profesionales/{token}/horarios` (operationId `actualizarHorariosQr`). Mismas reglas que el admin. */
export async function replacePublicStaffSchedule(token: string, schedule: WorkingHours[]): Promise<PublicStaffProfile> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return replaceMockPublicStaffSchedule(token, schedule);
  }

  const { data } = await apiClient.put<ProfesionalQrV1>(`${path(token)}/horarios`, toHorariosBody(schedule), PUBLIC);
  return toPublicStaffProfile(data);
}
