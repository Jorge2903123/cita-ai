// Directorio simulado. Imita las reglas de la API real (spec 003): teléfono E.164 único por negocio (409),
// búsqueda por nombre o dígitos del teléfono, solo activos por defecto, baja lógica (nunca se borra).
// Los cambios viven en memoria hasta recargar.

import type {
  CustomerInput,
  CustomerListParams,
  CustomerPage,
  CustomerRecord,
} from "@/modules/customers/types";
import { ApiError } from "@/utils/errors";
import { normalizePhoneE164 } from "@/utils/forms";

type Seed = Omit<CustomerRecord, "acceptsWhatsapp" | "active"> & { lastVisit: string };

const FALLBACK_TENANT = "barberia-elite";
const PAGE_SIZE = 20;

const CUSTOMERS: Record<string, Seed[]> = {
  "barberia-elite": [
    { id: "c1", name: "Luis Herrera", phone: "55 1020 3344", email: "luis.herrera@mail.com", lastVisit: "2026-12-06", notes: "Prefiere citas matutinas", metadata: { style: "Fade medio", preferred_barber: "Marco Díaz", allergies: "Ninguna" } },
    { id: "c2", name: "Jorge Ramírez", phone: "55 8834 1122", email: "jorge.r@mail.com", lastVisit: "2026-12-06", notes: "", metadata: { style: "Clásico lateral", preferred_barber: "Marco Díaz", allergies: "Piel sensible" } },
    { id: "c3", name: "Pedro Sánchez", phone: "55 7712 9088", lastVisit: "2026-11-28", notes: "Le gusta afeitado con toalla caliente", metadata: { style: "Barba completa", preferred_barber: "Iván López", allergies: "Alergia a mentol" } },
    { id: "c4", name: "Andrés Morales", phone: "55 4401 2277", email: "andres.m@mail.com", lastVisit: "2026-11-20", notes: "", metadata: { style: "Corte escolar", preferred_barber: "Iván López", allergies: "Ninguna" } },
    { id: "c5", name: "Miguel Torres", phone: "55 9981 5566", lastVisit: "2026-12-01", notes: "Cliente frecuente", metadata: { style: "Fade alto + barba", preferred_barber: "Marco Díaz", allergies: "Ninguna" } },
  ],
  "veterinaria-petcare": [
    { id: "c1", name: "María López", phone: "55 2234 8899", email: "maria.lopez@mail.com", lastVisit: "2026-12-06", notes: "Traer cartilla", metadata: { pet_name: "Luna", species_breed: "Perro / Labrador", weight_vaccines: "24 kg / al día" } },
    { id: "c2", name: "Carlos Méndez", phone: "55 6610 3345", email: "carlos.m@mail.com", lastVisit: "2026-12-06", notes: "Nervioso en consulta", metadata: { pet_name: "Rocky", species_breed: "Perro / Bulldog", weight_vaccines: "12 kg / refuerzo pendiente" } },
    { id: "c3", name: "Ana Torres", phone: "55 9090 1212", lastVisit: "2026-12-04", notes: "Post-operatorio", metadata: { pet_name: "Michi", species_breed: "Gato / Siamés", weight_vaccines: "4.2 kg / al día" } },
    { id: "c4", name: "Fernanda Gil", phone: "55 7833 4501", email: "fer.gil@mail.com", lastVisit: "2026-11-29", notes: "", metadata: { pet_name: "Bruno", species_breed: "Perro / Schnauzer", weight_vaccines: "8 kg / al día" } },
    { id: "c5", name: "Ricardo Salas", phone: "55 1288 7744", lastVisit: "2026-11-15", notes: "Dieta especial", metadata: { pet_name: "Coco", species_breed: "Perro / Poodle", weight_vaccines: "6 kg / desparasitación pendiente" } },
  ],
  "taller-mecanico": [
    { id: "c1", name: "Roberto Jiménez", phone: "55 3401 7788", email: "roberto.j@mail.com", lastVisit: "2026-12-06", notes: "Prefiere refacciones originales", metadata: { vehicle_model: "VW Jetta 2019", plate: "PQR-234-A", mileage: "78,500 km" } },
    { id: "c2", name: "Patricia Nava", phone: "55 6672 1109", lastVisit: "2026-12-06", notes: "Falla intermitente en luces", metadata: { vehicle_model: "Nissan Versa 2021", plate: "TUV-908-B", mileage: "42,100 km" } },
    { id: "c3", name: "Héctor Molina", phone: "55 8911 2200", email: "hector.m@mail.com", lastVisit: "2026-11-30", notes: "", metadata: { vehicle_model: "Toyota Corolla 2018", plate: "JKL-556-C", mileage: "96,300 km" } },
    { id: "c4", name: "Sandra Ríos", phone: "55 2209 8876", lastVisit: "2026-11-18", notes: "Revisar ruido en frenos", metadata: { vehicle_model: "Mazda 3 2020", plate: "MNO-771-D", mileage: "61,200 km" } },
    { id: "c5", name: "Daniel Ortiz", phone: "55 5580 3344", email: "daniel.ortiz@mail.com", lastVisit: "2026-12-02", notes: "", metadata: { vehicle_model: "Honda Civic 2022", plate: "ABC-102-E", mileage: "28,900 km" } },
  ],
};

