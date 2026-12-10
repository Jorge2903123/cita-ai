import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { BusinessType, Prisma } from "../../generated/prisma/client";
import { env } from "../config/env";
import { ApiError, NotFoundError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { serializeTenant } from "../lib/serializers";
import { buildSchemaConfig, TENANT_DEFAULTS } from "../lib/tenantDefaults";
import { parseBody } from "../lib/validation";

export const provisioningRouter = Router();

const BUSINESS_TYPE: Record<string, BusinessType> = {
  barbershop: "BARBERSHOP",
  veterinary: "VETERINARY",
  auto_repair: "AUTO_REPAIR",
  clinic: "CLINIC",
  beauty_salon: "BEAUTY_SALON",
  other: "OTHER",
};

provisioningRouter.use((req, _res, next) => {
  const key = req.headers["x-provisioning-key"];
  const value = Array.isArray(key) ? key[0] : key;

  if (!value || value !== env.PROVISIONING_KEY) {
    next(new ApiError("Llave de provisioning inválida.", 401, "INVALID_PROVISIONING_KEY"));
    return;
  }

  next();
});

const createTenantSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "El slug solo admite minúsculas, números y guiones."),
  name: z.string().trim().min(2).max(160),
  businessType: z.enum(["barbershop", "veterinary", "auto_repair", "clinic", "beauty_salon", "other"]),
  timezone: z.string().trim().min(3).max(64).optional(),
  adminEmail: z.string().trim().email("El correo del administrador no es válido.").max(255),
  adminName: z.string().trim().min(2).max(160),
  adminPassword: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(200),
});

provisioningRouter.post("/tenants", async (req, res) => {
  const input = parseBody(createTenantSchema, req.body);
  const businessType = BUSINESS_TYPE[input.businessType];
  if (!businessType) {
    throw new ApiError("No pudimos configurar ese tipo de negocio.", 500, "INVALID_BUSINESS_TYPE");
  }
  const defaults = TENANT_DEFAULTS[businessType];
  const schemaConfig = buildSchemaConfig(defaults);
  const passwordHash = await bcrypt.hash(input.adminPassword, 10);
  const slug = input.slug.toLowerCase();

  const existing = await prisma.tenant.findUnique({ where: { slug } });
  if (existing) {
    throw new ApiError("Ya existe un negocio con ese identificador.", 409, "TENANT_EXISTS");
  }

  const tenant = await prisma.$transaction(async (tx) => {
    const created = await tx.tenant.create({
      data: {
        slug,
        name: input.name,
        businessType,
        timezone: input.timezone ?? env.APP_TIMEZONE,
        schemaConfig: schemaConfig as unknown as Prisma.InputJsonValue,
        themeConfig: defaults.theme as unknown as Prisma.InputJsonValue,
      },
    });

    const user = await tx.user.upsert({
      where: { email: input.adminEmail.toLowerCase() },
      create: {
        email: input.adminEmail.toLowerCase(),
        name: input.adminName,
        passwordHash,
      },
      update: {},
    });

    await tx.membership.upsert({
      where: { userId_tenantId: { userId: user.id, tenantId: created.id } },
      create: { userId: user.id, tenantId: created.id, role: "ADMIN" },
      update: { role: "ADMIN" },
    });

    await tx.service.createMany({
      data: defaults.services.map((service) => ({
        tenantId: created.id,
        name: service.name,
        category: service.category,
        durationMin: service.durationMin,
        priceMxn: service.priceMxn,
        active: service.active,
        description: service.description,
      })),
    });

    return created;
  });

  res.status(201).json({
    tenant: serializeTenant(tenant),
    admin: { email: input.adminEmail.toLowerCase(), name: input.adminName },
  });
});

provisioningRouter.get("/tenants", async (_req, res) => {
  const tenants = await prisma.tenant.findMany({ orderBy: { createdAt: "asc" } });
  res.json(tenants.map(serializeTenant));
});

provisioningRouter.delete("/tenants/:slug", async (req, res) => {
  const slug = String(req.params["slug"]).toLowerCase();

  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (!tenant) {
    throw new NotFoundError("No encontramos ese negocio.");
  }

  await prisma.tenant.delete({ where: { id: tenant.id } });
  res.status(204).send();
});
