import { APP_ENV } from "@/config/env";
import type { StaffAvailability } from "@/modules/staff/types";
import {
  getMockStaffAvailability,
  loadStaffAvailability as loadMockStaffAvailability,
  saveStaffAvailability as saveMockStaffAvailability,
} from "./mock/staffAvailability";
import { wait } from "./mock/shared";

export async function listStaffAvailability(tenantId: string): Promise<StaffAvailability[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return getMockStaffAvailability(tenantId);
  }

  // TODO(Tarea 2/API real): conectar endpoint real de disponibilidad por tenant.
  await wait(100);
  return getMockStaffAvailability(tenantId);
}

export async function loadStaffAvailability(tenantId: string): Promise<StaffAvailability[]> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return loadMockStaffAvailability(tenantId);
  }

  // TODO(Tarea 2/API real): leer disponibilidad real (sin exponer llaves de storage a la vista).
  await wait(80);
  return loadMockStaffAvailability(tenantId);
}

export async function saveStaffAvailability(
  tenantId: string,
  items: StaffAvailability[],
): Promise<void> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    saveMockStaffAvailability(tenantId, items);
    return;
  }

  // TODO(Tarea 2/API real): persistir disponibilidad real por tenant/staff.
  await wait(80);
  saveMockStaffAvailability(tenantId, items);
}

export async function getStaffAvailabilityForMember(
  tenantId: string,
  memberName: string,
): Promise<StaffAvailability | null> {
  const items = await loadStaffAvailability(tenantId);
  const name = memberName.trim().toLocaleUpperCase("es-MX");
  return items.find((i) => i.name.trim().toLocaleUpperCase("es-MX") === name) ?? null;
}
