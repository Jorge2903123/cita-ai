// Órdenes de servicio simuladas. Imita las reglas de la API real (spec 011): vehículo activo y cita del mismo
// propietario, etapas de una en una (409 TRANSICION_INVALIDA), cancelación con motivo y sin cobros activos
// (409 ORDEN_CON_COBROS), entrega con saldo solo con autorización del admin (409 ENTREGA_CON_SALDO), líneas
// editables hasta `en_reparacion` (409 COTIZACION_CONGELADA) y total nunca por debajo de los cobros (SALDO_EXCEDIDO).
// Vive en memoria hasta recargar.

import type {
  OrderLine,
  OrderLineInput,
  OrderLineUpdate,
  OrderStatusInput,
  WorkOrder,
} from "@/modules/orders/types";
import {
  activeLinesTotal,
  canEditOrderLines,
  canTransitionOrder,
  ORDER_LIMITS,
} from "@/modules/orders/types";
import { ApiError } from "@/utils/errors";
import { getMockAppointment } from "./appointments";
import { getMockStaff } from "./staffAvailability";
import { getMockVehicle } from "./vehicles";
import { listMockOrderPayments } from "./billing";

export interface MockOrdersContext {
  tenantId: string;
  actorId: string | null;
  isAdmin: boolean;
}

interface OrderRecord extends WorkOrder {
  paidMxn: number;
}

interface State {
  orders: OrderRecord[];
  sequence: number;
  lineSequence: number;
}

const stores = new Map<string, State>();

function seed(tenantId: string): State {
  const state: State = { orders: [], sequence: 100, lineSequence: 100 };
  if (tenantId !== "taller-mecanico") return state;
  state.orders = [
    {
      id: "o1",
      vehicleId: "v1",
      status: "listo",
      lines: [
        { id: "l1", type: "refaccion", description: "ACEITE SINTÉTICO 5W-30", quantity: 1, unitPriceMxn: 850, active: true },
        { id: "l2", type: "mano_de_obra", description: "CAMBIO DE ACEITE Y FILTRO", quantity: 1, unitPriceMxn: 300, active: true },
      ],
      totalMxn: 1150,
      balanceMxn: 1150,
      paidMxn: 0,
      createdAt: "2026-12-04T09:10:00-06:00",
    },
    {
      id: "o2",
      vehicleId: "v2",
      professionalId: "st2",
      status: "en_reparacion",
      lines: [
        { id: "l3", type: "refaccion", description: "FARO DELANTERO IZQUIERDO", quantity: 1, unitPriceMxn: 1800, active: true },
        { id: "l4", type: "mano_de_obra", description: "CAMBIO DE FARO Y REVISIÓN ELÉCTRICA", quantity: 1, unitPriceMxn: 400, active: true },
      ],
      totalMxn: 2200,
      balanceMxn: 2200,
      paidMxn: 0,
      createdAt: "2026-12-05T11:30:00-06:00",
    },
    {
      id: "o3",
      vehicleId: "v3",
      professionalId: "st1",
      status: "diagnostico",
      lines: [{ id: "l5", type: "mano_de_obra", description: "DIAGNÓSTICO GENERAL", quantity: 1, unitPriceMxn: 350, active: true }],
      totalMxn: 350,
      balanceMxn: 350,
      paidMxn: 0,
      createdAt: "2026-12-07T08:45:00-06:00",
    },
    {
      id: "o4",
      vehicleId: "v4",
      status: "entregado",
      lines: [
        { id: "l6", type: "refaccion", description: "JUEGO DE BALATAS DELANTERAS", quantity: 1, unitPriceMxn: 1200, active: true },
        { id: "l7", type: "mano_de_obra", description: "CAMBIO DE BALATAS", quantity: 1, unitPriceMxn: 500, active: true },
      ],
      totalMxn: 1700,
      balanceMxn: 0,
      paidMxn: 1700,
      createdAt: "2026-11-20T10:00:00-06:00",
    },
    {
      id: "o5",
      vehicleId: "v1",
      status: "cancelado",
      lines: [],
      totalMxn: 0,
      balanceMxn: 0,
      paidMxn: 0,
      cancelReason: "EL CLIENTE DECIDIÓ NO REPARAR",
      createdAt: "2026-11-28T16:20:00-06:00",
    },
  ];
  return state;
}

function state(tenantId: string): State {
  let current = stores.get(tenantId);
  if (!current) {
    current = seed(tenantId);
    stores.set(tenantId, current);
  }
  return current;
}

