import twilio from "twilio";
import { normalizeToE164, toTwilioWhatsAppAddress } from "../utils/phone.js";

const accountSid = process.env.TWILIO_ACCOUNT_SID ?? "";
const authToken = process.env.TWILIO_AUTH_TOKEN ?? "";
const whatsappFrom = process.env.TWILIO_WHATSAPP_FROM ?? "whatsapp:+14155238886";

const client = accountSid.startsWith("AC") && !accountSid.includes("xxxx") && authToken
  ? twilio(accountSid, authToken)
  : null;

export interface WhatsAppLogEntry {
  id: string;
  messageSid?: string;
  tenantId?: string;
  direction: "inbound" | "outbound";
  fromPhone: string;
  toPhone: string;
  body: string;
  status: "received" | "sent" | "failed" | "simulated";
  errorInfo?: string;
  createdAt: string;
}

export const whatsappLogsStore: WhatsAppLogEntry[] = [];

export interface SendWhatsAppInput {
  to: string;
  templateOrText:
    | string
    | {
        contentSid: string;
        contentVariables?: Record<string, string>;
        fallbackText?: string;
      };
  tenantId?: string;
}

export async function sendWhatsAppMessage({
  to,
  templateOrText,
  tenantId,
}: SendWhatsAppInput): Promise<{ ok: boolean; sid?: string; error?: string }> {
  const toE164 = normalizeToE164(to);
  const toChannel = toTwilioWhatsAppAddress(toE164);
  const fromChannel = whatsappFrom.startsWith("whatsapp:")
    ? whatsappFrom
    : toTwilioWhatsAppAddress(whatsappFrom);

  const previewBody =
    typeof templateOrText === "string"
      ? templateOrText
      : templateOrText.fallbackText ?? `[Template:${templateOrText.contentSid}]`;

  if (!client) {
    const mockSid = `SM_SIM_${Date.now()}`;
    console.log("[WhatsAppService - SIMULADO] Mensaje saliente:", {
      to: toChannel,
      tenantId: tenantId ?? "sin-tenant",
      body: previewBody,
    });

    whatsappLogsStore.push({
      id: `log-${Date.now()}`,
      messageSid: mockSid,
      ...(tenantId ? { tenantId } : {}),
      direction: "outbound",
      fromPhone: normalizeToE164(fromChannel),
      toPhone: toE164,
      body: previewBody,
      status: "simulated",
      createdAt: new Date().toISOString(),
    });

    return { ok: true, sid: mockSid };
  }

  try {
    const payload: Record<string, unknown> = {
      from: fromChannel,
      to: toChannel,
    };

    if (typeof templateOrText === "string") {
      payload.body = templateOrText;
    } else {
      payload.contentSid = templateOrText.contentSid;
      if (templateOrText.contentVariables) {
        payload.contentVariables = JSON.stringify(templateOrText.contentVariables);
      }
    }

    const message = await client.messages.create(payload as never);

    whatsappLogsStore.push({
      id: `log-${Date.now()}`,
      messageSid: message.sid,
      ...(tenantId ? { tenantId } : {}),
      direction: "outbound",
      fromPhone: normalizeToE164(fromChannel),
      toPhone: toE164,
      body: previewBody,
      status: "sent",
      createdAt: new Date().toISOString(),
    });

    return { ok: true, sid: message.sid };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Error desconocido en Twilio";
    console.error("[WhatsAppService] Fallo al enviar WhatsApp:", errorMessage);

    whatsappLogsStore.push({
      id: `log-${Date.now()}`,
      ...(tenantId ? { tenantId } : {}),
      direction: "outbound",
      fromPhone: normalizeToE164(fromChannel),
      toPhone: toE164,
      body: previewBody,
      status: "failed",
      errorInfo: errorMessage,
      createdAt: new Date().toISOString(),
    });

    return { ok: false, error: errorMessage };
  }
}

export async function sendAppointmentConfirmationLink(params: {
  tenantSlug: string;
  tenantName: string;
  tenantId: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  scheduledAtLabel: string;
  confirmToken: string;
}) {
  const baseUrl = (process.env.APP_BASE_URL ?? "http://localhost:5173").replace(/\/$/, "");
  const confirmUrl = `${baseUrl}/t/${params.tenantSlug}/confirm/${params.confirmToken}`;

  const text = [
    `Hola ${params.customerName}, tu cita en *${params.tenantName}* está agendada:`,
    `• Servicio: ${params.serviceName}`,
    `• Fecha y hora: ${params.scheduledAtLabel}`,
    ``,
    `Confirma, cancela o reprograma aquí (sin crear cuenta):`,
    confirmUrl,
    ``,
    `También puedes responder *CONFIRMAR* o *CANCELAR* a este mensaje.`,
  ].join("\n");

  return sendWhatsAppMessage({
    to: params.customerPhone,
    templateOrText: text,
    tenantId: params.tenantId,
  });
}
