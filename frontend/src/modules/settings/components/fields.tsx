import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/utils/cn";

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Contraste WCAG entre dos colores #RRGGBB (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [r = 0, g = 0, bl = 0] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  if (!HEX.test(a) || !HEX.test(b)) return 21;
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-zinc-200/90 bg-white">
      <header className="border-b border-zinc-100 px-4 py-3 sm:px-5">
        <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
        {description ? <p className="mt-0.5 text-xs text-zinc-500">{description}</p> : null}
      </header>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

export interface ColorFieldProps {
  label: string;
  hint: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/** Selector de color con su código editable. Solo propaga códigos completos (#RRGGBB). */
export function ColorField({ label, hint, value, disabled, onChange }: ColorFieldProps) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const invalid = !HEX.test(text);
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-zinc-700">{label}</p>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={HEX.test(value) ? value : "#000000"}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-10 w-12 cursor-pointer rounded-lg border border-zinc-200 bg-white p-1 disabled:cursor-not-allowed"
          aria-label={`${label}: elegir color`}
        />
        <input
          type="text"
          value={text}
          disabled={disabled}
          maxLength={7}
          onChange={(e) => {
            const next = e.target.value.trim().toUpperCase();
            setText(next);
            if (HEX.test(next)) onChange(next);
          }}
          className={cn(
            "h-10 w-28 rounded-xl border bg-white px-3 font-mono text-sm uppercase text-zinc-900 outline-none focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:bg-zinc-50",
            invalid ? "border-rose-300" : "border-zinc-200",
          )}
          aria-label={`${label}: código`}
          aria-invalid={invalid}
        />
      </div>
      <p className={cn("mt-1.5 text-xs", invalid ? "text-rose-600" : "text-zinc-500")}>{invalid ? "Usa un código como #1F2937." : hint}</p>
    </div>
  );
}
