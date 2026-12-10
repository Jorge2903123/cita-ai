import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/utils/cn";
import { toUpperText } from "@/utils/forms";
import type { Appointment } from "../types";

export interface CancelAppointmentModalProps {
  appointment: Appointment | null;
  appointmentLabel: string;
  isSaving: boolean;
  /** Error de la API (mensaje general o del campo `motivo`). */
  error?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

const MAX_REASON = 500;

/** La API exige motivo para cancelar y revoca el enlace público de la cita. */
export function CancelAppointmentModal({
  appointment,
  appointmentLabel,
  isSaving,
  error,
  onClose,
  onConfirm,
}: CancelAppointmentModalProps) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setReason("");
    setLocalError(null);
  }, [appointment?.id]);

  function submit() {
    const trimmed = reason.trim();
    if (!trimmed) {
      setLocalError("Escribe el motivo de la cancelación.");
      return;
    }
    setLocalError(null);
    onConfirm(trimmed);
  }

  const label = appointmentLabel.toLowerCase();
  const shownError = localError ?? error ?? null;

  return (
    <Modal
      open={Boolean(appointment)}
      onClose={onClose}
      title={`Cancelar ${label}`}
      description={
        appointment
          ? `${appointment.customerName} · ${appointment.serviceName} · ${appointment.start}. El enlace que recibió el cliente dejará de funcionar.`
          : undefined
      }
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>Volver</Button>
          <Button onClick={submit} isLoading={isSaving}>Cancelar {label}</Button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-zinc-700">Motivo</span>
        <textarea
          value={reason}
          maxLength={MAX_REASON}
          rows={3}
          onChange={(e) => setReason(toUpperText(e.target.value))}
          placeholder="POR EJEMPLO: EL CLIENTE NO PUEDE ASISTIR"
          aria-invalid={Boolean(shownError)}
          className={cn(
            "w-full rounded-xl border bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none transition",
            "focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]",
            shownError ? "border-rose-300" : "border-zinc-200",
          )}
        />
        {shownError ? <p className="mt-1.5 text-xs text-rose-600">{shownError}</p> : null}
      </label>
    </Modal>
  );
}
