import { APP_ENV } from "@/config/env";
import type { PaymentRecord, PaymentStatus } from "@/modules/billing/types";
import { apiClient } from "./client";
import { getMockPayments } from "./mock/billing";
import { wait } from "./mock/shared";

export type PaymentPayload = Omit<PaymentRecord, "id">;

export async function listPayments(tenantId: string): Promise<PaymentRecord[]> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockPayments(tenantId);
  }

  const { data } = await apiClient.get<PaymentRecord[]>(`/tenants/${tenantId}/payments`);
  return data;
}

export async function createPayment(tenantId: string, payload: PaymentPayload): Promise<PaymentRecord> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return { id: `FOL-${String(Date.now()).slice(-5)}`, ...payload };
  }

  const { data } = await apiClient.post<PaymentRecord>(`/tenants/${tenantId}/payments`, payload);
  return data;
}

export async function updatePaymentStatus(
  tenantId: string,
  paymentId: string,
  status: PaymentStatus,
): Promise<{ id: string; status: PaymentStatus }> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return { id: paymentId, status };
  }

  const { data } = await apiClient.patch<{ id: string; status: PaymentStatus }>(
    `/tenants/${tenantId}/payments/${paymentId}`,
    { status },
  );
  return data;
}
