import axios, { type AxiosRequestConfig } from "axios";
import { APP_ENV } from "@/config/env";
import { toApiError } from "@/utils/errors";
import type { ApiEnvelope } from "./contracts";
import { wait } from "./mock/shared";
import { getApiContext, setApiContext } from "./runtime";

export type SimulatedHttpErrorCode = 400 | 401 | 403 | 500;

export interface ApiFaultSimulationConfig {
  latencyMs: number;
  forceErrorStatus: SimulatedHttpErrorCode | null;
  forceErrorMessage?: string;
}

const DEFAULT_SIMULATION_MESSAGES: Record<SimulatedHttpErrorCode, string> = {
  400: "Solicitud inválida simulada (400): verifica los datos enviados.",
  401: "Sesión expirada o no autorizada simulada (401).",
  403: "Permisos insuficientes para realizar esta acción (403).",
  500: "Error interno del servidor simulado (500). Intenta nuevamente.",
};

let faultSimulation: ApiFaultSimulationConfig = {
  latencyMs: 120,
  forceErrorStatus: null,
};

export function getApiFaultSimulation(): Readonly<ApiFaultSimulationConfig> {
  return faultSimulation;
}

export function setApiFaultSimulation(
  patch: Partial<ApiFaultSimulationConfig>,
): Readonly<ApiFaultSimulationConfig> {
  faultSimulation = {
    ...faultSimulation,
    ...patch,
  };
  return faultSimulation;
}

export function resetApiFaultSimulation(): Readonly<ApiFaultSimulationConfig> {
  faultSimulation = {
    latencyMs: 120,
    forceErrorStatus: null,
  };
  return faultSimulation;
}

export async function runMockTransport(defaultDelayMs = 120): Promise<void> {
  const delay = Math.max(0, faultSimulation.latencyMs ?? defaultDelayMs);
  if (delay > 0) {
    await wait(delay);
  }

  const forcedStatus = faultSimulation.forceErrorStatus;
  if (forcedStatus) {
    const message =
      faultSimulation.forceErrorMessage?.trim() ||
      DEFAULT_SIMULATION_MESSAGES[forcedStatus];

    if (forcedStatus === 401 && typeof window !== "undefined") {
      setApiContext({ token: null });
      window.dispatchEvent(new CustomEvent("citaai:unauthorized"));
    }

    throw toApiError({
      isAxiosError: true,
      message,
      response: {
        status: forcedStatus,
        data: { message },
      },
    });
  }
}

export const apiClient = axios.create({
  baseURL: APP_ENV.apiBaseUrl,
  timeout: 15_000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const { token, tenantId } = getApiContext();

  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }

  if (tenantId) {
    config.headers.set("X-Tenant-Id", tenantId);
    config.headers.set("X-Tenant-Slug", tenantId);
  }

  config.headers.set(
    "X-Client-Mode",
    APP_ENV.useMockApi ? "mock" : "live",
  );

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const apiError = toApiError(error);

    if (apiError.status === 401 && typeof window !== "undefined") {
      setApiContext({ token: null });
      window.dispatchEvent(new CustomEvent("citaai:unauthorized"));
    }

    return Promise.reject(apiError);
  },
);

function isApiEnvelope<T>(value: unknown): value is ApiEnvelope<T> {
  if (typeof value !== "object" || value === null || !("data" in value)) {
    return false;
  }

  const allowedKeys = new Set(["data", "message", "meta", "ok", "success"]);
  return Object.keys(value).every((key) => allowedKeys.has(key));
}

function unwrapPayload<T>(payload: T | ApiEnvelope<T>): T {
  if (isApiEnvelope<T>(payload)) {
    return payload.data;
  }
  return payload;
}

export async function httpGet<T>(
  url: string,
  config?: AxiosRequestConfig,
): Promise<T> {
  const { data } = await apiClient.get<T | ApiEnvelope<T>>(url, config);
  return unwrapPayload(data);
}

export async function httpPost<TResponse, TBody = unknown>(
  url: string,
  body?: TBody,
  config?: AxiosRequestConfig,
): Promise<TResponse> {
  const { data } = await apiClient.post<TResponse | ApiEnvelope<TResponse>>(
    url,
    body,
    config,
  );
  return unwrapPayload(data);
}

export async function httpPatch<TResponse, TBody = unknown>(
  url: string,
  body?: TBody,
  config?: AxiosRequestConfig,
): Promise<TResponse> {
  const { data } = await apiClient.patch<TResponse | ApiEnvelope<TResponse>>(
    url,
    body,
    config,
  );
  return unwrapPayload(data);
}

export async function httpPut<TResponse, TBody = unknown>(
  url: string,
  body?: TBody,
  config?: AxiosRequestConfig,
): Promise<TResponse> {
  const { data } = await apiClient.put<TResponse | ApiEnvelope<TResponse>>(
    url,
    body,
    config,
  );
  return unwrapPayload(data);
}