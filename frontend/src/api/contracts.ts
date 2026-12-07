import type { Appointment, AppointmentStatus } from "@/modules/appointments/types";
import type {
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
} from "@/modules/billing/types";
import type { CustomerRecord } from "@/modules/customers/types";
import type { ServiceItem } from "@/modules/services/types";
import type {
  StaffAvailability,
  StaffAvailabilityStatus,
} from "@/modules/staff/types";
import type {
  AuthSession,
  AuthUser,
  BootstrapResponse,
  RawBootstrapResponse,
  TenantConfig,
  UserRole,
} from "@/types/tenant";

/* -------------------------------------------------------------------------- */
/*                               Envelopes base                               */
/* -------------------------------------------------------------------------- */

export interface ApiEnvelope<T> {
  data: T;
  message?: string;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface ApiErrorPayload {
  code?: string;
  message: string;
  details?: Record<string, string[]>;
}

/* -------------------------------------------------------------------------- */
/*                               1. Bootstrap                                 */
/* -------------------------------------------------------------------------- */

export interface BootstrapRequest {
  tenantSlug: string;
  token?: string | null;
}

export type { BootstrapResponse, RawBootstrapResponse, TenantConfig };

/* -------------------------------------------------------------------------- */
/*                           2. Auth y Membresías                             */
/* -------------------------------------------------------------------------- */

export interface LoginRequest {
  email: string;
  password: string;
}

export type LoginResponse = AuthSession;

export interface TenantMembership {
  tenant_id: string;
  tenant_slug: string;
  tenant_name: string;
  role: UserRole;
  is_default: boolean;
}

export interface SessionMeResponse {
  user: AuthUser;
  memberships: TenantMembership[];
}

export interface SwitchTenantRequest {
  tenant_id: string;
}

export type SwitchTenantResponse = AuthSession;

/* -------------------------------------------------------------------------- */
/*                              3. Citas (Agenda)                             */
/* -------------------------------------------------------------------------- */

export interface AppointmentDto {
  id: string;
  date: string;
  start: string;
  end: string;
  customer_name: string;
  service_name: string;
  professional_name: string;
  status: AppointmentStatus;
  note?: string;
}

export interface ListAppointmentsRequest {
  date?: string;
  from?: string;
  to?: string;
  status?: AppointmentStatus;
  professionalName?: string;
}

export interface ListAppointmentsResponse {
  items: Appointment[];
}

export interface CreateAppointmentRequest {
  date: string;
  start: string;
  end: string;
  customerName: string;
  serviceName: string;
  professionalName: string;
  status?: AppointmentStatus;
  note?: string;
}

export interface UpdateAppointmentRequest {
  date?: string;
  start?: string;
  end?: string;
  customerName?: string;
  serviceName?: string;
  professionalName?: string;
  status?: AppointmentStatus;
  note?: string;
}

export interface UpdateAppointmentStatusRequest {
  status: AppointmentStatus;
  note?: string;
}

export type AppointmentMutationResponse = Appointment;

/* -------------------------------------------------------------------------- */
/*                         4. Clientes / Pacientes / Vehículos                */
/* -------------------------------------------------------------------------- */

export interface CustomerDto {
  id: string;
  name: string;
  phone: string;
  email?: string;
  last_visit: string;
  notes?: string;
  metadata?: Record<string, string>;
}

export interface ListCustomersRequest {
  search?: string;
  page?: number;
  perPage?: number;
}

export interface ListCustomersResponse {
  items: CustomerRecord[];
}

export interface CreateCustomerRequest {
  name: string;
  phone: string;
  email?: string;
  lastVisit?: string;
  notes?: string;
  metadata: Record<string, string>;
}

export interface UpdateCustomerRequest {
  name?: string;
  phone?: string;
  email?: string;
  lastVisit?: string;
  notes?: string;
  metadata?: Record<string, string>;
}

export type CustomerMutationResponse = CustomerRecord;

/* -------------------------------------------------------------------------- */
/*                                5. Servicios                                */
/* -------------------------------------------------------------------------- */

export interface ServiceDto {
  id: string;
  name: string;
  category: string;
  duration_min: number;
  price_mxn: number;
  active: boolean;
  description?: string;
}

export interface ListServicesRequest {
  activeOnly?: boolean;
  category?: string;
  search?: string;
}

export interface ListServicesResponse {
  items: ServiceItem[];
}

export interface CreateServiceRequest {
  name: string;
  category: string;
  durationMin: number;
  priceMxn: number;
  active?: boolean;
  description?: string;
}

export interface UpdateServiceRequest {
  name?: string;
  category?: string;
  durationMin?: number;
  priceMxn?: number;
  active?: boolean;
  description?: string;
}

export interface ToggleServiceStatusRequest {
  active: boolean;
}

export type ServiceMutationResponse = ServiceItem;

/* -------------------------------------------------------------------------- */
/*                               6. Caja / Cobros                             */
/* -------------------------------------------------------------------------- */

export interface PaymentDto {
  id: string;
  date: string;
  concept: string;
  customer_name: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount_mxn: number;
}

export interface BillingSummaryDto {
  date: string;
  total_paid_mxn: number;
  paid_count: number;
  pending_count: number;
  by_method: Record<PaymentMethod, number>;
}

export interface ListPaymentsRequest {
  date?: string;
  method?: PaymentMethod;
  status?: PaymentStatus;
}

export interface ListPaymentsResponse {
  items: PaymentRecord[];
}

export interface CreatePaymentRequest {
  date: string;
  concept: string;
  customerName: string;
  method: PaymentMethod;
  status?: PaymentStatus;
  amountMxn: number;
}

export interface UpdatePaymentStatusRequest {
  status: PaymentStatus;
}

export type PaymentMutationResponse = PaymentRecord;

/* -------------------------------------------------------------------------- */
/*                        7. Disponibilidad Staff y QR                        */
/* -------------------------------------------------------------------------- */

export interface StaffAvailabilityDto {
  id: string;
  name: string;
  role_label: string;
  active_days: number[];
  start: string;
  end: string;
  status: StaffAvailabilityStatus;
}

export interface ListStaffAvailabilityRequest {
  status?: StaffAvailabilityStatus;
  dayOfWeek?: number;
}

export interface ListStaffAvailabilityResponse {
  items: StaffAvailability[];
}

export interface SaveStaffAvailabilityRequest {
  items: StaffAvailability[];
}

export interface PublicBookingQrDto {
  tenant_slug: string;
  tenant_name: string;
  booking_url: string;
  qr_svg_data_url?: string;
  expires_at?: string;
}

export interface PublicBookingQrResponse {
  tenantSlug: string;
  tenantName: string;
  bookingUrl: string;
  qrSvgDataUrl?: string;
  expiresAt?: string;
}

/* -------------------------------------------------------------------------- */
/*                    8. Confirmación por Enlace Público                      */
/* -------------------------------------------------------------------------- */

export interface PublicAppointmentConfirmationDto {
  token: string;
  tenant_slug: string;
  tenant_name: string;
  appointment_id: string;
  date: string;
  start: string;
  end: string;
  customer_name: string;
  service_name: string;
  professional_name: string;
  status: AppointmentStatus;
  can_confirm: boolean;
  can_cancel: boolean;
}

export interface PublicAppointmentConfirmation {
  token: string;
  tenantSlug: string;
  tenantName: string;
  appointmentId: string;
  date: string;
  start: string;
  end: string;
  customerName: string;
  serviceName: string;
  professionalName: string;
  status: AppointmentStatus;
  canConfirm: boolean;
  canCancel: boolean;
}

export interface GetPublicConfirmationRequest {
  token: string;
}

export interface ConfirmPublicAppointmentRequest {
  token: string;
  customerNote?: string;
}

export interface CancelPublicAppointmentRequest {
  token: string;
  reason?: string;
}

export type PublicConfirmationActionResponse = PublicAppointmentConfirmation;

/* -------------------------------------------------------------------------- */
/*                     Adaptadores DTO <-> Modelo Frontend                    */
/* -------------------------------------------------------------------------- */

export function adaptAppointmentDto(dto: AppointmentDto): Appointment {
  return {
    id: dto.id,
    date: dto.date,
    start: dto.start,
    end: dto.end,
    customerName: dto.customer_name,
    serviceName: dto.service_name,
    professionalName: dto.professional_name,
    status: dto.status,
    note: dto.note,
  };
}

export function adaptCustomerDto(dto: CustomerDto): CustomerRecord {
  return {
    id: dto.id,
    name: dto.name,
    phone: dto.phone,
    email: dto.email,
    lastVisit: dto.last_visit,
    notes: dto.notes,
    metadata: dto.metadata ?? {},
  };
}

export function adaptServiceDto(dto: ServiceDto): ServiceItem {
  return {
    id: dto.id,
    name: dto.name,
    category: dto.category,
    durationMin: dto.duration_min,
    priceMxn: dto.price_mxn,
    active: dto.active,
    description: dto.description,
  };
}

export function adaptPaymentDto(dto: PaymentDto): PaymentRecord {
  return {
    id: dto.id,
    date: dto.date,
    concept: dto.concept,
    customerName: dto.customer_name,
    method: dto.method,
    status: dto.status,
    amountMxn: dto.amount_mxn,
  };
}

export function adaptStaffAvailabilityDto(
  dto: StaffAvailabilityDto,
): StaffAvailability {
  return {
    id: dto.id,
    name: dto.name,
    roleLabel: dto.role_label,
    activeDays: dto.active_days,
    start: dto.start,
    end: dto.end,
    status: dto.status,
  };
}

export function adaptPublicBookingQrDto(
  dto: PublicBookingQrDto,
): PublicBookingQrResponse {
  return {
    tenantSlug: dto.tenant_slug,
    tenantName: dto.tenant_name,
    bookingUrl: dto.booking_url,
    qrSvgDataUrl: dto.qr_svg_data_url,
    expiresAt: dto.expires_at,
  };
}

export function adaptPublicConfirmationDto(
  dto: PublicAppointmentConfirmationDto,
): PublicAppointmentConfirmation {
  return {
    token: dto.token,
    tenantSlug: dto.tenant_slug,
    tenantName: dto.tenant_name,
    appointmentId: dto.appointment_id,
    date: dto.date,
    start: dto.start,
    end: dto.end,
    customerName: dto.customer_name,
    serviceName: dto.service_name,
    professionalName: dto.professional_name,
    status: dto.status,
    canConfirm: dto.can_confirm,
    canCancel: dto.can_cancel,
  };
}