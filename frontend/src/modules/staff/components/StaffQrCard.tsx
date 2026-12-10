import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, ExternalLink, QrCode, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { toApiError } from "@/utils/errors";
import { useIssueStaffQr } from "../hooks";
import type { StaffMember, StaffQrLink } from "../types";

export interface StaffQrCardProps {
  member: StaffMember;
  professionalLabel: string;
  /** Enlace emitido en esta visita (el backend no lo vuelve a mostrar). */
  link: StaffQrLink | undefined;
  onIssued: (memberId: string, link: StaffQrLink) => void;
}

/**
 * QR real del profesional (spec 006). El token solo llega al emitirlo: si se pierde, se genera otro y el anterior
 * deja de funcionar. Quien tiene el QR puede cambiar su estado y su horario sin contraseña.
 */
export function StaffQrCard({ member, professionalLabel, link, onIssued }: StaffQrCardProps) {
  const issue = useIssueStaffQr();
  const [image, setImage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const label = professionalLabel.toLowerCase();

  useEffect(() => {
    setConfirming(false);
    setCopied(false);
    issue.reset();
    // Solo al cambiar de profesional.
  }, [member.id]);

  useEffect(() => {
    let active = true;
    setImage(null);
    if (!link) return;
    void QRCode.toDataURL(link.url, { margin: 1, width: 220, errorCorrectionLevel: "M" }).then(
      (url) => { if (active) setImage(url); },
      () => { if (active) setImage(null); },
    );
    return () => { active = false; };
  }, [link?.url]);

  function generate() {
    issue.mutate(
      { id: member.id },
      { onSuccess: (next) => { setConfirming(false); onIssued(member.id, next); } },
    );
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Card className="border-zinc-200/90 shadow-none">
      <CardHeader className="border-zinc-200/80 bg-white px-4 py-3">
        <div>
          <CardTitle className="text-sm font-semibold text-zinc-900">QR para el {label}</CardTitle>
          <p className="mt-0.5 text-xs text-zinc-500">
            Al abrirlo, cambia su estado y su horario desde el celular, sin contraseña.
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-4 sm:p-5">
        {!member.active ? (
          <p className="text-sm text-zinc-500">Reactiva a este {label} para generar su QR.</p>
        ) : link ? (
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            <div className="flex h-[188px] w-[188px] shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white p-2">
              {image ? <img src={image} alt={`QR de ${member.name}`} className="h-full w-full" /> : <QrCode className="h-8 w-8 text-zinc-300" />}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Imprímelo o compártelo ahora: por seguridad no se vuelve a mostrar. Si se pierde, genera uno nuevo.
              </p>
              <p className="break-all rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">{link.url}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => void copy()} leftIcon={<Copy className="h-3.5 w-3.5" />}>
                  {copied ? "Copiado" : "Copiar enlace"}
                </Button>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Abrir
                </a>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-zinc-600">
            Genera el QR y entrégaselo a {member.name}. Si ya tenía uno, el anterior deja de funcionar.
          </p>
        )}

        {member.active ? (
          confirming ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
              <p className="flex-1 text-xs text-zinc-700">El QR anterior dejará de funcionar. ¿Generar uno nuevo?</p>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={issue.isPending}>No</Button>
              <Button size="sm" onClick={generate} isLoading={issue.isPending}>Sí, generar</Button>
            </div>
          ) : (
            <Button
              variant={link ? "outline" : "primary"}
              size="sm"
              onClick={() => (link ? setConfirming(true) : generate())}
              isLoading={issue.isPending}
              leftIcon={link ? <RefreshCcw className="h-3.5 w-3.5" /> : <QrCode className="h-3.5 w-3.5" />}
            >
              {link ? "Generar uno nuevo" : "Generar QR"}
            </Button>
          )
        ) : null}

        {issue.isError ? (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{toApiError(issue.error).message}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
