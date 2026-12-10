import { useMemo, useState } from "react";
import { CalendarCheck2, Plus, Scale } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { toPetField } from "@/api/adapters/pets";
import { useAppointments } from "@/modules/appointments/hooks";
import { formatDate } from "@/utils/format";
import { toApiError } from "@/utils/errors";
import { toUpperText } from "@/utils/forms";
import { addDays, todayInZone } from "@/utils/timezone";
import { useCreatePetVisit, usePetVisits } from "../hooks";
import { PET_LIMITS, parseWeight, type Pet } from "../types";
import { EmptyTab, FormError, InactiveNotice, SelectField, TabError, TabLoading, TextArea, formatInstant } from "./recordShared";

/** Días hacia atrás en que se ofrecen citas para ligar a la visita. [SUPUESTO] */
const APPOINTMENT_LOOKBACK_DAYS = 14;

export interface PetVisitsTabProps {
  pet: Pet;
  petLabel: string;
  appointmentLabel: string;
  appointmentsLabel: string;
  timeZone: string | undefined;
  onSaved: (message: string) => void;
}

type FieldKey = "reason" | "weightKg" | "appointmentId";

export function PetVisitsTab({ pet, petLabel, appointmentLabel, appointmentsLabel, timeZone, onSaved }: PetVisitsTabProps) {
  const visits = usePetVisits(pet.id);
  const create = useCreatePetVisit(pet.id);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [weight, setWeight] = useState("");
  const [appointmentId, setAppointmentId] = useState("");
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const today = todayInZone(timeZone);
  const range = useMemo(() => ({ from: addDays(today, -APPOINTMENT_LOOKBACK_DAYS), to: today }), [today]);
  const appointments = useAppointments(range, open && pet.active);
  const linked = useMemo(() => new Set((visits.data ?? []).map((v) => v.appointmentId).filter(Boolean)), [visits.data]);
  const appointmentOptions = useMemo(
    () =>
      (appointments.data ?? [])
        .filter((a) => pet.tutorIds.includes(a.customerId) && a.status !== "cancelled" && !linked.has(a.id))
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    [appointments.data, pet.tutorIds, linked],
  );
  const appointmentText = appointmentLabel.toLowerCase();
  const appointmentsText = appointmentsLabel.toLowerCase();
  const newestFirst = useMemo(() => [...(visits.data ?? [])].reverse(), [visits.data]);

  function reset() {
    setReason("");
    setWeight("");
    setAppointmentId("");
    setErrors({});
    setFormError(null);
    create.reset();
  }

  async function submit() {
    const next: Partial<Record<FieldKey, string>> = {};
    if (!reason.trim()) next.reason = "Escribe el motivo de la visita.";
    const parsed = parseWeight(weight);
    if (!parsed.ok) next.weightKg = parsed.message;
    setErrors(next);
    if (Object.values(next).some(Boolean) || !parsed.ok) return;

    try {
      await create.mutateAsync({ reason, weightKg: parsed.value, appointmentId: appointmentId || null });
      reset();
      setOpen(false);
      onSaved("Visita registrada.");
    } catch (error) {
      const apiError = toApiError(error);
      const fields: Partial<Record<FieldKey, string>> = {};
      for (const [field, message] of Object.entries(apiError.fields ?? {})) {
        const key = toPetField(field) as FieldKey;
        if (key === "reason" || key === "weightKg" || key === "appointmentId") fields[key] = message;
      }
      if (apiError.code === "VISITA_DUPLICADA") fields.appointmentId = apiError.message;
      setErrors(fields);
      setFormError(Object.keys(fields).length > 0 ? null : apiError.message);
    }
  }

  return (
    <div className="space-y-4">
      {!pet.active ? <InactiveNotice petLabel={petLabel} /> : null}

      {pet.active && !open ? (
        <Button size="sm" variant="outline" leftIcon={<Plus className="h-4 w-4" />} onClick={() => { reset(); setOpen(true); }}>
          Registrar visita
        </Button>
      ) : null}

      {pet.active && open ? (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
          <TextArea
            label="Motivo"
            rows={2}
            value={reason}
            maxLength={PET_LIMITS.reason}
            onChange={(e) => { setReason(toUpperText(e.target.value)); setErrors((p) => ({ ...p, reason: undefined })); setFormError(null); }}
            placeholder="POR EJEMPLO: VÓMITO DESDE AYER"
            error={errors.reason}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Peso en kg (opcional)"
              inputMode="decimal"
              value={weight}
              onChange={(e) => { setWeight(e.target.value); setErrors((p) => ({ ...p, weightKg: undefined })); }}
              placeholder="12.5"
              error={errors.weightKg}
            />
            <SelectField
              label={`${appointmentLabel} (opcional)`}
              value={appointmentId}
              onChange={(e) => { setAppointmentId(e.target.value); setErrors((p) => ({ ...p, appointmentId: undefined })); setFormError(null); }}
              error={errors.appointmentId}
              hint={
                appointments.isLoading
                  ? "Cargando…"
                  : appointments.isError
                    ? `No pudimos cargar las ${appointmentsText}; puedes registrarla sin ligar.`
                    : appointmentOptions.length === 0
                      ? `No hay ${appointmentsText} de los últimos ${APPOINTMENT_LOOKBACK_DAYS} días para ligar.`
                      : `Liga la visita a la ${appointmentText} en que se atendió.`
              }
            >
              <option value="">Sin ligar</option>
              {appointmentOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {formatDate(a.date)} {a.start} · {a.serviceName} · {a.customerName}
                </option>
              ))}
            </SelectField>
          </div>
          <FormError message={formError} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => { reset(); setOpen(false); }} disabled={create.isPending}>Cancelar</Button>
            <Button size="sm" onClick={() => void submit()} isLoading={create.isPending}>Guardar visita</Button>
          </div>
        </div>
      ) : null}

      {visits.isLoading ? (
        <TabLoading />
      ) : visits.isError ? (
        <TabError error={visits.error} what="las visitas" onRetry={() => void visits.refetch()} />
      ) : newestFirst.length === 0 ? (
        <EmptyTab>Aún no hay visitas registradas.</EmptyTab>
      ) : (
        <ol className="space-y-2">
          {newestFirst.map((v) => (
            <li key={v.id} className="rounded-xl border border-zinc-200 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-zinc-500">{formatInstant(v.at, timeZone)}</p>
                <div className="flex items-center gap-3 text-xs text-zinc-500">
                  {typeof v.weightKg === "number" ? (
                    <span className="inline-flex items-center gap-1 tabular-nums"><Scale className="h-3.5 w-3.5" />{v.weightKg} kg</span>
                  ) : null}
                  {v.appointmentId ? (
                    <span className="inline-flex items-center gap-1"><CalendarCheck2 className="h-3.5 w-3.5" />Ligada a {appointmentText}</span>
                  ) : null}
                </div>
              </div>
              <p className="mt-1 text-sm text-zinc-900">{v.reason}</p>
              {v.author ? <p className="mt-1 text-[11px] text-zinc-400">Registró: {v.author}</p> : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
