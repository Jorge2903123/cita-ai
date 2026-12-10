import { Router } from "express";
import { z } from "zod";
import type {
  Appointment,
  AppointmentStatus,
  Customer,
  Service,
  Staff,
  Tenant,
} from "../../generated/prisma/client";
import { AppointmentStatus as Status } from "../../generated/prisma/client";
import { assertNoOverlap } from "../lib/appointmentRules";
import { ApiError, ConflictError, NotFoundError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import {
  appointmentStatusToApi,
  serializeStaff,
} from "../lib/serializers";
import { addMinutes, formatTenantDate, formatTenantTime, parseTenantDateTime } from "../lib/time";
import { hashToken } from "../lib/tokens";
import { dateSchema, parseBody, timeSchema } from "../lib/validation";

export const publicRouter = Router();

function statusIn(status: AppointmentStatus, candidates: AppointmentStatus[]): boolean {
  return candidates.includes(status);
}

function assertTokenUsable(token: { expiresAt: Date; revokedAt: Date | null }, expiredMessage: string) {
  if (token.revokedAt) {
    throw new ApiError("Este enlace fue cancelado. Pide uno nuevo al negocio.", 410, "TOKEN_REVOKED");
  }
  if (token.expiresAt.getTime() < Date.now()) {
    throw new ApiError(expiredMessage, 410, "TOKEN_EXPIRED");
  }
}

const availabilityUpdateSchema = z
  .object({
    activeDays: z.array(z.coerce.number().int().min(0).max(6)).optional(),
    start: timeSchema.optional(),
    end: timeSchema.optional(),
    status: z.enum(["available", "break", "off"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "No hay cambios para guardar.",
  });

const STAFF_STATUS = {
  available: "AVAILABLE",
  break: "BREAK",
  off: "OFF",
} as const;

publicRouter.get("/staff-availability/:token", async (req, res) => {
  const token = String(req.params["token"]);

  const record = await prisma.staffAccessToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { staff: true, tenant: true },
  });

  if (!record) {
    throw new NotFoundError("Este enlace de acceso no es válido.");
  }

  assertTokenUsable(record, "Este enlace de acceso expiró. Pide uno nuevo al negocio.");

  res.json({
    tenant: { tenant_id: record.tenant.slug, name: record.tenant.name },
    staff: serializeStaff(record.staff),
    expires_at: record.expiresAt.toISOString(),
  });
});

publicRouter.put("/staff-availability/:token", async (req, res) => {
  const token = String(req.params["token"]);
  const input = parseBody(availabilityUpdateSchema, req.body);

  const record = await prisma.staffAccessToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { staff: true },
  });

  if (!record) {
    throw new NotFoundError("Este enlace de acceso no es válido.");
  }

  assertTokenUsable(record, "Este enlace de acceso expiró. Pide uno nuevo al negocio.");

  const updated = await prisma.staff.update({
    where: { id: record.staffId },
    data: {
      ...(input.activeDays === undefined ? {} : { activeDays: input.activeDays }),
      ...(input.start === undefined ? {} : { startTime: input.start }),
      ...(input.end === undefined ? {} : { endTime: input.end }),
      ...(input.status === undefined ? {} : { availabilityStatus: STAFF_STATUS[input.status] }),
    },
  });

  res.json(serializeStaff(updated));
});

type AppointmentTokenRecord = {
  id: string;
  expiresAt: Date;
  revokedAt: Date | null;
  usedAt: Date | null;
  tenant: Tenant;
  appointment: Appointment & {
    customer: Customer;
    service: Service;
    staff: Staff;
  };
};

function publicSummary(record: AppointmentTokenRecord) {
  const { tenant, appointment } = record;
  const status = appointmentStatusToApi(appointment.status);

  return {
    business: {
      tenant_id: tenant.slug,
      name: tenant.name,
      timezone: tenant.timezone,
      theme: tenant.themeConfig,
    },
    appointment: {
      id: appointment.id,
      date: formatTenantDate(appointment.startsAt, tenant.timezone),
      start: formatTenantTime(appointment.startsAt, tenant.timezone),
      end: formatTenantTime(appointment.endsAt, tenant.timezone),
      customerName: appointment.customer.name,
      serviceName: appointment.service.name,
      professionalName: appointment.staff.name,
      status,
      note: appointment.note ?? undefined,
    },
    actions: {
      canConfirm: appointment.status === Status.PENDING,
      canCancel: statusIn(appointment.status, [Status.PENDING, Status.CONFIRMED, Status.IN_PROGRESS]),
      canReschedule: statusIn(appointment.status, [Status.PENDING, Status.CONFIRMED]),
    },
  };
}

