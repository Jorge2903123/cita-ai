// Vehículos simulados. Imita las reglas de la API real (spec 011): propietario activo, placas normalizadas y
// únicas por negocio (409 PLACAS_DUPLICADAS), kilometraje ≥ 0 opcional, baja lógica (nunca se borra) y no se
// desactiva un vehículo con una orden no final (409 CONFLICTO). Vive en memoria hasta recargar.

import type { Vehicle, VehicleInput } from "@/modules/vehicles/types";
import { VEHICLE_LIMITS, normalizePlates } from "@/modules/vehicles/types";
import { ApiError } from "@/utils/errors";
import { getMockCustomers } from "./customers";
import { hasOpenMockOrdersForVehicle } from "./orders";

export interface MockVehiclesContext {
  tenantId: string;
}

interface State {
  vehicles: Vehicle[];
  sequence: number;
}

const stores = new Map<string, State>();

function seed(tenantId: string): State {
  const state: State = { vehicles: [], sequence: 100 };
  if (tenantId !== "taller-mecanico") return state;
  state.vehicles = [
    { id: "v1", customerId: "c1", make: "VOLKSWAGEN", model: "JETTA", year: 2019, plates: "PQR234A", mileage: 78500, active: true },
    { id: "v2", customerId: "c2", make: "NISSAN", model: "VERSA", year: 2021, plates: "TUV908B", mileage: 42100, active: true },
    { id: "v3", customerId: "c3", make: "TOYOTA", model: "COROLLA", year: 2018, plates: "JKL556C", mileage: 96300, active: true },
    { id: "v4", customerId: "c4", make: "MAZDA", model: "3", year: 2020, plates: "MNO771D", mileage: 61200, active: true },
    { id: "v5", customerId: "c5", make: "HONDA", model: "CIVIC", year: 2022, plates: "ABC102E", mileage: 28900, active: false },
  ];
  return state;
}

function state(tenantId: string): State {
  let current = stores.get(tenantId);
  if (!current) {
    current = seed(tenantId);
    stores.set(tenantId, current);
  }
  return current;
}

const notFound = () => new ApiError("No encontramos lo que buscas.", 404, "NO_ENCONTRADO");
const invalid = (fields: Record<string, string>) =>
  new ApiError("Revisa los datos marcados e intenta de nuevo.", 422, "VALIDACION_FALLIDA", fields);
const copy = (vehicle: Vehicle): Vehicle => ({ ...vehicle });
const byTitle = (a: Vehicle, b: Vehicle) =>
  `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`, "es-MX", { sensitivity: "base" }) ||
  a.id.localeCompare(b.id);

function nextId(s: State): string {
  s.sequence += 1;
  return `v${s.sequence}`;
}

function findVehicle(tenantId: string, id: string): Vehicle {
  const vehicle = state(tenantId).vehicles.find((v) => v.id === id);
  if (!vehicle) throw notFound();
  return vehicle;
}

function checkOwner(tenantId: string, customerId: string, fields: Record<string, string>) {
  const customer = getMockCustomers(tenantId).find((c) => c.id === customerId);
  if (!customer) throw notFound();
  if (!customer.active) fields.clienteId = "Ese cliente está desactivado; elige uno activo.";
}

function checkText(fields: Record<string, string>, key: string, value: string, max: number, label: string) {
  if (!value.trim()) fields[key] = `Escribe ${label}.`;
  else if (value.trim().length > max) fields[key] = `Usa ${max} caracteres o menos.`;
}

function checkPlatesUnique(tenantId: string, plates: string, currentId: string | null) {
  const duplicate = state(tenantId).vehicles.find((v) => v.id !== currentId && v.plates === plates);
  if (duplicate) {
    throw new ApiError("Ya existe un vehículo con esas placas.", 409, "PLACAS_DUPLICADAS", {
      placas: "Ya existe un vehículo con esas placas.",
    });
  }
}

function validate(tenantId: string, input: VehicleInput, currentId: string | null): void {
  const fields: Record<string, string> = {};
  checkText(fields, "marca", input.make, VEHICLE_LIMITS.make, "la marca");
  checkText(fields, "modelo", input.model, VEHICLE_LIMITS.model, "el modelo");
  if (!Number.isInteger(input.year) || input.year < VEHICLE_LIMITS.minYear || input.year > VEHICLE_LIMITS.maxYear) {
    fields.anio = `Escribe un año entre ${VEHICLE_LIMITS.minYear} y ${VEHICLE_LIMITS.maxYear}.`;
  }
  const plates = normalizePlates(input.plates);
  if (!plates) fields.placas = "Escribe las placas.";
  else if (plates.length > VEHICLE_LIMITS.plates) fields.placas = `Usa ${VEHICLE_LIMITS.plates} caracteres o menos.`;
  if (input.mileage !== null && (!Number.isInteger(input.mileage) || input.mileage < 0)) {
    fields.kilometraje = "Escribe el kilometraje en números enteros (o déjalo vacío).";
  }
  checkOwner(tenantId, input.customerId, fields);
  if (Object.keys(fields).length > 0) throw invalid(fields);
  checkPlatesUnique(tenantId, plates, currentId);
}

export function listMockVehicles(tenantId: string, customerId: string | null): Vehicle[] {
  return state(tenantId).vehicles
    .filter((v) => !customerId || v.customerId === customerId)
    .sort(byTitle)
    .map(copy);
}

export function getMockVehicle(tenantId: string, id: string): Vehicle {
  return copy(findVehicle(tenantId, id));
}

export function createMockVehicle(ctx: MockVehiclesContext, input: VehicleInput): Vehicle {
  validate(ctx.tenantId, input, null);
  const s = state(ctx.tenantId);
  const vehicle: Vehicle = {
    id: nextId(s),
    customerId: input.customerId,
    make: input.make.trim(),
    model: input.model.trim(),
    year: input.year,
    plates: normalizePlates(input.plates),
    ...(input.mileage !== null ? { mileage: input.mileage } : {}),
    active: true,
  };
  s.vehicles.push(vehicle);
  return copy(vehicle);
}

export function updateMockVehicle(ctx: MockVehiclesContext, id: string, input: VehicleInput): Vehicle {
  const vehicle = findVehicle(ctx.tenantId, id);
  validate(ctx.tenantId, input, id);
  vehicle.customerId = input.customerId;
  vehicle.make = input.make.trim();
  vehicle.model = input.model.trim();
  vehicle.year = input.year;
  vehicle.plates = normalizePlates(input.plates);
  if (input.mileage !== null) vehicle.mileage = input.mileage;
  else delete vehicle.mileage;
  return copy(vehicle);
}

export function setMockVehicleActive(tenantId: string, id: string, active: boolean): Vehicle {
  const vehicle = findVehicle(tenantId, id);
  if (!active && hasOpenMockOrdersForVehicle(tenantId, id)) {
    throw new ApiError("Este vehículo tiene una orden abierta. Termínala o cancélala antes de darlo de baja.", 409, "CONFLICTO");
  }
  vehicle.active = active;
  return copy(vehicle);
}
