import { useEffect, useState } from "react";
import { CheckCircle2, PawPrint, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatPhone } from "@/utils/format";
import { todayInZone } from "@/utils/timezone";
import { usePet, useReplacePetTutors, useSetPetActive, useTutors } from "../hooks";
import { petAge, type Pet } from "../types";
import { PetNotesTab } from "./PetNotesTab";
import { PetVaccinesTab } from "./PetVaccinesTab";
import { PetVisitsTab } from "./PetVisitsTab";
import { FormError, formatDay } from "./recordShared";
import { TutorPicker } from "./TutorPicker";

export type PetTab = "profile" | "visits" | "vaccines" | "notes";

export interface PetDetailModalProps {
  /** Fila de la lista (se muestra mientras llega la ficha al día). `null` = cerrado. */
  pet: Pet | null;
  initialTab?: PetTab;
  labels: { pet: string; tutor: string; tutors: string; appointment: string; appointments: string };
  timeZone: string | undefined;
  /** Dar de baja y reactivar: `mascotas:delete|restore`, solo admin por defecto. */
  canManageStatus: boolean;
  onClose: () => void;
  onEdit: (pet: Pet) => void;
  onStatusChanged: (message: string) => void;
}

const TABS: { id: PetTab; label: string }[] = [
  { id: "profile", label: "Ficha" },
  { id: "visits", label: "Visitas" },
  { id: "vaccines", label: "Vacunas" },
  { id: "notes", label: "Notas" },
];

