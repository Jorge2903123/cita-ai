export type PaymentMethod = "cash" | "card" | "transfer";
export type PaymentStatus = "paid" | "pending" | "cancelled";

export interface PaymentRecord {
  id: string;
  date: string; // YYYY-MM-DD
  concept: string;
  customerName: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amountMxn: number;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  paid: "Pagado",
  pending: "Pendiente",
  cancelled: "Cancelado",
};
