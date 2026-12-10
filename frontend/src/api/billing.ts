import { APP_ENV } from "@/config/env";
import type {
  AppointmentBalance,
  BillingSummary,
  PaymentInput,
  PaymentPage,
  PaymentRecord,
  PaymentStatus,
} from "@/modules/billing/types";
import type { OrderBalance } from "@/modules/orders/types";
import type { CobroV1, PaginaV1, SaldoV1 } from "@/types/api";
import { addDays, todayInZone, toZoned } from "@/utils/timezone";
import {
  toAppointmentBalance,
  toBillingSummary,
  toCobroBody,
  toEstadoCobro,
  toPaymentPage,
  toPaymentRecord,
} from "./adapters/billing";
import { toOrderBalance } from "./adapters/orders";
import type { AppointmentsContext } from "./appointments";
import { apiClient } from "./client";
import {
  cancelMockPayment,
  createMockPayment,
  getMockBalance,
  getMockBillingSummary,
  getMockOrderBalance,
  listMockAppointmentPayments,
  listMockOrderPayments,
  listMockPayments,
  markMockPaymentPaid,
} from "./mock/billing";
import { wait } from "./mock/shared";

// La caja es solo de admin: el staff no tiene ningún permiso `cobros:*` por defecto.

const PAGE_SIZE = 20;
const SUMMARY_PAGE_SIZE = 100; // máximo de `perPage`
const SUMMARY_MAX_PAGES = 5;
const SUMMARY_LOOKBACK_DAYS = 30;

/**
 * Historial, más recientes primero (por fecha de registro). `status` filtra en la API.
 * `GET /cobros` (operationId `listarCobros`, permiso `cobros:read`).
 */
export async function listPayments(
  ctx: AppointmentsContext,
  params: { status?: PaymentStatus; page: number },
): Promise<PaymentPage> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return listMockPayments(ctx.tenantId, params);
  }

  const { data } = await apiClient.get<PaginaV1<CobroV1>>("/cobros", {
    params: { ...(params.status ? { estado: toEstadoCobro(params.status) } : {}), page: params.page, perPage: PAGE_SIZE },
  });
  return toPaymentPage(data);
}

async function fetchPages(
  params: Record<string, string>,
  stopWhen: (items: PaymentRecord[]) => boolean,
): Promise<PaymentRecord[]> {
  const result: PaymentRecord[] = [];
  for (let page = 1; page <= SUMMARY_MAX_PAGES; page += 1) {
    const { data } = await apiClient.get<PaginaV1<CobroV1>>("/cobros", {
      params: { ...params, page, perPage: SUMMARY_PAGE_SIZE },
    });
    const items = data.data.map(toPaymentRecord);
    result.push(...items);
    if (page >= data.pages || items.length === 0 || stopWhen(items)) break;
  }
  return result;
}

/**
 * Métricas de la caja. La API no filtra por fecha, así que se leen páginas de 100:
 * - "Cobrado hoy": cobros registrados en los últimos 30 días cuyo pago fue hoy (hasta 500 cobros).
 * - "Pendiente": cobros con `estado=pendiente` (hasta 500).
 * [SUPUESTO] Un cobro registrado hace más de 30 días y pagado hoy no cuenta en "Cobrado hoy".
 */
export async function getBillingSummary(ctx: AppointmentsContext): Promise<BillingSummary> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockBillingSummary(ctx.tenantId);
  }

  const oldest = addDays(todayInZone(ctx.timeZone), -SUMMARY_LOOKBACK_DAYS);
  const isOlder = (p: PaymentRecord) => Boolean(p.createdAt) && toZoned(p.createdAt, ctx.timeZone).date < oldest;
  const [recent, pending] = await Promise.all([
    fetchPages({}, (items) => items.some(isOlder)),
    fetchPages({ estado: "pendiente" }, () => false),
  ]);
  return toBillingSummary(recent, pending, ctx.timeZone);
}

