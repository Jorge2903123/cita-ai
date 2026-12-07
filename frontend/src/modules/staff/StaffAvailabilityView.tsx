import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  Copy,
  Link2,
  QrCode,
  RefreshCcw,
  UserRound,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  loadStaffAvailability,
  saveStaffAvailability,
} from "@/api/staffAvailability";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { SkeletonLoader } from "@/components/ui/SkeletonLoader";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import {
  STAFF_STATUS_LABELS,
  type StaffAvailability,
  type StaffAvailabilityStatus,
} from "./types";

const DAY_LABELS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];

function normalizeId(value: string | null): string {
  return (value ?? "").trim();
}

function statusTone(status: StaffAvailabilityStatus) {
  if (status === "available") return "success" as const;
  if (status === "break") return "warning" as const;
  return "neutral" as const;
}

function makeQrMatrix(seed: string): boolean[][] {
  const size = 21;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 1000) / 1000;
  };
  const m: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );
  const placeFinder = (r: number, c: number) => {
    for (let y = -1; y <= 7; y += 1) {
      for (let x = -1; x <= 7; x += 1) {
        const rr = r + y;
        const cc = c + x;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const outer = y === -1 || y === 7 || x === -1 || x === 7;
        const border = y === 0 || y === 6 || x === 0 || x === 6;
        const center = y >= 2 && y <= 4 && x >= 2 && x <= 4;
        const row = m[rr];
        if (!row) continue;
        row[cc] = !outer && (border || center);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);
  for (let i = 8; i < size - 8; i += 1) {
    const on = i % 2 === 0;
    const row6 = m[6];
    const rowI = m[i];
    if (row6) row6[i] = on;
    if (rowI) rowI[6] = on;
  }
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const row = m[r];
      if (!row) continue;
      const inFinder =
        (r <= 8 && c <= 8) ||
        (r <= 8 && c >= size - 8) ||
        (r >= size - 8 && c <= 8);
      if (inFinder || row[c]) continue;
      row[c] = rand() > 0.62;
    }
  }
  return m;
}

