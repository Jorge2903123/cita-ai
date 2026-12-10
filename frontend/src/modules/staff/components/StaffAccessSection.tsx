import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { toApiError } from "@/utils/errors";
import { useLinkStaffUser, useTeamUsers } from "../hooks";
import { TEAM_ROLE_LABELS, type StaffMember } from "../types";
import { UserFormModal } from "./UserFormModal";

export interface StaffAccessSectionProps {
  member: StaffMember;
  professionalLabel: string;
  onNotice: (notice: { tone: "success" | "error"; text: string }) => void;
}

const SELECT =
  "h-9 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2 text-sm text-zinc-800 outline-none focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]";

/**
 * "Acceso al sistema" en la ficha del profesional (solo admin): con qué usuario entra y ve sus citas.
 * Dar acceso = crear el usuario (`crearUsuario`) y ligarlo (`actualizarProfesional` con `usuarioId`).
 */
export function StaffAccessSection({ member, professionalLabel, onNotice }: StaffAccessSectionProps) {
  const users = useTeamUsers(true);
  const link = useLinkStaffUser();
  const [formOpen, setFormOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [choice, setChoice] = useState("");

  useEffect(() => {
    setChoosing(false);
    setChoice("");
    link.reset();
  }, [member.id]);

  const linkedUser = member.userId ? (users.data ?? []).find((u) => u.id === member.userId) : undefined;
  const free = (users.data ?? []).filter((u) => u.active && !u.professionalId);
  const linkError = link.isError ? toApiError(link.error).message : null;

  function save(userId: string | null) {
    link.mutate(
      { staffId: member.id, userId },
      {
        onSuccess: () => {
          setChoosing(false);
          setChoice("");
          const user = (users.data ?? []).find((u) => u.id === userId);
          onNotice({
            tone: "success",
            text: user
              ? `${user.fullName} quedó ligado a ${member.name}: al entrar verá sus citas.`
              : `${member.name} ya no tiene acceso ligado. El usuario sigue existiendo en "Accesos".`,
          });
        },
      },
    );
  }

  return (
    <section className="space-y-2 border-t border-zinc-100 pt-4">
      <div className="flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-zinc-400" />
        <p className="text-sm font-medium text-zinc-700">Acceso al sistema</p>
      </div>

      {users.isLoading ? (
        <p className="text-xs text-zinc-500">Cargando…</p>
      ) : users.isError ? (
        <p className="text-xs text-zinc-500">
          No pudimos cargar los accesos.{" "}
          <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => void users.refetch()}>Reintentar</button>
        </p>
      ) : member.userId ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 px-3 py-2">
          <div className="min-w-0 text-sm">
            <p className="truncate font-medium text-zinc-900">{linkedUser?.fullName ?? "Usuario ligado"}</p>
            <p className="truncate text-xs text-zinc-500">
              {linkedUser ? `${linkedUser.email} · ${TEAM_ROLE_LABELS[linkedUser.role]}` : ""}
              {linkedUser && !linkedUser.active ? " · sin acceso (dado de baja)" : ""}
            </p>
          </div>
          <Button size="sm" variant="ghost" isLoading={link.isPending} onClick={() => save(null)}>Desligar</Button>
        </div>
      ) : choosing ? (
        <div className="flex flex-wrap items-center gap-2">
          <select className={SELECT} value={choice} onChange={(e) => setChoice(e.target.value)} aria-label="Acceso existente">
            <option value="">Elige un acceso sin {professionalLabel.toLowerCase()}</option>
            {free.map((u) => <option key={u.id} value={u.id}>{u.fullName} · {u.email}</option>)}
          </select>
          <Button size="sm" disabled={!choice} isLoading={link.isPending} onClick={() => save(choice)}>Ligar</Button>
          <Button size="sm" variant="ghost" onClick={() => setChoosing(false)} disabled={link.isPending}>Cancelar</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-zinc-500">
            Sin acceso: no entra al sistema. Puede seguir usando su QR para su estado y su horario.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={!member.active} onClick={() => setFormOpen(true)}>Dar acceso</Button>
            {free.length > 0 ? (
              <Button size="sm" variant="ghost" disabled={!member.active} onClick={() => setChoosing(true)}>Ligar un acceso existente</Button>
            ) : null}
          </div>
          {!member.active ? <p className="text-[11px] text-zinc-500">Reactívalo para darle acceso.</p> : null}
        </div>
      )}
      {linkError ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{linkError}</p> : null}

      <UserFormModal
        open={formOpen}
        user={null}
        linkTo={member}
        professionalLabel={professionalLabel}
        onClose={() => setFormOpen(false)}
        onSaved={(saved, result) => {
          setFormOpen(false);
          onNotice(
            result.linkError
              ? { tone: "error", text: `Se creó el acceso de ${saved.fullName}, pero no se pudo ligar: ${result.linkError} Lígalo desde "Accesos".` }
              : { tone: "success", text: `${saved.fullName} ya puede entrar con ${saved.email} y verá sus citas. Pásale la contraseña en persona.` },
          );
        }}
      />
    </section>
  );
}
