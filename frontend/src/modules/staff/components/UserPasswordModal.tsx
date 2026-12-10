import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { toApiError } from "@/utils/errors";
import { useSetUserPassword } from "../hooks";
import { MIN_PASSWORD_LENGTH, type TeamUser } from "../types";

export interface UserPasswordModalProps {
  user: TeamUser | null;
  /** Es la persona con la sesión abierta: al cambiarla, su sesión se cierra. */
  isSelf: boolean;
  onClose: () => void;
  onSaved: (user: TeamUser) => void;
}

/** `fijarPasswordUsuario`: el admin pone una contraseña nueva y se cierran todas las sesiones de esa persona. */
export function UserPasswordModal({ user, isSelf, onClose, onSaved }: UserPasswordModalProps) {
  const save = useSetUserPassword();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    setPassword("");
    setConfirm("");
    setError(null);
    setConfirmError(null);
    save.reset();
  }, [user?.id]);

  function submit() {
    if (!user) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Usa al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (confirm !== password) {
      setConfirmError("Las dos contraseñas no coinciden.");
      return;
    }
    save.mutate(
      { id: user.id, password },
      {
        onSuccess: () => onSaved(user),
        onError: (caught) => {
          const apiError = toApiError(caught);
          setError(apiError.fields?.password ?? apiError.message);
        },
      },
    );
  }

  return (
    <Modal
      open={Boolean(user)}
      onClose={() => { if (!save.isPending) onClose(); }}
      size="sm"
      title={`Nueva contraseña${user ? ` para ${user.fullName}` : ""}`}
      description={
        isSelf
          ? "Es tu propia cuenta: al guardar se cierra tu sesión y entras de nuevo con la contraseña nueva."
          : "Se cerrará su sesión en todos lados y tendrá que entrar con la contraseña nueva. Pásasela en persona."
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>Cancelar</Button>
          <Button onClick={submit} isLoading={save.isPending}>Guardar contraseña</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input
          label="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          value={password}
          maxLength={255}
          onChange={(e) => { setPassword(e.target.value); setError(null); }}
          error={error ?? undefined}
          hint={error ? undefined : `Al menos ${MIN_PASSWORD_LENGTH} caracteres.`}
        />
        <Input
          label="Repite la contraseña"
          type="password"
          autoComplete="new-password"
          value={confirm}
          maxLength={255}
          onChange={(e) => { setConfirm(e.target.value); setConfirmError(null); }}
          error={confirmError ?? undefined}
        />
      </div>
    </Modal>
  );
}
