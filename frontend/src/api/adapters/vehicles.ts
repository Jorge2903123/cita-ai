// Traducción del contrato v1 de vehículos (spec 011) a los tipos internos. Funciones puras.

import type { Vehicle, VehicleInput } from "@/modules/vehicles/types";
import { normalizePlates } from "@/modules/vehicles/types";
import type { VehiculoCambioV1, VehiculoEntradaV1, VehiculoV1 } from "@/types/api";

export function toVehicle(vehiculo: VehiculoV1): Vehicle {
  return {
    id: String(vehiculo.id),
    customerId: String(vehiculo.clienteId),
    make: vehiculo.marca,
    model: vehiculo.modelo,
    year: vehiculo.anio,
    plates: vehiculo.placas,
    ...(typeof vehiculo.kilometraje === "number" ? { mileage: vehiculo.kilometraje } : {}),
    active: vehiculo.activo,
  };
}

export function toVehiculoEntrada(input: VehicleInput): VehiculoEntradaV1 {
  return {
    clienteId: Number(input.customerId),
    marca: input.make.trim(),
    modelo: input.model.trim(),
    anio: input.year,
    placas: normalizePlates(input.plates),
    kilometraje: input.mileage,
  };
}

/** Solo lo que cambió. `null` si no cambió nada (`VehiculoCambio` exige al menos un campo). */
export function toVehiculoCambio(current: Vehicle, input: VehicleInput): VehiculoCambioV1 | null {
  const body: VehiculoCambioV1 = {};
  const make = input.make.trim();
  const model = input.model.trim();
  const plates = normalizePlates(input.plates);
  const mileage = input.mileage;
  if (input.customerId !== current.customerId) body.clienteId = Number(input.customerId);
  if (make !== current.make) body.marca = make;
  if (model !== current.model) body.modelo = model;
  if (input.year !== current.year) body.anio = input.year;
  if (plates !== current.plates) body.placas = plates;
  if (mileage !== (current.mileage ?? null)) body.kilometraje = mileage;
  return Object.keys(body).length > 0 ? body : null;
}

/** Campo del 422 (`details.campos`) → campo del formulario. */
export function toVehicleField(apiField: string): string {
  const root = apiField.split(".")[0] ?? apiField;
  const map: Record<string, string> = {
    clienteId: "customerId",
    marca: "make",
    modelo: "model",
    anio: "year",
    placas: "plates",
    kilometraje: "mileage",
  };
  return map[root] ?? root;
}
