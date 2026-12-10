// Agenda simulada. Imita las reglas de la API real (spec 004) para que el cambio mock ↔ http no cambie la vista:
// traslape → 409, fecha pasada → 422, cancelar sin motivo → 422, transición inválida → 409,
// fuera de horario → se guarda con aviso. Los cambios viven en memoria hasta recargar.

import {
  ACTIVE_STATUSES,
  canTransition,
  type Appointment,
  type AppointmentStatus,
  type AvailableSlot,
  type BookingCustomerOption,
  type BookingProfessionalOption,
  type BookingServiceOption,
  type CreateAppointmentResult,
  type DateRange,
  type NewAppointmentInput,
  type NewCustomerInput,
  type AppointmentHistoryEntry,
  type AppointmentLink,
  type PublicAppointment,
  type PublicSlot,
  type RescheduleInput,
  FINAL_STATUSES,
  RESCHEDULABLE_STATUSES,
} from "@/modules/appointments/types";
import { ApiError } from "@/utils/errors";
import { addMinutesToTime, todayLocalIso, toUpperText } from "@/utils/forms";
import { weekdayOf } from "@/utils/timezone";
import { createMockCustomerRecord, getMockCustomers, listMockCustomers } from "./customers";
import { getMockServices } from "./services";
import { getMockStaff } from "./staffAvailability";

type Seed = Pick<Appointment, "start" | "end" | "customerName" | "serviceName" | "professionalName" | "status" | "note">;

// Agenda de ejemplo de "hoy" (la fecha se pone al cargar, así la demo nunca queda en el pasado).
const SEEDS: Record<string, Seed[]> = {
  "barberia-elite": [
    { start: "09:00", end: "09:40", customerName: "Luis Herrera", serviceName: "Corte clásico", professionalName: "Marco Díaz", status: "completed", note: "Fade medio" },
    { start: "10:00", end: "11:00", customerName: "Jorge Ramírez", serviceName: "Corte + barba", professionalName: "Marco Díaz", status: "confirmed" },
    { start: "11:00", end: "11:30", customerName: "Pedro Sánchez", serviceName: "Afeitado tradicional", professionalName: "Iván López", status: "pending" },
    { start: "12:30", end: "13:10", customerName: "Andrés Morales", serviceName: "Corte clásico", professionalName: "Iván López", status: "pending" },
    { start: "16:00", end: "17:00", customerName: "Miguel Torres", serviceName: "Corte + barba", professionalName: "Marco Díaz", status: "confirmed" },
    { start: "17:00", end: "17:20", customerName: "Diego Vega", serviceName: "Arreglo de barba", professionalName: "Iván López", status: "cancelled", note: "Cliente canceló por teléfono" },
  ],
  "veterinaria-petcare": [
    { start: "09:00", end: "09:30", customerName: "María López", serviceName: "Consulta general", professionalName: "Dra. Sofía Ruiz", status: "completed" },
    { start: "10:00", end: "10:20", customerName: "Carlos Méndez", serviceName: "Vacunación", professionalName: "Dr. Pablo Ortega", status: "confirmed" },
    { start: "11:30", end: "12:00", customerName: "Ana Torres", serviceName: "Consulta general", professionalName: "Dra. Sofía Ruiz", status: "pending", note: "Revisar puntos" },
    { start: "13:00", end: "14:00", customerName: "Fernanda Gil", serviceName: "Baño y estética", professionalName: "Dr. Pablo Ortega", status: "confirmed" },
    { start: "16:30", end: "17:00", customerName: "Ricardo Salas", serviceName: "Consulta general", professionalName: "Dr. Pablo Ortega", status: "pending" },
  ],
  "taller-mecanico": [
    { start: "08:30", end: "09:30", customerName: "Roberto Jiménez", serviceName: "Cambio de aceite", professionalName: "Luis Andrade", status: "completed", note: "Jetta 2019" },
    { start: "10:00", end: "11:30", customerName: "Patricia Nava", serviceName: "Diagnóstico eléctrico", professionalName: "Ernesto Cruz", status: "confirmed" },
    { start: "12:00", end: "13:00", customerName: "Héctor Molina", serviceName: "Alineación y balanceo", professionalName: "Luis Andrade", status: "pending" },
    { start: "15:00", end: "16:30", customerName: "Sandra Ríos", serviceName: "Servicio de frenos", professionalName: "Ernesto Cruz", status: "pending" },
  ],
};

