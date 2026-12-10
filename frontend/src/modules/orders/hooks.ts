import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addOrderLine,
  changeOrderStatus,
  createOrder,
  getOrder,
  listOrders,
  updateOrderLine,
  type OrdersContext,
} from "@/api/orders";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/hooks/useTenant";
import type { ApiError } from "@/utils/errors";
import type {
  OrderLineInput,
  OrderLineUpdate,
  OrderStatus,
  OrderStatusInput,
  WorkOrder,
} from "./types";

export function useOrdersContext(): OrdersContext {
  const { tenant, tenantId, role } = useTenant();
  const { user } = useAuth();
  const slug = tenantId ?? tenant?.tenant_id ?? "";
  const actorId = user?.id ?? null;
  const isAdmin = role === "admin";
  return useMemo(() => ({ tenantId: slug, actorId, isAdmin }), [slug, actorId, isAdmin]);
}

const keys = {
  all: (t: string) => ["orders", t] as const,
  list: (t: string, status: OrderStatus | null, vehicleId: string | null) =>
    ["orders", t, "list", status ?? "all", vehicleId ?? "all"] as const,
  detail: (t: string, id: string) => ["orders", t, "detail", id] as const,
};

export function useOrders(params: { status?: OrderStatus | null; vehicleId?: string | null } = {}) {
  const ctx = useOrdersContext();
  const status = params.status ?? null;
  const vehicleId = params.vehicleId ?? null;
  return useQuery({
    queryKey: keys.list(ctx.tenantId, status, vehicleId),
    queryFn: () => listOrders(ctx, { status, vehicleId }),
    enabled: Boolean(ctx.tenantId),
  });
}

/** Orden al día; `fallback` (la fila de la lista) se muestra mientras llega. */
export function useOrder(id: string | null, fallback: WorkOrder | null = null) {
  const ctx = useOrdersContext();
  return useQuery({
    queryKey: keys.detail(ctx.tenantId, id ?? ""),
    queryFn: () => getOrder(ctx, id ?? ""),
    enabled: Boolean(ctx.tenantId && id),
    placeholderData: fallback ?? undefined,
  });
}

/** Guarda la orden devuelta por la API y refresca listas, saldo de caja y el vehículo relacionado. */
function useSetOrder() {
  const ctx = useOrdersContext();
  const queryClient = useQueryClient();
  return (order: WorkOrder) => {
    queryClient.setQueryData(keys.detail(ctx.tenantId, order.id), order);
    void queryClient.invalidateQueries({ queryKey: [...keys.all(ctx.tenantId), "list"] });
    void queryClient.invalidateQueries({ queryKey: ["billing", ctx.tenantId, "balance", "order", order.id] });
  };
}

export function useCreateOrder() {
  const ctx = useOrdersContext();
  const setOrder = useSetOrder();
  return useMutation<WorkOrder, ApiError, { vehicleId: string; appointmentId: string | null; professionalId: string | null }>({
    mutationFn: (input) => createOrder(ctx, input),
    onSuccess: setOrder,
  });
}

export function useChangeOrderStatus() {
  const ctx = useOrdersContext();
  const setOrder = useSetOrder();
  return useMutation<WorkOrder, ApiError, { id: string; input: OrderStatusInput }>({
    mutationFn: ({ id, input }) => changeOrderStatus(ctx, id, input),
    onSuccess: setOrder,
  });
}

export function useAddOrderLine() {
  const ctx = useOrdersContext();
  const setOrder = useSetOrder();
  return useMutation<WorkOrder, ApiError, { id: string; input: OrderLineInput }>({
    mutationFn: ({ id, input }) => addOrderLine(ctx, id, input),
    onSuccess: setOrder,
  });
}

export function useUpdateOrderLine() {
  const ctx = useOrdersContext();
  const setOrder = useSetOrder();
  return useMutation<WorkOrder, ApiError, { id: string; line: WorkOrder["lines"][number]; input: OrderLineUpdate }>({
    mutationFn: ({ id, line, input }) => updateOrderLine(ctx, id, line, input),
    onSuccess: setOrder,
  });
}
