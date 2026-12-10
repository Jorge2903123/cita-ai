import { useState } from "react";
import { CheckCircle2, Link2Off, RefreshCcw } from "lucide-react";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { ScheduleSummary, SimpleScheduleEditor } from "@/modules/staff/components/SimpleScheduleEditor";
import { StaffStatusPicker } from "@/modules/staff/components/StaffStatusPicker";
import { usePublicStaff, useReplacePublicStaffSchedule, useSetPublicStaffStatus } from "@/modules/staff/hooks";
import { STAFF_STATUS_LABELS } from "@/modules/staff/types";
import { toApiError } from "@/utils/errors";

/**
 * Página del QR del profesional (`/p/:token`, spec 006). Sin sesión ni menú: el token es la credencial.
 * Solo muestra y cambia su estado y su horario; nada de citas, clientes ni otros profesionales.
 */
export default function StaffQrView() {
  const { token = "" } = useParams<{ token: string }>();
  const profile = usePublicStaff(token);
  const setStatus = useSetPublicStaffStatus(token);
  const setSchedule = useReplacePublicStaffSchedule(token);
  const [saved, setSaved] = useState<string | null>(null);

  const loadError = profile.isError ? toApiError(profile.error) : null;
  const linkBroken = loadError?.status === 404 || loadError?.status === 410;

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-md space-y-4">
        {profile.isLoading ? (
          <div className="rounded-2xl border border-zinc-200 bg-white px-4 py-12 text-center text-sm text-zinc-500">Cargando…</div>
        ) : loadError ? (
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500">
              <Link2Off className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-base font-semibold text-zinc-900">
              {linkBroken ? "Este QR ya no funciona" : "No pudimos abrir tu QR"}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-500">
              {linkBroken
                ? "Puede que se haya generado uno nuevo o que tu perfil esté desactivado. Pide un QR nuevo en el negocio."
                : loadError.message}
            </p>
            {!linkBroken ? (
              <Button className="mt-5" variant="outline" leftIcon={<RefreshCcw className="h-4 w-4" />} onClick={() => void profile.refetch()}>
                Reintentar
              </Button>
            ) : null}
          </div>
        ) : profile.data ? (
          <>
            <header className="px-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{profile.data.businessName}</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{profile.data.name}</h1>
              <p className="mt-1 text-sm text-zinc-500">Avisa cómo estás y cuándo trabajas. Se guarda al momento.</p>
            </header>

            {saved ? (
              <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" /> {saved}
              </p>
            ) : null}

            <section className="rounded-2xl border border-zinc-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold text-zinc-900">¿Cómo estás ahora?</h2>
              <StaffStatusPicker
                large
                value={profile.data.status}
                onChange={(status) =>
                  setStatus.mutate(status, { onSuccess: () => setSaved(`Listo: ahora apareces como "${STAFF_STATUS_LABELS[status]}".`) })
                }
                pending={setStatus.isPending ? setStatus.variables ?? null : null}
                disabled={setStatus.isPending}
              />
              {setStatus.isError ? (
                <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {toApiError(setStatus.error).message}
                </p>
              ) : null}
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold text-zinc-900">Tu horario</h2>
              <SimpleScheduleEditor
                schedule={profile.data.schedule}
                resetKey={token}
                onSave={(schedule) =>
                  setSchedule.mutate(schedule, { onSuccess: () => setSaved("Listo: tu horario quedó guardado.") })
                }
                isSaving={setSchedule.isPending}
                error={setSchedule.isError ? toApiError(setSchedule.error) : null}
              />
            </section>

            <details className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
              <summary className="cursor-pointer font-medium text-zinc-700">Ver horario guardado</summary>
              <div className="mt-3">
                <ScheduleSummary schedule={profile.data.schedule} />
              </div>
            </details>
          </>
        ) : null}
        <p className="text-center text-[11px] text-zinc-400">Cita:AI · No compartas este enlace: quien lo tenga puede cambiar tu horario.</p>
      </div>
    </div>
  );
}
