import { useEffect, useMemo, useState } from "react";
import { Eye, Plus, Search } from "lucide-react";
import {
  createCustomer,
  listCustomers,
  updateCustomer,
} from "@/api/customers";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SkeletonLoader } from "@/components/ui/SkeletonLoader";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { toApiError } from "@/utils/errors";
import { formatDate, getInitials } from "@/utils/format";
import { toUpperText } from "@/utils/forms";
import { METADATA_FIELDS, type CustomerRecord } from "./types";

type CustomerFormErrors = {
  name?: string;
  phone?: string;
  email?: string;
};

function emptyForm(): CustomerRecord {
  return {
    id: "",
    name: "",
    phone: "",
    email: "",
    lastVisit: new Date().toISOString().slice(0, 10),
    notes: "",
    metadata: {},
  };
}

function normalizeCustomer(record: CustomerRecord): CustomerRecord {
  const metadataEntries = Object.entries(record.metadata).map(
    ([key, value]) => [key, toUpperText(value)] as const,
  );
  return {
    ...record,
    name: toUpperText(record.name.trim()),
    phone: record.phone.trim(),
    email: record.email?.trim() || undefined,
    notes: record.notes ? toUpperText(record.notes.trim()) : undefined,
    metadata: Object.fromEntries(metadataEntries),
  };
}

