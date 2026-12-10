import { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Clock3, MapPin, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import {
  cancelPublicAppointment,
  confirmPublicAppointment,
  getPublicAppointment,
  reschedulePublicAppointment,
  type PublicAppointmentSummary,
} from "@/api/publicAppointments";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import type { AppointmentStatus } from "@/modules/appointments/types";
import { APPOINTMENT_STATUS_LABELS } from "@/modules/appointments/types";
import { toApiError } from "@/utils/errors";
import { formatDate } from "@/utils/format";
import { applyTenantTheme } from "@/utils/tenant";
import { todayLocalIso } from "@/utils/forms";

const STATUS_TONE: Record<AppointmentStatus, BadgeTone> = {
  pending: "warning",
  confirmed: "success",
  in_progress: "brand",
  completed: "neutral",
  cancelled: "danger",
  no_show: "neutral",
};

type PageState =
  | { kind: "loading" }
  | { kind: "error"; title: string; message: string; retryable: boolean }
  | { kind: "ready"; data: PublicAppointmentSummary };

export default function ConfirmAppointmentView({ token }: { token: string }) {
  const [state, setState] = useState<PageState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [isActing, setIsActing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<"success" | "error">("success");
  const [rescheduling, setRescheduling] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [newStart, setNewStart] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    void getPublicAppointment(token)
      .then((data) => {
        if (!active) return;
        if (data.business.theme) applyTenantTheme(data.business.theme);
        setNewDate(data.appointment.date);
        setNewStart(data.appointment.start);
        setState({ kind: "ready", data });
      })
      .catch((caught) => {
        if (!active) return;
        const error = toApiError(caught);
        if (error.code === "TOKEN_EXPIRED" || error.status === 410) {
          setState({ kind: "error", title: "Enlace expirado", message: error.message, retryable: false });
        } else if (error.status === 404) {
          setState({ kind: "error", title: "Enlace inválido", message: error.message, retryable: false });
        } else {
          setState({ kind: "error", title: "No pudimos cargar tu cita", message: error.message, retryable: true });
        }
      });
    return () => { active = false; };
  }, [token, reloadKey]);

  async function runAction(action: "confirm" | "cancel") {
    setIsActing(true);
    setNotice(null);
    setFormError(null);
    try {
      const data = action === "confirm"
        ? await confirmPublicAppointment(token)
        : await cancelPublicAppointment(token);
      setState({ kind: "ready", data });
      setNoticeTone("success");
      if (data.already) {
        setNotice(action === "confirm" ? "Esta cita ya estaba confirmada." : "Esta cita ya estaba cancelada.");
      } else {
        setNotice(action === "confirm" ? "¡Cita confirmada! Te esperamos." : "Cita cancelada. El negocio fue notificado.");
      }
    } catch (caught) {
      setNoticeTone("error");
      setNotice(toApiError(caught).message);
    } finally {
      setIsActing(false);
    }
  }

  async function submitReschedule() {
    setFormError(null);
    setNotice(null);
    if (!newDate || !newStart) {
      setFormError("Elige la nueva fecha y hora.");
      return;
    }
    if (newDate < todayLocalIso()) {
      setFormError("Elige una fecha de hoy en adelante.");
      return;
    }
    setIsActing(true);
    try {
      const data = await reschedulePublicAppointment(token, { date: newDate, start: newStart });
      setState({ kind: "ready", data });
      setRescheduling(false);
      setNoticeTone("success");
      setNotice("Cita reprogramada. Queda pendiente de confirmación.");
    } catch (caught) {
      setNoticeTone("error");
      setNotice(toApiError(caught).message);
    } finally {
      setIsActing(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] px-4 py-10">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Cita:AI</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-900">Confirma tu cita</h1>
        </div>

        {state.kind === "loading" ? (
          <Card className="border-zinc-200 shadow-none">
            <CardContent className="space-y-4 p-6">
              <div className="h-5 w-1/2 animate-pulse rounded bg-zinc-100" />
              <div className="h-24 animate-pulse rounded-xl bg-zinc-100" />
              <div className="h-10 animate-pulse rounded-xl bg-zinc-100" />
            </CardContent>
          </Card>
        ) : null}

        {state.kind === "error" ? (
          <Card className="border-zinc-200 shadow-none">
            <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <ShieldAlert className="h-6 w-6" />
              </span>
              <div>
                <p className="text-base font-semibold text-zinc-900">{state.title}</p>
                <p className="mt-1 text-sm text-zinc-600">{state.message || "Pide un nuevo enlace al negocio."}</p>
              </div>
              {state.retryable ? (
                <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)} leftIcon={<RefreshCw className="h-4 w-4" />}>
                  Reintentar
                </Button>
              ) : (
                <p className="text-xs text-zinc-500">Solicita un nuevo enlace al negocio por WhatsApp.</p>
              )}
            </CardContent>
          </Card>
        ) : null}

        {state.kind === "ready" ? (
          <>
            <Card className="overflow-hidden border-zinc-200 shadow-none">
              <div className="bg-[var(--tenant-primary)] px-5 py-4 text-[var(--tenant-primary-foreground)]">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium opacity-90">
                  <MapPin className="h-3.5 w-3.5" /> {state.data.business.name}
                </p>
                <p className="mt-1 text-lg font-semibold">{state.data.appointment.serviceName}</p>
              </div>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-zinc-900">{state.data.appointment.customerName}</p>
                    <p className="text-xs text-zinc-500">Cita con {state.data.appointment.professionalName}</p>
                  </div>
                  <Badge tone={STATUS_TONE[state.data.appointment.status]} dot>
                    {APPOINTMENT_STATUS_LABELS[state.data.appointment.status]}
                  </Badge>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
                  <p className="inline-flex items-center gap-2 text-sm font-medium text-zinc-900">
                    <CalendarClock className="h-4 w-4 text-[var(--tenant-primary)]" />
                    {formatDate(state.data.appointment.date)}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-2 text-sm text-zinc-600">
                    <Clock3 className="h-4 w-4 text-zinc-400" />
                    <span className="tabular-nums">{state.data.appointment.start} – {state.data.appointment.end}</span>
                  </p>
                  {state.data.appointment.note ? (
                    <p className="mt-2 text-xs text-zinc-500">{state.data.appointment.note}</p>
                  ) : null}
                </div>

                {notice ? (
                  <div
                    className={
                      noticeTone === "success"
                        ? "flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
                        : "flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                    }
                  >
                    {noticeTone === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
                    <span>{notice}</span>
                  </div>
                ) : null}

                <div className="space-y-2">
                  {state.data.actions.canConfirm ? (
                    <Button className="w-full" onClick={() => void runAction("confirm")} disabled={isActing} leftIcon={<CheckCircle2 className="h-4 w-4" />}>
                      {isActing ? "Un momento..." : "Confirmar cita"}
                    </Button>
                  ) : null}
                  {state.data.actions.canReschedule ? (
                    <Button variant="outline" className="w-full" onClick={() => { setRescheduling((v) => !v); setFormError(null); }} disabled={isActing} leftIcon={<RefreshCw className="h-4 w-4" />}>
                      Reprogramar
                    </Button>
                  ) : null}
                  {state.data.actions.canCancel ? (
                    <Button variant="danger" className="w-full" onClick={() => void runAction("cancel")} disabled={isActing} leftIcon={<XCircle className="h-4 w-4" />}>
                      Cancelar cita
                    </Button>
                  ) : null}
                  {!state.data.actions.canConfirm && !state.data.actions.canReschedule && !state.data.actions.canCancel ? (
                    <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-center text-sm text-zinc-600">
                      {state.data.appointment.status === "completed"
                        ? "Esta cita ya se completó. ¡Gracias por tu visita!"
                        : state.data.appointment.status === "cancelled"
                          ? "Esta cita está cancelada. Si necesitas otra, contacta al negocio."
                          : state.data.appointment.status === "no_show"
                            ? "Esta cita se marcó como no asistida. Contacta al negocio si necesitas ayuda."
                            : "Esta cita ya no requiere acciones."}
                    </p>
                  ) : null}
                </div>

                {rescheduling ? (
                  <div className="space-y-3 rounded-xl border border-zinc-200 p-4">
                    <p className="text-sm font-medium text-zinc-900">Elige la nueva fecha y hora</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input label="Fecha" type="date" min={todayLocalIso()} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                      <Input label="Hora" type="time" value={newStart} onChange={(e) => setNewStart(e.target.value)} />
                    </div>
                    {formError ? <p className="text-xs text-rose-600">{formError}</p> : null}
                    <div className="flex gap-2">
                      <Button className="flex-1" onClick={() => void submitReschedule()} disabled={isActing}>
                        {isActing ? "Guardando..." : "Guardar nueva fecha"}
                      </Button>
                      <Button variant="outline" onClick={() => setRescheduling(false)} disabled={isActing}>Cancelar</Button>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
            <p className="text-center text-[11px] text-zinc-400">
              Este enlace es personal. Si no reconoces esta cita, ignora el mensaje.
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}
