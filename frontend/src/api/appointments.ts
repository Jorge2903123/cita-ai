import { APP_ENV } from "@/config/env";
import type { Appointment } from "@/modules/appointments/types";
import { httpGet, httpPatch, httpPost, runMockTransport } from "./client";
import {
  adaptAppointmentDto,
  type AppointmentDto,
  type AppointmentMutationResponse,
  type CreateAppointmentRequest,
  type ListAppointmentsRequest,
  type UpdateAppointmentRequest,
  type UpdateAppointmentStatusRequest,
} from "./contracts";
import { getMockAppointments } from "./mock/appointments";

const mockAppointmentsStore: Record<string, Appointment[]> = {};

function ensureMockAppointments(tenantId: string): Appointment[] {
  const existing = mockAppointmentsStore[tenantId];
  if (existing) {
    return existing;
  }
  const seeded = [...getMockAppointments(tenantId)];
  mockAppointmentsStore[tenantId] = seeded;
  return seeded;
}

export async function listAppointments(
  tenantId: string,
  filters: ListAppointmentsRequest = {},
): Promise<Appointment[]> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(120);
    const items = ensureMockAppointments(tenantId);
    return items.filter((item) => {
      if (filters.date && item.date !== filters.date) {
        return false;
      }
      if (filters.status && item.status !== filters.status) {
        return false;
      }
      if (
        filters.professionalName &&
        item.professionalName !== filters.professionalName
      ) {
        return false;
      }
      return true;
    });
  }

  const dtos = await httpGet<AppointmentDto[]>(
    `/tenants/${encodeURIComponent(tenantId)}/appointments`,
    { params: filters },
  );
  return dtos.map(adaptAppointmentDto);
}

export async function createAppointment(
  tenantId: string,
  payload: CreateAppointmentRequest,
): Promise<AppointmentMutationResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(160);
    const created: Appointment = {
      id: `apt-${Date.now()}`,
      date: payload.date,
      start: payload.start,
      end: payload.end,
      customerName: payload.customerName,
      serviceName: payload.serviceName,
      professionalName: payload.professionalName,
      status: payload.status ?? "pending",
      note: payload.note,
    };
    const current = ensureMockAppointments(tenantId);
    mockAppointmentsStore[tenantId] = [created, ...current];
    return created;
  }

  const dto = await httpPost<AppointmentDto, Record<string, unknown>>(
    `/tenants/${encodeURIComponent(tenantId)}/appointments`,
    {
      date: payload.date,
      start: payload.start,
      end: payload.end,
      customer_name: payload.customerName,
      service_name: payload.serviceName,
      professional_name: payload.professionalName,
      status: payload.status ?? "pending",
      note: payload.note,
    },
  );
  return adaptAppointmentDto(dto);
}

export async function updateAppointment(
  tenantId: string,
  appointmentId: string,
  payload: UpdateAppointmentRequest,
): Promise<AppointmentMutationResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(140);
    const current = ensureMockAppointments(tenantId);
    let updatedItem: Appointment | null = null;
    mockAppointmentsStore[tenantId] = current.map((item) => {
      if (item.id !== appointmentId) {
        return item;
      }
      updatedItem = { ...item, ...payload };
      return updatedItem;
    });

    if (!updatedItem) {
      throw new Error("No se encontró la cita solicitada.");
    }
    return updatedItem;
  }

  const dto = await httpPatch<AppointmentDto, Record<string, unknown>>(
    `/tenants/${encodeURIComponent(tenantId)}/appointments/${encodeURIComponent(appointmentId)}`,
    {
      date: payload.date,
      start: payload.start,
      end: payload.end,
      customer_name: payload.customerName,
      service_name: payload.serviceName,
      professional_name: payload.professionalName,
      status: payload.status,
      note: payload.note,
    },
  );
  return adaptAppointmentDto(dto);
}

export async function updateAppointmentStatus(
  tenantId: string,
  appointmentId: string,
  payload: UpdateAppointmentStatusRequest,
): Promise<AppointmentMutationResponse> {
  return updateAppointment(tenantId, appointmentId, payload);
}