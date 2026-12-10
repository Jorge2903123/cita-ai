import { useEffect, useState } from "react";
import { CalendarClock, Copy, Link2, MessageCircle, Plus, RefreshCcw } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/hooks/useAuth";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { useAppointmentBalance, useAppointmentPayments, useMarkPaymentPaid } from "@/modules/billing/hooks";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  type PaymentRecord,
  type PaymentStatus,
} from "@/modules/billing/types";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatCurrency, formatDate } from "@/utils/format";
import { toZoned } from "@/utils/timezone";
import {
  useAppointmentCustomer,
  useAppointmentDetail,
  useAppointmentHistory,
  useAppointmentsContext,
  useIssueAppointmentLink,
} from "../hooks";
import {
  APPOINTMENT_STATUS_LABELS,
  FINAL_STATUSES,
  HISTORY_ACTOR_LABELS,
  RESCHEDULABLE_STATUSES,
  type Appointment,
  type AppointmentLink,
  type AppointmentStatus,
} from "../types";
import { AppointmentActions } from "./AppointmentActions";

export interface AppointmentDetailModalProps {
  appointment: Appointment | null;
  statusTone: Record<AppointmentStatus, BadgeTone>;
  busy: boolean;
  onClose: () => void;
  onChangeStatus: (appointment: Appointment, status: AppointmentStatus) => void;
  onCancel: (appointment: Appointment) => void;
  onReschedule: (appointment: Appointment) => void;
  /** Solo admin: abre "Registrar cobro" ya ligado a esta cita. */
  onRegisterPayment: (appointment: Appointment) => void;
  /** Solo admin: anular pide motivo (lo resuelve la vista con su modal). */
  onCancelPayment: (payment: PaymentRecord, appointment: Appointment) => void;
}

const PAYMENT_TONE: Record<PaymentStatus, BadgeTone> = { paid: "success", pending: "warning", cancelled: "neutral" };

/** `+525512345678` → `525512345678` (formato de wa.me). */
function waNumber(phone: string): string {
  return phone.replace(/\D/g, "");
}

/**
 * Detalle de una cita (`obtenerCita`): datos, acciones, enlace para el cliente (`emitirEnlaceCita`), pagos (solo admin:
 * `saldoCita`, `listarCobros?citaId=`, registrar, marcar pagado y anular) e historial (`historialCita`).
 */
