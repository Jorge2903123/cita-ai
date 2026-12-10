// Órdenes de servicio del taller (spec 011). Las vistas solo ven estos tipos, nunca el contrato.

import type { BadgeTone } from "@/components/ui/Badge";

export const ORDER_STATUSES = [
  "recibido",
  "diagnostico",
  "cotizado",
  "en_reparacion",
  "listo",
  "entregado",
  "cancelado",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  recibido: "Recibido",
  diagnostico: "Diagnóstico",
  cotizado: "Cotizado",
  en_reparacion: "En reparación",
  listo: "Listo",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export const ORDER_STATUS_TONES: Record<OrderStatus, BadgeTone> = {
  recibido: "neutral",
  diagnostico: "info",
  cotizado: "warning",
  en_reparacion: "brand",
  listo: "success",
  entregado: "success",
  cancelado: "danger",
};

/** Etapas lineales: solo se avanza o retrocede un paso. */
export const ORDER_FLOW: readonly OrderStatus[] = [
  "recibido",
  "diagnostico",
  "cotizado",
  "en_reparacion",
  "listo",
  "entregado",
];

/** `entregado` y `cancelado` son finales. */
export const FINAL_ORDER_STATUSES: readonly OrderStatus[] = ["entregado", "cancelado"];

/** Solo se agregan o editan líneas mientras la orden está entre `recibido` y `en_reparacion`. */
export const EDITABLE_LINES_STATUSES: readonly OrderStatus[] = [
  "recibido",
  "diagnostico",
  "cotizado",
  "en_reparacion",
];

export function isOrderFinal(status: OrderStatus): boolean {
  return FINAL_ORDER_STATUSES.includes(status);
}

export function canEditOrderLines(status: OrderStatus): boolean {
  return EDITABLE_LINES_STATUSES.includes(status);
}

/** Un paso adelante o atrás; `cancelado` desde cualquier etapa no final. */
export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to || isOrderFinal(from)) return false;
  if (to === "cancelado") return true;
  const index = ORDER_FLOW.indexOf(from);
  const target = ORDER_FLOW.indexOf(to);
  return index >= 0 && target >= 0 && Math.abs(target - index) === 1;
}

export function nextOrderStatus(status: OrderStatus): OrderStatus | null {
  const index = ORDER_FLOW.indexOf(status);
  return index >= 0 && index < ORDER_FLOW.length - 1 ? ORDER_FLOW[index + 1] ?? null : null;
}

export function previousOrderStatus(status: OrderStatus): OrderStatus | null {
  const index = ORDER_FLOW.indexOf(status);
  return index > 0 ? ORDER_FLOW[index - 1] ?? null : null;
}

export type OrderLineType = "refaccion" | "mano_de_obra";

export const LINE_TYPE_LABELS: Record<OrderLineType, string> = {
  refaccion: "Refacción",
  mano_de_obra: "Mano de obra",
};

export interface OrderLine {
  id: string;
  type: OrderLineType;
  description: string;
  quantity: number;
  unitPriceMxn: number;
  /** `false`: quitada del total, pero se conserva. */
  active: boolean;
}

export interface WorkOrder {
  id: string;
  vehicleId: string;
  appointmentId?: string;
  professionalId?: string;
  status: OrderStatus;
  /** Activas e inactivas, en orden de alta. */
  lines: OrderLine[];
  /** Suma de las líneas activas. */
  totalMxn: number;
  /** `totalMxn` − cobros pagados. */
  balanceMxn: number;
  cancelReason?: string;
  deliveryAuthorizedBy?: string;
  deliveryAuthorizedAt?: string;
  /** Instante ISO. */
  createdAt?: string;
}

export interface OrderInput {
  vehicleId: string;
  appointmentId: string | null;
  professionalId: string | null;
}

export interface OrderLineInput {
  type: OrderLineType;
  description: string;
  quantity: number;
  unitPriceMxn: number;
}

export interface OrderLineUpdate {
  description?: string;
  quantity?: number;
  unitPriceMxn?: number;
  active?: boolean;
}

export interface OrderStatusInput {
  status: OrderStatus;
  /** Obligatorio al cancelar y al autorizar la entrega con saldo. */
  reason?: string;
  /** Solo admin (`ordenes:entregar_con_saldo`). */
  authorizeDeliveryWithBalance?: boolean;
}

/** Saldo de una orden. `availableMxn`: lo que aún se puede cobrar sin rebasar el total. */
export interface OrderBalance {
  totalMxn: number;
  paidMxn: number;
  pendingMxn: number;
  balanceMxn: number;
  availableMxn: number;
}

/** Límites del contrato. */
export const ORDER_LIMITS = {
  description: 200,
  reason: 500,
  minQuantity: 1,
  minPriceMxn: 0,
} as const;

export function lineTotal(line: Pick<OrderLine, "quantity" | "unitPriceMxn">): number {
  return line.quantity * line.unitPriceMxn;
}

export function activeLinesTotal(lines: readonly OrderLine[]): number {
  return lines.filter((line) => line.active).reduce((sum, line) => sum + lineTotal(line), 0);
}
