import type { BusinessType } from "../../generated/prisma/client";

export interface TenantSchemaConfig {
  [key: string]: unknown;
  modules?: string[];
  labels?: Record<string, string>;
  role_permissions?: Record<string, { modules: string[]; actions: string[] }>;
  metadata_fields?: Array<{ key: string; label: string }>;
}

export interface TenantThemeConfig {
  primary: string;
  secondary: string;
  accent?: string;
  on_primary?: string;
  surface?: string;
}

export interface ServiceSeed {
  name: string;
  category: string;
  durationMin: number;
  priceMxn: number;
  active: boolean;
  description: string;
}

export interface TenantDefaults {
  theme: TenantThemeConfig;
  modules: string[];
  labels: Record<string, string>;
  metadataFields: Array<{ key: string; label: string }>;
  services: ServiceSeed[];
}

const ALL_MODULES = [
  "appointments",
  "customers",
  "services",
  "billing",
  "staff-availability",
];

const BASE_PERMISSIONS = {
  admin: {
    modules: ALL_MODULES,
    actions: ["read", "create", "update", "delete", "manage"],
  },
  staff: {
    modules: ["appointments", "customers", "services", "staff-availability"],
    actions: ["read", "create", "update"],
  },
};

export function buildSchemaConfig(defaults: TenantDefaults): TenantSchemaConfig {
  return {
    modules: defaults.modules,
    labels: defaults.labels,
    role_permissions: BASE_PERMISSIONS,
    metadata_fields: defaults.metadataFields,
  };
}