const FALLBACK_TENANT = "barberia-elite";
const stores = new Map<string, Appointment[]>();
let sequence = 1000;

const sameName = (a: string, b: string) =>
  a.trim().toLocaleUpperCase("es-MX") === b.trim().toLocaleUpperCase("es-MX");

const toMinutes = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

function seedKey(tenantId: string): string {
  return tenantId in SEEDS ? tenantId : FALLBACK_TENANT;
}

export function getMockServiceOptions(tenantId: string): BookingServiceOption[] {
  return getMockServices(tenantId)
    .filter((s) => s.active)
    .map((s) => ({ id: s.id, name: s.name, durationMin: s.durationMin, priceMxn: s.priceMxn }));
}

export function getMockProfessionalOptions(tenantId: string): BookingProfessionalOption[] {
  return getMockStaff(tenantId)
    .filter((s) => s.active)
    .map((s) => ({ id: s.id, name: s.name, availability: s.status, schedule: s.schedule }));
}

function customerOptions(tenantId: string): BookingCustomerOption[] {
  return getMockCustomers(tenantId)
    .filter((c) => c.active)
    .map((c) => ({ id: c.id, name: c.name, phone: c.phone }));
}

function store(tenantId: string): Appointment[] {
  const key = seedKey(tenantId);
  let items = stores.get(key);
  if (!items) {
    const today = todayLocalIso();
    const services = getMockServiceOptions(tenantId);
    const professionals = getMockProfessionalOptions(tenantId);
    const customers = customerOptions(tenantId);
    items = (SEEDS[key] ?? []).map((seed, index) => {
      const service = services.find((s) => sameName(s.name, seed.serviceName));
      return {
        ...seed,
        id: `a${index + 1}`,
        date: today,
        startsAt: `${today}T${seed.start}:00`,
        customerId: customers.find((c) => sameName(c.name, seed.customerName))?.id ?? "",
        serviceId: service?.id ?? "",
        professionalId: professionals.find((p) => sameName(p.name, seed.professionalName))?.id ?? "",
        priceMxn: service?.priceMxn,
      };
    });
    stores.set(key, items);
  }
  return items;
}

function overlaps(a: { date: string; start: string; end: string }, b: { date: string; start: string; end: string }) {
  return a.date === b.date && toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);
}

function scheduleWarnings(professional: BookingProfessionalOption, date: string, start: string, end: string): string[] {
  if (professional.availability === "off") {
    return [`${professional.name} está marcado como no disponible.`];
  }
  const hours = professional.schedule.filter((h) => h.weekday === weekdayOf(date));
  if (hours.length === 0) {
    return [`${professional.name} no trabaja ese día.`];
  }
  const fits = hours.some((h) => toMinutes(start) >= toMinutes(h.start) && toMinutes(end) <= toMinutes(h.end));
  return fits ? [] : [`La cita queda fuera del horario de ${professional.name}.`];
}

/** Una cita por id (también canceladas). Lo usa la caja para mostrar servicio y cliente de cada cobro. */
export function getMockAppointment(tenantId: string, id: string): Appointment | null {
  const found = store(tenantId).find((a) => a.id === id);
  return found ? { ...found } : null;
}

export function listMockAppointments(tenantId: string, range: DateRange): Appointment[] {
  return store(tenantId)
    .filter((a) => a.date >= range.from && a.date <= range.to)
    .map((a) => ({ ...a }));
}