export function PetDetailModal({ pet: snapshot, initialTab = "profile", labels, timeZone, canManageStatus, onClose, onEdit, onStatusChanged }: PetDetailModalProps) {
  const detail = usePet(snapshot?.id ?? null, snapshot);
  const pet = detail.data ?? snapshot;
  const tutors = useTutors(pet?.tutorIds ?? []);
  const replaceTutors = useReplacePetTutors();
  const setActive = useSetPetActive();

  const [tab, setTab] = useState<PetTab>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingTutors, setEditingTutors] = useState(false);
  const [tutorDraft, setTutorDraft] = useState<string[]>([]);
  const [tutorError, setTutorError] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    setNotice(null);
    setEditingTutors(false);
    setTutorError(null);
    setConfirmDeactivate(false);
    replaceTutors.reset();
    setActive.reset();
    // Solo al cambiar de mascota.
  }, [snapshot?.id]);

  if (!pet) return null;

  const today = todayInZone(timeZone);
  const age = petAge(pet.birthDate, today);
  const tutorsText = labels.tutors.toLowerCase();

  function startTutorEdit() {
    if (!pet) return;
    setTutorDraft([...pet.tutorIds]);
    setTutorError(null);
    replaceTutors.reset();
    setEditingTutors(true);
  }

  async function saveTutors() {
    if (!pet) return;
    if (tutorDraft.length === 0) {
      setTutorError(`Elige al menos un ${labels.tutor.toLowerCase()}.`);
      return;
    }
    try {
      await replaceTutors.mutateAsync({ id: pet.id, tutorIds: tutorDraft });
      setEditingTutors(false);
      setNotice(`${labels.tutors} actualizados.`);
    } catch (error) {
      const apiError = toApiError(error);
      setTutorError(
        apiError.status === 404
          ? `Alguno de los ${tutorsText} ya no existe. Quítalo y elige otro.`
          : apiError.fields?.tutorIds ?? Object.values(apiError.fields ?? {})[0] ?? apiError.message,
      );
    }
  }

  async function toggleActive() {
    if (!pet) return;
    const next = !pet.active;
    try {
      const updated = await setActive.mutateAsync({ id: pet.id, active: next });
      setConfirmDeactivate(false);
      onStatusChanged(
        next
          ? `${updated.name} está activa de nuevo.`
          : `${updated.name} quedó dada de baja. Su expediente se conserva y se puede consultar.`,
      );
    } catch {
      // El error se muestra abajo.
    }
  }

  const statusError = setActive.isError ? toApiError(setActive.error).message : null;

  return (
    <Modal
      open
      onClose={() => { if (!replaceTutors.isPending && !setActive.isPending) onClose(); }}
      title={pet.name}
      description={[pet.species, pet.breed, age].filter(Boolean).join(" · ")}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {canManageStatus ? (
              pet.active ? (
                confirmDeactivate ? (
                  <Button variant="outline" onClick={() => void toggleActive()} isLoading={setActive.isPending} className="border-rose-200 text-rose-700 hover:bg-rose-50">
                    Sí, dar de baja
                  </Button>
                ) : (
                  <Button variant="ghost" onClick={() => setConfirmDeactivate(true)} className="text-rose-700">Dar de baja</Button>
                )
              ) : (
                <Button variant="outline" onClick={() => void toggleActive()} isLoading={setActive.isPending}>Reactivar</Button>
              )
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Cerrar</Button>
            {pet.active && tab === "profile" ? <Button onClick={() => onEdit(pet)}>Editar</Button> : null}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div role="tablist" aria-label="Secciones" className="flex gap-1 rounded-xl bg-zinc-100 p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => { setTab(t.id); setNotice(null); }}
              className={cn(
                "flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition",
                tab === t.id ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {notice ? (
          <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
          </p>
        ) : null}

        {tab === "profile" ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600">
                <PawPrint className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-zinc-900">{pet.name}</p>
                <p className="text-sm text-zinc-500">{pet.species}{pet.breed ? ` · ${pet.breed}` : ""}</p>
              </div>
              {!pet.active ? <Badge tone="neutral">Dada de baja</Badge> : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Especie" value={pet.species} />
              <Field label="Raza" value={pet.breed ?? "—"} />
              <Field label="Nacimiento" value={pet.birthDate ? `${formatDay(pet.birthDate)}${age ? ` (${age})` : ""}` : "Sin registrar"} />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-zinc-500">
                  <Users className="h-3.5 w-3.5" /> {labels.tutors}
                </p>
                {pet.active && !editingTutors ? (
                  <button type="button" onClick={startTutorEdit} className="text-xs font-medium text-[var(--tenant-primary)] hover:underline">
                    Cambiar {tutorsText}
                  </button>
                ) : null}
              </div>

              {editingTutors ? (
                <div className="mt-2 space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
                  <TutorPicker
                    value={tutorDraft}
                    onChange={(ids) => { setTutorDraft(ids); setTutorError(null); }}
                    tutorLabel={labels.tutor}
                    tutorsLabel={labels.tutors}
                    disabled={replaceTutors.isPending}
                  />
                  <FormError message={tutorError} />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEditingTutors(false)} disabled={replaceTutors.isPending}>Cancelar</Button>
                    <Button size="sm" onClick={() => void saveTutors()} isLoading={replaceTutors.isPending}>Guardar {tutorsText}</Button>
                  </div>
                </div>
              ) : (
                <ul className="mt-2 divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                  {pet.tutorIds.map((id) => {
                    const customer = tutors.byId.get(id);
                    return (
                      <li key={id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                        <span className="min-w-0 truncate text-zinc-900">
                          {customer?.name ?? (tutors.missing.has(id) ? `${labels.tutor} no encontrado` : "Cargando…")}
                          {customer && !customer.active ? <span className="ml-1.5 text-[11px] text-amber-700">(desactivado)</span> : null}
                        </span>
                        {customer ? <span className="shrink-0 tabular-nums text-xs text-zinc-500">{formatPhone(customer.phone)}</span> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {detail.isError && !detail.data ? (
              <p className="text-xs text-rose-600">No pudimos actualizar la ficha: {toApiError(detail.error).message}</p>
            ) : null}
            {confirmDeactivate && pet.active ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Úsalo si falleció o ya no se atiende aquí. No se borra nada: su expediente se conserva y se puede consultar. Puedes reactivarla cuando quieras.
              </p>
            ) : null}
            <FormError message={statusError} />
          </div>
        ) : tab === "visits" ? (
          <PetVisitsTab pet={pet} petLabel={labels.pet} appointmentLabel={labels.appointment} appointmentsLabel={labels.appointments} timeZone={timeZone} onSaved={setNotice} />
        ) : tab === "vaccines" ? (
          <PetVaccinesTab pet={pet} petLabel={labels.pet} timeZone={timeZone} onSaved={setNotice} />
        ) : (
          <PetNotesTab pet={pet} petLabel={labels.pet} timeZone={timeZone} onSaved={setNotice} />
        )}
      </div>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-sm text-zinc-800">{value}</p>
    </div>
  );
}
