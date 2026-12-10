// Avisos de disponibilidad que ve el dueño ANTES de guardar. Solo informan: la API decide (traslape → 409;
// fuera de horario, día no laboral o profesional no disponible → la cita se guarda con avisos).

import { weekdayOf } from "@/utils/timezone";
import type { BookingProfessionalOption } from "./types";

export type AvailabilityIssue = { tone: "warn" | "off"; message: string };

export const AVAILABILITY_LABELS = {
  available: "Disponible",
  break: "En descanso",
  off: "No disponible",
} as const;

export function toMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function getAvailabilityIssue(
  professional: BookingProfessionalOption | null | undefined,
  date: string,
  start: string,
  end: string,
): AvailabilityIssue | null {
  if (!professional) return null;
  if (professional.availability === "off") {
    return { tone: "off", message: "Este profesional está marcado como no disponible." };
  }
  if (professional.availability === "break") {
    return { tone: "warn", message: "Este profesional está en descanso." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const hours = professional.schedule.filter((h) => h.weekday === weekdayOf(date));
  if (hours.length === 0) {
    return { tone: "warn", message: "Ese día no está en el horario de este profesional." };
  }
  if (!start || !end) return null;

  const fits = hours.some((h) => toMinutes(start) >= toMinutes(h.start) && toMinutes(end) <= toMinutes(h.end));
  if (!fits) {
    const ranges = hours.map((h) => `${h.start}–${h.end}`).join(", ");
    return { tone: "warn", message: `Fuera de su horario (${ranges}).` };
  }
  return null;
}
