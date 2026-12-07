import { APP_ENV } from "@/config/env";
import type { CustomerRecord } from "@/modules/customers/types";
import { httpGet, httpPatch, httpPost, runMockTransport } from "./client";
import {
  adaptCustomerDto,
  type CreateCustomerRequest,
  type CustomerDto,
  type CustomerMutationResponse,
  type ListCustomersRequest,
  type UpdateCustomerRequest,
} from "./contracts";
import { getMockCustomers } from "./mock/customers";

const mockCustomersStore: Record<string, CustomerRecord[]> = {};

function ensureMockCustomers(tenantId: string): CustomerRecord[] {
  const existing = mockCustomersStore[tenantId];
  if (existing) {
    return existing;
  }
  const seeded = [...getMockCustomers(tenantId)];
  mockCustomersStore[tenantId] = seeded;
  return seeded;
}

export async function listCustomers(
  tenantId: string,
  filters: ListCustomersRequest = {},
): Promise<CustomerRecord[]> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(120);
    const items = ensureMockCustomers(tenantId);
    const query = filters.search?.trim().toLowerCase();
    if (!query) {
      return items;
    }
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.phone.toLowerCase().includes(query) ||
        Object.values(item.metadata).some((value) =>
          value.toLowerCase().includes(query),
        ),
    );
  }

  const dtos = await httpGet<CustomerDto[]>(
    `/tenants/${encodeURIComponent(tenantId)}/customers`,
    {
      params: {
        search: filters.search,
        page: filters.page,
        per_page: filters.perPage,
      },
    },
  );
  return dtos.map(adaptCustomerDto);
}

export async function createCustomer(
  tenantId: string,
  payload: CreateCustomerRequest,
): Promise<CustomerMutationResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(150);
    const created: CustomerRecord = {
      id: `cust-${Date.now()}`,
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      lastVisit: payload.lastVisit ?? new Date().toISOString().slice(0, 10),
      notes: payload.notes,
      metadata: payload.metadata,
    };
    const current = ensureMockCustomers(tenantId);
    mockCustomersStore[tenantId] = [created, ...current];
    return created;
  }

  const dto = await httpPost<CustomerDto, Record<string, unknown>>(
    `/tenants/${encodeURIComponent(tenantId)}/customers`,
    {
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      last_visit: payload.lastVisit,
      notes: payload.notes,
      metadata: payload.metadata,
    },
  );
  return adaptCustomerDto(dto);
}

export async function updateCustomer(
  tenantId: string,
  customerId: string,
  payload: UpdateCustomerRequest,
): Promise<CustomerMutationResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(140);
    const current = ensureMockCustomers(tenantId);
    let updatedRecord: CustomerRecord | null = null;
    mockCustomersStore[tenantId] = current.map((item) => {
      if (item.id !== customerId) {
        return item;
      }
      updatedRecord = {
        ...item,
        ...payload,
        metadata: payload.metadata ?? item.metadata,
      };
      return updatedRecord;
    });

    if (!updatedRecord) {
      throw new Error("No se encontró el registro solicitado.");
    }
    return updatedRecord;
  }

  const dto = await httpPatch<CustomerDto, Record<string, unknown>>(
    `/tenants/${encodeURIComponent(tenantId)}/customers/${encodeURIComponent(customerId)}`,
    {
      name: payload.name,
      phone: payload.phone,
      email: payload.email,
      last_visit: payload.lastVisit,
      notes: payload.notes,
      metadata: payload.metadata,
    },
  );
  return adaptCustomerDto(dto);
}