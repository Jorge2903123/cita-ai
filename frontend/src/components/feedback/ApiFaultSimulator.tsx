import { useState } from "react";
import { Activity, Bug, RotateCcw, X } from "lucide-react";
import {
  getApiFaultSimulation,
  resetApiFaultSimulation,
  setApiFaultSimulation,
  type SimulatedHttpErrorCode,
} from "@/api/client";
import { APP_ENV } from "@/config/env";
import { cn } from "@/utils/cn";

const LATENCY_PRESETS = [
  { label: "0 ms", value: 0 },
  { label: "120 ms", value: 120 },
  { label: "900 ms", value: 900 },
  { label: "2.5 s", value: 2500 },
] as const;

const ERROR_OPTIONS: { label: string; value: SimulatedHttpErrorCode | null }[] = [
  { label: "200 OK (Normal)", value: null },
  { label: "400 Bad Request", value: 400 },
  { label: "401 Unauthorized", value: 401 },
  { label: "403 Forbidden", value: 403 },
  { label: "500 Server Error", value: 500 },
];

export function ApiFaultSimulator() {
  const [open, setOpen] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number>(
    () => getApiFaultSimulation().latencyMs,
  );
  const [errorStatus, setErrorStatus] =
    useState<SimulatedHttpErrorCode | null>(
      () => getApiFaultSimulation().forceErrorStatus,
    );
  const [customMessage, setCustomMessage] = useState<string>(
    () => getApiFaultSimulation().forceErrorMessage ?? "",
  );

  if (!APP_ENV.useMockApi) {
    return null;
  }

  function handleLatencyChange(nextLatency: number) {
    setLatencyMs(nextLatency);
    setApiFaultSimulation({ latencyMs: nextLatency });
  }

  function handleErrorStatusChange(nextStatus: SimulatedHttpErrorCode | null) {
    setErrorStatus(nextStatus);
    setApiFaultSimulation({
      forceErrorStatus: nextStatus,
      forceErrorMessage: customMessage.trim() || undefined,
    });
  }

  function handleMessageChange(nextMessage: string) {
    setCustomMessage(nextMessage);
    setApiFaultSimulation({
      forceErrorMessage: nextMessage.trim() || undefined,
    });
  }

  function handleReset() {
    const clean = resetApiFaultSimulation();
    setLatencyMs(clean.latencyMs);
    setErrorStatus(clean.forceErrorStatus);
    setCustomMessage("");
  }

  const hasActiveFault = errorStatus !== null || latencyMs > 300;

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {open ? (
        <div className="w-80 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
            <div className="flex items-center gap-2">
              <Bug className="h-4 w-4 text-zinc-700" />
              <span className="text-xs font-semibold uppercase tracking-wide text-zinc-800">
                Simulador QA · API Mock
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              aria-label="Cerrar simulador"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-3.5 text-xs">
            <div>
              <p className="mb-1.5 font-medium text-zinc-700">
                Latencia simulada
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {LATENCY_PRESETS.map((preset) => {
                  const active = latencyMs === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => handleLatencyChange(preset.value)}
                      className={cn(
                        "rounded-lg border px-2 py-1.5 font-medium transition",
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50",
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block">
                <span className="mb-1.5 block font-medium text-zinc-700">
                  Forzar respuesta HTTP
                </span>
                <select
                  value={errorStatus === null ? "" : String(errorStatus)}
                  onChange={(event) => {
                    const raw = event.target.value;
                    handleErrorStatusChange(
                      raw === ""
                        ? null
                        : (Number(raw) as SimulatedHttpErrorCode),
                    );
                  }}
                  className="h-9 w-full rounded-xl border border-zinc-200 bg-white px-2.5 text-xs text-zinc-800 outline-none focus:border-zinc-400"
                >
                  {ERROR_OPTIONS.map((opt) => (
                    <option
                      key={opt.label}
                      value={opt.value === null ? "" : String(opt.value)}
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {errorStatus !== null ? (
              <div>
                <label className="block">
                  <span className="mb-1 block font-medium text-zinc-700">
                    Mensaje personalizado (opcional)
                  </span>
                  <input
                    type="text"
                    value={customMessage}
                    onChange={(event) =>
                      handleMessageChange(event.target.value)
                    }
                    placeholder="Ej. Error de validación en servidor"
                    className="h-8 w-full rounded-lg border border-zinc-200 px-2.5 text-xs text-zinc-800 outline-none focus:border-zinc-400"
                  />
                </label>
              </div>
            ) : null}

            <div className="flex items-center justify-between border-t border-zinc-100 pt-2.5">
              <span className="text-[11px] text-zinc-500">
                {errorStatus
                  ? `Activo: HTTP ${errorStatus}`
                  : `Latencia: ${latencyMs} ms`}
              </span>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <RotateCcw className="h-3 w-3" />
                Restablecer
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium shadow-md transition",
            errorStatus !== null
              ? "border-rose-300 bg-rose-600 text-white hover:bg-rose-700"
              : hasActiveFault
                ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50",
          )}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>
            {errorStatus !== null
              ? `QA: HTTP ${errorStatus}`
              : `QA API (${latencyMs}ms)`}
          </span>
        </button>
      )}
    </div>
  );
}