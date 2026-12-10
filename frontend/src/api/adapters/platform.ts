// Traducción del contrato v1 (bootstrap y sesión) a los tipos internos del front.
// Funciones puras: sin axios ni variables de entorno.

import type {
  BootstrapV1,
  GiroV1,
  LoginRespuestaV1,
  ModuloV1,
  UsuarioSesionV1,
} from "@/types/api";
import type {
  AuthSession,
  AuthUser,
  BusinessType,
  ModuleSlug,
  RolePermissions,
  TenantConfig,
  TenantLabels,
  TenantTheme,
} from "@/types/tenant";

const BUSINESS_TYPE_BY_GIRO: Record<GiroV1, BusinessType> = {
  barberia: "barbershop",
  salon: "beauty_salon",
  veterinaria: "veterinary",
  taller: "auto_repair",
  consultorio: "clinic",
  otro: "other",
};

// Módulos del backend que ya tienen pantalla.
const MODULE_BY_MODULO: Partial<Record<ModuloV1, ModuleSlug>> = {
  citas: "appointments",
  clientes: "customers",
  mascotas: "pets",
  vehiculos: "vehicles",
  ordenes: "orders",
  servicios: "services",
  cobros: "billing",
  profesionales: "staff-availability",
};

// Orden del menú: el mismo de MODULE_SLUGS.
const MODULE_ORDER: ModuleSlug[] = [
  "appointments",
  "customers",
  "pets",
  "vehicles",
  "orders",
  "services",
  "billing",
  "staff-availability",
];

// El backend no manda permisos en el bootstrap: los valida en cada operación (x-permiso).
// Esto solo decide qué ve el menú. Refleja PERMISOS_STAFF_POR_DEFECTO del backend:
// el staff no tiene `cobros:*` (la caja es solo del admin); sí `mascotas:read|create|update`, `expediente:*`,
// `vehiculos:read|create|update` y `ordenes:read|create|update|estado`.
// [SUPUESTO] Si el admin cambia los permisos del staff, el menú no se entera; la API responde 403.
const DEFAULT_ROLE_PERMISSIONS: RolePermissions = {
  admin: {
    modules: [...MODULE_ORDER],
    actions: ["read", "create", "update", "delete", "manage"],
  },
  staff: {
    modules: ["appointments", "customers", "pets", "vehicles", "orders", "services", "staff-availability"],
    actions: ["read", "create", "update"],
  },
};

