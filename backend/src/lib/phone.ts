import { ApiError } from "./errors";

/**
 * Normaliza teléfonos a E.164. Para México asume +52 cuando llegan 10 dígitos.
 * Es la llave para WhatsApp y para no duplicar clientes.
 */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, "");

  if (!digits) {
    throw new ApiError("Escribe un teléfono válido.", 400, "INVALID_PHONE");
  }

  let normalized: string;

  if (trimmed.startsWith("+")) {
    normalized = `+${digits}`;
  } else if (digits.length === 10) {
    normalized = `+52${digits}`;
  } else if (digits.length === 12 && digits.startsWith("52")) {
    normalized = `+${digits}`;
  } else {
    normalized = `+${digits}`;
  }

  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new ApiError(
      "El teléfono debe incluir lada internacional (por ejemplo +52 55 1234 5678).",
      400,
      "INVALID_PHONE",
    );
  }

  return normalized;
}

export function isE164(value: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(value);
}
