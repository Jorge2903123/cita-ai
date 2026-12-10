import type { AppointmentStatus } from "@/modules/appointments/types";
import type { TenantTheme } from "@/types/tenant";
import { apiClient } from "./client";

export interface PublicAppointmentSummary {
  business: {
    tenant_id: string;
    name: string;
    timezone: string;
    theme?: TenantTheme;
  };
  appointment: {
    id: string;
    date: string;
    start: string;
    end: string;
    customerName: string;
    serviceName: string;
    professionalName: string;
    status: AppointmentStatus;
    note?: string;
  };
  actions: {
    canConfirm: boolean;
    canCancel: boolean;
    canReschedule: boolean;
  };
  already?: boolean;
  rescheduled?: boolean;
}

export async function getPublicAppointment(
  token: string,
): Promise<PublicAppointmentSummary> {
  const { data } = await apiClient.get<PublicAppointmentSummary>(
    `/public/appointments/${encodeURIComponent(token)}`,
  );
  return data;
}

export async function confirmPublicAppointment(
  token: string,
): Promise<PublicAppointmentSummary> {
  const { data } = await apiClient.post<PublicAppointmentSummary>(
    `/public/appointments/${encodeURIComponent(token)}/confirm`,
  );
  return data;
}

export async function cancelPublicAppointment(
  token: string,
): Promise<PublicAppointmentSummary> {
  const { data } = await apiClient.post<PublicAppointmentSummary>(
    `/public/appointments/${encodeURIComponent(token)}/cancel`,
  );
  return data;
}

export async function reschedulePublicAppointment(
  token: string,
  input: { date: string; start: string },
): Promise<PublicAppointmentSummary> {
  const { data } = await apiClient.post<PublicAppointmentSummary>(
    `/public/appointments/${encodeURIComponent(token)}/reschedule`,
    input,
  );
  return data;
}
