import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createService, listServices, setServiceActive, updateService } from "@/api/services";
import { useTenant } from "@/hooks/useTenant";
import type { ApiError } from "@/utils/errors";
import type { ServiceInput, ServiceItem } from "./types";

export function useTenantSlug(): string {
  const { tenant, tenantId } = useTenant();
  return tenantId ?? tenant?.tenant_id ?? "";
}

/** Invalida el catálogo y la lista de servicios del modal de nueva cita (solo muestra activos). */
function useInvalidateServices(tenantId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["services", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["booking", tenantId, "services"] });
  };
}

export function useServiceCatalog() {
  const tenantId = useTenantSlug();
  return useQuery({
    queryKey: ["services", tenantId, "list"],
    queryFn: () => listServices(tenantId),
    enabled: Boolean(tenantId),
  });
}

export function useSaveService() {
  const tenantId = useTenantSlug();
  const invalidate = useInvalidateServices(tenantId);
  return useMutation<ServiceItem, ApiError, { id?: string; input: ServiceInput }>({
    mutationFn: ({ id, input }) => (id ? updateService(tenantId, id, input) : createService(tenantId, input)),
    onSuccess: invalidate,
  });
}

export function useSetServiceActive() {
  const tenantId = useTenantSlug();
  const invalidate = useInvalidateServices(tenantId);
  return useMutation<ServiceItem, ApiError, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setServiceActive(tenantId, id, active),
    onSuccess: invalidate,
  });
}
