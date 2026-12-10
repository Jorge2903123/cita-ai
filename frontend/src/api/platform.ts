// Consola de superadmin (spec 012): rutas `/platform/*` con un token propio (`bearerPlataforma`).
// No usan RBAC ni el token del negocio; la API valida que el JWT sea `tipo: "plataforma"`.

import { APP_ENV } from "@/config/env";
import type {
  Business,
  BusinessCreateInput,
  BusinessUpdateInput,
  PlatformLoginInput,
  PlatformLoginResult,
} from "@/modules/platform/types";
import type { NegocioV1, PlataformaLoginV1, PlataformaSesionV1 } from "@/types/api";
import { toBusiness, toNegocioAlta, toNegocioCambio } from "./adapters/businesses";
import { apiClient } from "./client";
import {
  createMockBusiness,
  getMockBusiness,
  listMockBusinesses,
  loginMockPlatform,
  setMockBusinessActive,
  updateMockBusiness,
} from "./mock/platform";
import { wait } from "./mock/shared";

const path = (slug: string) => `/platform/negocios/${encodeURIComponent(slug)}`;
const PLATFORM = { usePlatformAuth: true } as const;

/**
 * `POST /platform/auth/login` (operationId `loginPlataforma`).
 * Cualquier fallo responde el mismo 401 `CREDENCIALES_INVALIDAS`; demasiados intentos, 429.
 */
export async function loginPlatform(input: PlatformLoginInput): Promise<PlatformLoginResult> {
  if (APP_ENV.useMockApi) {
    await wait(320);
    const data = await loginMockPlatform(input.usuario, input.clave);
    return { accessToken: data.accessToken, expiresIn: data.expiresIn };
  }
  // El contrato de plataforma llama `password` a lo que la pantalla llama "contraseña".
  const body: PlataformaLoginV1 = { usuario: input.usuario.trim(), password: input.clave };
  const { data } = await apiClient.post<PlataformaSesionV1>(
    "/platform/auth/login",
    body,
    // El login no lleva ningún token: ni el del negocio ni el de plataforma.
    { skipAuth: true, skipUnauthorizedEvent: true },
  );
  return { accessToken: data.accessToken, expiresIn: data.expiresIn };
}

/**
 * `POST /platform/auth/logout` (operationId `logoutPlataforma`): invalida el token en el servidor.
 * Recibe el token explícito porque la sesión local se borra en paralelo. No lanza.
 */
export async function logoutPlatformRemote(token: string): Promise<void> {
  if (APP_ENV.useMockApi) {
    return;
  }
  try {
    await apiClient.post("/platform/auth/logout", null, {
      headers: { Authorization: `Bearer ${token}` },
      skipUnauthorizedEvent: true,
    });
  } catch {
    // La sesión local se cierra de todas formas.
  }
}

/** `GET /platform/negocios` (operationId `listarNegocios`). `active: null` = todos. */
export async function listBusinesses(active: boolean | null = null): Promise<Business[]> {
  if (APP_ENV.useMockApi) {
    await wait(140);
    return listMockBusinesses(active).map(toBusiness);
  }
  const { data } = await apiClient.get<NegocioV1[]>("/platform/negocios", {
    ...PLATFORM,
    params: active === null ? undefined : { activo: active },
  });
  return data.map(toBusiness);
}

/** `GET /platform/negocios/{slug}` (operationId `obtenerNegocio`). */
export async function getBusiness(slug: string): Promise<Business> {
  if (APP_ENV.useMockApi) {
    await wait(60);
    return toBusiness(getMockBusiness(slug));
  }
  const { data } = await apiClient.get<NegocioV1>(path(slug), PLATFORM);
  return toBusiness(data);
}

/**
 * `POST /platform/negocios` (operationId `crearNegocio`): crea el negocio y su primer admin.
 * Slug repetido (sin distinguir mayúsculas) → 409 `SLUG_DUPLICADO`.
 */
export async function createBusiness(input: BusinessCreateInput): Promise<Business> {
  if (APP_ENV.useMockApi) {
    await wait(260);
    return toBusiness(
      createMockBusiness({
        slug: input.slug,
        nombre: input.name,
        giro: input.giro,
        zonaHoraria: input.timeZone,
        anticipacionCambiosMin: input.changeCutoffMin,
      }),
    );
  }
  const { data } = await apiClient.post<NegocioV1>("/platform/negocios", toNegocioAlta(input), PLATFORM);
  return toBusiness(data);
}

/**
 * `PATCH /platform/negocios/{slug}` (operationId `actualizarNegocio`).
 * Solo manda lo que cambió; si no cambió nada no llama a la API.
 */
export async function updateBusiness(current: Business, input: BusinessUpdateInput): Promise<Business> {
  if (APP_ENV.useMockApi) {
    await wait(200);
    if (input.name === current.name && input.giro === current.giro && input.timeZone === current.timeZone && input.changeCutoffMin === current.changeCutoffMin) {
      return current;
    }
    return toBusiness(
      updateMockBusiness(current.slug, {
        nombre: input.name,
        giro: input.giro,
        zonaHoraria: input.timeZone,
        anticipacionCambiosMin: input.changeCutoffMin,
      }),
    );
  }
  const body = toNegocioCambio(current, input);
  if (!body) return current;
  const { data } = await apiClient.patch<NegocioV1>(path(current.slug), body, PLATFORM);
  return toBusiness(data);
}

/**
 * Baja lógica (`activo = false`) o reactivación. Nunca se borra (P2).
 * `POST /platform/negocios/{slug}/desactivar` (`desactivarNegocio`) y
 * `POST /platform/negocios/{slug}/activar` (`activarNegocio`).
 */
export async function setBusinessActive(slug: string, active: boolean): Promise<Business> {
  if (APP_ENV.useMockApi) {
    await wait(180);
    return toBusiness(setMockBusinessActive(slug, active));
  }
  const { data } = await apiClient.post<NegocioV1>(
    `${path(slug)}/${active ? "activar" : "desactivar"}`,
    null,
    PLATFORM,
  );
  return toBusiness(data);
}
