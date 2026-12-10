// Mascotas y expediente simulados. Imita las reglas de la API real (spec 010):
// - tutores: al menos uno, sin repetir; uno que no existe en el negocio → 404; uno que se agrega inactivo → 422
//   (un tutor inactivo que ya estaba ligado se conserva);
// - fecha de nacimiento futura (en la zona del negocio) → 422;
// - mascota dada de baja: se consulta, pero agregarle algo al expediente → 422;
// - visita ligada a una cita: la cita debe ser de un tutor (422) y solo una visita por cita (409 VISITA_DUPLICADA);
// - vacuna: la próxima dosis va después de la aplicación (422); la visita debe ser de la misma mascota (422);
// - notas append-only: no hay edición ni borrado; la visita y la nota corregida deben ser de la misma mascota (422).
// Vive en memoria, como los clientes (los tutores salen de ese directorio).

import type {
  ClinicalNote,
  ClinicalNoteInput,
  Pet,
  PetInput,
  PetUpdate,
  PetVaccine,
  PetVaccineInput,
  PetVisit,
  PetVisitInput,
} from "@/modules/pets/types";
import { PET_LIMITS } from "@/modules/pets/types";
import { ApiError } from "@/utils/errors";
import { todayInZone } from "@/utils/timezone";
import { getMockAppointment } from "./appointments";
import { getMockCustomers } from "./customers";

export interface MockPetsContext {
  tenantId: string;
  /** Nombre de quien registra (autor de visitas y notas). */
  actorName: string | null;
  timeZone: string | undefined;
}

interface State {
  pets: Pet[];
  visits: Map<string, PetVisit[]>;
  vaccines: Map<string, PetVaccine[]>;
  notes: Map<string, ClinicalNote[]>;
  sequence: number;
}

const stores = new Map<string, State>();
const INACTIVE_PET = "Esta mascota está dada de baja. Reactívala para registrar algo nuevo en su expediente.";

function seed(tenantId: string): State {
  const state: State = { pets: [], visits: new Map(), vaccines: new Map(), notes: new Map(), sequence: 100 };
  if (tenantId !== "veterinaria-petcare") return state;
  state.pets = [
    { id: "p1", name: "LUNA", species: "PERRO", breed: "LABRADOR", birthDate: "2021-03-14", tutorIds: ["c1", "c3"], active: true },
    { id: "p2", name: "ROCKY", species: "PERRO", breed: "BULLDOG", birthDate: "2019-08-02", tutorIds: ["c2"], active: true },
    { id: "p3", name: "MICHI", species: "GATO", breed: "SIAMÉS", birthDate: "2022-11-20", tutorIds: ["c3"], active: true },
    { id: "p4", name: "BRUNO", species: "PERRO", breed: "SCHNAUZER", tutorIds: ["c4"], active: true },
    { id: "p5", name: "COCO", species: "PERRO", breed: "POODLE", birthDate: "2016-05-30", tutorIds: ["c5"], active: false },
  ];
  state.visits.set("p1", [
    { id: "v1", reason: "CONSULTA GENERAL Y VACUNA ANUAL", weightKg: 24, at: "2026-06-10T10:15:00-06:00", author: "ANA MARTÍNEZ" },
    { id: "v2", reason: "COJERA EN PATA TRASERA", weightKg: 24.5, at: "2026-11-28T17:40:00-06:00", author: "CARLOS RIVERA" },
  ]);
  state.visits.set("p2", [
    { id: "v3", reason: "REVISIÓN DE PIEL", weightKg: 12, at: "2026-10-03T12:00:00-06:00", author: "CARLOS RIVERA" },
  ]);
  state.vaccines.set("p1", [
    { id: "x1", name: "RABIA", appliedOn: "2026-06-10", nextDoseOn: "2027-06-10", visitId: "v1" },
    { id: "x2", name: "MÚLTIPLE (DHPPI)", appliedOn: "2025-12-01", nextDoseOn: "2026-12-01" },
  ]);
  state.vaccines.set("p2", [{ id: "x3", name: "RABIA", appliedOn: "2025-12-20", nextDoseOn: "2026-12-20" }]);
  state.notes.set("p1", [
    { id: "n1", text: "Sana. Se aplica vacuna antirrábica. Próxima revisión en 6 meses.", visitId: "v1", createdAt: "2026-06-10T10:40:00-06:00", author: "ANA MARTÍNEZ" },
    { id: "n2", text: "Cojera leve en la pata trasera derecha. Reposo 7 días y antiinflamatorio.", visitId: "v2", createdAt: "2026-11-28T18:05:00-06:00", author: "CARLOS RIVERA" },
    { id: "n3", text: "Corrección: la cojera es en la pata trasera IZQUIERDA. Mismo tratamiento.", visitId: "v2", correctsNoteId: "n2", createdAt: "2026-11-28T18:20:00-06:00", author: "CARLOS RIVERA" },
  ]);
  return state;
}

