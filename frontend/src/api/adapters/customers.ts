// Traducción del contrato v1 de clientes (spec 003) a los tipos internos. Funciones puras.

import type { CustomerInput, CustomerPage, CustomerRecord } from "@/modules/customers/types";
import type { ClienteEntradaV1Completa, ClienteV1, PaginaV1 } from "@/types/api";

export function toCustomerRecord(cliente: ClienteV1): CustomerRecord {
  return {
    id: String(cliente.id),
    name: cliente.nombre,
    phone: cliente.telefono,
    ...(cliente.correo ? { email: cliente.correo } : {}),
    ...(cliente.notas ? { notes: cliente.notas } : {}),
    acceptsWhatsapp: cliente.aceptaWhatsapp,
    metadata: { ...(cliente.datos ?? {}) },
    active: cliente.activo,
  };
}

export function toCustomerPage(page: PaginaV1<ClienteV1>): CustomerPage {
  return {
    items: page.data.map(toCustomerRecord),
    total: page.total,
    page: page.page,
    pages: Math.max(1, page.pages),
  };
}

/**
 * Formulario → body de alta o de edición (`ClienteEntrada` / `ClienteCambio`).
 * Manda todos los campos: en la edición `datos` se reemplaza completo y un correo o nota vacíos se borran (`null`).
 * Los campos por giro vacíos no se mandan.
 */
export function toClienteBody(input: CustomerInput): ClienteEntradaV1Completa {
  const datos = Object.fromEntries(
    Object.entries(input.metadata)
      .map(([key, value]) => [key, value.trim()] as const)
      .filter(([, value]) => value.length > 0),
  );
  return {
    nombre: input.name.trim(),
    telefono: input.phone,
    correo: input.email?.trim() ? input.email.trim() : null,
    notas: input.notes?.trim() ? input.notes.trim() : null,
    aceptaWhatsapp: input.acceptsWhatsapp,
    datos,
  };
}
