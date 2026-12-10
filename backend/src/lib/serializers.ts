import type {
  Appointment,
  AppointmentStatus,
  BusinessType,
  Customer,
  Payment,
  Service,
  Staff,
  Tenant,
} from "../../generated/prisma/client";
import { formatDateOnly, formatTenantDate, formatTenantTime } from "./time";
import type { TenantSchemaConfig, TenantThemeConfig } from "./tenantDefaults";

const BUSINESS_TYPE_TO_API: Record<BusinessType, string> = {
  BARBERSHOP: "barbershop",
  VETERINARY: "veterinary",
  AUTO_REPAIR: "auto_repair",
  CLINIC: "clinic",
  BEAUTY_SALON: "beauty_salon",
  OTHER: "other",
};

const APPOINTMENT_STATUS_TO_API: Record<AppointmentStatus, string> = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  NO_SHOW: "no_show",
};

const PAYMENT_METHOD_TO_API = {
  CASH: "cash",
  CARD: "card",
  TRANSFER: "transfer",
} as const;

const PAYMENT_STATUS_TO_API = {
  PAID: "paid",
  PENDING: "pending",
  CANCELLED: "cancelled",
} as const;

const STAFF_STATUS_TO_API = {
  AVAILABLE: "available",
  BREAK: "break",
  OFF: "off",
} as const;

export function serializeTenant(tenant: Tenant) {
  const schema = (tenant.schemaConfig ?? {}) as unknown as TenantSchemaConfig;
  const theme = (tenant.themeConfig ?? {}) as unknown as TenantThemeConfig;

  return {
    tenant_id: tenant.slug,
    slug: tenant.slug,
    name: tenant.name,
    business_type: BUSINESS_TYPE_TO_API[tenant.businessType],
    logo_url: tenant.logoUrl ?? undefined,
    theme,
    modules: schema.modules ?? [],
    labels: schema.labels ?? {},
    role_permissions: schema.role_permissions ?? {},
    metadata_fields: schema.metadata_fields ?? [],
  };
}

export function appointmentStatusToApi(status: AppointmentStatus): string {
  return APPOINTMENT_STATUS_TO_API[status];
}

export function serializeAppointment(
  appointment: Appointment & { customer: Customer; service: Service; staff: Staff },
  timezone: string,
) {
  return {
    id: appointment.id,
    date: formatTenantDate(appointment.startsAt, timezone),
    start: formatTenantTime(appointment.startsAt, timezone),
    end: formatTenantTime(appointment.endsAt, timezone),
    customerName: appointment.customer.name,
    serviceName: appointment.service.name,
    professionalName: appointment.staff.name,
    status: appointmentStatusToApi(appointment.status),
    note: appointment.note ?? undefined,
    customerId: appointment.customerId,
    serviceId: appointment.serviceId,
    staffId: appointment.staffId,
    startsAt: appointment.startsAt.toISOString(),
    endsAt: appointment.endsAt.toISOString(),
    createdAt: appointment.createdAt.toISOString(),
    updatedAt: appointment.updatedAt.toISOString(),
  };
}

export function serializeCustomer(customer: Customer) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email ?? undefined,
    lastVisit: customer.lastVisit ? formatDateOnly(customer.lastVisit) : null,
    notes: customer.notes ?? undefined,
    metadata: (customer.metadata ?? {}) as Record<string, string>,
    whatsappOptIn: customer.whatsappOptIn,
    createdAt: customer.createdAt.toISOString(),
  };
}

export function serializeService(service: Service) {
  return {
    id: service.id,
    name: service.name,
    category: service.category,
    durationMin: service.durationMin,
    priceMxn: Number(service.priceMxn.toString()),
    active: service.active,
    description: service.description ?? undefined,
  };
}

export function serializePayment(payment: Payment) {
  return {
    id: payment.id,
    date: formatDateOnly(payment.date),
    concept: payment.concept,
    customerName: payment.customerName,
    method: PAYMENT_METHOD_TO_API[payment.method],
    status: PAYMENT_STATUS_TO_API[payment.status],
    amountMxn: Number(payment.amountMxn.toString()),
    customerId: payment.customerId ?? undefined,
    appointmentId: payment.appointmentId ?? undefined,
  };
}

export function serializeStaff(staff: Staff) {
  return {
    id: staff.id,
    name: staff.name,
    roleLabel: staff.roleLabel,
    phone: staff.phone ?? undefined,
    active: staff.active,
    activeDays: staff.activeDays,
    start: staff.startTime,
    end: staff.endTime,
    status: STAFF_STATUS_TO_API[staff.availabilityStatus],
  };
}
