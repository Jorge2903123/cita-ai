import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL es obligatoria"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET debe tener al menos 16 caracteres"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
  PROVISIONING_KEY: z.string().min(8, "PROVISIONING_KEY debe tener al menos 8 caracteres"),
  APP_TIMEZONE: z.string().default("America/Mexico_City"),
  STAFF_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  CONFIRMATION_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const message = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  console.error(`Configuración inválida:\n${message}`);
  process.exit(1);
}

export const env = parsed.data;
