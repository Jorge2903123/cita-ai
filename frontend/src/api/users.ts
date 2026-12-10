// Usuarios del negocio (spec 008): quién entra al dashboard con correo y contraseña. Solo admin (`usuarios:*`).
// Ligar un usuario a su profesional va por `PATCH /profesionales/{id}` (ver `linkStaffUser`).

import { APP_ENV } from "@/config/env";
import type { StaffMember, TeamRole, TeamUser, TeamUserInput, TeamUserUpdate } from "@/modules/staff/types";
import type { ProfesionalV1, UsuarioEquipoV1 } from "@/types/api";
import { toStaffMember } from "./adapters/staff";
import { toTeamUser, toUsuarioBody, toUsuarioCambioBody } from "./adapters/users";
import { apiClient } from "./client";
import { wait } from "./mock/shared";
import {
  createMockUser,
  getMockUser,
  linkMockUserToStaff,
  listMockUsers,
  setMockUserActive,
  setMockUserPassword,
  setMockUserRole,
  updateMockUser,
} from "./mock/users";

/** Negocio y usuario de la sesión: el mock lo necesita para "nadie se desactiva a sí mismo". */
export interface UsersContext {
  tenantId: string;
  actorId: string | null;
}

const path = (id: string) => `/usuarios/${encodeURIComponent(id)}`;

/** Activos e inactivos, con su rol y su profesional ligado. `GET /usuarios` (operationId `listarUsuarios`). */
export async function listUsers(ctx: UsersContext): Promise<TeamUser[]> {
  if (APP_ENV.useMockApi) {
    await wait(100);
    return listMockUsers(ctx.tenantId);
  }
  const { data } = await apiClient.get<UsuarioEquipoV1[]>("/usuarios");
  return data.map(toTeamUser);
}

/** Una persona al día (ficha de "Accesos"). `GET /usuarios/{id}` (operationId `obtenerUsuario`, `usuarios:read`). */
export async function getUser(ctx: UsersContext, id: string): Promise<TeamUser> {
  if (APP_ENV.useMockApi) {
    await wait(80);
    return getMockUser(ctx.tenantId, id);
  }
  const { data } = await apiClient.get<UsuarioEquipoV1>(path(id));
  return toTeamUser(data);
}

/** Correo repetido (aunque esté dado de baja) → 409 `CORREO_DUPLICADO`. `POST /usuarios` (`crearUsuario`). */
export async function createUser(ctx: UsersContext, input: TeamUserInput): Promise<TeamUser> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return createMockUser(ctx.tenantId, input);
  }
  const { data } = await apiClient.post<UsuarioEquipoV1>("/usuarios", toUsuarioBody(input));
  return toTeamUser(data);
}

/** Nombre, apellidos o correo; solo se manda lo que cambió. `PATCH /usuarios/{id}` (`actualizarUsuario`). */
export async function updateUser(ctx: UsersContext, current: TeamUser, input: TeamUserUpdate): Promise<TeamUser> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    return updateMockUser(ctx.tenantId, current.id, input);
  }
  const body = toUsuarioCambioBody(input, current);
  if (Object.keys(body).length === 0) return current;
  const { data } = await apiClient.patch<UsuarioEquipoV1>(path(current.id), body);
  return toTeamUser(data);
}

/** Quitar el último admin activo → 409 `ULTIMO_ADMIN`. `PUT /usuarios/{id}/rol` (`cambiarRolUsuario`). */
export async function setUserRole(ctx: UsersContext, id: string, role: TeamRole): Promise<TeamUser> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return setMockUserRole(ctx.tenantId, id, role);
  }
  const { data } = await apiClient.put<UsuarioEquipoV1>(`${path(id)}/rol`, { rol: role });
  return toTeamUser(data);
}

/**
 * Baja lógica (cierra su sesión al instante; su profesional sigue activo) o reactivación (debe entrar de nuevo).
 * `POST /usuarios/{id}/desactivar` (`desactivarUsuario`) · `POST /usuarios/{id}/activar` (`activarUsuario`).
 */
export async function setUserActive(ctx: UsersContext, id: string, active: boolean): Promise<TeamUser> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return setMockUserActive(ctx.tenantId, id, active, ctx.actorId);
  }
  const { data } = await apiClient.post<UsuarioEquipoV1>(`${path(id)}/${active ? "activar" : "desactivar"}`);
  return toTeamUser(data);
}

/** Cierra todas sus sesiones (también si es uno mismo). `POST /usuarios/{id}/password` (`fijarPasswordUsuario`, 204). */
export async function setUserPassword(ctx: UsersContext, id: string, password: string): Promise<void> {
  if (APP_ENV.useMockApi) {
    await wait(150);
    setMockUserPassword(ctx.tenantId, id, password);
    return;
  }
  await apiClient.post(`${path(id)}/password`, { password });
}

/**
 * Liga un usuario al profesional (`null` lo desliga): sus citas son las que ve al entrar. Usuario inactivo o de otro
 * negocio → 422 en `usuarioId`; ya ligado a otro profesional → 409 `USUARIO_YA_LIGADO`.
 * `PATCH /profesionales/{id}` con `{usuarioId}` (operationId `actualizarProfesional`, permiso `profesionales:update`).
 */
export async function linkStaffUser(ctx: UsersContext, staffId: string, userId: string | null): Promise<StaffMember> {
  if (APP_ENV.useMockApi) {
    await wait(120);
    return linkMockUserToStaff(ctx.tenantId, staffId, userId);
  }
  const { data } = await apiClient.patch<ProfesionalV1>(`/profesionales/${encodeURIComponent(staffId)}`, {
    usuarioId: userId === null ? null : Number(userId),
  });
  return toStaffMember(data);
}
