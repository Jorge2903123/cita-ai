import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toOrderField } from "@/api/adapters/orders";
import { toApiError } from "@/utils/errors";
import { toUpperText } from "@/utils/forms";
import { useAddOrderLine, useUpdateOrderLine } from "../hooks";
import { LINE_TYPE_LABELS, ORDER_LIMITS, type OrderLine, type OrderLineType } from "../types";

export interface OrderLineFormModalProps {
  open: boolean;
  orderId: string;
  /** Editar una línea existente. `null` = agregar. */
  line: OrderLine | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

type FieldKey = "description" | "quantity" | "unitPriceMxn";
type FieldErrors = Partial<Record<FieldKey, string>>;

const SELECT = "h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-400";

/** Agrega o edita una línea (refacción o mano de obra) de una orden (spec 011). */
export function OrderLineFormModal({ open, orderId, line, onClose, onSaved }: OrderLineFormModalProps) {
  const add = useAddOrderLine();
  const update = useUpdateOrderLine();
  const saving = add.isPending || update.isPending;
  const isEdit = Boolean(line);

  const [type, setType] = useState<OrderLineType>("refaccion");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setType(line?.type ?? "refaccion");
    setDescription(line?.description ?? "");
    setQuantity(line ? String(line.quantity) : "1");
    setUnitPrice(line ? String(line.unitPriceMxn) : "");
    setErrors({});
    setFormError(null);
    add.reset();
    update.reset();
    // Solo al abrir.
  }, [open, line?.id]);

  function clear(key: FieldKey) {
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFormError(null);
  }

  function applyApiError(error: unknown) {
    const apiError = toApiError(error);
    const fields: FieldErrors = {};
    for (const [field, message] of Object.entries(apiError.fields ?? {})) {
      const key = toOrderField(field) as FieldKey;
      if (["description", "quantity", "unitPriceMxn"].includes(key)) fields[key] = message;
    }
    setErrors(fields);
    setFormError(Object.keys(fields).length > 0 ? null : apiError.message);
  }

  async function submit() {
    const quantityNum = Number(quantity);
    const priceNum = Number(unitPrice);
    const next: FieldErrors = {};
    if (!description.trim()) next.description = "Escribe qué se cobra en esta línea.";
    if (!Number.isInteger(quantityNum) || quantityNum < ORDER_LIMITS.minQuantity) next.quantity = "La cantidad debe ser 1 o más.";
    if (!Number.isInteger(priceNum) || priceNum < ORDER_LIMITS.minPriceMxn) next.unitPriceMxn = "Escribe un precio de $0 o más.";
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    try {
      if (line) {
        await update.mutateAsync({ id: orderId, line, input: { description, quantity: quantityNum, unitPriceMxn: priceNum } });
        onSaved("Línea actualizada.");
      } else {
        await add.mutateAsync({ id: orderId, input: { type, description, quantity: quantityNum, unitPriceMxn: priceNum } });
        onSaved("Línea agregada al total.");
      }
    } catch (error) {
      applyApiError(error);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => { if (!saving) onClose(); }}
      title={isEdit ? "Editar línea" : "Agregar línea"}
      description={isEdit ? "Cambia la descripción, la cantidad o el precio." : "Refacciones y mano de obra suman al total de la orden."}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={saving}>{isEdit ? "Guardar" : "Agregar"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="line-type" className="mb-1.5 block text-sm font-medium text-zinc-700">Tipo</label>
            <select
              id="line-type"
              value={type}
              onChange={(e) => setType(e.target.value as OrderLineType)}
              disabled={isEdit || saving}
              className={SELECT}
            >
              <option value="refaccion">{LINE_TYPE_LABELS.refaccion}</option>
              <option value="mano_de_obra">{LINE_TYPE_LABELS.mano_de_obra}</option>
            </select>
            {isEdit ? <p className="mt-1.5 text-xs text-zinc-500">El tipo no se puede cambiar; si te equivocaste, quita la línea y agrega otra.</p> : null}
          </div>
          <Input
            label="Cantidad"
            type="number"
            inputMode="numeric"
            min={ORDER_LIMITS.minQuantity}
            value={quantity}
            onChange={(e) => { setQuantity(e.target.value); clear("quantity"); }}
            error={errors.quantity}
          />
        </div>

        <Input
          label="Descripción"
          value={description}
          maxLength={ORDER_LIMITS.description}
          onChange={(e) => { setDescription(toUpperText(e.target.value)); clear("description"); }}
          placeholder="ACEITE SINTÉTICO 5W-30"
          error={errors.description}
        />

        <Input
          label="Precio unitario (MXN)"
          type="number"
          inputMode="numeric"
          min={ORDER_LIMITS.minPriceMxn}
          value={unitPrice}
          onChange={(e) => { setUnitPrice(e.target.value); clear("unitPriceMxn"); }}
          placeholder="850"
          error={errors.unitPriceMxn}
        />

        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
