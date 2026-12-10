// Traducción del contrato v1 de órdenes de servicio (spec 011) a los tipos internos. Funciones puras.

import type {
  OrderBalance,
  OrderLine,
  OrderLineInput,
  OrderLineUpdate,
  OrderStatusInput,
  WorkOrder,
} from "@/modules/orders/types";
import { activeLinesTotal, lineTotal } from "@/modules/orders/types";
import type {
  CambioEstadoOrdenV1,
  OrdenEntradaV1,
  OrdenLineaCambioV1,
  OrdenLineaEntradaV1,
  OrdenLineaV1,
  OrdenV1,
  SaldoV1,
} from "@/types/api";

const optionalId = (value: number | null | undefined) =>
  typeof value === "number" ? String(value) : undefined;
const toId = (value: string | null) => (value ? Number(value) : null);

export function toOrderLine(linea: OrdenLineaV1): OrderLine {
  return {
    id: String(linea.id),
    type: linea.tipo,
    description: linea.descripcion,
    quantity: linea.cantidad,
    unitPriceMxn: linea.precioUnitarioMxn,
    active: linea.activo,
  };
}

export function toWorkOrder(orden: OrdenV1): WorkOrder {
  return {
    id: String(orden.id),
    vehicleId: String(orden.vehiculoId),
    ...(optionalId(orden.citaId) ? { appointmentId: optionalId(orden.citaId) } : {}),
    ...(optionalId(orden.profesionalId) ? { professionalId: optionalId(orden.profesionalId) } : {}),
    status: orden.estado,
    lines: orden.lineas.map(toOrderLine),
    totalMxn: orden.totalMxn,
    balanceMxn: orden.saldoMxn,
    ...(orden.motivoCancelacion ? { cancelReason: orden.motivoCancelacion } : {}),
    ...(optionalId(orden.entregaConSaldoAutorizadaPor)
      ? { deliveryAuthorizedBy: optionalId(orden.entregaConSaldoAutorizadaPor) }
      : {}),
    ...(orden.entregaConSaldoAutorizadaEn ? { deliveryAuthorizedAt: orden.entregaConSaldoAutorizadaEn } : {}),
    ...(orden.creacion ? { createdAt: orden.creacion } : {}),
  };
}

export function toOrdenEntrada(input: { vehicleId: string; appointmentId: string | null; professionalId: string | null }): OrdenEntradaV1 {
  return {
    vehiculoId: Number(input.vehicleId),
    citaId: toId(input.appointmentId),
    profesionalId: toId(input.professionalId),
  };
}

export function toOrdenLineaEntrada(input: OrderLineInput): OrdenLineaEntradaV1 {
  return {
    tipo: input.type,
    descripcion: input.description.trim(),
    cantidad: input.quantity,
    precioUnitarioMxn: input.unitPriceMxn,
  };
}

/** Solo lo que cambió. `null` si no cambió nada (`OrdenLineaCambio` exige al menos un campo). */
export function toOrdenLineaCambio(current: OrderLine, input: OrderLineUpdate): OrdenLineaCambioV1 | null {
  const body: OrdenLineaCambioV1 = {};
  const description = input.description?.trim();
  if (description !== undefined && description !== current.description) body.descripcion = description;
  if (input.quantity !== undefined && input.quantity !== current.quantity) body.cantidad = input.quantity;
  if (input.unitPriceMxn !== undefined && input.unitPriceMxn !== current.unitPriceMxn) {
    body.precioUnitarioMxn = input.unitPriceMxn;
  }
  if (input.active !== undefined && input.active !== current.active) body.activo = input.active;
  return Object.keys(body).length > 0 ? body : null;
}

export function toCambioEstadoOrden(input: OrderStatusInput): CambioEstadoOrdenV1 {
  return {
    estado: input.status,
    ...(input.reason !== undefined ? { motivo: input.reason.trim() || null } : {}),
    ...(input.authorizeDeliveryWithBalance ? { autorizarEntregaConSaldo: true } : {}),
  };
}

/** Total recalculado localmente tras editar líneas (la API devuelve la orden completa). */
export function recomputeOrder(orden: WorkOrder, lines: OrderLine[]): WorkOrder {
  const totalMxn = activeLinesTotal(lines);
  const paid = Math.max(0, orden.totalMxn - orden.balanceMxn);
  return { ...orden, lines, totalMxn, balanceMxn: totalMxn - paid };
}

export { lineTotal };

export function toOrderBalance(saldo: SaldoV1): OrderBalance {
  return {
    totalMxn: saldo.totalMxn,
    paidMxn: saldo.pagadoMxn,
    pendingMxn: saldo.pendienteMxn,
    balanceMxn: saldo.saldoMxn,
    availableMxn: saldo.disponibleMxn,
  };
}

/** Campo del 422 (`details.campos`) → campo del formulario. */
export function toOrderField(apiField: string): string {
  const root = apiField.split(".")[0] ?? apiField;
  const map: Record<string, string> = {
    vehiculoId: "vehicleId",
    citaId: "appointmentId",
    profesionalId: "professionalId",
    tipo: "type",
    descripcion: "description",
    cantidad: "quantity",
    precioUnitarioMxn: "unitPriceMxn",
    activo: "active",
    estado: "status",
    motivo: "reason",
    autorizarEntregaConSaldo: "authorizeDeliveryWithBalance",
  };
  return map[root] ?? root;
}
