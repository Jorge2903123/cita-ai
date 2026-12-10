import axios from "axios";
import { APP_ENV } from "@/config/env";
import { toApiError } from "@/utils/errors";
import { getApiContext } from "./runtime";

declare module "axios" {
  interface AxiosRequestConfig {
    /** No disparar `citaai:unauthorized` ante un 401 (login con credenciales malas, logout con token vencido). */
    skipUnauthorizedEvent?: boolean;
    /** No mandar el token de sesión: rutas públicas que se autentican con un token en la URL (QR, enlace de cita). */
    skipAuth?: boolean;
    /** Usar el token de la consola de superadmin en vez del token del negocio (rutas `/platform/*`). */
    usePlatformAuth?: boolean;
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

// El negocio lo define el token (o el slug del body en el login), nunca un header:
// el backend no lee headers de tenant y su CORS solo permite Authorization y Content-Type.
apiClient.interceptors.request.use((config) => {
  const { token, platformToken } = getApiContext();
  const authToken = config.usePlatformAuth ? platformToken : token;

  if (authToken && !config.skipAuth && !config.headers.has("Authorization")) {
    config.headers.set("Authorization", `Bearer ${authToken}`);
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const apiError = toApiError(error);
    const skipEvent =
      axios.isAxiosError(error) && error.config?.skipUnauthorizedEvent === true;

    if (apiError.status === 401 && !skipEvent && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(
          axios.isAxiosError(error) && error.config?.usePlatformAuth
            ? "citaai:platform-unauthorized"
            : "citaai:unauthorized",
        ),
      );
    }

    return Promise.reject(apiError);
  },
);
