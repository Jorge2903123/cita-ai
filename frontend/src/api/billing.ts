import { APP_ENV } from "@/config/env";
import type { PaymentRecord } from "@/modules/billing/types";
import { httpGet, httpPatch, httpPost, runMockTransport } from "./client";
import {
  adaptPaymentDto,
  type BillingSummaryDto,
  type CreatePaymentRequest,
  type ListPaymentsRequest,
  type PaymentDto,
  type PaymentMutationResponse,
  type UpdatePaymentStatusRequest,
} from "./contracts";
import { getMockPayments } from "./mock/billing";

const mockPaymentsStore: Record<string, PaymentRecord[]> = {};

function ensureMockPayments(tenantId: string): PaymentRecord[] {
  const existing = mockPaymentsStore[tenantId];
  if (existing) {
    return existing;
  }
  const seeded = [...getMockPayments(tenantId)];
  mockPaymentsStore[tenantId] = seeded;
  return seeded;
}

export async function listPayments(
  tenantId: string,
  filters: ListPaymentsRequest = {},
): Promise<PaymentRecord[]> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(120);
    const items = ensureMockPayments(tenantId);
    return items.filter((item) => {
      if (filters.date && item.date !== filters.date) {
        return false;
      }
      if (filters.method && item.method !== filters.method) {
        return false;
      }
      if (filters.status && item.status !== filters.status) {
        return false;
      }
      return true;
    });
  }

  const dtos = await httpGet<PaymentDto[]>(
    `/tenants/${encodeURIComponent(tenantId)}/payments`,
    { params: filters },
  );
  return dtos.map(adaptPaymentDto);
}

export async function createPayment(
  tenantId: string,
  payload: CreatePaymentRequest,
): Promise<PaymentMutationResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(150);
    const created: PaymentRecord = {
      id: `PAY-${Date.now().toString().slice(-5)}`,
      date: payload.date,
      concept: payload.concept,
      customerName: payload.customerName,
      method: payload.method,
      status: payload.status ?? "paid",
      amountMxn: payload.amountMxn,
    };
    const current = ensureMockPayments(tenantId);
    mockPaymentsStore[tenantId] = [created, ...current];
    return created;
  }

  const dto = await httpPost<PaymentDto, Record<string, unknown>>(
    `/tenants/${encodeURIComponent(tenantId)}/payments`,
    {
      date: payload.date,
      concept: payload.concept,
      customer_name: payload.customerName,
      method: payload.method,
      status: payload.status ?? "paid",
      amount_mxn: payload.amountMxn,
    },
  );
  return adaptPaymentDto(dto);
}

export async function updatePaymentStatus(
  tenantId: string,
  paymentId: string,
  payload: UpdatePaymentStatusRequest,
): Promise<PaymentMutationResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(130);
    const current = ensureMockPayments(tenantId);
    let updatedPayment: PaymentRecord | null = null;
    mockPaymentsStore[tenantId] = current.map((item) => {
      if (item.id !== paymentId) {
        return item;
      }
      updatedPayment = { ...item, status: payload.status };
      return updatedPayment;
    });

    if (!updatedPayment) {
      throw new Error("No se encontró el cobro solicitado.");
    }
    return updatedPayment;
  }

  const dto = await httpPatch<PaymentDto, UpdatePaymentStatusRequest>(
    `/tenants/${encodeURIComponent(tenantId)}/payments/${encodeURIComponent(paymentId)}`,
    payload,
  );
  return adaptPaymentDto(dto);
}

export async function getBillingSummary(
  tenantId: string,
  date: string,
): Promise<BillingSummaryDto> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(100);
    const items = ensureMockPayments(tenantId).filter(
      (item) => item.date === date,
    );
    const paidItems = items.filter((item) => item.status === "paid");
    return {
      date,
      total_paid_mxn: paidItems.reduce((acc, item) => acc + item.amountMxn, 0),
      paid_count: paidItems.length,
      pending_count: items.filter((item) => item.status === "pending").length,
      by_method: {
        cash: paidItems
          .filter((item) => item.method === "cash")
          .reduce((acc, item) => acc + item.amountMxn, 0),
        card: paidItems
          .filter((item) => item.method === "card")
          .reduce((acc, item) => acc + item.amountMxn, 0),
        transfer: paidItems
          .filter((item) => item.method === "transfer")
          .reduce((acc, item) => acc + item.amountMxn, 0),
      },
    };
  }

  return httpGet<BillingSummaryDto>(
    `/tenants/${encodeURIComponent(tenantId)}/billing/summary`,
    { params: { date } },
  );
}