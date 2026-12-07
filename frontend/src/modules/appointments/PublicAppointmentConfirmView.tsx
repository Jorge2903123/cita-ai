import { useEffect, useState } from "react";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Sparkles,
  UserRound,
  XCircle,
} from "lucide-react";
import { useParams } from "react-router-dom";
import type { PublicAppointmentConfirmation } from "@/api/contracts";
import {
  cancelPublicAppointment,
  confirmPublicAppointment,
  getPublicAppointmentConfirmation,
} from "@/api/publicConfirmation";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SkeletonLoader } from "@/components/ui/SkeletonLoader";
import { APP_ENV } from "@/config/env";
import { toApiError } from "@/utils/errors";
import { formatDate } from "@/utils/format";
import {
  APPOINTMENT_STATUS_LABELS,
  type AppointmentStatus,
} from "./types";

const STATUS_TONE: Record<AppointmentStatus, BadgeTone> = {
  pending: "warning",
  confirmed: "info",
  completed: "success",
  cancelled: "neutral",
};

export default function PublicAppointmentConfirmView() {
  const { token } = useParams<{ token: string }>();
  const normalizedToken = (token ?? "").trim();

  const [data, setData] = useState<PublicAppointmentConfirmation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<
    "confirm" | "cancel" | null
  >(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!normalizedToken) {
      setIsLoading(false);
      setLoadError("El enlace de confirmación no es válido o está incompleto.");
      return;
    }

    let active = true;
    setIsLoading(true);
    setLoadError(null);
    setActionError(null);
    setConfirmingCancel(false);

    void getPublicAppointmentConfirmation(normalizedToken)
      .then((res) => {
        if (!active) return;
        setData(res);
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
  }, [normalizedToken, reloadTick]);

  async function handleConfirm() {
    if (!normalizedToken || !data) return;
    setSubmittingAction("confirm");
    setActionError(null);
    try {
      const updated = await confirmPublicAppointment({
        token: normalizedToken,
        customerNote: note.trim() || undefined,
      });
      setData(updated);
      setConfirmingCancel(false);
    } catch (caught) {
      setActionError(toApiError(caught).message);
    } finally {
      setSubmittingAction(null);
    }
  }

  async function handleCancel() {
    if (!normalizedToken || !data) return;
    setSubmittingAction("cancel");
    setActionError(null);
    try {
      const updated = await cancelPublicAppointment({
        token: normalizedToken,
        reason: note.trim() || undefined,
      });
      setData(updated);
      setConfirmingCancel(false);
    } catch (caught) {
      setActionError(toApiError(caught).message);
    } finally {
      setSubmittingAction(null);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8F9FA] px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-sm">
            <Building2 className="h-6 w-6" />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-400">
            {APP_ENV.appName}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900">
            {data?.tenantName ?? "Confirmación de cita"}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Revisa los detalles de tu reservación y confirma tu asistencia.
          </p>
        </div>

        {isLoading ? (
          <SkeletonLoader variant="cards" />
        ) : loadError || !data ? (
          <ErrorState
            compact
            title="No pudimos cargar tu cita"
            message={
              loadError ??
              "El enlace puede haber expirado o la cita ya no está disponible."
            }
            onRetry={
              normalizedToken
                ? () => setReloadTick((n) => n + 1)
                : undefined
            }
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-100 bg-zinc-50/70 px-6 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  Folio #{data.appointmentId}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-900">
                  {data.customerName}
                </p>
              </div>
              <Badge tone={STATUS_TONE[data.status]} dot>
                {APPOINTMENT_STATUS_LABELS[data.status]}
              </Badge>
            </div>

            <div className="space-y-4 p-6">
              {data.status === "confirmed" ? (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">¡Asistencia confirmada!</p>
                    <p className="mt-0.5 text-emerald-800">
                      Tu lugar está reservado. Te esperamos en la fecha y hora
                      indicadas.
                    </p>
                  </div>
                </div>
              ) : null}

              {data.status === "cancelled" ? (
                <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-700">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                  <div>
                    <p className="font-semibold text-zinc-900">
                      Cita cancelada
                    </p>
                    <p className="mt-0.5">
                      Esta reservación fue cancelada. Si necesitas reagendar,
                      contacta directamente al negocio.
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="grid gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 sm:grid-cols-2">
                <DetailRow
                  icon={<Sparkles className="h-4 w-4 text-zinc-400" />}
                  label="Servicio"
                  value={data.serviceName}
                />
                <DetailRow
                  icon={<UserRound className="h-4 w-4 text-zinc-400" />}
                  label="Especialista"
                  value={data.professionalName}
                />
                <DetailRow
                  icon={<CalendarDays className="h-4 w-4 text-zinc-400" />}
                  label="Fecha"
                  value={formatDate(data.date)}
                />
                <DetailRow
                  icon={<Clock3 className="h-4 w-4 text-zinc-400" />}
                  label="Horario"
                  value={`${data.start} – ${data.end}`}
                />
              </div>

              {actionError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {actionError}
                </p>
              ) : null}

              {data.canConfirm || data.canCancel ? (
                <div className="space-y-3 pt-1">
                  <Input
                    label={
                      confirmingCancel
                        ? "Motivo de cancelación (opcional)"
                        : "Nota para el negocio (opcional)"
                    }
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder={
                      confirmingCancel
                        ? "Ej. Surgió un imprevisto"
                        : "Ej. Llego 5 minutos antes"
                    }
                    disabled={submittingAction !== null}
                  />

                  {confirmingCancel ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
                      <p className="text-xs font-medium text-rose-900">
                        ¿Seguro que deseas cancelar esta cita? Esta acción no se
                        puede deshacer desde este enlace.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmingCancel(false)}
                          disabled={submittingAction !== null}
                        >
                          Volver
                        </Button>
                        <Button
                          size="sm"
                          className="bg-rose-600 text-white hover:bg-rose-700"
                          isLoading={submittingAction === "cancel"}
                          disabled={submittingAction !== null}
                          onClick={() => void handleCancel()}
                        >
                          Sí, cancelar cita
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      {data.canConfirm ? (
                        <Button
                          className="flex-1"
                          isLoading={submittingAction === "confirm"}
                          disabled={submittingAction !== null}
                          onClick={() => void handleConfirm()}
                        >
                          Confirmar asistencia
                        </Button>
                      ) : null}
                      {data.canCancel ? (
                        <Button
                          variant="outline"
                          className="flex-1"
                          disabled={submittingAction !== null}
                          onClick={() => setConfirmingCancel(true)}
                        >
                          Cancelar cita
                        </Button>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        )}

        <p className="mt-4 text-center text-[11px] text-zinc-400">
          Enlace seguro de confirmación sin registro · {APP_ENV.appName}
          {APP_ENV.useMockApi ? " · Demo: /confirm/demo-confirm-token" : ""}
        </p>
      </div>
    </div>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
          {label}
        </p>
        <p className="mt-0.5 text-sm font-medium text-zinc-900">{value}</p>
      </div>
    </div>
  );
}