// Respaldo si el negocio no trae algún color (mismo tema neutro del backend, App/core/giros.py).
const FALLBACK_THEME = {
  primario: "#1F2937",
  secundario: "#F3F4F6",
  acento: "#2563EB",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isGiro(value: unknown): value is GiroV1 {
  return typeof value === "string" && value in BUSINESS_TYPE_BY_GIRO;
}

/** Plural en español para etiquetas cortas ("Tutor" → "Tutores", "Mascota" → "Mascotas", "Camión" → "Camiones"). */
export function pluralizeEs(value: string): string {
  const text = value.trim();
  if (!text) return text;

  const [first = "", ...rest] = text.split(/\s+/);
  const tail = rest.length > 0 ? ` ${rest.join(" ")}` : "";
  const last = first.slice(-1).toLowerCase();

  let plural: string;
  if ("aeiouáéó".includes(last)) {
    plural = `${first}s`;
  } else if (last === "s" || last === "x") {
    plural = first;
  } else if (last === "z") {
    plural = `${first.slice(0, -1)}ces`;
  } else {
    // "Camión" → "Camiones": la tilde de la última sílaba desaparece al agregar "es".
    const unaccented = first.replace(/([áéíóú])([a-zñ])$/i, (_, vowel: string, consonant: string) =>
      `${vowel.normalize("NFD").replace(/\p{Diacritic}/gu, "")}${consonant}`,
    );
    plural = `${unaccented}es`;
  }

  return `${plural}${tail}`;
}

/** `etiquetas` (llaves en español, singular) → `labels` (llaves del front, singular y plural). */
export function toTenantLabels(etiquetas: Record<string, string>): TenantLabels {
  const labels: TenantLabels = { availability: "Disponibilidad" };

  const pairs: [string, string, string][] = [
    // [llave backend, llave singular front, llave plural front]
    ["cliente", "customer", "customers"],
    ["profesional", "professional", "professionals"],
    ["cita", "appointment", "appointments"],
    ["servicio", "service", "services"],
    ["sujeto", "item", "items"],
  ];

  for (const [source, singular, plural] of pairs) {
    const value = etiquetas[source]?.trim();
    if (!value) continue;
    labels[singular] = value;
    labels[plural] = pluralizeEs(value);
  }

  // El menú y la caja usan una sola llave "billing", en plural ("Cobros").
  const cobro = etiquetas.cobro?.trim();
  if (cobro) labels.billing = pluralizeEs(cobro);

  return labels;
}

export function toTenantTheme(tema: BootstrapV1["tema"] | undefined): TenantTheme {
  return {
    primary: tema?.primario ?? FALLBACK_THEME.primario,
    secondary: tema?.secundario ?? FALLBACK_THEME.secundario,
    accent: tema?.acento ?? FALLBACK_THEME.acento,
    on_primary: "#ffffff",
  };
}

export function toModuleSlugs(modulos: readonly string[]): ModuleSlug[] {
  const enabled = new Set<ModuleSlug>();
  for (const modulo of modulos) {
    const slug = MODULE_BY_MODULO[modulo as ModuloV1];
    if (slug) enabled.add(slug);
  }
  return MODULE_ORDER.filter((slug) => enabled.has(slug));
}

/** Valida la forma mínima de `Bootstrap` v1. Devuelve `null` si no la cumple. */
export function parseBootstrapV1(raw: unknown): BootstrapV1 | null {
  if (
    !isRecord(raw) ||
    typeof raw.slug !== "string" ||
    typeof raw.nombre !== "string" ||
    !Array.isArray(raw.modulos)
  ) {
    return null;
  }

  return {
    slug: raw.slug,
    nombre: raw.nombre,
    giro: isGiro(raw.giro) ? raw.giro : "otro",
    zonaHoraria: typeof raw.zonaHoraria === "string" ? raw.zonaHoraria : "America/Mexico_City",
    logoUrl: typeof raw.logoUrl === "string" ? raw.logoUrl : null,
    tema: isRecord(raw.tema) ? (raw.tema as BootstrapV1["tema"]) : {},
    modulos: raw.modulos.filter((m): m is ModuloV1 => typeof m === "string"),
    etiquetas: isRecord(raw.etiquetas)
      ? Object.fromEntries(
          Object.entries(raw.etiquetas).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        )
      : {},
  };
}

export function toTenantConfig(bootstrap: BootstrapV1): TenantConfig {
  return {
    tenant_id: bootstrap.slug,
    slug: bootstrap.slug,
    name: bootstrap.nombre,
    business_type: BUSINESS_TYPE_BY_GIRO[bootstrap.giro],
    time_zone: bootstrap.zonaHoraria,
    ...(bootstrap.logoUrl ? { logo_url: bootstrap.logoUrl } : {}),
    theme: toTenantTheme(bootstrap.tema),
    modules: toModuleSlugs(bootstrap.modulos),
    labels: toTenantLabels(bootstrap.etiquetas),
    role_permissions: DEFAULT_ROLE_PERMISSIONS,
  };
}

export function toAuthUser(usuario: UsuarioSesionV1): AuthUser {
  return {
    id: String(usuario.id),
    name: usuario.nombre,
    email: usuario.correo,
    role: usuario.rol,
    tenant_id: usuario.slug,
    professional_id:
      typeof usuario.profesionalId === "number" ? String(usuario.profesionalId) : null,
  };
}

export function toAuthSession(response: LoginRespuestaV1): AuthSession {
  return {
    access_token: response.accessToken,
    user: toAuthUser(response.usuario),
  };
}
