import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/utils/cn";
import { formatCurrency } from "@/utils/format";
import { toUpperText } from "@/utils/forms";
import type { PaymentRecord } from "../types";

export interface CancelPaymentModalProps {
  payment: PaymentRecord | null;
  /** Descripción corta del cobro (servicio y cliente). */
  summary: string;
  isSaving: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

const MIN_REASON = 3;
const MAX_REASON = 500;

/** Anular exige motivo siempre (spec 009). El cobro no se borra: queda anulado con su motivo y libera su monto. */
export function CancelPaymentModal({ payment, summary, isSaving, error, onClose, onConfirm }: CancelPaymentModalProps) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setReason("");
    setLocalError(null);
  }, [payment?.id]);

  function submit() {
    const trimmed = reason.trim();
    if (trimmed.length < MIN_REASON) {
      setLocalError("Escribe por qué se anula (al menos 3 letras).");
      return;
    }
    setLocalError(null);
    onConfirm(trimmed);
  }

  const shownError = localError ?? error ?? null;

  return (
    <Modal
      open={Boolean(payment)}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title="Anular cobro"
      description={payment ? `${formatCurrency(payment.amountMxn)} · ${summary}. Queda en el historial como anulado.` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>Volver</Button>
          <Button onClick={submit} isLoading={isSaving}>Anular cobro</Button>
        </>
      }
    >
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-zinc-700">Motivo</span>
        <textarea
          value={reason}
          maxLength={MAX_REASON}
          rows={3}
          onChange={(e) => { setReason(toUpperText(e.target.value)); setLocalError(null); }}
          placeholder="POR EJEMPLO: SE REGISTRÓ DOS VECES"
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
