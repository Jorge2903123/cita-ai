import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, ClipboardList, Eye, Plus, Search, X } from "lucide-react";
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
import { formatCurrency, formatDate } from "@/utils/format";
import { useVehicleOwners, useVehicles } from "@/modules/vehicles/hooks";
import { vehicleTitle } from "@/modules/vehicles/types";
import { OrderDetailModal } from "./components/OrderDetailModal";
import { OrderFormModal } from "./components/OrderFormModal";
import { useOrders } from "./hooks";
import { ORDER_STATUSES, ORDER_STATUS_LABELS, ORDER_STATUS_TONES, type OrderStatus, type WorkOrder } from "./types";

type Notice = { tone: "success" | "error"; text: string };

const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-MX");

/** Órdenes de trabajo del taller (spec 011): etapas, refacciones, mano de obra y saldo. */
export default function OrdersView() {
  const { tenant } = useTenant();
  const t = useDynamicLabel();
  const ownerLabel = t("customer", "Propietario");

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<OrderStatus | "all">("all");
  const [vehicleId, setVehicleId] = useState("");
  const [selected, setSelected] = useState<WorkOrder | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const orders = useOrders();
  const vehicles = useVehicles();
  const owners = useVehicleOwners((vehicles.data ?? []).map((v) => v.customerId));

  const vehicleById = useMemo(() => {
    const map = new Map((vehicles.data ?? []).map((v) => [v.id, v]));
    return map;
  }, [vehicles.data]);

  const counts = useMemo(() => {
    const list = orders.data ?? [];
    const base: Record<string, number> = { all: list.length };
    for (const s of ORDER_STATUSES) base[s] = list.filter((o) => o.status === s).length;
    return base;
  }, [orders.data]);

  const rows = useMemo(() => {
    const q = fold(query.trim());
    return (orders.data ?? [])
      .filter((o) => status === "all" || o.status === status)
      .filter((o) => !vehicleId || o.vehicleId === vehicleId)
      .filter((o) => {
        if (!q) return true;
        const v = vehicleById.get(o.vehicleId);
        const owner = v ? owners.byId.get(v.customerId) : undefined;
        const haystack = [o.id, v ? vehicleTitle(v) : "", v?.plates ?? "", owner?.name ?? ""].join(" ");
        return fold(haystack).includes(q);
      });
  }, [orders.data, status, vehicleId, query, vehicleById, owners.byId]);

  function handleCreated(message: string) {
    setFormOpen(false);
    setNotice({ tone: "success", text: message });
  }

  const columns: DataTableColumn<WorkOrder>[] = [
    {
      key: "order",
      header: "Orden",
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-500">
            <ClipboardList className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-zinc-900">#{row.id}</p>
            <p className="truncate text-xs text-zinc-500">{row.createdAt ? formatDate(row.createdAt.slice(0, 10)) : "—"}</p>
          </div>
        </div>
      ),
    },
    {
      key: "vehicle",
      header: "Vehículo",
      render: (row) => {
        const v = vehicleById.get(row.vehicleId);
        const owner = v ? owners.byId.get(v.customerId) : undefined;
        return (
          <div className="min-w-0">
            <p className="truncate text-zinc-700">{v ? `${vehicleTitle(v)} · ${v.plates}` : "—"}</p>
            {owner ? <p className="truncate text-xs text-zinc-500">{owner.name}</p> : null}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Etapa",
      render: (row) => <Badge tone={ORDER_STATUS_TONES[row.status]}>{ORDER_STATUS_LABELS[row.status]}</Badge>,
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (row) => <span className="tabular-nums text-zinc-700">{formatCurrency(row.totalMxn)}</span>,
    },
    {
      key: "balance",
      header: "Saldo",
      align: "right",
      render: (row) => (
        <span className={cn("tabular-nums", row.balanceMxn > 0 ? "font-medium text-amber-700" : "text-zinc-500")}>
          {formatCurrency(row.balanceMxn)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Detalle",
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

  const emptyMessage = orders.isLoading
    ? "Cargando órdenes..."
    : query.trim()
      ? `No encontramos órdenes con "${query.trim()}".`
      : vehicleId
        ? "Este vehículo no tiene órdenes."
        : status !== "all"
          ? `No hay órdenes en la etapa "${ORDER_STATUS_LABELS[status]}".`
          : "Aún no tienes órdenes. Abre la primera con un vehículo registrado.";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{tenant?.name ?? "Taller"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">Órdenes de trabajo</h1>
          <p className="mt-1 text-sm text-zinc-500">Recibido, diagnóstico, reparación y entrega, con refacciones y saldo.</p>
        </div>
        <Button onClick={() => setFormOpen(true)} leftIcon={<Plus className="h-4 w-4" />} className="self-start">
          Nueva orden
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

      <Card className="border-zinc-200 shadow-none">
        <CardHeader className="gap-4 border-zinc-200">
          <div>
            <CardTitle className="text-zinc-900">Órdenes</CardTitle>
            <p className="mt-1 text-xs text-zinc-500">
              {orders.isLoading ? "…" : `${rows.length} de ${counts.all} ${counts.all === 1 ? "orden" : "órdenes"}`}
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:max-w-2xl sm:flex-row sm:items-center">
            <div className="flex-1">
              <Input
                placeholder={`Buscar por orden, placas o ${ownerLabel.toLowerCase()}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label="Buscar órdenes"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as OrderStatus | "all")}
              aria-label="Etapa"
              className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
            >
              <option value="all">Todas las etapas ({counts.all})</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>{ORDER_STATUS_LABELS[s]} ({counts[s] ?? 0})</option>
              ))}
            </select>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              aria-label="Vehículo"
              className="h-10 max-w-[220px] rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
            >
              <option value="">Todos los vehículos</option>
              {(vehicles.data ?? []).map((v) => (
                <option key={v.id} value={v.id}>{vehicleTitle(v)} · {v.plates}</option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {orders.isError ? (
            <ErrorState
              title="No pudimos cargar tus órdenes"
              message={toApiError(orders.error).message}
              onRetry={() => void orders.refetch()}
            />
          ) : (
            <DataTable columns={columns} data={rows} getRowId={(row) => row.id} emptyMessage={emptyMessage} />
          )}
        </CardContent>
      </Card>

      {selected ? <OrderDetailModal order={selected} onClose={() => setSelected(null)} /> : null}

      <OrderFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={handleCreated}
      />
    </div>
  );
}
