import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { cn } from "@/utils/cn";

export function QrCodeImage({
  value,
  size = 196,
  className,
}: {
  value: string;
  size?: number;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setSrc(null);
    void QRCode.toDataURL(value, {
      margin: 1,
      width: size,
      errorCorrectionLevel: "M",
      color: { dark: "#18181b", light: "#ffffff" },
    })
      .then((dataUrl) => {
        if (active) setSrc(dataUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => { active = false; };
  }, [value, size]);

  if (failed) {
    return (
      <div
        className={cn("flex items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 text-center text-[11px] text-zinc-500", className)}
        style={{ width: size, height: size }}
      >
        No se pudo generar el QR
      </div>
    );
  }

  if (!src) {
    return (
      <div
        className={cn("animate-pulse rounded-lg bg-zinc-100", className)}
        style={{ width: size, height: size }}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={src}
      alt="Código QR de acceso"
      width={size}
      height={size}
      className={cn("rounded-lg", className)}
    />
  );
}
