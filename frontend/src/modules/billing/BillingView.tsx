import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, CheckCircle2, CircleDollarSign, CreditCard, Plus, ReceiptText, Search, Wallet } from "lucide-react";
import { createPayment as apiCreatePayment, listPayments, updatePaymentStatus } from "@/api/billing";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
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
  const [statusFilter, setStatusFilter] = useState<"all" | PaymentStatus>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PaymentForm>(emptyPayment());
  const [formErrors, setFormErrors] = useState<PaymentFormErrors>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const loadPayments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await listPayments(effectiveTenantId);
      setItems(data);
    } catch {
      setError("No se pudieron cargar los cobros. Intenta nuevamente.");
    } finally {
      setIsLoading(false);
    }
  }, [effectiveTenantId]);

  useEffect(() => {
    setQuery("");
    setStatusFilter("all");
    setModalOpen(false);
    setForm(emptyPayment());
    setFormErrors({});
    setNotice(null);
    void loadPayments();
  }, [loadPayments]);

  const billingLabel = t("billing", "Cobros");
  const customerLabel = t("customer", "Cliente");
  const servicesLabel = t("services", "Servicios");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((p) => {
      const matchesStatus = statusFilter === "all" || p.status === statusFilter;
      const matchesQuery =
        !q ||
        [p.id, p.concept, p.customerName, PAYMENT_METHOD_LABELS[p.method], PAYMENT_STATUS_LABELS[p.status]]
          .join(" ")
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [items, query, statusFilter]);

  const metrics = useMemo(() => {
    const today = todayIso();
    const todaysPaid = items.filter((p) => p.date === today && p.status === "paid");
    const collected = todaysPaid.reduce((sum, p) => sum + p.amountMxn, 0);
    const servicesCount = todaysPaid.length;

    const byMethod = todaysPaid.reduce(
      (acc, p) => {
        acc[p.method] += p.amountMxn;
        return acc;
      },
      { cash: 0, card: 0, transfer: 0 },
    );

    return { collected, servicesCount, byMethod };
  }, [items]);

  async function markAsPaid(id: string) {
    if (!isAdmin) {
      setNotice("Solo un administrador puede registrar cambios de cobro.");
      return;
    }
    try {
      await updatePaymentStatus(effectiveTenantId, id, "paid");
      setItems((prev) => prev.map((p) => (p.id === id ? { ...p, status: "paid" } : p)));
      setNotice(null);
    } catch {
      setNotice("No se pudo actualizar el estado del cobro.");
    }
  }

  async function cancelPayment(id: string) {
    if (!isAdmin) {
      setNotice("No tienes permisos para cancelar cobros. Solicita apoyo a un administrador.");
      return;
    }
    try {
      await updatePaymentStatus(effectiveTenantId, id, "cancelled");
      setItems((prev) => prev.map((p) => (p.id === id ? { ...p, status: "cancelled" } : p)));
      setNotice(null);
    } catch {
      setNotice("No se pudo cancelar el cobro.");
    }
  }

  function validateForm(next: PaymentForm): PaymentFormErrors {
    const nextErrors: PaymentFormErrors = {};
    if (!next.concept.trim()) nextErrors.concept = "El concepto es obligatorio.";
    if (!next.customerName.trim()) nextErrors.customerName = `El nombre del ${customerLabel.toLowerCase()} es obligatorio.`;
    if (!Number.isFinite(next.amountMxn) || next.amountMxn <= 0) nextErrors.amountMxn = "El monto debe ser mayor a $0 MXN.";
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

    setIsSaving(true);
    try {
      const record = await apiCreatePayment(effectiveTenantId, normalized);
      setItems((prev) => [record, ...prev]);
      setModalOpen(false);
      setForm(emptyPayment());
      setFormErrors({});
      setNotice(null);
    } catch {
      setNotice("Ocurrió un problema al guardar el cobro. Intenta de nuevo.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{tenant?.name ?? "Caja"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{billingLabel}</h1>
          <p className="mt-1 text-sm text-zinc-500">Control de ingresos del día, cobros registrados y métodos de pago.</p>
        </div>
        {isAdmin ? (
          <Button onClick={() => { setForm(emptyPayment()); setFormErrors({}); setModalOpen(true); }} leftIcon={<Plus className="h-4 w-4" />} className="self-start">
            Registrar cobro
          </Button>
        ) : (
          <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
            Vista de consulta (rol staff)
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard
          label="Ingresos del Día"
          value={formatCurrency(metrics.collected)}
          icon={<CircleDollarSign className="h-4 w-4" />}
          tone="success"
        />
        <MetricCard
          label={`${servicesLabel} Cobrados`}
          value={String(metrics.servicesCount)}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="brand"
        />
        <Card className="overflow-hidden border-zinc-200 shadow-none">
          <div className="h-0.5 w-full bg-amber-400" />
          <CardContent className="py-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Desglose por Método</p>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-100 bg-amber-50 text-amber-600">
                <Wallet className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="mt-2 space-y-1 text-xs text-zinc-700">
              <div className="flex justify-between">
                <span>Efectivo:</span>
                <span className="font-semibold tabular-nums">{formatCurrency(metrics.byMethod.cash)}</span>
              </div>
              <div className="flex justify-between">
                <span>Tarjeta:</span>
                <span className="font-semibold tabular-nums">{formatCurrency(metrics.byMethod.card)}</span>
              </div>
              <div className="flex justify-between">
                <span>Transferencia:</span>
                <span className="font-semibold tabular-nums">{formatCurrency(metrics.byMethod.transfer)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-zinc-200 shadow-none">
        <CardHeader className="gap-4 border-zinc-200">
          <div>
            <CardTitle className="text-zinc-900">Historial de cobros</CardTitle>
            <p className="mt-1 text-xs text-zinc-500">{filtered.length} {filtered.length === 1 ? "movimiento" : "movimientos"}</p>
          </div>
          <div className="flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex-1">
              <Input
                placeholder={`Buscar por folio, concepto o ${customerLabel.toLowerCase()}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label="Buscar cobros"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | PaymentStatus)}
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
          {notice ? <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-xs text-zinc-700">{notice}</div> : null}
          {error ? (
            <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
              <p className="text-sm text-zinc-600">{error}</p>
              <Button variant="outline" onClick={() => void loadPayments()}>Reintentar</Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[940px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/70 text-left">
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Folio</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Concepto</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">{customerLabel}</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-zinc-500">Monto</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Método</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Estado</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Fecha</th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-zinc-500">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50/50">
                      <td className="px-4 py-3.5 align-top font-mono text-xs uppercase text-zinc-600">{p.id}</td>
                      <td className="px-4 py-3.5 align-top"><p className="font-medium text-zinc-900">{p.concept}</p></td>
                      <td className="px-4 py-3.5 align-top text-zinc-700">{p.customerName}</td>
                      <td className="px-4 py-3.5 align-top text-right font-medium tabular-nums text-zinc-900">{formatCurrency(p.amountMxn)}</td>
                      <td className="px-4 py-3.5 align-top text-zinc-700">
                        <span className="inline-flex items-center gap-1.5"><MethodIcon method={p.method} />{PAYMENT_METHOD_LABELS[p.method]}</span>
                      </td>
                      <td className="px-4 py-3.5 align-top"><Badge tone={STATUS_TONE[p.status]} dot>{PAYMENT_STATUS_LABELS[p.status]}</Badge></td>
                      <td className="px-4 py-3.5 align-top tabular-nums text-zinc-700">{formatDate(p.date)}</td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex justify-end gap-2">
                          {p.status === "pending" ? (
                            <>
                              <button type="button" onClick={() => void markAsPaid(p.id)} className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50" disabled={!isAdmin} title={isAdmin ? "Marcar como pagado" : "Solo administrador"}>Marcar pagado</button>
                              <button type="button" onClick={() => void cancelPayment(p.id)} className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50" disabled={!isAdmin} title={isAdmin ? "Cancelar cobro" : "Solo administrador"}>Cancelar</button>
                            </>
                          ) : (
                            <span className="px-2.5 py-1.5 text-xs text-zinc-400">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-sm text-zinc-500">
                        Cargando registros...
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-sm text-zinc-500">
                        Aún no hay cobros registrados con ese filtro.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Registrar cobro"
        description="Registra un movimiento de caja para el negocio actual."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={isSaving}>Cancelar</Button>
            <Button onClick={() => void handleCreatePayment()} disabled={isSaving}>{isSaving ? "Guardando..." : "Guardar"}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Fecha" type="date" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} />
          <Input label={`Nombre del ${customerLabel.toLowerCase()}`} value={form.customerName} onChange={(e) => setForm((p) => ({ ...p, customerName: toUpperText(e.target.value) }))} error={formErrors.customerName} placeholder={`NOMBRE DEL ${customerLabel.toUpperCase()}`} />
          <div className="sm:col-span-2">
            <Input label="Concepto" value={form.concept} onChange={(e) => setForm((p) => ({ ...p, concept: toUpperText(e.target.value) }))} placeholder="EJ. CORTE + BARBA" error={formErrors.concept} />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">Método de pago</span>
            <select value={form.method} onChange={(e) => setForm((p) => ({ ...p, method: e.target.value as PaymentMethod }))} className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400">
              <option value="cash">Efectivo</option>
              <option value="card">Tarjeta</option>
              <option value="transfer">Transferencia</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">Estado</span>
            <select value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as PaymentStatus }))} className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-400">
              <option value="paid">Pagado</option>
              <option value="pending">Pendiente</option>
            </select>
          </label>
          <Input label="Monto (MXN)" type="number" min={1} step={10} value={String(form.amountMxn)} onChange={(e) => setForm((p) => ({ ...p, amountMxn: Number(e.target.value) }))} error={formErrors.amountMxn} />
        </div>
      </Modal>
    </div>
  );
}

function MetricCard({ label, value, icon, tone }: { label: string; value: string; icon: React.ReactNode; tone: "success" | "warning" | "brand" }) {
  const styles = {
    success: { icon: "bg-emerald-50 text-emerald-600 border-emerald-100", bar: "bg-emerald-400" },
    warning: { icon: "bg-amber-50 text-amber-600 border-amber-100", bar: "bg-amber-400" },
    brand: { icon: "bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)] border-[color-mix(in_srgb,var(--tenant-primary)_15%,white)]", bar: "bg-[var(--tenant-primary)]" },
  }[tone];
  return (
    <Card className="overflow-hidden border-zinc-200 shadow-none">
      <div className={`h-0.5 w-full ${styles.bar}`} />
      <CardContent className="flex items-center justify-between gap-3 py-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900">{value}</p>
        </div>
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg border ${styles.icon}`}>{icon}</span>
      </CardContent>
    </Card>
  );
}

function MethodIcon({ method }: { method: PaymentMethod }) {
  if (method === "card") return <CreditCard className="h-3.5 w-3.5 text-zinc-400" />;
  if (method === "transfer") return <ReceiptText className="h-3.5 w-3.5 text-zinc-400" />;
  return <Banknote className="h-3.5 w-3.5 text-zinc-400" />;
}