export function AppointmentDetailModal({
  appointment: listCopy,
  statusTone,
  busy,
  onClose,
  onChangeStatus,
  onCancel,
  onReschedule,
  onRegisterPayment,
  onCancelPayment,
}: AppointmentDetailModalProps) {
  const t = useDynamicLabel();
  const { tenant } = useTenant();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const appointmentLabel = t("appointment", "Cita");
  const customerLabel = t("customer", "Cliente");
  const serviceLabel = t("service", "Servicio");
  const professionalLabel = t("professional", "Profesional");

  const ctx = useAppointmentsContext();
  const id = listCopy?.id ?? null;
  // La cita al día; mientras llega (o si falla) se usa la copia de la lista.
  const detail = useAppointmentDetail(id, listCopy);
  const appointment = id ? detail.data ?? listCopy : null;
  const history = useAppointmentHistory(id);
  const customer = useAppointmentCustomer(appointment?.customerId ?? null);
  const balance = useAppointmentBalance(isAdmin ? id : null);
  const payments = useAppointmentPayments(isAdmin ? id : null);
  const markPaid = useMarkPaymentPaid();
  const issueLink = useIssueAppointmentLink();

  // El token solo llega al emitirlo: se guarda mientras el modal sigue abierto en esta cita.
  const [link, setLink] = useState<AppointmentLink | null>(null);
  const [confirmingNew, setConfirmingNew] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLink(null);
    setConfirmingNew(false);
    setCopied(false);
    issueLink.reset();
    markPaid.reset();
  }, [id]);

  // Si la cita se reprograma o se cancela, el enlace mostrado ya no sirve.
  useEffect(() => {
    setLink(null);
  }, [appointment?.status, appointment?.date, appointment?.start]);

  if (!appointment) return null;

  const isFinal = FINAL_STATUSES.includes(appointment.status);
  const canReschedule = RESCHEDULABLE_STATUSES.includes(appointment.status);
  const linkError = issueLink.isError ? toApiError(issueLink.error).message : null;
  const canCharge = appointment.status !== "cancelled" && (balance.data?.availableMxn ?? 0) > 0;
  const paymentError = markPaid.isError ? toApiError(markPaid.error).message : null;

  function generate() {
    if (!appointment) return;
    issueLink.mutate(appointment.id, {
      onSuccess: (next) => {
        setLink(next);
        setConfirmingNew(false);
        setCopied(false);
      },
    });
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const whatsappText = link
    ? `Hola ${appointment.customerName}, tu ${appointmentLabel.toLowerCase()} en ${tenant?.name ?? "el negocio"} es el ${formatDate(appointment.date)} a las ${appointment.start}. Aquí puedes confirmarla, cambiarla o cancelarla: ${link.url}`
    : "";
  const canWhatsapp = Boolean(customer.data?.acceptsWhatsapp && customer.data.phone);

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${appointmentLabel} de ${appointment.customerName}`}
      description={`${formatDate(appointment.date)} · ${appointment.start} – ${appointment.end}`}
      footer={<Button variant="outline" onClick={onClose}>Cerrar</Button>}
    >
      <div className="space-y-5">
        <section className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{customerLabel}</p>
            <p className="mt-0.5 font-medium text-zinc-900">{appointment.customerName}</p>
            {customer.data?.phone ? (
              <p className="text-xs text-zinc-500">
                {customer.data.phone}
                {customer.data.acceptsWhatsapp ? " · acepta WhatsApp" : " · no acepta WhatsApp"}
              </p>
            ) : null}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Estado</p>
            <div className="mt-1"><Badge tone={statusTone[appointment.status]} dot>{APPOINTMENT_STATUS_LABELS[appointment.status]}</Badge></div>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{serviceLabel}</p>
            <p className="mt-0.5 text-zinc-800">
              {appointment.serviceName}
              {appointment.priceMxn !== undefined ? <span className="text-zinc-500"> · {formatCurrency(appointment.priceMxn)}</span> : null}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{professionalLabel}</p>
            <p className="mt-0.5 text-zinc-800">{appointment.professionalName}</p>
          </div>
          {appointment.note ? (
            <div className="sm:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Nota</p>
              <p className="mt-0.5 text-zinc-700">{appointment.note}</p>
            </div>
          ) : null}
          {appointment.cancelReason ? (
            <div className="sm:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Motivo de cancelación</p>
              <p className="mt-0.5 text-zinc-700">{appointment.cancelReason}</p>
            </div>
          ) : null}
        </section>

        <section className="flex flex-wrap items-center gap-2">
          <AppointmentActions appointment={appointment} busy={busy} onChangeStatus={onChangeStatus} onCancel={onCancel} />
          {canReschedule ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onReschedule(appointment)} leftIcon={<CalendarClock className="h-3.5 w-3.5" />}>
              Reprogramar
            </Button>
          ) : null}
        </section>

        {!isFinal ? (
          <section className="rounded-xl border border-zinc-200 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-zinc-900">Enlace para el {customerLabel.toLowerCase()}</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  Con él confirma, cambia o cancela su {appointmentLabel.toLowerCase()} sin crear cuenta.
                </p>
              </div>
              <Link2 className="h-4 w-4 shrink-0 text-zinc-400" />
            </div>

            {link ? (
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2">
                  <code className="min-w-0 flex-1 truncate text-xs text-zinc-700">{link.url}</code>
                </div>
                {link.expiresDate ? (
                  <p className="text-[11px] text-zinc-500">
                    Funciona hasta el {formatDate(link.expiresDate)} a las {link.expiresTime}.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => void copy()} leftIcon={<Copy className="h-3.5 w-3.5" />}>
                    {copied ? "Copiado" : "Copiar"}
                  </Button>
                  {canWhatsapp && customer.data ? (
                    <a
                      href={`https://wa.me/${waNumber(customer.data.phone)}?text=${encodeURIComponent(whatsappText)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> Enviar por WhatsApp
                    </a>
                  ) : customer.data ? (
                    <p className="self-center text-[11px] text-zinc-500">
                      {customer.data.acceptsWhatsapp ? "Sin teléfono para WhatsApp." : "No aceptó mensajes por WhatsApp: compártelo de otra forma."}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : confirmingNew ? (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <p>Si ya le enviaste un enlace, ese dejará de funcionar. ¿Generar uno nuevo?</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={generate} isLoading={issueLink.isPending}>Sí, generar</Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirmingNew(false)} disabled={issueLink.isPending}>No</Button>
                </div>
              </div>
            ) : (
              <Button className="mt-3" size="sm" variant="outline" onClick={() => setConfirmingNew(true)} leftIcon={<RefreshCcw className="h-3.5 w-3.5" />}>
                Generar enlace
              </Button>
            )}
            {linkError ? <p role="alert" className="mt-2 text-xs text-rose-600">{linkError}</p> : null}
          </section>
        ) : null}

        {isAdmin ? (
          <section className="rounded-xl border border-zinc-200 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-zinc-900">Pagos</p>
              <Button
                size="sm"
                variant="outline"
                disabled={!canCharge}
                onClick={() => onRegisterPayment(appointment)}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
              >
                Registrar cobro
              </Button>
            </div>
            {balance.isLoading ? (
              <p className="mt-2 text-xs text-zinc-500">Cargando saldo…</p>
            ) : balance.isError ? (
              <p className="mt-2 text-xs text-zinc-500">
                No pudimos cargar el saldo.{" "}
                <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => void balance.refetch()}>Reintentar</button>
              </p>
            ) : balance.data ? (
              <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <div><dt className="text-[11px] text-zinc-500">Total</dt><dd className="font-medium tabular-nums text-zinc-900">{formatCurrency(balance.data.totalMxn)}</dd></div>
                <div><dt className="text-[11px] text-zinc-500">Pagado</dt><dd className="font-medium tabular-nums text-emerald-700">{formatCurrency(balance.data.paidMxn)}</dd></div>
                <div><dt className="text-[11px] text-zinc-500">Pendiente</dt><dd className="font-medium tabular-nums text-amber-700">{formatCurrency(balance.data.pendingMxn)}</dd></div>
                <div><dt className="text-[11px] text-zinc-500">Falta registrar</dt><dd className="font-medium tabular-nums text-zinc-900">{formatCurrency(balance.data.availableMxn)}</dd></div>
              </dl>
            ) : null}
            {appointment.status === "cancelled" ? (
              <p className="mt-2 text-[11px] text-zinc-500">La {appointmentLabel.toLowerCase()} está cancelada: ya no se le registran cobros.</p>
            ) : null}

            <div className="mt-3 border-t border-zinc-100 pt-2">
              {payments.isLoading ? (
                <p className="text-xs text-zinc-500">Cargando cobros…</p>
              ) : payments.isError ? (
                <p className="text-xs text-zinc-500">
                  No pudimos cargar los cobros.{" "}
                  <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => void payments.refetch()}>Reintentar</button>
                </p>
              ) : (payments.data ?? []).length === 0 ? (
                <p className="text-xs text-zinc-500">Sin cobros registrados.</p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {(payments.data ?? []).map((payment) => {
                    const at = toZoned(payment.paidAt ?? payment.createdAt, ctx.timeZone);
                    const cancelled = payment.status === "cancelled";
                    return (
                      <li key={payment.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-xs">
                        <span className={cn("font-semibold tabular-nums text-zinc-900", cancelled && "text-zinc-400 line-through")}>
                          {formatCurrency(payment.amountMxn)}
                        </span>
                        <span className="text-zinc-600">{PAYMENT_METHOD_LABELS[payment.method]}</span>
                        <Badge tone={PAYMENT_TONE[payment.status]} dot>{PAYMENT_STATUS_LABELS[payment.status]}</Badge>
                        <span className="text-zinc-400">{formatDate(at.date)} · {at.time}</span>
                        {payment.cancelReason ? <span className="w-full text-zinc-500">Motivo: {payment.cancelReason}</span> : null}
                        {!cancelled ? (
                          <span className="ml-auto flex gap-1.5">
                            {payment.status === "pending" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                isLoading={markPaid.isPending && markPaid.variables === payment.id}
                                disabled={markPaid.isPending}
                                onClick={() => markPaid.mutate(payment.id)}
                              >
                                Marcar pagado
                              </Button>
                            ) : null}
                            <Button size="sm" variant="ghost" disabled={markPaid.isPending} onClick={() => onCancelPayment(payment, appointment)}>
                              Anular
                            </Button>
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
              {paymentError ? <p role="alert" className="mt-2 text-xs text-rose-600">{paymentError}</p> : null}
            </div>
          </section>
        ) : null}

        <section>
          <p className="text-sm font-semibold text-zinc-900">Historial</p>
          {history.isLoading ? (
            <p className="mt-2 text-xs text-zinc-500">Cargando historial…</p>
          ) : history.isError ? (
            <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500">
              <span>No pudimos cargar el historial.</span>
              <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => void history.refetch()}>
                Reintentar
              </button>
            </div>
          ) : (history.data ?? []).length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">Sin movimientos todavía.</p>
          ) : (
            <ol className="mt-2 space-y-2 border-l border-zinc-200 pl-4">
              {(history.data ?? []).map((entry, index) => {
                const moved = entry.previousDate && entry.previousStart;
                return (
                  <li key={`${entry.date}-${entry.time}-${index}`} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-zinc-300" aria-hidden="true" />
                    <p className="text-zinc-800">
                      {moved
                        ? `Reprogramada: antes ${formatDate(entry.previousDate ?? "")} a las ${entry.previousStart}`
                        : entry.previousStatus
                          ? `${APPOINTMENT_STATUS_LABELS[entry.previousStatus]} → ${APPOINTMENT_STATUS_LABELS[entry.newStatus]}`
                          : `Creada como ${APPOINTMENT_STATUS_LABELS[entry.newStatus].toLowerCase()}`}
                    </p>
                    {entry.reason ? <p className="text-zinc-500">Motivo: {entry.reason}</p> : null}
                    <p className="text-zinc-400">
                      {formatDate(entry.date)} · {entry.time} · {entry.actorName ?? HISTORY_ACTOR_LABELS[entry.actor]}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </Modal>
  );
}
