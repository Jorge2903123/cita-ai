// Traducción del contrato v1 de veterinaria (spec 010) a los tipos internos. Funciones puras.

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
import type {
  MascotaCambioV1,
  MascotaEntradaV1,
  MascotaV1,
  NotaClinicaEntradaV1,
  NotaClinicaV1,
  VacunaEntradaV1,
  VacunaV1,
  VisitaEntradaV1,
  VisitaV1,
} from "@/types/api";

const optionalId = (value: number | null | undefined) => (typeof value === "number" ? String(value) : undefined);
const toId = (value: string | null) => (value ? Number(value) : null);
const textOrNull = (value: string) => (value.trim() ? value.trim() : null);

export function toPet(mascota: MascotaV1): Pet {
  return {
    id: String(mascota.id),
    name: mascota.nombre,
    species: mascota.especie,
    ...(mascota.raza ? { breed: mascota.raza } : {}),
    ...(mascota.fechaNacimiento ? { birthDate: mascota.fechaNacimiento } : {}),
    tutorIds: mascota.tutorIds.map(String),
    active: mascota.activo,
  };
}

export function toMascotaEntrada(input: PetInput): MascotaEntradaV1 {
  return {
    nombre: input.name.trim(),
    especie: input.species.trim(),
    raza: textOrNull(input.breed),
    fechaNacimiento: input.birthDate || null,
    tutorIds: input.tutorIds.map(Number),
  };
}

/** Solo lo que cambió. `null` si no cambió nada (no se llama a la API: `MascotaCambio` exige al menos un campo). */
export function toMascotaCambio(current: Pet, input: PetUpdate): MascotaCambioV1 | null {
  const body: MascotaCambioV1 = {};
  const name = input.name.trim();
  const species = input.species.trim();
  const breed = textOrNull(input.breed);
  const birthDate = input.birthDate || null;
  if (name !== current.name) body.nombre = name;
  if (species !== current.species) body.especie = species;
  if (breed !== (current.breed ?? null)) body.raza = breed;
  if (birthDate !== (current.birthDate ?? null)) body.fechaNacimiento = birthDate;
  return Object.keys(body).length > 0 ? body : null;
}

export function toPetVisit(visita: VisitaV1): PetVisit {
  return {
    id: String(visita.id),
    ...(optionalId(visita.citaId) ? { appointmentId: optionalId(visita.citaId) } : {}),
    reason: visita.motivo,
    ...(typeof visita.pesoKg === "number" ? { weightKg: visita.pesoKg } : {}),
    at: visita.fecha,
    ...(visita.autor ? { author: visita.autor } : {}),
  };
}

export function toVisitaEntrada(input: PetVisitInput): VisitaEntradaV1 {
  return {
    citaId: toId(input.appointmentId),
    motivo: input.reason.trim(),
    pesoKg: input.weightKg,
  };
}

export function toPetVaccine(vacuna: VacunaV1): PetVaccine {
  return {
    id: String(vacuna.id),
    name: vacuna.nombre,
    appliedOn: vacuna.aplicadaEn,
    ...(vacuna.proximaDosis ? { nextDoseOn: vacuna.proximaDosis } : {}),
    ...(optionalId(vacuna.visitaId) ? { visitId: optionalId(vacuna.visitaId) } : {}),
  };
}

export function toVacunaEntrada(input: PetVaccineInput): VacunaEntradaV1 {
  return {
    nombre: input.name.trim(),
    aplicadaEn: input.appliedOn,
    proximaDosis: input.nextDoseOn || null,
    visitaId: toId(input.visitId),
  };
}

export function toClinicalNote(nota: NotaClinicaV1): ClinicalNote {
  return {
    id: String(nota.id),
    text: nota.texto,
    ...(optionalId(nota.visitaId) ? { visitId: optionalId(nota.visitaId) } : {}),
    ...(optionalId(nota.corrigeNotaId) ? { correctsNoteId: optionalId(nota.corrigeNotaId) } : {}),
    createdAt: nota.creacion,
    ...(nota.autor ? { author: nota.autor } : {}),
  };
}

export function toNotaClinicaEntrada(input: ClinicalNoteInput): NotaClinicaEntradaV1 {
  return {
    texto: input.text.trim(),
    visitaId: toId(input.visitId),
    corrigeNotaId: toId(input.correctsNoteId),
  };
}

/** Campo del 422 (`details.campos`) → campo del formulario. `tutorIds.0` → `tutorIds`. */
export function toPetField(apiField: string): string {
  const root = apiField.split(".")[0] ?? apiField;
  const map: Record<string, string> = {
    nombre: "name",
    especie: "species",
    raza: "breed",
    fechaNacimiento: "birthDate",
    tutorIds: "tutorIds",
    citaId: "appointmentId",
    motivo: "reason",
    pesoKg: "weightKg",
    aplicadaEn: "appliedOn",
    proximaDosis: "nextDoseOn",
    visitaId: "visitId",
    texto: "text",
    corrigeNotaId: "correctsNoteId",
  };
  return map[root] ?? root;
}
