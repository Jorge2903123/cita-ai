interface ApiRuntimeContext {
  token: string | null;
  tenantId: string | null;
  /** Token de la consola de superadmin (spec 012): viaja aparte del token de negocio. */
  platformToken: string | null;
}

const runtimeContext: ApiRuntimeContext = {
  token: null,
  tenantId: null,
  platformToken: null,
};

export function setApiContext(
  patch: Partial<ApiRuntimeContext>,
): Readonly<ApiRuntimeContext> {
  if (patch.token !== undefined) {
    runtimeContext.token = patch.token;
  }
  if (patch.tenantId !== undefined) {
    runtimeContext.tenantId = patch.tenantId;
  }
  if (patch.platformToken !== undefined) {
    runtimeContext.platformToken = patch.platformToken;
  }
  return runtimeContext;
}

export function getApiContext(): Readonly<ApiRuntimeContext> {
  return runtimeContext;
}
