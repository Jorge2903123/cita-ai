import { useEffect, useState } from "react";
import { Ban, CheckCircle2, Pencil, Power } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatDate } from "@/utils/format";
import { minutesToLabel } from "@/utils/forms";
import { useBusiness, useSetBusinessActive } from "../hooks";
import { GIRO_LABELS, type Business } from "../types";

export interface BusinessDetailModalProps {
  /** Fila de la lista (se muestra mientras llega el negocio al día). */
  business: Business;
  onClose: () => void;
  onEdit: (business: Business) => void;
  onStatusChanged: (message: string) => void;
}

/** Ficha pública de un negocio y suspensión/reactivación (spec 012). Sin datos internos (P1). */
export function BusinessDetailModal({ business: snapshot, onClose, onEdit, onStatusChanged }: BusinessDetailModalProps) {
  const detail = useBusiness(snapshot.slug, snapshot);
  const business = detail.data ?? snapshot;
  const setActive = useSetBusinessActive();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setConfirming(false);
    setError(null);
    setActive.reset();
    // Solo al cambiar de negocio.
  }, [snapshot.slug]);

  async function changeStatus() {
    setError(null);
    try {
      await setActive.mutateAsync({ slug: business.slug, active: !business.active });
      onStatusChanged(
        business.active
          ? `${business.name} quedó suspendido. Sus enlaces no abren y nadie puede iniciar sesión.`
          : `${business.name} volvió a estar activo. Ya puede iniciar sesión y abrir sus enlaces.`,
      );
    } catch (caught) {
      setError(toApiError(caught).message);
    }
  }

  return (
    <Modal
      open
      onClose={() => { if (!setActive.isPending) onClose(); }}
      title={business.name}
      description={`/t/${business.slug}`}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={setActive.isPending}>Cerrar</Button>
          <Button
            variant="outline"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => onEdit(business)}
            disabled={setActive.isPending}
          >
            Editar
          </Button>
          <Button
            variant={business.active ? "danger" : "secondary"}
            leftIcon={business.active ? <Ban className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
            onClick={() => { setConfirming(true); setError(null); }}
            disabled={setActive.isPending}
          >
            {business.active ? "Desactivar" : "Reactivar"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={business.active ? "success" : "neutral"} dot>
            {business.active ? "Activo" : "Suspendido"}
          </Badge>
          <Badge tone="info">{GIRO_LABELS[business.giro]}</Badge>
        </div>

        {detail.isError ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            No pudimos actualizar la ficha. Mostramos lo último que cargamos.{" "}
            <button type="button" className="underline" onClick={() => void detail.refetch()}>Reintentar</button>
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 text-xs">
          <Figure label="Dirección" value={business.slug} mono />
          <Figure label="Zona horaria" value={business.timeZone} />
          <Figure label="Anticipación para cambios" value={minutesToLabel(business.changeCutoffMin)} />
          <Figure
            label="Alta"
            value={business.createdAt ? formatDate(business.createdAt.slice(0, 10)) : "—"}
          />
        </div>

        {!business.active ? (
          <p className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600">
            Suspendido: el enlace del negocio no abre, el inicio de sesión se rechaza y los enlaces de cita
            responden que ya no está disponible. Los datos se conservan y se pueden reactivar.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
        ) : null}
      </div>

      <Modal
        open={confirming}
        onClose={() => { if (!setActive.isPending) setConfirming(false); }}
        title={business.active ? "Desactivar el negocio" : "Reactivar el negocio"}
        description={
          business.active
            ? "Dejará de estar disponible de inmediato, sin borrar ningún dato."
            : "Volverá a estar disponible para su equipo y sus clientes."
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={setActive.isPending}>Volver</Button>
            <Button
              variant={business.active ? "danger" : "secondary"}
              onClick={() => void changeStatus()}
              isLoading={setActive.isPending}
            >
              {business.active ? "Sí, desactivar" : "Sí, reactivar"}
            </Button>
          </>
        }
      >
        <ul className={cn("space-y-2 text-sm text-zinc-600")}>
          {business.active ? (
            <>
              <li className="flex items-start gap-2"><Ban className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />Su página y su inicio de sesión dejan de funcionar.</li>
              <li className="flex items-start gap-2"><Ban className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />Las sesiones abiertas se cierran en su siguiente petición.</li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />Los datos se conservan y se puede reactivar cuando quieras.</li>
            </>
          ) : (
            <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />Se vuelve a aplicar su configuración, catálogo y equipo. Las sesiones cerradas no reviven.</li>
          )}
        </ul>
        {error ? (
          <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>
        ) : null}
      </Modal>
    </Modal>
  );
}

function Figure({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={cn("mt-0.5 break-all text-zinc-800", mono && "font-mono text-[11px]")}>{value}</p>
    </div>
  );
}
