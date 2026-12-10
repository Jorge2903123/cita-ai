import { Router } from "express";
import { z } from "zod";
import type { AppointmentStatus } from "../../generated/prisma/client";
import { AppointmentStatus as Status } from "../../generated/prisma/client";
import { env } from "../config/env";
import {
  ACTIVE_APPOINTMENT_STATUSES,
  assertNoOverlap,
  assertTransition,
  resolveCustomerId,
} from "../lib/appointmentRules";
import { ApiError, NotFoundError } from "../lib/errors";
import { parseAppointmentStatus } from "../lib/mappers";
import { prisma } from "../lib/prisma";
import { serializeAppointment } from "../lib/serializers";
import {
  addMinutes,
  dateOnlyToUtc,
  formatTenantDate,
  formatTenantTime,
  isPastDate,
  parseTenantDateTime,
  tenantDayRange,
} from "../lib/time";
import { addDays, buildPublicLink, generateOpaqueToken, hashToken } from "../lib/tokens";
import { dateSchema, parseBody, parseQuery, timeSchema, uuidSchema } from "../lib/validation";
import { requireAuth, requireTenant } from "../middleware/auth";

export const appointmentsRouter = Router();

appointmentsRouter.use(requireAuth);

const appointmentInclude = {
  customer: true,
  service: true,
  staff: true,
} as const;

const statusLiterals = [
  "pending",
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
  "no_show",
] as const;

const listQuerySchema = z.object({
  date: dateSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  status: z.enum(statusLiterals).optional(),
  staffId: uuidSchema.optional(),
});

const createSchema = z
  .object({
    date: dateSchema,
    start: timeSchema,
    serviceId: uuidSchema,
    staffId: uuidSchema,
    customerId: uuidSchema.optional(),
    customerName: z.string().trim().min(2).max(160).optional(),
    customerPhone: z.string().trim().min(7).max(32).optional(),
    whatsappOptIn: z.boolean().optional(),
    note: z.string().max(2000).optional(),
    status: z.enum(["pending", "confirmed"]).optional(),
  })
  .refine(
    (value) => Boolean(value.customerId) || Boolean(value.customerName && value.customerPhone),
    {
      message: "Selecciona un cliente o escribe nombre y teléfono.",
      path: ["customerId"],
    },
  );

const updateSchema = z.object({
  date: dateSchema.optional(),
  start: timeSchema.optional(),
  serviceId: uuidSchema.optional(),
  staffId: uuidSchema.optional(),
  customerId: uuidSchema.optional(),
  note: z.string().max(2000).nullable().optional(),
  status: z.enum(statusLiterals).optional(),
});

const statusSchema = z.object({ status: z.enum(statusLiterals) });

function buildConfirmation(appointmentId: string, tenantSlug: string) {
  const token = generateOpaqueToken();
  return {
    token,
    appointmentId,
    tokenHash: hashToken(token),
    expiresAt: addDays(env.CONFIRMATION_TOKEN_TTL_DAYS),
    url: buildPublicLink(`/t/${tenantSlug}/confirm/${token}`),
  };
}

appointmentsRouter.get("/", async (req, res) => {
  const tenant = requireTenant(req);
  const query = parseQuery(listQuerySchema, req.query);

  const where: Record<string, unknown> = { tenantId: tenant.id };

  if (query.date) {
    const range = tenantDayRange(query.date, tenant.timezone);
    where["startsAt"] = { gte: range.start, lt: range.end };
  } else if (query.from || query.to) {
    const range: { gte?: Date; lt?: Date } = {};
    if (query.from) range.gte = tenantDayRange(query.from, tenant.timezone).start;
    if (query.to) range.lt = tenantDayRange(query.to, tenant.timezone).end;
    where["startsAt"] = range;
  }

  if (query.status) where["status"] = parseAppointmentStatus(query.status);
  if (query.staffId) where["staffId"] = query.staffId;

  const appointments = await prisma.appointment.findMany({
    where,
    include: appointmentInclude,
    orderBy: { startsAt: "asc" },
  });

  res.json(appointments.map((appointment) => serializeAppointment(appointment, tenant.timezone)));
});

appointmentsRouter.get("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const appointment = await prisma.appointment.findFirst({
    where: { id, tenantId: tenant.id },
    include: appointmentInclude,
  });

  if (!appointment) {
    throw new NotFoundError("No encontramos esa cita.");
  }

  res.json(serializeAppointment(appointment, tenant.timezone));
});

appointmentsRouter.post("/", async (req, res) => {
  const tenant = requireTenant(req);
  const auth = req.auth;
  const input = parseBody(createSchema, req.body);

  if (isPastDate(input.date, tenant.timezone)) {
    throw new ApiError("No puedes agendar una cita en una fecha pasada.", 422, "PAST_DATE");
  }

  const result = await prisma.$transaction(async (tx) => {
    const service = await tx.service.findFirst({
      where: { id: input.serviceId, tenantId: tenant.id },
    });
    if (!service) {
      throw new NotFoundError("No encontramos ese servicio en este negocio.");
    }

    const staff = await tx.staff.findFirst({
      where: { id: input.staffId, tenantId: tenant.id, active: true },
    });
    if (!staff) {
      throw new NotFoundError("No encontramos ese profesional en este negocio.");
    }

    const customerId = await resolveCustomerId(tx, tenant.id, input);
    const startsAt = parseTenantDateTime(input.date, input.start, tenant.timezone);
    const endsAt = addMinutes(startsAt, service.durationMin);

    if (startsAt.getTime() < Date.now()) {
      throw new ApiError("Elige una hora que todavía no haya pasado.", 422, "PAST_TIME");
    }

    await assertNoOverlap({
      tenantId: tenant.id,
      staffId: staff.id,
      startsAt,
      endsAt,
      client: tx,
    });

    const status: AppointmentStatus =
      input.status === "confirmed" ? Status.CONFIRMED : Status.PENDING;

    const created = await tx.appointment.create({
      data: {
        tenantId: tenant.id,
        customerId,
        serviceId: service.id,
        staffId: staff.id,
        startsAt,
        endsAt,
        status,
        note: input.note ?? null,
      },
      include: appointmentInclude,
    });

    const confirmation = buildConfirmation(created.id, tenant.slug);
    await tx.appointmentToken.create({
      data: {
        tenantId: tenant.id,
        appointmentId: created.id,
        tokenHash: confirmation.tokenHash,
        purpose: "CONFIRM",
        expiresAt: confirmation.expiresAt,
      },
    });

    return { appointment: created, confirmationToken: confirmation.token, confirmationUrl: confirmation.url };
  });

  res.status(201).json({
    ...serializeAppointment(result.appointment, tenant.timezone),
    confirmation_token: result.confirmationToken,
    confirmation_url: result.confirmationUrl,
    created_by: auth?.userId,
  });
});

