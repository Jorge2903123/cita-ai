import { APP_ENV } from "@/config/env";
import type { BookingCustomerOption, NewCustomerInput } from "@/modules/appointments/types";
import type {
  CustomerInput,
  CustomerListParams,
  CustomerPage,
  CustomerRecord,
} from "@/modules/customers/types";
import type { ClienteEntradaV1, ClienteV1, PaginaV1 } from "@/types/api";
import { toCustomerOption } from "./adapters/appointments";
import { toClienteBody, toCustomerPage, toCustomerRecord } from "./adapters/customers";
import { ApiError } from "@/utils/errors";
import { apiClient } from "./client";
import { createMockCustomer, searchMockCustomers } from "./mock/appointments";
import {
  createMockCustomerRecord,
  getMockCustomers,
  listMockCustomers,
  setMockCustomerActive,
  updateMockCustomer,
} from "./mock/customers";
import { wait } from "./mock/shared";

const PAGE_SIZE = 20;

/**
 * Directorio paginado, en orden de nombre. Busca en el nombre y en los dígitos del teléfono.
 * `GET /clientes` (operationId `listarClientes`, permiso `clientes:read`). `activo=false` lista los inactivos.
 */
export async function listCustomers(tenantId: string, params: CustomerListParams): Promise<CustomerPage> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return listMockCustomers(tenantId, params);
  }

  const q = params.query.trim();
  const { data } = await apiClient.get<PaginaV1<ClienteV1>>("/clientes", {
    params: { ...(q ? { q } : {}), activo: params.active, page: params.page, perPage: PAGE_SIZE },
  });
  return toCustomerPage(data);
}

/**
 * Un cliente por id (también inactivo). El detalle de cita lo usa para el teléfono y el consentimiento de WhatsApp.
 * `GET /clientes/{id}` (operationId `obtenerCliente`, permiso `clientes:read`).
 */
export async function getCustomer(tenantId: string, id: string): Promise<CustomerRecord> {
  if (APP_ENV.useMockApi) {
    await wait(60);
    const found = getMockCustomers(tenantId).find((c) => c.id === id);
    if (!found) throw new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
    return found;
  }

  const { data } = await apiClient.get<ClienteV1>(`/clientes/${encodeURIComponent(id)}`);
  return toCustomerRecord(data);
}

/**
 * `POST /clientes` (operationId `crearCliente`, permiso `clientes:create`).
 * Teléfono ya registrado en el negocio → 409 `TELEFONO_DUPLICADO`.
 */
export async function createCustomer(tenantId: string, input: CustomerInput): Promise<CustomerRecord> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockCustomerRecord(tenantId, input);
  }

  const { data } = await apiClient.post<ClienteV1>("/clientes", toClienteBody(input));
  return toCustomerRecord(data);
}

/**
 * `PATCH /clientes/{id}` (operationId `actualizarCliente`, permiso `clientes:update`).
 * Se mandan todos los campos: `datos` se reemplaza completo. Teléfono de otro cliente → 409 `TELEFONO_DUPLICADO`.
 */
export async function updateCustomer(tenantId: string, id: string, input: CustomerInput): Promise<CustomerRecord> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return updateMockCustomer(tenantId, id, input);
  }

  const { data } = await apiClient.patch<ClienteV1>(`/clientes/${encodeURIComponent(id)}`, toClienteBody(input));
  return toCustomerRecord(data);
}

/**
 * Baja lógica o reactivación. Nunca se borra: sus citas, mascotas, vehículos y cobros se conservan.
 * `POST /clientes/{id}/desactivar` (`desactivarCliente`, permiso `clientes:delete`) y
 * `POST /clientes/{id}/activar` (`activarCliente`, permiso `clientes:restore`). Solo admin por defecto.
 */
export async function setCustomerActive(tenantId: string, id: string, active: boolean): Promise<CustomerRecord> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return setMockCustomerActive(tenantId, id, active);
  }

  const action = active ? "activar" : "desactivar";
  const { data } = await apiClient.post<ClienteV1>(`/clientes/${encodeURIComponent(id)}/${action}`);
  return toCustomerRecord(data);
}

/**
 * Buscador del modal de nueva cita: nombre o dígitos del teléfono, solo activos, máximo 20.
 * `GET /clientes?q=` (operationId `listarClientes`, permiso `clientes:read`).
 */
export async function searchCustomerOptions(
  tenantId: string,
  query: string,
): Promise<BookingCustomerOption[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return searchMockCustomers(tenantId, query);
  }

  const q = query.trim();
  const { data } = await apiClient.get<PaginaV1<ClienteV1>>("/clientes", {
    params: { ...(q ? { q } : {}), perPage: 20 },
  });
  return data.data.map(toCustomerOption);
}

/**
 * Alta rápida desde el modal de nueva cita: nombre, teléfono E.164 y consentimiento de WhatsApp.
 * `POST /clientes` (operationId `crearCliente`, permiso `clientes:create`). Teléfono repetido → 409.
 */
export async function createCustomerQuick(
  tenantId: string,
  input: NewCustomerInput,
): Promise<BookingCustomerOption> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockCustomer(tenantId, input);
  }

  const body: ClienteEntradaV1 = {
    nombre: input.name.trim(),
    telefono: input.phone,
    aceptaWhatsapp: input.acceptsWhatsapp,
  };
  const { data } = await apiClient.post<ClienteV1>("/clientes", body);
  return toCustomerOption(data);
}
