import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toVehicleField } from "@/api/adapters/vehicles";
import { toApiError } from "@/utils/errors";
import { toUpperText } from "@/utils/forms";
import { useCreateVehicle, useUpdateVehicle } from "../hooks";
import { VEHICLE_LIMITS, type Vehicle, type VehicleInput } from "../types";
import { OwnerPicker } from "./OwnerPicker";

export interface VehicleFormModalProps {
  open: boolean;
  /** Editar. `null` = alta. */
  vehicle: Vehicle | null;
  /** Alta desde un cliente: ya viene elegido. */
  initialCustomerId?: string | null;
  ownerLabel: string;
  onClose: () => void;
  onSaved: (vehicle: Vehicle, created: boolean) => void;
}

type FieldKey = "customerId" | "make" | "model" | "year" | "plates" | "mileage";
type FieldErrors = Partial<Record<FieldKey, string>>;

/** Alta o edición de un vehículo (spec 011). */
export function VehicleFormModal({ open, vehicle, initialCustomerId = null, ownerLabel, onClose, onSaved }: VehicleFormModalProps) {
  const create = useCreateVehicle();
  const update = useUpdateVehicle();
  const saving = create.isPending || update.isPending;
  const isEdit = Boolean(vehicle);
  const label = ownerLabel.toLowerCase();

  const [customerId, setCustomerId] = useState<string | null>(null);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [plates, setPlates] = useState("");
  const [mileage, setMileage] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCustomerId(vehicle?.customerId ?? initialCustomerId ?? null);
    setMake(vehicle?.make ?? "");
    setModel(vehicle?.model ?? "");
    setYear(vehicle ? String(vehicle.year) : "");
    setPlates(vehicle?.plates ?? "");
    setMileage(vehicle && typeof vehicle.mileage === "number" ? String(vehicle.mileage) : "");
    setErrors({});
    setFormError(null);
    create.reset();
    update.reset();
    // Solo al abrir.
  }, [open, vehicle?.id, initialCustomerId]);

  function clear(key: FieldKey) {
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFormError(null);
  }

  function applyApiError(error: unknown) {
    const apiError = toApiError(error);
    const fields: FieldErrors = {};
    for (const [field, message] of Object.entries(apiError.fields ?? {})) {
      const key = toVehicleField(field) as FieldKey;
      if (["customerId", "make", "model", "year", "plates", "mileage"].includes(key)) fields[key] = message;
    }
    if (apiError.status === 404 && !fields.customerId) {
      fields.customerId = `Ese ${label} ya no existe. Elige otro.`;
    }
    setErrors(fields);
    setFormError(Object.keys(fields).length > 0 ? null : apiError.message);
  }

  async function submit() {
    const next: FieldErrors = {};
    const yearNum = Number(year);
    const mileageNum = mileage.trim() ? Number(mileage) : null;
    if (!customerId) next.customerId = `Elige al ${label}.`;
    if (!make.trim()) next.make = "Escribe la marca.";
    if (!model.trim()) next.model = "Escribe el modelo.";
    if (!Number.isInteger(yearNum) || yearNum < VEHICLE_LIMITS.minYear || yearNum > VEHICLE_LIMITS.maxYear) {
      next.year = `Escribe un año entre ${VEHICLE_LIMITS.minYear} y ${VEHICLE_LIMITS.maxYear}.`;
    }
    if (!plates.trim()) next.plates = "Escribe las placas.";
    if (mileageNum !== null && (!Number.isInteger(mileageNum) || mileageNum < 0)) {
      next.mileage = "Escribe el kilometraje en números enteros (o déjalo vacío).";
    }
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    const input: VehicleInput = {
      customerId: customerId ?? "",
      make,
      model,
      year: yearNum,
      plates,
      mileage: mileageNum,
    };

    try {
      if (vehicle) {
        const saved = await update.mutateAsync({ current: vehicle, input });
        onSaved(saved, false);
      } else {
        const saved = await create.mutateAsync(input);
        onSaved(saved, true);
      }
    } catch (error) {
      applyApiError(error);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => { if (!saving) onClose(); }}
      title={isEdit ? "Editar vehículo" : "Registrar vehículo"}
      description={isEdit ? "Datos del vehículo y su propietario." : "Con la ficha del vehículo podrás abrir sus órdenes de trabajo."}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={saving}>{isEdit ? "Guardar" : "Registrar vehículo"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <OwnerPicker
          value={customerId}
          onChange={(id) => { setCustomerId(id); clear("customerId"); }}
          ownerLabel={ownerLabel}
          error={errors.customerId}
          disabled={saving}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Marca"
            value={make}
            maxLength={VEHICLE_LIMITS.make}
            onChange={(e) => { setMake(toUpperText(e.target.value)); clear("make"); }}
            placeholder="NISSAN"
            error={errors.make}
          />
          <Input
            label="Modelo"
            value={model}
            maxLength={VEHICLE_LIMITS.model}
            onChange={(e) => { setModel(toUpperText(e.target.value)); clear("model"); }}
            placeholder="VERSA"
            error={errors.model}
          />
          <Input
            label="Año"
            type="number"
            inputMode="numeric"
            value={year}
            min={VEHICLE_LIMITS.minYear}
            max={VEHICLE_LIMITS.maxYear}
            onChange={(e) => { setYear(e.target.value); clear("year"); }}
            placeholder="2021"
            error={errors.year}
          />
          <Input
            label="Placas"
            value={plates}
            maxLength={VEHICLE_LIMITS.plates}
            onChange={(e) => { setPlates(toUpperText(e.target.value)); clear("plates"); }}
            placeholder="ABC1234"
            error={errors.plates}
            hint={errors.plates ? undefined : "Se guardan en mayúsculas y sin espacios ni guiones."}
          />
          <Input
            label="Kilometraje (opcional)"
            type="number"
            inputMode="numeric"
            value={mileage}
            min={0}
            onChange={(e) => { setMileage(e.target.value); clear("mileage"); }}
            placeholder="42500"
            error={errors.mileage}
          />
        </div>

        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