function state(tenantId: string): State {
  let current = stores.get(tenantId);
  if (!current) {
    current = seed(tenantId);
    stores.set(tenantId, current);
  }
  return current;
}

const notFound = () => new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
const invalid = (fields: Record<string, string>) =>
  new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", fields);
const byName = (a: Pet, b: Pet) => a.name.localeCompare(b.name, "es-MX", { sensitivity: "base" }) || a.id.localeCompare(b.id);
const copyPet = (p: Pet): Pet => ({ ...p, tutorIds: [...p.tutorIds] });

function nextId(s: State, prefix: string): string {
  s.sequence += 1;
  return `${prefix}${s.sequence}`;
}

function findPet(tenantId: string, id: string): Pet {
  const pet = state(tenantId).pets.find((p) => p.id === id);
  if (!pet) throw notFound();
  return pet;
}

function activePet(tenantId: string, id: string): Pet {
  const pet = findPet(tenantId, id);
  if (!pet.active) throw new ApiError(INACTIVE_PET, 422, "VALIDACION_FALLIDA");
  return pet;
}

function checkText(fields: Record<string, string>, key: string, value: string, max: number, label: string) {
  if (!value.trim()) fields[key] = `Escribe ${label}.`;
  else if (value.trim().length > max) fields[key] = `Usa ${max} caracteres o menos.`;
}

function checkBirthDate(fields: Record<string, string>, value: string, timeZone: string | undefined) {
  if (value && value > todayInZone(timeZone)) fields.fechaNacimiento = "La fecha de nacimiento no puede ser futura.";
}

/** R1/R2: lista sin repetidos y al menos uno; todos existen (si no → 404); los que se agregan, activos (si no → 422). */
function checkTutors(tenantId: string, ids: string[], current: string[]): void {
  if (ids.length === 0) throw invalid({ tutorIds: "Elige al menos un tutor." });
  if (new Set(ids).size !== ids.length) throw invalid({ tutorIds: "No repitas un tutor." });
  const customers = getMockCustomers(tenantId);
  const found = ids.map((id) => customers.find((c) => c.id === id));
  if (found.some((c) => !c)) throw notFound();
  const added = found.filter((c) => c && !current.includes(c.id));
  if (added.some((c) => c && !c.active)) {
    throw invalid({ tutorIds: "Ese cliente está desactivado; no se puede agregar como tutor." });
  }
}

const sortIds = (ids: string[]) =>
  [...ids].sort((a, b) => Number(a.replace(/\D/g, "")) - Number(b.replace(/\D/g, "")) || a.localeCompare(b));

// ── ficha ──

export function listMockPets(tenantId: string, customerId: string | null): Pet[] {
  return state(tenantId).pets
    .filter((p) => !customerId || p.tutorIds.includes(customerId))
    .sort(byName)
    .map(copyPet);
}

export function getMockPet(tenantId: string, id: string): Pet {
  return copyPet(findPet(tenantId, id));
}

