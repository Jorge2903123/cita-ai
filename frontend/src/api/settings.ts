// Configuración del negocio (spec 007). Leer: `configuracion:read` (admin y staff). Cambiar: `configuracion:update`
// (solo admin). Al guardar, el bootstrap ya refleja los cambios: la vista vuelve a pedirlo para aplicar tema,
// etiquetas y menú sin recargar.

import { APP_ENV } from "@/config/env";
import type { BusinessSettings, BusinessSettingsInput } from "@/modules/settings/types";
import type { ConfiguracionV1 } from "@/types/api";
import { ApiError } from "@/utils/errors";
import { toBusinessSettings, toConfiguracionCambio } from "./adapters/settings";
import { apiClient } from "./client";
import { getMockTenantBase } from "./mock/bootstrap";
import { getMockSettings, updateMockSettings } from "./mock/settings";
import { wait } from "./mock/shared";

function mockBase(tenantId: string) {
  const base = getMockTenantBase(tenantId);
  if (!base) throw new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
  return base;
}

/** `GET /configuracion` (operationId `obtenerConfiguracion`). */
export async function getSettings(tenantId: string): Promise<BusinessSettings> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return getMockSettings(mockBase(tenantId));
  }
  const { data } = await apiClient.get<ConfiguracionV1>("/configuracion");
  return toBusinessSettings(data);
}

/**
 * Solo se manda lo que cambió. Sin cambios no se llama a la API. Quitar un módulo obligatorio → 422
 * `MODULO_OBLIGATORIO`. `PATCH /configuracion` (operationId `actualizarConfiguracion`).
 */
export async function updateSettings(
  tenantId: string,
  current: BusinessSettings,
  input: BusinessSettingsInput,
): Promise<BusinessSettings> {
  if (APP_ENV.useMockApi) {
    await wait(180);
    return updateMockSettings(mockBase(tenantId), input);
  }
  const body = toConfiguracionCambio(input, current);
  if (Object.keys(body).length === 0) return current;
  const { data } = await apiClient.patch<ConfiguracionV1>("/configuracion", body);
  return toBusinessSettings(data);
}
