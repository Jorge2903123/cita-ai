import { Router } from "express";
import { z } from "zod";
import { NotFoundError } from "../lib/errors";
import { parsePaymentMethod, parsePaymentStatus } from "../lib/mappers";
import { prisma } from "../lib/prisma";
import { serializePayment } from "../lib/serializers";
import { dateOnlyToUtc, tenantDayRange, todayInZone } from "../lib/time";
import { parseBody, parseQuery, uuidSchema } from "../lib/validation";
import { requireAdmin, requireAuth, requireTenant } from "../middleware/auth";

export const paymentsRouter = Router();

paymentsRouter.use(requireAuth);
paymentsRouter.use(requireAdmin);

const createSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  concept: z.string().trim().min(2, "Escribe el concepto del cobro.").max(200),
  customerName: z.string().trim().min(2, "Escribe el nombre del cliente.").max(160),
  customerId: uuidSchema.optional(),
  appointmentId: uuidSchema.optional(),
  method: z.enum(["cash", "card", "transfer"]),
  status: z.enum(["paid", "pending", "cancelled"]).optional(),
  amountMxn: z.coerce.number().positive("El monto debe ser mayor a cero.").max(1_000_000),
});

const listQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(["paid", "pending", "cancelled"]).optional(),
  method: z.enum(["cash", "card", "transfer"]).optional(),
});

const summaryQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

paymentsRouter.get("/", async (req, res) => {
  const tenant = requireTenant(req);
  const query = parseQuery(listQuerySchema, req.query);

  const where: Record<string, unknown> = { tenantId: tenant.id };

  if (query.date) {
    where["date"] = dateOnlyToUtc(query.date);
  } else if (query.from || query.to) {
    const range: { gte?: Date; lte?: Date } = {};
    if (query.from) range.gte = dateOnlyToUtc(query.from);
    if (query.to) range.lte = dateOnlyToUtc(query.to);
    where["date"] = range;
  }

  if (query.status) where["status"] = parsePaymentStatus(query.status);
  if (query.method) where["method"] = parsePaymentMethod(query.method);

  const payments = await prisma.payment.findMany({
    where,
    orderBy: [{ date: "desc" }, { createdAt: "asc" }],
  });

  res.json(payments.map(serializePayment));
});

paymentsRouter.get("/summary", async (req, res) => {
  const tenant = requireTenant(req);
  const query = parseQuery(summaryQuerySchema, req.query);
  const date = query.date ?? todayInZone(tenant.timezone);

  const payments = await prisma.payment.findMany({
    where: { tenantId: tenant.id, date: dateOnlyToUtc(date) },
  });

  const totalPaid = payments
    .filter((payment) => payment.status === "PAID")
    .reduce((sum, payment) => sum + Number(payment.amountMxn.toString()), 0);
  const totalPending = payments
    .filter((payment) => payment.status === "PENDING")
    .reduce((sum, payment) => sum + Number(payment.amountMxn.toString()), 0);
  const totalCancelled = payments
    .filter((payment) => payment.status === "CANCELLED")
    .reduce((sum, payment) => sum + Number(payment.amountMxn.toString()), 0);

  res.json({
    date,
    totalPaidMxn: Number(totalPaid.toFixed(2)),
    totalPendingMxn: Number(totalPending.toFixed(2)),
    totalCancelledMxn: Number(totalCancelled.toFixed(2)),
    count: payments.length,
  });
});

paymentsRouter.get("/methods", async (req, res) => {
  const tenant = requireTenant(req);
  const query = parseQuery(summaryQuerySchema, req.query);
  const date = query.date ?? todayInZone(tenant.timezone);

  const payments = await prisma.payment.findMany({
    where: { tenantId: tenant.id, date: dateOnlyToUtc(date), status: "PAID" },
  });

  const byMethod = { cash: 0, card: 0, transfer: 0 };
  for (const payment of payments) {
    const key = payment.method.toLowerCase() as keyof typeof byMethod;
    byMethod[key] += Number(payment.amountMxn.toString());
  }

  res.json({
    date,
    cashMxn: Number(byMethod.cash.toFixed(2)),
    cardMxn: Number(byMethod.card.toFixed(2)),
    transferMxn: Number(byMethod.transfer.toFixed(2)),
    totalMxn: Number((byMethod.cash + byMethod.card + byMethod.transfer).toFixed(2)),
  });
});

paymentsRouter.post("/", async (req, res) => {
  const tenant = requireTenant(req);
  const input = parseBody(createSchema, req.body);
  const date = input.date ?? todayInZone(tenant.timezone);

  if (input.customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: input.customerId, tenantId: tenant.id },
      select: { id: true },
    });
    if (!customer) {
      throw new NotFoundError("No encontramos ese cliente en este negocio.");
    }
  }

  if (input.appointmentId) {
    const appointment = await prisma.appointment.findFirst({
      where: { id: input.appointmentId, tenantId: tenant.id },
      select: { id: true },
    });
    if (!appointment) {
      throw new NotFoundError("No encontramos esa cita en este negocio.");
    }
  }

  const payment = await prisma.payment.create({
    data: {
      tenantId: tenant.id,
      customerId: input.customerId ?? null,
      appointmentId: input.appointmentId ?? null,
      customerName: input.customerName,
      concept: input.concept,
      method: parsePaymentMethod(input.method),
      status: parsePaymentStatus(input.status ?? "paid"),
      amountMxn: input.amountMxn,
      date: dateOnlyToUtc(date),
    },
  });

  res.status(201).json(serializePayment(payment));
});

paymentsRouter.patch("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);
  const input = parseBody(
    z.object({
      concept: z.string().trim().min(2).max(200).optional(),
      customerName: z.string().trim().min(2).max(160).optional(),
      method: z.enum(["cash", "card", "transfer"]).optional(),
      status: z.enum(["paid", "pending", "cancelled"]).optional(),
      amountMxn: z.coerce.number().positive().max(1_000_000).optional(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    }),
    req.body,
  );

  const existing = await prisma.payment.findFirst({ where: { id, tenantId: tenant.id } });
  if (!existing) {
    throw new NotFoundError("No encontramos ese cobro.");
  }

  const payment = await prisma.payment.update({
    where: { id: existing.id },
    data: {
      ...(input.concept === undefined ? {} : { concept: input.concept }),
      ...(input.customerName === undefined ? {} : { customerName: input.customerName }),
      ...(input.method === undefined ? {} : { method: parsePaymentMethod(input.method) }),
      ...(input.status === undefined ? {} : { status: parsePaymentStatus(input.status) }),
      ...(input.amountMxn === undefined ? {} : { amountMxn: input.amountMxn }),
      ...(input.date === undefined ? {} : { date: dateOnlyToUtc(input.date) }),
    },
  });

  res.json(serializePayment(payment));
});

paymentsRouter.delete("/:id", async (req, res) => {
  const tenant = requireTenant(req);
  const id = String(req.params["id"]);

  const existing = await prisma.payment.findFirst({ where: { id, tenantId: tenant.id } });
  if (!existing) {
    throw new NotFoundError("No encontramos ese cobro.");
  }

  await prisma.payment.update({
    where: { id: existing.id },
    data: { status: "CANCELLED" },
  });

  res.status(204).send();
});
