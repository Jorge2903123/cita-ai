import { useMemo, useState } from "react";
import { AlertCircle, Building2, CheckCircle2, Eye, Plus, Search, X } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import { cn } from "@/utils/cn";
import { APP_ENV } from "@/config/env";
import { toApiError } from "@/utils/errors";
import { minutesToLabel } from "@/utils/forms";
import { BusinessDetailModal } from "./components/BusinessDetailModal";
import { BusinessFormModal } from "./components/BusinessFormModal";
import { useBusinesses } from "./hooks";
import { GIRO_LABELS, type Business } from "./types";

type Notice = { tone: "success" | "error"; text: string };
type StatusFilter = "all" | "active" | "inactive";

const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-MX");

/** Consola de superadmin: negocios de la plataforma (spec 012). */
export default function BusinessesView() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [selected, setSelected] = useState<Business | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Business | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const businesses = useBusinesses();

  const counts = useMemo(() => {
    const list = businesses.data ?? [];
    const active = list.filter((b) => b.active).length;
    return { active, inactive: list.length - active, all: list.length };
  }, [businesses.data]);

  const rows = useMemo(() => {
    const q = fold(query.trim());
    return (businesses.data ?? [])
      .filter((b) => (status === "all" ? true : status === "active" ? b.active : !b.active))
      .filter((b) => {
        if (!q) return true;
        return fold(`${b.name} ${b.slug} ${GIRO_LABELS[b.giro]} ${b.timeZone}`).includes(q);
      });
  }, [businesses.data, status, query]);

  function handleSaved(business: Business, created: boolean) {
    setFormOpen(false);
    setEditing(null);
    setNotice({
      tone: "success",
      text: created
        ? `${business.name} quedó creado.${
            APP_ENV.useMockApi
              ? " (Modo demo: el dashboard del negocio nuevo no está simulado.)"
              : ` Su administrador ya puede iniciar sesión en /t/${business.slug}.`
          }`
        : `Cambios de ${business.name} guardados.`,
    });
    setSelected(business);
  }

  const columns: DataTableColumn<Business>[] = [
    {
      key: "business",
      header: "Negocio",
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-500">
            <Building2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-zinc-900">{row.name}</p>
            <p className="truncate font-mono text-[11px] text-zinc-500">/t/{row.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: "giro",
      header: "Giro",
      render: (row) => <Badge tone="info">{GIRO_LABELS[row.giro]}</Badge>,
    },
    {
      key: "timeZone",
      header: "Zona horaria",
      render: (row) => <span className="text-zinc-600">{row.timeZone}</span>,
    },
    {
      key: "cutoff",
      header: "Anticipación",
      render: (row) => <span className="text-zinc-600">{minutesToLabel(row.changeCutoffMin)}</span>,
    },
    {
      key: "status",
      header: "Estado",
      render: (row) => (
        <Badge tone={row.active ? "success" : "neutral"} dot>
          {row.active ? "Activo" : "Suspendido"}
        </Badge>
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

  const emptyMessage = query.trim()
    ? `No encontramos negocios con "${query.trim()}".`
    : status === "inactive"
      ? "No hay negocios suspendidos."
      : status === "active"
        ? "No hay negocios activos. Da de alta el primero."
        : "Aún no hay negocios en la plataforma. Da de alta el primero.";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Plataforma</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">Negocios</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Alta, configuración y suspensión. Sin ver clientes, citas ni cobros de cada negocio.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => { setEditing(null); setFormOpen(true); }}
          leftIcon={<Plus className="h-4 w-4" />}
          className="self-start"
        >
          Dar de alta negocio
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
            <CardTitle className="text-zinc-900">
              {status === "inactive" ? "Suspendidos" : status === "active" ? "Activos" : "Todos"}
            </CardTitle>
            <p className="mt-1 text-xs text-zinc-500">
              {businesses.isLoading ? "…" : `${rows.length} de ${counts[status]} ${counts[status] === 1 ? "negocio" : "negocios"}`}
            </p>
          </div>
          <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex-1">
              <Input
                placeholder="Buscar por nombre, dirección o giro..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label="Buscar negocios"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
              aria-label="Mostrar"
              className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-gray-500 focus:ring-2 focus:ring-gray-200"
            >
              <option value="all">Todos ({counts.all})</option>
              <option value="active">Activos ({counts.active})</option>
              <option value="inactive">Suspendidos ({counts.inactive})</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {businesses.isError ? (
            <ErrorState
              title="No pudimos cargar los negocios"
              message={toApiError(businesses.error).message}
              onRetry={() => void businesses.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              getRowId={(row) => row.slug}
              isLoading={businesses.isLoading}
              emptyMessage={emptyMessage}
            />
          )}
        </CardContent>
      </Card>

      {selected ? (
        <BusinessDetailModal
          business={selected}
          onClose={() => setSelected(null)}
          onEdit={(business) => { setSelected(null); setEditing(business); setFormOpen(true); }}
          onStatusChanged={(text) => { setSelected(null); setNotice({ tone: "success", text }); }}
        />
      ) : null}

      <BusinessFormModal
        open={formOpen}
        business={editing}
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
