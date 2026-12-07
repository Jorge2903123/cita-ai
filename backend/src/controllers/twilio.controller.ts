import type { Request, Response } from "express";
import twilio from "twilio";
import { sendWhatsAppMessage, whatsappLogsStore } from "../services/whatsapp.service.js";
import { normalizeToE164 } from "../utils/phone.js";

const processedMessageSids = new Set<string>();

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function parseOnboardingMessage(body: string) {
  const parts = body.split("|").map((p) => p.trim());
  if (parts.length < 5 || parts[0]?.toUpperCase() !== "ALTA") {
    return null;
  }
  const [, businessName, businessType, ownerName, ownerEmail] = parts;
  if (!businessName || !ownerName || !ownerEmail || !ownerEmail.includes("@")) {
    return null;
  }
  return {
    businessName,
    businessType: businessType || "other",
    ownerName,
    ownerEmail: ownerEmail.toLowerCase(),
  };
}

export async function handleTwilioWhatsAppWebhook(req: Request, res: Response): Promise<void> {
  try {
    const shouldValidate = process.env.TWILIO_VALIDATE_SIGNATURE !== "false";
    const authToken = process.env.TWILIO_AUTH_TOKEN ?? "";

    if (shouldValidate && authToken && !authToken.includes("tu_auth_token")) {
      const signature = req.header("X-Twilio-Signature") ?? "";
      const protocol = req.header("x-forwarded-proto") ?? req.protocol;
      const host = req.header("host") ?? "";
      const fullUrl = `${protocol}://${host}${req.originalUrl}`;

      const isValid = twilio.validateRequest(authToken, signature, fullUrl, req.body ?? {});
      if (!isValid) {
        res.status(403).send("Invalid Twilio signature");
        return;
      }
    }

    const messageSid = String(req.body?.MessageSid ?? "").trim();
    const rawFrom = String(req.body?.From ?? "").trim();
    const rawTo = String(req.body?.To ?? "").trim();
    const body = String(req.body?.Body ?? "").trim();

    if (!rawFrom || !body) {
      res.status(400).send("Missing From or Body");
      return;
    }

    const fromPhone = normalizeToE164(rawFrom);
    const toPhone = rawTo ? normalizeToE164(rawTo) : "";

    if (messageSid && processedMessageSids.has(messageSid)) {
      res.status(200).type("text/xml").send("<Response></Response>");
      return;
    }
    if (messageSid) {
      processedMessageSids.add(messageSid);
    }

    whatsappLogsStore.push({
      id: `log-${Date.now()}`,
      ...(messageSid ? { messageSid } : {}),
      direction: "inbound",
      fromPhone,
      toPhone,
      body,
      status: "received",
      createdAt: new Date().toISOString(),
    });

    const upperBody = body.toUpperCase();
    const baseUrl = (process.env.APP_BASE_URL ?? "http://localhost:5173").replace(/\/$/, "");

    if (upperBody.startsWith("ALTA")) {
      const parsed = parseOnboardingMessage(body);
      if (!parsed) {
        await sendWhatsAppMessage({
          to: fromPhone,
          templateOrText: [
            "Para dar de alta tu negocio en *Cita:AI*, envía tus datos separados por `|` así:",
            "",
            "`ALTA | Nombre del Negocio | Giro | Tu Nombre | tu@correo.com`",
            "",
            "Ejemplo: `ALTA | Barbería El Corte | barberia | Juan Pérez | juan@correo.com`",
          ].join("\n"),
        });
        res.status(200).type("text/xml").send("<Response></Response>");
        return;
      }

      const generatedSlug = slugify(parsed.businessName) || `negocio-${Date.now()}`;

      // TODO(Ivan-Backend): Conectar aquí con el endpoint/servicio real de alta de negocio en el repo de Iván
      const mockCreatedTenant = {
        id: `tenant-${Date.now()}`,
        slug: generatedSlug,
        name: parsed.businessName,
        ownerEmail: parsed.ownerEmail,
      };

      await sendWhatsAppMessage({
        to: fromPhone,
        tenantId: mockCreatedTenant.id,
        templateOrText: [
          `¡Listo *${mockCreatedTenant.name}*! Tu espacio en Cita:AI ya fue creado.`,
          `• Enlace de tu panel: ${baseUrl}/t/${mockCreatedTenant.slug}/appointments`,
          `• Correo administrador: ${mockCreatedTenant.ownerEmail}`,
          "",
          "Ya incluimos la configuración base para que puedas empezar a agendar.",
        ].join("\n"),
      });

      res.status(200).type("text/xml").send("<Response></Response>");
      return;
    }

    if (upperBody === "CONFIRMAR" || upperBody === "CANCELAR") {
      const nextStatus = upperBody === "CONFIRMAR" ? "confirmed" : "cancelled";

      // TODO(Ivan-Backend): Conectar aquí con el servicio real de citas por teléfono E.164 (fromPhone) y tenant_id
      const mockAppointment = {
        found: true,
        tenantId: "barberia-elite",
        tenantName: "Barbería Élite",
      };

      if (!mockAppointment.found) {
        await sendWhatsAppMessage({
          to: fromPhone,
          templateOrText: "No encontramos citas pendientes asociadas a este número.",
        });
        res.status(200).type("text/xml").send("<Response></Response>");
        return;
      }

      const replyText =
        nextStatus === "confirmed"
          ? `✅ Tu cita en *${mockAppointment.tenantName}* ha sido *CONFIRMADA*. ¡Te esperamos!`
          : `❌ Tu cita en *${mockAppointment.tenantName}* ha sido *CANCELADA*.`;

      await sendWhatsAppMessage({
        to: fromPhone,
        tenantId: mockAppointment.tenantId,
        templateOrText: replyText,
      });

      res.status(200).type("text/xml").send("<Response></Response>");
      return;
    }

    await sendWhatsAppMessage({
      to: fromPhone,
      templateOrText: [
        "Hola 👋 Soy el asistente de *Cita:AI*.",
        "• Si deseas registrar tu negocio, escribe: `ALTA | Negocio | Giro | Dueño | Correo`",
        "• Si tienes una cita pendiente, responde *CONFIRMAR* o *CANCELAR*.",
      ].join("\n"),
    });

    res.status(200).type("text/xml").send("<Response></Response>");
  } catch (error) {
    console.error("[TwilioWebhook] Error inesperado:", error);
    res.status(200).type("text/xml").send("<Response></Response>");
  }
}
