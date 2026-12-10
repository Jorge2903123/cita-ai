// Consola de superadmin (spec 012). Las vistas solo ven estos tipos; el contrato se traduce en `src/api/`.

import type { GiroV1 } from "@/types/api";

export type BusinessGiro = GiroV1;

export interface Business {
  /** Identificador estable del negocio (no se edita). */
  slug: string;
  name: string;
  giro: BusinessGiro;
  /** Zona horaria IANA. */
  timeZone: string;
  /** Anticipación mínima para cambios de cita, en minutos. */
  changeCutoffMin: number;
  /** Baja lógica: conserva todos sus datos y se puede reactivar. */
  active: boolean;
  createdAt?: string;
}

export interface BusinessAdminInput {
  nombres: string;
  apellidos: string;
  correo: string;
  password: string;
}

/** Respuesta del login de plataforma tal como la usa la consola. */
export interface PlatformLoginResult {
  accessToken: string;
  /** Segundos de vigencia del token. */
  expiresIn: number;
}

export interface PlatformLoginInput {
  usuario: string;
  clave: string;
}

export interface BusinessCreateInput {
  slug: string;
  name: string;
  giro: BusinessGiro;
  timeZone: string;
  changeCutoffMin: number;
  admin: BusinessAdminInput;
}

/** El slug no se edita (ADR-002) y el primer admin solo se crea en el alta. */
export interface BusinessUpdateInput {
  name: string;
  giro: BusinessGiro;
  timeZone: string;
  changeCutoffMin: number;
}

export const GIRO_LABELS: Record<BusinessGiro, string> = {
  barberia: "Barbería",
  salon: "Salón de belleza",
  veterinaria: "Veterinaria",
  taller: "Taller mecánico",
  consultorio: "Consultorio",
  otro: "Otro",
};

export const GIRO_OPTIONS: BusinessGiro[] = ["barberia", "salon", "veterinaria", "taller", "consultorio", "otro"];

/** Zonas horarias de México más comunes; la API valida que sea IANA. */
export const TIME_ZONES = [
  "America/Mexico_City",
  "America/Tijuana",
  "America/Monterrey",
  "America/Cancun",
  "America/Chihuahua",
  "America/Hermosillo",
  "America/Mazatlan",
  "America/Merida",
  "America/Bahia_Banderas",
  "America/Ojinaga",
] as const;

/** Límites del contrato (`NegocioAlta` / `NegocioCambio`). */
export const BUSINESS_LIMITS = {
  slugMin: 2,
  slugMax: 60,
  slugPattern: /^[A-Za-z0-9_-]+$/,
  nameMax: 255,
  timeZoneMax: 64,
  cutoffMin: 0,
  cutoffMax: 10080,
  adminNamesMax: 255,
  emailMax: 255,
  passwordMin: 8,
  passwordMax: 255,
} as const;

/** El backend guarda el slug en minúsculas (`Vet-Luna` → `vet-luna`). */
export function normalizeSlug(value: string): string {
  return value.trim().toLocaleLowerCase("es-MX");
}
