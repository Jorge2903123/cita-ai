// Traducción del contrato v1 de servicios (spec 002) a los tipos internos. Funciones puras.

import type { ServiceInput, ServiceItem } from "@/modules/services/types";
import type { ServicioEntradaV1, ServicioV1 } from "@/types/api";

export function toServiceItem(servicio: ServicioV1): ServiceItem {
  return {
    id: String(servicio.id),
    name: servicio.nombre,
    category: servicio.categoria ?? "",
    durationMin: servicio.duracionMin,
    priceMxn: servicio.precioMxn,
    active: servicio.activo,
    ...(servicio.descripcion ? { description: servicio.descripcion } : {}),
  };
}

/**
 * Formulario → body de alta o de edición (`ServicioEntrada` / `ServicioCambio`).
 * Manda todos los campos: una categoría o descripción vacías se borran (`null`).
 */
export function toServicioBody(input: ServiceInput): ServicioEntradaV1 {
  const category = input.category?.trim() ?? "";
  const description = input.description?.trim() ?? "";
  return {
    nombre: input.name.trim(),
    categoria: category || null,
    descripcion: description || null,
    duracionMin: Math.round(input.durationMin),
    precioMxn: Math.round(input.priceMxn),
  };
}
