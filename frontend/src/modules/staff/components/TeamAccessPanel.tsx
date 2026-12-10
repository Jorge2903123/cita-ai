import { useMemo, useState } from "react";
import { KeyRound, Pencil, Plus, Search, ShieldCheck, UserRound } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { useLinkStaffUser, useSetUserActive, useSetUserRole, useTeamUsers } from "../hooks";
import { TEAM_ROLE_LABELS, type StaffMember, type TeamUser } from "../types";
import { UserDetailModal } from "./UserDetailModal";
import { UserFormModal } from "./UserFormModal";
import { UserPasswordModal } from "./UserPasswordModal";

export interface TeamAccessPanelProps {
  staff: StaffMember[];
  professionalLabel: string;
  onNotice: (notice: { tone: "success" | "error"; text: string }) => void;
  /** Ir a la ficha del profesional en la pestaña Disponibilidad. */
  onOpenStaff: (staffId: string) => void;
}

type AccessFilter = "all" | "active" | "inactive";
const FILTERS: { key: AccessFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "active", label: "Con acceso" },
  { key: "inactive", label: "Sin acceso" },
];

/** Sin acentos ni mayúsculas, para buscar "ivan" y encontrar "IVÁN". */
const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type Confirming = { id: string; action: "deactivate" | "demote-self" } | null;

const SELECT =
  "h-8 rounded-lg border border-zinc-200 bg-white px-2 text-xs text-zinc-800 outline-none focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:bg-zinc-50";

/**
 * Pestaña "Accesos" (solo admin, decisión del 2026-12-09): quién entra al sistema con correo y contraseña,
 * con qué rol y a qué profesional está ligado. API: `listarUsuarios`, `crearUsuario`, `actualizarUsuario`,
 * `cambiarRolUsuario`, `fijarPasswordUsuario`, `desactivarUsuario`, `activarUsuario` y `actualizarProfesional` (`usuarioId`).
 */
