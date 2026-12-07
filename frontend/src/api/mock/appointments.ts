import type { Appointment } from "@/modules/appointments/types";
import { getTenantData } from "./data";

const TODAY = "2026-12-06";

const APPOINTMENTS: Record<string, Appointment[]> = {
  "barberia-elite": [
    { id: "a1", date: TODAY, start: "09:00", end: "09:40", customerName: "Luis Herrera", serviceName: "Corte clásico", professionalName: "Marco Díaz", status: "completed", note: "Fade medio" },
    { id: "a2", date: TODAY, start: "10:00", end: "10:45", customerName: "Jorge Ramírez", serviceName: "Corte + barba", professionalName: "Marco Díaz", status: "confirmed" },
    { id: "a3", date: TODAY, start: "11:00", end: "11:30", customerName: "Pedro Sánchez", serviceName: "Afeitado tradicional", professionalName: "Iván López", status: "pending" },
    { id: "a4", date: TODAY, start: "12:30", end: "13:10", customerName: "Andrés Morales", serviceName: "Corte clásico", professionalName: "Iván López", status: "pending" },
    { id: "a5", date: TODAY, start: "16:00", end: "16:45", customerName: "Miguel Torres", serviceName: "Corte + barba", professionalName: "Marco Díaz", status: "confirmed" },
    { id: "a6", date: TODAY, start: "17:00", end: "17:20", customerName: "Diego Vega", serviceName: "Arreglo de barba", professionalName: "Iván López", status: "cancelled", note: "Cliente canceló por teléfono" },
  ],
  "veterinaria-petcare": [
    { id: "a1", date: TODAY, start: "09:00", end: "09:30", customerName: "María López (Luna)", serviceName: "Consulta general", professionalName: "Dra. Sofía Ruiz", status: "completed" },
    { id: "a2", date: TODAY, start: "10:00", end: "10:30", customerName: "Carlos Méndez (Rocky)", serviceName: "Vacunación", professionalName: "Dr. Pablo Ortega", status: "confirmed" },
    { id: "a3", date: TODAY, start: "11:30", end: "12:00", customerName: "Ana Torres (Michi)", serviceName: "Control post-operatorio", professionalName: "Dra. Sofía Ruiz", status: "pending", note: "Revisar puntos" },
    { id: "a4", date: TODAY, start: "13:00", end: "13:45", customerName: "Fernanda Gil (Bruno)", serviceName: "Baño y estética", professionalName: "Dra. Valeria Peña", status: "confirmed" },
    { id: "a5", date: TODAY, start: "16:30", end: "17:00", customerName: "Ricardo Salas (Coco)", serviceName: "Consulta general", professionalName: "Dr. Pablo Ortega", status: "pending" },
    { id: "a6", date: TODAY, start: "17:30", end: "18:00", customerName: "Laura Díaz (Nala)", serviceName: "Vacunación", professionalName: "Dra. Sofía Ruiz", status: "cancelled" },
  ],
  "taller-mecanico": [
    { id: "a1", date: TODAY, start: "08:30", end: "09:30", customerName: "Roberto Jiménez", serviceName: "Cambio de aceite", professionalName: "Luis Andrade", status: "completed", note: "Jetta 2019" },
    { id: "a2", date: TODAY, start: "10:00", end: "11:30", customerName: "Patricia Nava", serviceName: "Diagnóstico eléctrico", professionalName: "Ernesto Cruz", status: "confirmed" },
    { id: "a3", date: TODAY, start: "12:00", end: "13:00", customerName: "Héctor Molina", serviceName: "Alineación y balanceo", professionalName: "Luis Andrade", status: "pending" },
    { id: "a4", date: TODAY, start: "15:00", end: "16:30", customerName: "Sandra Ríos", serviceName: "Servicio de frenos", professionalName: "Ernesto Cruz", status: "pending" },
    { id: "a5", date: TODAY, start: "17:00", end: "18:00", customerName: "Daniel Ortiz", serviceName: "Cambio de aceite", professionalName: "Luis Andrade", status: "cancelled" },
  ],
};

export function getMockAppointments(tenantId: string): Appointment[] {
  return getTenantData(APPOINTMENTS, tenantId).map((a) => ({ ...a }));
}
