// Giro veterinaria (spec 010): ficha de la mascota, sus tutores y su expediente clínico.
// Permisos: `mascotas:read|create|update` (admin y staff), `mascotas:delete|restore` (solo admin por defecto),
// `expediente:read|create` (admin y staff). El expediente de una mascota dada de baja se lee, pero no se le agrega nada.

import { APP_ENV } from "@/config/env";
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
import type { MascotaV1, NotaClinicaV1, VacunaV1, VisitaV1 } from "@/types/api";
import {
  toClinicalNote,
  toMascotaCambio,
  toMascotaEntrada,
  toNotaClinicaEntrada,
  toPet,
  toPetVaccine,
  toPetVisit,
  toVacunaEntrada,
  toVisitaEntrada,
} from "./adapters/pets";
import { apiClient } from "./client";
import {
  createMockNote,
  createMockPet,
  createMockVaccine,
  createMockVisit,
  getMockPet,
  listMockNotes,
  listMockPets,
  listMockVaccines,
  listMockVisits,
  replaceMockPetTutors,
  setMockPetActive,
  updateMockPet,
  type MockPetsContext,
} from "./mock/pets";
import { wait } from "./mock/shared";

/** Negocio, zona horaria y quien registra (el mock lo usa como autor; la API lo saca del token). */
export type PetsContext = MockPetsContext;

const path = (id: string) => `/mascotas/${encodeURIComponent(id)}`;

/**
 * Todas las mascotas (activas y dadas de baja), en orden de nombre. Con `customerId`, solo las de ese tutor.
 * `GET /mascotas?clienteId=` (operationId `listarMascotas`, permiso `mascotas:read`).
 */
export async function listPets(ctx: PetsContext, customerId: string | null = null): Promise<Pet[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return listMockPets(ctx.tenantId, customerId);
  }
  const { data } = await apiClient.get<MascotaV1[]>("/mascotas", {
    params: customerId ? { clienteId: Number(customerId) } : undefined,
  });
  return data.map(toPet);
}

/** `GET /mascotas/{id}` (operationId `obtenerMascota`, permiso `mascotas:read`). */
export async function getPet(ctx: PetsContext, id: string): Promise<Pet> {
  if (APP_ENV.useMockApi) {
    await wait(60);
    return getMockPet(ctx.tenantId, id);
  }
  const { data } = await apiClient.get<MascotaV1>(path(id));
  return toPet(data);
}

/**
 * `POST /mascotas` (operationId `crearMascota`, permiso `mascotas:create`).
 * Tutor que no existe → 404; tutor desactivado → 422 en `tutorIds`; nacimiento futuro → 422.
 */
export async function createPet(ctx: PetsContext, input: PetInput): Promise<Pet> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockPet(ctx, input);
  }
  const { data } = await apiClient.post<MascotaV1>("/mascotas", toMascotaEntrada(input));
  return toPet(data);
}

/**
 * Solo manda lo que cambió; si no cambió nada no llama a la API.
 * `PATCH /mascotas/{id}` (operationId `actualizarMascota`, permiso `mascotas:update`).
 */
export async function updatePet(ctx: PetsContext, current: Pet, input: PetUpdate): Promise<Pet> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return updateMockPet(ctx, current.id, input);
  }
  const body = toMascotaCambio(current, input);
  if (!body) return current;
  const { data } = await apiClient.patch<MascotaV1>(path(current.id), body);
  return toPet(data);
}

/**
 * Lista completa de tutores (al menos uno). Un tutor desactivado que ya estaba se conserva; uno nuevo debe estar activo.
 * `PUT /mascotas/{id}/tutores` (operationId `reemplazarTutores`, permiso `mascotas:update`).
 */
export async function replacePetTutors(ctx: PetsContext, id: string, tutorIds: string[]): Promise<Pet> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return replaceMockPetTutors(ctx.tenantId, id, tutorIds);
  }
  const { data } = await apiClient.put<MascotaV1>(`${path(id)}/tutores`, { tutorIds: tutorIds.map(Number) });
  return toPet(data);
}

/**
 * Baja lógica o reactivación. Nunca se borra: el expediente se conserva.
 * `POST /mascotas/{id}/desactivar` (`desactivarMascota`, `mascotas:delete`) y
 * `POST /mascotas/{id}/activar` (`activarMascota`, `mascotas:restore`). Solo admin por defecto.
 */
export async function setPetActive(ctx: PetsContext, id: string, active: boolean): Promise<Pet> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return setMockPetActive(ctx.tenantId, id, active);
  }
  const { data } = await apiClient.post<MascotaV1>(`${path(id)}/${active ? "activar" : "desactivar"}`);
  return toPet(data);
}

// ── expediente ──

/** En orden de fecha. `GET /mascotas/{id}/visitas` (operationId `listarVisitas`, permiso `expediente:read`). */
export async function listPetVisits(ctx: PetsContext, petId: string): Promise<PetVisit[]> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return listMockVisits(ctx.tenantId, petId);
  }
  const { data } = await apiClient.get<VisitaV1[]>(`${path(petId)}/visitas`);
  return data.map(toPetVisit);
}

/**
 * `POST /mascotas/{id}/visitas` (operationId `registrarVisita`, permiso `expediente:create`).
 * Cita que no es de un tutor → 422 en `citaId`; cita que ya tiene visita → 409 `VISITA_DUPLICADA`.
 */
export async function createPetVisit(ctx: PetsContext, petId: string, input: PetVisitInput): Promise<PetVisit> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockVisit(ctx, petId, input);
  }
  const { data } = await apiClient.post<VisitaV1>(`${path(petId)}/visitas`, toVisitaEntrada(input));
  return toPetVisit(data);
}

/** En orden de aplicación. `GET /mascotas/{id}/vacunas` (operationId `listarVacunas`, permiso `expediente:read`). */
export async function listPetVaccines(ctx: PetsContext, petId: string): Promise<PetVaccine[]> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return listMockVaccines(ctx.tenantId, petId);
  }
  const { data } = await apiClient.get<VacunaV1[]>(`${path(petId)}/vacunas`);
  return data.map(toPetVaccine);
}

/** `POST /mascotas/{id}/vacunas` (operationId `registrarVacuna`, permiso `expediente:create`). */
export async function createPetVaccine(ctx: PetsContext, petId: string, input: PetVaccineInput): Promise<PetVaccine> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockVaccine(ctx, petId, input);
  }
  const { data } = await apiClient.post<VacunaV1>(`${path(petId)}/vacunas`, toVacunaEntrada(input));
  return toPetVaccine(data);
}

/** En orden cronológico, con autor. `GET /mascotas/{id}/notas` (operationId `listarNotasClinicas`, `expediente:read`). */
export async function listClinicalNotes(ctx: PetsContext, petId: string): Promise<ClinicalNote[]> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return listMockNotes(ctx.tenantId, petId);
  }
  const { data } = await apiClient.get<NotaClinicaV1[]>(`${path(petId)}/notas`);
  return data.map(toClinicalNote);
}

/**
 * Solo se agregan notas (no hay edición ni borrado). Una corrección es una nota nueva con `correctsNoteId`.
 * `POST /mascotas/{id}/notas` (operationId `agregarNotaClinica`, permiso `expediente:create`).
 */
export async function createClinicalNote(ctx: PetsContext, petId: string, input: ClinicalNoteInput): Promise<ClinicalNote> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockNote(ctx, petId, input);
  }
  const { data } = await apiClient.post<NotaClinicaV1>(`${path(petId)}/notas`, toNotaClinicaEntrada(input));
  return toClinicalNote(data);
}