const notFound = () => new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
const invalid = (fields: Record<string, string>) =>
  new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", fields);
const invalidTransition = () =>
  new ApiError("Esta orden no puede pasar a esa etapa. Avanza o retrocede una etapa a la vez.", 409, "TRANSICION_INVALIDA");
const frozenQuote = () =>
  new ApiError("La cotización ya está cerrada. Solo se puede cotizar antes de que el vehículo esté listo.", 409, "COTIZACION_CONGELADA");

function copyLine(line: OrderLine): OrderLine {
  return { ...line };
}

function copyOrder(order: OrderRecord): WorkOrder {
  const { paidMxn: _paid, ...rest } = order;
  return { ...rest, lines: order.lines.map(copyLine) };
}

function findOrder(tenantId: string, id: string): OrderRecord {
  const order = state(tenantId).orders.find((o) => o.id === id);
  if (!order) throw notFound();
  return order;
}

function recalc(order: OrderRecord): void {
  order.totalMxn = activeLinesTotal(order.lines);
  order.balanceMxn = order.totalMxn - order.paidMxn;
}

function pendingPayments(tenantId: string, orderId: string): number {
  return listMockOrderPayments(tenantId, orderId)
    .filter((p) => p.status === "pending")
    .reduce((sum, p) => sum + p.amountMxn, 0);
}

function nextId(s: State, prefix: "o" | "l"): string {
  if (prefix === "o") {
    s.sequence += 1;
    return `o${s.sequence}`;
  }
  s.lineSequence += 1;
  return `l${s.lineSequence}`;
}

function checkDescription(fields: Record<string, string>, value: string) {
  if (!value.trim()) fields.descripcion = "Escribe qué se cobra en esta línea.";
  else if (value.trim().length > ORDER_LIMITS.description) fields.descripcion = `Usa ${ORDER_LIMITS.description} caracteres o menos.`;
}

function validateLine(input: OrderLineInput): void {
  const fields: Record<string, string> = {};
  checkDescription(fields, input.description);
  if (!Number.isInteger(input.quantity) || input.quantity < ORDER_LIMITS.minQuantity) {
    fields.cantidad = "La cantidad debe ser 1 o más.";
  }
  if (!Number.isInteger(input.unitPriceMxn) || input.unitPriceMxn < ORDER_LIMITS.minPriceMxn) {
    fields.precioUnitarioMxn = "Escribe un precio de $0 o más.";
  }
  if (Object.keys(fields).length > 0) throw invalid(fields);
}

export function listMockOrders(tenantId: string, params: { status?: string | null; vehicleId?: string | null }): WorkOrder[] {
  return state(tenantId).orders
    .filter((o) => !params.status || o.status === params.status)
    .filter((o) => !params.vehicleId || o.vehicleId === params.vehicleId)
    .sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }))
    .map(copyOrder);
}

export function getMockOrder(tenantId: string, id: string): WorkOrder {
  return copyOrder(findOrder(tenantId, id));
}

export function createMockOrder(ctx: MockOrdersContext, input: { vehicleId: string; appointmentId: string | null; professionalId: string | null }): WorkOrder {
  const vehicle = getMockVehicle(ctx.tenantId, input.vehicleId);
  const fields: Record<string, string> = {};
  if (!vehicle.active) fields.vehiculoId = "Ese vehículo está dado de baja; reactívalo antes de abrir una orden.";
  if (input.appointmentId) {
    const appointment = getMockAppointment(ctx.tenantId, input.appointmentId);
    if (!appointment || appointment.customerId !== vehicle.customerId) {
      fields.citaId = "Esa cita no es del propietario del vehículo.";
    }
  }
  if (input.professionalId) {
    const staff = getMockStaff(ctx.tenantId).find((s) => s.id === input.professionalId);
    if (!staff || !staff.active) fields.profesionalId = "Ese mecánico no está disponible.";
  }
  if (Object.keys(fields).length > 0) throw invalid(fields);

  const s = state(ctx.tenantId);
  const order: OrderRecord = {
    id: nextId(s, "o"),
    vehicleId: input.vehicleId,
    ...(input.appointmentId ? { appointmentId: input.appointmentId } : {}),
    ...(input.professionalId ? { professionalId: input.professionalId } : {}),
    status: "recibido",
    lines: [],
    totalMxn: 0,
    balanceMxn: 0,
    paidMxn: 0,
    createdAt: new Date().toISOString(),
  };
  s.orders.push(order);
  return copyOrder(order);
}

