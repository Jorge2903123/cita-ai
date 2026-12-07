/**
 * Normaliza números telefónicos a formato E.164 (+52...) y formato canal Twilio (whatsapp:+52...).
 */
export function normalizeToE164(raw: string): string {
  const cleaned = raw.replace(/^whatsapp:/i, "").trim();
  const digits = cleaned.replace(/[^\d+]/g, "");

  if (digits.startsWith("+")) {
    return digits;
  }
  if (/^\d{10}$/.test(digits)) {
    return `+52${digits}`;
  }
  return `+${digits}`;
}

export function toTwilioWhatsAppAddress(rawPhone: string): string {
  const e164 = normalizeToE164(rawPhone);
  return `whatsapp:${e164}`;
}
