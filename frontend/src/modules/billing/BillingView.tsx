import { useMemo, useState } from "react";
import { AlertCircle, Banknote, CheckCircle2, CircleDollarSign, CreditCard, Plus, ReceiptText, X } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { useAppointmentsContext } from "@/modules/appointments/hooks";
import type { Appointment } from "@/modules/appointments/types";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatCurrency, formatDate } from "@/utils/format";
import { toZoned } from "@/utils/timezone";
import { CancelPaymentModal } from "./components/CancelPaymentModal";
import { RegisterPaymentModal } from "./components/RegisterPaymentModal";
import {
  useBillingSummary,
  useCancelPayment,
  useMarkPaymentPaid,
  usePaymentAppointments,
  usePaymentHistory,
} from "./hooks";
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

type Notice = { tone: "success" | "error"; text: string };

/** Servicio y cliente del cobro, leídos de su cita. */
function describe(payment: PaymentRecord, appointment: Appointment | null | undefined, appointmentLabel: string) {
  if (payment.orderId) return { concept: `Orden #${payment.orderId}`, customer: "—" };
  if (appointment) return { concept: appointment.serviceName, customer: appointment.customerName, appointment };
  if (appointment === null) return { concept: `${appointmentLabel} #${payment.appointmentId}`, customer: "—" };
  return { concept: "…", customer: "…" };
}

