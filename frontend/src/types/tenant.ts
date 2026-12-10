export const USER_ROLES = ["admin", "staff", "customer"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const MODULE_SLUGS = [
  "appointments",
  "customers",
  "pets",
  "vehicles",
  "orders",
  "services",
  "billing",
  "staff-availability",
] as const;

export type ModuleSlug = (typeof MODULE_SLUGS)[number];

export type BusinessType =
  | "barbershop"
  | "veterinary"
  | "auto_repair"
  | "clinic"
  | "beauty_salon"
  | "other";

export type PermissionAction =
  | "read"
  | "create"
  | "update"
  | "delete"
  | "manage";

export interface TenantTheme {
  primary: string;
  secondary: string;
  accent?: string;
  on_primary?: string;
  surface?: string;
}

export interface TenantLabels {
  customer?: string;
  customers?: string;
  customer_plural?: string;
  professional?: string;
  professionals?: string;
  item?: string;
  items?: string;
  appointment?: string;
  appointments?: string;
  service?: string;
  services?: string;
  billing?: string;
  [key: string]: string | undefined;
}

export interface RolePermission {
  modules: ModuleSlug[];
  actions: PermissionAction[];
}

export type RolePermissions = Partial<Record<UserRole, RolePermission>>;

export interface TenantConfig {
  tenant_id: string;
  slug?: string;
  name: string;
  business_type: BusinessType;
  /** Zona horaria IANA del negocio. "Hoy" y las franjas de la agenda se calculan en ella, no en la del navegador. */
  time_zone?: string;
  logo_url?: string;
  theme: TenantTheme;
  modules: ModuleSlug[];
  labels: TenantLabels;
  role_permissions: RolePermissions;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  /** Slug del negocio de la sesión. El backend saca el negocio del token, no de este campo. */
  tenant_id: string;
  /** Profesional ligado al usuario staff (sus citas). `null` si no tiene. */
  professional_id?: string | null;
  avatar_url?: string;
}

export interface AuthSession {
  access_token: string;
  user: AuthUser;
}

export interface BootstrapResponse {
  tenant: TenantConfig;
  /** Solo en modo mock: el backend real nunca manda sesión en el bootstrap. */
  session?: AuthSession;
}

export type LabelKey = Extract<keyof TenantLabels, string>;

export const DEFAULT_LABELS: Record<
  "customer" | "customers" | "professional" | "item" | "appointment" | "service" | "billing",
  string
> = {
  customer: "Cliente",
  customers: "Clientes",
  professional: "Profesional",
  item: "Registro",
  appointment: "Cita",
  service: "Servicio",
  billing: "Cobros",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  staff: "Staff",
  customer: "Cliente",
};
