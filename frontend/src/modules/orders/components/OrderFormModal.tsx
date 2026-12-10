import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useAppointments } from "@/modules/appointments/hooks";
import { useStaffList } from "@/modules/staff/hooks";
import { useTenant } from "@/hooks/useTenant";
import { toApiError } from "@/utils/errors";
import { formatDate } from "@/utils/format";
import { getModulePath } from "@/utils/tenant";
import { addDays, todayInZone } from "@/utils/timezone";
import { useVehicles, useVehicleOwners } from "@/modules/vehicles/hooks";
import { vehicleTitle } from "@/modules/vehicles/types";
import { useCreateOrder } from "../hooks";

export interface OrderFormModalProps {
  open: boolean;
  /** Alta desde un vehículo: ya viene elegido. */
  initialVehicleId?: string | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const SELECT = "h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-400";

/** Alta de una orden de trabajo (spec 011). Nace en `recibido`; las líneas se agregan desde el detalle. */
export function OrderFormModal({ open, initialVehicleId = null, onClose, onSaved }: OrderFormModalProps) {
  const { tenant } = useTenant();
  const timeZone = tenant?.time_zone;
  const create = useCreateOrder();
  const vehicles = useVehicles(null, open);
  const staff = useStaffList();
  const today = todayInZone(timeZone);
  const range = useMemo(() => ({ from: addDays(today, -30), to: addDays(today, 30) }), [today]);
  const appointments = useAppointments(range, open);

  const activeVehicles = useMemo(() => (vehicles.data ?? []).filter((v) => v.active), [vehicles.data]);
  const owners = useVehicleOwners(activeVehicles.map((v) => v.customerId));

  const [vehicleId, setVehicleId] = useState<string>("");
  const [appointmentId, setAppointmentId] = useState<string>("");
  const [professionalId, setProfessionalId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setVehicleId(initialVehicleId ?? "");
    setAppointmentId("");
    setProfessionalId("");
    setError(null);
    create.reset();
    // Solo al abrir.
  }, [open, initialVehicleId]);

  const vehicle = activeVehicles.find((v) => v.id === vehicleId);
  const mechanicOptions = useMemo(() => (staff.data ?? []).filter((s) => s.active), [staff.data]);
  const appointmentOptions = useMemo(() => {
    if (!vehicle) return [];
    return (appointments.data ?? [])
      .filter((a) => a.customerId === vehicle.customerId && a.status !== "cancelled")
      .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
  }, [appointments.data, vehicle]);

  async function submit() {
    if (!vehicleId) {
      setError("Elige el vehículo que ingresa.");
      return;
    }
    setError(null);
    try {
      await create.mutateAsync({
        vehicleId,
        appointmentId: appointmentId || null,
        professionalId: professionalId || null,
      });
      const title = vehicle ? vehicleTitle(vehicle) : "El vehículo";
      onSaved(`Orden de ${title} abierta. Agrega refacciones y mano de obra.`);
    } catch (err) {
      const apiError = toApiError(err);
      const fields = apiError.fields ?? {};
      setError(
        fields.vehiculoId ?? fields.citaId ?? fields.profesionalId ?? Object.values(fields)[0] ?? apiError.message,
      );
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => { if (!create.isPending) onClose(); }}
      title="Nueva orden de trabajo"
      description="Elige el vehículo que ingresa. La orden nace en recibido."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={create.isPending}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={create.isPending} disabled={activeVehicles.length === 0}>Abrir orden</Button>
        </>
      }
    >
      <div className="space-y-4">
        {vehicles.isLoading ? (
          <p className="text-sm text-zinc-500">Cargando vehículos…</p>
        ) : activeVehicles.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
            No hay vehículos activos. Primero registra el vehículo en{" "}
            {tenant ? (
              <Link to={getModulePath(tenant, "vehicles")} className="font-medium underline">Vehículos</Link>
            ) : (
              "Vehículos"
            )}.
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="order-vehicle" className="mb-1.5 block text-sm font-medium text-zinc-700">Vehículo</label>
              <select
                id="order-vehicle"
                value={vehicleId}
                onChange={(e) => { setVehicleId(e.target.value); setAppointmentId(""); setError(null); }}
                className={SELECT}
                disabled={create.isPending}
              >
                <option value="">Elige el vehículo…</option>
                {activeVehicles.map((v) => {
                  const owner = owners.byId.get(v.customerId);
                  return (
                    <option key={v.id} value={v.id}>
                      {vehicleTitle(v)} · {v.plates}{owner ? ` · ${owner.name}` : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="order-appointment" className="mb-1.5 block text-sm font-medium text-zinc-700">
                Cita relacionada (opcional)
              </label>
              <select
                id="order-appointment"
                value={appointmentId}
                onChange={(e) => setAppointmentId(e.target.value)}
                className={SELECT}
                disabled={create.isPending || !vehicle}
              >
                <option value="">Sin cita</option>
                {appointmentOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {formatDate(a.date)} · {a.start} · {a.serviceName}
                  </option>
                ))}
              </select>
              {vehicle && appointmentOptions.length === 0 ? (
                <p className="mt-1.5 text-xs text-zinc-500">Este propietario no tiene citas cercanas. Puedes abrir la orden sin cita.</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="order-mechanic" className="mb-1.5 block text-sm font-medium text-zinc-700">
                Mecánico asignado (opcional)
              </label>
              <select
                id="order-mechanic"
                value={professionalId}
                onChange={(e) => setProfessionalId(e.target.value)}
                className={SELECT}
                disabled={create.isPending}
              >
                <option value="">Sin asignar</option>
                {mechanicOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.roleLabel ? ` · ${s.roleLabel}` : ""}</option>
                ))}
              </select>
            </div>
          </>
        )}

        {error ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
        ) : null}
      </div>
    </Modal>
  );
}
