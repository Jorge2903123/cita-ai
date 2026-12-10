import axios from "axios";

export class ApiError extends Error {
  readonly status?: number;
  /** `code` del catálogo de errores v1 (p. ej. `CREDENCIALES_INVALIDAS`, `CITA_TRASLAPE`). */
  readonly code?: string;
  /** En un 422: mensaje por campo (`details.campos`), con llaves en camelCase. */
  readonly fields?: Record<string, string>;

  constructor(
    message: string,
    status?: number,
    code?: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export class TenantNotFoundError extends ApiError {
  readonly tenantId: string;

  constructor(tenantId: string) {
    super(`No encontramos el negocio "${tenantId}".`, 404, "TENANT_NOT_FOUND");
    this.name = "TenantNotFoundError";
    this.tenantId = tenantId;
  }
}

export class BootstrapFormatError extends ApiError {
  constructor() {
    super(
      "La configuración del negocio no tiene el formato esperado.",
      500,
      "BOOTSTRAP_FORMAT_ERROR",
    );
    this.name = "BootstrapFormatError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    // Sin respuesta: el servidor no contestó (sin red, API caída o tiempo agotado).
    if (!error.response) {
      const message =
        error.code === "ECONNABORTED" || error.code === "ETIMEDOUT"
          ? "El servidor tardó demasiado en responder. Intenta de nuevo."
          : "No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.";
      return new ApiError(message, undefined, "SIN_CONEXION");
    }

    // Cuerpo de error v1: {message, code, details?: {campos?}}.
    const status = error.response.status;
    const payload: unknown = error.response.data;
    const message =
      isRecord(payload) && typeof payload.message === "string"
        ? payload.message
        : "Ocurrió un error inesperado. Intenta de nuevo en unos minutos.";
    const code =
      isRecord(payload) && typeof payload.code === "string" ? payload.code : undefined;
    const details = isRecord(payload) ? payload.details : undefined;
    const campos = isRecord(details) ? details.campos : undefined;
    const fields = isRecord(campos)
      ? Object.fromEntries(
          Object.entries(campos).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string",
          ),
        )
      : undefined;

    return new ApiError(message, status, code, fields);
  }

  if (error instanceof Error) {
    return new ApiError(error.message);
  }

  return new ApiError("Ocurrió un error inesperado.");
}
