import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getPublicStaff, replacePublicStaffSchedule, setPublicStaffStatus } from "@/api/publicStaff";
import {
  createStaff,
  issueStaffQr,
  listStaff,
  replaceStaffSchedule,
  setStaffActive,
  setStaffStatus,
  updateStaff,
} from "@/api/staffAvailability";
import {
  createUser,
  getUser,
  linkStaffUser,
  listUsers,
  setUserActive,
  setUserPassword,
  setUserRole,
  updateUser,
  type UsersContext,
} from "@/api/users";
import type { WorkingHours } from "@/modules/appointments/types";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/hooks/useTenant";
import { useMemo } from "react";
import type { ApiError } from "@/utils/errors";
import type {
  PublicStaffProfile,
  StaffAvailabilityStatus,
  StaffMember,
  StaffMemberInput,
  StaffQrLink,
  TeamRole,
  TeamUser,
  TeamUserInput,
  TeamUserUpdate,
} from "./types";

function useTenantSlug(): string {
  const { tenant, tenantId } = useTenant();
  return tenantId ?? tenant?.tenant_id ?? "";
}

/** Invalida el equipo y la lista de profesionales del modal de nueva cita (horarios y avisos de disponibilidad). */
function useInvalidateStaff(tenantId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["staff", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["booking", tenantId, "professionals"] });
  };
}

export function useStaffList() {
  const tenantId = useTenantSlug();
  return useQuery({
    queryKey: ["staff", tenantId, "list"],
    queryFn: () => listStaff(tenantId),
    enabled: Boolean(tenantId),
  });
}

export function useSaveStaff() {
  const tenantId = useTenantSlug();
  const invalidate = useInvalidateStaff(tenantId);
  return useMutation<StaffMember, ApiError, { id?: string; input: StaffMemberInput }>({
    mutationFn: ({ id, input }) => (id ? updateStaff(tenantId, id, input) : createStaff(tenantId, input)),
    onSuccess: invalidate,
  });
}

export function useSetStaffStatus() {
  const tenantId = useTenantSlug();
  const invalidate = useInvalidateStaff(tenantId);
  return useMutation<StaffMember, ApiError, { id: string; status: StaffAvailabilityStatus }>({
    mutationFn: ({ id, status }) => setStaffStatus(tenantId, id, status),
    onSuccess: invalidate,
  });
}

export function useReplaceStaffSchedule() {
  const tenantId = useTenantSlug();
  const invalidate = useInvalidateStaff(tenantId);
  return useMutation<WorkingHours[], ApiError, { id: string; schedule: WorkingHours[] }>({
    mutationFn: ({ id, schedule }) => replaceStaffSchedule(tenantId, id, schedule),
    onSuccess: invalidate,
  });
}

export function useSetStaffActive() {
  const tenantId = useTenantSlug();
  const invalidate = useInvalidateStaff(tenantId);
  return useMutation<StaffMember, ApiError, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setStaffActive(tenantId, id, active),
    onSuccess: invalidate,
  });
}

export function useIssueStaffQr() {
  const tenantId = useTenantSlug();
  return useMutation<StaffQrLink, ApiError, { id: string }>({
    mutationFn: ({ id }) => issueStaffQr(tenantId, id),
  });
}

// ── Página pública del QR (sin sesión) ──

export function usePublicStaff(token: string) {
  return useQuery<PublicStaffProfile, ApiError>({
    queryKey: ["public-staff", token],
    queryFn: () => getPublicStaff(token),
    enabled: Boolean(token),
    // 404 y 410 no se arreglan reintentando.
    retry: (count, error) => count < 1 && error.status !== 404 && error.status !== 410,
  });
}

export function useSetPublicStaffStatus(token: string) {
  const queryClient = useQueryClient();
  return useMutation<PublicStaffProfile, ApiError, StaffAvailabilityStatus>({
    mutationFn: (status) => setPublicStaffStatus(token, status),
    onSuccess: (profile) => queryClient.setQueryData(["public-staff", token], profile),
  });
}

export function useReplacePublicStaffSchedule(token: string) {
  const queryClient = useQueryClient();
  return useMutation<PublicStaffProfile, ApiError, WorkingHours[]>({
    mutationFn: (schedule) => replacePublicStaffSchedule(token, schedule),
    onSuccess: (profile) => queryClient.setQueryData(["public-staff", token], profile),
  });
}

// ── Accesos: usuarios del negocio (solo admin) ──

