// Vehículos del taller (spec 011). Las vistas solo ven estos tipos, nunca el contrato.

export interface Vehicle {
  id: string;
  /** Cliente propietario. */
  customerId: string;
  make: string;
  model: string;
  year: number;
  /** Normalizadas: mayúsculas, sin espacios ni guiones. Únicas por negocio. */
  plates: string;
  mileage?: number;
  /** Baja lógica: sus órdenes se conservan y se pueden consultar. */
  active: boolean;
}

export interface VehicleInput {
  customerId: string;
  make: string;
  model: string;
  year: number;
  plates: string;
  mileage: number | null;
}

/** Límites del contrato (`VehiculoEntrada`). */
export const VEHICLE_LIMITS = {
  make: 60,
  model: 60,
  plates: 15,
  minYear: 1900,
  maxYear: 2100,
} as const;

/** Mayúsculas, sin espacios ni guiones: la misma normalización del backend. */
export function normalizePlates(value: string): string {
  return value.toLocaleUpperCase("es-MX").replace(/[\s-]/g, "");
}

export function vehicleTitle(vehicle: Pick<Vehicle, "make" | "model" | "year">): string {
  return [vehicle.make, vehicle.model, String(vehicle.year)].filter(Boolean).join(" ");
}
