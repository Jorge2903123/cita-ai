import { cn } from "@/utils/cn";
import { canTransition, type Appointment, type AppointmentStatus } from "../types";

export interface AppointmentActionsProps {
  appointment: Appointment;
  /** Deshabilita los botones mientras se guarda un cambio de esta cita. */
  busy?: boolean;
  onChangeStatus: (appointment: Appointment, status: AppointmentStatus) => void;
  /** Cancelar pide motivo: lo resuelve la vista con su propio modal. */
  onCancel: (appointment: Appointment) => void;
  /** Si se pasa, agrega el botón "Detalle" (historial, enlace del cliente, reprogramar). */
  onOpenDetail?: (appointment: Appointment) => void;
}

const BUTTON = "rounded-md border px-2 py-1 text-[11px] font-medium transition-all disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY = "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50";
const QUIET = "border-transparent text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700";

/**
 * Botones según las transiciones permitidas por la API:
 * Confirmar (pendiente) · Iniciar (pendiente o confirmada) · Completar (en curso) ·
 * No asistió (solo desde la hora de inicio) · Cancelar (pendiente o confirmada, con motivo).
 */
export function AppointmentActions({ appointment, busy, onChangeStatus, onCancel, onOpenDetail }: AppointmentActionsProps) {
  const { status } = appointment;
  const started = new Date(appointment.startsAt).getTime() <= Date.now();

  const showConfirm = status === "pending" && canTransition(status, "confirmed");
  const showStart = canTransition(status, "in_progress");
  const showComplete = canTransition(status, "completed");
  const showNoShow = started && canTransition(status, "no_show");
  const showCancel = canTransition(status, "cancelled");

  if (!showConfirm && !showStart && !showComplete && !showNoShow && !showCancel && !onOpenDetail) {
    return null;
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
      {showConfirm ? (
        <button type="button" disabled={busy} onClick={() => onChangeStatus(appointment, "confirmed")} className={cn(BUTTON, PRIMARY)}>
          Confirmar
        </button>
      ) : null}
      {showStart ? (
        <button type="button" disabled={busy} onClick={() => onChangeStatus(appointment, "in_progress")} className={cn(BUTTON, PRIMARY)}>
          Iniciar
        </button>
      ) : null}
      {showComplete ? (
        <button type="button" disabled={busy} onClick={() => onChangeStatus(appointment, "completed")} className={cn(BUTTON, PRIMARY)}>
          Completar
        </button>
      ) : null}
      {showNoShow ? (
        <button type="button" disabled={busy} onClick={() => onChangeStatus(appointment, "no_show")} className={cn(BUTTON, QUIET)}>
          No asistió
        </button>
      ) : null}
      {showCancel ? (
        <button type="button" disabled={busy} onClick={() => onCancel(appointment)} className={cn(BUTTON, QUIET)}>
          Cancelar
        </button>
      ) : null}
      {onOpenDetail ? (
        <button type="button" onClick={() => onOpenDetail(appointment)} className={cn(BUTTON, PRIMARY)}>
          Detalle
        </button>
      ) : null}
    </div>
  );
}
