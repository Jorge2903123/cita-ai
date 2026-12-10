import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { toUpperText } from "@/utils/forms";
import { useCreateUser, useLinkStaffUser, useUpdateUser } from "../hooks";
import { MIN_PASSWORD_LENGTH, TEAM_ROLE_LABELS, type StaffMember, type TeamRole, type TeamUser } from "../types";

export interface UserFormModalProps {
  open: boolean;
  /** Editar a alguien (solo nombre, apellidos y correo). `null` = alta. */
  user: TeamUser | null;
  /** Alta desde un profesional: nace como "Equipo" y queda ligado a él. */
  linkTo?: StaffMember | null;
  professionalLabel: string;
  onClose: () => void;
  /** `linkError`: el acceso se creó pero no se pudo ligar (se puede ligar después). */
  onSaved: (user: TeamUser, result: { created: boolean; linkedTo?: StaffMember; linkError?: string }) => void;
}

type FieldKey = "firstName" | "lastName" | "email" | "password" | "role";
type FieldErrors = Partial<Record<FieldKey, string>>;

const API_FIELDS: Record<string, FieldKey> = {
  nombres: "firstName",
  apellidos: "lastName",
  correo: "email",
  password: "password",
  rol: "role",
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Alta o edición de un acceso (spec 008). La contraseña y el rol de alguien existente se cambian aparte. */
export function UserFormModal({ open, user, linkTo = null, professionalLabel, onClose, onSaved }: UserFormModalProps) {
  const t = useDynamicLabel();
  const appointmentsLabel = t("appointments", "Citas").toLowerCase();
  const isEdit = Boolean(user);
  const create = useCreateUser();
  const update = useUpdateUser();
  const link = useLinkStaffUser();
  const saving = create.isPending || update.isPending || link.isPending;

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<TeamRole>("staff");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFirstName(user?.firstName ?? "");
    setLastName(user?.lastName ?? "");
    setEmail(user?.email ?? "");
    setPassword("");
    setShowPassword(false);
    setRole(user?.role ?? "staff");
    setErrors({});
    setFormError(null);
    create.reset();
    update.reset();
    link.reset();
    // Solo al abrir.
  }, [open, user?.id]);

  function clear(key: FieldKey) {
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFormError(null);
  }

  function applyApiError(error: unknown) {
    const apiError = toApiError(error);
    const fields: FieldErrors = {};
    for (const [field, message] of Object.entries(apiError.fields ?? {})) {
      const key = API_FIELDS[field];
      if (key) fields[key] = message;
    }
    if (apiError.code === "CORREO_DUPLICADO") fields.email = apiError.message;
    setErrors(fields);
    setFormError(Object.keys(fields).length > 0 ? null : apiError.message);
  }

  async function submit() {
    const next: FieldErrors = {};
    if (!firstName.trim()) next.firstName = "Escribe el nombre.";
    if (!lastName.trim()) next.lastName = "Escribe los apellidos.";
    if (!EMAIL.test(email.trim())) next.email = "Escribe un correo válido, por ejemplo nombre@negocio.mx.";
    if (!isEdit && password.length < MIN_PASSWORD_LENGTH) next.password = `Usa al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    if (user) {
      try {
        const saved = await update.mutateAsync({ current: user, input: { firstName, lastName, email } });
        onSaved(saved, { created: false });
      } catch (error) {
        applyApiError(error);
      }
      return;
    }

    let created: TeamUser;
    try {
      created = await create.mutateAsync({ firstName, lastName, email, password, role: linkTo ? "staff" : role });
    } catch (error) {
      applyApiError(error);
      return;
    }
    if (!linkTo) {
      onSaved(created, { created: true });
      return;
    }
    try {
      const linked = await link.mutateAsync({ staffId: linkTo.id, userId: created.id });
      onSaved({ ...created, professionalId: linked.id }, { created: true, linkedTo: linked });
    } catch (error) {
      onSaved(created, { created: true, linkError: toApiError(error).message });
    }
  }

  const title = isEdit ? `Editar acceso de ${user?.fullName ?? ""}` : linkTo ? `Dar acceso a ${linkTo.name}` : "Nuevo acceso";
  const description = isEdit
    ? "El correo es con el que entra. La contraseña y el rol se cambian aparte."
    : linkTo
      ? `Podrá entrar con su correo y contraseña y verá sus propias ${appointmentsLabel}. Pásale la contraseña en persona.`
      : "Con el correo y la contraseña entra al sistema. Pásale la contraseña en persona; después puede pedirte una nueva.";

  return (
    <Modal
      open={open}
      onClose={() => { if (!saving) onClose(); }}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button onClick={() => void submit()} isLoading={saving}>{isEdit ? "Guardar" : "Crear acceso"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nombre"
            value={firstName}
            maxLength={255}
            onChange={(e) => { setFirstName(toUpperText(e.target.value)); clear("firstName"); }}
            placeholder="MARCO"
            error={errors.firstName}
          />
          <Input
            label="Apellidos"
            value={lastName}
            maxLength={255}
            onChange={(e) => { setLastName(toUpperText(e.target.value)); clear("lastName"); }}
            placeholder="DÍAZ"
            error={errors.lastName}
          />
        </div>
        <Input
          label="Correo"
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          maxLength={255}
          onChange={(e) => { setEmail(e.target.value.trim().toLowerCase()); clear("email"); }}
          placeholder="marco@negocio.mx"
          error={errors.email}
        />

        {!isEdit ? (
          <>
            <div className="relative">
              <Input
                label="Contraseña inicial"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                maxLength={255}
                onChange={(e) => { setPassword(e.target.value); clear("password"); }}
                error={errors.password}
                hint={errors.password ? undefined : `Al menos ${MIN_PASSWORD_LENGTH} caracteres.`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-8 rounded p-1 text-zinc-500 hover:text-zinc-800"
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {linkTo ? (
              <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                Entra como <strong>{TEAM_ROLE_LABELS.staff}</strong> ligado a {linkTo.name}: ve sus {appointmentsLabel}, no la caja ni la configuración.
              </p>
            ) : (
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-zinc-700">¿Qué puede hacer?</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(["staff", "admin"] as const).map((option) => (
                    <label
                      key={option}
                      className={cn(
                        "flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 text-sm transition",
                        role === option ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)]/50" : "border-zinc-200 hover:bg-zinc-50",
                      )}
                    >
                      <input type="radio" name="role" className="mt-0.5" checked={role === option} onChange={() => { setRole(option); clear("role"); }} />
                      <span>
                        <span className="block font-medium text-zinc-900">{TEAM_ROLE_LABELS[option]}</span>
                        <span className="block text-xs text-zinc-500">
                          {option === "staff"
                            ? `Agenda y atiende. Si lo ligas a un ${professionalLabel.toLowerCase()}, ve solo sus ${appointmentsLabel}.`
                            : "Todo: caja, equipo, accesos y catálogo."}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                {errors.role ? <p className="mt-1.5 text-xs text-rose-600">{errors.role}</p> : null}
              </fieldset>
            )}
          </>
        ) : null}

        {formError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>
        ) : null}
      </div>
    </Modal>
  );
}
