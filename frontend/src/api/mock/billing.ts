import type { PaymentRecord } from "@/modules/billing/types";
import { getTenantData } from "./data";

const TODAY = "2026-12-06";

const PAYMENTS: Record<string, PaymentRecord[]> = {
  "barberia-elite": [
    { id: "p1", date: TODAY, concept: "Corte clásico", customerName: "Luis Herrera", method: "cash", status: "paid", amountMxn: 180 },
    { id: "p2", date: TODAY, concept: "Corte + barba", customerName: "Jorge Ramírez", method: "card", status: "paid", amountMxn: 280 },
    { id: "p3", date: TODAY, concept: "Afeitado tradicional", customerName: "Pedro Sánchez", method: "cash", status: "pending", amountMxn: 150 },
    { id: "p4", date: TODAY, concept: "Corte + barba", customerName: "Miguel Torres", method: "transfer", status: "pending", amountMxn: 280 },
    { id: "p5", date: "2026-12-05", concept: "Arreglo de barba", customerName: "Diego Vega", method: "cash", status: "cancelled", amountMxn: 120 },
    { id: "p6", date: "2026-12-05", concept: "Corte clásico", customerName: "Andrés Morales", method: "card", status: "paid", amountMxn: 180 },
  ],
  "veterinaria-petcare": [
    { id: "p1", date: TODAY, concept: "Consulta general (Luna)", customerName: "María López", method: "card", status: "paid", amountMxn: 450 },
    { id: "p2", date: TODAY, concept: "Vacunación (Rocky)", customerName: "Carlos Méndez", method: "cash", status: "paid", amountMxn: 380 },
    { id: "p3", date: TODAY, concept: "Baño y estética (Bruno)", customerName: "Fernanda Gil", method: "transfer", status: "pending", amountMxn: 320 },
    { id: "p4", date: TODAY, concept: "Consulta general (Coco)", customerName: "Ricardo Salas", method: "cash", status: "pending", amountMxn: 450 },
    { id: "p5", date: "2026-12-05", concept: "Desparasitación (Michi)", customerName: "Ana Torres", method: "card", status: "paid", amountMxn: 280 },
    { id: "p6", date: "2026-12-04", concept: "Consulta general (Nala)", customerName: "Laura Díaz", method: "cash", status: "cancelled", amountMxn: 450 },
  ],
  "taller-mecanico": [
    { id: "p1", date: TODAY, concept: "Cambio de aceite - Jetta 2019", customerName: "Roberto Jiménez", method: "card", status: "paid", amountMxn: 850 },
    { id: "p2", date: TODAY, concept: "Diagnóstico eléctrico - Versa 2021", customerName: "Patricia Nava", method: "transfer", status: "pending", amountMxn: 600 },
    { id: "p3", date: TODAY, concept: "Alineación y balanceo - Corolla 2018", customerName: "Héctor Molina", method: "cash", status: "pending", amountMxn: 650 },
    { id: "p4", date: "2026-12-05", concept: "Servicio de frenos - Mazda 3 2020", customerName: "Sandra Ríos", method: "card", status: "paid", amountMxn: 1400 },
    { id: "p5", date: "2026-12-04", concept: "Cambio de aceite - Civic 2022", customerName: "Daniel Ortiz", method: "cash", status: "paid", amountMxn: 850 },
  ],
};

export function getMockPayments(tenantId: string): PaymentRecord[] {
  return getTenantData(PAYMENTS, tenantId).map((p) => ({ ...p }));
}
