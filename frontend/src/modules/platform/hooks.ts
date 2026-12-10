import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createBusiness,
  getBusiness,
  listBusinesses,
  setBusinessActive,
  updateBusiness,
} from "@/api/platform";
import type { ApiError } from "@/utils/errors";
import type { Business, BusinessCreateInput, BusinessUpdateInput } from "./types";

const keys = {
  all: ["platform", "negocios"] as const,
  list: ["platform", "negocios", "list"] as const,
  detail: (slug: string) => ["platform", "negocios", "detail", slug] as const,
};

/** Todos los negocios de la plataforma (activos e inactivos; el filtro es de la vista). */
export function useBusinesses() {
  return useQuery<Business[], ApiError>({
    queryKey: keys.list,
    queryFn: () => listBusinesses(),
  });
}

/** Negocio al día; `fallback` (la fila de la lista) se muestra mientras llega. */
export function useBusiness(slug: string | null, fallback: Business | null) {
  return useQuery<Business, ApiError>({
    queryKey: keys.detail(slug ?? ""),
    queryFn: () => getBusiness(slug ?? ""),
    enabled: Boolean(slug),
    placeholderData: fallback ?? undefined,
  });
}

function useSetBusiness() {
  const queryClient = useQueryClient();
  return (business: Business) => {
    queryClient.setQueryData(keys.detail(business.slug), business);
    void queryClient.invalidateQueries({ queryKey: keys.list });
  };
}

export function useCreateBusiness() {
  const setBusiness = useSetBusiness();
  return useMutation<Business, ApiError, BusinessCreateInput>({
    mutationFn: createBusiness,
    onSuccess: setBusiness,
  });
}

export function useUpdateBusiness() {
  const setBusiness = useSetBusiness();
  return useMutation<Business, ApiError, { current: Business; input: BusinessUpdateInput }>({
    mutationFn: ({ current, input }) => updateBusiness(current, input),
    onSuccess: setBusiness,
  });
}

export function useSetBusinessActive() {
  const setBusiness = useSetBusiness();
  return useMutation<Business, ApiError, { slug: string; active: boolean }>({
    mutationFn: ({ slug, active }) => setBusinessActive(slug, active),
    onSuccess: setBusiness,
  });
}