export function changeMockOrderStatus(ctx: MockOrdersContext, id: string, input: OrderStatusInput): WorkOrder {
  const order = findOrder(ctx.tenantId, id);
  const reason = input.reason?.trim() ?? "";

  if (input.status === "cancelado" && !reason) {
    throw invalid({ motivo: "Escribe el motivo de la cancelación." });
  }
  if (!canTransitionOrder(order.status, input.status)) throw invalidTransition();

  if (input.status === "cancelado") {
    const activePayments = listMockOrderPayments(ctx.tenantId, id).filter((p) => p.status !== "cancelled");
    if (activePayments.length > 0) {
      const paid = activePayments.filter((p) => p.status === "paid").reduce((sum, p) => sum + p.amountMxn, 0);
      throw new ApiError(
        `Esta orden tiene cobros activos (${paid > 0 ? `$${paid} pagados` : "pendientes"}). Anúlalos antes de cancelarla.`,
        409,
        "ORDEN_CON_COBROS",
      );
    }
  }

  const deliverWithBalance = order.status === "listo" && input.status === "entregado" && order.balanceMxn > 0;
  if (deliverWithBalance) {
    if (!input.authorizeDeliveryWithBalance) {
      throw new ApiError(
        `Este vehículo tiene $${order.balanceMxn} pendientes. Registra el pago o autoriza la entrega con saldo.`,
        409,
        "ENTREGA_CON_SALDO",
      );
    }
    if (!ctx.isAdmin) {
      throw new ApiError("Solo el dueño del negocio puede autorizar una entrega con saldo pendiente.", 403, "SIN_PERMISO");
    }
    if (!reason) throw invalid({ motivo: "Escribe el motivo de la entrega con saldo." });
    order.deliveryAuthorizedBy = ctx.actorId ?? undefined;
    order.deliveryAuthorizedAt = new Date().toISOString();
  }

  order.status = input.status;
  if (input.status === "cancelado") order.cancelReason = reason;
  return copyOrder(order);
}

export function addMockOrderLine(ctx: MockOrdersContext, id: string, input: OrderLineInput): WorkOrder {
  const order = findOrder(ctx.tenantId, id);
  if (!canEditOrderLines(order.status)) throw frozenQuote();
  validateLine(input);
  const s = state(ctx.tenantId);
  order.lines.push({
    id: nextId(s, "l"),
    type: input.type,
    description: input.description.trim(),
    quantity: input.quantity,
    unitPriceMxn: input.unitPriceMxn,
    active: true,
  });
  recalc(order);
  return copyOrder(order);
}

export function updateMockOrderLine(ctx: MockOrdersContext, id: string, lineId: string, input: OrderLineUpdate): WorkOrder {
  const order = findOrder(ctx.tenantId, id);
  if (!canEditOrderLines(order.status)) throw frozenQuote();
  const line = order.lines.find((l) => l.id === lineId);
  if (!line) throw notFound();

  const next: OrderLine = {
    ...line,
    ...(input.description !== undefined ? { description: input.description.trim() } : {}),
    ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
    ...(input.unitPriceMxn !== undefined ? { unitPriceMxn: input.unitPriceMxn } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
  };
  validateLine({ type: next.type, description: next.description, quantity: next.quantity, unitPriceMxn: next.unitPriceMxn });

  const nextTotal = activeLinesTotal(order.lines.map((l) => (l.id === lineId ? next : l)));
  const activePayments = order.paidMxn + pendingPayments(ctx.tenantId, id);
  if (nextTotal < activePayments) {
    throw new ApiError(
      `El total no puede quedar por debajo de los cobros registrados ($${activePayments}). Anula un cobro primero.`,
      409,
      "SALDO_EXCEDIDO",
    );
  }

  Object.assign(line, next);
  recalc(order);
  return copyOrder(order);
}

/** Cobro pagado o anulado sobre una orden: ajusta lo pagado y su saldo. */
export function adjustMockOrderPaid(tenantId: string, id: string, deltaMxn: number): void {
  const order = state(tenantId).orders.find((o) => o.id === id);
  if (!order) return;
  order.paidMxn = Math.max(0, order.paidMxn + deltaMxn);
  recalc(order);
}

/** Una orden no final impide dar de baja el vehículo (409 CONFLICTO). */
export function hasOpenMockOrdersForVehicle(tenantId: string, vehicleId: string): boolean {
  return state(tenantId).orders.some(
    (o) => o.vehicleId === vehicleId && o.status !== "entregado" && o.status !== "cancelado",
  );
}
