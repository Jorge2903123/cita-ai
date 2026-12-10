// Fechas y horas en la zona horaria del negocio (`TenantConfig.time_zone`), no en la del navegador.
// "Hoy", las franjas de la agenda y la hora de una cita se leen y se escriben en esa zona (regla P5 del backend).

export interface ZonedDateTime {
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time: string;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? "";
  let formatter = formatters.get(key);
  if (!formatter) {
    const options: Intl.DateTimeFormatOptions = {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    };
    try {
      formatter = new Intl.DateTimeFormat("en-CA", { ...options, timeZone });
    } catch {
      // Zona desconocida: se usa la del navegador antes que romper la vista.
      formatter = new Intl.DateTimeFormat("en-CA", options);
    }
    formatters.set(key, formatter);
  }
  return formatter;
}

function partsOf(instant: Date, timeZone: string | undefined) {
  const values: Record<string, number> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year ?? 1970,
    month: values.month ?? 1,
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Fecha y hora de un instante, vistas en la zona del negocio. */
export function toZoned(instant: Date | string, timeZone: string | undefined): ZonedDateTime {
  const date = instant instanceof Date ? instant : new Date(instant);
  const p = partsOf(date, timeZone);
  return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` };
}

/** Minutos que la zona va por delante de UTC en ese instante (México centro: -360). */
function offsetMinutes(instant: Date, timeZone: string | undefined): number {
  const p = partsOf(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asUtc - truncated) / 60_000);
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** Fecha y hora "de pared" del negocio → ISO 8601 con su desfase (p. ej. `2026-12-09T10:00:00-06:00`). */
export function zonedToIso(date: string, time: string, timeZone: string | undefined): string {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  const [h = 0, mi = 0] = time.split(":").map(Number);
  const wallAsUtc = Date.UTC(y, m - 1, d, h, mi);

  // Dos pasadas para acertar el desfase cerca de un cambio de horario.
  let offset = offsetMinutes(new Date(wallAsUtc), timeZone);
  const corrected = offsetMinutes(new Date(wallAsUtc - offset * 60_000), timeZone);
  if (corrected !== offset) offset = corrected;

  return `${date}T${pad(h)}:${pad(mi)}:00${formatOffset(offset)}`;
}

/** Fecha y hora actuales del negocio. */
export function nowInZone(timeZone: string | undefined): ZonedDateTime {
  return toZoned(new Date(), timeZone);
}

/** "Hoy" en el negocio (YYYY-MM-DD). */
export function todayInZone(timeZone: string | undefined): string {
  return nowInZone(timeZone).date;
}

/** Suma días a una fecha YYYY-MM-DD (calendario, sin zona). */
export function addDays(date: string, days: number): string {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  const result = new Date(Date.UTC(y, m - 1, d + days));
  return `${result.getUTCFullYear()}-${pad(result.getUTCMonth() + 1)}-${pad(result.getUTCDate())}`;
}

/** Día de la semana de una fecha YYYY-MM-DD, con 0 = domingo (convención de `Date.getDay`). */
export function weekdayOf(date: string): number {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Minutos entre dos instantes ISO. */
export function minutesBetween(startIso: string, endIso: string): number {
  return Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60_000);
}
