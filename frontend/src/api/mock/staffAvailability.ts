import type { StaffAvailability, StaffAvailabilityStatus } from "@/modules/staff/types";
import { getTenantData } from "./data";

const AVAILABILITY: Record<string, StaffAvailability[]> = {
  "barberia-elite": [
    { id: "st1", name: "MARCO DÍAZ", roleLabel: "BARBERO", activeDays: [1, 2, 3, 4, 5, 6], start: "09:00", end: "18:00", status: "available" },
    { id: "st2", name: "IVÁN LÓPEZ", roleLabel: "BARBERO", activeDays: [1, 2, 3, 4, 5], start: "10:00", end: "19:00", status: "break" },
  ],
  "veterinaria-petcare": [
    { id: "st1", name: "DRA. SOFÍA RUIZ", roleLabel: "VETERINARIO", activeDays: [1, 2, 3, 4, 5], start: "09:00", end: "17:00", status: "available" },
    { id: "st2", name: "DR. PABLO ORTEGA", roleLabel: "VETERINARIO", activeDays: [1, 2, 3, 4, 5, 6], start: "10:00", end: "18:00", status: "available" },
    { id: "st3", name: "DRA. VALERIA PEÑA", roleLabel: "VETERINARIO", activeDays: [2, 3, 4, 5, 6], start: "11:00", end: "19:00", status: "off" },
  ],
  "taller-mecanico": [
    { id: "st1", name: "LUIS ANDRADE", roleLabel: "MECÁNICO", activeDays: [1, 2, 3, 4, 5, 6], start: "08:00", end: "17:00", status: "available" },
    { id: "st2", name: "ERNESTO CRUZ", roleLabel: "MECÁNICO", activeDays: [1, 2, 3, 4, 5], start: "09:00", end: "18:00", status: "available" },
  ],
};

const STORAGE_PREFIX = "citaai.staffAvailability";

export function getStaffAvailabilityStorageKey(tenantId: string): string {
  return `${STORAGE_PREFIX}.${tenantId}`;
}

export function getMockStaffAvailability(tenantId: string): StaffAvailability[] {
  return getTenantData(AVAILABILITY, tenantId).map((s) => ({ ...s, activeDays: [...s.activeDays] }));
}

function isValidStatus(value: unknown): value is StaffAvailabilityStatus {
  return value === "available" || value === "break" || value === "off";
}

export function loadStaffAvailability(tenantId: string): StaffAvailability[] {
  const fallback = getMockStaffAvailability(tenantId);
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(getStaffAvailabilityStorageKey(tenantId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return fallback;
    const valid = parsed.filter((item): item is StaffAvailability => {
      if (!item || typeof item !== "object") return false;
      const r = item as Record<string, unknown>;
      return typeof r.id === "string"
        && typeof r.name === "string"
        && typeof r.roleLabel === "string"
        && Array.isArray(r.activeDays)
        && r.activeDays.every((d) => typeof d === "number")
        && typeof r.start === "string"
        && typeof r.end === "string"
        && isValidStatus(r.status);
    });
    return valid.length > 0 ? valid.map((s) => ({ ...s, activeDays: [...s.activeDays] })) : fallback;
  } catch {
    return fallback;
  }
}

export function saveStaffAvailability(tenantId: string, items: StaffAvailability[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(getStaffAvailabilityStorageKey(tenantId), JSON.stringify(items));
}

export function getStaffAvailabilityForMember(tenantId: string, memberName: string): StaffAvailability | null {
  const name = memberName.trim().toLocaleUpperCase("es-MX");
  const items = loadStaffAvailability(tenantId);
  return items.find((i) => i.name.trim().toLocaleUpperCase("es-MX") === name) ?? null;
}
