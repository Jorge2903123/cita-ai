import { APP_ENV } from "@/config/env";
import type { ServiceInput, ServiceItem } from "@/modules/services/types";
import type { ServicioV1 } from "@/types/api";
import { toServiceItem, toServicioBody } from "./adapters/services";
import { apiClient } from "./client";
import { wait } from "./mock/shared";
import { createMockService, getMockServices, setMockServiceActive, updateMockService } from "./mock/services";

/**
 * Catálogo completo (activos e inactivos). Sin paginación: la API devuelve un arreglo.
 * `GET /servicios` (operationId `listarServicios`, permiso `servicios:read`).
 */
export async function listServices(tenantId: string): Promise<ServiceItem[]> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockServices(tenantId);
  }

  const { data } = await apiClient.get<ServicioV1[]>("/servicios");
  return data.map(toServiceItem);
}

/** `POST /servicios` (operationId `crearServicio`, permiso `servicios:create`). Nace activo. */
export async function createService(tenantId: string, input: ServiceInput): Promise<ServiceItem> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockService(tenantId, input);
  }

  const { data } = await apiClient.post<ServicioV1>("/servicios", toServicioBody(input));
  return toServiceItem(data);
}

/**
 * `PATCH /servicios/{id}` (operationId `actualizarServicio`, permiso `servicios:update`).
 * Se mandan todos los campos. Cambiar precio o duración no altera las citas ya agendadas.
 */
export async function updateService(tenantId: string, id: string, input: ServiceInput): Promise<ServiceItem> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return updateMockService(tenantId, id, input);
  }

  const { data } = await apiClient.patch<ServicioV1>(`/servicios/${encodeURIComponent(id)}`, toServicioBody(input));
  return toServiceItem(data);
}

/**
 * Baja lógica o reactivación; nunca se borra. Un servicio inactivo ya no se ofrece al agendar.
 * `POST /servicios/{id}/desactivar` (`desactivarServicio`, permiso `servicios:delete`) y
 * `POST /servicios/{id}/activar` (`activarServicio`, permiso `servicios:restore`). Solo admin por defecto.
 */
export async function setServiceActive(tenantId: string, id: string, active: boolean): Promise<ServiceItem> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return setMockServiceActive(tenantId, id, active);
  }

  const action = active ? "activar" : "desactivar";
  const { data } = await apiClient.post<ServicioV1>(`/servicios/${encodeURIComponent(id)}/${action}`);
  return toServiceItem(data);
}