export function TeamAccessPanel({ staff, professionalLabel, onNotice, onOpenStaff }: TeamAccessPanelProps) {
  const { session, logout } = useAuth();
  const selfId = session?.user.id ?? null;
  const users = useTeamUsers(true);
  const setRole = useSetUserRole();
  const setActive = useSetUserActive();
  const link = useLinkStaffUser();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TeamUser | null>(null);
  const [passwordFor, setPasswordFor] = useState<TeamUser | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);
  const [detailFor, setDetailFor] = useState<TeamUser | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AccessFilter>("all");

  const all = useMemo(() => users.data ?? [], [users.data]);
  const counts = useMemo(
    () => ({ all: all.length, active: all.filter((u) => u.active).length, inactive: all.filter((u) => !u.active).length }),
    [all],
  );
  const items = useMemo(() => {
    const q = fold(query.trim());
    const matches = all.filter((u) => {
      if (filter === "active" && !u.active) return false;
      if (filter === "inactive" && u.active) return false;
      if (!q) return true;
      const linkedName = u.professionalId ? staff.find((m) => m.id === u.professionalId)?.name ?? "" : "";
      return fold(`${u.fullName} ${u.email} ${linkedName}`).includes(q);
    });
    return [...matches.filter((u) => u.active), ...matches.filter((u) => !u.active)];
  }, [all, query, filter, staff]);
  const staffById = useMemo(() => new Map(staff.map((m) => [m.id, m])), [staff]);
  const busyId =
    (setRole.isPending && setRole.variables?.id) ||
    (setActive.isPending && setActive.variables?.id) ||
    (link.isPending && staff.find((m) => m.id === link.variables?.staffId)?.userId) ||
    (link.isPending && link.variables?.userId) ||
    null;

  function fail(id: string) {
    return (error: unknown) => setRowError({ id, text: toApiError(error).message });
  }

  function changeRole(user: TeamUser) {
    const next = user.role === "admin" ? "staff" : "admin";
    if (user.id === selfId && next === "staff" && confirming?.action !== "demote-self") {
      setConfirming({ id: user.id, action: "demote-self" });
      return;
    }
    setRowError(null);
    setRole.mutate(
      { id: user.id, role: next },
      {
        onSuccess: (updated) => {
          setConfirming(null);
          if (updated.id === selfId) {
            // Sus permisos ya cambiaron en la API: se entra de nuevo para ver el menú que le toca.
            logout();
            return;
          }
          onNotice({
            tone: "success",
            text: next === "admin"
              ? `${updated.fullName} ahora es administrador: ve la caja, el equipo y los accesos.`
              : `${updated.fullName} ahora es del equipo: ya no ve la caja ni los accesos.`,
          });
        },
        onError: fail(user.id),
      },
    );
  }

  function toggleActive(user: TeamUser) {
    if (user.active && confirming?.id !== user.id) {
      setConfirming({ id: user.id, action: "deactivate" });
      return;
    }
    setRowError(null);
    setActive.mutate(
      { id: user.id, active: !user.active },
      {
        onSuccess: (updated) => {
          setConfirming(null);
          onNotice({
            tone: "success",
            text: updated.active
              ? `${updated.fullName} puede entrar de nuevo con su correo y contraseña.`
              : `${updated.fullName} ya no puede entrar. Su sesión se cerró; su ${professionalLabel.toLowerCase()} y sus citas siguen igual.`,
          });
        },
        onError: fail(user.id),
      },
    );
  }

  function changeLink(user: TeamUser, staffId: string) {
    setRowError(null);
    const previous = user.professionalId ?? "";
    if (staffId === previous) return;
    // Desligar el anterior va implícito: la API no deja a un usuario en dos profesionales, así que primero se suelta.
    const run = async () => {
      if (previous) await link.mutateAsync({ staffId: previous, userId: null });
      if (staffId) await link.mutateAsync({ staffId, userId: user.id });
    };
    run().then(
      () => {
        const member = staffById.get(staffId);
        onNotice({
          tone: "success",
          text: member
            ? `${user.fullName} quedó ligado a ${member.name}: al entrar verá sus citas.`
            : `${user.fullName} ya no está ligado a ningún ${professionalLabel.toLowerCase()}.`,
        });
      },
      fail(user.id),
    );
  }

  const loadError = users.isError && items.length === 0 ? toApiError(users.error) : null;

  return (
    <Card className="border-zinc-200/90 shadow-none">
      <CardHeader className="flex-row items-start justify-between gap-3 border-zinc-200/80 bg-white px-4 py-3 sm:px-5">
        <div>
          <CardTitle className="text-sm font-semibold text-zinc-900">Accesos al sistema</CardTitle>
          <p className="mt-0.5 text-xs text-zinc-500">
            Quién entra con correo y contraseña. Ligar a alguien a un {professionalLabel.toLowerCase()} hace que vea solo sus citas.
          </p>
        </div>
        <Button size="sm" onClick={() => { setEditing(null); setFormOpen(true); }} leftIcon={<Plus className="h-3.5 w-3.5" />}>
          Nuevo acceso
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {users.isLoading ? (
          <p className="px-4 py-10 text-center text-sm text-zinc-500">Cargando accesos…</p>
        ) : loadError ? (
          <div className="p-4">
            <ErrorState title="No pudimos cargar los accesos" message={loadError.message} onRetry={() => void users.refetch()} />
          </div>
        ) : all.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-zinc-500">Aún no hay accesos. Crea el primero.</p>
        ) : (
          <>
          <div className="flex flex-col gap-2 border-b border-zinc-100 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
            <div className="min-w-0 flex-1">
              <Input
                placeholder={`Buscar por nombre, correo o ${professionalLabel.toLowerCase()}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label="Buscar accesos"
                className="h-9"
              />
            </div>
            <div className="inline-flex shrink-0 rounded-lg border border-zinc-200 bg-white p-0.5">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 text-xs font-medium transition-all",
                    filter === f.key ? "bg-zinc-900 text-white shadow-sm" : "text-zinc-600 hover:text-zinc-900",
                  )}
                >
                  {f.label} <span className="tabular-nums opacity-70">{counts[f.key]}</span>
                </button>
              ))}
            </div>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-zinc-500">
              Nadie coincide con la búsqueda o el filtro.{" "}
              <button type="button" className="font-medium text-[var(--tenant-primary)] hover:underline" onClick={() => { setQuery(""); setFilter("all"); }}>
                Ver todos
              </button>
            </p>
          ) : (
          <ul className="divide-y divide-zinc-100">
            {items.map((user) => {
              const isSelf = user.id === selfId;
              const linked = user.professionalId ? staffById.get(user.professionalId) : undefined;
              const busy = busyId === user.id;
              // Profesionales activos libres, más el suyo (aunque esté inactivo).
              const options = staff.filter((m) => (m.active && !m.userId) || m.id === user.professionalId);
              return (
                <li key={user.id} className={cn("space-y-2 px-4 py-3 sm:px-5", !user.active && "bg-zinc-50/60")}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-500">
                        {user.role === "admin" ? <ShieldCheck className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setDetailFor(user)}
                          className={cn("block max-w-full truncate text-left text-sm font-medium text-zinc-900 hover:underline", !user.active && "text-zinc-500")}
                        >
                          {user.fullName}
                          {isSelf ? <span className="ml-1.5 text-[11px] font-normal text-zinc-500">(tú)</span> : null}
                        </button>
                        <p className="truncate text-xs text-zinc-500">{user.email}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={user.role === "admin" ? "brand" : "neutral"}>{TEAM_ROLE_LABELS[user.role]}</Badge>
                      {!user.active ? <Badge tone="neutral">Sin acceso</Badge> : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pl-11">
                    <label className="flex items-center gap-1.5 text-xs text-zinc-600">
                      <span>{professionalLabel}:</span>
                      <select
                        className={SELECT}
                        value={user.professionalId ?? ""}
                        disabled={busy || link.isPending || !user.active}
                        onChange={(e) => changeLink(user, e.target.value)}
                        aria-label={`${professionalLabel} ligado a ${user.fullName}`}
                      >
                        <option value="">Ninguno</option>
                        {options.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}{m.active ? "" : " (desactivado)"}</option>
                        ))}
                      </select>
                    </label>
                    {linked && !linked.active ? <span className="text-[11px] text-amber-700">Su {professionalLabel.toLowerCase()} está desactivado.</span> : null}

                    <span className="ml-auto flex flex-wrap gap-1.5">
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setEditing(user); setFormOpen(true); }} leftIcon={<Pencil className="h-3.5 w-3.5" />}>
                        Editar
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy || !user.active} onClick={() => setPasswordFor(user)} leftIcon={<KeyRound className="h-3.5 w-3.5" />}>
                        Contraseña
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy || !user.active} isLoading={setRole.isPending && setRole.variables?.id === user.id} onClick={() => changeRole(user)}>
                        {user.role === "admin" ? "Quitar administrador" : "Hacer administrador"}
                      </Button>
                      {!isSelf ? (
                        user.active ? (
                          <Button size="sm" variant="ghost" className="text-rose-700" disabled={busy} onClick={() => toggleActive(user)}>
                            Quitar acceso
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" disabled={busy} isLoading={setActive.isPending && setActive.variables?.id === user.id} onClick={() => toggleActive(user)}>
                            Devolver acceso
                          </Button>
                        )
                      ) : null}
                    </span>
                  </div>

                  {confirming?.id === user.id ? (
                    <div className="ml-11 space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                      <p>
                        {confirming.action === "deactivate"
                          ? `${user.fullName} no podrá entrar y su sesión se cerrará ahora. Nada se borra: puedes devolverle el acceso cuando quieras.`
                          : "Vas a dejar de ser administrador: ya no verás la caja, el equipo ni los accesos, y tendrás que entrar de nuevo."}
                      </p>
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>No</Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-rose-200 text-rose-700 hover:bg-rose-50"
                          isLoading={setActive.isPending || setRole.isPending}
                          onClick={() => (confirming.action === "deactivate" ? toggleActive(user) : changeRole(user))}
                        >
                          {confirming.action === "deactivate" ? "Sí, quitar acceso" : "Sí, dejar de ser administrador"}
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {rowError?.id === user.id ? (
                    <p role="alert" className="ml-11 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{rowError.text}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
          )}
          </>
        )}
        {users.isError && items.length > 0 ? (
          <p className="px-4 py-2 text-center text-xs text-rose-600">{toApiError(users.error).message}</p>
        ) : null}
      </CardContent>

      <UserFormModal
        open={formOpen}
        user={editing}
        professionalLabel={professionalLabel}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSaved={(saved, result) => {
          setFormOpen(false);
          setEditing(null);
          onNotice({
            tone: "success",
            text: result.created
              ? `Acceso creado para ${saved.fullName}. Pásale su correo (${saved.email}) y la contraseña en persona.`
              : `Datos de ${saved.fullName} guardados.`,
          });
        }}
      />

      <UserDetailModal
        user={detailFor}
        isSelf={detailFor?.id === selfId}
        staff={staff}
        professionalLabel={professionalLabel}
        onClose={() => setDetailFor(null)}
        onEdit={(user) => { setDetailFor(null); setEditing(user); setFormOpen(true); }}
        onPassword={(user) => { setDetailFor(null); setPasswordFor(user); }}
        onOpenStaff={(staffId) => { setDetailFor(null); onOpenStaff(staffId); }}
      />

      <UserPasswordModal
        user={passwordFor}
        isSelf={passwordFor?.id === selfId}
        onClose={() => setPasswordFor(null)}
        onSaved={(user) => {
          setPasswordFor(null);
          if (user.id === selfId) {
            // La API cerró también esta sesión.
            logout();
            return;
          }
          onNotice({ tone: "success", text: `Contraseña de ${user.fullName} cambiada. Su sesión se cerró: que entre con la nueva.` });
        }}
      />
    </Card>
  );
}
