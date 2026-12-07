import { APP_ENV } from "@/config/env";
import type { AuthSession } from "@/types/tenant";
import { httpGet, httpPost, runMockTransport } from "./client";
import type {
  LoginRequest,
  LoginResponse,
  SessionMeResponse,
  SwitchTenantRequest,
  SwitchTenantResponse,
} from "./contracts";
import { readDemoRole } from "./mock/shared";
import { getApiContext, setApiContext } from "./runtime";

export type LoginPayload = LoginRequest;

function buildDemoSession(
  payload: LoginRequest,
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

export async function loginWithPassword(
  payload: LoginRequest,
  tenantId: string,
): Promise<LoginResponse> {
  setApiContext({ tenantId, token: null });

  if (APP_ENV.useMockApi) {
    await runMockTransport(320);
    const session = buildDemoSession(payload, tenantId);
    setApiContext({ tenantId, token: session.access_token });
    return session;
  }

  const session = await httpPost<LoginResponse, LoginRequest>(
    "/auth/login",
    payload,
  );
  setApiContext({ tenantId, token: session.access_token });
  return session;
}

export async function fetchCurrentSession(
  tenantId: string,
): Promise<SessionMeResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(120);
    const role = readDemoRole();
    const token = getApiContext().token ?? `demo.${tenantId}.${role}`;
    setApiContext({ tenantId, token });

    return {
      user: {
        id: `demo-${role}`,
        name: "Usuario Demo",
        email: "demo@citaai.com",
        role,
        tenant_id: tenantId,
      },
      memberships: [
        {
          tenant_id: tenantId,
          tenant_slug: tenantId,
          tenant_name: tenantId,
          role,
          is_default: true,
        },
      ],
    };
  }

  return httpGet<SessionMeResponse>("/auth/me");
}

export async function switchTenantMembership(
  payload: SwitchTenantRequest,
): Promise<SwitchTenantResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(150);
    const session = buildDemoSession(
      { email: "demo@citaai.com", password: "" },
      payload.tenant_id,
    );
    setApiContext({
      tenantId: payload.tenant_id,
      token: session.access_token,
    });
    return session;
  }

  const session = await httpPost<SwitchTenantResponse, SwitchTenantRequest>(
    "/auth/switch-tenant",
    payload,
  );
  setApiContext({
    tenantId: payload.tenant_id,
    token: session.access_token,
  });
  return session;
}