/**
 * Cobro ligado a una cita. Rebasa lo que falta por pagar → 409 `SALDO_EXCEDIDO`; cita cancelada → 409 `CONFLICTO`.
 * `POST /cobros` (operationId `registrarCobro`, permiso `cobros:create`).
 */
export async function createPayment(ctx: AppointmentsContext, input: PaymentInput): Promise<PaymentRecord> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockPayment(ctx.tenantId, input);
  }

  const { data } = await apiClient.post<CobroV1>("/cobros", toCobroBody(input));
  return toPaymentRecord(data);
}

/** Solo desde pendiente (si no → 409 `TRANSICION_INVALIDA`). `POST /cobros/{id}/pagar` (`marcarCobroPagado`, `cobros:pagar`). */
export async function markPaymentPaid(ctx: AppointmentsContext, id: string): Promise<PaymentRecord> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return markMockPaymentPaid(ctx.tenantId, id);
  }

  const { data } = await apiClient.post<CobroV1>(`/cobros/${encodeURIComponent(id)}/pagar`);
  return toPaymentRecord(data);
}

/**
 * Anula un cobro pendiente o pagado; el motivo es obligatorio (3 a 500 letras). Nunca se borra y libera su monto.
 * `POST /cobros/{id}/anular` (operationId `anularCobro`, permiso `cobros:anular`).
 */
export async function cancelPayment(ctx: AppointmentsContext, id: string, reason: string): Promise<PaymentRecord> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return cancelMockPayment(ctx.tenantId, id, reason);
  }

  const { data } = await apiClient.post<CobroV1>(`/cobros/${encodeURIComponent(id)}/anular`, { motivo: reason.trim() });
  return toPaymentRecord(data);
}

/** `GET /citas/{id}/saldo` (operationId `saldoCita`, permiso `cobros:read`). */
export async function getAppointmentBalance(ctx: AppointmentsContext, appointmentId: string): Promise<AppointmentBalance> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return getMockBalance(ctx.tenantId, appointmentId);
  }

  const { data } = await apiClient.get<SaldoV1>(`/citas/${encodeURIComponent(appointmentId)}/saldo`);
  return toAppointmentBalance(data);
}

/** `GET /ordenes/{id}/saldo` (operationId `saldoOrden`, permiso `cobros:read`). */
export async function getOrderBalance(ctx: AppointmentsContext, orderId: string): Promise<OrderBalance> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return getMockOrderBalance(ctx.tenantId, orderId);
  }

  const { data } = await apiClient.get<SaldoV1>(`/ordenes/${encodeURIComponent(orderId)}/saldo`);
  return toOrderBalance(data);
}

/**
 * Todos los cobros de una orden (detalle), más recientes primero. Una página de 100: una orden no junta tantos.
 * `GET /cobros?ordenId=` (operationId `listarCobros`, permiso `cobros:read`).
 */
export async function listOrderPayments(ctx: AppointmentsContext, orderId: string): Promise<PaymentRecord[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return listMockOrderPayments(ctx.tenantId, orderId);
  }

  const { data } = await apiClient.get<PaginaV1<CobroV1>>("/cobros", {
    params: { ordenId: Number(orderId), page: 1, perPage: SUMMARY_PAGE_SIZE },
  });
  return data.data.map(toPaymentRecord);
}

/**
 * Todos los cobros de una cita (detalle de la cita), más recientes primero. Una página de 100: una cita no junta tantos.
 * `GET /cobros?citaId=` (operationId `listarCobros`, permiso `cobros:read`).
 */
export async function listAppointmentPayments(ctx: AppointmentsContext, appointmentId: string): Promise<PaymentRecord[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return listMockAppointmentPayments(ctx.tenantId, appointmentId);
  }

  const { data } = await apiClient.get<PaginaV1<CobroV1>>("/cobros", {
    params: { citaId: Number(appointmentId), page: 1, perPage: SUMMARY_PAGE_SIZE },
  });
  return data.data.map(toPaymentRecord);
}
