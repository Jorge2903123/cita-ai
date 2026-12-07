import type { ServiceItem } from "@/modules/services/types";
import { getTenantData } from "./data";

const SERVICES: Record<string, ServiceItem[]> = {
  "barberia-elite": [
    { id: "s1", name: "Corte clásico", category: "Corte", durationMin: 40, priceMxn: 180, active: true, description: "Corte con tijera y máquina" },
    { id: "s2", name: "Corte + barba", category: "Combo", durationMin: 60, priceMxn: 280, active: true, description: "Corte completo y arreglo de barba" },
    { id: "s3", name: "Afeitado tradicional", category: "Barba", durationMin: 30, priceMxn: 150, active: true, description: "Navaja y toalla caliente" },
    { id: "s4", name: "Arreglo de barba", category: "Barba", durationMin: 20, priceMxn: 120, active: true, description: "Perfilado y recorte" },
    { id: "s5", name: "Tinte para cabello", category: "Color", durationMin: 60, priceMxn: 350, active: false, description: "Aplicación de color" },
  ],
  "veterinaria-petcare": [
    { id: "s1", name: "Consulta general", category: "Consulta", durationMin: 30, priceMxn: 450, active: true, description: "Revisión general y diagnóstico" },
    { id: "s2", name: "Vacunación", category: "Prevención", durationMin: 20, priceMxn: 380, active: true, description: "Aplicación de vacuna" },
    { id: "s3", name: "Baño y estética", category: "Estética", durationMin: 60, priceMxn: 320, active: true, description: "Baño, corte de uñas y cepillado" },
    { id: "s4", name: "Desparasitación", category: "Prevención", durationMin: 20, priceMxn: 280, active: true, description: "Tratamiento antiparasitario" },
    { id: "s5", name: "Cirugía menor", category: "Procedimiento", durationMin: 90, priceMxn: 1800, active: false, description: "Bajo valoración previa" },
  ],
  "taller-mecanico": [
    { id: "s1", name: "Cambio de aceite", category: "Mantenimiento", durationMin: 60, priceMxn: 850, active: true, description: "Aceite y filtro" },
    { id: "s2", name: "Alineación y balanceo", category: "Llantas", durationMin: 60, priceMxn: 650, active: true, description: "Ajuste de suspensión y balanceo" },
    { id: "s3", name: "Servicio de frenos", category: "Frenos", durationMin: 90, priceMxn: 1400, active: true, description: "Revisión y cambio de balatas" },
    { id: "s4", name: "Diagnóstico eléctrico", category: "Diagnóstico", durationMin: 90, priceMxn: 600, active: true, description: "Escaneo y revisión eléctrica" },
    { id: "s5", name: "Afinación mayor", category: "Mantenimiento", durationMin: 150, priceMxn: 3200, active: false, description: "Servicio completo de afinación" },
  ],
};

export function getMockServices(tenantId: string): ServiceItem[] {
  return getTenantData(SERVICES, tenantId).map((s) => ({ ...s }));
}
