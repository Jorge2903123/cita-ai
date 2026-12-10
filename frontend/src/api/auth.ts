import { APP_ENV } from "@/config/env";
import type {
  LoginRespuestaV1,
  LoginSolicitudV1,
  UsuarioSesionV1,
} from "@/types/api";
import type { AuthSession, AuthUser } from "@/types/tenant";
import { toAuthSession, toAuthUser } from "./adapters/platform";
import { apiClient } from "./client";
import { readDemoRole, wait } from "./mock/shared";
import { setApiContext } from "./runtime";

export interface LoginPayload {
  email: string;
  password: string;
}

function buildDemoSession(
  payload: LoginPayload,
  tenantId: string,
): AuthSession {
  const [localPart] = payload.email.split("@");
  const role = readDemoRole();
  const name = localPart ? localPart.replace(/[._-]+/g, " ") : "Usuario demo";

  return {
    access_token: `demo.${tenantId}.${role}`,
    user: {
      id: `demo-${role}`,
      name: name.replace(/\b\w/g, (letter) => letter.toUpperCase()),
      email: payload.email,
      role,
      tenant_id: tenantId,
    },
  };
}

/**
 * `POST /auth/login` (operationId `iniciarSesion`). El negocio va en el body (`slug`), nunca en un header.
 * Cualquier fallo de credenciales responde 401 con el mismo mensaje; demasiados intentos, 429.
 * Un login nuevo invalida el token anterior del usuario (sesión única).
 */
export async function loginWithPassword(
  payload: LoginPayload,
  tenantId: string,
): Promise<AuthSession> {
  if (APP_ENV.useMockApi) {
    await wait(320);
    return buildDemoSession(payload, tenantId);
  }

  setApiContext({ tenantId, token: null });

  const body: LoginSolicitudV1 = {
    slug: tenantId,
    email: payload.email.trim(),
    password: payload.password,
  };
  const { data } = await apiClient.post<LoginRespuestaV1>("/auth/login", body, {
    skipUnauthorizedEvent: true,
  });
  return toAuthSession(data);
}

/**
 * `GET /auth/me` (operationId `obtenerSesion`): valida la sesión guardada al recargar.
 * Si el token ya no sirve responde 401 y el cliente HTTP cierra la sesión local.
 * En modo mock no hay nada que validar y devuelve `null`.
 */
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  if (APP_ENV.useMockApi) {
    return null;
  }

  const { data } = await apiClient.get<UsuarioSesionV1>("/auth/me");
  return toAuthUser(data);
}

/**
 * `POST /auth/logout` (operationId `cerrarSesion`): invalida el token en el servidor.
 * Recibe el token explícito porque la sesión local se borra en paralelo.
 * No lanza: si falla (red, token ya vencido), la sesión local se cierra igual.
 */
export async function logoutRemote(token: string): Promise<void> {
  if (APP_ENV.useMockApi) {
    return;
  }

  try {
    await apiClient.post("/auth/logout", null, {
      headers: { Authorization: `Bearer ${token}` },
      skipUnauthorizedEvent: true,
    });
  } catch {
    // La sesión local se cierra de todas formas.
  }
}