export default function CustomersView() {
  const { tenant, tenantId } = useTenant();
  const t = useDynamicLabel();
  const effectiveTenantId = tenantId ?? "barberia-elite";

  const [items, setItems] = useState<CustomerRecord[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<CustomerRecord | null>(null);
  const [openForm, setOpenForm] = useState(false);
  const [form, setForm] = useState<CustomerRecord>(emptyForm());
  const [errors, setErrors] = useState<CustomerFormErrors>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    setActionError(null);
    setSelected(null);
    setOpenForm(false);
    setForm(emptyForm());
    setErrors({});

    void listCustomers(effectiveTenantId)
      .then((data) => {
        if (!active) return;
        setItems(data);
      })
      .catch((caught) => {
        if (!active) return;
        setLoadError(toApiError(caught).message);
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [effectiveTenantId, reloadTick]);

  const customerLabel = t("customer", "Cliente");
  const customersLabel = t("customers", "Clientes");
  const itemLabel = t("item", "Registro");
  const metaFields = METADATA_FIELDS[effectiveTenantId] ?? [
    { key: "detail", label: "Detalle" },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((c) => {
      const haystack = [
        c.name,
        c.phone,
        c.email ?? "",
        c.notes ?? "",
        ...Object.values(c.metadata),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, query]);

  function openCreate() {
    setForm({
      ...emptyForm(),
      metadata: Object.fromEntries(metaFields.map((m) => [m.key, ""])),
    });
    setErrors({});
    setActionError(null);
    setOpenForm(true);
  }

  function validate(next: CustomerRecord): CustomerFormErrors {
    const nextErrors: CustomerFormErrors = {};
    if (!next.name.trim()) {
      nextErrors.name = `El nombre del ${customerLabel.toLowerCase()} es obligatorio.`;
    }
    if (!next.phone.trim()) nextErrors.phone = "El teléfono es obligatorio.";
    if (next.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email)) {
      nextErrors.email = "Ingresa un correo válido.";
    }
    return nextErrors;
  }

  async function saveCustomer() {
    const normalized = normalizeCustomer(form);
    const nextErrors = validate(normalized);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      if (form.id) {
        const updated = await updateCustomer(effectiveTenantId, form.id, {
          name: normalized.name,
          phone: normalized.phone,
          email: normalized.email,
          lastVisit: normalized.lastVisit,
          notes: normalized.notes,
          metadata: normalized.metadata,
        });
        setItems((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p)),
        );
      } else {
        const created = await createCustomer(effectiveTenantId, {
          name: normalized.name,
          phone: normalized.phone,
          email: normalized.email,
          lastVisit: normalized.lastVisit,
          notes: normalized.notes,
          metadata: normalized.metadata,
        });
        setItems((prev) => [created, ...prev]);
      }
      setOpenForm(false);
    } catch (caught) {
      setActionError(toApiError(caught).message);
    } finally {
      setIsSubmitting(false);
    }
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
            <p className="truncate text-xs text-zinc-500">
              {row.email ?? "Sin correo"}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "phone",
      header: "Teléfono",
      render: (row) => (
        <span className="tabular-nums text-zinc-700">{row.phone}</span>
      ),
    },
    {
      key: "meta",
      header: itemLabel,
      render: (row) => {
        const first = metaFields[0];
        const second = metaFields[1];
        return (
          <div className="min-w-0">
            <p className="truncate text-zinc-800">
              {first ? row.metadata[first.key] || "—" : "—"}
            </p>
            <p className="truncate text-xs text-zinc-500">
              {second
                ? `${second.label}: ${row.metadata[second.key] || "—"}`
                : "—"}
            </p>
          </div>
        );
      },
    },
    {
      key: "lastVisit",
      header: "Última visita",
      render: (row) => (
        <span className="tabular-nums text-zinc-700">
          {formatDate(row.lastVisit)}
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
          <Eye className="h-3.5 w-3.5" /> Ver
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {tenant?.name ?? "Directorio"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
            {customersLabel}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Directorio operativo con datos clave por{" "}
            {customerLabel.toLowerCase()}.
          </p>
        </div>
        <Button
          onClick={openCreate}
          leftIcon={<Plus className="h-4 w-4" />}
          className="self-start"
          disabled={isLoading}
        >
          Registrar {customerLabel.toLowerCase()}
        </Button>
      </div>

      {isLoading ? (
        <SkeletonLoader variant="table" />
      ) : loadError ? (
        <Card className="border-zinc-200 shadow-none">
          <ErrorState
            compact
            title={`No pudimos cargar ${customersLabel.toLowerCase()}`}
            message={loadError}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        </Card>
      ) : (
        <Card className="border-zinc-200 shadow-none">
          <CardHeader className="gap-4 border-zinc-200">
            <div>
              <CardTitle className="text-zinc-900">Directorio</CardTitle>
              <p className="mt-1 text-xs text-zinc-500">
                {filtered.length}{" "}
                {filtered.length === 1 ? "registro" : "registros"}
              </p>
            </div>
            <div className="w-full max-w-sm">
              <Input
                placeholder={`Buscar ${customersLabel.toLowerCase()}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label={`Buscar ${customersLabel.toLowerCase()}`}
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              columns={columns}
              data={filtered}
              getRowId={(row) => row.id}
              emptyMessage={`No hay ${customersLabel.toLowerCase()} para mostrar.`}
            />
          </CardContent>
        </Card>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? customerLabel}
        description={`Detalle del ${customerLabel.toLowerCase()} y su ${itemLabel.toLowerCase()} asociado.`}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setSelected(null)}>
            Cerrar
          </Button>
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-sm font-semibold text-zinc-700">
                {getInitials(selected.name)}
              </span>
              <div>
                <p className="font-medium text-zinc-900">{selected.name}</p>
                <p className="text-sm text-zinc-500">
                  {selected.email ?? "Sin correo"}
                </p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Teléfono" value={selected.phone} mono />
              <Field
                label="Última visita"
                value={formatDate(selected.lastVisit)}
                mono
              />
              {metaFields.map((field) => (
                <Field
                  key={field.key}
                  label={field.label}
                  value={selected.metadata[field.key] || "—"}
                />
              ))}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                Notas
              </p>
              <p className="mt-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-700">
                {selected.notes || "Sin notas registradas."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="neutral">
                {itemLabel}:{" "}
                {(metaFields[0]
                  ? selected.metadata[metaFields[0].key]
                  : undefined) || "—"}
              </Badge>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={openForm}
        onClose={() => setOpenForm(false)}
        title={`Registrar ${customerLabel.toLowerCase()}`}
        description="Captura rápida para operación diaria."
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setOpenForm(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button onClick={() => void saveCustomer()} isLoading={isSubmitting}>
              Guardar
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {actionError ? (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 sm:col-span-2"
            >
              {actionError}
            </p>
          ) : null}
          <Input
            label={`Nombre del ${customerLabel.toLowerCase()}`}
            value={form.name}
            onChange={(e) =>
              setForm((p) => ({ ...p, name: toUpperText(e.target.value) }))
            }
            error={errors.name}
            placeholder={`NOMBRE DEL ${customerLabel.toUpperCase()}`}
          />
          <Input
            label="Teléfono"
            value={form.phone}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            error={errors.phone}
            placeholder="55 0000 0000"
          />
          <Input
            label="Correo (opcional)"
            type="email"
            value={form.email ?? ""}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            error={errors.email}
            placeholder="correo@ejemplo.com"
          />
          <Input
            label="Última visita"
            type="date"
            value={form.lastVisit}
            onChange={(e) =>
              setForm((p) => ({ ...p, lastVisit: e.target.value }))
            }
          />
          {metaFields.map((field) => (
            <Input
              key={field.key}
              label={field.label}
              value={form.metadata[field.key] ?? ""}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  metadata: {
                    ...p.metadata,
                    [field.key]: toUpperText(e.target.value),
                  },
                }))
              }
              placeholder={toUpperText(field.label)}
            />
          ))}
          <div className="sm:col-span-2">
            <Input
              label="Notas"
              value={form.notes ?? ""}
              onChange={(e) =>
                setForm((p) => ({ ...p, notes: toUpperText(e.target.value) }))
              }
              placeholder="OBSERVACIONES RELEVANTES"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Field({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </p>
      <p className={`mt-1 text-sm text-zinc-800 ${mono ? "tabular-nums" : ""}`}>
        {value}
      </p>
    </div>
  );
}