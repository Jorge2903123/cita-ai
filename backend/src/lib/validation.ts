import { z } from "zod";
import { ApiError } from "./errors";

export const uuidSchema = z.string().uuid("El identificador no es válido.");
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato AAAA-MM-DD.");
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Usa el formato HH:mm.");

export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ApiError(
      first?.message ?? "Los datos enviados no son válidos.",
      400,
      "VALIDATION_ERROR",
      result.error.issues,
    );
  }
  return result.data;
}

export function parseQuery<T extends z.ZodType>(schema: T, query: unknown): z.infer<T> {
  return parseBody(schema, query);
}
