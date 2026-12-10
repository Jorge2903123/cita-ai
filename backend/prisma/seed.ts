import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import type { BusinessType, Prisma } from "../generated/prisma/client";
import { PrismaClient } from "../generated/prisma/client";
import { addMinutes, parseTenantDateTime, todayInZone } from "../src/lib/time";
import { buildSchemaConfig, TENANT_DEFAULTS } from "../src/lib/tenantDefaults";
import { addDays, generateOpaqueToken, hashToken } from "../src/lib/tokens";

const connectionString = process.env["DATABASE_URL"];

if (!connectionString) {
  throw new Error("Falta DATABASE_URL para ejecutar el seed.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

type SeedAppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";

interface SeedAppointment {
  customer: string;
  service: string;
  staff: string;
  start: string;
  status: SeedAppointmentStatus;
  note?: string;
}

interface SeedPayment {
  concept: string;
  customer: string;
  method: "CASH" | "CARD" | "TRANSFER";
  status: "PAID" | "PENDING" | "CANCELLED";
  amountMxn: number;
  daysAgo: number;
}

interface TenantSeed {
  slug: string;
  name: string;
  businessType: BusinessType;
  staff: Array<{ name: string; roleLabel: string; activeDays: number[]; start: string; end: string; status: "AVAILABLE" | "BREAK" | "OFF" }>;
  customers: Array<{ name: string; phone: string; email?: string; notes?: string; lastVisitDaysAgo?: number; metadata: Record<string, string> }>;
  appointments: SeedAppointment[];
  payments: SeedPayment[];
}

const TENANTS: TenantSeed[] = [
  {
    slug: "barberia-elite",
    name: "Barbería Elite",
    businessType: "BARBERSHOP",
    staff: [
      { name: "Marco Díaz", roleLabel: "Barbero", activeDays: [1, 2, 3, 4, 5, 6], start: "09:00", end: "18:00", status: "AVAILABLE" },
      { name: "Iván López", roleLabel: "Barbero", activeDays: [1, 2, 3, 4, 5], start: "10:00", end: "19:00", status: "BREAK" },
    ],
    customers: [
      { name: "Luis Herrera", phone: "+525510203344", email: "luis.herrera@mail.com", notes: "Prefiere citas matutinas", lastVisitDaysAgo: 0, metadata: { style: "Fade medio", preferred_barber: "Marco Díaz", allergies: "Ninguna" } },
      { name: "Jorge Ramírez", phone: "+525588341122", email: "jorge.r@mail.com", lastVisitDaysAgo: 0, metadata: { style: "Clásico lateral", preferred_barber: "Marco Díaz", allergies: "Piel sensible" } },
      { name: "Pedro Sánchez", phone: "+525577129088", notes: "Le gusta afeitado con toalla caliente", lastVisitDaysAgo: 8, metadata: { style: "Barba completa", preferred_barber: "Iván López", allergies: "Alergia a mentol" } },
      { name: "Andrés Morales", phone: "+525544012277", email: "andres.m@mail.com", lastVisitDaysAgo: 16, metadata: { style: "Corte escolar", preferred_barber: "Iván López", allergies: "Ninguna" } },
      { name: "Miguel Torres", phone: "+525599815566", notes: "Cliente frecuente", lastVisitDaysAgo: 2, metadata: { style: "Fade alto + barba", preferred_barber: "Marco Díaz", allergies: "Ninguna" } },
      { name: "Diego Vega", phone: "+525533447788", lastVisitDaysAgo: 10, metadata: { style: "Clásico", preferred_barber: "Iván López", allergies: "Ninguna" } },
    ],
    appointments: [
      { customer: "Luis Herrera", service: "Corte clásico", staff: "Marco Díaz", start: "09:00", status: "COMPLETED", note: "Fade medio" },
      { customer: "Jorge Ramírez", service: "Corte + barba", staff: "Marco Díaz", start: "10:00", status: "CONFIRMED" },
      { customer: "Pedro Sánchez", service: "Afeitado tradicional", staff: "Iván López", start: "11:00", status: "PENDING" },
      { customer: "Andrés Morales", service: "Corte clásico", staff: "Iván López", start: "12:30", status: "PENDING" },
      { customer: "Miguel Torres", service: "Corte + barba", staff: "Marco Díaz", start: "16:00", status: "CONFIRMED" },
      { customer: "Diego Vega", service: "Arreglo de barba", staff: "Iván López", start: "17:00", status: "CANCELLED", note: "Cliente canceló por teléfono" },
    ],
    payments: [
      { concept: "Corte clásico", customer: "Luis Herrera", method: "CASH", status: "PAID", amountMxn: 180, daysAgo: 0 },
      { concept: "Corte + barba", customer: "Jorge Ramírez", method: "CARD", status: "PAID", amountMxn: 280, daysAgo: 0 },
      { concept: "Afeitado tradicional", customer: "Pedro Sánchez", method: "CASH", status: "PENDING", amountMxn: 150, daysAgo: 0 },
      { concept: "Corte + barba", customer: "Miguel Torres", method: "TRANSFER", status: "PENDING", amountMxn: 280, daysAgo: 0 },
      { concept: "Arreglo de barba", customer: "Diego Vega", method: "CASH", status: "CANCELLED", amountMxn: 120, daysAgo: 1 },
      { concept: "Corte clásico", customer: "Andrés Morales", method: "CARD", status: "PAID", amountMxn: 180, daysAgo: 1 },
    ],
  },
  {
    slug: "veterinaria-petcare",
    name: "Veterinaria PetCare",
    businessType: "VETERINARY",
    staff: [
      { name: "Dra. Sofía Ruiz", roleLabel: "Veterinario", activeDays: [1, 2, 3, 4, 5], start: "09:00", end: "17:00", status: "AVAILABLE" },
      { name: "Dr. Pablo Ortega", roleLabel: "Veterinario", activeDays: [1, 2, 3, 4, 5, 6], start: "10:00", end: "18:00", status: "AVAILABLE" },
      { name: "Dra. Valeria Peña", roleLabel: "Veterinario", activeDays: [2, 3, 4, 5, 6], start: "11:00", end: "19:00", status: "OFF" },
    ],
    customers: [
      { name: "María López", phone: "+525522348899", email: "maria.lopez@mail.com", notes: "Traer cartilla", lastVisitDaysAgo: 0, metadata: { pet_name: "Luna", species_breed: "Perro / Labrador", weight_vaccines: "24 kg / al día" } },
      { name: "Carlos Méndez", phone: "+525566103345", email: "carlos.m@mail.com", notes: "Nervioso en consulta", lastVisitDaysAgo: 0, metadata: { pet_name: "Rocky", species_breed: "Perro / Bulldog", weight_vaccines: "12 kg / refuerzo pendiente" } },
      { name: "Ana Torres", phone: "+525590901212", notes: "Post-operatorio", lastVisitDaysAgo: 2, metadata: { pet_name: "Michi", species_breed: "Gato / Siamés", weight_vaccines: "4.2 kg / al día" } },
      { name: "Fernanda Gil", phone: "+525578334501", email: "fer.gil@mail.com", lastVisitDaysAgo: 7, metadata: { pet_name: "Bruno", species_breed: "Perro / Schnauzer", weight_vaccines: "8 kg / al día" } },
      { name: "Ricardo Salas", phone: "+525512887744", notes: "Dieta especial", lastVisitDaysAgo: 20, metadata: { pet_name: "Coco", species_breed: "Perro / Poodle", weight_vaccines: "6 kg / desparasitación pendiente" } },
      { name: "Laura Díaz", phone: "+525566778899", lastVisitDaysAgo: 30, metadata: { pet_name: "Nala", species_breed: "Gato / Común europeo", weight_vaccines: "3.5 kg / al día" } },
    ],
    appointments: [
      { customer: "María López", service: "Consulta general", staff: "Dra. Sofía Ruiz", start: "09:00", status: "COMPLETED" },
      { customer: "Carlos Méndez", service: "Vacunación", staff: "Dr. Pablo Ortega", start: "10:00", status: "CONFIRMED" },
      { customer: "Ana Torres", service: "Consulta general", staff: "Dra. Sofía Ruiz", start: "11:30", status: "PENDING", note: "Revisar puntos" },
      { customer: "Fernanda Gil", service: "Baño y estética", staff: "Dra. Valeria Peña", start: "13:00", status: "CONFIRMED" },
      { customer: "Ricardo Salas", service: "Consulta general", staff: "Dr. Pablo Ortega", start: "16:30", status: "PENDING" },
      { customer: "Laura Díaz", service: "Vacunación", staff: "Dra. Sofía Ruiz", start: "17:30", status: "CANCELLED" },
    ],
    payments: [
      { concept: "Consulta general (Luna)", customer: "María López", method: "CARD", status: "PAID", amountMxn: 450, daysAgo: 0 },
      { concept: "Vacunación (Rocky)", customer: "Carlos Méndez", method: "CASH", status: "PAID", amountMxn: 380, daysAgo: 0 },
      { concept: "Baño y estética (Bruno)", customer: "Fernanda Gil", method: "TRANSFER", status: "PENDING", amountMxn: 320, daysAgo: 0 },
      { concept: "Consulta general (Coco)", customer: "Ricardo Salas", method: "CASH", status: "PENDING", amountMxn: 450, daysAgo: 0 },
      { concept: "Desparasitación (Michi)", customer: "Ana Torres", method: "CARD", status: "PAID", amountMxn: 280, daysAgo: 1 },
      { concept: "Consulta general (Nala)", customer: "Laura Díaz", method: "CASH", status: "CANCELLED", amountMxn: 450, daysAgo: 2 },
    ],
  },
  {
    slug: "taller-mecanico",
    name: "Taller MotorLab",
    businessType: "AUTO_REPAIR",
    staff: [
      { name: "Luis Andrade", roleLabel: "Mecánico", activeDays: [1, 2, 3, 4, 5, 6], start: "08:00", end: "17:00", status: "AVAILABLE" },
      { name: "Ernesto Cruz", roleLabel: "Mecánico", activeDays: [1, 2, 3, 4, 5], start: "09:00", end: "18:00", status: "AVAILABLE" },
    ],
    customers: [
      { name: "Roberto Jiménez", phone: "+525534017788", email: "roberto.j@mail.com", notes: "Prefiere refacciones originales", lastVisitDaysAgo: 0, metadata: { vehicle_model: "VW Jetta 2019", plate: "PQR-234-A", mileage: "78,500 km" } },
      { name: "Patricia Nava", phone: "+525566721109", notes: "Falla intermitente en luces", lastVisitDaysAgo: 0, metadata: { vehicle_model: "Nissan Versa 2021", plate: "TUV-908-B", mileage: "42,100 km" } },
      { name: "Héctor Molina", phone: "+525589112200", email: "hector.m@mail.com", lastVisitDaysAgo: 8, metadata: { vehicle_model: "Toyota Corolla 2018", plate: "JKL-556-C", mileage: "96,300 km" } },
      { name: "Sandra Ríos", phone: "+525522098876", notes: "Revisar ruido en frenos", lastVisitDaysAgo: 20, metadata: { vehicle_model: "Mazda 3 2020", plate: "MNO-771-D", mileage: "61,200 km" } },
      { name: "Daniel Ortiz", phone: "+525555803344", email: "daniel.ortiz@mail.com", lastVisitDaysAgo: 4, metadata: { vehicle_model: "Honda Civic 2022", plate: "ABC-102-E", mileage: "28,900 km" } },
    ],
    appointments: [
      { customer: "Roberto Jiménez", service: "Cambio de aceite", staff: "Luis Andrade", start: "08:30", status: "COMPLETED", note: "Jetta 2019" },
      { customer: "Patricia Nava", service: "Diagnóstico eléctrico", staff: "Ernesto Cruz", start: "10:00", status: "CONFIRMED" },
      { customer: "Héctor Molina", service: "Alineación y balanceo", staff: "Luis Andrade", start: "12:00", status: "PENDING" },
      { customer: "Sandra Ríos", service: "Servicio de frenos", staff: "Ernesto Cruz", start: "15:00", status: "PENDING" },
      { customer: "Daniel Ortiz", service: "Cambio de aceite", staff: "Luis Andrade", start: "17:00", status: "CANCELLED" },
    ],
    payments: [
      { concept: "Cambio de aceite - Jetta 2019", customer: "Roberto Jiménez", method: "CARD", status: "PAID", amountMxn: 850, daysAgo: 0 },
      { concept: "Diagnóstico eléctrico - Versa 2021", customer: "Patricia Nava", method: "TRANSFER", status: "PENDING", amountMxn: 600, daysAgo: 0 },
      { concept: "Alineación y balanceo - Corolla 2018", customer: "Héctor Molina", method: "CASH", status: "PENDING", amountMxn: 650, daysAgo: 0 },
      { concept: "Servicio de frenos - Mazda 3 2020", customer: "Sandra Ríos", method: "CARD", status: "PAID", amountMxn: 1400, daysAgo: 1 },
      { concept: "Cambio de aceite - Civic 2022", customer: "Daniel Ortiz", method: "CASH", status: "PAID", amountMxn: 850, daysAgo: 2 },
    ],
  },
];

function dateDaysAgo(date: string, daysAgo: number): Date {
  const base = new Date(`${date}T00:00:00.000Z`);
  return new Date(base.getTime() - daysAgo * 24 * 60 * 60 * 1000);
}

async function main() {
  const adminPasswordHash = await bcrypt.hash("Admin1234!", 10);
  const staffPasswordHash = await bcrypt.hash("Staff1234!", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@citaai.com" },
    create: { email: "admin@citaai.com", name: "Ana Martínez", passwordHash: adminPasswordHash },
    update: { passwordHash: adminPasswordHash },
  });

  const staffUser = await prisma.user.upsert({
    where: { email: "staff@citaai.com" },
    create: { email: "staff@citaai.com", name: "Carlos Rivera", passwordHash: staffPasswordHash },
    update: { passwordHash: staffPasswordHash },
  });

  const demoLinks: string[] = [];
  const frontendUrl = (process.env["FRONTEND_URL"] ?? "http://localhost:5173").replace(/\/$/, "");

  for (const seed of TENANTS) {
    const defaults = TENANT_DEFAULTS[seed.businessType];
    const timezone = process.env["APP_TIMEZONE"] ?? "America/Mexico_City";
    const today = todayInZone(timezone);

    const tenant = await prisma.tenant.upsert({
      where: { slug: seed.slug },
      create: {
        slug: seed.slug,
        name: seed.name,
        businessType: seed.businessType,
        timezone,
        schemaConfig: buildSchemaConfig(defaults) as unknown as Prisma.InputJsonValue,
        themeConfig: defaults.theme as unknown as Prisma.InputJsonValue,
      },
      update: {
        name: seed.name,
        businessType: seed.businessType,
        timezone,
        schemaConfig: buildSchemaConfig(defaults) as unknown as Prisma.InputJsonValue,
        themeConfig: defaults.theme as unknown as Prisma.InputJsonValue,
      },
    });

    await prisma.membership.upsert({
      where: { userId_tenantId: { userId: admin.id, tenantId: tenant.id } },
      create: { userId: admin.id, tenantId: tenant.id, role: "ADMIN" },
      update: { role: "ADMIN" },
    });

    let firstStaffId: string | null = null;

    for (const [index, staffSeed] of seed.staff.entries()) {
      const existing = await prisma.staff.findFirst({
        where: { tenantId: tenant.id, name: staffSeed.name },
      });

      const staff = existing
        ? await prisma.staff.update({
            where: { id: existing.id },
            data: {
              roleLabel: staffSeed.roleLabel,
              activeDays: staffSeed.activeDays,
              startTime: staffSeed.start,
              endTime: staffSeed.end,
              availabilityStatus: staffSeed.status,
              active: true,
              ...(index === 0 ? { userId: staffUser.id } : {}),
            },
          })
        : await prisma.staff.create({
            data: {
              tenantId: tenant.id,
              name: staffSeed.name,
              roleLabel: staffSeed.roleLabel,
              activeDays: staffSeed.activeDays,
              startTime: staffSeed.start,
              endTime: staffSeed.end,
              availabilityStatus: staffSeed.status,
              active: true,
              ...(index === 0 ? { userId: staffUser.id } : {}),
            },
          });

      if (!firstStaffId) firstStaffId = staff.id;
    }

    await prisma.membership.upsert({
      where: { userId_tenantId: { userId: staffUser.id, tenantId: tenant.id } },
      create: { userId: staffUser.id, tenantId: tenant.id, role: "STAFF" },
      update: { role: "STAFF" },
    });

    for (const service of defaults.services) {
      const existing = await prisma.service.findFirst({
        where: { tenantId: tenant.id, name: service.name },
      });

      if (existing) {
        await prisma.service.update({
          where: { id: existing.id },
          data: {
            category: service.category,
            durationMin: service.durationMin,
            priceMxn: service.priceMxn,
            active: service.active,
            description: service.description,
          },
        });
      } else {
        await prisma.service.create({
          data: {
            tenantId: tenant.id,
            name: service.name,
            category: service.category,
            durationMin: service.durationMin,
            priceMxn: service.priceMxn,
            active: service.active,
            description: service.description,
          },
        });
      }
    }

    for (const customer of seed.customers) {
      await prisma.customer.upsert({
        where: { tenantId_phone: { tenantId: tenant.id, phone: customer.phone } },
        create: {
          tenantId: tenant.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email ?? null,
          notes: customer.notes ?? null,
          metadata: customer.metadata,
          whatsappOptIn: true,
          lastVisit:
            customer.lastVisitDaysAgo === undefined
              ? null
              : dateDaysAgo(today, customer.lastVisitDaysAgo),
        },
        update: {
          name: customer.name,
          email: customer.email ?? null,
          notes: customer.notes ?? null,
          metadata: customer.metadata,
          whatsappOptIn: true,
        },
      });
    }

    const existingAppointments = await prisma.appointment.count({ where: { tenantId: tenant.id } });

    if (existingAppointments === 0) {
      for (const appointmentSeed of seed.appointments) {
        const customer = await prisma.customer.findFirst({
          where: { tenantId: tenant.id, name: appointmentSeed.customer },
        });
        const service = await prisma.service.findFirst({
          where: { tenantId: tenant.id, name: appointmentSeed.service },
        });
        const staff = await prisma.staff.findFirst({
          where: { tenantId: tenant.id, name: appointmentSeed.staff },
        });

        if (!customer || !service || !staff) {
          throw new Error(
            `No se pudo sembrar la cita de ${seed.slug}: ${appointmentSeed.customer}/${appointmentSeed.service}/${appointmentSeed.staff}`,
          );
        }

        const startsAt = parseTenantDateTime(today, appointmentSeed.start, timezone);
        const endsAt = addMinutes(startsAt, service.durationMin);

        const created = await prisma.appointment.create({
          data: {
            tenantId: tenant.id,
            customerId: customer.id,
            serviceId: service.id,
            staffId: staff.id,
            startsAt,
            endsAt,
            status: appointmentSeed.status,
            note: appointmentSeed.note ?? null,
          },
        });

        if (appointmentSeed.status === "PENDING" && demoLinks.length < 3) {
          const token = generateOpaqueToken();
          await prisma.appointmentToken.create({
            data: {
              tenantId: tenant.id,
              appointmentId: created.id,
              tokenHash: hashToken(token),
              purpose: "CONFIRM",
              expiresAt: addDays(30),
            },
          });
          demoLinks.push(
            `${seed.slug}: ${frontendUrl}/t/${seed.slug}/confirm/${token}`,
          );
        }
      }
    }

    const existingPayments = await prisma.payment.count({ where: { tenantId: tenant.id } });

    if (existingPayments === 0) {
      for (const payment of seed.payments) {
        const customer = await prisma.customer.findFirst({
          where: { tenantId: tenant.id, name: payment.customer },
        });

        await prisma.payment.create({
          data: {
            tenantId: tenant.id,
            customerId: customer?.id ?? null,
            customerName: payment.customer,
            concept: payment.concept,
            method: payment.method,
            status: payment.status,
            amountMxn: payment.amountMxn,
            date: dateDaysAgo(today, payment.daysAgo),
          },
        });
      }
    }

    if (firstStaffId) {
      const existingToken = await prisma.staffAccessToken.findFirst({
        where: { tenantId: tenant.id, staffId: firstStaffId, revokedAt: null },
      });

      if (!existingToken) {
        const token = generateOpaqueToken();
        await prisma.staffAccessToken.create({
          data: {
            tenantId: tenant.id,
            staffId: firstStaffId,
            tokenHash: hashToken(token),
            expiresAt: addDays(30),
          },
        });
        demoLinks.push(
          `${seed.slug} staff QR: ${frontendUrl}/t/${seed.slug}/staff-availability?token=${token}`,
        );
      }
    }
  }

  console.log("Seed completado.");
  console.log("Admin: admin@citaai.com / Admin1234! (admin en los 3 negocios)");
  console.log("Staff: staff@citaai.com / Staff1234! (staff en los 3 negocios)");
  console.log("\nEnlaces de demo generados en esta corrida:");
  for (const link of demoLinks) {
    console.log(`- ${link}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
