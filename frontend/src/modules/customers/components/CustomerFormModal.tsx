import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toApiError, type ApiError } from "@/utils/errors";
import { formatPhone } from "@/utils/format";
import { normalizePhoneE164, toUpperText } from "@/utils/forms";
import { useSaveCustomer } from "../hooks";
import type { CustomerRecord, MetadataField } from "../types";

export interface CustomerFormModalProps {
  open: boolean;
  /** `null`: alta. Con registro: edición. */
  customer: CustomerRecord | null;
  customerLabel: string;
  metaFields: MetadataField[];
  onClose: () => void;
  onSaved: (customer: CustomerRecord, created: boolean) => void;
}

type FormState = {
  name: string;
  phone: string;
  email: string;
  notes: string;
  acceptsWhatsapp: boolean;
  metadata: Record<string, string>;
};
type FieldKey = "name" | "phone" | "email" | "notes" | "metadata";
type FieldErrors = Partial<Record<FieldKey, string>>;

// Campo del contrato v1 (details.campos) → campo del formulario.
const API_FIELDS: Record<string, FieldKey> = {
  nombre: "name",
  telefono: "phone",
  correo: "email",
  notas: "notes",
  datos: "metadata",
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function initialState(customer: CustomerRecord | null, fields: MetadataField[]): FormState {
  return {
    name: customer?.name ?? "",
    phone: customer ? formatPhone(customer.phone) : "",
    email: customer?.email ?? "",
    notes: customer?.notes ?? "",
    acceptsWhatsapp: customer?.acceptsWhatsapp ?? true,
    metadata: {
      // Se conservan llaves que la ficha no muestra: la API reemplaza `datos` completo al editar.
      ...(customer?.metadata ?? {}),
      ...Object.fromEntries(fields.map((f) => [f.key, customer?.metadata[f.key] ?? ""])),
    },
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

export function CustomerFormModal({
  open,
  customer,
  customerLabel,
  metaFields,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const save = useSaveCustomer();
  const [form, setForm] = useState<FormState>(() => initialState(customer, metaFields));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const label = customerLabel.toLowerCase();

  useEffect(() => {
    if (!open) return;
    setForm(initialState(customer, metaFields));
    setErrors({});
    setFormError(null);
    save.reset();
    // Solo al abrir o al cambiar de registro.
  }, [open, customer?.id]);

  function clearError(key: FieldKey) {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }

  async function submit() {
    const next: FieldErrors = {};
    const phone = normalizePhoneE164(form.phone);
    if (!form.name.trim()) next.name = `Escribe el nombre del ${label}.`;
    if (!phone) next.phone = "Escribe un teléfono de 10 dígitos, o con + y código de país.";
    if (form.email.trim() && !EMAIL.test(form.email.trim())) next.email = "Escribe un correo válido.";
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean) || !phone) return;

    try {
      const saved = await save.mutateAsync({
        id: customer?.id,
        input: {
          name: toUpperText(form.name.trim()),
          phone,
          email: form.email.trim() || undefined,
          notes: form.notes.trim() ? toUpperText(form.notes.trim()) : undefined,
          acceptsWhatsapp: form.acceptsWhatsapp,
          metadata: Object.fromEntries(
            Object.entries(form.metadata).map(([key, value]) => [key, toUpperText(value.trim())]),
          ),
        },
      });
      onSaved(saved, !customer);
    } catch (caught) {
      const error = toApiError(caught);
      if (error.code === "TELEFONO_DUPLICADO") {
        setErrors({ phone: error.message });
        return;
      }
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
      title={customer ? `Editar ${label}` : `Registrar ${label}`}
      description="El teléfono identifica al cliente: no puede repetirse en tu negocio."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={save.isPending}>Guardar</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={`Nombre del ${label}`}
          value={form.name}
          maxLength={160}
          onChange={(e) => { setForm((p) => ({ ...p, name: toUpperText(e.target.value) })); clearError("name"); }}
          error={errors.name}
          placeholder={`NOMBRE DEL ${customerLabel.toUpperCase()}`}
        />
        <Input
          label="Teléfono"
          type="tel"
          inputMode="tel"
          value={form.phone}
          onChange={(e) => { setForm((p) => ({ ...p, phone: e.target.value })); clearError("phone"); }}
          error={errors.phone}
          hint={errors.phone ? undefined : "10 dígitos; se guarda con +52."}
          placeholder="55 1234 5678"
        />
        <Input
          label="Correo (opcional)"
          type="email"
          value={form.email}
          maxLength={255}
          onChange={(e) => { setForm((p) => ({ ...p, email: e.target.value })); clearError("email"); }}
          error={errors.email}
          placeholder="correo@ejemplo.com"
        />
        <label className="flex items-start gap-2 self-end pb-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={form.acceptsWhatsapp}
            onChange={(e) => setForm((p) => ({ ...p, acceptsWhatsapp: e.target.checked }))}
            className="mt-0.5 h-4 w-4 rounded border-zinc-300"
          />
          <span>Acepta recibir mensajes por WhatsApp</span>
        </label>
        {metaFields.map((field) => (
          <Input
            key={field.key}
            label={field.label}
            value={form.metadata[field.key] ?? ""}
            maxLength={500}
            onChange={(e) => {
              setForm((p) => ({ ...p, metadata: { ...p.metadata, [field.key]: toUpperText(e.target.value) } }));
              clearError("metadata");
            }}
            placeholder={toUpperText(field.label)}
          />
        ))}
        {errors.metadata ? <p className="text-xs text-rose-600 sm:col-span-2">{errors.metadata}</p> : null}
        <div className="sm:col-span-2">
          <Input
            label="Notas"
            value={form.notes}
            maxLength={1000}
            onChange={(e) => { setForm((p) => ({ ...p, notes: toUpperText(e.target.value) })); clearError("notes"); }}
            error={errors.notes}
            placeholder="OBSERVACIONES RELEVANTES"
          />
        </div>
        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 sm:col-span-2">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
