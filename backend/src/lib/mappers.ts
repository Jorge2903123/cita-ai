import type {
  AppointmentStatus,
  PaymentMethod,
  PaymentStatus,
} from "../../generated/prisma/client";
import { ApiError } from "./errors";

const APPOINTMENT_STATUS: Record<string, AppointmentStatus> = {
  pending: "PENDING",
  confirmed: "CONFIRMED",
  in_progress: "IN_PROGRESS",
  completed: "COMPLETED",
  cancelled: "CANCELLED",
  no_show: "NO_SHOW",
};

const PAYMENT_METHOD: Record<string, PaymentMethod> = {
  cash: "CASH",
  card: "CARD",
  transfer: "TRANSFER",
};

const PAYMENT_STATUS: Record<string, PaymentStatus> = {
  paid: "PAID",
  pending: "PENDING",
  cancelled: "CANCELLED",
};

export const APPOINTMENT_STATUS_VALUES = Object.keys(APPOINTMENT_STATUS) as Array<
  keyof typeof APPOINTMENT_STATUS
>;
export const PAYMENT_METHOD_VALUES = Object.keys(PAYMENT_METHOD) as Array<
  keyof typeof PAYMENT_METHOD
>;
export const PAYMENT_STATUS_VALUES = Object.keys(PAYMENT_STATUS) as Array<
  keyof typeof PAYMENT_STATUS
>;

export function parseAppointmentStatus(value: string): AppointmentStatus {
  const status = APPOINTMENT_STATUS[value];
  if (!status) {
    throw new ApiError("El estado de la cita no es válido.", 400, "INVALID_STATUS");
  }
  return status;
}

export function parsePaymentMethod(value: string): PaymentMethod {
  const method = PAYMENT_METHOD[value];
  if (!method) {
    throw new ApiError("El método de pago no es válido.", 400, "INVALID_PAYMENT_METHOD");
  }
  return method;
}

export function parsePaymentStatus(value: string): PaymentStatus {
  const status = PAYMENT_STATUS[value];
  if (!status) {
    throw new ApiError("El estado del pago no es válido.", 400, "INVALID_PAYMENT_STATUS");
  }
  return status;
}
