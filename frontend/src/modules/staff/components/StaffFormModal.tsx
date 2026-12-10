import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toApiError } from "@/utils/errors";
import { toUpperText } from "@/utils/forms";
import { useSaveStaff } from "../hooks";
import type { StaffMember } from "../types";

export interface StaffFormModalProps {
  open: boolean;
  /** `null`: alta. Con registro: edición de nombre y puesto. */
  member: StaffMember | null;
  professionalLabel: string;
  onClose: () => void;
  onSaved: (member: StaffMember, created: boolean) => void;
}

type FieldErrors = { name?: string; roleLabel?: string };

export function StaffFormModal({ open, member, professionalLabel, onClose, onSaved }: StaffFormModalProps) {
  const save = useSaveStaff();
  const [name, setName] = useState("");
  const [roleLabel, setRoleLabel] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const label = professionalLabel.toLowerCase();

  useEffect(() => {
    if (!open) return;
    setName(member?.name ?? "");
    setRoleLabel(member?.roleLabel ?? "");
    setErrors({});
    setFormError(null);
    save.reset();
    // Solo al abrir o al cambiar de registro.
  }, [open, member?.id]);

  async function submit() {
    if (!name.trim()) {
      setErrors({ name: "Escribe el nombre." });
      return;
    }
    setErrors({});
    setFormError(null);
    try {
      const saved = await save.mutateAsync({
        id: member?.id,
        input: { name: toUpperText(name.trim()), roleLabel: roleLabel.trim() ? toUpperText(roleLabel.trim()) : undefined },
      });
      onSaved(saved, !member);
    } catch (caught) {
      const error = toApiError(caught);
      const next: FieldErrors = {};
      if (error.fields?.nombre) next.name = error.fields.nombre;
      if (error.fields?.puesto) next.roleLabel = error.fields.puesto;
      setErrors(next);
      if (Object.keys(next).length === 0) setFormError(error.message);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!save.isPending) onClose();
      }}
      title={member ? `Editar ${label}` : `Agregar ${label}`}
      description={member ? undefined : "Empieza disponible y sin horario: después marca sus días y horas."}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={save.isPending}>Guardar</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          label="Nombre"
          value={name}
          maxLength={120}
          onChange={(e) => { setName(toUpperText(e.target.value)); setErrors((p) => ({ ...p, name: undefined })); }}
          error={errors.name}
          placeholder="EJ. MARCO DÍAZ"
        />
        <Input
          label="Puesto (opcional)"
          value={roleLabel}
          maxLength={80}
          onChange={(e) => { setRoleLabel(toUpperText(e.target.value)); setErrors((p) => ({ ...p, roleLabel: undefined })); }}
          error={errors.roleLabel}
          placeholder={toUpperText(`EJ. ${professionalLabel}`)}
        />
        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
