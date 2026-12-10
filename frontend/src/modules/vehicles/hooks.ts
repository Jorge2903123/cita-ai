import { useMemo } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCustomer } from "@/api/customers";
import {
  createVehicle,
  getVehicle,
  listVehicles,
  setVehicleActive,
  updateVehicle,
  type VehiclesContext,
} from "@/api/vehicles";
import { useTenant } from "@/hooks/useTenant";
import type { CustomerRecord } from "@/modules/customers/types";
import type { ApiError } from "@/utils/errors";
import type { Vehicle, VehicleInput } from "./types";

export function useVehiclesContext(): VehiclesContext {
  const { tenant, tenantId } = useTenant();
  const slug = tenantId ?? tenant?.tenant_id ?? "";
  return useMemo(() => ({ tenantId: slug }), [slug]);
}

const keys = {
  all: (t: string) => ["vehicles", t] as const,
  list: (t: string, customerId: string | null) => ["vehicles", t, "list", customerId ?? "all"] as const,
  detail: (t: string, id: string) => ["vehicles", t, "detail", id] as const,
  // La misma llave que usa el detalle de cita y las mascotas: comparten caché.
  customer: (t: string, id: string) => ["customers", t, "detail", id] as const,
};

/** Todos los vehículos (o los de un propietario). Activos y dados de baja: el filtro es de la vista. */
export function useVehicles(customerId: string | null = null, enabled = true) {
  const ctx = useVehiclesContext();
  return useQuery({
    queryKey: keys.list(ctx.tenantId, customerId),
    queryFn: () => listVehicles(ctx, customerId),
    enabled: enabled && Boolean(ctx.tenantId),
  });
}

/** Ficha al día; `fallback` (la fila de la lista) se muestra mientras llega. */
export function useVehicle(id: string | null, fallback: Vehicle | null) {
  const ctx = useVehiclesContext();
  return useQuery({
    queryKey: keys.detail(ctx.tenantId, id ?? ""),
    queryFn: () => getVehicle(ctx, id ?? ""),
    enabled: Boolean(ctx.tenantId && id),
    placeholderData: fallback ?? undefined,
  });
}

/** Propietarios por id (nombre y teléfono). La API del vehículo solo trae `customerId`. */
export function useVehicleOwners(ids: readonly string[]) {
  const ctx = useVehiclesContext();
  const unique = useMemo(() => [...new Set(ids)].sort(), [ids]);
  const results = useQueries({
    queries: unique.map((id) => ({
      queryKey: keys.customer(ctx.tenantId, id),
      queryFn: () => getCustomer(ctx.tenantId, id),
      enabled: Boolean(ctx.tenantId),
      staleTime: 5 * 60_000,
      retry: (count: number, error: Error) => (error as ApiError).status !== 404 && count < 2,
    })),
  });
  const byId = useMemo(() => {
    const map = new Map<string, CustomerRecord>();
    results.forEach((r) => { if (r.data) map.set(r.data.id, r.data); });
    return map;
    // `results` cambia de identidad en cada render; se recalcula con los datos.
  }, [results.map((r) => r.dataUpdatedAt).join()]);
  const missing = useMemo(
    () => new Set(unique.filter((_, i) => (results[i]?.error as ApiError | null)?.status === 404)),
    [unique, results.map((r) => r.errorUpdatedAt).join()],
  );
  return { byId, missing, isLoading: results.some((r) => r.isLoading) };
}

function useSetVehicle() {
  const ctx = useVehiclesContext();
  const queryClient = useQueryClient();
  return (vehicle: Vehicle) => {
    queryClient.setQueryData(keys.detail(ctx.tenantId, vehicle.id), vehicle);
    void queryClient.invalidateQueries({ queryKey: [...keys.all(ctx.tenantId), "list"] });
  };
}

export function useCreateVehicle() {
  const ctx = useVehiclesContext();
  const setVehicle = useSetVehicle();
  return useMutation<Vehicle, ApiError, VehicleInput>({
    mutationFn: (input) => createVehicle(ctx, input),
    onSuccess: setVehicle,
  });
}

export function useUpdateVehicle() {
  const ctx = useVehiclesContext();
  const setVehicle = useSetVehicle();
  return useMutation<Vehicle, ApiError, { current: Vehicle; input: VehicleInput }>({
    mutationFn: ({ current, input }) => updateVehicle(ctx, current, input),
    onSuccess: setVehicle,
  });
}

export function useSetVehicleActive() {
  const ctx = useVehiclesContext();
  const setVehicle = useSetVehicle();
  return useMutation<Vehicle, ApiError, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setVehicleActive(ctx, id, active),
    onSuccess: setVehicle,
  });
}
