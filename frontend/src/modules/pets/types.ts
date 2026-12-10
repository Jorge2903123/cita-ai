// Ficha de la mascota y su expediente clínico (spec 010). Las vistas solo ven estos tipos, nunca el contrato.

export interface Pet {
  id: string;
  name: string;
  species: string;
  breed?: string;
  /** `YYYY-MM-DD`. */
  birthDate?: string;
  /** Clientes tutores (al menos uno). */
  tutorIds: string[];
  /** Baja lógica: su expediente se conserva y se puede consultar, pero no se le agrega nada. */
  active: boolean;
}

export interface PetInput {
  name: string;
  species: string;
  breed: string;
  /** `YYYY-MM-DD` o vacío. */
  birthDate: string;
  /** Solo en el alta. En la edición los tutores se cambian aparte. */
  tutorIds: string[];
}

export type PetUpdate = Omit<PetInput, "tutorIds">;

export interface PetVisit {
  id: string;
  appointmentId?: string;
  reason: string;
  weightKg?: number;
  /** Instante ISO con el desfase del negocio. */
  at: string;
  author?: string;
}

export interface PetVisitInput {
  appointmentId: string | null;
  reason: string;
  weightKg: number | null;
}

export interface PetVaccine {
  id: string;
  name: string;
  /** `YYYY-MM-DD`. */
  appliedOn: string;
  nextDoseOn?: string;
  visitId?: string;
}

export interface PetVaccineInput {
  name: string;
  appliedOn: string;
  nextDoseOn: string | null;
  visitId: string | null;
}

export interface ClinicalNote {
  id: string;
  text: string;
  visitId?: string;
  /** Nota que esta corrige (la original no cambia). */
  correctsNoteId?: string;
  /** Instante ISO con el desfase del negocio. */
  createdAt: string;
  author?: string;
}

export interface ClinicalNoteInput {
  text: string;
  visitId: string | null;
  correctsNoteId: string | null;
}

/** Límites del contrato. */
export const PET_LIMITS = {
  name: 120,
  species: 60,
  breed: 80,
  reason: 500,
  vaccine: 120,
  note: 5000,
  maxWeightKg: 9999.99,
} as const;

/** Sugerencias para el campo especie (texto libre en la API). */
export const SPECIES_SUGGESTIONS = ["PERRO", "GATO", "AVE", "CONEJO", "HURÓN", "REPTIL", "ROEDOR"];

/** Vacunas que vencen en estos días o menos se marcan como "Próxima". */
export const VACCINE_DUE_SOON_DAYS = 30;

export type VaccineStatus = "overdue" | "due_soon" | "ok" | "none";

/** Estado de la próxima dosis respecto a "hoy" en la zona del negocio. */
export function vaccineStatus(nextDoseOn: string | undefined, today: string): VaccineStatus {
  if (!nextDoseOn) return "none";
  if (nextDoseOn < today) return "overdue";
  const limit = addDaysIso(today, VACCINE_DUE_SOON_DAYS);
  return nextDoseOn <= limit ? "due_soon" : "ok";
}

/** Edad legible a partir de la fecha de nacimiento ("3 años", "5 meses", "2 semanas"). */
export function petAge(birthDate: string | undefined, today: string): string | null {
  if (!birthDate) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  if (!by || !bm || !bd || !ty || !tm || !td) return null;
  let months = (ty - by) * 12 + (tm - bm);
  if (td < bd) months -= 1;
  if (months >= 12) {
    const years = Math.floor(months / 12);
    return `${years} ${years === 1 ? "año" : "años"}`;
  }
  if (months >= 1) return `${months} ${months === 1 ? "mes" : "meses"}`;
  const days = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
  if (days < 0) return null;
  const weeks = Math.floor(days / 7);
  if (weeks >= 1) return `${weeks} ${weeks === 1 ? "semana" : "semanas"}`;
  return `${days} ${days === 1 ? "día" : "días"}`;
}

function addDaysIso(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return next.toISOString().slice(0, 10);
}

/** Peso del formulario → número con dos decimales, o error en texto simple. Vacío = sin peso. */
export function parseWeight(value: string): { ok: true; value: number | null } | { ok: false; message: string } {
  const text = value.trim().replace(",", ".");
  if (!text) return { ok: true, value: null };
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { ok: false, message: "Escribe el peso en kilos, con hasta dos decimales (por ejemplo 12.5)." };
  const weight = Number(text);
  if (weight > PET_LIMITS.maxWeightKg) return { ok: false, message: "Ese peso es demasiado alto. Revísalo." };
  return { ok: true, value: weight };
}
