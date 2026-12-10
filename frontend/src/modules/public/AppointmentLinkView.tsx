import { useState } from "react";
import { CalendarClock, CheckCircle2, Link2Off, RefreshCcw, XCircle } from "lucide-react";
import { useParams } from "react-router-dom";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  useCancelPublicAppointment,
  useConfirmPublicAppointment,
  usePublicAppointment,
  usePublicSlots,
  useReschedulePublicAppointment,
} from "@/modules/appointments/hooks";
import { APPOINTMENT_STATUS_LABELS, type AppointmentStatus, type PublicSlot } from "@/modules/appointments/types";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatDate } from "@/utils/format";
import { toUpperText } from "@/utils/forms";

const STATUS_TONE: Record<AppointmentStatus, BadgeTone> = {
  pending: "warning",
  confirmed: "info",
  in_progress: "brand",
  completed: "success",
  cancelled: "neutral",
  no_show: "danger",
};

type Panel = "none" | "reschedule" | "cancel";

/** Hoy en el navegador. La API valida contra la zona del negocio [SUPUESTO: el cliente está en la misma zona]. */
function browserToday(): string {
  return new Date().toLocaleDateString("en-CA");
}

/**
 * Página del enlace de la cita (`/c/:token`, spec 005). Sin sesión ni menú: el token es la credencial.
 * El cliente ve su cita y, antes del límite de cambios, la confirma, la cambia de fecha u hora o la cancela.
 */