export function createMockAppointment(tenantId: string, input: NewAppointmentInput): CreateAppointmentResult {
  const service = getMockServiceOptions(tenantId).find((s) => s.id === input.serviceId);
  const professional = getMockProfessionalOptions(tenantId).find((p) => p.id === input.professionalId);
  const customer = customerOptions(tenantId).find((c) => c.id === input.customerId);
  if (!service || !professional || !customer) {
    throw new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
  }

  const now = new Date();
  const nowTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const today = todayLocalIso();
  if (input.date < today || (input.date === today && input.start < nowTime)) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", {
      inicio: "No puedes agendar en una fecha u hora que ya pasó.",
    });
  }

  const end = addMinutesToTime(input.start, service.durationMin);
  const candidate = { date: input.date, start: input.start, end };
  const items = store(tenantId);
  const clash = items.some(
    (a) => a.professionalId === professional.id && ACTIVE_STATUSES.includes(a.status) && overlaps(a, candidate),
  );
  if (clash) {
    throw new ApiError("Ya existe una cita en ese horario con este profesional.", 409, "CITA_TRASLAPE");
  }

  sequence += 1;
  const note = input.note?.trim();
  const appointment: Appointment = {
    id: `a${sequence}`,
    ...candidate,
    startsAt: `${input.date}T${input.start}:00`,
    customerId: customer.id,
    customerName: customer.name,
    serviceId: service.id,
    serviceName: service.name,
    professionalId: professional.id,
    professionalName: professional.name,
    status: "pending",
    priceMxn: service.priceMxn,
    ...(note ? { note } : {}),
  };
  items.push(appointment);
  addHistory(tenantId, appointment.id, { newStatus: "pending", actor: "user" });
  return { appointment: { ...appointment }, warnings: scheduleWarnings(professional, input.date, input.start, end) };
}

export function changeMockAppointmentStatus(
  tenantId: string,
  id: string,
  status: AppointmentStatus,
  reason?: string,
): Appointment {
  const item = store(tenantId).find((a) => a.id === id);
  if (!item) {
    throw new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
  }
  if (!canTransition(item.status, status)) {
    throw new ApiError("Esta cita ya no puede pasar a ese estado.", 409, "TRANSICION_INVALIDA");
  }
  const trimmed = reason?.trim();
  if (status === "cancelled" && !trimmed) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", {
      motivo: "Escribe el motivo de la cancelación.",
    });
  }
  if (status === "no_show" && new Date(item.startsAt).getTime() > Date.now()) {
    throw new ApiError("Solo puedes marcar que no asistió a partir de la hora de la cita.", 409, "TRANSICION_INVALIDA");
  }
  const previous = item.status;
  item.status = status;
  if (status === "cancelled" && trimmed) item.cancelReason = trimmed;
  addHistory(tenantId, id, { previousStatus: previous, newStatus: status, actor: "user", ...(trimmed ? { reason: trimmed } : {}) });
  if (status === "cancelled") revokeLinks(tenantId, id); // cancelar revoca el enlace del cliente
  return { ...item };
}

export function listMockSlots(
  tenantId: string,
  params: { date: string; serviceId: string; professionalId?: string; ignoreId?: string },
): AvailableSlot[] {
  const service = getMockServiceOptions(tenantId).find((s) => s.id === params.serviceId);
  if (!service) return [];
  const professionals = getMockProfessionalOptions(tenantId).filter(
    (p) => p.availability !== "off" && (!params.professionalId || p.id === params.professionalId),
  );
  const now = new Date();
  const nowMin = params.date === todayLocalIso() ? now.getHours() * 60 + now.getMinutes() : -1;
  const items = store(tenantId);
  const slots: AvailableSlot[] = [];

  for (const professional of professionals) {
    for (const hours of professional.schedule.filter((h) => h.weekday === weekdayOf(params.date))) {
      for (let t = toMinutes(hours.start); t + service.durationMin <= toMinutes(hours.end); t += 15) {
        if (t < nowMin) continue;
        const start = addMinutesToTime("00:00", t);
        const candidate = { date: params.date, start, end: addMinutesToTime(start, service.durationMin) };
        const busy = items.some(
          (a) => a.id !== params.ignoreId && a.professionalId === professional.id && ACTIVE_STATUSES.includes(a.status) && overlaps(a, candidate),
        );
        if (!busy) {
          slots.push({ professionalId: professional.id, professionalName: professional.name, start, end: candidate.end });
        }
      }
    }
  }
  return slots.sort((a, b) => a.start.localeCompare(b.start));
}

