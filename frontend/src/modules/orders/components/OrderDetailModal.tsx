import { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Plus,
  Trash2,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useStaffList } from "@/modules/staff/hooks";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatCurrency, formatDate } from "@/utils/format";
import { useOrderPayments } from "@/modules/billing/hooks";
import { RegisterPaymentModal } from "@/modules/billing/components/RegisterPaymentModal";
import type { PaymentRecord } from "@/modules/billing/types";
import { useVehicle, useVehicleOwners } from "@/modules/vehicles/hooks";
import { vehicleTitle } from "@/modules/vehicles/types";
import { useChangeOrderStatus, useOrder, useUpdateOrderLine } from "../hooks";
import {
  canEditOrderLines,
  isOrderFinal,
  LINE_TYPE_LABELS,
  nextOrderStatus,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  previousOrderStatus,
  type OrderLine,
  type OrderStatus,
  type WorkOrder,
} from "../types";
import { OrderLineFormModal } from "./OrderLineFormModal";

export interface OrderDetailModalProps {
  /** Fila de la lista (se muestra mientras llega la orden al día). `null` = cerrado. */
  order: WorkOrder | null;
  onClose: () => void;
}

const METHOD_LABELS: Record<string, string> = { cash: "Efectivo", card: "Tarjeta", transfer: "Transferencia" };
const PAYMENT_STATUS_LABELS: Record<string, string> = { paid: "Pagado", pending: "Pendiente", cancelled: "Anulado" };

