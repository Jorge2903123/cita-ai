import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/hooks/useAuth";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatDate } from "@/utils/format";
import { addMinutesToTime, minutesToLabel, toUpperText } from "@/utils/forms";
import { todayInZone } from "@/utils/timezone";
import { AVAILABILITY_LABELS, toMinutes } from "../availability";
import {
  useAppointmentsContext,
  useAvailableSlots,
  useBookingProfessionals,
  useRescheduleAppointment,
} from "../hooks";
import type { Appointment, CreateAppointmentResult } from "../types";

export interface RescheduleModalProps {
  appointment: Appointment | null;
  onClose: () => void;
  onDone: (result: CreateAppointmentResult) => void;
}

type FieldKey = "date" | "start" | "professional" | "reason";
type FieldErrors = Partial<Record<FieldKey, string>>;

// Campo del contrato v1 (details.campos) → campo del formulario.
const API_FIELDS: Record<string, FieldKey> = { inicio: "start", profesionalId: "professional", motivo: "reason" };

const SELECT_CLASS =
  "h-10 w-full rounded-xl border bg-white px-3 text-sm text-zinc-900 shadow-sm outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:bg-zinc-50 disabled:text-zinc-500";

/**
 * Mover la cita a otro día u hora (y, si es admin, a otro profesional). API `reprogramarCita`:
 * una cita confirmada vuelve a pendiente y el enlace del cliente deja de funcionar.
 */
export function RescheduleModal({ appointment, onClose, onDone }: RescheduleModalProps) {
  const t = useDynamicLabel();
  const { user } = useAuth();
  const ctx = useAppointmentsContext();
  const today = todayInZone(ctx.timeZone);
  const appointmentLabel = t("appointment", "Cita").toLowerCase();
  const professionalLabel = t("professional", "Profesional");
  const open = Boolean(appointment);

  // El staff solo mueve citas de su propio profesional y no puede pasarlas a otro (403).
  const isStaff = user?.role === "staff";

  const professionalsQuery = useBookingProfessionals();
  const professionals = useMemo(() => professionalsQuery.data ?? [], [professionalsQuery.data]);
  const reschedule = useRescheduleAppointment();

  const [date, setDate] = useState(today);
  const [start, setStart] = useState("");
  const [professionalId, setProfessionalId] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!appointment) return;
    setDate(appointment.date < today ? today : appointment.date);
    setStart("");
    setProfessionalId(appointment.professionalId);
    setReason("");
    setErrors({});
    setFormError(null);
    reschedule.reset();
    // Solo al abrir otra cita.
  }, [appointment?.id]);

  const durationMin = appointment ? Math.max(toMinutes(appointment.end) - toMinutes(appointment.start), 5) : 0;
  const end = start ? addMinutesToTime(start, durationMin) : "";
  const slotsQuery = useAvailableSlots(
    { date, serviceId: appointment?.serviceId ?? "", professionalId },
    open && date >= today,
  );
  const slots = (slotsQuery.data ?? []).filter((s) => s.professionalId === professionalId);

  function clearError(key: FieldKey) {
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFormError(null);
  }

  function submit() {
    if (!appointment) return;
    const next: FieldErrors = {};
    if (!date) next.date = "Elige la fecha.";
    else if (date < today) next.date = "Elige hoy o un día futuro.";
    if (!start) next.start = "Elige una hora libre o escríbela.";
    if (!professionalId) next.professional = `Elige un ${professionalLabel.toLowerCase()}.`;
    const sameSlot = date === appointment.date && start === appointment.start && professionalId === appointment.professionalId;
    if (start && sameSlot) next.start = "Es la misma fecha y hora que ya tiene.";
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    reschedule.mutate(
      {
        id: appointment.id,
        input: {
          date,
          start,
          professionalId: professionalId !== appointment.professionalId ? professionalId : undefined,
          reason: reason.trim() || undefined,
        },
      },
      {
        onSuccess: onDone,
        onError: (error) => {
          const apiError = toApiError(error);
          const fieldErrors: FieldErrors = {};
          for (const [field, message] of Object.entries(apiError.fields ?? {})) {
            const key = API_FIELDS[field];
            if (key) fieldErrors[key] = message;
          }
          setErrors(fieldErrors);
          setFormError(Object.keys(fieldErrors).length > 0 ? null : apiError.message);
        },
      },
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Reprogramar ${appointmentLabel}`}
      description={
        appointment
          ? `${appointment.customerName} · ${appointment.serviceName}. Hoy está el ${formatDate(appointment.date)} a las ${appointment.start}.`
          : undefined
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={reschedule.isPending}>Volver</Button>
          <Button onClick={submit} isLoading={reschedule.isPending}>Mover {appointmentLabel}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nueva fecha"
            type="date"
            min={today}
            value={date}
            onChange={(e) => { setDate(e.target.value); setStart(""); clearError("date"); }}
            error={errors.date}
          />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">{professionalLabel}</span>
            <select
              value={professionalId}
              onChange={(e) => { setProfessionalId(e.target.value); setStart(""); clearError("professional"); }}
              className={cn(SELECT_CLASS, errors.professional ? "border-rose-300" : "border-zinc-200")}
              disabled={isStaff || professionalsQuery.isLoading}
              aria-invalid={Boolean(errors.professional)}
            >
              {/* La cita puede ser de un profesional que ya no está en la lista de activos. */}
              {appointment && !professionals.some((p) => p.id === appointment.professionalId) ? (
                <option value={appointment.professionalId}>{appointment.professionalName}</option>
              ) : null}
              {professionals.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}{option.availability !== "available" ? ` · ${AVAILABILITY_LABELS[option.availability]}` : ""}
                </option>
              ))}
            </select>
            {errors.professional ? <p className="mt-1.5 text-xs text-rose-600">{errors.professional}</p> : null}
          </label>
        </div>

        <section>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">Horas libres</p>
          {date < today ? null : slotsQuery.isLoading ? (
            <p className="text-xs text-zinc-500">Buscando horas libres…</p>
          ) : slotsQuery.isError ? (
            <p className="text-xs text-zinc-500">No pudimos cargar las horas libres. Puedes escribir la hora.</p>
          ) : slots.length === 0 ? (
            <p className="text-xs text-zinc-500">No hay horas libres ese día. Puedes escribir una hora o elegir otro día.</p>
          ) : (
            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {slots.map((slot) => (
                <button
                  key={slot.start}
                  type="button"
                  onClick={() => { setStart(slot.start); clearError("start"); }}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition",
                    start === slot.start
                      ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50",
                  )}
                >
                  {slot.start}
                </button>
              ))}
            </div>
          )}
        </section>

        <Input
          label="Hora de inicio"
          type="time"
          step={300}
          value={start}
          onChange={(e) => { setStart(e.target.value); clearError("start"); }}
          error={errors.start}
          hint={errors.start ? undefined : end ? `Termina a las ${end} (${minutesToLabel(durationMin)}).` : "Elige una hora libre o escríbela."}
        />

        <Input
          label="Motivo (opcional)"
          value={reason}
          maxLength={500}
          onChange={(e) => { setReason(toUpperText(e.target.value)); clearError("reason"); }}
          placeholder="POR EJEMPLO: EL CLIENTE PIDIÓ CAMBIO"
          error={errors.reason}
        />

        <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
          Si estaba confirmada, vuelve a quedar pendiente. El enlace que tenía el cliente deja de funcionar: genera uno nuevo
          desde el detalle para enviárselo.
        </p>

        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
