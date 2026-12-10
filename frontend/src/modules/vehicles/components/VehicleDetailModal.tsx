import { useEffect, useState } from "react";
import { Car, CircleAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { toApiError } from "@/utils/errors";
import { formatPhone } from "@/utils/format";
import { useSetVehicleActive, useVehicle, useVehicleOwners } from "../hooks";
import { vehicleTitle, type Vehicle } from "../types";

export interface VehicleDetailModalProps {
  /** Fila de la lista (se muestra mientras llega la ficha al día). `null` = cerrado. */
  vehicle: Vehicle | null;
  ownerLabel: string;
  /** Dar de baja y reactivar: `vehiculos:delete|restore`, solo admin por defecto. */
  canManageStatus: boolean;
  onClose: () => void;
  onEdit: (vehicle: Vehicle) => void;
  onStatusChanged: (message: string) => void;
}

export function VehicleDetailModal({ vehicle: snapshot, ownerLabel, canManageStatus, onClose, onEdit, onStatusChanged }: VehicleDetailModalProps) {
  const detail = useVehicle(snapshot?.id ?? null, snapshot);
  const vehicle = detail.data ?? snapshot;
  const owners = useVehicleOwners(vehicle ? [vehicle.customerId] : []);
  const setActive = useSetVehicleActive();
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  useEffect(() => {
    setConfirmDeactivate(false);
    setActive.reset();
    // Solo al cambiar de vehículo.
  }, [snapshot?.id]);

  if (!vehicle) return null;

  const owner = owners.byId.get(vehicle.customerId);
  const ownerMissing = owners.missing.has(vehicle.customerId);
  const statusError = setActive.isError ? toApiError(setActive.error).message : null;
  const label = ownerLabel.toLowerCase();

  async function toggleActive() {
    if (!vehicle) return;
    const next = !vehicle.active;
    try {
      const updated = await setActive.mutateAsync({ id: vehicle.id, active: next });
      setConfirmDeactivate(false);
      onStatusChanged(
        next
          ? `${vehicleTitle(updated)} está activo de nuevo.`
          : `${vehicleTitle(updated)} quedó dado de baja. Sus órdenes se conservan y se pueden consultar.`,
      );
    } catch {
      // El error se muestra abajo.
    }
  }

  return (
    <Modal
      open
      onClose={() => { if (!setActive.isPending) onClose(); }}
      title={vehicleTitle(vehicle)}
      description={vehicle.plates}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={setActive.isPending}>Cerrar</Button>
          <Button variant="outline" onClick={() => onEdit(vehicle)} disabled={setActive.isPending}>Editar</Button>
          {canManageStatus ? (
            <Button
              variant={vehicle.active ? "outline" : "primary"}
              onClick={() => (vehicle.active ? setConfirmDeactivate(true) : void toggleActive())}
              isLoading={setActive.isPending}
            >
              {vehicle.active ? "Dar de baja" : "Reactivar"}
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500">
            <Car className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-900">{vehicleTitle(vehicle)}</p>
            <p className="text-xs text-zinc-500">Placas {vehicle.plates}</p>
          </div>
          <div className="ml-auto">
            {vehicle.active ? <Badge tone="success">Activo</Badge> : <Badge tone="neutral">Dado de baja</Badge>}
          </div>
        </div>

        <dl className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">{ownerLabel}</dt>
            <dd className="mt-0.5 text-zinc-800">
              {owner?.name ?? (ownerMissing ? "No encontrado" : "…")}
              {owner ? <span className="ml-1 text-xs text-zinc-500">{formatPhone(owner.phone)}</span> : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">Kilometraje</dt>
            <dd className="mt-0.5 text-zinc-800">
              {typeof vehicle.mileage === "number" ? `${vehicle.mileage.toLocaleString("es-MX")} km` : "Sin registrar"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">Marca y modelo</dt>
            <dd className="mt-0.5 text-zinc-800">{vehicle.make} {vehicle.model}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">Año</dt>
            <dd className="mt-0.5 text-zinc-800">{vehicle.year}</dd>
          </div>
        </dl>

        {confirmDeactivate && vehicle.active ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
            <p className="flex items-start gap-2">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                El vehículo dejará de aparecer al abrir órdenes nuevas. No se puede dar de baja si tiene una orden abierta.
                Su historial se conserva y puedes reactivarlo cuando quieras.
              </span>
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setConfirmDeactivate(false)} disabled={setActive.isPending}>Cancelar</Button>
              <Button size="sm" variant="danger" onClick={() => void toggleActive()} isLoading={setActive.isPending}>Sí, dar de baja</Button>
            </div>
          </div>
        ) : null}

        {statusError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{statusError}</p>
        ) : null}

        <p className="text-xs text-zinc-500">
          Este vehículo pertenece a un {label}. Sus órdenes de trabajo se consultan en el módulo de órdenes.
        </p>
      </div>
    </Modal>
  );
}
