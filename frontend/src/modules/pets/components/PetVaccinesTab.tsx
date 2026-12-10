import { useMemo, useState } from "react";
import { Plus, Syringe } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { toPetField } from "@/api/adapters/pets";
import { toApiError } from "@/utils/errors";
import { toUpperText } from "@/utils/forms";
import { todayInZone } from "@/utils/timezone";
import { useCreatePetVaccine, usePetVaccines, usePetVisits } from "../hooks";
import { PET_LIMITS, vaccineStatus, type Pet, type VaccineStatus } from "../types";
import { EmptyTab, FormError, InactiveNotice, SelectField, TabError, TabLoading, formatDay, formatInstant } from "./recordShared";

export interface PetVaccinesTabProps {
  pet: Pet;
  petLabel: string;
  timeZone: string | undefined;
  onSaved: (message: string) => void;
}

type FieldKey = "name" | "appliedOn" | "nextDoseOn" | "visitId";

const STATUS: Record<Exclude<VaccineStatus, "none">, { label: string; tone: BadgeTone }> = {
  overdue: { label: "Vencida", tone: "danger" },
  due_soon: { label: "Próxima", tone: "warning" },
  ok: { label: "Al día", tone: "success" },
};

export function PetVaccinesTab({ pet, petLabel, timeZone, onSaved }: PetVaccinesTabProps) {
  const vaccines = usePetVaccines(pet.id);
  const visits = usePetVisits(pet.id);
  const create = useCreatePetVaccine(pet.id);
  const today = todayInZone(timeZone);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [appliedOn, setAppliedOn] = useState(today);
  const [nextDoseOn, setNextDoseOn] = useState("");
  const [visitId, setVisitId] = useState("");
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // La más reciente primero; la de cada nombre más reciente define si está al día.
  const newestFirst = useMemo(() => [...(vaccines.data ?? [])].reverse(), [vaccines.data]);
  const latestByName = useMemo(() => {
    const ids = new Set<string>();
    const seen = new Set<string>();
    for (const v of newestFirst) {
      const key = v.name.trim().toLocaleUpperCase("es-MX");
      if (!seen.has(key)) { seen.add(key); ids.add(v.id); }
    }
    return ids;
  }, [newestFirst]);
  const visitOptions = useMemo(() => [...(visits.data ?? [])].reverse(), [visits.data]);

  function clear(key: FieldKey) {
    setErrors((p) => ({ ...p, [key]: undefined }));
    setFormError(null);
  }

  function reset() {
    setName("");
    setAppliedOn(today);
    setNextDoseOn("");
    setVisitId("");
    setErrors({});
    setFormError(null);
    create.reset();
  }

  async function submit() {
    const next: Partial<Record<FieldKey, string>> = {};
    if (!name.trim()) next.name = "Escribe el nombre de la vacuna o tratamiento.";
    if (!appliedOn) next.appliedOn = "Elige la fecha en que se aplicó.";
    if (nextDoseOn && appliedOn && nextDoseOn <= appliedOn) next.nextDoseOn = "La próxima dosis debe ser posterior a la fecha de aplicación.";
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    try {
      await create.mutateAsync({ name, appliedOn, nextDoseOn: nextDoseOn || null, visitId: visitId || null });
      reset();
      setOpen(false);
      onSaved("Vacuna registrada.");
    } catch (error) {
      const apiError = toApiError(error);
      const fields: Partial<Record<FieldKey, string>> = {};
      for (const [field, message] of Object.entries(apiError.fields ?? {})) {
        const key = toPetField(field) as FieldKey;
        if (key === "name" || key === "appliedOn" || key === "nextDoseOn" || key === "visitId") fields[key] = message;
      }
      setErrors(fields);
      setFormError(Object.keys(fields).length > 0 ? null : apiError.message);
    }
  }

  return (
    <div className="space-y-4">
      {!pet.active ? <InactiveNotice petLabel={petLabel} /> : null}

      {pet.active && !open ? (
        <Button size="sm" variant="outline" leftIcon={<Plus className="h-4 w-4" />} onClick={() => { reset(); setOpen(true); }}>
          Registrar vacuna
        </Button>
      ) : null}

      {pet.active && open ? (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
          <Input
            label="Vacuna o tratamiento"
            value={name}
            maxLength={PET_LIMITS.vaccine}
            onChange={(e) => { setName(toUpperText(e.target.value)); clear("name"); }}
            placeholder="RABIA"
            error={errors.name}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Aplicada el"
              type="date"
              value={appliedOn}
              onChange={(e) => { setAppliedOn(e.target.value); clear("appliedOn"); clear("nextDoseOn"); }}
              error={errors.appliedOn}
            />
            <Input
              label="Próxima dosis (opcional)"
              type="date"
              value={nextDoseOn}
              min={appliedOn || undefined}
              onChange={(e) => { setNextDoseOn(e.target.value); clear("nextDoseOn"); }}
              error={errors.nextDoseOn}
              hint={errors.nextDoseOn ? undefined : "Te avisamos aquí cuando se acerque."}
            />
          </div>
          {visitOptions.length > 0 ? (
            <SelectField
              label="Visita (opcional)"
              value={visitId}
              onChange={(e) => { setVisitId(e.target.value); clear("visitId"); }}
              error={errors.visitId}
            >
              <option value="">Sin ligar</option>
              {visitOptions.map((v) => (
                <option key={v.id} value={v.id}>{formatInstant(v.at, timeZone)} · {v.reason}</option>
              ))}
            </SelectField>
          ) : null}
          <FormError message={formError} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => { reset(); setOpen(false); }} disabled={create.isPending}>Cancelar</Button>
            <Button size="sm" onClick={() => void submit()} isLoading={create.isPending}>Guardar vacuna</Button>
          </div>
        </div>
      ) : null}

      {vaccines.isLoading ? (
        <TabLoading />
      ) : vaccines.isError ? (
        <TabError error={vaccines.error} what="las vacunas" onRetry={() => void vaccines.refetch()} />
      ) : newestFirst.length === 0 ? (
        <EmptyTab>Aún no hay vacunas ni tratamientos registrados.</EmptyTab>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
          {newestFirst.map((v) => {
            const status = latestByName.has(v.id) ? vaccineStatus(v.nextDoseOn, today) : "none";
            const badge = status === "none" ? null : STATUS[status];
            return (
              <li key={v.id} className="flex items-start gap-3 px-3 py-2.5">
                <Syringe className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-900">{v.name}</p>
                  <p className="text-xs text-zinc-500">
                    Aplicada {formatDay(v.appliedOn)}
                    {v.nextDoseOn ? ` · Próxima dosis ${formatDay(v.nextDoseOn)}` : " · Sin próxima dosis"}
                  </p>
                </div>
                {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
