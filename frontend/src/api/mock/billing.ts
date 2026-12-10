// Caja simulada. Imita las reglas de la API real (spec 009): cada cobro cuelga de una cita, la suma de cobros
// activos no rebasa el precio de la cita (409 SALDO_EXCEDIDO), no se cobra una cita cancelada (409), "marcar pagado"
// solo desde pendiente y anular exige motivo (nunca se borra). Vive en memoria hasta recargar.

import type {
  AppointmentBalance,
  BillingSummary,
  PaymentInput,
  PaymentPage,
  PaymentRecord,
  PaymentStatus,
} from "@/modules/billing/types";
import { ApiError } from "@/utils/errors";
import { todayInZone } from "@/utils/timezone";
import { toBillingSummary } from "@/api/adapters/billing";
import { getMockAppointment, listMockAppointments } from "./appointments";
import { adjustMockOrderPaid, getMockOrder } from "./orders";

const PAGE_SIZE = 20;
const stores = new Map<string, PaymentRecord[]>();
let sequence = 100;

function seed(tenantId: string): PaymentRecord[] {
  const today = todayInZone(undefined);
  const appointments = listMockAppointments(tenantId, { from: today, to: today });
  const records: PaymentRecord[] = [];
  const at = (time: string) => new Date(`${today}T${time}:00`).toISOString();
  const completed = appointments.filter((a) => a.status === "completed" && a.priceMxn);
  completed.forEach((a, index) => {
    records.push({
      id: `p${records.length + 1}`,
      appointmentId: a.id,
      amountMxn: a.priceMxn ?? 0,
      method: index % 2 === 0 ? "cash" : "card",
      status: "paid",
      paidAt: at(a.end),
      createdAt: at(a.end),
    });
  });
  const confirmed = appointments.filter((a) => a.status === "confirmed" && a.priceMxn);
  const [first, second] = confirmed;
  if (first) {
    records.push({ id: `p${records.length + 1}`, appointmentId: first.id, amountMxn: Math.round((first.priceMxn ?? 0) / 2), method: "transfer", status: "pending", createdAt: at(first.start) });
  }
  if (second) {
    records.push({
      id: `p${records.length + 1}`, appointmentId: second.id, amountMxn: second.priceMxn ?? 0, method: "cash", status: "cancelled",
      cancelReason: "SE REGISTRÓ DOS VECES", createdAt: at(second.start),
    });
  }
  if (tenantId === "taller-mecanico") {
    // Cobros de ejemplo de las órdenes sembradas en `mock/orders.ts`.
    records.push({
      id: `p${records.length + 1}`, orderId: "o4", amountMxn: 1700, method: "cash", status: "paid",
      paidAt: "2026-11-20T12:00:00-06:00", createdAt: "2026-11-20T12:00:00-06:00",
    });
    records.push({
      id: `p${records.length + 1}`, orderId: "o2", amountMxn: 800, method: "transfer", status: "pending",
      createdAt: "2026-12-05T12:00:00-06:00",
    });
  }
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function store(tenantId: string): PaymentRecord[] {
  let items = stores.get(tenantId);
  if (!items) {
    items = seed(tenantId);
    stores.set(tenantId, items);
  }
  return items;
}

const copy = (p: PaymentRecord): PaymentRecord => ({ ...p });

function notFound(): ApiError {
  return new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
}

function invalidTransition(): ApiError {
  return new ApiError("Este cobro ya no se puede cambiar así.", 409, "TRANSICION_INVALIDA");
}

/** Más recientes primero (como la API). `status` filtra en el "servidor". */
export function listMockPayments(tenantId: string, params: { status?: PaymentStatus; page: number }): PaymentPage {
  const matches = store(tenantId).filter((p) => !params.status || p.status === params.status);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const start = (params.page - 1) * PAGE_SIZE;
  return { items: matches.slice(start, start + PAGE_SIZE).map(copy), total: matches.length, page: params.page, pages };
}

/** Cobros de una cita, más recientes primero (como `listarCobros?citaId=`). */
export function listMockAppointmentPayments(tenantId: string, appointmentId: string): PaymentRecord[] {
  return store(tenantId).filter((p) => p.appointmentId === appointmentId).map(copy);
}

export function getMockBalance(tenantId: string, appointmentId: string): AppointmentBalance {
  const appointment = getMockAppointment(tenantId, appointmentId);
  if (!appointment) throw notFound();
  const active = store(tenantId).filter((p) => p.appointmentId === appointmentId && p.status !== "cancelled");
  const total = appointment.priceMxn ?? 0;
  const paid = active.filter((p) => p.status === "paid").reduce((sum, p) => sum + p.amountMxn, 0);
  const pending = active.filter((p) => p.status === "pending").reduce((sum, p) => sum + p.amountMxn, 0);
  return { totalMxn: total, paidMxn: paid, pendingMxn: pending, balanceMxn: total - paid, availableMxn: Math.max(0, total - paid - pending) };
}

export function createMockPayment(tenantId: string, input: PaymentInput): PaymentRecord {
  if (!Number.isInteger(input.amountMxn) || input.amountMxn < 1) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", { montoMxn: "El monto debe ser de al menos $1." });
  }
  if (input.orderId) {
    const order = getMockOrder(tenantId, input.orderId);
    if (order.status === "cancelado") {
      throw new ApiError("No se puede cobrar una orden cancelada.", 409, "CONFLICTO");
    }
    const { availableMxn } = getMockOrderBalance(tenantId, input.orderId);
    if (input.amountMxn > availableMxn) {
      throw new ApiError(`El cobro supera lo que falta por pagar ($${availableMxn}).`, 409, "SALDO_EXCEDIDO");
    }
    sequence += 1;
    const now = new Date().toISOString();
    const record: PaymentRecord = {
      id: `p${sequence}`,
      orderId: input.orderId,
      amountMxn: input.amountMxn,
      method: input.method,
      status: input.status,
      ...(input.status === "paid" ? { paidAt: now } : {}),
      createdAt: now,
    };
    store(tenantId).unshift(record);
    if (input.status === "paid") adjustMockOrderPaid(tenantId, input.orderId, input.amountMxn);
    return copy(record);
  }

  const appointment = getMockAppointment(tenantId, input.appointmentId ?? "");
  if (!appointment) throw notFound();
  if (appointment.status === "cancelled") {
    throw new ApiError("No se puede cobrar una cita cancelada.", 409, "CONFLICTO");
  }
  const { availableMxn } = getMockBalance(tenantId, appointment.id);
  if (input.amountMxn > availableMxn) {
    throw new ApiError(`El cobro supera lo que falta por pagar ($${availableMxn}).`, 409, "SALDO_EXCEDIDO");
  }
  sequence += 1;
  const now = new Date().toISOString();
  const record: PaymentRecord = {
    id: `p${sequence}`,
    appointmentId: appointment.id,
    amountMxn: input.amountMxn,
    method: input.method,
    status: input.status,
    ...(input.status === "paid" ? { paidAt: now } : {}),
    createdAt: now,
  };
  store(tenantId).unshift(record);
  return copy(record);
}