export function searchMockCustomers(tenantId: string, query: string): BookingCustomerOption[] {
  return listMockCustomers(tenantId, { query, active: true, page: 1 }).items.map((c) => ({ id: c.id, name: c.name, phone: c.phone }));
}

export function createMockCustomer(tenantId: string, input: NewCustomerInput): BookingCustomerOption {
  const created = createMockCustomerRecord(tenantId, {
    name: toUpperText(input.name.trim()),
    phone: input.phone,
    acceptsWhatsapp: input.acceptsWhatsapp,
    metadata: {},
  });
  return { id: created.id, name: created.name, phone: created.phone };
}

// ── detalle de cita: historial, reprogramar y enlace del cliente (specs 004 y 005) ──

const ANTICIPATION_MIN = 120; // `anticipacionCambiosMin` por defecto del negocio
const LINK_STORAGE_KEY = "citaai.mock.appointmentLinks.v1";
const histories = new Map<string, AppointmentHistoryEntry[]>();
const linkMemory = new Map<string, string>();

type LinkRecord = { tenantKey: string; appointmentId: string; revoked: boolean };

function nowParts(): { date: string; time: string } {
  const now = new Date();
  return { date: todayLocalIso(), time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` };
}

function notFoundError(): ApiError {
  return new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
}

function historyKey(tenantId: string, id: string) {
  return `${seedKey(tenantId)}:${id}`;
}

function addHistory(tenantId: string, id: string, entry: Omit<AppointmentHistoryEntry, "date" | "time">) {
  const key = historyKey(tenantId, id);
  const list = histories.get(key) ?? [];
  list.push({ ...entry, ...nowParts() });
  histories.set(key, list);
}

/** Del más antiguo al más reciente. Las citas de ejemplo traen una entrada de alta. */
export function getMockAppointmentHistory(tenantId: string, id: string): AppointmentHistoryEntry[] {
  const appointment = store(tenantId).find((a) => a.id === id);
  if (!appointment) throw notFoundError();
  const list = histories.get(historyKey(tenantId, id));
  if (list) return list.map((e) => ({ ...e }));
  const created: AppointmentHistoryEntry = { newStatus: "pending", actor: "user", date: appointment.date, time: "08:00" };
  return appointment.status === "pending"
    ? [created]
    : [created, { previousStatus: "pending", newStatus: appointment.status, actor: "user", date: appointment.date, time: appointment.start, ...(appointment.cancelReason ? { reason: appointment.cancelReason } : {}) }];
}

function readLinks(): Record<string, LinkRecord> {
  try {
    const raw = typeof window !== "undefined" && window.localStorage ? window.localStorage.getItem(LINK_STORAGE_KEY) : linkMemory.get(LINK_STORAGE_KEY) ?? null;
    return raw ? (JSON.parse(raw) as Record<string, LinkRecord>) : {};
  } catch {
    return {};
  }
}

function writeLinks(links: Record<string, LinkRecord>) {
  const raw = JSON.stringify(links);
  if (typeof window !== "undefined" && window.localStorage) window.localStorage.setItem(LINK_STORAGE_KEY, raw);
  else linkMemory.set(LINK_STORAGE_KEY, raw);
}

function revokeLinks(tenantId: string, id: string) {
  const key = seedKey(tenantId);
  const links = readLinks();
  for (const record of Object.values(links)) {
    if (record.tenantKey === key && record.appointmentId === id) record.revoked = true;
  }
  writeLinks(links);
}

/** Solo en estados no finales; emitir otro revoca el anterior. Vence `fin + 24 h`. */
export function issueMockAppointmentLink(tenantId: string, id: string): AppointmentLink {
  const appointment = store(tenantId).find((a) => a.id === id);
  if (!appointment) throw notFoundError();
  if (FINAL_STATUSES.includes(appointment.status)) {
    throw new ApiError("Esta cita ya terminó: no se puede enviar un enlace.", 409, "TRANSICION_INVALIDA");
  }
  revokeLinks(tenantId, id);
  const token = `mockc-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  const links = readLinks();
  links[token] = { tenantKey: seedKey(tenantId), appointmentId: id, revoked: false };
  writeLinks(links);
  const origin = typeof window !== "undefined" && window.location ? window.location.origin : "http://localhost:5173";
  return { url: `${origin}/c/${token}`, expiresDate: addDaysIso(appointment.date, 1), expiresTime: appointment.end };
}

function addDaysIso(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function assertFuture(date: string, start: string) {
  const now = nowParts();
  if (date < now.date || (date === now.date && start < now.time)) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", {
      inicio: "No puedes agendar en una fecha u hora que ya pasó.",
    });
  }
}

