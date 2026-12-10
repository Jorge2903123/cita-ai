import { createHash, randomBytes } from "node:crypto";

/** Token opaco para enlaces/QR. Nunca se guarda en claro en la base de datos. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function buildPublicLink(path: string): string {
  const base = process.env["FRONTEND_URL"] ?? "http://localhost:5173";
  return `${base.replace(/\/$/, "")}${path}`;
}

export function addDays(days: number, from: Date = new Date()): Date {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}