export default function AppointmentLinkView() {
  const { token = "" } = useParams<{ token: string }>();
  const appointment = usePublicAppointment(token);
  const confirm = useConfirmPublicAppointment(token);
  const cancel = useCancelPublicAppointment(token);
  const reschedule = useReschedulePublicAppointment(token);

  const [panel, setPanel] = useState<Panel>("none");
  const [done, setDone] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [date, setDate] = useState(browserToday());
  const [slot, setSlot] = useState<PublicSlot | null>(null);
  const [linkBrokenAfterAction, setLinkBrokenAfterAction] = useState(false);

  const slots = usePublicSlots(token, date, panel === "reschedule" && date >= browserToday());

  const loadError = appointment.isError ? toApiError(appointment.error) : null;
  const linkBroken = linkBrokenAfterAction || loadError?.status === 404 || loadError?.status === 410;
  const busy = confirm.isPending || cancel.isPending || reschedule.isPending;

  function openPanel(next: Panel) {
    setPanel(next);
    setDone(null);
    setActionError(null);
    setReasonError(null);
    setSlot(null);
  }

  function onActionError(error: unknown) {
    const apiError = toApiError(error);
    if (apiError.status === 404 || apiError.status === 410) {
      setLinkBrokenAfterAction(true);
      return;
    }
    if (apiError.fields?.motivo) {
      setReasonError(apiError.fields.motivo);
      return;
    }
    setActionError(apiError.message);
    // Un 409 por horario ocupado o fuera de tiempo: las horas y el límite pudieron cambiar.
    if (apiError.status === 409) {
      setSlot(null);
      void slots.refetch();
      void appointment.refetch();
    }
  }

  function doConfirm() {
    setActionError(null);
    confirm.mutate(undefined, {
      onSuccess: () => setDone("¡Listo! Tu cita quedó confirmada."),
      onError: onActionError,
    });
  }

  function doCancel() {
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setReasonError("Cuéntanos en pocas palabras por qué cancelas.");
      return;
    }
    setReasonError(null);
    setActionError(null);
    cancel.mutate(trimmed, {
      onSuccess: () => {
        setPanel("none");
        setDone("Tu cita quedó cancelada. Este enlace ya no se podrá usar.");
      },
      onError: onActionError,
    });
  }

  function doReschedule() {
    if (!slot) {
      setActionError("Elige una de las horas libres.");
      return;
    }
    setActionError(null);
    reschedule.mutate(slot, {
      onSuccess: (next) => {
        setPanel("none");
        setSlot(null);
        setDone(`Tu cita cambió al ${formatDate(next.date)} a las ${next.start}. Puedes seguir usando este enlace.`);
      },
      onError: onActionError,
    });
  }

  const data = appointment.data;
  const active = data ? data.status === "pending" || data.status === "confirmed" : false;

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-md space-y-4">
        {appointment.isLoading ? (
          <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-12 text-center text-sm text-zinc-500">Cargando tu cita…</div>
        ) : linkBroken ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <Link2Off className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-base font-semibold text-zinc-900">Este enlace ya no funciona</h1>
            <p className="mt-1.5 text-sm text-zinc-500">
              Puede que la cita se haya cancelado, cambiado desde el negocio o que el enlace haya vencido. Pide uno nuevo al negocio.
            </p>
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-center">
            <h1 className="text-base font-semibold text-zinc-900">No pudimos abrir tu cita</h1>
            <p className="mt-1.5 text-sm text-zinc-500">{loadError.message}</p>
            <Button className="mt-5" variant="outline" leftIcon={<RefreshCcw className="h-4 w-4" />} onClick={() => void appointment.refetch()}>
              Reintentar
            </Button>
          </div>
        ) : data ? (
          <>
            <header className="px-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{data.businessName}</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">Tu cita</h1>
            </header>

            {done ? (
              <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {done}
              </p>
            ) : null}

            <section className="rounded-2xl border border-zinc-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold capitalize text-zinc-900">{formatDate(data.date)}</p>
                  <p className="text-sm tabular-nums text-zinc-700">{data.start} – {data.end}</p>
                </div>
                <Badge tone={STATUS_TONE[data.status]} dot>{APPOINTMENT_STATUS_LABELS[data.status]}</Badge>
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex gap-2"><dt className="text-zinc-500">Servicio:</dt><dd className="text-zinc-800">{data.serviceName}</dd></div>
                <div className="flex gap-2"><dt className="text-zinc-500">Te atiende:</dt><dd className="text-zinc-800">{data.professionalName}</dd></div>
              </dl>
            </section>

            {active && data.canChange ? (
              <>
                <p className="px-1 text-xs text-zinc-500">
                  Puedes confirmar, cambiar o cancelar hasta el {formatDate(data.changeDeadlineDate)} a las {data.changeDeadlineTime}.
                </p>

                {panel === "none" ? (
                  <div className="grid gap-2">
                    {data.status === "pending" ? (
                      <Button onClick={doConfirm} isLoading={confirm.isPending} disabled={busy} leftIcon={<CheckCircle2 className="h-4 w-4" />}>
                        Confirmar asistencia
                      </Button>
                    ) : null}
                    <Button variant="outline" onClick={() => openPanel("reschedule")} disabled={busy} leftIcon={<CalendarClock className="h-4 w-4" />}>
                      Cambiar fecha u hora
                    </Button>
                    <Button variant="outline" onClick={() => openPanel("cancel")} disabled={busy} leftIcon={<XCircle className="h-4 w-4" />}>
                      Cancelar cita
                    </Button>
                  </div>
                ) : null}

                {panel === "reschedule" ? (
                  <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
                    <p className="text-sm font-semibold text-zinc-900">Elige otro día y hora</p>
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-medium text-zinc-600">Día</span>
                      <input
                        type="date"
                        min={browserToday()}
                        value={date}
                        onChange={(e) => { setDate(e.target.value); setSlot(null); setActionError(null); }}
                        className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
                      />
                    </label>
                    <div>
                      <p className="mb-1.5 text-xs font-medium text-zinc-600">Horas libres</p>
                      {date < browserToday() ? (
                        <p className="text-xs text-zinc-500">Elige hoy o un día futuro.</p>
                      ) : slots.isLoading ? (
                        <p className="text-xs text-zinc-500">Buscando horas libres…</p>
                      ) : slots.isError ? (
                        <p className="text-xs text-zinc-500">
                          No pudimos cargar las horas.{" "}
                          <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => void slots.refetch()}>Reintentar</button>
                        </p>
                      ) : (slots.data ?? []).length === 0 ? (
                        <p className="text-xs text-zinc-500">No hay horas libres ese día. Prueba con otro.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {(slots.data ?? []).map((option) => (
                            <button
                              key={option.iso}
                              type="button"
                              onClick={() => { setSlot(option); setActionError(null); }}
                              className={cn(
                                "rounded-lg border px-3 py-2 text-sm font-medium tabular-nums transition",
                                slot?.iso === option.iso
                                  ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)]"
                                  : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300",
                              )}
                            >
                              {option.start}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500">Si estaba confirmada, el negocio tendrá que confirmarla de nuevo.</p>
                    <div className="flex gap-2">
                      <Button onClick={doReschedule} isLoading={reschedule.isPending} disabled={!slot}>
                        {slot ? `Cambiar a las ${slot.start}` : "Cambiar"}
                      </Button>
                      <Button variant="outline" onClick={() => openPanel("none")} disabled={reschedule.isPending}>Volver</Button>
                    </div>
                  </section>
                ) : null}

                {panel === "cancel" ? (
                  <section className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4">
                    <p className="text-sm font-semibold text-zinc-900">¿Por qué cancelas?</p>
                    <textarea
                      value={reason}
                      maxLength={500}
                      rows={3}
                      onChange={(e) => { setReason(toUpperText(e.target.value)); setReasonError(null); }}
                      placeholder="POR EJEMPLO: NO PUEDO ASISTIR ESE DÍA"
                      aria-invalid={Boolean(reasonError)}
                      className={cn(
                        "w-full rounded-xl border bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]",
                        reasonError ? "border-rose-300" : "border-zinc-200",
                      )}
                    />
                    {reasonError ? <p className="text-xs text-rose-600">{reasonError}</p> : null}
                    <p className="text-[11px] text-zinc-500">Después de cancelar, este enlace ya no se podrá usar.</p>
                    <div className="flex gap-2">
                      <Button onClick={doCancel} isLoading={cancel.isPending}>Cancelar cita</Button>
                      <Button variant="outline" onClick={() => openPanel("none")} disabled={cancel.isPending}>Volver</Button>
                    </div>
                  </section>
                ) : null}
              </>
            ) : active ? (
              <p className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-600">
                Ya no es posible hacer cambios desde aquí (el límite fue el {formatDate(data.changeDeadlineDate)} a las{" "}
                {data.changeDeadlineTime}). Si necesitas algo, comunícate con {data.businessName}.
              </p>
            ) : data.status === "cancelled" && !done ? (
              <p className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-600">Esta cita fue cancelada.</p>
            ) : null}

            {actionError ? (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{actionError}</p>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
