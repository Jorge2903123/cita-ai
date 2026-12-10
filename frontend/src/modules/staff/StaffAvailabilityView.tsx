import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Pencil, Plus, QrCode, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useAuth } from "@/hooks/useAuth";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { ScheduleSummary, SimpleScheduleEditor } from "./components/SimpleScheduleEditor";
import { StaffAccessSection } from "./components/StaffAccessSection";
import { StaffFormModal } from "./components/StaffFormModal";
import { StaffQrCard } from "./components/StaffQrCard";
import { StaffStatusPicker } from "./components/StaffStatusPicker";
import { TeamAccessPanel } from "./components/TeamAccessPanel";
import { useReplaceStaffSchedule, useSetStaffActive, useSetStaffStatus, useStaffList } from "./hooks";
import { STAFF_STATUS_LABELS, type StaffAvailabilityStatus, type StaffMember, type StaffQrLink } from "./types";

type Notice = { tone: "success" | "error"; text: string };
type Tab = "availability" | "access";

function statusTone(status: StaffAvailabilityStatus) {
  if (status === "available") return "success" as const;
  if (status === "break") return "warning" as const;
  return "neutral" as const;
}

export default function StaffAvailabilityView() {
  const { tenant, role } = useTenant();
  const { session } = useAuth();
  const t = useDynamicLabel();
  const [searchParams] = useSearchParams();
  // Alta, edición, estado, horario, baja y QR: permisos `profesionales:*`, solo admin por defecto.
  // El staff solo tiene `profesionales:read`: ve al equipo y cambia lo suyo con su QR.
  const canManage = role === "admin";
  const ownProfessionalId = session?.user.professional_id ?? null;

  const staff = useStaffList();
  const setStatus = useSetStaffStatus();
  const setSchedule = useReplaceStaffSchedule();
  const setActive = useSetStaffActive();

  const [selectedId, setSelectedId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [qrLinks, setQrLinks] = useState<Record<string, StaffQrLink>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  // "Accesos" (usuarios con correo y contraseña) vive aquí, solo para admin (decisión del 2026-12-09).
  const [tab, setTab] = useState<Tab>(searchParams.get("tab") === "accesos" ? "access" : "availability");

  // Activos primero; el staff no ve a los desactivados.
  const items = useMemo(() => {
    const all = staff.data ?? [];
    const visible = canManage ? all : all.filter((m) => m.active);
    return [...visible.filter((m) => m.active), ...visible.filter((m) => !m.active)];
  }, [staff.data, canManage]);

  const requestedId = (searchParams.get("staff") ?? "").trim();
  const selected =
    items.find((m) => m.id === selectedId)
    ?? items.find((m) => m.id === requestedId)
    ?? items.find((m) => m.id === ownProfessionalId)
    ?? items[0]
    ?? null;

  useEffect(() => {
    setConfirmDeactivate(false);
    setStatus.reset();
    setSchedule.reset();
    setActive.reset();
    // Al cambiar de profesional se limpian errores y confirmaciones del anterior.
  }, [selected?.id]);

  const professionalLabel = t("professional", "Profesional");
  const appointmentsLabel = t("appointments", "Citas").toLowerCase();

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function handleSaved(member: StaffMember, created: boolean) {
    setFormOpen(false);
    setEditing(null);
    if (created) setSelectedId(member.id);
    setNotice({
      tone: "success",
      text: created ? `${member.name} quedó en tu equipo. Ahora marca sus días y horas.` : `Cambios de ${member.name} guardados.`,
    });
  }

  function changeStatus(member: StaffMember, status: StaffAvailabilityStatus) {
    setStatus.mutate({ id: member.id, status });
  }

  function saveSchedule(member: StaffMember, schedule: StaffMember["schedule"]) {
    setSchedule.mutate(
      { id: member.id, schedule },
      { onSuccess: () => setNotice({ tone: "success", text: `Horario de ${member.name} guardado. Las ${appointmentsLabel} ya agendadas no cambian.` }) },
    );
  }

  function toggleActive(member: StaffMember) {
    const nextActive = !member.active;
    setActive.mutate(
      { id: member.id, active: nextActive },
      {
        onSuccess: (updated) => {
          setConfirmDeactivate(false);
          setNotice({
            tone: "success",
            text: nextActive
              ? `${updated.name} está activo de nuevo y puede recibir ${appointmentsLabel}.`
              : `${updated.name} quedó desactivado: ya no recibe ${appointmentsLabel} nuevas y su QR no funciona mientras siga así.`,
          });
        },
      },
    );
  }

  const loadError = staff.isError && items.length === 0 ? toApiError(staff.error) : null;
  const statusError = setStatus.isError ? toApiError(setStatus.error).message : null;
  const activeError = setActive.isError ? toApiError(setActive.error).message : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{tenant?.name ?? "Equipo"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">Disponibilidad del equipo</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {canManage
              ? `Quién atiende, cuándo trabaja y cómo está ahora. Con esto se ofrecen las horas al agendar.`
              : `Consulta el estado y el horario del equipo.`}
          </p>
        </div>
        {canManage && tab === "availability" ? (
          <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />} className="self-start">
            Agregar {professionalLabel.toLowerCase()}
          </Button>
        ) : null}
      </div>

      {notice ? (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm",
            notice.tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700",
          )}
        >
          {notice.tone === "success" ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <p className="min-w-0 flex-1">{notice.text}</p>
          <button type="button" onClick={() => setNotice(null)} className="rounded p-0.5 opacity-70 hover:opacity-100" aria-label="Cerrar aviso">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {canManage ? (
        <div role="tablist" aria-label="Secciones del equipo" className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
          {([["availability", "Disponibilidad"], ["access", "Accesos"]] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                tab === key ? "bg-zinc-900 text-white shadow-sm" : "text-zinc-600 hover:text-zinc-900",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {canManage && tab === "access" ? (
        staff.isLoading ? (
          <Card className="border-zinc-200/90 shadow-none">
            <CardContent className="py-10 text-center text-sm text-zinc-500">Cargando equipo...</CardContent>
          </Card>
        ) : (
          <TeamAccessPanel
            staff={staff.data ?? []}
            professionalLabel={professionalLabel}
            onNotice={setNotice}
            onOpenStaff={(staffId) => { setSelectedId(staffId); setTab("availability"); }}
          />
        )
      ) : null}

      {!canManage ? (
        <div className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-600">
          <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[var(--tenant-primary)]" />
          <p>Para cambiar tu estado o tu horario, abre tu QR. Si no lo tienes, pídeselo al administrador del negocio.</p>
        </div>
      ) : null}

      {tab === "access" && canManage ? null : staff.isLoading ? (
        <Card className="border-zinc-200/90 shadow-none">
          <CardContent className="py-10 text-center text-sm text-zinc-500">Cargando equipo...</CardContent>
        </Card>
      ) : loadError ? (
        <ErrorState title="No pudimos cargar a tu equipo" message={loadError.message} onRetry={() => void staff.refetch()} />
      ) : items.length === 0 ? (
        <Card className="border-zinc-200/90 shadow-none">
          <CardContent className="py-12 text-center">
            <p className="text-sm font-medium text-zinc-700">Aún no hay {professionalLabel.toLowerCase()}s en tu equipo.</p>
            <p className="mt-1 text-xs text-zinc-500">
              {canManage
                ? `Agrega al primero: sin ${professionalLabel.toLowerCase()}s no se pueden agendar ${appointmentsLabel}.`
                : "Pide al administrador del negocio que dé de alta al equipo."}
            </p>
            {canManage ? (
              <Button size="sm" className="mt-4" onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
                Agregar {professionalLabel.toLowerCase()}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
          <Card className="border-zinc-200/90 shadow-none">
            <CardHeader className="border-zinc-200/80 bg-white px-4 py-3">
              <div>
                <CardTitle className="text-sm font-semibold text-zinc-900">Equipo</CardTitle>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {canManage ? "Elige a alguien para ver y cambiar su disponibilidad." : "Elige a alguien para ver su horario."}
                </p>
              </div>
            </CardHeader>
            <CardContent className="p-2">
              <div className="space-y-1">
                {items.map((member) => {
                  const active = member.id === selected?.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedId(member.id)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-all",
                        active
                          ? "border-[color-mix(in_srgb,var(--tenant-primary)_25%,white)] bg-[var(--tenant-primary-soft)]/60"
                          : "border-transparent hover:border-zinc-200 hover:bg-zinc-50",
                        !member.active && "opacity-70",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-900">
                          {member.name}
                          {member.id === ownProfessionalId ? <span className="ml-1.5 text-[11px] font-normal text-zinc-500">(tú)</span> : null}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500">{member.roleLabel || professionalLabel.toUpperCase()}</p>
                      </div>
                      {member.active ? (
                        <Badge tone={statusTone(member.status)} dot>{STAFF_STATUS_LABELS[member.status]}</Badge>
                      ) : (
                        <Badge tone="neutral">Desactivado</Badge>
                      )}
                    </button>
                  );
                })}
              </div>
              {staff.isError ? <p className="px-2 py-2 text-center text-xs text-rose-600">{toApiError(staff.error).message}</p> : null}
            </CardContent>
          </Card>

          {selected ? (
            <div className="space-y-4">
              <Card className="border-zinc-200/90 shadow-none">
                <CardHeader className="gap-3 border-zinc-200/80 bg-gradient-to-r from-white to-[var(--tenant-primary-soft)]/30 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <CardTitle className="text-base font-semibold tracking-tight text-zinc-900">{selected.name}</CardTitle>
                    <p className="mt-0.5 text-xs text-zinc-500">{selected.roleLabel || professionalLabel.toUpperCase()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {selected.active ? (
                      <Badge tone={statusTone(selected.status)} dot>{STAFF_STATUS_LABELS[selected.status]}</Badge>
                    ) : (
                      <Badge tone="neutral">Desactivado</Badge>
                    )}
                    {canManage ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setEditing(selected); setFormOpen(true); }}
                        leftIcon={<Pencil className="h-3.5 w-3.5" />}
                      >
                        Editar
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-5 p-4 sm:p-5">
                  {selected.active ? (
                    <section>
                      <p className="mb-2 text-sm font-medium text-zinc-700">Estado ahora</p>
                      {canManage ? (
                        <>
                          <StaffStatusPicker
                            value={selected.status}
                            onChange={(status) => changeStatus(selected, status)}
                            pending={setStatus.isPending ? setStatus.variables?.status ?? null : null}
                            disabled={setStatus.isPending}
                          />
                          <p className="mt-2 text-xs text-zinc-500">"No disponible" lo saca de las horas libres al agendar.</p>
                        </>
                      ) : (
                        <p className="text-sm text-zinc-800">{STAFF_STATUS_LABELS[selected.status]}</p>
                      )}
                      {statusError ? (
                        <p role="alert" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{statusError}</p>
                      ) : null}
                    </section>
                  ) : null}

                  <section>
                    <p className="mb-2 text-sm font-medium text-zinc-700">Horario semanal</p>
                    {canManage && selected.active ? (
                      <SimpleScheduleEditor
                        schedule={selected.schedule}
                        resetKey={selected.id}
                        onSave={(schedule) => saveSchedule(selected, schedule)}
                        isSaving={setSchedule.isPending}
                        error={setSchedule.isError ? toApiError(setSchedule.error) : null}
                      />
                    ) : (
                      <ScheduleSummary schedule={selected.schedule} />
                    )}
                  </section>

                  {canManage ? (
                    <section className="space-y-2 border-t border-zinc-100 pt-4">
                      {selected.active ? (
                        confirmDeactivate ? (
                          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                            <p>
                              Ya no recibirá {appointmentsLabel} nuevas y su QR no funcionará hasta que lo reactives. Si tiene {appointmentsLabel} próximas, primero hay que reasignarlas o cancelarlas. Nada se borra y puedes reactivarlo cuando quieras.
                            </p>
                            <div className="flex justify-end gap-2">
                              <Button variant="ghost" size="sm" onClick={() => setConfirmDeactivate(false)} disabled={setActive.isPending}>No</Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => toggleActive(selected)}
                                isLoading={setActive.isPending}
                                className="border-rose-200 text-rose-700 hover:bg-rose-50"
                              >
                                Sí, desactivar
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button variant="ghost" size="sm" onClick={() => setConfirmDeactivate(true)} className="text-rose-700">
                            Desactivar
                          </Button>
                        )
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => toggleActive(selected)} isLoading={setActive.isPending}>
                          Reactivar
                        </Button>
                      )}
                      {activeError ? (
                        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{activeError}</p>
                      ) : null}
                    </section>
                  ) : null}

                  {canManage ? (
                    <StaffAccessSection member={selected} professionalLabel={professionalLabel} onNotice={setNotice} />
                  ) : null}
                </CardContent>
              </Card>

              {canManage ? (
                <StaffQrCard
                  member={selected}
                  professionalLabel={professionalLabel}
                  link={qrLinks[selected.id]}
                  onIssued={(memberId, link) => setQrLinks((prev) => ({ ...prev, [memberId]: link }))}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      <StaffFormModal
        open={formOpen}
        member={editing}
        professionalLabel={professionalLabel}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSaved={handleSaved}
      />
    </div>
  );
}
