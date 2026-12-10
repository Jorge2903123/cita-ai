import { Router } from "express";
import { z } from "zod";
import { NotFoundError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { serializeService } from "../lib/serializers";
import { parseBody, parseQuery, uuidSchema } from "../lib/validation";
import { requireAdmin, requireAuth, requireTenant } from "../middleware/auth";

export const servicesRouter = Router();

servicesRouter.use(requireAuth);

const createSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del servicio.").max(160),
  category: z.string().trim().min(2, "Escribe una categoría.").max(80),
  durationMin: z.coerce.number().int().min(5, "La duración mínima es 5 minutos.").max(600),
  priceMxn: z.coerce.number().min(0, "El precio no puede ser negativo.").max(1_000_000),
  active: z.boolean().optional(),
  description: z.string().max(2000).optional(),
});

const updateSchema = createSchema.partial();

const listQuerySchema = z.object({
  includeInactive: z.enum(["true", "false"]).optional(),
});

servicesRouter.get("/", async (req, res) => {
  const tenant = requireTenant(req);
  const query = parseQuery(listQuerySchema, req.query);
  const includeInactive = query.includeInactive === "true";

  const services = await prisma.service.findMany({
    where: { tenantId: tenant.id, ...(includeInactive ? {} : { active: true }) },
    orderBy: [{ active: "desc" }, { category: "asc" }, { name: "asc" }],
  });

  res.json(services.map(serializeService));
});

servicesRouter.post("/", async (req, res) => {
  const tenant = requireTenant(req);
  const input = parseBody(createSchema, req.body);

  const service = await prisma.service.create({
    data: {
      tenantId: tenant.id,
      name: input.name,
      category: input.category,
      durationMin: input.durationMin,
      priceMxn: input.priceMxn,
      active: input.active ?? true,
      description: input.description ?? null,
    },
  });

  res.status(201).json(serializeService(service));
});

servicesRouter.patch("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);
  const input = parseBody(updateSchema, req.body);

  const existing = await prisma.service.findFirst({ where: { id, tenantId: tenant.id } });
  if (!existing) {
    throw new NotFoundError("No encontramos ese servicio.");
  }

  const service = await prisma.service.update({
    where: { id: existing.id },
    data: {
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.category === undefined ? {} : { category: input.category }),
      ...(input.durationMin === undefined ? {} : { durationMin: input.durationMin }),
      ...(input.priceMxn === undefined ? {} : { priceMxn: input.priceMxn }),
      ...(input.active === undefined ? {} : { active: input.active }),
      ...(input.description === undefined ? {} : { description: input.description }),
    },
  });

  res.json(serializeService(service));
});

servicesRouter.delete("/:id", requireAdmin, async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const existing = await prisma.service.findFirst({ where: { id, tenantId: tenant.id } });
  if (!existing) {
    throw new NotFoundError("No encontramos ese servicio.");
  }

  await prisma.service.update({ where: { id: existing.id }, data: { active: false } });
  res.status(204).send();
});
