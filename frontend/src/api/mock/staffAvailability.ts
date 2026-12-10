// Equipo simulado. Imita las reglas de la API real (specs 001 y 006): nombre obligatorio, horario por franjas
// (fin después del inicio, sin encimarse en el mismo día), baja lógica y QR que se rota (el anterior deja de servir).
// Se guarda en localStorage para que la página del QR, abierta en otra pestaña, vea los mismos datos.

import type { WorkingHours } from "@/modules/appointments/types";
import type {
  PublicStaffProfile,
  StaffAvailabilityStatus,
  StaffMember,
  StaffMemberInput,
  StaffQrLink,
} from "@/modules/staff/types";
import { ApiError } from "@/utils/errors";

type Seed = { id: string; name: string; roleLabel: string; activeDays: number[]; start: string; end: string; status: StaffAvailabilityStatus };

const SEEDS: Record<string, Seed[]> = {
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

const FALLBACK_TENANT = "barberia-elite";
const STORAGE_PREFIX = "citaai.mock.staff.v2";
const QR_STORAGE_KEY = "citaai.mock.staffQr.v1";

type QrRecord = { tenantKey: string; staffId: string; revoked: boolean };

const memory = new Map<string, string>();

function readJson<T>(key: string): T | null {
  try {
    const raw = typeof window !== "undefined" && window.localStorage ? window.localStorage.getItem(key) : memory.get(key) ?? null;
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  const raw = JSON.stringify(value);
  if (typeof window !== "undefined" && window.localStorage) window.localStorage.setItem(key, raw);
  else memory.set(key, raw);
}

function tenantKey(tenantId: string): string {
  return tenantId in SEEDS ? tenantId : FALLBACK_TENANT;
}

function seedMembers(key: string): StaffMember[] {
  return (SEEDS[key] ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    roleLabel: s.roleLabel,
    active: true,
    status: s.status,
    schedule: s.activeDays.map((weekday) => ({ weekday, start: s.start, end: s.end })),
  }));
}

function isMember(value: unknown): value is StaffMember {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return typeof r.id === "string" && typeof r.name === "string" && typeof r.roleLabel === "string"
    && typeof r.active === "boolean" && (r.status === "available" || r.status === "break" || r.status === "off")
    && Array.isArray(r.schedule);
}

function load(key: string): StaffMember[] {
  const stored = readJson<unknown>(`${STORAGE_PREFIX}.${key}`);
  if (Array.isArray(stored) && stored.every(isMember)) return stored;
  return seedMembers(key);
}

function save(key: string, items: StaffMember[]): void {
  writeJson(`${STORAGE_PREFIX}.${key}`, items);
}

const copy = (m: StaffMember): StaffMember => ({ ...m, schedule: m.schedule.map((s) => ({ ...s })) });

function notFound(): ApiError {
  return new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
}

function invalid(fields: Record<string, string>): ApiError {
  return new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", fields);
}

function mutate(tenantId: string, id: string, change: (member: StaffMember) => void): StaffMember {
  const key = tenantKey(tenantId);
  const items = load(key);
  const member = items.find((m) => m.id === id);
  if (!member) throw notFound();
  change(member);
  save(key, items);
  return copy(member);
}

function normalizeInput(input: StaffMemberInput): { name: string; roleLabel: string } {
  const name = input.name.trim();
  if (!name) throw invalid({ nombre: "Escribe el nombre." });
  return { name, roleLabel: input.roleLabel?.trim() ?? "" };
}

const toMinutes = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Mismas reglas que `PUT /profesionales/{id}/horarios`: errores por posición (`0.fin`, `1.inicio`). */
function validateSchedule(schedule: WorkingHours[]): WorkingHours[] {
  const fields: Record<string, string> = {};
  schedule.forEach((slot, index) => {
    if (toMinutes(slot.end) <= toMinutes(slot.start)) {
      fields[`${index}.fin`] = "La hora de salida debe ser después de la de entrada.";
      return;
    }
    const overlaps = schedule.some((other, j) => j < index && other.weekday === slot.weekday
      && toMinutes(slot.start) < toMinutes(other.end) && toMinutes(other.start) < toMinutes(slot.end));
    if (overlaps) fields[`${index}.inicio`] = "Se encima con otra franja del mismo día.";
  });
  if (Object.keys(fields).length > 0) throw invalid(fields);
  return schedule
    .map((s) => ({ ...s }))
    .sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.start.localeCompare(b.start));
}

