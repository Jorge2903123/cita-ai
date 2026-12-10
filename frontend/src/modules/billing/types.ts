export type PaymentMethod = "cash" | "card" | "transfer";
export type PaymentStatus = "paid" | "pending" | "cancelled";

/** Cobro tal como lo guarda el backend: ligado a una cita (u orden de taller), sin concepto ni cliente propios. */
export interface PaymentRecord {
  id: string;
  appointmentId?: string;
  orderId?: string;
  amountMxn: number;
  method: PaymentMethod;
  status: PaymentStatus;
  cancelReason?: string;
  /** Instantes ISO. */
  paidAt?: string;
  createdAt: string;
}

export interface PaymentPage {
  items: PaymentRecord[];
  total: number;
  page: number;
  pages: number;
}

/** Cobro de una cita **o** de una orden de taller (exactamente uno de los dos). */
export interface PaymentInput {
  appointmentId?: string;
  orderId?: string;
  amountMxn: number;
  method: PaymentMethod;
  status: "paid" | "pending";
}

/** Saldo de una cita. `availableMxn`: lo que aún se puede registrar sin rebasar el total. */
export interface AppointmentBalance {
  totalMxn: number;
  paidMxn: number;
  pendingMxn: number;
  balanceMxn: number;
  availableMxn: number;
}

/** Métricas de la caja (ver `getBillingSummary`). */
export interface BillingSummary {
  collectedTodayMxn: number;
  paidTodayCount: number;
  pendingMxn: number;
  pendingCount: number;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  paid: "Pagado",
  pending: "Pendiente",
  cancelled: "Anulado",
};
