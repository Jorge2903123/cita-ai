import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSettings, updateSettings } from "@/api/settings";
import { useTenant } from "@/hooks/useTenant";
import type { ApiError } from "@/utils/errors";
import type { BusinessSettings, BusinessSettingsInput } from "./types";

function useTenantSlug(): string {
  const { tenant, tenantId } = useTenant();
  return tenantId ?? tenant?.tenant_id ?? "";
}

export function useBusinessSettings() {
  const tenantId = useTenantSlug();
  return useQuery<BusinessSettings, ApiError>({
    queryKey: ["settings", tenantId],
    queryFn: () => getSettings(tenantId),
    enabled: Boolean(tenantId),
  });
}

/**
 * Guarda y vuelve a pedir el bootstrap: tema, nombre, etiquetas y menú cambian al momento.
 * La zona horaria también: la agenda y la caja la toman del bootstrap.
 */
export function useSaveBusinessSettings() {
  const tenantId = useTenantSlug();
  const queryClient = useQueryClient();
  const { refetch } = useTenant();
  return useMutation<BusinessSettings, ApiError, { current: BusinessSettings; input: BusinessSettingsInput }>({
    mutationFn: ({ current, input }) => updateSettings(tenantId, current, input),
    onSuccess: (saved) => {
      queryClient.setQueryData(["settings", tenantId], saved);
      refetch();
      // Las horas de la agenda y de la caja dependen de la zona horaria.
      void queryClient.invalidateQueries({ queryKey: ["appointments", tenantId] });
      void queryClient.invalidateQueries({ queryKey: ["billing", tenantId] });
    },
  });
}
