import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toApiError, type ApiError } from "@/utils/errors";
import { toUpperText } from "@/utils/forms";
import { useSaveService } from "../hooks";
import type { ServiceItem } from "../types";

export interface ServiceFormModalProps {
  open: boolean;
  /** `null`: alta. Con registro: edición. */
  service: ServiceItem | null;
  serviceLabel: string;
  onClose: () => void;
  onSaved: (service: ServiceItem, created: boolean) => void;
}

// Los números se guardan como texto para permitir borrar el campo mientras se escribe.
type FormState = { name: string; category: string; description: string; durationMin: string; priceMxn: string };
type FieldKey = keyof FormState;
type FieldErrors = Partial<Record<FieldKey, string>>;

// Campo del contrato v1 (details.campos) → campo del formulario.
const API_FIELDS: Record<string, FieldKey> = {
  nombre: "name",
  categoria: "category",
  descripcion: "description",
  duracionMin: "durationMin",
  precioMxn: "priceMxn",
};

const MAX_DURATION_MIN = 1440;

function initialState(service: ServiceItem | null): FormState {
  return {
    name: service?.name ?? "",
    category: service?.category ?? "",
    description: service?.description ?? "",
    durationMin: String(service?.durationMin ?? 30),
    priceMxn: String(service?.priceMxn ?? 0),
  };
}

function fieldErrorsFrom(error: ApiError): FieldErrors {
  const result: FieldErrors = {};
  for (const [field, message] of Object.entries(error.fields ?? {})) {
    const key = API_FIELDS[field.split(".")[0] ?? field];
    if (key && !result[key]) result[key] = message;
  }
  return result;
}

const isWholeNumber = (value: string) => /^\d+$/.test(value.trim());

export function ServiceFormModal({ open, service, serviceLabel, onClose, onSaved }: ServiceFormModalProps) {
  const save = useSaveService();
  const [form, setForm] = useState<FormState>(() => initialState(service));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const label = serviceLabel.toLowerCase();

  useEffect(() => {
    if (!open) return;
    setForm(initialState(service));
    setErrors({});
    setFormError(null);
    save.reset();
    // Solo al abrir o al cambiar de registro.
  }, [open, service?.id]);

  function update(key: FieldKey, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }

  async function submit() {
    const next: FieldErrors = {};
    const duration = Number(form.durationMin);
    const price = Number(form.priceMxn);
    if (!form.name.trim()) next.name = `Escribe el nombre del ${label}.`;
    if (!isWholeNumber(form.durationMin) || duration < 1 || duration > MAX_DURATION_MIN) {
      next.durationMin = `Escribe los minutos que dura, de 1 a ${MAX_DURATION_MIN}.`;
    }
    if (!isWholeNumber(form.priceMxn)) next.priceMxn = "Escribe el precio en pesos, sin centavos. Puede ser $0.";
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean)) return;

    try {
      const saved = await save.mutateAsync({
        id: service?.id,
        input: {
          name: toUpperText(form.name.trim()),
          category: form.category.trim() ? toUpperText(form.category.trim()) : undefined,
          description: form.description.trim() ? toUpperText(form.description.trim()) : undefined,
          durationMin: duration,
          priceMxn: price,
        },
      });
      onSaved(saved, !service);
    } catch (caught) {
      const error = toApiError(caught);
      const fieldErrors = fieldErrorsFrom(error);
      setErrors(fieldErrors);
      if (Object.keys(fieldErrors).length === 0) setFormError(error.message);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!save.isPending) onClose();
      }}
      title={service ? `Editar ${label}` : `Nuevo ${label}`}
      description={
        service
          ? "Si cambias el precio o la duración, las citas ya agendadas conservan los suyos."
          : "Nace activo: se podrá elegir al agendar."
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={save.isPending}>Guardar</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Input
            label={`Nombre del ${label}`}
            value={form.name}
            maxLength={120}
            onChange={(e) => update("name", toUpperText(e.target.value))}
            error={errors.name}
            placeholder="EJ. CORTE CLÁSICO"
          />
        </div>
        <Input
          label="Duración (min)"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_DURATION_MIN}
          step={5}
          value={form.durationMin}
          onChange={(e) => update("durationMin", e.target.value)}
          error={errors.durationMin}
        />
        <Input
          label="Precio (MXN)"
          type="number"
          inputMode="numeric"
          min={0}
          step={10}
          value={form.priceMxn}
          onChange={(e) => update("priceMxn", e.target.value)}
          error={errors.priceMxn}
        />
        <div className="sm:col-span-2">
          <Input
            label="Categoría (opcional)"
            value={form.category}
            maxLength={80}
            onChange={(e) => update("category", toUpperText(e.target.value))}
            error={errors.category}
            hint={errors.category ? undefined : "Agrupa el catálogo. Ej. CORTE, BARBA, CONSULTA."}
            placeholder="EJ. CORTE"
          />
        </div>
        <div className="sm:col-span-2">
          <Input
            label="Descripción (opcional)"
            value={form.description}
            maxLength={500}
            onChange={(e) => update("description", toUpperText(e.target.value))}
            error={errors.description}
            placeholder="DETALLE DEL SERVICIO"
          />
        </div>
        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 sm:col-span-2">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
