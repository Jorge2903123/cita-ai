import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Eye, Plus, Search, X } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatPhone, getInitials } from "@/utils/format";
import { CustomerPetsSection } from "@/modules/pets/components/CustomerPetsSection";
import { CustomerVehiclesSection } from "@/modules/vehicles/components/CustomerVehiclesSection";
import { CustomerFormModal } from "./components/CustomerFormModal";
import { useCustomerDirectory, useSetCustomerActive } from "./hooks";
import { getMetadataFields, type CustomerRecord } from "./types";

type Notice = { tone: "success" | "error"; text: string };

export default function CustomersView() {
  const { tenant, role } = useTenant();
  const t = useDynamicLabel();
  // Desactivar y reactivar: permisos `clientes:delete` / `clientes:restore`, solo admin por defecto.
  const canManageStatus = role === "admin";

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [selected, setSelected] = useState<CustomerRecord | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const directory = useCustomerDirectory(debouncedQuery, !showInactive);
  const setActive = useSetCustomerActive();

  const items = useMemo(() => directory.data?.pages.flatMap((p) => p.items) ?? [], [directory.data]);
  const total = directory.data?.pages[0]?.total ?? 0;

  const customerLabel = t("customer", "Cliente");
  const customersLabel = t("customers", "Clientes");
  const itemLabel = t("item", "Registro");
  const metaFields = useMemo(
    () => getMetadataFields(tenant?.business_type, t("professional", "Profesional")),
    [tenant?.business_type, t],
  );

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(customer: CustomerRecord) {
    setSelected(null);
    setEditing(customer);
    setFormOpen(true);
  }

  function closeDetail() {
    setSelected(null);
    setConfirmDeactivate(false);
    setActive.reset();
  }

  function handleSaved(customer: CustomerRecord, created: boolean) {
    setFormOpen(false);
    setEditing(null);
    setNotice({ tone: "success", text: created ? `${customer.name} quedó registrado.` : `Cambios de ${customer.name} guardados.` });
  }

  function toggleActive(customer: CustomerRecord) {
    const nextActive = !customer.active;
    setActive.mutate(
      { id: customer.id, active: nextActive },
      {
        onSuccess: (updated) => {
          closeDetail();
          setNotice({
            tone: "success",
            text: nextActive
              ? `${updated.name} está activo de nuevo.`
              : `${updated.name} quedó desactivado. Sus ${t("appointments", "Citas").toLowerCase()} y cobros se conservan.`,
          });
        },
      },
    );
  }

  const columns: DataTableColumn<CustomerRecord>[] = [
    {
      key: "name",
      header: customerLabel,
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
            {getInitials(row.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-zinc-900">{row.name}</p>
            <p className="truncate text-xs text-zinc-500">{row.email ?? "Sin correo"}</p>
          </div>
        </div>
      ),
    },
    {
      key: "phone",
      header: "Teléfono",
      render: (row) => (
        <div>
          <p className="tabular-nums text-zinc-700">{formatPhone(row.phone)}</p>
          <p className={cn("text-[11px]", row.acceptsWhatsapp ? "text-emerald-700" : "text-zinc-400")}>
            {row.acceptsWhatsapp ? "Acepta WhatsApp" : "Sin WhatsApp"}
          </p>
        </div>
      ),
    },
    {
      key: "meta",
      header: itemLabel,
      render: (row) => {
        const [first, second] = metaFields;
        return (
          <div className="min-w-0">
            <p className="truncate text-zinc-800">{first ? row.metadata[first.key] || "—" : "—"}</p>
            {second ? <p className="truncate text-xs text-zinc-500">{second.label}: {row.metadata[second.key] || "—"}</p> : null}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Detalle",
      align: "right",
      render: (row) => (
        <button
          type="button"
          onClick={() => { setConfirmDeactivate(false); setSelected(row); }}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <Eye className="h-3.5 w-3.5" /> Ver
        </button>
      ),
    },
  ];

  const emptyMessage = directory.isLoading
    ? `Cargando ${customersLabel.toLowerCase()}...`
    : debouncedQuery
      ? `No encontramos ${customersLabel.toLowerCase()} con "${debouncedQuery}".`
      : showInactive
        ? `No hay ${customersLabel.toLowerCase()} desactivados.`
        : `Aún no tienes ${customersLabel.toLowerCase()}. Registra el primero.`;

  const loadError = directory.isError && items.length === 0 ? toApiError(directory.error) : null;
  const statusError = setActive.isError ? toApiError(setActive.error).message : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{tenant?.name ?? "Directorio"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{customersLabel}</h1>
          <p className="mt-1 text-sm text-zinc-500">Directorio operativo con datos clave por {customerLabel.toLowerCase()}.</p>
        </div>
        <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />} className="self-start">
          Registrar {customerLabel.toLowerCase()}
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
            <CardTitle className="text-zinc-900">{showInactive ? "Desactivados" : "Directorio"}</CardTitle>
            <p className="mt-1 text-xs text-zinc-500">
              {directory.isLoading ? "…" : `${items.length < total ? `${items.length} de ` : ""}${total} ${total === 1 ? "registro" : "registros"}`}
            </p>
          </div>
          <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex-1">
              <Input
                placeholder="Buscar por nombre o teléfono..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label={`Buscar ${customersLabel.toLowerCase()}`}
              />
            </div>
            {canManageStatus ? (
              <select
                value={showInactive ? "inactive" : "active"}
                onChange={(e) => setShowInactive(e.target.value === "inactive")}
                aria-label="Mostrar"
                className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
              >
                <option value="active">Activos</option>
                <option value="inactive">Desactivados</option>
              </select>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadError ? (
            <ErrorState
              title={`No pudimos cargar tus ${customersLabel.toLowerCase()}`}
              message={loadError.message}
              onRetry={() => void directory.refetch()}
            />
          ) : (
            <>
              <DataTable columns={columns} data={items} getRowId={(row) => row.id} emptyMessage={emptyMessage} />
              {directory.hasNextPage ? (
                <div className="border-t border-zinc-100 p-3 text-center">
                  <Button variant="outline" size="sm" onClick={() => void directory.fetchNextPage()} isLoading={directory.isFetchingNextPage}>
                    Cargar más
                  </Button>
                </div>
              ) : null}
              {directory.isError && items.length > 0 ? (
                <p className="border-t border-zinc-100 px-4 py-3 text-center text-xs text-rose-600">{toApiError(directory.error).message}</p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={closeDetail}
        title={selected?.name ?? customerLabel}
        description={`Detalle del ${customerLabel.toLowerCase()} y su ${itemLabel.toLowerCase()} asociado.`}
        size="lg"
        footer={
          selected ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div>
                {canManageStatus ? (
                  selected.active ? (
                    confirmDeactivate ? (
                      <Button variant="outline" onClick={() => toggleActive(selected)} isLoading={setActive.isPending} className="border-rose-200 text-rose-700 hover:bg-rose-50">
                        Sí, desactivar
                      </Button>
                    ) : (
                      <Button variant="ghost" onClick={() => setConfirmDeactivate(true)} className="text-rose-700">Desactivar</Button>
                    )
                  ) : (
                    <Button variant="outline" onClick={() => toggleActive(selected)} isLoading={setActive.isPending}>Reactivar</Button>
                  )
                ) : null}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={closeDetail}>Cerrar</Button>
                {selected.active ? <Button onClick={() => openEdit(selected)}>Editar</Button> : null}
              </div>
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-sm font-semibold text-zinc-700">{getInitials(selected.name)}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-zinc-900">{selected.name}</p>
                <p className="text-sm text-zinc-500">{selected.email ?? "Sin correo"}</p>
              </div>
              {!selected.active ? <Badge tone="neutral">Desactivado</Badge> : null}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Teléfono" value={formatPhone(selected.phone)} mono />
              <Field label="WhatsApp" value={selected.acceptsWhatsapp ? "Acepta mensajes" : "No acepta mensajes"} />
              {metaFields.map((field) => (
                <Field key={field.key} label={field.label} value={selected.metadata[field.key] || "—"} />
              ))}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Notas</p>
              <p className="mt-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-700">{selected.notes || "Sin notas registradas."}</p>
            </div>
            <CustomerPetsSection customerId={selected.id} />
            <CustomerVehiclesSection customerId={selected.id} />
            {confirmDeactivate && selected.active ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Ya no aparecerá en las búsquedas ni se le podrán agendar {t("appointments", "Citas").toLowerCase()}. Sus {t("appointments", "Citas").toLowerCase()} y cobros se conservan, y puedes reactivarlo cuando quieras.
              </p>
            ) : null}
            {statusError ? (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{statusError}</p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <CustomerFormModal
        open={formOpen}
        customer={editing}
        customerLabel={customerLabel}
        metaFields={metaFields}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSaved={handleSaved}
      />
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={cn("mt-1 text-sm text-zinc-800", mono && "tabular-nums")}>{value}</p>
    </div>
  );
}