/** Liga (o desliga con `null`) un usuario. Las reglas (activo, no ligado a otro) las revisa `mock/users.ts`. */
export function setMockStaffUser(tenantId: string, id: string, userId: string | null): StaffMember {
  return mutate(tenantId, id, (member) => {
    if (userId) member.userId = userId;
    else delete member.userId;
  });
}

/** Todo el equipo (activos e inactivos), en orden de alta. */
export function getMockStaff(tenantId: string): StaffMember[] {
  return load(tenantKey(tenantId)).map(copy);
}

export function createMockStaff(tenantId: string, input: StaffMemberInput): StaffMember {
  const key = tenantKey(tenantId);
  const items = load(key);
  const next = items.reduce((max, m) => Math.max(max, Number(m.id.replace(/\D/g, "")) || 0), 0) + 1;
  const member: StaffMember = { id: `st${next}`, ...normalizeInput(input), active: true, status: "available", schedule: [] };
  items.push(member);
  save(key, items);
  return copy(member);
}

export function updateMockStaff(tenantId: string, id: string, input: StaffMemberInput): StaffMember {
  const values = normalizeInput(input);
  return mutate(tenantId, id, (m) => Object.assign(m, values));
}

export function setMockStaffStatus(tenantId: string, id: string, status: StaffAvailabilityStatus): StaffMember {
  return mutate(tenantId, id, (m) => { m.status = status; });
}

export function replaceMockStaffSchedule(tenantId: string, id: string, schedule: WorkingHours[]): WorkingHours[] {
  const valid = validateSchedule(schedule);
  return mutate(tenantId, id, (m) => { m.schedule = valid; }).schedule;
}

/** En el mock no se revisan citas futuras (la API real responde 409 `PROFESIONAL_CON_CITAS_ACTIVAS`). */
export function setMockStaffActive(tenantId: string, id: string, active: boolean): StaffMember {
  return mutate(tenantId, id, (m) => { m.active = active; });
}

/** Emite o rota el QR: el anterior del mismo profesional queda revocado (410). */
export function issueMockStaffQr(tenantId: string, id: string): StaffQrLink {
  const key = tenantKey(tenantId);
  const member = load(key).find((m) => m.id === id);
  if (!member) throw notFound();
  if (!member.active) throw new ApiError("Reactiva a este profesional antes de generar su QR.", 409, "CONFLICTO");
  const records = readJson<Record<string, QrRecord>>(QR_STORAGE_KEY) ?? {};
  for (const record of Object.values(records)) {
    if (record.tenantKey === key && record.staffId === id) record.revoked = true;
  }
  const token = `mock-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  records[token] = { tenantKey: key, staffId: id, revoked: false };
  writeJson(QR_STORAGE_KEY, records);
  const origin = typeof window !== "undefined" && window.location ? window.location.origin : "http://localhost:5173";
  return { url: `${origin}/p/${token}` };
}

function resolveQr(token: string): { key: string; member: StaffMember } {
  const record = (readJson<Record<string, QrRecord>>(QR_STORAGE_KEY) ?? {})[token];
  if (!record) throw notFound();
  if (record.revoked) throw new ApiError("Este enlace ya no es válido. Pide uno nuevo al negocio.", 410, "ENLACE_VENCIDO");
  const member = load(record.tenantKey).find((m) => m.id === record.staffId);
  if (!member) throw notFound();
  if (!member.active) throw new ApiError("Este enlace ya no es válido. Pide uno nuevo al negocio.", 410, "ENLACE_VENCIDO");
  return { key: record.tenantKey, member };
}

const BUSINESS_NAMES: Record<string, string> = {
  "barberia-elite": "Barbería Elite",
  "veterinaria-petcare": "Veterinaria PetCare",
  "taller-mecanico": "Taller MotorLab",
};

function toPublic(key: string, member: StaffMember): PublicStaffProfile {
  return {
    name: member.name,
    businessName: BUSINESS_NAMES[key] ?? key,
    status: member.status,
    schedule: member.schedule.map((s) => ({ ...s })),
  };
}

export function getMockPublicStaff(token: string): PublicStaffProfile {
  const { key, member } = resolveQr(token);
  return toPublic(key, member);
}

export function setMockPublicStaffStatus(token: string, status: StaffAvailabilityStatus): PublicStaffProfile {
  const { key, member } = resolveQr(token);
  return toPublic(key, setMockStaffStatus(key, member.id, status));
}

export function replaceMockPublicStaffSchedule(token: string, schedule: WorkingHours[]): PublicStaffProfile {
  const { key, member } = resolveQr(token);
  replaceMockStaffSchedule(key, member.id, schedule);
  return getMockPublicStaff(token);
}
