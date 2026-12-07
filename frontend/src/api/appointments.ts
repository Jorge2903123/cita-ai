import { APP_ENV } from "@/config/env";
import type { Appointment } from "@/modules/appointments/types";
import { getMockAppointments } from "./mock/appointments";
import { wait } from "./mock/shared";

export async function listAppointments(tenantId: string): Promise<Appointment[]> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockAppointments(tenantId);
  }

  // TODO(Tarea 2/API real): conectar endpoint real de citas por tenant.
  await wait(120);
  return getMockAppointments(tenantId);
}
