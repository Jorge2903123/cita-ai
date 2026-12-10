import { KeyRound, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { toApiError } from "@/utils/errors";
import { formatDate } from "@/utils/format";
import { toZoned } from "@/utils/timezone";
import { useTenant } from "@/hooks/useTenant";
import { useTeamUser } from "../hooks";
import { TEAM_ROLE_LABELS, type StaffMember, type TeamUser } from "../types";

export interface UserDetailModalProps {
  /** Copia de la lista: se muestra mientras llega la ficha al día (`obtenerUsuario`). */
  user: TeamUser | null;
  isSelf: boolean;
  staff: StaffMember[];
  professionalLabel: string;
  onClose: () => void;
  onEdit: (user: TeamUser) => void;
  onPassword: (user: TeamUser) => void;
  onOpenStaff: (staffId: string) => void;
}

/** Ficha de una persona en "Accesos": sus datos al día, qué puede hacer y a qué profesional está ligada. */
export function UserDetailModal({ user, isSelf, staff, professionalLabel, onClose, onEdit, onPassword, onOpenStaff }: UserDetailModalProps) {
  const { tenant } = useTenant();
  const detail = useTeamUser(user?.id ?? null);
  const current = detail.data ?? user;
  if (!current) return null;

  const linked = current.professionalId ? staff.find((m) => m.id === current.professionalId) : undefined;
  const created = current.createdAt ? toZoned(current.createdAt, tenant?.time_zone) : null;

  return (
    <Modal
      open
      onClose={onClose}
      title={current.fullName}
      description={current.email}
      footer={<Button variant="outline" onClick={onClose}>Cerrar</Button>}
    >
      <div className="space-y-4">
        {detail.isError ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            No pudimos traer la ficha al día ({toApiError(detail.error).message}). Ves la copia de la lista.{" "}
            <button type="button" className="font-medium underline" onClick={() => void detail.refetch()}>Reintentar</button>
          </p>
        ) : null}

        <dl className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Rol</dt>
            <dd className="mt-1"><Badge tone={current.role === "admin" ? "brand" : "neutral"}>{TEAM_ROLE_LABELS[current.role]}</Badge></dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Acceso</dt>
            <dd className="mt-1">
              {current.active ? <Badge tone="success" dot>Puede entrar</Badge> : <Badge tone="neutral">Sin acceso</Badge>}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{professionalLabel}</dt>
            <dd className="mt-0.5 text-zinc-800">
              {linked ? (
                <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => onOpenStaff(linked.id)}>
                  {linked.name}{linked.active ? "" : " (desactivado)"}
                </button>
              ) : current.professionalId ? (
                "Ligado"
              ) : (
                <span className="text-zinc-500">Ninguno</span>
              )}
            </dd>
          </div>
          {created ? (
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Alta</dt>
              <dd className="mt-0.5 text-zinc-800">{formatDate(created.date)}</dd>
            </div>
          ) : null}
        </dl>

        <p className="text-xs text-zinc-600">
          {current.role === "admin"
            ? "Administrador: ve y cambia todo (agenda, clientes, catálogo, caja, equipo y accesos)."
            : linked
              ? `Equipo: agenda y atiende. Al entrar ve solo las citas de ${linked.name}.`
              : `Equipo sin ${professionalLabel.toLowerCase()}: puede entrar, pero la agenda le pedirá estar ligado a un ${professionalLabel.toLowerCase()}.`}
          {isSelf ? " Esta es tu cuenta." : ""}
        </p>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => onEdit(current)} leftIcon={<Pencil className="h-3.5 w-3.5" />}>Editar datos</Button>
          <Button size="sm" variant="outline" disabled={!current.active} onClick={() => onPassword(current)} leftIcon={<KeyRound className="h-3.5 w-3.5" />}>
            Nueva contraseña
          </Button>
        </div>
      </div>
    </Modal>
  );
}