async function loadAppointmentToken(token: string) {
  const record = await prisma.appointmentToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      tenant: true,
      appointment: {
        include: { customer: true, service: true, staff: true },
      },
    },
  });

  if (!record) {
    throw new NotFoundError("Este enlace de confirmación no es válido.");
  }

  assertTokenUsable(record, "Este enlace de confirmación expiró. Pide uno nuevo al negocio.");

  return record as AppointmentTokenRecord;
}

publicRouter.get("/appointments/:token", async (req, res) => {
  const record = await loadAppointmentToken(String(req.params["token"]));
  res.json(publicSummary(record));
});

publicRouter.post("/appointments/:token/confirm", async (req, res) => {
  const record = await loadAppointmentToken(String(req.params["token"]));
  const { appointment } = record;

  if (appointment.status === Status.CONFIRMED) {
    res.json({ ...publicSummary(record), already: true });
    return;
  }

  if (appointment.status !== Status.PENDING) {
    throw new ConflictError(
      appointment.status === Status.CANCELLED
        ? "Esta cita ya fue cancelada."
        : "Esta cita ya no se puede confirmar.",
      "APPOINTMENT_NOT_CONFIRMABLE",
    );
  }

  const updated = await prisma.appointment.update({
    where: { id: appointment.id },
    data: { status: Status.CONFIRMED },
    include: { customer: true, service: true, staff: true },
  });

  await prisma.appointmentToken.update({
    where: { id: record.id },
    data: { usedAt: new Date() },
  });

  res.json(publicSummary({ ...record, appointment: updated }));
});

publicRouter.post("/appointments/:token/cancel", async (req, res) => {
  const record = await loadAppointmentToken(String(req.params["token"]));
  const { appointment } = record;

  if (appointment.status === Status.CANCELLED) {
    res.json({ ...publicSummary(record), already: true });
    return;
  }

  if (statusIn(appointment.status, [Status.COMPLETED, Status.NO_SHOW])) {
    throw new ConflictError("Esta cita ya no se puede cancelar.", "APPOINTMENT_NOT_CANCELLABLE");
  }

  const updated = await prisma.appointment.update({
    where: { id: appointment.id },
    data: { status: Status.CANCELLED },
    include: { customer: true, service: true, staff: true },
  });

  await prisma.appointmentToken.update({
    where: { id: record.id },
    data: { usedAt: new Date() },
  });

  res.json(publicSummary({ ...record, appointment: updated }));
});

const rescheduleSchema = z.object({
  date: dateSchema,
  start: timeSchema,
});

publicRouter.post("/appointments/:token/reschedule", async (req, res) => {
  const record = await loadAppointmentToken(String(req.params["token"]));
  const input = parseBody(rescheduleSchema, req.body);
  const { appointment, tenant } = record;

  if (!statusIn(appointment.status, [Status.PENDING, Status.CONFIRMED])) {
    throw new ConflictError(
      "Esta cita ya no se puede reprogramar. Contacta al negocio.",
      "APPOINTMENT_NOT_RESCHEDULABLE",
    );
  }

  const startsAt = parseTenantDateTime(input.date, input.start, tenant.timezone);
  const endsAt = addMinutes(startsAt, appointment.service.durationMin);

  if (startsAt.getTime() < Date.now()) {
    throw new ApiError("Elige una fecha y hora futuras.", 422, "PAST_TIME");
  }

  await assertNoOverlap({
    tenantId: tenant.id,
    staffId: appointment.staffId,
    startsAt,
    endsAt,
    excludeAppointmentId: appointment.id,
  });

  const updated = await prisma.appointment.update({
    where: { id: appointment.id },
    data: { startsAt, endsAt, status: Status.PENDING },
    include: { customer: true, service: true, staff: true },
  });

  await prisma.appointmentToken.update({
    where: { id: record.id },
    data: { usedAt: null },
  });

  res.json({ ...publicSummary({ ...record, appointment: updated }), rescheduled: true });
});
