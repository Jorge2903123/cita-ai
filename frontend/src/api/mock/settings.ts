// Configuración simulada (spec 007). Mismas reglas que la API: nombre obligatorio, zona horaria IANA válida,
// anticipación de 0 a 10080 min, logo como URL http(s), colores #RRGGBB, etiquetas de 1 a 40 letras y los módulos
// obligatorios del giro no se quitan (422 MODULO_OBLIGATORIO). Se guarda en localStorage y el bootstrap del mock
// la aplica (`applyMockSettings`), así el tema, las etiquetas y el menú cambian como con la API real.

import { pluralizeEs } from "@/api/adapters/platform";
import {
  BUSINESS_MODULES,
  DEFAULT_THEME,
  MAX_CHANGE_NOTICE_MIN,
  MODULE_INFO,
  type BusinessModule,
  type BusinessSettings,
  type BusinessSettingsInput,
  type LabelKey,
} from "@/modules/settings/types";
import type { BusinessType, ModuleSlug, TenantConfig } from "@/types/tenant";
import { ApiError } from "@/utils/errors";

const STORAGE_PREFIX = "citaai.mock.settings.v1";
const memory = new Map<string, string>();
const HEX = /^#[0-9a-fA-F]{6}$/;

const GIRO_LABEL: Record<BusinessType, string> = {
  barbershop: "Barbería",
  beauty_salon: "Salón de belleza",
  veterinary: "Veterinaria",
  auto_repair: "Taller mecánico",
  clinic: "Consultorio",
  other: "Otro",
};

const BASE_REQUIRED: BusinessModule[] = ["appointments", "customers", "services", "staff"];
const REQUIRED_BY_TYPE: Record<BusinessType, BusinessModule[]> = {
  barbershop: BASE_REQUIRED,
  beauty_salon: BASE_REQUIRED,
  clinic: BASE_REQUIRED,
  other: BASE_REQUIRED,
  veterinary: [...BASE_REQUIRED, "pets"],
  auto_repair: [...BASE_REQUIRED, "vehicles", "orders"],
};

const MODULE_BY_SLUG: Record<ModuleSlug, BusinessModule> = {
  appointments: "appointments",
  customers: "customers",
  pets: "pets",
  vehicles: "vehicles",
  orders: "orders",
  services: "services",
  billing: "billing",
  "staff-availability": "staff",
};
const SLUG_BY_MODULE: Partial<Record<BusinessModule, ModuleSlug>> = {
  appointments: "appointments",
  customers: "customers",
  pets: "pets",
  vehicles: "vehicles",
  orders: "orders",
  services: "services",
  billing: "billing",
  staff: "staff-availability",
};

function storageKey(slug: string) {
  return `${STORAGE_PREFIX}.${slug}`;
}

function read(slug: string): BusinessSettings | null {
  try {
    const key = storageKey(slug);
    const raw = typeof window !== "undefined" && window.localStorage ? window.localStorage.getItem(key) : memory.get(key) ?? null;
    return raw ? (JSON.parse(raw) as BusinessSettings) : null;
  } catch {
    return null;
  }
}

function write(settings: BusinessSettings): void {
  const key = storageKey(settings.slug);
  const raw = JSON.stringify(settings);
  if (typeof window !== "undefined" && window.localStorage) window.localStorage.setItem(key, raw);
  else memory.set(key, raw);
}

/** Configuración inicial a partir del negocio demo. */
function seed(base: TenantConfig): BusinessSettings {
  const required = REQUIRED_BY_TYPE[base.business_type] ?? BASE_REQUIRED;
  const fromSlugs = base.modules.map((m) => MODULE_BY_SLUG[m]);
  const modules = BUSINESS_MODULES.filter((m) => fromSlugs.includes(m) || required.includes(m));
  const l = base.labels;
  const labels: BusinessSettings["labels"] = {};
  if (l.customer) labels.customer = l.customer;
  if (l.item && base.business_type !== "barbershop") labels.subject = l.item;
  if (l.professional) labels.professional = l.professional;
  if (l.appointment) labels.appointment = l.appointment;
  if (l.service) labels.service = l.service;
  labels.payment = "Cobro";
  return {
    slug: base.slug ?? base.tenant_id,
    name: base.name,
    businessTypeLabel: GIRO_LABEL[base.business_type] ?? "Otro",
    timeZone: base.time_zone ?? "America/Mexico_City",
    changeNoticeMin: 120,
    logoUrl: base.logo_url ?? null,
    theme: {
      primary: (base.theme.primary ?? DEFAULT_THEME.primary).toUpperCase(),
      secondary: (base.theme.secondary ?? DEFAULT_THEME.secondary).toUpperCase(),
      accent: (base.theme.accent ?? DEFAULT_THEME.accent).toUpperCase(),
    },
    modules,
    requiredModules: required,
    labels,
  };
}

