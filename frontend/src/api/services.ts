import { APP_ENV } from "@/config/env";
import type { ServiceItem } from "@/modules/services/types";
import { apiClient } from "./client";
import { getMockServices } from "./mock/services";
import { wait } from "./mock/shared";

export type ServicePayload = Omit<ServiceItem, "id">;

export async function listServices(tenantId: string): Promise<ServiceItem[]> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockServices(tenantId);
  }

  const { data } = await apiClient.get<ServiceItem[]>(`/tenants/${tenantId}/services`);
  return data;
}

export async function createService(tenantId: string, payload: ServicePayload): Promise<ServiceItem> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return { id: `srv-${Date.now()}`, ...payload };
  }

  const { data } = await apiClient.post<ServiceItem>(`/tenants/${tenantId}/services`, payload);
  return data;
}

export async function updateService(
  tenantId: string,
  serviceId: string,
  payload: Partial<ServicePayload>,
): Promise<ServiceItem> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return {
      id: serviceId,
      name: payload.name ?? "",
      category: payload.category ?? "",
      durationMin: payload.durationMin ?? 30,
      priceMxn: payload.priceMxn ?? 0,
      active: payload.active ?? true,
      description: payload.description ?? "",
    };
  }

  const { data } = await apiClient.patch<ServiceItem>(
    `/tenants/${tenantId}/services/${serviceId}`,
    payload,
  );
  return data;
}
