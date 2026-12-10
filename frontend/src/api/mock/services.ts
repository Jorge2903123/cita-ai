// Catálogo simulado. Imita las reglas de la API real (spec 002): nombre obligatorio, duración de 1 a 1440 min,
// precio entero desde $0, categoría y descripción opcionales, baja lógica (nunca se borra).
// Los cambios viven en memoria hasta recargar; el modal de nueva cita lee este mismo catálogo.

import type { ServiceInput, ServiceItem } from "@/modules/services/types";
import { ApiError } from "@/utils/errors";

const SERVICES: Record<string, ServiceItem[]> = {
  "barberia-elite": [
    { id: "s1", name: "Corte clásico", category: "Corte", durationMin: 40, priceMxn: 180, active: true, description: "Corte con tijera y máquina" },
    { id: "s2", name: "Corte + barba", category: "Combo", durationMin: 60, priceMxn: 280, active: true, description: "Corte completo y arreglo de barba" },
    { id: "s3", name: "Afeitado tradicional", category: "Barba", durationMin: 30, priceMxn: 150, active: true, description: "Navaja y toalla caliente" },
    { id: "s4", name: "Arreglo de barba", category: "Barba", durationMin: 20, priceMxn: 120, active: true, description: "Perfilado y recorte" },
    { id: "s5", name: "Tinte para cabello", category: "Color", durationMin: 60, priceMxn: 350, active: false, description: "Aplicación de color" },
  ],
  "veterinaria-petcare": [
    { id: "s1", name: "Consulta general", category: "Consulta", durationMin: 30, priceMxn: 450, active: true, description: "Revisión general y diagnóstico" },
    { id: "s2", name: "Vacunación", category: "Prevención", durationMin: 20, priceMxn: 380, active: true, description: "Aplicación de vacuna" },
    { id: "s3", name: "Baño y estética", category: "Estética", durationMin: 60, priceMxn: 320, active: true, description: "Baño, corte de uñas y cepillado" },
    { id: "s4", name: "Desparasitación", category: "Prevención", durationMin: 20, priceMxn: 280, active: true, description: "Tratamiento antiparasitario" },
    { id: "s5", name: "Cirugía menor", category: "Procedimiento", durationMin: 90, priceMxn: 1800, active: false, description: "Bajo valoración previa" },
  ],
  "taller-mecanico": [
    { id: "s1", name: "Cambio de aceite", category: "Mantenimiento", durationMin: 60, priceMxn: 850, active: true, description: "Aceite y filtro" },
    { id: "s2", name: "Alineación y balanceo", category: "Llantas", durationMin: 60, priceMxn: 650, active: true, description: "Ajuste de suspensión y balanceo" },
    { id: "s3", name: "Servicio de frenos", category: "Frenos", durationMin: 90, priceMxn: 1400, active: true, description: "Revisión y cambio de balatas" },
    { id: "s4", name: "Diagnóstico eléctrico", category: "Diagnóstico", durationMin: 90, priceMxn: 600, active: true, description: "Escaneo y revisión eléctrica" },
    { id: "s5", name: "Afinación mayor", category: "Mantenimiento", durationMin: 150, priceMxn: 3200, active: false, description: "Servicio completo de afinación" },
  ],
};

const FALLBACK_TENANT = "barberia-elite";
const stores = new Map<string, ServiceItem[]>();
let sequence = 100;

function store(tenantId: string): ServiceItem[] {
  const key = tenantId in SERVICES ? tenantId : FALLBACK_TENANT;
  let items = stores.get(key);
  if (!items) {
    items = (SERVICES[key] ?? []).map((s) => ({ ...s }));
    stores.set(key, items);
  }
  return items;
}

const copy = (s: ServiceItem): ServiceItem => ({ ...s });

function notFound(): ApiError {
  return new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
}

function normalize(input: ServiceInput): Omit<ServiceItem, "id" | "active"> {
  const name = input.name.trim();
  const category = input.category?.trim() ?? "";
  const description = input.description?.trim() ?? "";
  const fields: Record<string, string> = {};
  if (!name) fields.nombre = "Escribe el nombre del servicio.";
  if (!Number.isInteger(input.durationMin) || input.durationMin < 1 || input.durationMin > 1440) {
    fields.duracionMin = "La duración debe ser de 1 a 1440 minutos.";
  }
  if (!Number.isInteger(input.priceMxn) || input.priceMxn < 0) fields.precioMxn = "El precio no puede ser negativo.";
  if (Object.keys(fields).length > 0) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", fields);
  }
  return {
    name,
    category,
    durationMin: input.durationMin,
    priceMxn: input.priceMxn,
    ...(description ? { description } : {}),
  };
}

/** Todo el catálogo del negocio (activos e inactivos), en el orden en que se dio de alta. */
export function getMockServices(tenantId: string): ServiceItem[] {
  return store(tenantId).map(copy);
}

export function createMockService(tenantId: string, input: ServiceInput): ServiceItem {
  const record: ServiceItem = { id: "", active: true, ...normalize(input) };
  sequence += 1;
  record.id = `s${sequence}`;
  store(tenantId).push(record);
  return copy(record);
}

export function updateMockService(tenantId: string, id: string, input: ServiceInput): ServiceItem {
  const items = store(tenantId);
  const index = items.findIndex((s) => s.id === id);
  const current = items[index];
  if (!current) throw notFound();
  const updated: ServiceItem = { id, active: current.active, ...normalize(input) };
  items[index] = updated;
  return copy(updated);
}

export function setMockServiceActive(tenantId: string, id: string, active: boolean): ServiceItem {
  const item = store(tenantId).find((s) => s.id === id);
  if (!item) throw notFound();
  item.active = active;
  return copy(item);
}
