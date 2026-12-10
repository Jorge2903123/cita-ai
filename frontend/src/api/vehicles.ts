// Giro taller (spec 011): vehículos del negocio.
// Permisos: `vehiculos:read|create|update` (admin y staff); `vehiculos:delete|restore` (solo admin por defecto).

import { APP_ENV } from "@/config/env";
import type { Vehicle, VehicleInput } from "@/modules/vehicles/types";
import type { VehiculoV1 } from "@/types/api";
import { toVehiculoCambio, toVehiculoEntrada, toVehicle } from "./adapters/vehicles";
import { apiClient } from "./client";
import {
  createMockVehicle,
  getMockVehicle,
  listMockVehicles,
  setMockVehicleActive,
  updateMockVehicle,
  type MockVehiclesContext,
} from "./mock/vehicles";
import { wait } from "./mock/shared";

/** Negocio activo (el mock lo usa como llave; la API lo saca del token). */
export type VehiclesContext = MockVehiclesContext;

const path = (id: string) => `/vehiculos/${encodeURIComponent(id)}`;

/**
 * Todos los vehículos (activos y dados de baja), en orden de marca y modelo. Con `customerId`, solo los suyos.
 * `GET /vehiculos?clienteId=` (operationId `listarVehiculos`, permiso `vehiculos:read`).
 */
export async function listVehicles(ctx: VehiclesContext, customerId: string | null = null): Promise<Vehicle[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return listMockVehicles(ctx.tenantId, customerId);
  }
  const { data } = await apiClient.get<VehiculoV1[]>("/vehiculos", {
    params: customerId ? { clienteId: Number(customerId) } : undefined,
  });
  return data.map(toVehicle);
}

/** `GET /vehiculos/{id}` (operationId `obtenerVehiculo`, permiso `vehiculos:read`). */
export async function getVehicle(ctx: VehiclesContext, id: string): Promise<Vehicle> {
  if (APP_ENV.useMockApi) {
    await wait(60);
    return getMockVehicle(ctx.tenantId, id);
  }
  const { data } = await apiClient.get<VehiculoV1>(path(id));
  return toVehicle(data);
}

/**
 * `POST /vehiculos` (operationId `crearVehiculo`, permiso `vehiculos:create`).
 * Placas ya usadas → 409 `PLACAS_DUPLICADAS`; propietario que no existe → 404; inactivo → 422.
 */
export async function createVehicle(ctx: VehiclesContext, input: VehicleInput): Promise<Vehicle> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockVehicle(ctx, input);
  }
  const { data } = await apiClient.post<VehiculoV1>("/vehiculos", toVehiculoEntrada(input));
  return toVehicle(data);
}

/**
 * Solo manda lo que cambió; si no cambió nada no llama a la API.
 * `PATCH /vehiculos/{id}` (operationId `actualizarVehiculo`, permiso `vehiculos:update`).
 */
export async function updateVehicle(ctx: VehiclesContext, current: Vehicle, input: VehicleInput): Promise<Vehicle> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return updateMockVehicle(ctx, current.id, input);
  }
  const body = toVehiculoCambio(current, input);
  if (!body) return current;
  const { data } = await apiClient.patch<VehiculoV1>(path(current.id), body);
  return toVehicle(data);
}

/**
 * Baja lógica o reactivación. Nunca se borra: sus órdenes se conservan.
 * `POST /vehiculos/{id}/desactivar` (`desactivarVehiculo`, `vehiculos:delete`) y
 * `POST /vehiculos/{id}/activar` (`activarVehiculo`, `vehiculos:restore`). Solo admin por defecto.
 */
export async function setVehicleActive(ctx: VehiclesContext, id: string, active: boolean): Promise<Vehicle> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return setMockVehicleActive(ctx.tenantId, id, active);
  }
  const { data } = await apiClient.post<VehiculoV1>(`${path(id)}/${active ? "activar" : "desactivar"}`);
  return toVehicle(data);
}
