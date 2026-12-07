import { APP_ENV } from "@/config/env";
import type { PaymentRecord } from "@/modules/billing/types";
import { getMockPayments } from "./mock/billing";
import { wait } from "./mock/shared";

export async function listPayments(tenantId: string): Promise<PaymentRecord[]> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockPayments(tenantId);
  }

  // TODO(Tarea 2/API real): conectar endpoint real de cobros por tenant.
  await wait(120);
  return getMockPayments(tenantId);
}
