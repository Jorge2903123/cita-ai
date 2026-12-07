import { APP_ENV } from "@/config/env";
import type { ServiceItem } from "@/modules/services/types";
import { httpGet, httpPatch, httpPost, runMockTransport } from "./client";
import {
  adaptServiceDto,
  type CreateServiceRequest,
  type ListServicesRequest,
  type ServiceDto,
  type ServiceMutationResponse,
  type ToggleServiceStatusRequest,
  type UpdateServiceRequest,
} from "./contracts";
import { getMockServices } from "./mock/services";

const mockServicesStore: Record<string, ServiceItem[]> = {};

function ensureMockServices(tenantId: string): ServiceItem[] {
  const existing = mockServicesStore[tenantId];
  if (existing) {
    return existing;
  }
  const seeded = [...getMockServices(tenantId)];
  mockServicesStore[tenantId] = seeded;
  return seeded;
}

export async function listServices(
  tenantId: string,
  filters: ListServicesRequest = {},
): Promise<ServiceItem[]> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(120);
    const items = ensureMockServices(tenantId);
    return items.filter((item) => {
      if (filters.activeOnly && !item.active) {
        return false;
      }
      if (filters.category && item.category !== filters.category) {
        return false;
      }
      if (
        filters.search &&
        !item.name.toLowerCase().includes(filters.search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }

  const dtos = await httpGet<ServiceDto[]>(
    `/tenants/${encodeURIComponent(tenantId)}/services`,
    {
      params: {
        active_only: filters.activeOnly,
        category: filters.category,
        search: filters.search,
      },
    },
  );
  return dtos.map(adaptServiceDto);
}

export async function createService(
  tenantId: string,
  payload: CreateServiceRequest,
): Promise<ServiceMutationResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(150);
    const created: ServiceItem = {
      id: `srv-${Date.now()}`,
      name: payload.name,
      category: payload.category,
      durationMin: payload.durationMin,
      priceMxn: payload.priceMxn,
      active: payload.active ?? true,
      description: payload.description,
    };
    const current = ensureMockServices(tenantId);
    mockServicesStore[tenantId] = [created, ...current];
    return created;
  }

  const dto = await httpPost<ServiceDto, Record<string, unknown>>(
    `/tenants/${encodeURIComponent(tenantId)}/services`,
    {
      name: payload.name,
      category: payload.category,
      duration_min: payload.durationMin,
      price_mxn: payload.priceMxn,
      active: payload.active ?? true,
      description: payload.description,
    },
  );
  return adaptServiceDto(dto);
}

export async function updateService(
  tenantId: string,
  serviceId: string,
  payload: UpdateServiceRequest,
): Promise<ServiceMutationResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(140);
    const current = ensureMockServices(tenantId);
    let updatedService: ServiceItem | null = null;
    mockServicesStore[tenantId] = current.map((item) => {
      if (item.id !== serviceId) {
        return item;
      }
      updatedService = { ...item, ...payload };
      return updatedService;
    });

    if (!updatedService) {
      throw new Error("No se encontró el servicio solicitado.");
    }
    return updatedService;
  }

  const dto = await httpPatch<ServiceDto, Record<string, unknown>>(
    `/tenants/${encodeURIComponent(tenantId)}/services/${encodeURIComponent(serviceId)}`,
    {
      name: payload.name,
      category: payload.category,
      duration_min: payload.durationMin,
      price_mxn: payload.priceMxn,
      active: payload.active,
      description: payload.description,
    },
  );
  return adaptServiceDto(dto);
}

export async function toggleServiceStatus(
  tenantId: string,
  serviceId: string,
  payload: ToggleServiceStatusRequest,
): Promise<ServiceMutationResponse> {
  return updateService(tenantId, serviceId, payload);
}