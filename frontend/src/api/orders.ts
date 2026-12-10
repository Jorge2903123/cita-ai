// Giro taller (spec 011): órdenes de servicio por etapas, con líneas de refacción y mano de obra.
// Permisos: `ordenes:read|create|update|estado` (admin y staff); `ordenes:entregar_con_saldo` (solo admin).

import { APP_ENV } from "@/config/env";
import type {
  OrderLineInput,
  OrderLineUpdate,
  OrderStatus,
  OrderStatusInput,
  WorkOrder,
} from "@/modules/orders/types";
import type { OrdenV1 } from "@/types/api";
import {
  toCambioEstadoOrden,
  toOrdenEntrada,
  toOrdenLineaCambio,
  toOrdenLineaEntrada,
  toWorkOrder,
} from "./adapters/orders";
import { apiClient } from "./client";
import {
  addMockOrderLine,
  changeMockOrderStatus,
  createMockOrder,
  getMockOrder,
  listMockOrders,
  updateMockOrderLine,
  type MockOrdersContext,
} from "./mock/orders";
import { wait } from "./mock/shared";

/** Negocio, zona horaria y rol (el mock decide `entregar_con_saldo` con el rol; la API, con el token). */
export type OrdersContext = MockOrdersContext;

const path = (id: string) => `/ordenes/${encodeURIComponent(id)}`;

/**
 * Todas las órdenes, más recientes primero. Filtra por etapa y por vehículo.
 * `GET /ordenes?estado=&vehiculoId=` (operationId `listarOrdenes`, permiso `ordenes:read`).
 */
export async function listOrders(
  ctx: OrdersContext,
  params: { status?: OrderStatus | null; vehicleId?: string | null } = {},
): Promise<WorkOrder[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return listMockOrders(ctx.tenantId, params);
  }
  const { data } = await apiClient.get<OrdenV1[]>("/ordenes", {
    params: {
      ...(params.status ? { estado: params.status } : {}),
      ...(params.vehicleId ? { vehiculoId: Number(params.vehicleId) } : {}),
    },
  });
  return data.map(toWorkOrder);
}

/** `GET /ordenes/{id}` (operationId `obtenerOrden`, permiso `ordenes:read`). */
export async function getOrder(ctx: OrdersContext, id: string): Promise<WorkOrder> {
  if (APP_ENV.useMockApi) {
    await wait(60);
    return getMockOrder(ctx.tenantId, id);
  }
  const { data } = await apiClient.get<OrdenV1>(path(id));
  return toWorkOrder(data);
}

/**
 * `POST /ordenes` (operationId `crearOrden`, permiso `ordenes:create`). Nace en `recibido`.
 * Vehículo inactivo → 422; cita de otro propietario → 422; mecánico inactivo → 422.
 */
export async function createOrder(
  ctx: OrdersContext,
  input: { vehicleId: string; appointmentId: string | null; professionalId: string | null },
): Promise<WorkOrder> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockOrder(ctx, input);
  }
  const { data } = await apiClient.post<OrdenV1>("/ordenes", toOrdenEntrada(input));
  return toWorkOrder(data);
}

/**
 * Un paso a la vez; `cancelado` desde cualquier etapa no final y con motivo.
 * `POST /ordenes/{id}/estado` (operationId `cambiarEstadoOrden`, permiso `ordenes:estado`).
 * `listo → entregado` con saldo exige `authorizeDeliveryWithBalance` (solo admin) y `reason`.
 */
export async function changeOrderStatus(ctx: OrdersContext, id: string, input: OrderStatusInput): Promise<WorkOrder> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return changeMockOrderStatus(ctx, id, input);
  }
  const { data } = await apiClient.post<OrdenV1>(`${path(id)}/estado`, toCambioEstadoOrden(input));
  return toWorkOrder(data);
}

/**
 * `POST /ordenes/{id}/lineas` (operationId `agregarLineaOrden`, permiso `ordenes:update`).
 * Solo entre `recibido` y `en_reparacion`; si no → 409 `COTIZACION_CONGELADA`.
 */
export async function addOrderLine(ctx: OrdersContext, id: string, input: OrderLineInput): Promise<WorkOrder> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return addMockOrderLine(ctx, id, input);
  }
  const { data } = await apiClient.post<OrdenV1>(`${path(id)}/lineas`, toOrdenLineaEntrada(input));
  return toWorkOrder(data);
}

/**
 * Cambio parcial de una línea; `active: false` la quita del total sin borrarla.
 * `PATCH /ordenes/{id}/lineas/{lineaId}` (operationId `actualizarLineaOrden`, permiso `ordenes:update`).
 */
export async function updateOrderLine(
  ctx: OrdersContext,
  id: string,
  current: WorkOrder["lines"][number],
  input: OrderLineUpdate,
): Promise<WorkOrder> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return updateMockOrderLine(ctx, id, current.id, input);
  }
  const body = toOrdenLineaCambio(current, input);
  if (!body) return getOrder(ctx, id);
  const { data } = await apiClient.patch<OrdenV1>(`${path(id)}/lineas/${encodeURIComponent(current.id)}`, body);
  return toWorkOrder(data);
}
