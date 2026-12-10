// Configuración del negocio (spec 007): contrato v1 ↔ tipos del front.

import type {
  BusinessModule,
  BusinessSettings,
  BusinessSettingsInput,
  LabelKey,
} from "@/modules/settings/types";
import { BUSINESS_MODULES, DEFAULT_THEME } from "@/modules/settings/types";
import type { ConfiguracionCambioV1, ConfiguracionV1, GiroV1, ModuloV1 } from "@/types/api";

const MODULE_BY_MODULO: Record<ModuloV1, BusinessModule> = {
  citas: "appointments",
  clientes: "customers",
  servicios: "services",
  profesionales: "staff",
  cobros: "billing",
  mascotas: "pets",
  vehiculos: "vehicles",
  ordenes: "orders",
};

const MODULO_BY_MODULE = Object.fromEntries(
  Object.entries(MODULE_BY_MODULO).map(([modulo, module]) => [module, modulo]),
) as Record<BusinessModule, ModuloV1>;

const LABEL_BY_ETIQUETA: Record<string, LabelKey> = {
  cliente: "customer",
  sujeto: "subject",
  profesional: "professional",
  cita: "appointment",
  servicio: "service",
  cobro: "payment",
};

const ETIQUETA_BY_LABEL = Object.fromEntries(
  Object.entries(LABEL_BY_ETIQUETA).map(([etiqueta, label]) => [label, etiqueta]),
) as Record<LabelKey, NonNullable<keyof NonNullable<ConfiguracionCambioV1["etiquetas"]>>>;

export const GIRO_LABELS: Record<GiroV1, string> = {
  barberia: "Barbería",
  salon: "Salón de belleza",
  veterinaria: "Veterinaria",
  taller: "Taller mecánico",
  consultorio: "Consultorio",
  otro: "Otro",
};

/** Orden del catálogo, sin repetidos ni desconocidos. */
function toModules(modulos: readonly string[]): BusinessModule[] {
  const set = new Set(modulos.map((m) => MODULE_BY_MODULO[m as ModuloV1]).filter(Boolean));
  return BUSINESS_MODULES.filter((m) => set.has(m));
}

export function toBusinessSettings(config: ConfiguracionV1): BusinessSettings {
  const labels: BusinessSettings["labels"] = {};
  for (const [etiqueta, value] of Object.entries(config.etiquetas ?? {})) {
    const key = LABEL_BY_ETIQUETA[etiqueta];
    if (key && value) labels[key] = value;
  }
  return {
    slug: config.slug,
    name: config.nombre,
    businessTypeLabel: GIRO_LABELS[config.giro] ?? config.giro,
    timeZone: config.zonaHoraria,
    changeNoticeMin: config.anticipacionCambiosMin,
    logoUrl: config.logoUrl ?? null,
    theme: {
      primary: (config.tema?.primario ?? DEFAULT_THEME.primary).toUpperCase(),
      secondary: (config.tema?.secundario ?? DEFAULT_THEME.secondary).toUpperCase(),
      accent: (config.tema?.acento ?? DEFAULT_THEME.accent).toUpperCase(),
    },
    modules: toModules(config.modulos ?? []),
    requiredModules: toModules(config.modulosObligatorios ?? []),
    labels,
  };
}

/**
 * Solo lo que cambió respecto a `current` (PATCH parcial). `tema` y `etiquetas` se mandan con las llaves cambiadas
 * (la API las fusiona); `modulos` va completo si cambió. Logo vacío → `null` (quita el logo).
 */
export function toConfiguracionCambio(input: BusinessSettingsInput, current: BusinessSettings): ConfiguracionCambioV1 {
  const body: ConfiguracionCambioV1 = {};
  const name = input.name.trim();
  if (name !== current.name) body.nombre = name;
  if (input.timeZone !== current.timeZone) body.zonaHoraria = input.timeZone;
  if (input.changeNoticeMin !== current.changeNoticeMin) body.anticipacionCambiosMin = input.changeNoticeMin;
  const logo = input.logoUrl?.trim() || null;
  if (logo !== current.logoUrl) body.logoUrl = logo;

  const tema: NonNullable<ConfiguracionCambioV1["tema"]> = {};
  if (input.theme.primary.toUpperCase() !== current.theme.primary) tema.primario = input.theme.primary.toUpperCase();
  if (input.theme.secondary.toUpperCase() !== current.theme.secondary) tema.secundario = input.theme.secondary.toUpperCase();
  if (input.theme.accent.toUpperCase() !== current.theme.accent) tema.acento = input.theme.accent.toUpperCase();
  if (Object.keys(tema).length > 0) body.tema = tema;

  const modules = BUSINESS_MODULES.filter((m) => input.modules.includes(m));
  if (modules.join() !== current.modules.join()) body.modulos = modules.map((m) => MODULO_BY_MODULE[m]);

  const etiquetas: NonNullable<ConfiguracionCambioV1["etiquetas"]> = {};
  for (const key of Object.keys(input.labels) as LabelKey[]) {
    const value = input.labels[key]?.trim();
    // La API no acepta etiquetas vacías: una vacía se queda como estaba.
    if (value && value !== current.labels[key]) etiquetas[ETIQUETA_BY_LABEL[key]] = value;
  }
  if (Object.keys(etiquetas).length > 0) body.etiquetas = etiquetas;
  return body;
}

/** Errores 422 de la API (`details.campos`) → campo del formulario. */
export function toSettingsField(apiField: string): string {
  if (apiField === "nombre") return "name";
  if (apiField === "zonaHoraria") return "timeZone";
  if (apiField === "anticipacionCambiosMin") return "changeNoticeMin";
  if (apiField === "logoUrl") return "logoUrl";
  if (apiField.startsWith("tema")) return "theme";
  const etiqueta = /^etiquetas\.(\w+)/.exec(apiField)?.[1];
  if (etiqueta && LABEL_BY_ETIQUETA[etiqueta]) return `labels.${LABEL_BY_ETIQUETA[etiqueta]}`;
  if (apiField.startsWith("modulos")) return "modules";
  return "form";
}
