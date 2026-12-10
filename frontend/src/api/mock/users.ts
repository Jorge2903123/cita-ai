// Usuarios del negocio simulados. Imita las reglas de la API real (spec 008): correo único en el negocio (aunque
// esté dado de baja) → 409 CORREO_DUPLICADO; siempre queda al menos un admin activo → 409 ULTIMO_ADMIN; nadie se
// desactiva a sí mismo → 409; contraseña de 8 o más; baja lógica. Ligar a un profesional (spec 001 R2): el usuario
// debe estar activo (si no → 422 en `usuarioId`) y no estar ligado a otro profesional (→ 409 USUARIO_YA_LIGADO).
// Se guarda en localStorage, como el equipo.

import type { StaffMember, TeamRole, TeamUser, TeamUserInput, TeamUserUpdate } from "@/modules/staff/types";
import { MIN_PASSWORD_LENGTH } from "@/modules/staff/types";
import { ApiError } from "@/utils/errors";
import { getMockStaff, setMockStaffUser } from "./staffAvailability";

type StoredUser = Omit<TeamUser, "professionalId" | "fullName">;

const STORAGE_PREFIX = "citaai.mock.users.v1";
const KNOWN_TENANTS = ["barberia-elite", "veterinaria-petcare", "taller-mecanico"];
const memory = new Map<string, string>();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Los mismos ids que las sesiones demo (`api/mock/bootstrap.ts`), para que "tú" y las reglas sobre uno mismo cuadren.
const SEED: StoredUser[] = [
  { id: "user-admin", firstName: "ANA", lastName: "MARTÍNEZ", email: "admin@citaai.com", role: "admin", active: true },
  { id: "user-staff", firstName: "CARLOS", lastName: "RIVERA", email: "staff@citaai.com", role: "staff", active: true },
];

function tenantKey(tenantId: string): string {
  return KNOWN_TENANTS.includes(tenantId) ? tenantId : "barberia-elite";
}

function load(tenantId: string): StoredUser[] {
  const key = `${STORAGE_PREFIX}.${tenantKey(tenantId)}`;
  try {
    const raw = typeof window !== "undefined" && window.localStorage ? window.localStorage.getItem(key) : memory.get(key) ?? null;
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed as StoredUser[];
    }
  } catch {
    // datos corruptos: se vuelve a sembrar
  }
  return SEED.map((u) => ({ ...u }));
}

function save(tenantId: string, users: StoredUser[]): void {
  const key = `${STORAGE_PREFIX}.${tenantKey(tenantId)}`;
  const raw = JSON.stringify(users);
  if (typeof window !== "undefined" && window.localStorage) window.localStorage.setItem(key, raw);
  else memory.set(key, raw);
}

function withProfessional(user: StoredUser, staff: StaffMember[]): TeamUser {
  const linked = staff.find((m) => m.userId === user.id);
  return {
    ...user,
    fullName: `${user.firstName} ${user.lastName}`.trim(),
    ...(linked ? { professionalId: linked.id } : {}),
  };
}

const notFound = () => new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
const invalid = (fields: Record<string, string>) =>
  new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", fields);
const duplicateEmail = () => new ApiError("Ya hay alguien del equipo con ese correo.", 409, "CORREO_DUPLICADO");
const lastAdmin = () =>
  new ApiError("El negocio necesita al menos un administrador. Nombra a otro antes de hacer este cambio.", 409, "ULTIMO_ADMIN");

function checkPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw invalid({ password: `Debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.` });
  }
}

function checkPerson(input: TeamUserUpdate): { firstName: string; lastName: string; email: string } {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const email = input.email.trim().toLowerCase();
  const fields: Record<string, string> = {};
  if (!firstName) fields.nombres = "Escribe el nombre.";
  if (!lastName) fields.apellidos = "Escribe los apellidos.";
  if (!EMAIL.test(email)) fields.correo = "Escribe un correo válido.";
  if (Object.keys(fields).length > 0) throw invalid(fields);
  return { firstName, lastName, email };
}

function isLastActiveAdmin(users: StoredUser[], id: string): boolean {
  return !users.some((u) => u.id !== id && u.role === "admin" && u.active);
}

function change(tenantId: string, id: string, fn: (user: StoredUser, users: StoredUser[]) => void): TeamUser {
  const users = load(tenantId);
  const user = users.find((u) => u.id === id);
  if (!user) throw notFound();
  fn(user, users);
  save(tenantId, users);
  return withProfessional(user, getMockStaff(tenantId));
}

export function listMockUsers(tenantId: string): TeamUser[] {
  const staff = getMockStaff(tenantId);
  return load(tenantId).map((u) => withProfessional(u, staff));
}

export function getMockUser(tenantId: string, id: string): TeamUser {
  const user = load(tenantId).find((u) => u.id === id);
  if (!user) throw notFound();
  return withProfessional(user, getMockStaff(tenantId));
}

export function createMockUser(tenantId: string, input: TeamUserInput): TeamUser {
  const person = checkPerson(input);
  checkPassword(input.password);
  const users = load(tenantId);
  if (users.some((u) => u.email === person.email)) throw duplicateEmail();
  const user: StoredUser = { id: `user-${Date.now().toString(36)}`, ...person, role: input.role, active: true };
  users.push(user);
  save(tenantId, users);
  return withProfessional(user, getMockStaff(tenantId));
}

export function updateMockUser(tenantId: string, id: string, input: TeamUserUpdate): TeamUser {
  const person = checkPerson(input);
  return change(tenantId, id, (user, users) => {
    if (users.some((u) => u.id !== id && u.email === person.email)) throw duplicateEmail();
    Object.assign(user, person);
  });
}

export function setMockUserRole(tenantId: string, id: string, role: TeamRole): TeamUser {
  return change(tenantId, id, (user, users) => {
    if (user.role === "admin" && role === "staff" && user.active && isLastActiveAdmin(users, id)) throw lastAdmin();
    user.role = role;
  });
}

export function setMockUserActive(tenantId: string, id: string, active: boolean, actorId: string | null): TeamUser {
  return change(tenantId, id, (user, users) => {
    if (!active && id === actorId) throw new ApiError("No puedes desactivar tu propia cuenta.", 409, "CONFLICTO");
    if (!active && user.active && user.role === "admin" && isLastActiveAdmin(users, id)) throw lastAdmin();
    user.active = active;
  });
}

export function setMockUserPassword(tenantId: string, id: string, password: string): void {
  checkPassword(password);
  change(tenantId, id, () => undefined);
}

/** `PATCH /profesionales/{id}` con `{usuarioId}`. `null` desliga. */
export function linkMockUserToStaff(tenantId: string, staffId: string, userId: string | null): StaffMember {
  if (userId) {
    const user = load(tenantId).find((u) => u.id === userId);
    if (!user || !user.active) {
      throw invalid({ usuarioId: "No encontramos a esa persona en tu equipo, o está dada de baja." });
    }
    const other = getMockStaff(tenantId).find((m) => m.userId === userId && m.id !== staffId);
    if (other) throw new ApiError("Esa persona ya está ligada a otro profesional.", 409, "USUARIO_YA_LIGADO");
  }
  return setMockStaffUser(tenantId, staffId, userId);
}
