import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  changeAppointmentStatus,
  createAppointment,
  getAppointment,
  getAppointmentHistory,
  issueAppointmentLink,
  listAppointments,
  rescheduleAppointment,
  listAvailableSlots,
  listBookingProfessionals,
  listBookingServices,
  type AppointmentsContext,
} from "@/api/appointments";
import { createCustomerQuick, getCustomer, searchCustomerOptions } from "@/api/customers";
import {
  cancelPublicAppointment,
  confirmPublicAppointment,
  getPublicAppointment,
  listPublicSlots,
  reschedulePublicAppointment,
} from "@/api/publicAppointment";
import { useTenant } from "@/hooks/useTenant";
import type { ApiError } from "@/utils/errors";
import type {
  Appointment,
  AppointmentHistoryEntry,
  AppointmentLink,
  AppointmentStatus,
  CreateAppointmentResult,
  DateRange,
  NewAppointmentInput,
  NewCustomerInput,
  PublicAppointment,
  PublicSlot,
  RescheduleInput,
} from "./types";

/** Slug y zona horaria del negocio activo, para las llamadas de la agenda. */
export function useAppointmentsContext(): AppointmentsContext {
  const { tenant, tenantId } = useTenant();
  const slug = tenantId ?? tenant?.tenant_id ?? "";
  const timeZone = tenant?.time_zone;
  return useMemo(() => ({ tenantId: slug, timeZone }), [slug, timeZone]);
}

const keys = {
  all: (tenantId: string) => ["appointments", tenantId] as const,
  list: (tenantId: string, range: DateRange) => ["appointments", tenantId, "list", range.from, range.to] as const,
  slots: (tenantId: string, date: string, serviceId: string, professionalId: string) =>
    ["appointments", tenantId, "slots", date, serviceId, professionalId] as const,
  services: (tenantId: string) => ["booking", tenantId, "services"] as const,
  professionals: (tenantId: string) => ["booking", tenantId, "professionals"] as const,
  customers: (tenantId: string, q: string) => ["booking", tenantId, "customers", q] as const,
  history: (tenantId: string, id: string) => ["appointments", tenantId, "history", id] as const,
  detail: (tenantId: string, id: string) => ["appointments", tenantId, "detail", id] as const,
  customer: (tenantId: string, id: string) => ["customers", tenantId, "detail", id] as const,
  publicAppointment: (token: string) => ["public-appointment", token] as const,
  publicSlots: (token: string, date: string) => ["public-appointment", token, "slots", date] as const,
};

export function useAppointments(range: DateRange, enabled = true) {
  const ctx = useAppointmentsContext();
  return useQuery({
    queryKey: keys.list(ctx.tenantId, range),
    queryFn: () => listAppointments(ctx, range),
    enabled: enabled && Boolean(ctx.tenantId),
  });
}

export function useBookingServices() {
  const ctx = useAppointmentsContext();
  return useQuery({
    queryKey: keys.services(ctx.tenantId),
    queryFn: () => listBookingServices(ctx),
    enabled: Boolean(ctx.tenantId),
    staleTime: 5 * 60_000,
  });
}

export function useBookingProfessionals() {
  const ctx = useAppointmentsContext();
  return useQuery({
    queryKey: keys.professionals(ctx.tenantId),
    queryFn: () => listBookingProfessionals(ctx),
    enabled: Boolean(ctx.tenantId),
    staleTime: 60_000,
  });
}

export function useAvailableSlots(params: { date: string; serviceId: string; professionalId: string }, enabled: boolean) {
  const ctx = useAppointmentsContext();
  return useQuery({
    queryKey: keys.slots(ctx.tenantId, params.date, params.serviceId, params.professionalId),
    queryFn: () => listAvailableSlots(ctx, params),
    enabled: enabled && Boolean(ctx.tenantId && params.date && params.serviceId && params.professionalId),
    staleTime: 15_000,
    retry: false,
  });
}

export function useCustomerSearch(query: string, enabled: boolean) {
  const ctx = useAppointmentsContext();
  return useQuery({
    queryKey: keys.customers(ctx.tenantId, query),
    queryFn: () => searchCustomerOptions(ctx.tenantId, query),
    enabled: enabled && Boolean(ctx.tenantId),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
}

export function useCreateCustomer() {
  const ctx = useAppointmentsContext();
  const queryClient = useQueryClient();
  return useMutation<Awaited<ReturnType<typeof createCustomerQuick>>, ApiError, NewCustomerInput>({
    mutationFn: (input) => createCustomerQuick(ctx.tenantId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["booking", ctx.tenantId, "customers"] });
    },
  });
}

export function useCreateAppointment() {
  const ctx = useAppointmentsContext();
  const queryClient = useQueryClient();
  return useMutation<Awaited<ReturnType<typeof createAppointment>>, ApiError, NewAppointmentInput>({
    mutationFn: (input) => createAppointment(ctx, input),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: keys.all(ctx.tenantId) });
    },
  });
}