/** Panel: solo desde pendiente o confirmada; confirmada vuelve a pendiente; rota el enlace; fuera de horario → avisos. */
export function rescheduleMockAppointment(tenantId: string, id: string, input: RescheduleInput): CreateAppointmentResult {
  const items = store(tenantId);
  const item = items.find((a) => a.id === id);
  if (!item) throw notFoundError();
  if (!RESCHEDULABLE_STATUSES.includes(item.status)) {
    throw new ApiError("Esta cita ya no se puede reprogramar.", 409, "TRANSICION_INVALIDA");
  }
  const professional = getMockProfessionalOptions(tenantId).find((p) => p.id === (input.professionalId ?? item.professionalId));
  if (!professional) throw notFoundError();
  assertFuture(input.date, input.start);
  const duration = toMinutes(item.end) - toMinutes(item.start);
  const candidate = { date: input.date, start: input.start, end: addMinutesToTime(input.start, duration > 0 ? duration : 30) };
  const clash = items.some(
    (a) => a.id !== id && a.professionalId === professional.id && ACTIVE_STATUSES.includes(a.status) && overlaps(a, candidate),
  );
  if (clash) throw new ApiError("Ya existe una cita en ese horario con este profesional.", 409, "CITA_TRASLAPE");

  const previous = item.status;
  const before = { previousDate: item.date, previousStart: item.start };
  Object.assign(item, candidate, {
    startsAt: `${candidate.date}T${candidate.start}:00`,
    professionalId: professional.id,
    professionalName: professional.name,
    status: "pending" as AppointmentStatus,
  });
  const reason = input.reason?.trim();
  addHistory(tenantId, id, { previousStatus: previous, newStatus: "pending", actor: "user", ...before, ...(reason ? { reason } : {}) });
  revokeLinks(tenantId, id);
  return { appointment: { ...item }, warnings: scheduleWarnings(professional, candidate.date, candidate.start, candidate.end) };
}

// ── página pública de la cita (sin sesión). En el mock, los datos viven en la pestaña que los creó:
// en otra pestaña solo se encuentran las citas de ejemplo.

function resolveLink(token: string): { tenantId: string; item: Appointment } {
  const record = readLinks()[token];
  if (!record) throw notFoundError();
  const item = store(record.tenantKey).find((a) => a.id === record.appointmentId);
  if (record.revoked || !item) {
    throw new ApiError("Este enlace ya no es válido. Pide uno nuevo al negocio.", 410, "ENLACE_VENCIDO");
  }
  return { tenantId: record.tenantKey, item };
}

function deadlineOf(item: Appointment): Date {
  return new Date(new Date(item.startsAt).getTime() - ANTICIPATION_MIN * 60_000);
}

function canChange(item: Appointment): boolean {
  return RESCHEDULABLE_STATUSES.includes(item.status) && Date.now() < deadlineOf(item).getTime();
}

function assertCanChange(item: Appointment) {
  if (!RESCHEDULABLE_STATUSES.includes(item.status)) {
    throw new ApiError("Esta cita ya no se puede cambiar desde el enlace.", 409, "TRANSICION_INVALIDA");
  }
  if (!canChange(item)) {
    throw new ApiError("Ya no es posible cambiar esta cita desde el enlace. Comunícate con el negocio.", 409, "FUERA_DE_ANTICIPACION");
  }
}

