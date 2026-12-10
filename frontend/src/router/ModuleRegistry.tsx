import {
  lazy,
  type ComponentType,
  type LazyExoticComponent,
} from "react";
import {
  CalendarClock,
  CalendarDays,
  Car,
  ClipboardList,
  PawPrint,
  ReceiptText,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { ModuleSlug } from "@/types/tenant";
import { isModuleSlug } from "@/utils/tenant";

export interface ModuleDefinition {
  slug: ModuleSlug;
  labelKey: string;
  /** Si el negocio no trae esa etiqueta (p. ej. `items` solo existe en los giros con "sujeto"). */
  labelFallback?: string;
  description: string;
  icon: LucideIcon;
  component: LazyExoticComponent<ComponentType>;
}

export const MODULE_REGISTRY: Record<ModuleSlug, ModuleDefinition> = {
  appointments: {
    slug: "appointments",
    labelKey: "appointments",
    description: "Agenda, confirma y da seguimiento a tus reservaciones.",
    icon: CalendarDays,
    component: lazy(() => import("@/modules/appointments/AppointmentsView")),
  },
  customers: {
    slug: "customers",
    labelKey: "customers",
    description: "Directorio central con información dinámica por negocio.",
    icon: Users,
    component: lazy(() => import("@/modules/customers/CustomersView")),
  },
  pets: {
    slug: "pets",
    labelKey: "items",
    labelFallback: "Mascotas",
    description: "Ficha, tutores y expediente clínico: visitas, vacunas y notas.",
    icon: PawPrint,
    component: lazy(() => import("@/modules/pets/PetsView")),
  },
  vehicles: {
    slug: "vehicles",
    labelKey: "items",
    labelFallback: "Vehículos",
    description: "Vehículos de cada propietario: placas, modelo y kilometraje.",
    icon: Car,
    component: lazy(() => import("@/modules/vehicles/VehiclesView")),
  },
  orders: {
    slug: "orders",
    labelKey: "orders",
    labelFallback: "Órdenes de trabajo",
    description: "Órdenes por etapas con refacciones, mano de obra y saldo.",
    icon: ClipboardList,
    component: lazy(() => import("@/modules/orders/OrdersView")),
  },
  services: {
    slug: "services",
    labelKey: "services",
    description: "Catálogo de servicios, duraciones y precios.",
    icon: Wrench,
    component: lazy(() => import("@/modules/services/ServicesView")),
  },
  billing: {
    slug: "billing",
    labelKey: "billing",
    description: "Caja, ingresos y transacciones del negocio.",
    icon: ReceiptText,
    component: lazy(() => import("@/modules/billing/BillingView")),
  },
  "staff-availability": {
    slug: "staff-availability",
    labelKey: "availability",
    description: "Disponibilidad y acceso rápido del personal.",
    icon: CalendarClock,
    component: lazy(() => import("@/modules/staff/StaffAvailabilityView")),
  },
};

export function getModuleDefinition(
  slug: string,
): ModuleDefinition | null {
  return isModuleSlug(slug) ? MODULE_REGISTRY[slug] : null;
}
