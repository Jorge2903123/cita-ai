import type { AppointmentStatus, Prisma, PrismaClient } from "../../generated/prisma/client";
import { AppointmentStatus as Status } from "../../generated/prisma/client";
import { ConflictError, NotFoundError } from "./errors";
import { normalizePhone } from "./phone";
import { prisma } from "./prisma";

export const ACTIVE_APPOINTMENT_STATUSES: AppointmentStatus[] = [
  Status.PENDING,
  Status.CONFIRMED,
  Status.IN_PROGRESS,
];

const ALLOWED_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  PENDING: [Status.CONFIRMED, Status.CANCELLED, Status.NO_SHOW],
  CONFIRMED: [Status.IN_PROGRESS, Status.COMPLETED, Status.CANCELLED, Status.NO_SHOW],
  IN_PROGRESS: [Status.COMPLETED, Status.CANCELLED, Status.NO_SHOW],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export async function assertNoOverlap(params: {
  tenantId: string;
  staffId: string;
  startsAt: Date;
  endsAt: Date;
  excludeAppointmentId?: string;
  client?: PrismaClient | Prisma.TransactionClient;
}): Promise<void> {
  const client = params.client ?? prisma;
  const conflict = await client.appointment.findFirst({
    where: {
      tenantId: params.tenantId,
      staffId: params.staffId,
      status: { in: ACTIVE_APPOINTMENT_STATUSES },
      startsAt: { lt: params.endsAt },
      endsAt: { gt: params.startsAt },
      ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
    },
    select: { id: true },
  });

  if (conflict) {
    throw new ConflictError(
      "Ese horario ya está ocupado para el profesional seleccionado. Elige otra hora.",
      "APPOINTMENT_OVERLAP",
    );
  }
}

export function assertTransition(from: AppointmentStatus, to: AppointmentStatus): void {
  if (from === to) return;
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new ConflictError(
      `No se puede cambiar una cita de "${from.toLowerCase()}" a "${to.toLowerCase()}".`,
      "INVALID_STATUS_TRANSITION",
    );
  }
}

export interface CustomerInput {
  customerId?: string | undefined;
  customerName?: string | undefined;
  customerPhone?: string | undefined;
  whatsappOptIn?: boolean | undefined;
}

export async function resolveCustomerId(
  tx: Prisma.TransactionClient,
  tenantId: string,
  input: CustomerInput,
): Promise<string> {
  if (input.customerId) {
    const existing = await tx.customer.findFirst({
      where: { id: input.customerId, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundError("No encontramos ese cliente en este negocio.");
    }
    return existing.id;
  }

  if (!input.customerName || !input.customerPhone) {
    throw new NotFoundError(
      "Selecciona un cliente o escribe nombre y teléfono para crear uno nuevo.",
    );
  }

  const phone = normalizePhone(input.customerPhone);
  const customer = await tx.customer.upsert({
    where: { tenantId_phone: { tenantId, phone } },
    create: {
      tenantId,
      name: input.customerName,
      phone,
      whatsappOptIn: input.whatsappOptIn ?? false,
    },
    update: {
      name: input.customerName,
      ...(input.whatsappOptIn === undefined ? {} : { whatsappOptIn: input.whatsappOptIn }),
    },
    select: { id: true },
  });

  return customer.id;
}