export default function StaffAvailabilityView() {
  const { tenant, tenantId, role } = useTenant();
  const t = useDynamicLabel();
  const [searchParams] = useSearchParams();
  const effectiveTenantId = tenantId ?? "barberia-elite";

  const [items, setItems] = useState<StaffAvailability[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveTick, setSaveTick] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);
  const hasUserEditedRef = useRef(false);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    setSaveError(null);
    hasUserEditedRef.current = false;

    void loadStaffAvailability(effectiveTenantId)
      .then((next) => {
        if (!active) return;
        setItems(next);
        const requested = normalizeId(searchParams.get("staff"));
        setSelectedId((prev) => {
          if (requested && next.some((n) => n.id === requested)) return requested;
          if (next.some((n) => n.id === prev)) return prev;
          return next[0]?.id ?? "";
        });
        setCopied(false);
      })
      .catch((caught) => {
        if (!active) return;
        setLoadError(toApiError(caught).message);
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [effectiveTenantId, searchParams, reloadTick]);

  useEffect(() => {
    if (isLoading || loadError || !hasUserEditedRef.current || items.length === 0) {
      return;
    }

    let active = true;
    setSaveError(null);
    void saveStaffAvailability(effectiveTenantId, items).catch((caught) => {
      if (!active) return;
      setSaveError(toApiError(caught).message);
    });

    return () => {
      active = false;
    };
  }, [effectiveTenantId, items, isLoading, loadError, saveTick]);

  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null;
  const professionalLabel = t("professional", "Profesional");

  const quickLink = useMemo(() => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://citaai.local";
    const base = `/t/${encodeURIComponent(effectiveTenantId)}/staff-availability?staff=${encodeURIComponent(selected?.id ?? "")}`;
    return `${origin}${base}`;
  }, [effectiveTenantId, selected?.id]);

  const qr = useMemo(
    () =>
      makeQrMatrix(
        `${effectiveTenantId}|${selected?.id ?? "none"}|${quickLink}`,
      ),
    [effectiveTenantId, selected?.id, quickLink],
  );

  function patchSelected(patch: Partial<StaffAvailability>) {
    if (!selected) return;
    hasUserEditedRef.current = true;
    setItems((prev) =>
      prev.map((it) => (it.id === selected.id ? { ...it, ...patch } : it)),
    );
  }

  function toggleDay(day: number) {
    if (!selected) return;
    const has = selected.activeDays.includes(day);
    const nextDays = (
      has
        ? selected.activeDays.filter((d) => d !== day)
        : [...selected.activeDays, day]
    ).sort((a, b) => a - b);
    patchSelected({ activeDays: nextDays });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(quickLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
            {tenant?.name ?? "Equipo"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
            Disponibilidad del equipo
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Registra y consulta la disponibilidad de{" "}
            {professionalLabel.toLowerCase()}s de forma simple.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 self-start rounded-lg border border-zinc-200/90 bg-white/80 px-3 py-2 text-xs text-zinc-600">
          <CheckCircle2 className="h-4 w-4 text-[var(--tenant-primary)]" />
          {role === "staff"
            ? "Vista rápida para staff"
            : "Administración de disponibilidad"}
        </div>
      </div>

      {saveError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700"
        >
          <span>No se pudo guardar el cambio: {saveError}</span>
          <button
            type="button"
            onClick={() => setSaveTick((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCcw className="h-3 w-3" />
            Reintentar guardado
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <SkeletonLoader variant="cards" />
      ) : loadError ? (
        <Card className="border-zinc-200/90 shadow-none">
          <ErrorState
            compact
            title="No pudimos cargar la disponibilidad"
            message={loadError}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
            <Card className="border-zinc-200/90 shadow-none">
              <CardHeader className="border-zinc-200/80 bg-white px-4 py-3">
                <div>
                  <CardTitle className="text-sm font-semibold text-zinc-900">
                    Equipo
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Selecciona un perfil para editar su disponibilidad.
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
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900">
                            {member.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-zinc-500">
                            {member.roleLabel}
                          </p>
                        </div>
                        <Badge tone={statusTone(member.status)} dot>
                          {STAFF_STATUS_LABELS[member.status]}
                        </Badge>
                      </button>
                    );
                  })}
                  {items.length === 0 ? (
                    <p className="px-2 py-6 text-center text-sm text-zinc-500">
                      No hay personal configurado.
                    </p>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <Card className="border-zinc-200/90 shadow-none">
                <CardHeader className="gap-3 border-zinc-200/80 bg-gradient-to-r from-white to-[var(--tenant-primary-soft)]/30 px-4 py-3 sm:px-5">
                  <div className="min-w-0">
                    <CardTitle className="text-base font-semibold tracking-tight text-zinc-900">
                      {selected ? selected.name : "Sin selección"}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {selected
                        ? `${selected.roleLabel} · Configura horario y estado`
                        : "Selecciona un perfil del equipo."}
                    </p>
                  </div>
                  {selected ? (
                    <Badge tone={statusTone(selected.status)} dot>
                      {STAFF_STATUS_LABELS[selected.status]}
                    </Badge>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-4 p-4 sm:p-5">
                  {!selected ? (
                    <p className="text-sm text-zinc-500">
                      No hay un perfil seleccionado.
                    </p>
                  ) : (
                    <>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                            Estado actual
                          </span>
                          <select
                            value={selected.status}
                            onChange={(e) =>
                              patchSelected({
                                status: e.target
                                  .value as StaffAvailabilityStatus,
                              })
                            }
                            className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
                          >
                            <option value="available">Disponible</option>
                            <option value="break">Descansando</option>
                            <option value="off">No disponible</option>
                          </select>
                        </label>
                        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2.5">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                            Resumen
                          </p>
                          <p className="mt-1 text-sm text-zinc-800">
                            <span className="font-medium">
                              {STAFF_STATUS_LABELS[selected.status]}
                            </span>
                            <span className="mx-2 text-zinc-300">·</span>
                            <span className="tabular-nums">
                              {selected.start} - {selected.end}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                            Hora de entrada
                          </span>
                          <input
                            type="time"
                            value={selected.start}
                            onChange={(e) =>
                              patchSelected({ start: e.target.value })
                            }
                            className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-medium text-zinc-700">
                            Hora de salida
                          </span>
                          <input
                            type="time"
                            value={selected.end}
                            onChange={(e) =>
                              patchSelected({ end: e.target.value })
                            }
                            className="h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
                          />
                        </label>
                      </div>

                      <div>
                        <p className="mb-2 text-sm font-medium text-zinc-700">
                          Días activos
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {DAY_LABELS.map((label, day) => {
                            const active = selected.activeDays.includes(day);
                            return (
                              <button
                                key={label}
                                type="button"
                                onClick={() => toggleDay(day)}
                                className={cn(
                                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all",
                                  active
                                    ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)]"
                                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50",
                                )}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        <p className="mt-2 text-xs text-zinc-500">
                          Estos datos se usan como referencia visual al agendar
                          citas.
                        </p>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                <Card className="border-zinc-200/90 shadow-none">
                  <CardHeader className="border-zinc-200/80 bg-white px-4 py-3">
                    <div>
                      <CardTitle className="text-sm font-semibold text-zinc-900">
                        Acceso rápido por QR (simulación)
                      </CardTitle>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Escanea o abre el enlace directo para registrar
                        disponibilidad sin fricción.
                      </p>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 p-4 sm:p-5">
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                        Enlace directo del empleado
                      </p>
                      <p className="mt-1 break-all text-xs text-zinc-700">
                        {quickLink}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void copyLink()}
                        leftIcon={<Copy className="h-3.5 w-3.5" />}
                      >
                        {copied ? "Copiado" : "Copiar enlace"}
                      </Button>
                      <a
                        href={quickLink}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        <Link2 className="h-3.5 w-3.5" /> Abrir acceso
                      </a>
                    </div>
                    <div className="rounded-lg border border-dashed border-zinc-200 bg-white px-3 py-2 text-[11px] text-zinc-500">
                      <span className="font-medium text-zinc-700">
                        Tip demo:
                      </span>{" "}
                      comparte este QR/enlace con el{" "}
                      {professionalLabel.toLowerCase()} para que actualice su
                      horario al inicio del turno.
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-zinc-200/90 shadow-none">
                  <CardContent className="flex flex-col items-center justify-center p-4 sm:p-5">
                    <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--tenant-primary)_18%,white)] bg-[var(--tenant-primary-soft)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--tenant-primary)]">
                      <QrCode className="h-3.5 w-3.5" /> QR rápido
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-white p-2 shadow-sm">
                      <div
                        className="grid gap-[2px]"
                        style={{
                          gridTemplateColumns: `repeat(${qr.length}, 6px)`,
                        }}
                      >
                        {qr.flatMap((row, r) =>
                          row.map((cell, c) => (
                            <span
                              key={`${r}-${c}`}
                              className={cn(
                                "h-[6px] w-[6px] rounded-[1px]",
                                cell ? "bg-zinc-900" : "bg-white",
                              )}
                            />
                          )),
                        )}
                      </div>
                    </div>
                    <p className="mt-3 text-center text-xs font-medium text-zinc-800">
                      {selected?.name ?? "PERSONAL"}
                    </p>
                    <p className="mt-0.5 text-center text-[11px] text-zinc-500">
                      Escaneo simulado · acceso directo
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>

          <Card className="border-zinc-200/90 shadow-none">
            <CardContent className="flex flex-col gap-2 p-4 text-xs text-zinc-600 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex items-center gap-2">
                <UserRound className="h-4 w-4 text-zinc-400" />
                <span>
                  El nombre y estado se guardan en MAYÚSCULAS/valores
                  controlados para mantener consistencia operativa.
                </span>
              </div>
              <div className="inline-flex items-center gap-2 text-zinc-500">
                <CalendarClock className="h-4 w-4" />
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3.5 w-3.5" /> Sincronización activa
                </span>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}