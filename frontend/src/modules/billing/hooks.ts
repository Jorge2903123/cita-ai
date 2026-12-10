import { useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAppointment } from "@/api/appointments";
import {
  cancelPayment,
  createPayment,
  getAppointmentBalance,
  getBillingSummary,
  getOrderBalance,
  listAppointmentPayments,
  listOrderPayments,
  listPayments,
  markPaymentPaid,
} from "@/api/billing";
import { useAppointmentsContext } from "@/modules/appointments/hooks";
import type { Appointment } from "@/modules/appointments/types";
import type { OrderBalance } from "@/modules/orders/types";
import type { ApiError } from "@/utils/errors";
import type { PaymentInput, PaymentRecord, PaymentStatus } from "./types";

/** Tras registrar, pagar o anular: historial, métricas, saldos y el detalle de la orden. */
function useInvalidateBilling(tenantId: string) {
  const queryClient = useQueryClient();
  return () => {
    for (const part of ["list", "summary", "balance"]) {
      void queryClient.invalidateQueries({ queryKey: ["billing", tenantId, part] });
    }
    void queryClient.invalidateQueries({ queryKey: ["orders", tenantId] });
  };
}

/** Historial paginado (20 por página, "Cargar más"). */
export function usePaymentHistory(status: PaymentStatus | undefined) {
  const ctx = useAppointmentsContext();
  return useInfiniteQuery({
    queryKey: ["billing", ctx.tenantId, "list", status ?? "all"],
    queryFn: ({ pageParam }) => listPayments(ctx, { status, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    enabled: Boolean(ctx.tenantId),
    placeholderData: (previous) => previous,
  });
}

/** `enabled = false` para quien no tiene `cobros:read` (el staff), así no hay un 403. */
export function useBillingSummary(enabled = true) {
  const ctx = useAppointmentsContext();
  return useQuery({
    queryKey: ["billing", ctx.tenantId, "summary"],
    queryFn: () => getBillingSummary(ctx),
    enabled: enabled && Boolean(ctx.tenantId),
  });
}

/**
 * Citas de los cobros visibles, para mostrar servicio y cliente (decisión del 2026-12-09: se leen en el front).
 * Una lectura por cita distinta, en caché; devuelve `undefined` mientras carga y `null` si falló.
 */
export function usePaymentAppointments(appointmentIds: string[]) {
  const ctx = useAppointmentsContext();
  const ids = [...new Set(appointmentIds)];
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: ["billing", ctx.tenantId, "appointment", id],
      queryFn: () => getAppointment(ctx, id),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const byId = new Map<string, Appointment | null | undefined>();
  ids.forEach((id, index) => {
    const result = results[index];
    byId.set(id, result?.data ?? (result?.isError ? null : undefined));
  });
  return byId;
}

export function useAppointmentBalance(appointmentId: string | null) {
  const ctx = useAppointmentsContext();
  return useQuery({
    queryKey: ["billing", ctx.tenantId, "balance", appointmentId],
    queryFn: () => getAppointmentBalance(ctx, appointmentId ?? ""),
    enabled: Boolean(ctx.tenantId && appointmentId),
  });
}

export function useOrderBalance(orderId: string | null) {
  const ctx = useAppointmentsContext();
  return useQuery<OrderBalance, ApiError>({
    queryKey: ["billing", ctx.tenantId, "balance", "order", orderId],
    queryFn: () => getOrderBalance(ctx, orderId ?? ""),
    enabled: Boolean(ctx.tenantId && orderId),
  });
}

export function useCreatePayment() {
  const ctx = useAppointmentsContext();
  const invalidate = useInvalidateBilling(ctx.tenantId);
  return useMutation<PaymentRecord, ApiError, PaymentInput>({
    mutationFn: (input) => createPayment(ctx, input),
    onSuccess: invalidate,
  });
}

export function useMarkPaymentPaid() {
  const ctx = useAppointmentsContext();
  const invalidate = useInvalidateBilling(ctx.tenantId);
  return useMutation<PaymentRecord, ApiError, string>({
    mutationFn: (id) => markPaymentPaid(ctx, id),
    onSuccess: invalidate,
  });
}

export function useCancelPayment() {
  const ctx = useAppointmentsContext();
  const invalidate = useInvalidateBilling(ctx.tenantId);
  return useMutation<PaymentRecord, ApiError, { id: string; reason: string }>({
    mutationFn: ({ id, reason }) => cancelPayment(ctx, id, reason),
    onSuccess: invalidate,
  });
}

/** Cobros de una cita (detalle). Cuelga de `list`, así que registrar, pagar o anular la refresca. */
export function useAppointmentPayments(appointmentId: string | null) {
  const ctx = useAppointmentsContext();
  return useQuery<PaymentRecord[], ApiError>({
    queryKey: ["billing", ctx.tenantId, "list", "appointment", appointmentId],
    queryFn: () => listAppointmentPayments(ctx, appointmentId ?? ""),
    enabled: Boolean(ctx.tenantId && appointmentId),
  });
}

/** Cobros de una orden (detalle). Cuelga de `list`, así que registrar, pagar o anular la refresca. */
export function useOrderPayments(orderId: string | null, enabled = true) {
  const ctx = useAppointmentsContext();
  return useQuery<PaymentRecord[], ApiError>({
    queryKey: ["billing", ctx.tenantId, "list", "order", orderId],
    queryFn: () => listOrderPayments(ctx, orderId ?? ""),
    enabled: enabled && Boolean(ctx.tenantId && orderId),
  });
}