export function OrderDetailModal({ order: snapshot, onClose }: OrderDetailModalProps) {
  const { role } = useTenant();
  const isAdmin = role === "admin";
  const detail = useOrder(snapshot?.id ?? null, snapshot);
  const order = detail.data ?? snapshot;
  const vehicle = useVehicle(order?.vehicleId ?? null, null);
  const owners = useVehicleOwners(vehicle.data ? [vehicle.data.customerId] : []);
  const staff = useStaffList();
  const changeStatus = useChangeOrderStatus();
  const updateLine = useUpdateOrderLine();

  const [lineForm, setLineForm] = useState<{ open: boolean; line: OrderLine | null }>({ open: false, line: null });
  const [payOpen, setPayOpen] = useState(false);
  const [action, setAction] = useState<"cancel" | "deliver" | null>(null);
  const [reason, setReason] = useState("");
  const [authorize, setAuthorize] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setLineForm({ open: false, line: null });
    setPayOpen(false);
    setAction(null);
    setReason("");
    setAuthorize(false);
    setActionError(null);
    setNotice(null);
    changeStatus.reset();
    updateLine.reset();
    // Solo al cambiar de orden.
  }, [snapshot?.id]);

  if (!order) return null;

  const owner = vehicle.data ? owners.byId.get(vehicle.data.customerId) : undefined;
  const mechanic = (staff.data ?? []).find((s) => s.id === order.professionalId);
  const editableLines = canEditOrderLines(order.status);
  const final = isOrderFinal(order.status);
  const next = nextOrderStatus(order.status);
  const previous = previousOrderStatus(order.status);
  const paidMxn = Math.max(0, order.totalMxn - order.balanceMxn);
  const activeLines = order.lines.filter((l) => l.active);
  const inactiveLines = order.lines.filter((l) => !l.active);

  async function goTo(status: OrderStatus) {
    try {
      await changeStatus.mutateAsync({ id: order!.id, input: { status } });
      setNotice(`La orden pasó a ${ORDER_STATUS_LABELS[status].toLowerCase()}.`);
    } catch (error) {
      setNotice(null);
      setActionError(toApiError(error).message);
    }
  }

  function requestNext() {
    if (!next) return;
    if (next === "entregado" && order!.balanceMxn > 0) {
      setAction("deliver");
      setReason("");
      setAuthorize(false);
      setActionError(null);
      return;
    }
    void goTo(next);
  }

  async function confirmAction() {
    if (!action) return;
    const motivo = reason.trim();
    if (!motivo) {
      setActionError("Escribe el motivo.");
      return;
    }
    setActionError(null);
    try {
      await changeStatus.mutateAsync({
        id: order!.id,
        input:
          action === "cancel"
            ? { status: "cancelado", reason: motivo }
            : { status: "entregado", reason: motivo, authorizeDeliveryWithBalance: authorize },
      });
      setAction(null);
      setNotice(action === "cancel" ? "La orden quedó cancelada." : "Vehículo entregado.");
    } catch (error) {
      setActionError(toApiError(error).message);
    }
  }

  async function toggleLine(line: OrderLine) {
    try {
      await updateLine.mutateAsync({ id: order!.id, line, input: { active: !line.active } });
      setNotice(line.active ? "Línea quitada del total. Puedes reactivarla." : "Línea reactivada en el total.");
    } catch (error) {
      setNotice(null);
      setActionError(toApiError(error).message);
    }
  }

  const orderLabel = `Orden #${order.id}`;

  return (
    <Modal
      open
      onClose={() => { if (!changeStatus.isPending && !updateLine.isPending) onClose(); }}
      title={orderLabel}
      description={vehicle.data ? `${vehicleTitle(vehicle.data)} · ${vehicle.data.plates}` : "Cargando vehículo…"}
      size="lg"
      footer={<Button variant="outline" onClick={onClose} disabled={changeStatus.isPending || updateLine.isPending}>Cerrar</Button>}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={ORDER_STATUS_TONES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
          <span className="text-xs text-zinc-500">
            {order.createdAt ? `Abierta el ${formatDate(order.createdAt.slice(0, 10))}` : ""}
          </span>
          {owner ? <span className="text-xs text-zinc-500">· {owner.name}</span> : null}
          {mechanic ? <span className="text-xs text-zinc-500">· {mechanic.name}</span> : null}
        </div>

        {notice ? (
          <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="min-w-0 flex-1">{notice}</p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs sm:grid-cols-4">
          <Figure label="Total" value={order.totalMxn} />
          <Figure label="Pagado" value={paidMxn} />
          <Figure label="Saldo" value={order.balanceMxn} strong />
          <Figure label="Líneas" value={activeLines.length} isCount />
        </div>

        {!final ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 p-3">
            <span className="mr-auto text-xs font-medium uppercase tracking-wide text-zinc-500">Avanzar la orden</span>
            {previous ? (
              <Button size="sm" variant="outline" leftIcon={<ArrowLeftRight className="h-3.5 w-3.5" />} onClick={() => void goTo(previous)} isLoading={changeStatus.isPending}>
                Regresar a {ORDER_STATUS_LABELS[previous].toLowerCase()}
              </Button>
            ) : null}
            {next ? (
              <Button size="sm" onClick={requestNext} isLoading={changeStatus.isPending}>
                {next === "entregado" ? "Entregar" : `Pasar a ${ORDER_STATUS_LABELS[next].toLowerCase()}`}
              </Button>
            ) : null}
            <Button size="sm" variant="danger" leftIcon={<Ban className="h-3.5 w-3.5" />} onClick={() => { setAction("cancel"); setReason(""); setActionError(null); }} disabled={changeStatus.isPending}>
              Cancelar orden
            </Button>
          </div>
        ) : null}

        {order.cancelReason ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">Motivo de cancelación: {order.cancelReason}</p>
        ) : null}
        {order.deliveryAuthorizedAt ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Entregado con saldo pendiente y autorización registrada el {formatDate(order.deliveryAuthorizedAt.slice(0, 10))}.
          </p>
        ) : null}

        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Refacciones y mano de obra</p>
            {editableLines ? (
              <Button size="sm" variant="outline" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setLineForm({ open: true, line: null })}>
                Agregar línea
              </Button>
            ) : (
              <span className="text-xs text-zinc-500">Cotización cerrada</span>
            )}
          </div>

          {order.lines.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-zinc-200 px-3 py-6 text-center text-sm text-zinc-500">
              Aún no hay líneas. {editableLines ? "Agrega la primera para cotizar la orden." : ""}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-zinc-100 rounded-xl border border-zinc-200">
              {[...activeLines, ...inactiveLines].map((line) => (
                <li key={line.id} className={cn("flex items-center gap-3 px-3 py-2 text-sm", !line.active && "opacity-60")}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500">
                    {line.type === "refaccion" ? <ClipboardList className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-zinc-900">
                      {line.description}
                      {!line.active ? <span className="ml-1 text-[11px] font-normal text-zinc-500">(fuera del total)</span> : null}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {LINE_TYPE_LABELS[line.type]} · {line.quantity} × {formatCurrency(line.unitPriceMxn)}
                    </p>
                  </div>
                  <span className="shrink-0 tabular-nums text-zinc-700">{formatCurrency(line.quantity * line.unitPriceMxn)}</span>
                  {editableLines ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setLineForm({ open: true, line })}
                        className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
                        aria-label="Editar línea"
                        disabled={updateLine.isPending}
                      >
                        <Wrench className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleLine(line)}
                        className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
                        aria-label={line.active ? "Quitar del total" : "Reactivar en el total"}
                        disabled={updateLine.isPending}
                      >
                        {line.active ? <Trash2 className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {isAdmin ? <PaymentsSection order={order} onRegister={() => setPayOpen(true)} /> : null}

        {actionError && !action ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{actionError}</p>
        ) : null}
      </div>

      <OrderLineFormModal
        open={lineForm.open}
        orderId={order.id}
        line={lineForm.line}
        onClose={() => setLineForm({ open: false, line: null })}
        onSaved={(message) => { setLineForm({ open: false, line: null }); setNotice(message); }}
      />

      {isAdmin ? (
        <RegisterPaymentModal
          open={payOpen}
          appointmentLabel="Orden"
          order={{ id: order.id, label: orderLabel }}
          onClose={() => setPayOpen(false)}
          onSaved={(payment: PaymentRecord) => {
            setPayOpen(false);
            setNotice(`Cobro de ${formatCurrency(payment.amountMxn)} registrado.`);
          }}
        />
      ) : null}

      <Modal
        open={action !== null}
        onClose={() => { if (!changeStatus.isPending) setAction(null); }}
        title={action === "cancel" ? "Cancelar la orden" : "Entregar con saldo pendiente"}
        description={
          action === "cancel"
            ? "La orden quedará cancelada. No se puede deshacer y no debe tener cobros activos."
            : `Este vehículo tiene ${formatCurrency(order.balanceMxn)} pendientes. Registra el pago o autoriza la entrega con saldo.`
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setAction(null)} disabled={changeStatus.isPending}>Volver</Button>
            <Button variant={action === "cancel" ? "danger" : "primary"} onClick={() => void confirmAction()} isLoading={changeStatus.isPending}>
              {action === "cancel" ? "Cancelar orden" : "Entregar"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            label={action === "cancel" ? "Motivo de la cancelación" : "Motivo de la entrega con saldo"}
            value={reason}
            onChange={(e) => { setReason(e.target.value); setActionError(null); }}
            placeholder={action === "cancel" ? "El cliente decidió no reparar" : "El cliente recogerá y pagará después"}
            error={actionError ?? undefined}
          />
          {action === "deliver" ? (
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <input
                type="checkbox"
                checked={authorize}
                onChange={(e) => { setAuthorize(e.target.checked); setActionError(null); }}
                className="mt-0.5 h-4 w-4 rounded border-amber-300"
              />
              <span>Autorizo entregar el vehículo con saldo pendiente. Queda registrado en el historial de la orden.</span>
            </label>
          ) : null}
          {action === "deliver" && !authorize ? (
            <p className="flex items-start gap-2 text-xs text-zinc-500">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Solo el dueño del negocio puede autorizar una entrega con saldo. Sin la autorización, la API la rechaza.
            </p>
          ) : null}
        </div>
      </Modal>
    </Modal>
  );
}

function PaymentsSection({ order, onRegister }: { order: WorkOrder; onRegister: () => void }) {
  const payments = useOrderPayments(order.id);
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Cobros</p>
        <Button size="sm" variant="outline" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={onRegister}>
          Registrar cobro
        </Button>
      </div>
      {payments.isLoading ? (
        <p className="mt-2 text-sm text-zinc-500">Cargando cobros…</p>
      ) : payments.isError ? (
        <p className="mt-2 text-xs text-rose-600">
          {toApiError(payments.error).message}{" "}
          <button type="button" className="underline" onClick={() => void payments.refetch()}>Reintentar</button>
        </p>
      ) : (payments.data ?? []).length === 0 ? (
        <p className="mt-2 rounded-xl border border-dashed border-zinc-200 px-3 py-3 text-sm text-zinc-500">
          Sin cobros registrados. Puedes registrar un anticipo o el pago completo.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-zinc-100 rounded-xl border border-zinc-200">
          {(payments.data ?? []).map((payment) => (
            <li key={payment.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block tabular-nums font-medium text-zinc-900">{formatCurrency(payment.amountMxn)}</span>
                <span className="block text-xs text-zinc-500">
                  {METHOD_LABELS[payment.method] ?? payment.method} · {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
                  {payment.paidAt ? ` · ${formatDate(payment.paidAt.slice(0, 10))}` : ""}
                </span>
              </span>
              {payment.status === "cancelled" && payment.cancelReason ? (
                <span className="max-w-[12rem] truncate text-xs text-zinc-500" title={payment.cancelReason}>{payment.cancelReason}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Figure({ label, value, strong, isCount }: { label: string; value: number; strong?: boolean; isCount?: boolean }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={cn("mt-0.5 tabular-nums", strong ? "font-semibold text-zinc-900" : "text-zinc-700")}>
        {isCount ? value : formatCurrency(value)}
      </p>
    </div>
  );
}
