import { Router } from "express";
import { z } from "zod";
import { NotFoundError } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { prisma } from "../lib/prisma";
import { serializeStaff } from "../lib/serializers";
import { addDays, buildPublicLink, generateOpaqueToken, hashToken } from "../lib/tokens";
import { timeSchema, parseBody } from "../lib/validation";
import { env } from "../config/env";
import { requireAdmin, requireAuth, requireTenant } from "../middleware/auth";

export const staffRouter = Router();

staffRouter.use(requireAuth);

const staffStatus = z.enum(["available", "break", "off"]);

const createSchema = z
  .object({
    name: z.string().trim().min(2, "Escribe el nombre del profesional.").max(160),
    roleLabel: z.string().trim().min(2, "Escribe el puesto.").max(80),
    phone: z.string().trim().min(7).max(32).optional(),
    active: z.boolean().optional(),
    activeDays: z.array(z.coerce.number().int().min(0).max(6)).optional(),
    start: timeSchema.optional(),
    end: timeSchema.optional(),
    status: staffStatus.optional(),
  })
  .refine((value) => !value.start || !value.end || value.start < value.end, {
    message: "La hora de inicio debe ser menor a la hora de fin.",
    path: ["end"],
  });

const updateSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    roleLabel: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().min(7).max(32).nullable().optional(),
    active: z.boolean().optional(),
    activeDays: z.array(z.coerce.number().int().min(0).max(6)).optional(),
    start: timeSchema.optional(),
    end: timeSchema.optional(),
    status: staffStatus.optional(),
  })
  .refine((value) => !value.start || !value.end || value.start < value.end, {
    message: "La hora de inicio debe ser menor a la hora de fin.",
    path: ["end"],
  });

const STAFF_STATUS = {
  available: "AVAILABLE",
  break: "BREAK",
  off: "OFF",
} as const;

staffRouter.get("/", async (req, res) => {
  const tenant = requireTenant(req);

  const staff = await prisma.staff.findMany({
    where: { tenantId: tenant.id },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });

  res.json(staff.map(serializeStaff));
});

staffRouter.post("/", requireAdmin, async (req, res) => {
  const tenant = requireTenant(req);
  const input = parseBody(createSchema, req.body);

  const staff = await prisma.staff.create({
    data: {
      tenantId: tenant.id,
      name: input.name,
      roleLabel: input.roleLabel,
      phone: input.phone ? normalizePhone(input.phone) : null,
      active: input.active ?? true,
      activeDays: input.activeDays ?? [1, 2, 3, 4, 5, 6],
      startTime: input.start ?? "09:00",
      endTime: input.end ?? "18:00",
      availabilityStatus: input.status ? STAFF_STATUS[input.status] : "AVAILABLE",
    },
  });

  res.status(201).json(serializeStaff(staff));
});

staffRouter.patch("/:id", requireAdmin, async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);
  const input = parseBody(updateSchema, req.body);

  const existing = await prisma.staff.findFirst({ where: { id, tenantId: tenant.id } });
  if (!existing) {
    throw new NotFoundError("No encontramos ese profesional.");
  }

  const staff = await prisma.staff.update({
    where: { id: existing.id },
    data: {
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.roleLabel === undefined ? {} : { roleLabel: input.roleLabel }),
      ...(input.phone === undefined ? {} : { phone: input.phone ? normalizePhone(input.phone) : null }),
      ...(input.active === undefined ? {} : { active: input.active }),
      ...(input.activeDays === undefined ? {} : { activeDays: input.activeDays }),
      ...(input.start === undefined ? {} : { startTime: input.start }),
      ...(input.end === undefined ? {} : { endTime: input.end }),
      ...(input.status === undefined ? {} : { availabilityStatus: STAFF_STATUS[input.status] }),
    },
  });

  res.json(serializeStaff(staff));
});

staffRouter.post("/:id/access-token", requireAdmin, async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const staff = await prisma.staff.findFirst({ where: { id, tenantId: tenant.id } });
  if (!staff) {
    throw new NotFoundError("No encontramos ese profesional.");
  }

  const token = generateOpaqueToken();
  const expiresAt = addDays(env.STAFF_TOKEN_TTL_DAYS);

  const record = await prisma.staffAccessToken.create({
    data: {
      tenantId: tenant.id,
      staffId: staff.id,
      tokenHash: hashToken(token),
      expiresAt,
    },
  });

  res.status(201).json({
    id: record.id,
    token,
    url: buildPublicLink(`/t/${tenant.slug}/staff-availability?token=${token}`),
    expires_at: expiresAt.toISOString(),
  });
});

staffRouter.get("/:id/access-tokens", requireAdmin, async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const tokens = await prisma.staffAccessToken.findMany({
    where: { tenantId: tenant.id, staffId: id },
    select: { id: true, createdAt: true, expiresAt: true, revokedAt: true },
    orderBy: { createdAt: "desc" },
  });

  res.json(
    tokens.map((token) => ({
      id: token.id,
      created_at: token.createdAt.toISOString(),
      expires_at: token.expiresAt.toISOString(),
      revoked_at: token.revokedAt?.toISOString() ?? null,
    })),
  );
});

staffRouter.delete("/access-tokens/:tokenId", requireAdmin, async (req, res) => {
  const tenant = requireTenant(req);
  const tokenId = String(req.params["tokenId"]);

  const existing = await prisma.staffAccessToken.findFirst({
    where: { id: tokenId, tenantId: tenant.id },
  });

  if (!existing) {
    throw new NotFoundError("No encontramos ese enlace de acceso.");
  }

  await prisma.staffAccessToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  res.status(204).send();
});

staffRouter.get("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const staff = await prisma.staff.findFirst({ where: { id, tenantId: tenant.id } });
  if (!staff) {
    throw new NotFoundError("No encontramos ese profesional.");
  }

  res.json(serializeStaff(staff));
});
