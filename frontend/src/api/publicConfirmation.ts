import { APP_ENV } from "@/config/env";
import { httpGet, httpPost, runMockTransport } from "./client";
import {
  adaptPublicConfirmationDto,
  type CancelPublicAppointmentRequest,
  type ConfirmPublicAppointmentRequest,
  type PublicAppointmentConfirmation,
  type PublicAppointmentConfirmationDto,
  type PublicConfirmationActionResponse,
} from "./contracts";

const mockPublicConfirmations: Record<string, PublicAppointmentConfirmation> = {
  "demo-confirm-token": {
    token: "demo-confirm-token",
    tenantSlug: "barberia-elite",
    tenantName: "Barbería Elite",
    appointmentId: "apt-demo-101",
    date: new Date().toISOString().slice(0, 10),
    start: "11:30",
    end: "12:15",
    customerName: "Mateo Hernández",
    serviceName: "Corte + Barba Premium",
    professionalName: "Diego Morales",
    status: "pending",
    canConfirm: true,
    canCancel: true,
  },
};

export async function getPublicAppointmentConfirmation(
  token: string,
): Promise<PublicAppointmentConfirmation> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(150);
    const existing = mockPublicConfirmations[token];
    if (existing) {
      return existing;
    }

    const fallback: PublicAppointmentConfirmation = {
      token,
      tenantSlug: "barberia-elite",
      tenantName: "Barbería Elite",
      appointmentId: `apt-${token.slice(0, 8)}`,
      date: new Date().toISOString().slice(0, 10),
      start: "12:00",
      end: "12:45",
      customerName: "Cliente Invitado",
      serviceName: "Servicio Agendado",
      professionalName: "Especialista Asignado",
      status: "pending",
      canConfirm: true,
      canCancel: true,
    };
    mockPublicConfirmations[token] = fallback;
    return fallback;
  }

  const dto = await httpGet<PublicAppointmentConfirmationDto>(
    `/public/appointments/confirm/${encodeURIComponent(token)}`,
  );
  return adaptPublicConfirmationDto(dto);
}

export async function confirmPublicAppointment(
  payload: ConfirmPublicAppointmentRequest,
): Promise<PublicConfirmationActionResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(180);
    const current = await getPublicAppointmentConfirmation(payload.token);
    const updated: PublicAppointmentConfirmation = {
      ...current,
      status: "confirmed",
      canConfirm: false,
      canCancel: true,
    };
    mockPublicConfirmations[payload.token] = updated;
    return updated;
  }

  const dto = await httpPost<
    PublicAppointmentConfirmationDto,
    { customer_note?: string }
  >(
    `/public/appointments/confirm/${encodeURIComponent(payload.token)}`,
    { customer_note: payload.customerNote },
  );
  return adaptPublicConfirmationDto(dto);
}

export async function cancelPublicAppointment(
  payload: CancelPublicAppointmentRequest,
): Promise<PublicConfirmationActionResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(180);
    const current = await getPublicAppointmentConfirmation(payload.token);
    const updated: PublicAppointmentConfirmation = {
      ...current,
      status: "cancelled",
      canConfirm: false,
      canCancel: false,
    };
    mockPublicConfirmations[payload.token] = updated;
    return updated;
  }

  const dto = await httpPost<
    PublicAppointmentConfirmationDto,
    { reason?: string }
  >(
    `/public/appointments/cancel/${encodeURIComponent(payload.token)}`,
    { reason: payload.reason },
  );
  return adaptPublicConfirmationDto(dto);
}