const BUSINESS_NAMES: Record<string, string> = {
  "barberia-elite": "Barbería Elite",
  "veterinaria-petcare": "Veterinaria PetCare",
  "taller-mecanico": "Taller MotorLab",
};

function toPublic(tenantId: string, item: Appointment): PublicAppointment {
  const deadline = deadlineOf(item);
  return {
    businessName: BUSINESS_NAMES[seedKey(tenantId)] ?? tenantId,
    serviceName: item.serviceName,
    professionalName: item.professionalName,
    date: item.date,
    start: item.start,
    end: item.end,
    status: item.status,
    canChange: canChange(item),
    changeDeadlineDate: `${deadline.getFullYear()}-${String(deadline.getMonth() + 1).padStart(2, "0")}-${String(deadline.getDate()).padStart(2, "0")}`,
    changeDeadlineTime: `${String(deadline.getHours()).padStart(2, "0")}:${String(deadline.getMinutes()).padStart(2, "0")}`,
  };
}

export function getMockPublicAppointment(token: string): PublicAppointment {
  const { tenantId, item } = resolveLink(token);
  return toPublic(tenantId, item);
}

/** Confirmar una ya confirmada no cambia nada (idempotente). */
export function confirmMockPublicAppointment(token: string): PublicAppointment {
  const { tenantId, item } = resolveLink(token);
  if (item.status === "confirmed") return toPublic(tenantId, item);
  assertCanChange(item);
  item.status = "confirmed";
  addHistory(tenantId, item.id, { previousStatus: "pending", newStatus: "confirmed", actor: "customer" });
  return toPublic(tenantId, item);
}

/** Motivo obligatorio (3 a 500). Revoca el enlace: después responde 410. */
export function cancelMockPublicAppointment(token: string, reason: string): PublicAppointment {
  const { tenantId, item } = resolveLink(token);
  const motivo = reason.trim();
  if (motivo.length < 3) {
    throw new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", { motivo: "Escribe un motivo de al menos 3 letras." });
  }
  assertCanChange(item);
  const previous = item.status;
  item.status = "cancelled";
  item.cancelReason = motivo;
  addHistory(tenantId, item.id, { previousStatus: previous, newStatus: "cancelled", actor: "customer", reason: motivo });
  const result = toPublic(tenantId, item);
  revokeLinks(tenantId, item.id);
  return result;
}

/**
 * Mismo servicio y profesional, dentro de su horario y sin traslape (sin contar la propia cita).
 * Como la API, solo ofrece horas a partir de "ahora + anticipación".
 */
export function listMockPublicSlots(token: string, date: string): PublicSlot[] {
  const { tenantId, item } = resolveLink(token);
  const earliest = Date.now() + ANTICIPATION_MIN * 60_000;
  return listMockSlots(tenantId, { date, serviceId: item.serviceId, professionalId: item.professionalId, ignoreId: item.id })
    .filter((slot) => new Date(`${date}T${slot.start}:00`).getTime() >= earliest)
    .map((slot) => ({ start: slot.start, iso: `${date}T${slot.start}:00` }));
}

/** Sin avisos: fuera de horario → 409. Confirmada vuelve a pendiente. El enlace no se rota. */
export function rescheduleMockPublicAppointment(token: string, iso: string): PublicAppointment {
  const { tenantId, item } = resolveLink(token);
  assertCanChange(item);
  const date = iso.slice(0, 10);
  const start = iso.slice(11, 16);
  assertFuture(date, start);
  if (!listMockPublicSlots(token, date).some((slot) => slot.start === start)) {
    throw new ApiError("Ese horario ya no está disponible. Elige otro.", 409, "HORARIO_NO_DISPONIBLE");
  }
  const duration = toMinutes(item.end) - toMinutes(item.start);
  const previous = item.status;
  const before = { previousDate: item.date, previousStart: item.start };
  Object.assign(item, { date, start, end: addMinutesToTime(start, duration > 0 ? duration : 30), startsAt: `${date}T${start}:00`, status: "pending" as AppointmentStatus });
  addHistory(tenantId, item.id, { previousStatus: previous, newStatus: "pending", actor: "customer", ...before });
  return toPublic(tenantId, item);
}
