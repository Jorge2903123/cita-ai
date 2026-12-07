import { APP_ENV } from "@/config/env";
import type { CustomerRecord } from "@/modules/customers/types";
import { getMockCustomers } from "./mock/customers";
import { wait } from "./mock/shared";

export async function listCustomers(tenantId: string): Promise<CustomerRecord[]> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockCustomers(tenantId);
  }

  // TODO(Tarea 2/API real): conectar endpoint real de clientes por tenant.
  await wait(120);
  return getMockCustomers(tenantId);
}
