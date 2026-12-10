import type { ErrorRequestHandler, RequestHandler } from "express";
import { ApiError } from "../lib/errors";

interface ErrorWithCode {
  code?: unknown;
  message?: unknown;
  type?: unknown;
}

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    message: `No encontramos la ruta ${req.method} ${req.originalUrl}.`,
    code: "ROUTE_NOT_FOUND",
  });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof ApiError) {
    res.status(error.status).json({
      message: error.message,
      code: error.code,
      details: error.details,
    });
    return;
  }

  const candidate = error as ErrorWithCode;

  if (candidate.type === "entity.parse.failed") {
    res.status(400).json({
      message: "El cuerpo de la petición no es JSON válido.",
      code: "INVALID_JSON",
    });
    return;
  }

  if (candidate.code === "P2002") {
    res.status(409).json({
      message: "Ya existe un registro con esos datos.",
      code: "DUPLICATED",
    });
    return;
  }

  if (candidate.code === "P2025") {
    res.status(404).json({
      message: "El registro ya no existe.",
      code: "NOT_FOUND",
    });
    return;
  }

  if (candidate.code === "23P01" || String(candidate.message ?? "").includes("appointments_no_overlap")) {
    res.status(409).json({
      message: "Ese horario ya está ocupado para el profesional seleccionado.",
      code: "APPOINTMENT_OVERLAP",
    });
    return;
  }

  console.error("[api] error inesperado:", error);

  res.status(500).json({
    message: "Ocurrió un error inesperado. Intenta de nuevo.",
    code: "INTERNAL_ERROR",
  });
};
