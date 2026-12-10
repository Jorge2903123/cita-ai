// Traducción del contrato v1 de cobros (spec 009) a los tipos internos. Funciones puras.

import type {
  AppointmentBalance,
  BillingSummary,
  PaymentInput,
  PaymentMethod,
  PaymentPage,
  PaymentRecord,
  PaymentStatus,
} from "@/modules/billing/types";
import { todayInZone, toZoned } from "@/utils/timezone";
import type { CobroEntradaV1, CobroV1, EstadoCobroV1, MetodoPagoV1, PaginaV1, SaldoV1 } from "@/types/api";

const METHOD_BY_METODO: Record<MetodoPagoV1, PaymentMethod> = { efectivo: "cash", tarjeta: "card", transferencia: "transfer" };
const METODO_BY_METHOD: Record<PaymentMethod, MetodoPagoV1> = { cash: "efectivo", card: "tarjeta", transfer: "transferencia" };
const STATUS_BY_ESTADO: Record<EstadoCobroV1, PaymentStatus> = { pendiente: "pending", pagado: "paid", cancelado: "cancelled" };
const ESTADO_BY_STATUS: Record<PaymentStatus, EstadoCobroV1> = { pending: "pendiente", paid: "pagado", cancelled: "cancelado" };

export function toPaymentMethod(metodo: MetodoPagoV1): PaymentMethod {
  return METHOD_BY_METODO[metodo] ?? "cash";
}

export function toMetodoPago(method: PaymentMethod): MetodoPagoV1 {
  return METODO_BY_METHOD[method];
}

export function toPaymentStatus(estado: EstadoCobroV1): PaymentStatus {
  return STATUS_BY_ESTADO[estado] ?? "pending";
}

export function toEstadoCobro(status: PaymentStatus): EstadoCobroV1 {
  return ESTADO_BY_STATUS[status];
}

export function toPaymentRecord(cobro: CobroV1): PaymentRecord {
  return {
    id: String(cobro.id),
    ...(cobro.citaId != null ? { appointmentId: String(cobro.citaId) } : {}),
    ...(cobro.ordenId != null ? { orderId: String(cobro.ordenId) } : {}),
    amountMxn: cobro.montoMxn,
    method: toPaymentMethod(cobro.metodo),
    status: toPaymentStatus(cobro.estado),
    ...(cobro.motivoAnulacion ? { cancelReason: cobro.motivoAnulacion } : {}),
    ...(cobro.pagadoEn ? { paidAt: cobro.pagadoEn } : {}),
    createdAt: cobro.creacion ?? cobro.pagadoEn ?? "",
  };
}

export function toPaymentPage(page: PaginaV1<CobroV1>): PaymentPage {
  return {
    items: page.data.map(toPaymentRecord),
    total: page.total,
    page: page.page,
    pages: Math.max(1, page.pages),
  };
}

export function toCobroBody(input: PaymentInput): CobroEntradaV1 {
  return {
    ...(input.orderId ? { ordenId: Number(input.orderId) } : { citaId: Number(input.appointmentId) }),
    montoMxn: Math.round(input.amountMxn),
    metodo: toMetodoPago(input.method),
    estado: input.status === "pending" ? "pendiente" : "pagado",
  };
}

export function toAppointmentBalance(saldo: SaldoV1): AppointmentBalance {
  return {
    totalMxn: saldo.totalMxn,
    paidMxn: saldo.pagadoMxn,
    pendingMxn: saldo.pendienteMxn,
    balanceMxn: saldo.saldoMxn,
    availableMxn: saldo.disponibleMxn,
  };
}

/**
 * Métricas de la caja. "Cobrado hoy": cobros pagados cuyo `pagadoEn` cae hoy en la zona del negocio, dentro de los
 * cobros recientes que se leyeron. "Pendiente": la suma de los cobros pendientes leídos.
 */
export function toBillingSummary(recent: PaymentRecord[], pending: PaymentRecord[], timeZone: string | undefined): BillingSummary {
  const today = todayInZone(timeZone);
  const paidToday = recent.filter((p) => p.status === "paid" && p.paidAt && toZoned(p.paidAt, timeZone).date === today);
  return {
    collectedTodayMxn: paidToday.reduce((sum, p) => sum + p.amountMxn, 0),
    paidTodayCount: paidToday.length,
    pendingMxn: pending.reduce((sum, p) => sum + p.amountMxn, 0),
    pendingCount: pending.length,
  };
}
