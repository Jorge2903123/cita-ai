import { Coffee, CircleCheck, CircleSlash } from "lucide-react";
import { cn } from "@/utils/cn";
import { STAFF_STATUS_LABELS, type StaffAvailabilityStatus } from "../types";

const OPTIONS: { value: StaffAvailabilityStatus; icon: typeof CircleCheck; active: string }[] = [
  { value: "available", icon: CircleCheck, active: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  { value: "break", icon: Coffee, active: "border-amber-300 bg-amber-50 text-amber-800" },
  { value: "off", icon: CircleSlash, active: "border-zinc-400 bg-zinc-100 text-zinc-800" },
];

export interface StaffStatusPickerProps {
  value: StaffAvailabilityStatus;
  onChange: (status: StaffAvailabilityStatus) => void;
  /** Estado que se está guardando (muestra "Guardando…" en ese botón). */
  pending?: StaffAvailabilityStatus | null;
  disabled?: boolean;
  large?: boolean;
}

/** Tres botones grandes: un toque cambia el estado (se guarda al momento). */
export function StaffStatusPicker({ value, onChange, pending, disabled, large }: StaffStatusPickerProps) {
  return (
    <div role="radiogroup" aria-label="Estado actual" className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ value: option, icon: Icon, active }) => {
        const selected = value === option;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled || selected}
            onClick={() => onChange(option)}
            className={cn(
              "flex flex-col items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-all disabled:cursor-default",
              large ? "px-2 py-4 text-sm" : "px-2 py-2.5",
              selected ? active : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50",
              disabled && !selected && "opacity-60",
            )}
          >
            <Icon className={large ? "h-5 w-5" : "h-4 w-4"} />
            {pending === option ? "Guardando…" : STAFF_STATUS_LABELS[option]}
          </button>
        );
      })}
    </div>
  );
}
