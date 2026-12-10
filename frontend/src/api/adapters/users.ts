// Usuarios del negocio (spec 008): contrato v1 ↔ tipos del front. Las vistas no conocen el contrato.

import type { TeamUser, TeamUserInput, TeamUserUpdate } from "@/modules/staff/types";
import type { UsuarioEquipoCambioV1, UsuarioEquipoEntradaV1, UsuarioEquipoV1 } from "@/types/api";

export function toTeamUser(usuario: UsuarioEquipoV1): TeamUser {
  const fullName = `${usuario.nombres} ${usuario.apellidos}`.trim();
  return {
    id: String(usuario.id),
    firstName: usuario.nombres,
    lastName: usuario.apellidos,
    fullName,
    email: usuario.correo,
    role: usuario.rol,
    active: usuario.activo,
    ...(usuario.profesionalId != null ? { professionalId: String(usuario.profesionalId) } : {}),
    ...(usuario.creacion ? { createdAt: usuario.creacion } : {}),
  };
}

/** El correo va en minúsculas y sin espacios (la API también lo normaliza). La contraseña va tal cual. */
export function toUsuarioBody(input: TeamUserInput): UsuarioEquipoEntradaV1 {
  return {
    nombres: input.firstName.trim(),
    apellidos: input.lastName.trim(),
    correo: input.email.trim().toLowerCase(),
    password: input.password,
    rol: input.role,
  };
}

/** Solo los campos que cambiaron (el contrato pide al menos uno). */
export function toUsuarioCambioBody(input: TeamUserUpdate, current: TeamUser): UsuarioEquipoCambioV1 {
  const body: UsuarioEquipoCambioV1 = {};
  const nombres = input.firstName.trim();
  const apellidos = input.lastName.trim();
  const correo = input.email.trim().toLowerCase();
  if (nombres !== current.firstName) body.nombres = nombres;
  if (apellidos !== current.lastName) body.apellidos = apellidos;
  if (correo !== current.email) body.correo = correo;
  return body;
}
