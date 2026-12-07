import { APP_ENV } from "@/config/env";
import type { ServiceItem } from "@/modules/services/types";
import { getMockServices } from "./mock/services";
import { wait } from "./mock/shared";

export async function listServices(tenantId: string): Promise<ServiceItem[]> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockServices(tenantId);
  }

  // TODO(Tarea 2/API real): conectar endpoint real de servicios por tenant.
  await wait(120);
  return getMockServices(tenantId);
}