const stores = new Map<string, CustomerRecord[]>();
let sequence = 1000;

function store(tenantId: string): CustomerRecord[] {
  const key = tenantId in CUSTOMERS ? tenantId : FALLBACK_TENANT;
  let items = stores.get(key);
  if (!items) {
    items = (CUSTOMERS[key] ?? []).map(({ lastVisit: _lastVisit, ...seed }) => ({
      ...seed,
      phone: normalizePhoneE164(seed.phone) ?? seed.phone,
      acceptsWhatsapp: true,
      active: true,
      metadata: { ...seed.metadata },
    }));
    stores.set(key, items);
  }
  return items;
}

const copy = (c: CustomerRecord): CustomerRecord => ({ ...c, metadata: { ...c.metadata } });
const byName = (a: CustomerRecord, b: CustomerRecord) => a.name.localeCompare(b.name, "es-MX", { sensitivity: "base" });

function notFound(): ApiError {
  return new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
}

function assertPhoneFree(items: CustomerRecord[], phone: string, exceptId?: string) {
  if (items.some((c) => c.phone === phone && c.id !== exceptId)) {
    throw new ApiError("Ya tienes un cliente con ese teléfono.", 409, "TELEFONO_DUPLICADO");
  }
}

function normalizedPhone(phone: string): string {
  const value = normalizePhoneE164(phone);
  if (!value) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", {
      telefono: "El teléfono no es válido.",
    });
  }
  return value;
}

/** Todos los clientes del negocio (activos e inactivos), en orden de nombre. */
export function getMockCustomers(tenantId: string): CustomerRecord[] {
  return store(tenantId).slice().sort(byName).map(copy);
}

export function listMockCustomers(tenantId: string, params: CustomerListParams): CustomerPage {
  const q = params.query.trim().toLocaleLowerCase("es-MX");
  const digits = params.query.replace(/\D/g, "");
  const matches = store(tenantId)
    .filter((c) => c.active === params.active)
    .filter((c) => !q || c.name.toLocaleLowerCase("es-MX").includes(q) || (digits.length > 0 && c.phone.replace(/\D/g, "").includes(digits)))
    .sort(byName);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const start = (params.page - 1) * PAGE_SIZE;
  return { items: matches.slice(start, start + PAGE_SIZE).map(copy), total: matches.length, page: params.page, pages };
}

export function createMockCustomerRecord(tenantId: string, input: CustomerInput): CustomerRecord {
  const items = store(tenantId);
  const phone = normalizedPhone(input.phone);
  assertPhoneFree(items, phone);
  sequence += 1;
  const record: CustomerRecord = {
    id: `c${sequence}`,
    name: input.name.trim(),
    phone,
    ...(input.email?.trim() ? { email: input.email.trim().toLowerCase() } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    acceptsWhatsapp: input.acceptsWhatsapp,
    metadata: { ...input.metadata },
    active: true,
  };
  items.push(record);
  return copy(record);
}

export function updateMockCustomer(tenantId: string, id: string, input: CustomerInput): CustomerRecord {
  const items = store(tenantId);
  const index = items.findIndex((c) => c.id === id);
  const current = items[index];
  if (!current) throw notFound();
  const phone = normalizedPhone(input.phone);
  assertPhoneFree(items, phone, id);
  const updated: CustomerRecord = {
    id,
    name: input.name.trim(),
    phone,
    ...(input.email?.trim() ? { email: input.email.trim().toLowerCase() } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    acceptsWhatsapp: input.acceptsWhatsapp,
    metadata: { ...input.metadata },
    active: current.active,
  };
  items[index] = updated;
  return copy(updated);
}

export function setMockCustomerActive(tenantId: string, id: string, active: boolean): CustomerRecord {
  const item = store(tenantId).find((c) => c.id === id);
  if (!item) throw notFound();
  item.active = active;
  return copy(item);
}
