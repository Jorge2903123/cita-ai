import { Router } from "express";
import { z } from "zod";
import { NotFoundError } from "../lib/errors";
import { normalizePhone } from "../lib/phone";
import { prisma } from "../lib/prisma";
import { serializeCustomer } from "../lib/serializers";
import { dateOnlyToUtc } from "../lib/time";
import { parseBody, parseQuery, uuidSchema } from "../lib/validation";
import { requireAdmin, requireAuth, requireTenant } from "../middleware/auth";

export const customersRouter = Router();

customersRouter.use(requireAuth);

const metadataSchema = z.record(
  z.string().max(60),
  z.union([z.string().max(500), z.number()]),
);

const createSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre completo.").max(160),
  phone: z.string().trim().min(7, "Escribe un teléfono.").max(32),
  email: z.string().trim().email("El correo no es válido.").max(255).optional(),
  notes: z.string().max(2000).optional(),
  metadata: metadataSchema.optional(),
  whatsappOptIn: z.boolean().optional(),
  lastVisit: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  phone: z.string().trim().min(7).max(32).optional(),
  email: z.string().trim().email("El correo no es válido.").max(255).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  metadata: metadataSchema.optional(),
  whatsappOptIn: z.boolean().optional(),
  lastVisit: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

function normalizeMetadata(
  value: Record<string, string | number> | undefined,
): Record<string, string> | undefined {
  if (!value) return undefined;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, String(entry)]),
  );
}

customersRouter.get("/", async (req, res) => {
  const tenant = requireTenant(req);
  const query = parseQuery(listQuerySchema, req.query);

  const customers = await prisma.customer.findMany({
    where: {
      tenantId: tenant.id,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { phone: { contains: query.search } },
              { email: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ lastVisit: "desc" }, { name: "asc" }],
    take: query.limit ?? 200,
  });

  res.json(customers.map(serializeCustomer));
});

customersRouter.get("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const customer = await prisma.customer.findFirst({
    where: { id: String(req.params["id"]), tenantId: tenant.id },
  });

  if (!customer) {
    throw new NotFoundError("No encontramos ese cliente.");
  }

  res.json(serializeCustomer(customer));
});

customersRouter.post("/", async (req, res) => {
  const tenant = requireTenant(req);
  const input = parseBody(createSchema, req.body);

  const customer = await prisma.customer.create({
    data: {
      tenantId: tenant.id,
      name: input.name,
      phone: normalizePhone(input.phone),
      email: input.email ?? null,
      notes: input.notes ?? null,
      metadata: normalizeMetadata(input.metadata) ?? {},
      whatsappOptIn: input.whatsappOptIn ?? false,
      ...(input.lastVisit ? { lastVisit: dateOnlyToUtc(input.lastVisit) } : {}),
    },
  });

  res.status(201).json(serializeCustomer(customer));
});

customersRouter.patch("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);
  const input = parseBody(updateSchema, req.body);

  const existing = await prisma.customer.findFirst({ where: { id, tenantId: tenant.id } });
  if (!existing) {
    throw new NotFoundError("No encontramos ese cliente.");
  }

  const customer = await prisma.customer.update({
    where: { id: existing.id },
    data: {
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.phone === undefined ? {} : { phone: normalizePhone(input.phone) }),
      ...(input.email === undefined ? {} : { email: input.email }),
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(input.metadata === undefined
        ? {}
        : { metadata: normalizeMetadata(input.metadata) ?? {} }),
      ...(input.whatsappOptIn === undefined ? {} : { whatsappOptIn: input.whatsappOptIn }),
      ...(input.lastVisit === undefined
        ? {}
        : { lastVisit: input.lastVisit ? dateOnlyToUtc(input.lastVisit) : null }),
    },
  });

  res.json(serializeCustomer(customer));
});

customersRouter.delete("/:id", requireAdmin, async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const existing = await prisma.customer.findFirst({ where: { id, tenantId: tenant.id } });
  if (!existing) {
    throw new NotFoundError("No encontramos ese cliente.");
  }

  await prisma.customer.delete({ where: { id: existing.id } });
  res.status(204).send();
});