export function getMockSettings(base: TenantConfig): BusinessSettings {
  return read(base.slug ?? base.tenant_id) ?? seed(base);
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: value });
    return Boolean(value);
  } catch {
    return false;
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function updateMockSettings(base: TenantConfig, input: BusinessSettingsInput): BusinessSettings {
  const current = getMockSettings(base);
  const fields: Record<string, string> = {};
  const name = input.name.trim();
  if (!name) fields.nombre = "Escribe el nombre del negocio.";
  if (!isTimeZone(input.timeZone)) fields.zonaHoraria = "Elige una zona horaria válida.";
  if (!Number.isInteger(input.changeNoticeMin) || input.changeNoticeMin < 0 || input.changeNoticeMin > MAX_CHANGE_NOTICE_MIN) {
    fields.anticipacionCambiosMin = "Debe ser de 0 a 10080 minutos (una semana).";
  }
  const logo = input.logoUrl?.trim() || null;
  if (logo && !isHttpUrl(logo)) fields.logoUrl = "Escribe una dirección que empiece con https://";
  for (const [key, value] of Object.entries(input.theme)) {
    if (!HEX.test(value)) fields[`tema.${key === "primary" ? "primario" : key === "secondary" ? "secundario" : "acento"}`] = "Usa un color como #1F2937.";
  }
  const etiquetaOf: Record<LabelKey, string> = {
    customer: "cliente", subject: "sujeto", professional: "profesional", appointment: "cita", service: "servicio", payment: "cobro",
  };
  for (const [key, value] of Object.entries(input.labels) as [LabelKey, string | undefined][]) {
    if (value !== undefined && value.trim().length > 40) fields[`etiquetas.${etiquetaOf[key]}`] = "Máximo 40 letras.";
  }
  if (Object.keys(fields).length > 0) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", fields);
  }
  const missing = current.requiredModules.find((m) => !input.modules.includes(m));
  if (missing) {
    throw new ApiError(
      `Tu giro necesita el módulo de ${MODULE_INFO[missing].label.toLowerCase()}.`,
      422,
      "MODULO_OBLIGATORIO",
    );
  }
  const labels = { ...current.labels };
  for (const [key, value] of Object.entries(input.labels) as [LabelKey, string | undefined][]) {
    if (value?.trim()) labels[key] = value.trim();
  }
  const next: BusinessSettings = {
    ...current,
    name,
    timeZone: input.timeZone,
    changeNoticeMin: input.changeNoticeMin,
    logoUrl: logo,
    theme: {
      primary: input.theme.primary.toUpperCase(),
      secondary: input.theme.secondary.toUpperCase(),
      accent: input.theme.accent.toUpperCase(),
    },
    modules: BUSINESS_MODULES.filter((m) => input.modules.includes(m)),
    labels,
  };
  write(next);
  return next;
}

/** El bootstrap del mock refleja lo guardado (como la API real: "el bootstrap la refleja de inmediato"). */
export function applyMockSettings(tenant: TenantConfig): TenantConfig {
  const saved = read(tenant.slug ?? tenant.tenant_id);
  if (!saved) return tenant;
  const labels = { ...tenant.labels };
  const pairs: [LabelKey, string, string][] = [
    ["customer", "customer", "customers"],
    ["professional", "professional", "professionals"],
    ["appointment", "appointment", "appointments"],
    ["service", "service", "services"],
    ["subject", "item", "items"],
  ];
  for (const [key, singular, plural] of pairs) {
    const value = saved.labels[key];
    if (value) {
      labels[singular] = value;
      labels[plural] = pluralizeEs(value);
    }
  }
  if (saved.labels.payment) labels.billing = pluralizeEs(saved.labels.payment);
  return {
    ...tenant,
    name: saved.name,
    time_zone: saved.timeZone,
    ...(saved.logoUrl ? { logo_url: saved.logoUrl } : { logo_url: undefined }),
    theme: { ...tenant.theme, primary: saved.theme.primary, secondary: saved.theme.secondary, accent: saved.theme.accent },
    modules: saved.modules.map((m) => SLUG_BY_MODULE[m]).filter((m): m is ModuleSlug => Boolean(m)),
    labels,
  };
}
