import { APP_ENV } from "@/config/env";
import type { StaffAvailability } from "@/modules/staff/types";
import { httpGet, httpPut, runMockTransport } from "./client";
import {
  adaptPublicBookingQrDto,
  adaptStaffAvailabilityDto,
  type ListStaffAvailabilityRequest,
  type PublicBookingQrDto,
  type PublicBookingQrResponse,
  type StaffAvailabilityDto,
} from "./contracts";
import {
  getMockStaffAvailability,
  loadStaffAvailability as loadMockStaffAvailability,
  saveStaffAvailability as saveMockStaffAvailability,
} from "./mock/staffAvailability";

export async function listStaffAvailability(
  tenantId: string,
  filters: ListStaffAvailabilityRequest = {},
): Promise<StaffAvailability[]> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(100);
    const items = getMockStaffAvailability(tenantId);
    return items.filter((item) => {
      if (filters.status && item.status !== filters.status) {
        return false;
      }
      if (
        filters.dayOfWeek !== undefined &&
        !item.activeDays.includes(filters.dayOfWeek)
      ) {
        return false;
      }
      return true;
    });
  }

  const dtos = await httpGet<StaffAvailabilityDto[]>(
    `/tenants/${encodeURIComponent(tenantId)}/staff-availability`,
    {
      params: {
        status: filters.status,
        day_of_week: filters.dayOfWeek,
      },
    },
  );
  return dtos.map(adaptStaffAvailabilityDto);
}

export async function loadStaffAvailability(
  tenantId: string,
): Promise<StaffAvailability[]> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(80);
    return loadMockStaffAvailability(tenantId);
  }

  return listStaffAvailability(tenantId);
}

export async function saveStaffAvailability(
  tenantId: string,
  items: StaffAvailability[],
): Promise<void> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(80);
    saveMockStaffAvailability(tenantId, items);
    return;
  }

  await httpPut<void, { items: StaffAvailabilityDto[] }>(
    `/tenants/${encodeURIComponent(tenantId)}/staff-availability`,
    {
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        role_label: item.roleLabel,
        active_days: item.activeDays,
        start: item.start,
        end: item.end,
        status: item.status,
      })),
    },
  );
}

export async function getStaffAvailabilityForMember(
  tenantId: string,
  memberName: string,
): Promise<StaffAvailability | null> {
  const items = await loadStaffAvailability(tenantId);
  const name = memberName.trim().toLocaleUpperCase("es-MX");
  return (
    items.find((i) => i.name.trim().toLocaleUpperCase("es-MX") === name) ?? null
  );
}

export async function getPublicBookingQr(
  tenantId: string,
): Promise<PublicBookingQrResponse> {
  if (APP_ENV.useMockApi) {
    await runMockTransport(100);
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:5173";
    return {
      tenantSlug: tenantId,
      tenantName: tenantId,
      bookingUrl: `${origin}/t/${encodeURIComponent(tenantId)}/appointments?role=customer`,
    };
  }

  const dto = await httpGet<PublicBookingQrDto>(
    `/tenants/${encodeURIComponent(tenantId)}/booking-qr`,
  );
  return adaptPublicBookingQrDto(dto);
}