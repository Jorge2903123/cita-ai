import { useMemo, useState } from "react";
import { CornerDownRight, PenLine, Plus } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { toPetField } from "@/api/adapters/pets";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { useClinicalNotes, useCreateClinicalNote, usePetVisits } from "../hooks";
import { PET_LIMITS, type ClinicalNote, type Pet } from "../types";
import { EmptyTab, FormError, InactiveNotice, SelectField, TabError, TabLoading, TextArea, formatInstant } from "./recordShared";

export interface PetNotesTabProps {
  pet: Pet;
  petLabel: string;
  timeZone: string | undefined;
  onSaved: (message: string) => void;
}

type FieldKey = "text" | "visitId" | "correctsNoteId";

/**
 * Notas clínicas append-only (CONSTITUCION P3): no se editan ni se borran. Corregir = agregar una nota que apunta
 * a la original; las dos quedan a la vista.
 * [SUPUESTO] El texto se guarda tal como se escribe (sin pasarlo a mayúsculas): son notas largas.
 */
export function PetNotesTab({ pet, petLabel, timeZone, onSaved }: PetNotesTabProps) {
  const notes = useClinicalNotes(pet.id);
  const visits = usePetVisits(pet.id);
  const create = useCreateClinicalNote(pet.id);

  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [visitId, setVisitId] = useState("");
  const [correcting, setCorrecting] = useState<ClinicalNote | null>(null);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const byId = useMemo(() => new Map((notes.data ?? []).map((n) => [n.id, n])), [notes.data]);
  const correctedBy = useMemo(() => {
    const map = new Map<string, ClinicalNote[]>();
    for (const n of notes.data ?? []) {
      if (!n.correctsNoteId) continue;
      map.set(n.correctsNoteId, [...(map.get(n.correctsNoteId) ?? []), n]);
    }
    return map;
  }, [notes.data]);
  const newestFirst = useMemo(() => [...(notes.data ?? [])].reverse(), [notes.data]);
  const visitById = useMemo(() => new Map((visits.data ?? []).map((v) => [v.id, v])), [visits.data]);
  const visitOptions = useMemo(() => [...(visits.data ?? [])].reverse(), [visits.data]);

  function reset() {
    setText("");
    setVisitId("");
    setCorrecting(null);
    setErrors({});
    setFormError(null);
    create.reset();
  }

  function startCorrection(note: ClinicalNote) {
    reset();
    setCorrecting(note);
    setText(note.text);
    setVisitId(note.visitId ?? "");
    setOpen(true);
  }

  async function submit() {
    if (!text.trim()) {
      setErrors({ text: "Escribe la nota." });
      return;
    }
    if (correcting && text.trim() === correcting.text.trim()) {
      setErrors({ text: "La corrección es igual a la nota original. Cambia lo que haga falta." });
      return;
    }
    try {
      await create.mutateAsync({ text, visitId: visitId || null, correctsNoteId: correcting?.id ?? null });
      const message = correcting ? "Corrección agregada. La nota original se conserva." : "Nota agregada.";
      reset();
      setOpen(false);
      onSaved(message);
    } catch (error) {
      const apiError = toApiError(error);
      const fields: Partial<Record<FieldKey, string>> = {};
      for (const [field, message] of Object.entries(apiError.fields ?? {})) {
        const key = toPetField(field) as FieldKey;
        if (key === "text" || key === "visitId" || key === "correctsNoteId") fields[key] = message;
      }
      setErrors(fields);
      const shown = fields.correctsNoteId ?? (Object.keys(fields).length > 0 ? null : apiError.message);
      setFormError(shown);
    }
  }

  return (
    <div className="space-y-4">
      {!pet.active ? <InactiveNotice petLabel={petLabel} /> : null}
      <p className="text-xs text-zinc-500">
        Las notas no se editan ni se borran. Para corregir una, agrega una corrección: las dos quedan en el expediente.
      </p>

      {pet.active && !open ? (
        <Button size="sm" variant="outline" leftIcon={<Plus className="h-4 w-4" />} onClick={() => { reset(); setOpen(true); }}>
          Agregar nota
        </Button>
      ) : null}

      {pet.active && open ? (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
          {correcting ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <p className="font-medium">Corriges la nota del {formatInstant(correcting.createdAt, timeZone)}</p>
              <p className="mt-1 line-clamp-2 whitespace-pre-wrap opacity-80">{correcting.text}</p>
            </div>
          ) : null}
          <TextArea
            label={correcting ? "Texto corregido" : "Nota"}
            rows={4}
            value={text}
            maxLength={PET_LIMITS.note}
            onChange={(e) => { setText(e.target.value); setErrors((p) => ({ ...p, text: undefined })); setFormError(null); }}
            placeholder="Hallazgos, diagnóstico, tratamiento, indicaciones…"
            error={errors.text}
            hint={`${text.length} / ${PET_LIMITS.note}`}
          />
          {visitOptions.length > 0 ? (
            <SelectField
              label="Visita (opcional)"
              value={visitId}
              onChange={(e) => { setVisitId(e.target.value); setErrors((p) => ({ ...p, visitId: undefined })); }}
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
            <Button size="sm" onClick={() => void submit()} isLoading={create.isPending}>
              {correcting ? "Guardar corrección" : "Guardar nota"}
            </Button>
          </div>
        </div>
      ) : null}

      {notes.isLoading ? (
        <TabLoading />
      ) : notes.isError ? (
        <TabError error={notes.error} what="las notas" onRetry={() => void notes.refetch()} />
      ) : newestFirst.length === 0 ? (
        <EmptyTab>Aún no hay notas clínicas.</EmptyTab>
      ) : (
        <ol className="space-y-2">
          {newestFirst.map((note) => {
            const corrections = correctedBy.get(note.id) ?? [];
            const original = note.correctsNoteId ? byId.get(note.correctsNoteId) : undefined;
            const visit = note.visitId ? visitById.get(note.visitId) : undefined;
            return (
              <li
                key={note.id}
                className={cn("rounded-xl border px-3 py-2.5", corrections.length > 0 ? "border-zinc-200 bg-zinc-50" : "border-zinc-200")}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-zinc-500">
                    {formatInstant(note.createdAt, timeZone)}
                    {note.author ? ` · ${note.author}` : ""}
                  </p>
                  <div className="flex items-center gap-2">
                    {corrections.length > 0 ? <Badge tone="warning">Corregida</Badge> : null}
                    {note.correctsNoteId ? <Badge tone="info">Corrección</Badge> : null}
                    {pet.active ? (
                      <button
                        type="button"
                        onClick={() => startCorrection(note)}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                      >
                        <PenLine className="h-3.5 w-3.5" /> Corregir
                      </button>
                    ) : null}
                  </div>
                </div>
                {note.correctsNoteId ? (
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-sky-700">
                    <CornerDownRight className="h-3 w-3" />
                    Corrige la nota del {original ? formatInstant(original.createdAt, timeZone) : "expediente"}
                  </p>
                ) : null}
                <p className={cn("mt-1 whitespace-pre-wrap text-sm", corrections.length > 0 ? "text-zinc-500" : "text-zinc-900")}>{note.text}</p>
                {visit ? <p className="mt-1 text-[11px] text-zinc-400">Visita: {visit.reason}</p> : null}
                {corrections.length > 0 ? (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Tiene {corrections.length === 1 ? "una corrección" : `${corrections.length} correcciones`} más reciente{corrections.length === 1 ? "" : "s"}.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
