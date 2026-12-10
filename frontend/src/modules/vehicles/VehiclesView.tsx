import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, Car, CheckCircle2, Eye, Plus, Search, X } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatPhone } from "@/utils/format";
import { VehicleDetailModal } from "./components/VehicleDetailModal";
import { VehicleFormModal } from "./components/VehicleFormModal";
import { useVehicles, useVehicleOwners } from "./hooks";
import { vehicleTitle, type Vehicle } from "./types";

type Notice = { tone: "success" | "error"; text: string };
type StatusFilter = "active" | "inactive" | "all";

const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-MX");

/**
 * Vehículos del negocio (giro taller, spec 011). `?cliente=<clienteId>` filtra por propietario (lo usa el
 * detalle del cliente).
 */
export default function VehiclesView() {
  const { role } = useTenant();
  const t = useDynamicLabel();
  const [params, setParams] = useSearchParams();
  const customerFilter = params.get("cliente");
  // Dar de baja y reactivar: `vehiculos:delete|restore`, solo admin por defecto.
  const canManageStatus = role === "admin";

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("active");
  const [selected, setSelected] = useState<Vehicle | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const vehicles = useVehicles(customerFilter);
  const ownerIds = useMemo(
    () => [...(vehicles.data ?? []).map((v) => v.customerId), ...(customerFilter ? [customerFilter] : [])],
    [vehicles.data, customerFilter],
  );
  const owners = useVehicleOwners(ownerIds);

  const ownerLabel = t("customer", "Propietario");
  const vehicleLabel = t("subject", "Vehículo");
  const vehiclesLabel = "Vehículos";

  const counts = useMemo(() => {
    const list = vehicles.data ?? [];
    const active = list.filter((v) => v.active).length;
    return { active, inactive: list.length - active, all: list.length };
  }, [vehicles.data]);

  const rows = useMemo(() => {
    const q = fold(query.trim());
    return (vehicles.data ?? [])
      .filter((v) => (status === "all" ? true : status === "active" ? v.active : !v.active))
      .filter((v) => {
        if (!q) return true;
        const owner = owners.byId.get(v.customerId);
        return fold(`${vehicleTitle(v)} ${v.plates} ${owner?.name ?? ""}`).includes(q);
      });
  }, [vehicles.data, status, query, owners.byId]);

  function clearCustomerFilter() {
    const next = new URLSearchParams(params);
    next.delete("cliente");
    setParams(next, { replace: true });
  }

  function handleSaved(vehicle: Vehicle, created: boolean) {
    setFormOpen(false);
    setEditing(null);
    setNotice({
      tone: "success",
      text: created
        ? `${vehicleTitle(vehicle)} quedó registrado. Ya puedes abrir su orden de trabajo.`
        : `Cambios de ${vehicleTitle(vehicle)} guardados.`,
    });
    setSelected(vehicle);
  }

  const columns: DataTableColumn<Vehicle>[] = [
    {
      key: "vehicle",
      header: vehicleLabel,
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-500">
            <Car className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate font-medium text-zinc-900">
              {vehicleTitle(row)}
              {!row.active ? <Badge tone="neutral">Dado de baja</Badge> : null}
            </p>
            <p className="truncate text-xs text-zinc-500">Placas {row.plates}</p>
          </div>
        </div>
      ),
    },
    {
      key: "owner",
      header: ownerLabel,
      render: (row) => {
        const owner = owners.byId.get(row.customerId);
        return (
          <div className="min-w-0">
            <p className="truncate text-zinc-700">
              {owner?.name ?? (owners.missing.has(row.customerId) ? "—" : "…")}
            </p>
            {owner ? <p className="truncate text-xs tabular-nums text-zinc-500">{formatPhone(owner.phone)}</p> : null}
          </div>
        );
      },
    },
    {
      key: "mileage",
      header: "Kilometraje",
      render: (row) => (
        <span className="text-zinc-600">
          {typeof row.mileage === "number" ? `${row.mileage.toLocaleString("es-MX")} km` : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Ficha",
      align: "right",
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelected(row)}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <Eye className="h-3.5 w-3.5" /> Abrir
        </button>
      ),
    },
  ];

  const ownersText = ownerLabel.toLowerCase();
  const emptyMessage = vehicles.isLoading
    ? "Cargando vehículos..."
    : query.trim()
      ? `No encontramos vehículos con "${query.trim()}".`
      : status === "inactive"
        ? "No hay vehículos dados de baja."
        : customerFilter
          ? `Este ${ownersText} aún no tiene vehículos. Registra el primero.`
          : "Aún no tienes vehículos. Registra el primero.";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Taller</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{vehiclesLabel}</h1>
          <p className="mt-1 text-sm text-zinc-500">Vehículos de cada {ownersText}: placas, modelo y kilometraje.</p>
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }} leftIcon={<Plus className="h-4 w-4" />} className="self-start">
          Registrar vehículo
        </Button>
      </div>

      {notice ? (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm",
            notice.tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700",
          )}
        >
          {notice.tone === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <p className="min-w-0 flex-1">{notice.text}</p>
          <button type="button" onClick={() => setNotice(null)} className="rounded p-0.5 opacity-70 hover:opacity-100" aria-label="Cerrar aviso">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {customerFilter ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-600">
          <span>Vehículos de</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white py-1 pl-3 pr-1 font-medium text-zinc-900">
            {owners.byId.get(customerFilter)?.name ?? (owners.missing.has(customerFilter) ? `${ownerLabel} no encontrado` : "…")}
            <button type="button" onClick={clearCustomerFilter} className="rounded-full p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Quitar filtro">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
      ) : null}

      <Card className="border-zinc-200 shadow-none">
        <CardHeader className="gap-4 border-zinc-200">
          <div>
            <CardTitle className="text-zinc-900">{status === "inactive" ? "Dados de baja" : status === "all" ? "Todos" : "Activos"}</CardTitle>
            <p className="mt-1 text-xs text-zinc-500">
              {vehicles.isLoading ? "…" : `${rows.length} de ${counts[status]} ${counts[status] === 1 ? "registro" : "registros"}`}
            </p>
          </div>
          <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex-1">
              <Input
                placeholder={`Buscar por placas, modelo o ${ownersText}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label="Buscar vehículos"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
              aria-label="Mostrar"
              className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
            >
              <option value="active">Activos ({counts.active})</option>
              <option value="inactive">Dados de baja ({counts.inactive})</option>
              <option value="all">Todos ({counts.all})</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {vehicles.isError ? (
            <ErrorState
              title="No pudimos cargar tus vehículos"
              message={toApiError(vehicles.error).message}
              onRetry={() => void vehicles.refetch()}
            />
          ) : (
            <DataTable columns={columns} data={rows} getRowId={(row) => row.id} emptyMessage={emptyMessage} />
          )}
        </CardContent>
      </Card>

      {selected ? (
        <VehicleDetailModal
          vehicle={selected}
          ownerLabel={ownerLabel}
          canManageStatus={canManageStatus}
          onClose={() => setSelected(null)}
          onEdit={(vehicle) => { setSelected(null); setEditing(vehicle); setFormOpen(true); }}
          onStatusChanged={(text) => { setSelected(null); setNotice({ tone: "success", text }); }}
        />
      ) : null}

      <VehicleFormModal
        open={formOpen}
        vehicle={editing}
        initialCustomerId={customerFilter}
        ownerLabel={ownerLabel}
        onClose={() => {
          // Si venía de la ficha, se regresa a ella.
          if (editing) setSelected(editing);
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />
    </div>
  );
}
