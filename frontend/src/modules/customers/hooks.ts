import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createCustomer, listCustomers, setCustomerActive, updateCustomer } from "@/api/customers";
import { useTenant } from "@/hooks/useTenant";
import type { ApiError } from "@/utils/errors";
import type { CustomerInput, CustomerRecord } from "./types";

function useTenantSlug(): string {
  const { tenant, tenantId } = useTenant();
  return tenantId ?? tenant?.tenant_id ?? "";
}

/** Invalida el directorio y el buscador del modal de citas (comparten clientes). */
function useInvalidateCustomers(tenantId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["customers", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["booking", tenantId, "customers"] });
  };
}

/** Directorio paginado con "Cargar más". */
export function useCustomerDirectory(query: string, active: boolean) {
  const tenantId = useTenantSlug();
  return useInfiniteQuery({
    queryKey: ["customers", tenantId, "list", query, active],
    queryFn: ({ pageParam }) => listCustomers(tenantId, { query, active, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
  });
}

export function useSaveCustomer() {
  const tenantId = useTenantSlug();
  const invalidate = useInvalidateCustomers(tenantId);
  return useMutation<CustomerRecord, ApiError, { id?: string; input: CustomerInput }>({
    mutationFn: ({ id, input }) => (id ? updateCustomer(tenantId, id, input) : createCustomer(tenantId, input)),
    onSuccess: invalidate,
  });
}

export function useSetCustomerActive() {
  const tenantId = useTenantSlug();
  const invalidate = useInvalidateCustomers(tenantId);
  return useMutation<CustomerRecord, ApiError, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setCustomerActive(tenantId, id, active),
    onSuccess: invalidate,
  });
}
