// Traducción del contrato v1 de plataforma (spec 012) a los tipos internos de la consola.
// Funciones puras: sin axios ni variables de entorno.

import type {
  NegocioAltaV1,
  NegocioCambioV1,
  NegocioV1,
} from "@/types/api";
import type {
  Business,
  BusinessCreateInput,
  BusinessUpdateInput,
} from "@/modules/platform/types";

export function toBusiness(negocio: NegocioV1): Business {
  return {
    slug: negocio.slug,
    name: negocio.nombre,
    giro: negocio.giro,
    timeZone: negocio.zonaHoraria,
    changeCutoffMin: negocio.anticipacionCambiosMin,
    active: negocio.activo,
    ...(negocio.creacion ? { createdAt: negocio.creacion } : {}),
  };
}

export function toNegocioAlta(input: BusinessCreateInput): NegocioAltaV1 {
  return {
    slug: input.slug,
    nombre: input.name,
    giro: input.giro,
    zonaHoraria: input.timeZone,
    anticipacionCambiosMin: input.changeCutoffMin,
    admin: {
      nombres: input.admin.nombres,
      apellidos: input.admin.apellidos,
      correo: input.admin.correo,
      password: input.admin.password,
    },
  };
}

/** Solo manda lo que cambió; `null` cuando no hay nada que guardar. */
export function toNegocioCambio(current: Business, input: BusinessUpdateInput): NegocioCambioV1 | null {
  const body: NegocioCambioV1 = {};
  if (input.name !== current.name) body.nombre = input.name;
  if (input.giro !== current.giro) body.giro = input.giro;
  if (input.timeZone !== current.timeZone) body.zonaHoraria = input.timeZone;
  if (input.changeCutoffMin !== current.changeCutoffMin) {
    body.anticipacionCambiosMin = input.changeCutoffMin;
  }
  return Object.keys(body).length > 0 ? body : null;
}

const FIELD_ALIASES: Record<string, string> = {
  slug: "slug",
  nombre: "name",
  name: "name",
  giro: "giro",
  zonaHoraria: "timeZone",
  zona_horaria: "timeZone",
  timeZone: "timeZone",
  anticipacionCambiosMin: "changeCutoffMin",
  anticipacion_cambios_min: "changeCutoffMin",
  changeCutoffMin: "changeCutoffMin",
  "admin.nombres": "adminNombres",
  nombres: "adminNombres",
  adminNombres: "adminNombres",
  "admin.apellidos": "adminApellidos",
  apellidos: "adminApellidos",
  adminApellidos: "adminApellidos",
  "admin.correo": "adminCorreo",
  correo: "adminCorreo",
  email: "adminCorreo",
  adminCorreo: "adminCorreo",
  "admin.password": "adminPassword",
  clave: "adminPassword",
  password: "adminPassword",
  adminPassword: "adminPassword",
};

/** Campo del error 422 (`details.campos`) → llave del formulario. */
export function toBusinessField(field: string): string {
  if (FIELD_ALIASES[field]) return FIELD_ALIASES[field];
  const parts = field.split(".");
  const direct = FIELD_ALIASES[parts[parts.length - 1] ?? field];
  return direct ?? field;
}
