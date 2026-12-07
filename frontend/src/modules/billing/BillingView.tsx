import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  CircleDollarSign,
  CreditCard,
  Plus,
  ReceiptText,
  Search,
} from "lucide-react";
import {
  createPayment,
  listPayments,
  updatePaymentStatus,
} from "@/api/billing";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SkeletonLoader } from "@/components/ui/SkeletonLoader";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { toApiError } from "@/utils/errors";
import { formatCurrency, formatDate } from "@/utils/format";
import { toUpperText } from "@/utils/forms";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentStatus,
} from "./types";

const STATUS_TONE: Record<PaymentStatus, BadgeTone> = {
  paid: "success",
  pending: "warning",
  cancelled: "neutral",
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

type PaymentForm = Omit<PaymentRecord, "id">;

type PaymentFormErrors = {
  concept?: string;
  customerName?: string;
  amountMxn?: string;
};

function emptyPayment(): PaymentForm {
  return {
    date: todayIso(),
    concept: "",
    customerName: "",
    method: "cash",
    status: "paid",
    amountMxn: 0,
  };
}

export default function BillingView() {
  const { tenant, tenantId, role } = useTenant();
  const t = useDynamicLabel();
  const effectiveTenantId = tenantId ?? "barberia-elite";
  const isAdmin = role === "admin";

  const [items, setItems] = useState<PaymentRecord[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PaymentStatus>(
    "all",
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PaymentForm>(emptyPayment());
  const [formErrors, setFormErrors] = useState<PaymentFormErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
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
    setModalOpen(false);
    setForm(emptyPayment());
    setFormErrors({});
    setNotice(null);

    void listPayments(effectiveTenantId)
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

  const billingLabel = t("billing", "Cobros");
  const customerLabel = t("customer", "Cliente");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((p) => {
      const matchesStatus =
        statusFilter === "all" || p.status === statusFilter;
      const matchesQuery =
        !q ||
        [
          p.concept,
          p.customerName,
          PAYMENT_METHOD_LABELS[p.method],
          PAYMENT_STATUS_LABELS[p.status],
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [items, query, statusFilter]);

  const metrics = useMemo(() => {
    const today = todayIso();
    const todays = items.filter((p) => p.date === today);
    const collected = todays
      .filter((p) => p.status === "paid")
      .reduce((sum, p) => sum + p.amountMxn, 0);
    const pending = todays
      .filter((p) => p.status === "pending")
      .reduce((sum, p) => sum + p.amountMxn, 0);
    const paidCount = todays.filter((p) => p.status === "paid").length;
    const avgTicket = paidCount ? Math.round(collected / paidCount) : 0;
    return { collected, pending, avgTicket };
  }, [items]);

  async function markAsPaid(id: string) {
    if (!isAdmin) {
      setNotice("Solo un administrador puede registrar cambios de cobro.");
      return;
    }
    setNotice(null);
    try {
      const updated = await updatePaymentStatus(effectiveTenantId, id, {
        status: "paid",
      });
      setItems((prev) => prev.map((p) => (p.id === id ? updated : p)));
    } catch (caught) {
      setNotice(toApiError(caught).message);
    }
  }

  async function cancelPayment(id: string) {
    if (!isAdmin) {
      setNotice(
        "No tienes permisos para cancelar cobros. Solicita apoyo a un administrador.",
      );
      return;
    }
    setNotice(null);
    try {
      const updated = await updatePaymentStatus(effectiveTenantId, id, {
        status: "cancelled",
      });
      setItems((prev) => prev.map((p) => (p.id === id ? updated : p)));
    } catch (caught) {
      setNotice(toApiError(caught).message);
    }
  }

  function validateForm(next: PaymentForm): PaymentFormErrors {
    const nextErrors: PaymentFormErrors = {};
    if (!next.concept.trim()) nextErrors.concept = "El concepto es obligatorio.";
    if (!next.customerName.trim()) {
      nextErrors.customerName = `El nombre del ${customerLabel.toLowerCase()} es obligatorio.`;
    }
    if (!Number.isFinite(next.amountMxn) || next.amountMxn <= 0) {
      nextErrors.amountMxn = "El monto debe ser mayor a $0 MXN.";
    }
    return nextErrors;
  }

  async function handleCreatePayment() {
    if (!isAdmin) {
      setNotice("Solo un administrador puede registrar cobros.");
      return;
    }
    const normalized: PaymentForm = {
      ...form,
      concept: toUpperText(form.concept.trim()),
      customerName: toUpperText(form.customerName.trim()),
      amountMxn: Math.round(form.amountMxn),
    };
    const nextErrors = validateForm(normalized);
    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      const created = await createPayment(effectiveTenantId, normalized);
      setItems((prev) => [created, ...prev]);
      setModalOpen(false);
      setForm(emptyPayment());
      setFormErrors({});
      setNotice(null);
    } catch (caught) {
      setActionError(toApiError(caught).message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {tenant?.name ?? "Caja"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
            {billingLabel}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Control de ingresos, cobros pendientes y movimientos del día.
          </p>
        </div>
        {isAdmin ? (
          <Button
            onClick={() => {
              setForm(emptyPayment());
              setFormErrors({});
              setActionError(null);
              setModalOpen(true);
            }}
            leftIcon={<Plus className="h-4 w-4" />}
            className="self-start"
            disabled={isLoading}
          >
            Registrar cobro
          </Button>
        ) : (
          <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
            Vista de consulta (rol staff)
          </div>
        )}
      </div>

      {isLoading ? (
        <SkeletonLoader variant="table" />
      ) : loadError ? (
        <Card className="border-zinc-200 shadow-none">
          <ErrorState
            compact
            title={`No pudimos cargar ${billingLabel.toLowerCase()}`}
            message={loadError}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <MetricCard
              label="Ingresos cobrados (hoy)"
              value={formatCurrency(metrics.collected)}
              icon={<CircleDollarSign className="h-4 w-4" />}
              tone="success"
            />
            <MetricCard
              label="Pendiente por cobrar (hoy)"
              value={formatCurrency(metrics.pending)}
              icon={<ReceiptText className="h-4 w-4" />}
              tone="warning"
            />
            <MetricCard
              label="Ticket promedio (hoy)"
              value={formatCurrency(metrics.avgTicket)}
              icon={<Banknote className="h-4 w-4" />}
              tone="brand"
            />
          </div>

          <Card className="border-zinc-200 shadow-none">
            <CardHeader className="gap-4 border-zinc-200">
              <div>
                <CardTitle className="text-zinc-900">
                  Historial de cobros
                </CardTitle>
                <p className="mt-1 text-xs text-zinc-500">
                  {filtered.length}{" "}
                  {filtered.length === 1 ? "movimiento" : "movimientos"}
                </p>
              </div>
              <div className="flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <Input
                    placeholder={`Buscar por concepto o ${customerLabel.toLowerCase()}...`}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    leadingIcon={<Search className="h-4 w-4" />}
                    aria-label="Buscar cobros"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as "all" | PaymentStatus)
                  }
                  className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none focus:border-zinc-400"
                  aria-label="Filtrar por estado"
                >
                  <option value="all">Todos los estados</option>
                  <option value="paid">Pagado</option>
                  <option value="pending">Pendiente</option>
                  <option value="cancelled">Cancelado</option>
                </select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {notice ? (
                <div
                  role="alert"
                  className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700"
                >
                  {notice}
                </div>
              ) : null}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50/70 text-left">
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        Fecha
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        Concepto
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        {customerLabel}
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        Método
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        Estado
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        Monto
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((p) => (
                      <tr
                        key={p.id}
                        className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50/50"
                      >
                        <td className="px-4 py-3.5 align-top tabular-nums text-zinc-700">
                          {formatDate(p.date)}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-medium text-zinc-900">
                            {p.concept}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 align-top text-zinc-700">
                          {p.customerName}
                        </td>
                        <td className="px-4 py-3.5 align-top text-zinc-700">
                          <span className="inline-flex items-center gap-1.5">
                            <MethodIcon method={p.method} />
                            {PAYMENT_METHOD_LABELS[p.method]}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <Badge tone={STATUS_TONE[p.status]} dot>
                            {PAYMENT_STATUS_LABELS[p.status]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 align-top text-right font-medium tabular-nums text-zinc-900">
                          {formatCurrency(p.amountMxn)}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex justify-end gap-2">
                            {p.status === "pending" ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void markAsPaid(p.id)}
                                  className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                                  disabled={!isAdmin}
                                  title={
                                    isAdmin
                                      ? "Marcar como pagado"
                                      : "Solo administrador"
                                  }
                                >
                                  Marcar pagado
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void cancelPayment(p.id)}
                                  className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                                  disabled={!isAdmin}
                                  title={
                                    isAdmin
                                      ? "Cancelar cobro"
                                      : "Solo administrador"
                                  }
                                >
                                  Cancelar
                                </button>
                              </>
                            ) : (
                              <span className="px-2.5 py-1.5 text-xs text-zinc-400">
                                —
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filtered.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-12 text-center text-sm text-zinc-500"
                        >
                          No hay movimientos para mostrar.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Registrar cobro"
        description="Registra un movimiento de caja."
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button
              onClick={() => void handleCreatePayment()}
              isLoading={isSubmitting}
            >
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
            label="Fecha"
            type="date"
            value={form.date}
            onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
          />
          <Input
            label={`Nombre del ${customerLabel.toLowerCase()}`}
            value={form.customerName}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                customerName: toUpperText(e.target.value),
              }))
            }
            error={formErrors.customerName}
            placeholder={`NOMBRE DEL ${customerLabel.toUpperCase()}`}
          />
          <div className="sm:col-span-2">
            <Input
              label="Concepto"
              value={form.concept}
              onChange={(e) =>
                setForm((p) => ({ ...p, concept: toUpperText(e.target.value) }))
              }
              placeholder="EJ. CORTE + BARBA"
              error={formErrors.concept}
            />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">
              Método de pago
            </span>
            <select
              value={form.method}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  method: e.target.value as PaymentMethod,
                }))
              }
              className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400"
            >
              <option value="cash">Efectivo</option>
              <option value="card">Tarjeta</option>
              <option value="transfer">Transferencia</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">
              Estado
            </span>
            <select
              value={form.status}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  status: e.target.value as PaymentStatus,
                }))
              }
              className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400"
            >
              <option value="paid">Pagado</option>
              <option value="pending">Pendiente</option>
            </select>
          </label>
          <Input
            label="Monto (MXN)"
            type="number"
            min={1}
            step={10}
            value={String(form.amountMxn)}
            onChange={(e) =>
              setForm((p) => ({ ...p, amountMxn: Number(e.target.value) }))
            }
            error={formErrors.amountMxn}
          />
        </div>
      </Modal>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone: "success" | "warning" | "brand";
}) {
  const styles = {
    success: {
      icon: "bg-emerald-50 text-emerald-600 border-emerald-100",
      bar: "bg-emerald-400",
    },
    warning: {
      icon: "bg-amber-50 text-amber-600 border-amber-100",
      bar: "bg-amber-400",
    },
    brand: {
      icon: "bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)] border-[color-mix(in_srgb,var(--tenant-primary)_15%,white)]",
      bar: "bg-[var(--tenant-primary)]",
    },
  }[tone];
  return (
    <Card className="overflow-hidden border-zinc-200 shadow-none">
      <div className={`h-0.5 w-full ${styles.bar}`} />
      <CardContent className="flex items-center justify-between gap-3 py-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900">
            {value}
          </p>
        </div>
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-lg border ${styles.icon}`}
        >
          {icon}
        </span>
      </CardContent>
    </Card>
  );
}

function MethodIcon({ method }: { method: PaymentMethod }) {
  if (method === "card")
    return <CreditCard className="h-3.5 w-3.5 text-zinc-400" />;
  if (method === "transfer")
    return <ReceiptText className="h-3.5 w-3.5 text-zinc-400" />;
  return <Banknote className="h-3.5 w-3.5 text-zinc-400" />;
}