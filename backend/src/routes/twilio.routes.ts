import { Router } from "express";
import { handleTwilioWhatsAppWebhook } from "../controllers/twilio.controller.js";

export const twilioRouter = Router();

twilioRouter.post("/whatsapp", handleTwilioWhatsAppWebhook);