export function createMockPet(ctx: MockPetsContext, input: PetInput): Pet {
  const fields: Record<string, string> = {};
  checkText(fields, "nombre", input.name, PET_LIMITS.name, "el nombre");
  checkText(fields, "especie", input.species, PET_LIMITS.species, "la especie");
  if (input.breed.trim().length > PET_LIMITS.breed) fields.raza = `Usa ${PET_LIMITS.breed} caracteres o menos.`;
  checkBirthDate(fields, input.birthDate, ctx.timeZone);
  if (Object.keys(fields).length > 0) throw invalid(fields);
  checkTutors(ctx.tenantId, input.tutorIds, []);

  const s = state(ctx.tenantId);
  const pet: Pet = {
    id: nextId(s, "p"),
    name: input.name.trim(),
    species: input.species.trim(),
    ...(input.breed.trim() ? { breed: input.breed.trim() } : {}),
    ...(input.birthDate ? { birthDate: input.birthDate } : {}),
    tutorIds: sortIds(input.tutorIds),
    active: true,
  };
  s.pets.push(pet);
  return copyPet(pet);
}

export function updateMockPet(ctx: MockPetsContext, id: string, input: PetUpdate): Pet {
  const pet = findPet(ctx.tenantId, id);
  const fields: Record<string, string> = {};
  checkText(fields, "nombre", input.name, PET_LIMITS.name, "el nombre");
  checkText(fields, "especie", input.species, PET_LIMITS.species, "la especie");
  if (input.breed.trim().length > PET_LIMITS.breed) fields.raza = `Usa ${PET_LIMITS.breed} caracteres o menos.`;
  checkBirthDate(fields, input.birthDate, ctx.timeZone);
  if (Object.keys(fields).length > 0) throw invalid(fields);

  pet.name = input.name.trim();
  pet.species = input.species.trim();
  if (input.breed.trim()) pet.breed = input.breed.trim();
  else delete pet.breed;
  if (input.birthDate) pet.birthDate = input.birthDate;
  else delete pet.birthDate;
  return copyPet(pet);
}

export function replaceMockPetTutors(tenantId: string, id: string, tutorIds: string[]): Pet {
  const pet = findPet(tenantId, id);
  checkTutors(tenantId, tutorIds, pet.tutorIds);
  pet.tutorIds = sortIds(tutorIds);
  return copyPet(pet);
}

export function setMockPetActive(tenantId: string, id: string, active: boolean): Pet {
  const pet = findPet(tenantId, id);
  pet.active = active;
  return copyPet(pet);
}

// ── expediente ──

export function listMockVisits(tenantId: string, petId: string): PetVisit[] {
  findPet(tenantId, petId);
  return [...(state(tenantId).visits.get(petId) ?? [])]
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
    .map((v) => ({ ...v }));
}

export function createMockVisit(ctx: MockPetsContext, petId: string, input: PetVisitInput): PetVisit {
  const pet = activePet(ctx.tenantId, petId);
  const fields: Record<string, string> = {};
  checkText(fields, "motivo", input.reason, PET_LIMITS.reason, "el motivo");
  if (input.weightKg !== null && (input.weightKg < 0 || input.weightKg > PET_LIMITS.maxWeightKg)) fields.pesoKg = "Revisa el peso.";
  if (Object.keys(fields).length > 0) throw invalid(fields);

  const s = state(ctx.tenantId);
  if (input.appointmentId) {
    const appointment = getMockAppointment(ctx.tenantId, input.appointmentId);
    if (!appointment || !pet.tutorIds.includes(appointment.customerId)) {
      throw invalid({ citaId: "Esa cita no es de un tutor de esta mascota." });
    }
    const taken = [...s.visits.values()].some((list) => list.some((v) => v.appointmentId === input.appointmentId));
    if (taken) throw new ApiError("Esta consulta ya tiene una visita registrada.", 409, "VISITA_DUPLICADA");
  }

  const visit: PetVisit = {
    id: nextId(s, "v"),
    ...(input.appointmentId ? { appointmentId: input.appointmentId } : {}),
    reason: input.reason.trim(),
    ...(input.weightKg !== null ? { weightKg: input.weightKg } : {}),
    at: new Date().toISOString(),
    ...(ctx.actorName ? { author: ctx.actorName } : {}),
  };
  s.visits.set(petId, [...(s.visits.get(petId) ?? []), visit]);
  return { ...visit };
}