export default function BillingView() {
  const { tenant, role } = useTenant();
  const t = useDynamicLabel();
  const ctx = useAppointmentsContext();
  // La caja es solo de admin (`cobros:*`); el menú no la muestra al staff.
  const isAdmin = role === "admin";

  const [statusFilter, setStatusFilter] = useState<"all" | PaymentStatus>("all");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [cancelling, setCancelling] = useState<PaymentRecord | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const history = usePaymentHistory(statusFilter === "all" ? undefined : statusFilter);
  const summary = useBillingSummary();
  const markPaid = useMarkPaymentPaid();
  const cancel = useCancelPayment();

  const items = useMemo(() => history.data?.pages.flatMap((p) => p.items) ?? [], [history.data]);
  const total = history.data?.pages[0]?.total ?? 0;
  const appointments = usePaymentAppointments(items.flatMap((p) => (p.appointmentId ? [p.appointmentId] : [])));

  const billingLabel = t("billing", "Cobros");
  const customerLabel = t("customer", "Cliente");
  const appointmentLabel = t("appointment", "Cita");

  const describeRow = (p: PaymentRecord) => describe(p, p.appointmentId ? appointments.get(p.appointmentId) : undefined, appointmentLabel);

  function handleRegistered(payment: PaymentRecord) {
    setRegisterOpen(false);
    setNotice({
      tone: "success",
      text: payment.status === "paid"
        ? `Cobro de ${formatCurrency(payment.amountMxn)} registrado como pagado.`
        : `Cobro de ${formatCurrency(payment.amountMxn)} registrado como pendiente.`,
    });
  }

  function markAsPaid(payment: PaymentRecord) {
    markPaid.mutate(payment.id, {
      onSuccess: (updated) => setNotice({ tone: "success", text: `Cobro de ${formatCurrency(updated.amountMxn)} marcado como pagado.` }),
      onError: (error) => setNotice({ tone: "error", text: toApiError(error).message }),
    });
  }

  function confirmCancel(reason: string) {
    if (!cancelling) return;
    cancel.mutate(
      { id: cancelling.id, reason },
      {
        onSuccess: (updated) => {
          setCancelling(null);
          setNotice({ tone: "success", text: `Cobro de ${formatCurrency(updated.amountMxn)} anulado. Queda en el historial con su motivo.` });
        },
      },
    );
  }

  const loadError = history.isError && items.length === 0 ? toApiError(history.error) : null;
  const avgTicket = summary.data && summary.data.paidTodayCount > 0
    ? Math.round(summary.data.collectedTodayMxn / summary.data.paidTodayCount)
    : 0;
  const metric = (value: number) => (summary.isLoading ? "…" : summary.isError ? "—" : formatCurrency(value));
  const cancelSummary = cancelling ? describeRow(cancelling) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{tenant?.name ?? "Caja"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{billingLabel}</h1>
          <p className="mt-1 text-sm text-zinc-500">Lo cobrado hoy, lo pendiente y el historial de cobros de cada {appointmentLabel.toLowerCase()}.</p>
        </div>
        {isAdmin ? (
          <Button onClick={() => setRegisterOpen(true)} leftIcon={<Plus className="h-4 w-4" />} className="self-start">
            Registrar cobro
          </Button>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Cobrado hoy" value={metric(summary.data?.collectedTodayMxn ?? 0)} icon={<CircleDollarSign className="h-4 w-4" />} tone="success" />
        <MetricCard
          label="Pendiente por cobrar"
          value={metric(summary.data?.pendingMxn ?? 0)}
          hint={summary.data ? `${summary.data.pendingCount} ${summary.data.pendingCount === 1 ? "cobro" : "cobros"}` : undefined}
          icon={<ReceiptText className="h-4 w-4" />}
          tone="warning"
        />
        <MetricCard label="Ticket promedio (hoy)" value={metric(avgTicket)} icon={<Banknote className="h-4 w-4" />} tone="brand" />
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
            <CardTitle className="text-zinc-900">Historial de cobros</CardTitle>
            <p className="mt-1 text-xs text-zinc-500">
              {history.isLoading ? "…" : `${items.length < total ? `${items.length} de ` : ""}${total} ${total === 1 ? "cobro" : "cobros"}`} · los más recientes primero
            </p>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | PaymentStatus)}
            className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none focus:border-zinc-400"
            aria-label="Filtrar por estado"
          >
            <option value="all">Todos los estados</option>
            <option value="paid">Pagados</option>
            <option value="pending">Pendientes</option>
            <option value="cancelled">Anulados</option>
          </select>
        </CardHeader>
        <CardContent className="p-0">
          {loadError ? (
            <ErrorState title="No pudimos cargar los cobros" message={loadError.message} onRetry={() => void history.refetch()} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50/70 text-left">
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Fecha</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Concepto</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">{customerLabel}</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Método</th>
                      <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Estado</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-zinc-500">Monto</th>
                      {isAdmin ? <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-zinc-500">Acciones</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((p) => {
                      const row = describeRow(p);
                      const when = toZoned(p.paidAt ?? p.createdAt, ctx.timeZone);
                      const paying = markPaid.isPending && markPaid.variables === p.id;
                      return (
                        <tr key={p.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50/50">
                          <td className="px-4 py-3.5 align-top tabular-nums text-zinc-700">
                            {p.createdAt ? (
                              <>
                                {formatDate(when.date)}
                                <span className="block text-[11px] text-zinc-400">{when.time}</span>
                              </>
                            ) : "—"}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <p className="font-medium text-zinc-900">{row.concept}</p>
                            {row.appointment ? (
                              <p className="text-[11px] text-zinc-500">
                                {appointmentLabel} del {formatDate(row.appointment.date)}, {row.appointment.start}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3.5 align-top text-zinc-700">{row.customer}</td>
                          <td className="px-4 py-3.5 align-top text-zinc-700">
                            <span className="inline-flex items-center gap-1.5"><MethodIcon method={p.method} />{PAYMENT_METHOD_LABELS[p.method]}</span>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <Badge tone={STATUS_TONE[p.status]} dot>{PAYMENT_STATUS_LABELS[p.status]}</Badge>
                            {p.cancelReason ? <p className="mt-1 max-w-[200px] text-[11px] text-zinc-500">{p.cancelReason}</p> : null}
                          </td>
                          <td className={cn("px-4 py-3.5 align-top text-right font-medium tabular-nums", p.status === "cancelled" ? "text-zinc-400 line-through" : "text-zinc-900")}>
                            {formatCurrency(p.amountMxn)}
                          </td>
                          {isAdmin ? (
                            <td className="px-4 py-3.5 align-top">
                              <div className="flex justify-end gap-2">
                                {p.status === "pending" ? (
                                  <Button variant="outline" size="sm" onClick={() => markAsPaid(p)} isLoading={paying} disabled={markPaid.isPending}>
                                    Marcar pagado
                                  </Button>
                                ) : null}
                                {p.status !== "cancelled" ? (
                                  <Button variant="ghost" size="sm" onClick={() => { cancel.reset(); setCancelling(p); }} className="text-zinc-500">
                                    Anular
                                  </Button>
                                ) : (
                                  <span className="px-2.5 py-1.5 text-xs text-zinc-400">—</span>
                                )}
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                    {history.isLoading ? (
                      <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-zinc-500">Cargando cobros...</td></tr>
                    ) : items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-sm text-zinc-500">
                          {statusFilter === "all"
                            ? `Aún no hay cobros. Registra el primero desde una ${appointmentLabel.toLowerCase()}.`
                            : "No hay cobros con ese estado."}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              {history.hasNextPage ? (
                <div className="border-t border-zinc-100 p-3 text-center">
                  <Button variant="outline" size="sm" onClick={() => void history.fetchNextPage()} isLoading={history.isFetchingNextPage}>
                    Cargar más
                  </Button>
                </div>
              ) : null}
              {history.isError && items.length > 0 ? (
                <p className="border-t border-zinc-100 px-4 py-3 text-center text-xs text-rose-600">{toApiError(history.error).message}</p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      {registerOpen ? (
        <RegisterPaymentModal
          open={registerOpen}
          appointmentLabel={appointmentLabel}
          onClose={() => setRegisterOpen(false)}
          onSaved={handleRegistered}
        />
      ) : null}

      <CancelPaymentModal
        payment={cancelling}
        summary={cancelSummary ? `${cancelSummary.concept} · ${cancelSummary.customer}` : ""}
        isSaving={cancel.isPending}
        error={cancel.isError ? toApiError(cancel.error).fields?.motivo ?? toApiError(cancel.error).message : null}
        onClose={() => setCancelling(null)}
        onConfirm={confirmCancel}
      />
    </div>
  );
}

function MetricCard({ label, value, hint, icon, tone }: { label: string; value: string; hint?: string; icon: React.ReactNode; tone: "success" | "warning" | "brand" }) {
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
          {hint ? <p className="mt-0.5 text-xs text-zinc-500">{hint}</p> : null}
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
