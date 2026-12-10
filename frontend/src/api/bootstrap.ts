import { APP_ENV } from "@/config/env";
import type { BootstrapResponse } from "@/types/tenant";
import {
  ApiError,
  BootstrapFormatError,
  TenantNotFoundError,
} from "@/utils/errors";
import { parseBootstrapV1, toTenantConfig } from "./adapters/platform";
import { fetchMockBootstrap } from "./mock/bootstrap";
import { apiClient } from "./client";
import { setApiContext } from "./runtime";

export interface FetchBootstrapOptions {
  token?: string | null;
}

/** `GET /bootstrap/{slug}` (operationId `obtenerBootstrap`): público, sin sesión. */
export async function fetchBootstrap(
  tenantId: string,
  options: FetchBootstrapOptions = {},
): Promise<BootstrapResponse> {
  setApiContext({ tenantId, token: options.token ?? null });

  if (APP_ENV.useMockApi) {
    return fetchMockBootstrap(tenantId);
  }

  try {
    const { data } = await apiClient.get<unknown>(
      `/bootstrap/${encodeURIComponent(tenantId)}`,
    );

    const bootstrap = parseBootstrapV1(data);
    if (!bootstrap) {
      throw new BootstrapFormatError();
    }

    return { tenant: toTenantConfig(bootstrap) };
  } catch (error) {
    // 404: el negocio no existe o está desactivado. 422: el slug no tiene un formato válido.
    if (error instanceof ApiError && (error.status === 404 || error.status === 422)) {
      throw new TenantNotFoundError(tenantId);
    }

    throw error;
  }
}