function visitOfPet(s: State, petId: string, visitId: string | null): boolean {
  return !visitId || (s.visits.get(petId) ?? []).some((v) => v.id === visitId);
}

export function listMockVaccines(tenantId: string, petId: string): PetVaccine[] {
  findPet(tenantId, petId);
  return [...(state(tenantId).vaccines.get(petId) ?? [])]
    .sort((a, b) => a.appliedOn.localeCompare(b.appliedOn) || a.id.localeCompare(b.id))
    .map((v) => ({ ...v }));
}

export function createMockVaccine(ctx: MockPetsContext, petId: string, input: PetVaccineInput): PetVaccine {
  activePet(ctx.tenantId, petId);
  const fields: Record<string, string> = {};
  checkText(fields, "nombre", input.name, PET_LIMITS.vaccine, "el nombre de la vacuna");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.appliedOn)) fields.aplicadaEn = "Elige la fecha en que se aplicó.";
  if (input.nextDoseOn && input.appliedOn && input.nextDoseOn <= input.appliedOn) {
    fields.proximaDosis = "La próxima dosis debe ser posterior a la fecha de aplicación.";
  }
  if (Object.keys(fields).length > 0) throw invalid(fields);
  const s = state(ctx.tenantId);
  if (!visitOfPet(s, petId, input.visitId)) throw invalid({ visitaId: "Esa visita no es de esta mascota." });

  const vaccine: PetVaccine = {
    id: nextId(s, "x"),
    name: input.name.trim(),
    appliedOn: input.appliedOn,
    ...(input.nextDoseOn ? { nextDoseOn: input.nextDoseOn } : {}),
    ...(input.visitId ? { visitId: input.visitId } : {}),
  };
  s.vaccines.set(petId, [...(s.vaccines.get(petId) ?? []), vaccine]);
  return { ...vaccine };
}

export function listMockNotes(tenantId: string, petId: string): ClinicalNote[] {
  findPet(tenantId, petId);
  return [...(state(tenantId).notes.get(petId) ?? [])]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((n) => ({ ...n }));
}

export function createMockNote(ctx: MockPetsContext, petId: string, input: ClinicalNoteInput): ClinicalNote {
  activePet(ctx.tenantId, petId);
  const text = input.text.trim();
  if (!text) throw invalid({ texto: "Escribe la nota." });
  if (text.length > PET_LIMITS.note) throw invalid({ texto: `Usa ${PET_LIMITS.note} caracteres o menos.` });
  const s = state(ctx.tenantId);
  const fields: Record<string, string> = {};
  if (!visitOfPet(s, petId, input.visitId)) fields.visitaId = "Esa visita no es de esta mascota.";
  if (input.correctsNoteId && !(s.notes.get(petId) ?? []).some((n) => n.id === input.correctsNoteId)) {
    fields.corrigeNotaId = "Esa nota no es de esta mascota.";
  }
  if (Object.keys(fields).length > 0) throw invalid(fields);

  const note: ClinicalNote = {
    id: nextId(s, "n"),
    text,
    ...(input.visitId ? { visitId: input.visitId } : {}),
    ...(input.correctsNoteId ? { correctsNoteId: input.correctsNoteId } : {}),
    createdAt: new Date().toISOString(),
    ...(ctx.actorName ? { author: ctx.actorName } : {}),
  };
  s.notes.set(petId, [...(s.notes.get(petId) ?? []), note]);
  return { ...note };
}