export const TENANT_DEFAULTS: Record<BusinessType, TenantDefaults> = {
  BARBERSHOP: {
    theme: {
      primary: "#1E3A5F",
      secondary: "#0F172A",
      accent: "#3B6A97",
      on_primary: "#ffffff",
      surface: "#F8FAFC",
    },
    modules: ALL_MODULES,
    labels: {
      customer: "Cliente",
      customers: "Clientes",
      professional: "Barbero",
      professionals: "Barberos",
      item: "Servicio",
      appointment: "Cita",
      appointments: "Citas",
      service: "Servicio",
      services: "Servicios",
      billing: "Caja",
      availability: "Disponibilidad",
    },
    metadataFields: [
      { key: "style", label: "Estilo habitual" },
      { key: "preferred_barber", label: "Barbero preferido" },
      { key: "allergies", label: "Alergias / notas" },
    ],
    services: [
      { name: "Corte clásico", category: "Corte", durationMin: 40, priceMxn: 180, active: true, description: "Corte con tijera y máquina" },
      { name: "Corte + barba", category: "Combo", durationMin: 60, priceMxn: 280, active: true, description: "Corte completo y arreglo de barba" },
      { name: "Afeitado tradicional", category: "Barba", durationMin: 30, priceMxn: 150, active: true, description: "Navaja y toalla caliente" },
      { name: "Arreglo de barba", category: "Barba", durationMin: 20, priceMxn: 120, active: true, description: "Perfilado y recorte" },
      { name: "Tinte para cabello", category: "Color", durationMin: 60, priceMxn: 350, active: false, description: "Aplicación de color" },
    ],
  },
  VETERINARY: {
    theme: {
      primary: "#0F766E",
      secondary: "#134E4A",
      accent: "#2DD4BF",
      on_primary: "#ffffff",
      surface: "#F0FDFA",
    },
    modules: ALL_MODULES,
    labels: {
      customer: "Paciente",
      customers: "Pacientes",
      professional: "Veterinario",
      professionals: "Veterinarios",
      item: "Mascota",
      items: "Mascotas",
      appointment: "Consulta",
      appointments: "Consultas",
      service: "Tratamiento",
      services: "Tratamientos",
      billing: "Cobros",
      availability: "Disponibilidad",
    },
    metadataFields: [
      { key: "pet_name", label: "Mascota" },
      { key: "species_breed", label: "Especie / raza" },
      { key: "weight_vaccines", label: "Peso / vacunas" },
    ],
    services: [
      { name: "Consulta general", category: "Consulta", durationMin: 30, priceMxn: 450, active: true, description: "Revisión general y diagnóstico" },
      { name: "Vacunación", category: "Prevención", durationMin: 20, priceMxn: 380, active: true, description: "Aplicación de vacuna" },
      { name: "Baño y estética", category: "Estética", durationMin: 60, priceMxn: 320, active: true, description: "Baño, corte de uñas y cepillado" },
      { name: "Desparasitación", category: "Prevención", durationMin: 20, priceMxn: 280, active: true, description: "Tratamiento antiparasitario" },
      { name: "Cirugía menor", category: "Procedimiento", durationMin: 90, priceMxn: 1800, active: false, description: "Bajo valoración previa" },
    ],
  },
  AUTO_REPAIR: {
    theme: {
      primary: "#C2410C",
      secondary: "#1C1917",
      accent: "#FB923C",
      on_primary: "#ffffff",
      surface: "#FFF7ED",
    },
    modules: ["appointments", "customers", "billing", "staff-availability"],
    labels: {
      customer: "Cliente",
      customers: "Clientes",
      professional: "Mecánico",
      professionals: "Mecánicos",
      item: "Vehículo",
      items: "Vehículos",
      appointment: "Reserva",
      appointments: "Reservas",
      service: "Servicio",
      services: "Servicios",
      billing: "Facturación",
      availability: "Disponibilidad",
    },
    metadataFields: [
      { key: "vehicle_model", label: "Vehículo" },
      { key: "plate", label: "Placas" },
      { key: "mileage", label: "Kilometraje" },
    ],
    services: [
      { name: "Cambio de aceite", category: "Mantenimiento", durationMin: 60, priceMxn: 850, active: true, description: "Aceite y filtro" },
      { name: "Alineación y balanceo", category: "Llantas", durationMin: 60, priceMxn: 650, active: true, description: "Ajuste de suspensión y balanceo" },
      { name: "Servicio de frenos", category: "Frenos", durationMin: 90, priceMxn: 1400, active: true, description: "Revisión y cambio de balatas" },
      { name: "Diagnóstico eléctrico", category: "Diagnóstico", durationMin: 90, priceMxn: 600, active: true, description: "Escaneo y revisión eléctrica" },
      { name: "Afinación mayor", category: "Mantenimiento", durationMin: 150, priceMxn: 3200, active: false, description: "Servicio completo de afinación" },
    ],
  },
  CLINIC: {
    theme: {
      primary: "#1D4ED8",
      secondary: "#1E293B",
      accent: "#60A5FA",
      on_primary: "#ffffff",
      surface: "#EFF6FF",
    },
    modules: ALL_MODULES,
    labels: {
      customer: "Paciente",
      customers: "Pacientes",
      professional: "Médico",
      professionals: "Médicos",
      item: "Expediente",
      appointment: "Cita",
      appointments: "Citas",
      service: "Consulta",
      services: "Servicios",
      billing: "Cobros",
      availability: "Disponibilidad",
    },
    metadataFields: [
      { key: "birth_date", label: "Fecha de nacimiento" },
      { key: "blood_type", label: "Tipo de sangre" },
      { key: "allergies", label: "Alergias" },
    ],
    services: [
      { name: "Consulta general", category: "Consulta", durationMin: 30, priceMxn: 500, active: true, description: "Valoración general" },
      { name: "Seguimiento", category: "Consulta", durationMin: 20, priceMxn: 350, active: true, description: "Revisión de tratamiento" },
    ],
  },
  BEAUTY_SALON: {
    theme: {
      primary: "#9D174D",
      secondary: "#1F1720",
      accent: "#F472B6",
      on_primary: "#ffffff",
      surface: "#FDF2F8",
    },
    modules: ALL_MODULES,
    labels: {
      customer: "Clienta",
      customers: "Clientas",
      professional: "Estilista",
      professionals: "Estilistas",
      item: "Servicio",
      appointment: "Cita",
      appointments: "Citas",
      service: "Servicio",
      services: "Servicios",
      billing: "Caja",
      availability: "Disponibilidad",
    },
    metadataFields: [
      { key: "preferred_style", label: "Estilo preferido" },
      { key: "allergies", label: "Alergias" },
    ],
    services: [
      { name: "Corte de dama", category: "Corte", durationMin: 45, priceMxn: 250, active: true, description: "Corte y peinado" },
      { name: "Manicure", category: "Uñas", durationMin: 40, priceMxn: 180, active: true, description: "Cuidado de uñas" },
    ],
  },
  OTHER: {
    theme: {
      primary: "#334155",
      secondary: "#0F172A",
      accent: "#64748B",
      on_primary: "#ffffff",
      surface: "#F8FAFC",
    },
    modules: ALL_MODULES,
    labels: {
      customer: "Cliente",
      customers: "Clientes",
      professional: "Profesional",
      professionals: "Profesionales",
      item: "Registro",
      appointment: "Cita",
      appointments: "Citas",
      service: "Servicio",
      services: "Servicios",
      billing: "Cobros",
      availability: "Disponibilidad",
    },
    metadataFields: [],
    services: [
      { name: "Servicio general", category: "General", durationMin: 30, priceMxn: 300, active: true, description: "Servicio base" },
    ],
  },
};
