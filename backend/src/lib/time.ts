import { DateTime } from "luxon";
import { ApiError } from "./errors";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseTenantDateTime(
  date: string,
  time: string,
  timezone: string,
): Date {
  if (!DATE_RE.test(date)) {
    throw new ApiError("La fecha debe tener el formato AAAA-MM-DD.", 400, "INVALID_DATE");
  }
  if (!TIME_RE.test(time)) {
    throw new ApiError("La hora debe tener el formato HH:mm.", 400, "INVALID_TIME");
  }

  const dt = DateTime.fromISO(`${date}T${time}`, { zone: timezone });
  if (!dt.isValid) {
    throw new ApiError("La fecha u hora no es válida.", 400, "INVALID_DATE");
  }

  return dt.toUTC().toJSDate();
}

export function formatTenantDate(value: Date, timezone: string): string {
  return DateTime.fromJSDate(value, { zone: "utc" }).setZone(timezone).toFormat("yyyy-MM-dd");
}

export function formatTenantTime(value: Date, timezone: string): string {
  return DateTime.fromJSDate(value, { zone: "utc" }).setZone(timezone).toFormat("HH:mm");
}

export function tenantDayRange(date: string, timezone: string): { start: Date; end: Date } {
  const base = DateTime.fromISO(date, { zone: timezone });
  if (!base.isValid) {
    throw new ApiError("La fecha no es válida.", 400, "INVALID_DATE");
  }
  return {
    start: base.startOf("day").toUTC().toJSDate(),
    end: base.plus({ days: 1 }).startOf("day").toUTC().toJSDate(),
  };
}

export function todayInZone(timezone: string): string {
  return DateTime.now().setZone(timezone).toFormat("yyyy-MM-dd");
}

export function isPastDate(date: string, timezone: string): boolean {
  return date < todayInZone(timezone);
}

export function dateOnlyToUtc(date: string): Date {
  if (!DATE_RE.test(date)) {
    throw new ApiError("La fecha debe tener el formato AAAA-MM-DD.", 400, "INVALID_DATE");
  }
  return new Date(`${date}T00:00:00.000Z`);
}

export function formatDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}
