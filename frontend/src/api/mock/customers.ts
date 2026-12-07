import type { CustomerRecord } from "@/modules/customers/types";
import { getTenantData } from "./data";

const CUSTOMERS: Record<string, CustomerRecord[]> = {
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

export function getMockCustomers(tenantId: string): CustomerRecord[] {
  return getTenantData(CUSTOMERS, tenantId).map((c) => ({ ...c, metadata: { ...c.metadata } }));
}
