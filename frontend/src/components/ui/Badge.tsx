import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

export type BadgeTone =
  | "neutral"
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "info";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-zinc-50 text-zinc-600 ring-zinc-200",
  brand: "bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)] ring-[color-mix(in_srgb,var(--tenant-primary)_20%,white)]",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
  warning: "bg-amber-50 text-amber-700 ring-amber-200/80",
  danger: "bg-rose-50 text-rose-700 ring-rose-200/80",
  info: "bg-sky-50 text-sky-700 ring-sky-200/80",
};

const DOT_TONES: Record<BadgeTone, string> = {
  neutral: "bg-zinc-400",
  brand: "bg-[var(--tenant-primary)]",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-sky-500",
};

export interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  dot?: boolean;
}

export function Badge({
  children,
  tone = "neutral",
  className,
  dot = false,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset",
        TONES[tone],
        className,
      )}
    >
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-full", DOT_TONES[tone])} /> : null}
      {children}
    </span>
  );
}
