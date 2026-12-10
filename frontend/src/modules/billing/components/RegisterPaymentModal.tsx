import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useAppointments, useAppointmentsContext } from "@/modules/appointments/hooks";
import { APPOINTMENT_STATUS_LABELS, type Appointment } from "@/modules/appointments/types";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatCurrency } from "@/utils/format";
import { todayInZone } from "@/utils/timezone";
import { useAppointmentBalance, useCreatePayment } from "../hooks";
import type { PaymentMethod, PaymentRecord } from "../types";

export interface RegisterPaymentModalProps {
  open: boolean;
  appointmentLabel: string;
  /** Si viene, el cobro es de esta cita (desde su detalle) y no se muestra el selector de día y cita. */
  appointment?: Appointment | null;
  onClose: () => void;
  onSaved: (payment: PaymentRecord) => void;
}

const SELECT = "h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]";

/**
 * Cada cobro cuelga de una cita (decisión del 2026-12-09: se elige en la caja). Se propone como monto lo que falta
 * registrar; la API rechaza lo que rebase el saldo (409 `SALDO_EXCEDIDO`).
 */
export function RegisterPaymentModal({ open, appointmentLabel, appointment: fixed = null, onClose, onSaved }: RegisterPaymentModalProps) {
  const ctx = useAppointmentsContext();
  const create = useCreatePayment();
  const [date, setDate] = useState(() => todayInZone(ctx.timeZone));
  const [appointmentId, setAppointmentId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [status, setStatus] = useState<"paid" | "pending">("paid");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const label = appointmentLabel.toLowerCase();

  const day = useAppointments({ from: date, to: date }, !fixed);
  const balance = useAppointmentBalance(open ? appointmentId : null);
  const options = useMemo(
    () => (day.data ?? []).filter((a) => a.status !== "cancelled").sort((a, b) => a.start.localeCompare(b.start)),
    [day.data],
  );
  const selected = fixed ?? options.find((a) => a.id === appointmentId) ?? null;
  const available = balance.data?.availableMxn ?? 0;

  useEffect(() => {
    if (!open) return;
    setDate(todayInZone(ctx.timeZone));
    setAppointmentId(fixed?.id ?? null);
    setAmount("");
    setMethod("cash");
    setStatus("paid");
    setAmountError(null);
    setFormError(null);
    create.reset();
    // Solo al abrir.
  }, [open]);

  // Propone lo que falta registrar al elegir la cita (o cuando llega su saldo).
  useEffect(() => {
    if (balance.data) setAmount(balance.data.availableMxn > 0 ? String(balance.data.availableMxn) : "");
  }, [appointmentId, balance.data?.availableMxn]);

  function pick(id: string) {
    setAppointmentId(id);
    setAmountError(null);
    setFormError(null);
  }

  async function submit() {
    if (!appointmentId) {
      setFormError(`Elige la ${label} que se va a cobrar.`);
      return;
    }
    const value = Number(amount);
    if (!/^\d+$/.test(amount.trim()) || value < 1) {
      setAmountError("Escribe el monto en pesos, sin centavos.");
      return;
    }
    if (balance.data && value > available) {
      setAmountError(available > 0 ? `Solo faltan ${formatCurrency(available)} por registrar.` : "Esta cita ya no tiene nada por cobrar.");
      return;
    }
    setAmountError(null);
    setFormError(null);
    try {
      const saved = await create.mutateAsync({ appointmentId, amountMxn: value, method, status });
      onSaved(saved);
    } catch (caught) {
      const error = toApiError(caught);
      if (error.code === "SALDO_EXCEDIDO" || error.fields?.montoMxn) {
        setAmountError(error.fields?.montoMxn ?? error.message);
        void balance.refetch();
        return;
      }
      setFormError(error.message);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!create.isPending) onClose();
      }}
      title="Registrar cobro"
      description={
        fixed
          ? `${fixed.customerName} · ${fixed.serviceName} · ${fixed.start}. Puede ser un anticipo: se registra lo que falte después.`
          : `Elige la ${label} y cuánto se cobra. Puede ser un anticipo: se registra lo que falte después.`
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={create.isPending}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={create.isPending} disabled={!selected || (balance.isSuccess && available === 0)}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {fixed ? null : (
        <>
        <div className="max-w-[220px]">
          <Input label="Día" type="date" value={date} onChange={(e) => { setDate(e.target.value); setAppointmentId(null); }} />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">{appointmentLabel}</p>
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 p-1">
            {day.isLoading ? (
              <p className="px-3 py-6 text-center text-sm text-zinc-500">Cargando…</p>
            ) : day.isError ? (
              <div className="px-3 py-4 text-center text-sm text-rose-600">
                {toApiError(day.error).message}{" "}
                <button type="button" className="underline" onClick={() => void day.refetch()}>Reintentar</button>
              </div>
            ) : options.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-zinc-500">No hay {label}s ese día. Elige otro día.</p>
            ) : (
              options.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => pick(a.id)}
                  aria-pressed={a.id === appointmentId}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition",
                    a.id === appointmentId
                      ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)]/60"
                      : "border-transparent hover:border-zinc-200 hover:bg-zinc-50",
                  )}
                >
                  <span className="min-w-0">
                    <span className="tabular-nums font-medium text-zinc-900">{a.start}</span>
                    <span className="mx-2 text-zinc-300">·</span>
                    <span className="text-zinc-800">{a.customerName}</span>
                    <span className="block truncate text-xs text-zinc-500">{a.serviceName} · {APPOINTMENT_STATUS_LABELS[a.status]}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-zinc-700">{formatCurrency(a.priceMxn ?? 0)}</span>
                </button>
              ))
            )}
          </div>
        </div>
        </>
        )}

        {selected ? (
          balance.isLoading ? (
            <p className="text-sm text-zinc-500">Revisando lo que falta por pagar…</p>
          ) : balance.isError ? (
            <p className="text-sm text-rose-600">{toApiError(balance.error).message}</p>
          ) : balance.data ? (
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs sm:grid-cols-4">
              <Figure label="Total" value={balance.data.totalMxn} />
              <Figure label="Pagado" value={balance.data.paidMxn} />
              <Figure label="Pendiente" value={balance.data.pendingMxn} />
              <Figure label="Falta registrar" value={balance.data.availableMxn} strong />
            </div>
          ) : null
        ) : null}

        {selected && balance.isSuccess && available === 0 ? (
          <p className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600">
            Esta {label} ya está cubierta. Si hay un cobro equivocado, anúlalo y registra el correcto.
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Monto (MXN)"
            type="number"
            inputMode="numeric"
            min={1}
            step={10}
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setAmountError(null); }}
            error={amountError ?? undefined}
            disabled={!selected}
          />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">Método de pago</span>
            <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={SELECT}>
              <option value="cash">Efectivo</option>
              <option value="card">Tarjeta</option>
              <option value="transfer">Transferencia</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">Estado</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as "paid" | "pending")} className={SELECT}>
              <option value="paid">Pagado</option>
              <option value="pending">Pendiente</option>
            </select>
          </label>
        </div>

        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}

function Figure({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={cn("mt-0.5 tabular-nums", strong ? "font-semibold text-zinc-900" : "text-zinc-700")}>{formatCurrency(value)}</p>
    </div>
  );
}