appointmentsRouter.patch("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);
  const input = parseBody(updateSchema, req.body);

  const existing = await prisma.appointment.findFirst({
    where: { id, tenantId: tenant.id },
    include: appointmentInclude,
  });

  if (!existing) {
    throw new NotFoundError("No encontramos esa cita.");
  }

  const result = await prisma.$transaction(async (tx) => {
    const serviceId = input.serviceId ?? existing.serviceId;
    const service = await tx.service.findFirst({ where: { id: serviceId, tenantId: tenant.id } });
    if (!service) {
      throw new NotFoundError("No encontramos ese servicio en este negocio.");
    }

    const staffId = input.staffId ?? existing.staffId;
    const staff = await tx.staff.findFirst({ where: { id: staffId, tenantId: tenant.id } });
    if (!staff) {
      throw new NotFoundError("No encontramos ese profesional en este negocio.");
    }

    const date = input.date ?? formatTenantDate(existing.startsAt, tenant.timezone);
    const start = input.start ?? formatTenantTime(existing.startsAt, tenant.timezone);

    if (isPastDate(date, tenant.timezone)) {
      throw new ApiError("No puedes mover una cita a una fecha pasada.", 422, "PAST_DATE");
    }

    const startsAt = parseTenantDateTime(date, start, tenant.timezone);
    const endsAt = addMinutes(startsAt, service.durationMin);
    const status = input.status ? parseAppointmentStatus(input.status) : existing.status;

    assertTransition(existing.status, status);

    if (ACTIVE_APPOINTMENT_STATUSES.includes(status)) {
      await assertNoOverlap({
        tenantId: tenant.id,
        staffId,
        startsAt,
        endsAt,
        excludeAppointmentId: existing.id,
        client: tx,
      });
    }

    const updated = await tx.appointment.update({
      where: { id: existing.id },
      data: {
        serviceId,
        staffId,
        startsAt,
        endsAt,
        status,
        ...(input.customerId ? { customerId: input.customerId } : {}),
        ...(input.note === undefined ? {} : { note: input.note }),
      },
      include: appointmentInclude,
    });

    if (status === Status.COMPLETED) {
      await tx.customer.update({
        where: { id: updated.customerId },
        data: { lastVisit: dateOnlyToUtc(formatTenantDate(updated.startsAt, tenant.timezone)) },
      });
    }

    return updated;
  });

  res.json(serializeAppointment(result, tenant.timezone));
});

appointmentsRouter.post("/:id/status", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);
  const input = parseBody(statusSchema, req.body);
  const status = parseAppointmentStatus(input.status);

  const existing = await prisma.appointment.findFirst({
    where: { id, tenantId: tenant.id },
    include: appointmentInclude,
  });

  if (!existing) {
    throw new NotFoundError("No encontramos esa cita.");
  }

  assertTransition(existing.status, status);

  if (status === Status.COMPLETED) {
    await prisma.customer.update({
      where: { id: existing.customerId },
      data: { lastVisit: dateOnlyToUtc(formatTenantDate(existing.startsAt, tenant.timezone)) },
    });
  }

  const updated = await prisma.appointment.update({
    where: { id: existing.id },
    data: { status },
    include: appointmentInclude,
  });

  res.json(serializeAppointment(updated, tenant.timezone));
});

appointmentsRouter.delete("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const existing = await prisma.appointment.findFirst({ where: { id, tenantId: tenant.id } });
  if (!existing) {
    throw new NotFoundError("No encontramos esa cita.");
  }

  assertTransition(existing.status, Status.CANCELLED);

  await prisma.appointment.update({
    where: { id: existing.id },
    data: { status: Status.CANCELLED },
  });

  res.status(204).send();
});

appointmentsRouter.post("/:id/confirmation-token", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const appointment = await prisma.appointment.findFirst({
    where: { id, tenantId: tenant.id },
    select: { id: true, status: true },
  });

  if (!appointment) {
    throw new NotFoundError("No encontramos esa cita.");
  }

  const confirmation = buildConfirmation(appointment.id, tenant.slug);

  await prisma.appointmentToken.create({
    data: {
      tenantId: tenant.id,
      appointmentId: appointment.id,
      tokenHash: confirmation.tokenHash,
      purpose: "CONFIRM",
      expiresAt: confirmation.expiresAt,
    },
  });

  res.status(201).json({
    confirmation_token: confirmation.token,
    confirmation_url: confirmation.url,
    expires_at: confirmation.expiresAt.toISOString(),
  });
});
