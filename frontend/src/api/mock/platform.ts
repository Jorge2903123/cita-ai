// Consola de superadmin simulada (spec 012). Imita las reglas de la API real: credenciales únicas, slug
// normalizado a minúsculas y sin repetidos (409 SLUG_DUPLICADO), slug que no se edita y baja lógica.
// Vive en memoria hasta recargar.

import type { NegocioV1, PlataformaSesionV1 } from "@/types/api";
import { normalizeSlug } from "@/modules/platform/types";
import { ApiError } from "@/utils/errors";

/** Mismas credenciales por defecto del backend de desarrollo (`PLATFORM_ADMIN_*`). */
export const MOCK_PLATFORM_USER = "superadmin";
export const MOCK_PLATFORM_PASSWORD = "cambiar_esto";

const records: NegocioV1[] = [
  {
    slug: "barberia-elite",
    nombre: "Barbería Elite",
    giro: "barberia",
    zonaHoraria: "America/Mexico_City",
    anticipacionCambiosMin: 120,
    activo: true,
    creacion: "2026-11-02T09:00:00-06:00",
  },
  {
    slug: "veterinaria-petcare",
    nombre: "Veterinaria PetCare",
    giro: "veterinaria",
    zonaHoraria: "America/Mexico_City",
    anticipacionCambiosMin: 240,
    activo: true,
    creacion: "2026-11-05T10:30:00-06:00",
  },
  {
    slug: "taller-mecanico",
    nombre: "Taller MotorLab",
    giro: "taller",
    zonaHoraria: "America/Monterrey",
    anticipacionCambiosMin: 120,
    activo: true,
    creacion: "2026-11-12T08:15:00-06:00",
  },
  {
    slug: "salon-glow",
    nombre: "Salón Glow",
    giro: "salon",
    zonaHoraria: "America/Tijuana",
    anticipacionCambiosMin: 180,
    activo: false,
    creacion: "2026-10-21T17:40:00-07:00",
  },
];

const copy = (negocio: NegocioV1): NegocioV1 => ({ ...negocio });

function findIndex(slug: string): number {
  const key = normalizeSlug(slug);
  return records.findIndex((record) => record.slug === key);
}

function notFound(): ApiError {
  return new ApiError("No encontramos ese negocio. Actualiza la lista e intenta de nuevo.", 404, "NO_ENCONTRADO");
}

export async function loginMockPlatform(usuario: string, clave: string): Promise<PlataformaSesionV1> {
  const validUser = usuario.trim().toLowerCase() === MOCK_PLATFORM_USER;
  if (!validUser || clave !== MOCK_PLATFORM_PASSWORD) {
    throw new ApiError("Usuario o contraseña incorrectos.", 401, "CREDENCIALES_INVALIDAS");
  }
  return { accessToken: "mock.platform.token", tokenType: "bearer", expiresIn: 8 * 60 * 60 };
}

export function listMockBusinesses(active: boolean | null): NegocioV1[] {
  return records
    .filter((record) => (active === null ? true : record.activo === active))
    .map(copy)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es-MX"));
}

export function getMockBusiness(slug: string): NegocioV1 {
  const index = findIndex(slug);
  if (index < 0) throw notFound();
  return copy(records[index]!);
}

export interface MockBusinessInput {
  slug: string;
  nombre: string;
  giro: NegocioV1["giro"];
  zonaHoraria: string;
  anticipacionCambiosMin: number;
}

/** El alta real también crea el primer admin; el mock solo guarda los datos públicos del negocio. */
export function createMockBusiness(input: MockBusinessInput): NegocioV1 {
  const slug = normalizeSlug(input.slug);
  if (findIndex(slug) >= 0) {
    throw new ApiError("Ya existe un negocio con esa dirección. Elige otra.", 409, "SLUG_DUPLICADO");
  }
  const created: NegocioV1 = {
    slug,
    nombre: input.nombre,
    giro: input.giro,
    zonaHoraria: input.zonaHoraria,
    anticipacionCambiosMin: input.anticipacionCambiosMin,
    activo: true,
    creacion: new Date().toISOString(),
  };
  records.push(created);
  return copy(created);
}

export function updateMockBusiness(slug: string, patch: Partial<MockBusinessInput>): NegocioV1 {
  const index = findIndex(slug);
  if (index < 0) throw notFound();
  const current = records[index]!;
  records[index] = {
    ...current,
    ...(patch.nombre !== undefined ? { nombre: patch.nombre } : {}),
    ...(patch.giro !== undefined ? { giro: patch.giro } : {}),
    ...(patch.zonaHoraria !== undefined ? { zonaHoraria: patch.zonaHoraria } : {}),
    ...(patch.anticipacionCambiosMin !== undefined
      ? { anticipacionCambiosMin: patch.anticipacionCambiosMin }
      : {}),
  };
  return copy(records[index]!);
}

export function setMockBusinessActive(slug: string, active: boolean): NegocioV1 {
  const index = findIndex(slug);
  if (index < 0) throw notFound();
  records[index] = { ...records[index]!, activo: active };
  return copy(records[index]!);
}
