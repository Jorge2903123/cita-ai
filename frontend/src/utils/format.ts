const currencyFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  weekday: "short",
  day: "2-digit",
  month: "short",
});

const timeFormatter = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

export function formatDate(value: string | Date): string {
  // "YYYY-MM-DD" es un día de calendario: `new Date("2026-12-09")` lo tomaría como medianoche UTC
  // y en México mostraría el día anterior.
  const calendarDay = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  const date = calendarDay
    ? new Date(Number(calendarDay[1]), Number(calendarDay[2]) - 1, Number(calendarDay[3]))
    : value instanceof Date
      ? value
      : new Date(value);
  return dateFormatter.format(date);
}

export function formatTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return timeFormatter.format(date);
}

export function formatDateRange(start: string, end: string): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

/** E.164 → texto legible. México (+52 y 10 dígitos): "+52 55 1234 5678"; otros países, tal cual. */
export function formatPhone(value: string): string {
  const mx = /^\+52(\d{2})(\d{4})(\d{4})$/.exec(value);
  return mx ? `+52 ${mx[1]} ${mx[2]} ${mx[3]}` : value;
}
