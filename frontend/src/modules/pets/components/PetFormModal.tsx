import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toPetField } from "@/api/adapters/pets";
import { toApiError } from "@/utils/errors";
import { toUpperText } from "@/utils/forms";
import { todayInZone } from "@/utils/timezone";
import { useCreatePet, usePetsContext, useUpdatePet } from "../hooks";
import { PET_LIMITS, SPECIES_SUGGESTIONS, type Pet } from "../types";
import { TutorPicker } from "./TutorPicker";

export interface PetFormModalProps {
  open: boolean;
  /** Editar (sin tutores: se cambian aparte). `null` = alta. */
  pet: Pet | null;
  /** Alta desde un tutor: ya viene elegido. */
  initialTutorId?: string | null;
  petLabel: string;
  tutorLabel: string;
  tutorsLabel: string;
  onClose: () => void;
  onSaved: (pet: Pet, created: boolean) => void;
}

type FieldKey = "name" | "species" | "breed" | "birthDate" | "tutorIds";
type FieldErrors = Partial<Record<FieldKey, string>>;

/** Alta o edición de la ficha (spec 010). */
export function PetFormModal({ open, pet, initialTutorId = null, petLabel, tutorLabel, tutorsLabel, onClose, onSaved }: PetFormModalProps) {
  const ctx = usePetsContext();
  const create = useCreatePet();
  const update = useUpdatePet();
  const saving = create.isPending || update.isPending;
  const isEdit = Boolean(pet);
  const today = todayInZone(ctx.timeZone);
  const label = petLabel.toLowerCase();

  const [name, setName] = useState("");
  const [species, setSpecies] = useState("");
  const [breed, setBreed] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [tutorIds, setTutorIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(pet?.name ?? "");
    setSpecies(pet?.species ?? "");
    setBreed(pet?.breed ?? "");
    setBirthDate(pet?.birthDate ?? "");
    setTutorIds(pet ? [...pet.tutorIds] : initialTutorId ? [initialTutorId] : []);
    setErrors({});
    setFormError(null);
    create.reset();
    update.reset();
    // Solo al abrir.
  }, [open, pet?.id, initialTutorId]);

  function clear(key: FieldKey) {
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFormError(null);
  }

  function applyApiError(error: unknown) {
    const apiError = toApiError(error);
    const fields: FieldErrors = {};
    for (const [field, message] of Object.entries(apiError.fields ?? {})) {
      const key = toPetField(field) as FieldKey;
      if (["name", "species", "breed", "birthDate", "tutorIds"].includes(key)) fields[key] = message;
    }
    // 404 al guardar el alta: alguno de los tutores ya no existe en el negocio.
    if (apiError.status === 404 && !isEdit) {
      fields.tutorIds = `Alguno de los ${tutorsLabel.toLowerCase()} ya no existe. Quítalo y elige otro.`;
    }
    setErrors(fields);
    setFormError(Object.keys(fields).length > 0 ? null : apiError.message);
  }

  async function submit() {
    const next: FieldErrors = {};
    if (!name.trim()) next.name = "Escribe el nombre.";
    if (!species.trim()) next.species = "Escribe la especie (por ejemplo PERRO o GATO).";
    if (birthDate && birthDate > today) next.birthDate = "La fecha de nacimiento no puede ser futura.";
    if (!isEdit && tutorIds.length === 0) next.tutorIds = `Elige al menos un ${tutorLabel.toLowerCase()}.`;
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    try {
      if (pet) {
        const saved = await update.mutateAsync({ current: pet, input: { name, species, breed, birthDate } });
        onSaved(saved, false);
      } else {
        const saved = await create.mutateAsync({ name, species, breed, birthDate, tutorIds });
        onSaved(saved, true);
      }
    } catch (error) {
      applyApiError(error);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => { if (!saving) onClose(); }}
      title={isEdit ? `Editar a ${pet?.name ?? ""}` : `Registrar ${label}`}
      description={
        isEdit
          ? `Datos de la ficha. Los ${tutorsLabel.toLowerCase()} se cambian desde la ficha.`
          : `Con su ficha podrás llevar su expediente: visitas, vacunas y notas.`
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={saving}>{isEdit ? "Guardar" : `Registrar ${label}`}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nombre"
            value={name}
            maxLength={PET_LIMITS.name}
            onChange={(e) => { setName(toUpperText(e.target.value)); clear("name"); }}
            placeholder="LUNA"
            error={errors.name}
          />
          <div>
            <Input
              label="Especie"
              value={species}
              maxLength={PET_LIMITS.species}
              list="pet-species"
              onChange={(e) => { setSpecies(toUpperText(e.target.value)); clear("species"); }}
              placeholder="PERRO"
              error={errors.species}
            />
            <datalist id="pet-species">
              {SPECIES_SUGGESTIONS.map((s) => <option key={s} value={s} />)}
            </datalist>
          </div>
          <Input
            label="Raza (opcional)"
            value={breed}
            maxLength={PET_LIMITS.breed}
            onChange={(e) => { setBreed(toUpperText(e.target.value)); clear("breed"); }}
            placeholder="LABRADOR"
            error={errors.breed}
          />
          <Input
            label="Fecha de nacimiento (opcional)"
            type="date"
            value={birthDate}
            max={today}
            onChange={(e) => { setBirthDate(e.target.value); clear("birthDate"); }}
            error={errors.birthDate}
            hint={errors.birthDate ? undefined : "Si no la sabes, déjala vacía."}
          />
        </div>

        {!isEdit ? (
          <TutorPicker
            value={tutorIds}
            onChange={(ids) => { setTutorIds(ids); clear("tutorIds"); }}
            tutorLabel={tutorLabel}
            tutorsLabel={tutorsLabel}
            error={errors.tutorIds}
            disabled={saving}
          />
        ) : null}

        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
