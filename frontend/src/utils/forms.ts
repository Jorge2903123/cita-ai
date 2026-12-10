export function toUpperText(value: string): string {
  return value.toLocaleUpperCase("es-MX");
}

const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Teléfono → E.164, con la misma regla del backend (ClienteEntrada.telefono): se quitan espacios, guiones,
 * puntos y paréntesis; con 10 dígitos y sin `+` se antepone `+52`. Devuelve `null` si no queda un E.164 válido.
 */
export function normalizePhoneE164(value: string): string | null {
  const cleaned = value.trim().replace(/[\s\-().]/g, "");
  if (!cleaned) return null;
  const candidate = /^\d{10}$/.test(cleaned) ? `+52${cleaned}` : cleaned;
  return E164.test(candidate) ? candidate : null;
}

export function todayLocalIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isPastDate(dateIso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return false;
  return dateIso < todayLocalIso();
}

export function addMinutesToTime(timeHHmm: string, minutes: number): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeHHmm);
  if (!match) return timeHHmm;
  const total = Number(match[1]) * 60 + Number(match[2]) + Math.max(0, Math.round(minutes));
  const normalized = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const hh = String(Math.floor(normalized / 60)).padStart(2, "0");
  const mm = String(normalized % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function minutesToLabel(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${safe} min`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