export function markMockPaymentPaid(tenantId: string, id: string): PaymentRecord {
  const item = store(tenantId).find((p) => p.id === id);
  if (!item) throw notFound();
  if (item.status !== "pending") throw invalidTransition();
  item.status = "paid";
  item.paidAt = new Date().toISOString();
  if (item.orderId) adjustMockOrderPaid(tenantId, item.orderId, item.amountMxn);
  return copy(item);
}

export function cancelMockPayment(tenantId: string, id: string, reason: string): PaymentRecord {
  const item = store(tenantId).find((p) => p.id === id);
  if (!item) throw notFound();
  const motivo = reason.trim();
  if (motivo.length < 3) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", { motivo: "Escribe un motivo de al menos 3 letras." });
  }
  if (item.status === "cancelled") throw invalidTransition();
  const wasPaid = item.status === "paid";
  item.status = "cancelled";
  item.cancelReason = motivo;
  if (wasPaid && item.orderId) adjustMockOrderPaid(tenantId, item.orderId, -item.amountMxn);
  return copy(item);
}

/** Cobros de una orden, más recientes primero (como `listarCobros?ordenId=`). */
export function listMockOrderPayments(tenantId: string, orderId: string): PaymentRecord[] {
  return store(tenantId).filter((p) => p.orderId === orderId).map(copy);
}

/** Saldo de una orden: pagado = total − saldo; pendiente de los cobros activos; disponible = total − pagado − pendiente. */
export function getMockOrderBalance(tenantId: string, orderId: string): AppointmentBalance {
  const order = getMockOrder(tenantId, orderId);
  const active = listMockOrderPayments(tenantId, orderId).filter((p) => p.status !== "cancelled");
  const paid = order.totalMxn - order.balanceMxn;
  const pending = active.filter((p) => p.status === "pending").reduce((sum, p) => sum + p.amountMxn, 0);
  return {
    totalMxn: order.totalMxn,
    paidMxn: paid,
    pendingMxn: pending,
    balanceMxn: order.balanceMxn,
    availableMxn: Math.max(0, order.totalMxn - paid - pending),
  };
}

export function getMockBillingSummary(tenantId: string): BillingSummary {
  return toBillingSummary(store(tenantId), store(tenantId).filter((p) => p.status === "pending"), undefined);
}
