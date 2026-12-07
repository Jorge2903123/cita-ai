import { APP_ENV } from "@/config/env";
import {
  ApiError,
  BootstrapFormatError,
  TenantNotFoundError,
} from "@/utils/errors";
import { httpGet, runMockTransport } from "./client";
import type {
  BootstrapResponse,
  RawBootstrapResponse,
} from "./contracts";
import { fetchMockBootstrap } from "./mock/bootstrap";
import { setApiContext } from "./runtime";

export interface FetchBootstrapOptions {
  token?: string | null;
}

function normalizeBootstrap(raw: RawBootstrapResponse): BootstrapResponse {
  const tenant = raw.tenant ?? raw.schema_config;

  if (!tenant) {
    throw new BootstrapFormatError();
  }

  const session =
    raw.session ??
    (raw.user && raw.access_token
      ? { access_token: raw.access_token, user: raw.user }
      : undefined);

  return session ? { tenant, session } : { tenant };
}

export async function fetchBootstrap(
  tenantId: string,
  options: FetchBootstrapOptions = {},
): Promise<BootstrapResponse> {
  setApiContext({ tenantId, token: options.token ?? null });

  if (APP_ENV.useMockApi) {
    await runMockTransport(80);
    return fetchMockBootstrap(tenantId);
  }

  try {
    const data = await httpGet<RawBootstrapResponse>(
      `/bootstrap/${encodeURIComponent(tenantId)}`,
    );

    return normalizeBootstrap(data);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new TenantNotFoundError(tenantId);
    }

    throw error;
  }
}