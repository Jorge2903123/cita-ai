import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toBusinessField } from "@/api/adapters/businesses";
import { toApiError } from "@/utils/errors";
import { useCreateBusiness, useUpdateBusiness } from "../hooks";
import {
  BUSINESS_LIMITS,
  GIRO_LABELS,
  GIRO_OPTIONS,
  normalizeSlug,
  TIME_ZONES,
  type Business,
  type BusinessCreateInput,
  type BusinessGiro,
  type BusinessUpdateInput,
} from "../types";

export interface BusinessFormModalProps {
  open: boolean;
  /** Editar. `null` = alta. */
  business: Business | null;
  onClose: () => void;
  onSaved: (business: Business, created: boolean) => void;
}

type FieldKey =
  | "slug"
  | "name"
  | "giro"
  | "timeZone"
  | "changeCutoffMin"
  | "adminNombres"
  | "adminApellidos"
  | "adminCorreo"
  | "adminPassword";
type FieldErrors = Partial<Record<FieldKey, string>>;

const SELECT = "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-gray-500 focus:ring-2 focus:ring-gray-200 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Alta de un negocio con su primer admin, o edición de su configuración (spec 012). */
export function BusinessFormModal({ open, business, onClose, onSaved }: BusinessFormModalProps) {
  const create = useCreateBusiness();
  const update = useUpdateBusiness();
  const saving = create.isPending || update.isPending;
  const isEdit = Boolean(business);

  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [giro, setGiro] = useState<BusinessGiro>("barberia");
  const [timeZone, setTimeZone] = useState<string>("America/Mexico_City");
  const [cutoff, setCutoff] = useState("120");
  const [adminNombres, setAdminNombres] = useState("");
  const [adminApellidos, setAdminApellidos] = useState("");
  const [adminCorreo, setAdminCorreo] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSlug(business?.slug ?? "");
    setName(business?.name ?? "");
    setGiro(business?.giro ?? "barberia");
    setTimeZone(business?.timeZone ?? "America/Mexico_City");
    setCutoff(business ? String(business.changeCutoffMin) : "120");
    setAdminNombres("");
    setAdminApellidos("");
    setAdminCorreo("");
    setAdminPassword("");
    setErrors({});
    setFormError(null);
    create.reset();
    update.reset();
    // Solo al abrir o cambiar de negocio.
  }, [open, business?.slug]);

  const timeZones = useMemo(() => {
    const list = new Set<string>(TIME_ZONES);
    if (timeZone) list.add(timeZone);
    return [...list];
  }, [timeZone]);

  function clear(key: FieldKey) {
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFormError(null);
  }

  function applyApiError(error: unknown) {
    const apiError = toApiError(error);
    if (apiError.code === "SLUG_DUPLICADO") {
      setErrors({ slug: apiError.message });
      setFormError(null);
      return;
    }
    const fields: FieldErrors = {};
    for (const [field, message] of Object.entries(apiError.fields ?? {})) {
      const key = toBusinessField(field) as FieldKey;
      if (
        [
          "slug",
          "name",
          "giro",
          "timeZone",
          "changeCutoffMin",
          "adminNombres",
          "adminApellidos",
          "adminCorreo",
          "adminPassword",
        ].includes(key)
      ) {
        fields[key] = message;
      }
    }
    setErrors(fields);
    setFormError(Object.keys(fields).length > 0 ? null : apiError.message);
  }

  async function submit() {
    const next: FieldErrors = {};
    const cutoffNum = Number(cutoff);
    const normalizedSlug = normalizeSlug(slug);

    if (!isEdit) {
      if (normalizedSlug.length < BUSINESS_LIMITS.slugMin || normalizedSlug.length > BUSINESS_LIMITS.slugMax) {
        next.slug = `La dirección debe tener entre ${BUSINESS_LIMITS.slugMin} y ${BUSINESS_LIMITS.slugMax} caracteres.`;
      } else if (!BUSINESS_LIMITS.slugPattern.test(normalizedSlug)) {
        next.slug = "Usa solo letras, números, guiones y guiones bajos.";
      }
    }
    if (!name.trim()) next.name = "Escribe el nombre del negocio.";
    else if (name.trim().length > BUSINESS_LIMITS.nameMax) next.name = "El nombre es demasiado largo.";
    if (!giro) next.giro = "Elige el giro.";
    if (!timeZone.trim()) next.timeZone = "Elige la zona horaria.";
    if (
      !Number.isInteger(cutoffNum) ||
      cutoffNum < BUSINESS_LIMITS.cutoffMin ||
      cutoffNum > BUSINESS_LIMITS.cutoffMax
    ) {
      next.changeCutoffMin = `Escribe los minutos (${BUSINESS_LIMITS.cutoffMin} a ${BUSINESS_LIMITS.cutoffMax}).`;
    }

    if (!isEdit) {
      if (!adminNombres.trim()) next.adminNombres = "Escribe el nombre del administrador.";
      if (!adminApellidos.trim()) next.adminApellidos = "Escribe los apellidos del administrador.";
      const correo = adminCorreo.trim();
      if (!correo) next.adminCorreo = "Escribe el correo con el que entrará.";
      else if (correo.length > BUSINESS_LIMITS.emailMax || !EMAIL.test(correo)) {
        next.adminCorreo = "Escribe un correo válido.";
      }
      if (adminPassword.length < BUSINESS_LIMITS.passwordMin) {
        next.adminPassword = `La contraseña debe tener al menos ${BUSINESS_LIMITS.passwordMin} caracteres.`;
      }
    }

    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    try {
      if (business) {
        const input: BusinessUpdateInput = {
          name: name.trim(),
          giro,
          timeZone,
          changeCutoffMin: cutoffNum,
        };
        const saved = await update.mutateAsync({ current: business, input });
        onSaved(saved, false);
      } else {
        const input: BusinessCreateInput = {
          slug: normalizedSlug,
          name: name.trim(),
          giro,
          timeZone,
          changeCutoffMin: cutoffNum,
          admin: {
            nombres: adminNombres.trim(),
            apellidos: adminApellidos.trim(),
            correo: adminCorreo.trim(),
            password: adminPassword,
          },
        };
        const saved = await create.mutateAsync(input);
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
      title={isEdit ? "Editar negocio" : "Dar de alta un negocio"}
      description={
        isEdit
          ? "Cambia el nombre, el giro y la configuración. La dirección no se puede editar."
          : "Crea el negocio y su primer administrador. Podrá entrar ese mismo día."
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button variant="secondary" onClick={() => void submit()} isLoading={saving}>
            {isEdit ? "Guardar cambios" : "Crear negocio"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Dirección del negocio (slug)"
            value={slug}
            maxLength={BUSINESS_LIMITS.slugMax}
            onChange={(e) => { setSlug(normalizeSlug(e.target.value)); clear("slug"); }}
            placeholder="vet-luna"
            error={errors.slug}
            disabled={isEdit || saving}
            hint={
              errors.slug
                ? undefined
                : isEdit
                  ? "La dirección no se edita (es la que usan sus enlaces)."
                  : "Se guarda en minúsculas. Ejemplo: la URL será /t/vet-luna."
            }
          />
          <Input
            label="Nombre del negocio"
            value={name}
            maxLength={BUSINESS_LIMITS.nameMax}
            onChange={(e) => { setName(e.target.value); clear("name"); }}
            placeholder="Veterinaria Luna"
            error={errors.name}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="business-giro" className="mb-1.5 block text-sm font-medium text-slate-700">Giro</label>
            <select
              id="business-giro"
              value={giro}
              onChange={(e) => { setGiro(e.target.value as BusinessGiro); clear("giro"); }}
              disabled={saving}
              className={SELECT}
            >
              {GIRO_OPTIONS.map((option) => (
                <option key={option} value={option}>{GIRO_LABELS[option]}</option>
              ))}
            </select>
            {errors.giro ? <p className="mt-1.5 text-xs text-gray-700">{errors.giro}</p> : null}
          </div>
          <div>
            <label htmlFor="business-timezone" className="mb-1.5 block text-sm font-medium text-slate-700">Zona horaria</label>
            <select
              id="business-timezone"
              value={timeZone}
              onChange={(e) => { setTimeZone(e.target.value); clear("timeZone"); }}
              disabled={saving}
              className={SELECT}
            >
              {timeZones.map((zone) => (
                <option key={zone} value={zone}>{zone}</option>
              ))}
            </select>
            {errors.timeZone ? <p className="mt-1.5 text-xs text-gray-700">{errors.timeZone}</p> : null}
          </div>
        </div>

        <Input
          label="Anticipación mínima para cambios (minutos)"
          type="number"
          inputMode="numeric"
          min={BUSINESS_LIMITS.cutoffMin}
          max={BUSINESS_LIMITS.cutoffMax}
          value={cutoff}
          onChange={(e) => { setCutoff(e.target.value); clear("changeCutoffMin"); }}
          error={errors.changeCutoffMin}
          hint={errors.changeCutoffMin ? undefined : "Por ejemplo, 120 = los clientes pueden cambiar su cita hasta 2 horas antes."}
        />

        {!isEdit ? (
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
            <div>
              <p className="text-sm font-semibold text-zinc-900">Primer administrador</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Con este correo y contraseña entrará al negocio desde su primer día. No se crea el admin de prueba.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Nombre(s)"
                value={adminNombres}
                maxLength={BUSINESS_LIMITS.adminNamesMax}
                onChange={(e) => { setAdminNombres(e.target.value); clear("adminNombres"); }}
                placeholder="Ana"
                error={errors.adminNombres}
              />
              <Input
                label="Apellidos"
                value={adminApellidos}
                maxLength={BUSINESS_LIMITS.adminNamesMax}
                onChange={(e) => { setAdminApellidos(e.target.value); clear("adminApellidos"); }}
                placeholder="Martínez"
                error={errors.adminApellidos}
              />
              <Input
                label="Correo"
                type="email"
                value={adminCorreo}
                maxLength={BUSINESS_LIMITS.emailMax}
                onChange={(e) => { setAdminCorreo(e.target.value); clear("adminCorreo"); }}
                placeholder="ana@negocio.com"
                autoComplete="off"
                error={errors.adminCorreo}
              />
              <Input
                label="Contraseña inicial"
                type="password"
                value={adminPassword}
                maxLength={BUSINESS_LIMITS.passwordMax}
                onChange={(e) => { setAdminPassword(e.target.value); clear("adminPassword"); }}
                autoComplete="new-password"
                error={errors.adminPassword}
                hint={
                  errors.adminPassword
                    ? undefined
                    : `Mínimo ${BUSINESS_LIMITS.passwordMin} caracteres. El administrador podrá cambiarla después.`
                }
              />
            </div>
          </div>
        ) : null}

        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {formError}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
