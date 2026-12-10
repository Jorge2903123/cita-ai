import type {
  AuthSession,
  BootstrapResponse,
  TenantConfig,
  UserRole,
} from "@/types/tenant";
import { TenantNotFoundError } from "@/utils/errors";
import { applyMockSettings } from "./settings";
import { readDemoRole, wait } from "./shared";

const DEMO_TENANTS: Record<string, TenantConfig> = {
  "barberia-elite": {
    tenant_id: "barberia-elite",
    slug: "barberia-elite",
    name: "Barbería Elite",
    business_type: "barbershop",
    theme: {
      primary: "#1E3A5F",
      secondary: "#0F172A",
      accent: "#3B6A97",
      on_primary: "#ffffff",
      surface: "#F8FAFC",
    },
    modules: ["appointments", "customers", "services", "billing", "staff-availability"],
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
    role_permissions: {
      admin: {
        modules: ["appointments", "customers", "services", "billing", "staff-availability"],
        actions: ["read", "create", "update", "delete", "manage"],
      },
      staff: {
        modules: ["appointments", "customers", "services", "staff-availability"],
        actions: ["read", "create", "update"],
      },
      customer: {
        modules: ["appointments"],
        actions: ["read"],
      },
    },
  },
  "veterinaria-petcare": {
    tenant_id: "veterinaria-petcare",
    slug: "veterinaria-petcare",
    name: "Veterinaria PetCare",
    business_type: "veterinary",
    theme: {
      primary: "#0F766E",
      secondary: "#134E4A",
      accent: "#2DD4BF",
      on_primary: "#ffffff",
      surface: "#F0FDFA",
    },
    modules: ["appointments", "customers", "pets", "services", "billing", "staff-availability"],
    labels: {
      // Igual que el backend (App/core/giros.py): en veterinaria el cliente es el tutor de la mascota.
      customer: "Tutor",
      customers: "Tutores",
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
    role_permissions: {
      admin: {
        modules: ["appointments", "customers", "pets", "services", "billing", "staff-availability"],
        actions: ["read", "create", "update", "delete", "manage"],
      },
      staff: {
        modules: ["appointments", "customers", "pets", "services", "staff-availability"],
        actions: ["read", "create", "update"],
      },
      customer: {
        modules: ["appointments"],
        actions: ["read"],
      },
    },
  },
  "taller-mecanico": {
    tenant_id: "taller-mecanico",
    slug: "taller-mecanico",
    name: "Taller MotorLab",
    business_type: "auto_repair",
    theme: {
      primary: "#C2410C",
      secondary: "#1C1917",
      accent: "#FB923C",
      on_primary: "#ffffff",
      surface: "#FFF7ED",
    },
    modules: ["appointments", "customers", "vehicles", "orders", "billing", "staff-availability"],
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
    role_permissions: {
      admin: {
        modules: ["appointments", "customers", "vehicles", "orders", "billing", "staff-availability"],
        actions: ["read", "create", "update", "delete", "manage"],
      },
      staff: {
        modules: ["appointments", "customers", "vehicles", "orders", "staff-availability"],
        actions: ["read", "create", "update"],
      },
      customer: {
        modules: ["appointments"],
        actions: ["read"],
      },
    },
  },
};

const DEMO_PROFILES: Record<UserRole, AuthSession["user"]> = {
  admin: {
    id: "user-admin",
    name: "Ana Martínez",
    email: "admin@citaai.com",
    role: "admin",
    tenant_id: "",
  },
  staff: {
    id: "user-staff",
    name: "Carlos Rivera",
    email: "staff@citaai.com",
    role: "staff",
    tenant_id: "",
  },
  customer: {
    id: "user-customer",
    name: "Lucía Herrera",
    email: "cliente@citaai.com",
    role: "customer",
    tenant_id: "",
  },
};

/** Negocio demo tal como se sembró (la configuración guardada se aplica aparte). */
export function getMockTenantBase(tenantId: string): TenantConfig | null {
  return DEMO_TENANTS[tenantId] ?? null;
}

export async function fetchMockBootstrap(
  tenantId: string,
): Promise<BootstrapResponse> {
  await wait(420);

  const base = DEMO_TENANTS[tenantId];

  if (!base) {
    throw new TenantNotFoundError(tenantId);
  }
  const tenant = applyMockSettings(base);

  const role = readDemoRole();
  const profile = DEMO_PROFILES[role];

  return {
    tenant,
    session: {
      access_token: `demo.${tenantId}.${role}`,
      user: { ...profile, tenant_id: tenant.tenant_id },
    },
  };
}