export function useChangeAppointmentStatus() {
  const ctx = useAppointmentsContext();
  const queryClient = useQueryClient();
  return useMutation<
    Awaited<ReturnType<typeof changeAppointmentStatus>>,
    ApiError,
    { id: string; status: AppointmentStatus; reason?: string }
  >({
    mutationFn: ({ id, status, reason }) => changeAppointmentStatus(ctx, id, status, reason),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: keys.all(ctx.tenantId) });
    },
  });
}

// ── detalle de cita ──

/**
 * La cita al día (`obtenerCita`), mostrando mientras tanto la copia de la lista. Cuelga de `appointments`: se refresca
 * con cada cambio de estado o reprogramación, aunque la cita ya no esté en el rango de la agenda.
 */
export function useAppointmentDetail(id: string | null, fallback: Appointment | null) {
  const ctx = useAppointmentsContext();
  return useQuery<Appointment, ApiError>({
    queryKey: keys.detail(ctx.tenantId, id ?? ""),
    queryFn: () => getAppointment(ctx, id ?? ""),
    enabled: Boolean(ctx.tenantId && id),
    placeholderData: fallback && fallback.id === id ? fallback : undefined,
  });
}

/** Historial de la cita (cuelga de `appointments`, así que se refresca con cada cambio de estado). */
export function useAppointmentHistory(id: string | null) {
  const ctx = useAppointmentsContext();
  return useQuery<AppointmentHistoryEntry[], ApiError>({
    queryKey: keys.history(ctx.tenantId, id ?? ""),
    queryFn: () => getAppointmentHistory(ctx, id ?? ""),
    enabled: Boolean(ctx.tenantId && id),
  });
}

/** Teléfono y consentimiento de WhatsApp del cliente de la cita. */
export function useAppointmentCustomer(customerId: string | null) {
  const ctx = useAppointmentsContext();
  return useQuery({
    queryKey: keys.customer(ctx.tenantId, customerId ?? ""),
    queryFn: () => getCustomer(ctx.tenantId, customerId ?? ""),
    enabled: Boolean(ctx.tenantId && customerId),
    staleTime: 60_000,
  });
}

export function useRescheduleAppointment() {
  const ctx = useAppointmentsContext();
  const queryClient = useQueryClient();
  return useMutation<CreateAppointmentResult, ApiError, { id: string; input: RescheduleInput }>({
    mutationFn: ({ id, input }) => rescheduleAppointment(ctx, id, input),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: keys.all(ctx.tenantId) });
    },
  });
}

/** Emitir otro enlace revoca el anterior: no se guarda en caché, solo se muestra. */
export function useIssueAppointmentLink() {
  const ctx = useAppointmentsContext();
  return useMutation<AppointmentLink, ApiError, string>({
    mutationFn: (id) => issueAppointmentLink(ctx, id),
  });
}

// ── página pública de la cita (/c/:token) ──

export function usePublicAppointment(token: string) {
  return useQuery<PublicAppointment, ApiError>({
    queryKey: keys.publicAppointment(token),
    queryFn: () => getPublicAppointment(token),
    enabled: Boolean(token),
    // Tras cancelar, el enlace queda revocado: volver a pedirla al regresar a la pestaña daría 410.
    refetchOnWindowFocus: false,
    // 404 y 410 no se arreglan reintentando.
    retry: (count, error) => count < 1 && error.status !== 404 && error.status !== 410,
  });
}

export function usePublicSlots(token: string, date: string, enabled: boolean) {
  return useQuery<PublicSlot[], ApiError>({
    queryKey: keys.publicSlots(token, date),
    queryFn: () => listPublicSlots(token, date),
    enabled: enabled && Boolean(token && date),
    staleTime: 15_000,
    retry: false,
  });
}

/**
 * Las mutaciones escriben la respuesta en la caché en vez de volver a pedirla: después de cancelar el enlace queda
 * revocado y un nuevo GET daría 410.
 */
function usePublicAppointmentMutation<TInput>(token: string, fn: (input: TInput) => Promise<PublicAppointment>) {
  const queryClient = useQueryClient();
  return useMutation<PublicAppointment, ApiError, TInput>({
    mutationFn: fn,
    onSuccess: (appointment) => {
      queryClient.setQueryData(keys.publicAppointment(token), appointment);
      void queryClient.invalidateQueries({ queryKey: [...keys.publicAppointment(token), "slots"] });
    },
  });
}

export function useConfirmPublicAppointment(token: string) {
  return usePublicAppointmentMutation<void>(token, () => confirmPublicAppointment(token));
}

export function useCancelPublicAppointment(token: string) {
  return usePublicAppointmentMutation<string>(token, (reason) => cancelPublicAppointment(token, reason));
}

export function useReschedulePublicAppointment(token: string) {
  return usePublicAppointmentMutation<PublicSlot>(token, (slot) => reschedulePublicAppointment(token, slot));
}