function useUsersContext(): UsersContext {
  const tenantId = useTenantSlug();
  const { session } = useAuth();
  const actorId = session?.user.id ?? null;
  return useMemo(() => ({ tenantId, actorId }), [tenantId, actorId]);
}

/** Usuarios y equipo van juntos: ligar cambia `usuarioId` del profesional y `profesionalId` del usuario. */
function useInvalidateUsers(tenantId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["users", tenantId] });
    void queryClient.invalidateQueries({ queryKey: ["staff", tenantId] });
  };
}

/**
 * Si el cambio fue sobre uno mismo, refresca la sesión (nombre y correo del menú, profesional ligado).
 * En mock no hay `/auth/me`: se aplican los datos que devolvió la operación.
 */
function useRefreshSelf() {
  const { session, refreshUser } = useAuth();
  const selfId = session?.user.id ?? null;
  return (user: TeamUser | null, linkedProfessionalId?: string | null) => {
    if (!user || user.id !== selfId) return;
    void refreshUser({
      name: user.fullName,
      email: user.email,
      professional_id: linkedProfessionalId !== undefined ? linkedProfessionalId : user.professionalId ?? null,
    });
  };
}

/** Ficha de una persona, al día. */
export function useTeamUser(id: string | null) {
  const ctx = useUsersContext();
  return useQuery<TeamUser, ApiError>({
    queryKey: ["users", ctx.tenantId, "detail", id],
    queryFn: () => getUser(ctx, id ?? ""),
    enabled: Boolean(ctx.tenantId && id),
  });
}

/** `enabled = false` para el staff (sin `usuarios:read`). */
export function useTeamUsers(enabled: boolean) {
  const ctx = useUsersContext();
  return useQuery<TeamUser[], ApiError>({
    queryKey: ["users", ctx.tenantId, "list"],
    queryFn: () => listUsers(ctx),
    enabled: enabled && Boolean(ctx.tenantId),
  });
}

export function useCreateUser() {
  const ctx = useUsersContext();
  const invalidate = useInvalidateUsers(ctx.tenantId);
  return useMutation<TeamUser, ApiError, TeamUserInput>({
    mutationFn: (input) => createUser(ctx, input),
    onSuccess: invalidate,
  });
}

export function useUpdateUser() {
  const ctx = useUsersContext();
  const invalidate = useInvalidateUsers(ctx.tenantId);
  const refreshSelf = useRefreshSelf();
  return useMutation<TeamUser, ApiError, { current: TeamUser; input: TeamUserUpdate }>({
    mutationFn: ({ current, input }) => updateUser(ctx, current, input),
    onSuccess: (user) => {
      invalidate();
      refreshSelf(user);
    },
  });
}

export function useSetUserRole() {
  const ctx = useUsersContext();
  const invalidate = useInvalidateUsers(ctx.tenantId);
  return useMutation<TeamUser, ApiError, { id: string; role: TeamRole }>({
    mutationFn: ({ id, role }) => setUserRole(ctx, id, role),
    onSuccess: invalidate,
  });
}

export function useSetUserActive() {
  const ctx = useUsersContext();
  const invalidate = useInvalidateUsers(ctx.tenantId);
  return useMutation<TeamUser, ApiError, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setUserActive(ctx, id, active),
    onSuccess: invalidate,
  });
}

export function useSetUserPassword() {
  const ctx = useUsersContext();
  return useMutation<void, ApiError, { id: string; password: string }>({
    mutationFn: ({ id, password }) => setUserPassword(ctx, id, password),
  });
}

/** Liga o desliga; también refresca los profesionales del modal de nueva cita. */
export function useLinkStaffUser() {
  const ctx = useUsersContext();
  const invalidateUsers = useInvalidateUsers(ctx.tenantId);
  const invalidateStaff = useInvalidateStaff(ctx.tenantId);
  const { session, refreshUser } = useAuth();
  const self = session?.user ?? null;
  return useMutation<StaffMember, ApiError, { staffId: string; userId: string | null }>({
    mutationFn: ({ staffId, userId }) => linkStaffUser(ctx, staffId, userId),
    onSuccess: (member, { staffId, userId }) => {
      invalidateUsers();
      invalidateStaff();
      // Ligarse o soltarse a uno mismo cambia `professional_id` de la sesión ("(tú)", nueva cita del staff).
      if (!self) return;
      if (userId === self.id) void refreshUser({ professional_id: member.id });
      else if (userId === null && self.professional_id === staffId) void refreshUser({ professional_id: null });
    },
  });
}
