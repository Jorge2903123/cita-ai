import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Lock, RotateCcw, X } from "lucide-react";
import { pluralizeEs } from "@/api/adapters/platform";
import { toSettingsField } from "@/api/adapters/settings";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { ColorField, Section, contrastRatio } from "./components/fields";
import { useBusinessSettings, useSaveBusinessSettings } from "./hooks";
import {
  BUSINESS_MODULES,
  DEFAULT_THEME,
  LABEL_INFO,
  MAX_CHANGE_NOTICE_MIN,
  MODULE_INFO,
  type BusinessModule,
  type BusinessSettings,
  type BusinessSettingsInput,
  type LabelKey,
} from "./types";

const MEXICO_ZONES: { value: string; label: string }[] = [
  { value: "America/Mexico_City", label: "Centro (CDMX, Guadalajara, Monterrey)" },
  { value: "America/Cancun", label: "Sureste (Cancún, Quintana Roo)" },
  { value: "America/Merida", label: "Mérida (Yucatán)" },
  { value: "America/Monterrey", label: "Monterrey (Nuevo León)" },
  { value: "America/Chihuahua", label: "Chihuahua" },
  { value: "America/Ciudad_Juarez", label: "Ciudad Juárez" },
  { value: "America/Mazatlan", label: "Pacífico (Sinaloa, Nayarit, BCS)" },
  { value: "America/Hermosillo", label: "Sonora (sin horario de verano)" },
  { value: "America/Tijuana", label: "Noroeste (Tijuana, Baja California)" },
  { value: "America/Bahia_Banderas", label: "Bahía de Banderas" },
  { value: "America/Matamoros", label: "Matamoros (Tamaulipas)" },
];

const NOTICE_PRESETS: { value: number; label: string }[] = [
  { value: 0, label: "Hasta la hora de la cita" },
  { value: 30, label: "30 minutos antes" },
  { value: 60, label: "1 hora antes" },
  { value: 120, label: "2 horas antes" },
  { value: 240, label: "4 horas antes" },
  { value: 720, label: "12 horas antes" },
  { value: 1440, label: "1 día antes" },
  { value: 2880, label: "2 días antes" },
];

const LABEL_ORDER: LabelKey[] = ["customer", "subject", "professional", "appointment", "service", "payment"];

const SELECT =
  "h-10 w-full rounded-xl border bg-white px-3 text-sm text-zinc-900 shadow-sm outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)] disabled:bg-zinc-50 disabled:text-zinc-500";

function otherZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  try {
    return (intl.supportedValuesOf?.("timeZone") ?? []).filter((z) => !MEXICO_ZONES.some((m) => m.value === z));
  } catch {
    return [];
  }
}

function toDraft(settings: BusinessSettings): BusinessSettingsInput {
  return {
    name: settings.name,
    timeZone: settings.timeZone,
    changeNoticeMin: settings.changeNoticeMin,
    logoUrl: settings.logoUrl ?? "",
    theme: { ...settings.theme },
    modules: [...settings.modules],
    labels: { ...settings.labels },
  };
}

function sameDraft(a: BusinessSettingsInput, b: BusinessSettingsInput): boolean {
  return JSON.stringify({ ...a, logoUrl: a.logoUrl || "" }) === JSON.stringify({ ...b, logoUrl: b.logoUrl || "" });
}

function noticeLabel(min: number): string {
  const preset = NOTICE_PRESETS.find((p) => p.value === min);
  if (preset) return preset.label.toLowerCase();
  return min % 60 === 0 ? `${min / 60} horas antes` : `${min} minutos antes`;
}

/**
 * Configuración del negocio (`/configuracion`, spec 007). Entrada fija al final del menú, solo para admin
 * (decisión del 2026-12-09). El staff puede abrirla por la URL y solo la lee (`configuracion:read`).
 * [SUPUESTO] El nombre y el vocabulario no se pasan a mayúsculas: se muestran tal cual en todo el sistema.
 */
export default function SettingsView() {
  const { role } = useTenant();
  const canEdit = role === "admin";
  const settings = useBusinessSettings();
  const save = useSaveBusinessSettings();

  const [draft, setDraft] = useState<BusinessSettingsInput | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [logoBroken, setLogoBroken] = useState(false);

  useEffect(() => {
    if (settings.data && !draft) setDraft(toDraft(settings.data));
  }, [settings.data, draft]);

  const zones = useMemo(otherZones, []);
  const original = settings.data ? toDraft(settings.data) : null;
  const dirty = Boolean(draft && original && !sameDraft(draft, original));

  function patch(change: Partial<BusinessSettingsInput>, clear?: string) {
    setDraft((prev) => (prev ? { ...prev, ...change } : prev));
    setNotice(null);
    if (clear) setErrors((prev) => ({ ...prev, [clear]: "", form: "" }));
  }

  function toggleModule(module: BusinessModule) {
    if (!draft) return;
    const has = draft.modules.includes(module);
    patch({ modules: has ? draft.modules.filter((m) => m !== module) : [...draft.modules, module] }, "modules");
  }

  function setLabel(key: LabelKey, value: string) {
    if (!draft) return;
    patch({ labels: { ...draft.labels, [key]: value } }, `labels.${key}`);
  }

  function submit() {
    if (!draft || !settings.data) return;
    const next: Record<string, string> = {};
    if (!draft.name.trim()) next.name = "Escribe el nombre del negocio.";
    if (!Number.isInteger(draft.changeNoticeMin) || draft.changeNoticeMin < 0 || draft.changeNoticeMin > MAX_CHANGE_NOTICE_MIN) {
      next.changeNoticeMin = "Debe ser de 0 a 10080 minutos (una semana).";
    }
    const logo = draft.logoUrl?.trim();
    if (logo && !/^https?:\/\/\S+$/i.test(logo)) next.logoUrl = "Escribe una dirección que empiece con https://";
    for (const key of LABEL_ORDER) {
      const value = draft.labels[key];
      if (value !== undefined && !value.trim() && settings.data.labels[key]) next[`labels.${key}`] = "No la dejes vacía.";
    }
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    save.mutate(
      { current: settings.data, input: draft },
      {
        onSuccess: (saved) => {
          setDraft(toDraft(saved));
          setErrors({});
          setNotice({ tone: "success", text: "Configuración guardada. El menú, los colores y los nombres ya se actualizaron." });
        },
        onError: (error) => {
          const apiError = toApiError(error);
          const fields: Record<string, string> = {};
          for (const [field, message] of Object.entries(apiError.fields ?? {})) fields[toSettingsField(field)] = message;
          if (apiError.code === "MODULO_OBLIGATORIO") fields.modules = apiError.message;
          setErrors(fields);
          if (Object.keys(fields).length === 0) setNotice({ tone: "error", text: apiError.message });
        },
      },
    );
  }

  const loadError = settings.isError ? toApiError(settings.error) : null;
  const data = settings.data;
  const lowContrast = draft ? contrastRatio(draft.theme.primary, "#FFFFFF") < 4.5 : false;
  const zoneKnown = draft ? MEXICO_ZONES.some((z) => z.value === draft.timeZone) || zones.includes(draft.timeZone) : true;
  const noticePreset = draft ? NOTICE_PRESETS.some((p) => p.value === draft.changeNoticeMin) : true;

  return (
    <div className="space-y-5 pb-24">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{data?.name ?? "Negocio"}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">Configuración</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {canEdit ? "Nombre, horario, colores, palabras y módulos de tu negocio." : "Así está configurado el negocio. Solo el administrador puede cambiarlo."}
        </p>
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

      {settings.isLoading || (data && !draft) ? (
        <div className="rounded-xl border border-zinc-200 bg-white px-4 py-12 text-center text-sm text-zinc-500">Cargando configuración…</div>
      ) : loadError ? (
        <ErrorState title="No pudimos cargar la configuración" message={loadError.message} onRetry={() => void settings.refetch()} />
      ) : data && draft ? (
        <fieldset disabled={!canEdit || save.isPending} className="space-y-5">
          <Section title="Negocio" description="Lo que ven tu equipo y tus clientes en el enlace de su cita.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Nombre del negocio"
                value={draft.name}
                maxLength={255}
                onChange={(e) => patch({ name: e.target.value }, "name")}
                error={errors.name || undefined}
              />
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="mb-1.5 font-medium text-zinc-700">Giro</p>
                  <p className="flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-zinc-600">
                    <Lock className="h-3.5 w-3.5" /> {data.businessTypeLabel}
                  </p>
                </div>
                <div>
                  <p className="mb-1.5 font-medium text-zinc-700">Dirección</p>
                  <p className="flex h-10 items-center gap-1.5 truncate rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-xs text-zinc-600">
                    <Lock className="h-3.5 w-3.5 shrink-0" /> /t/{data.slug}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
              <Input
                label="Logo (dirección de la imagen, opcional)"
                type="url"
                inputMode="url"
                value={draft.logoUrl ?? ""}
                maxLength={500}
                placeholder="https://…/logo.png"
                onChange={(e) => { patch({ logoUrl: e.target.value }, "logoUrl"); setLogoBroken(false); }}
                error={errors.logoUrl || undefined}
                hint={errors.logoUrl ? undefined : "Sube tu logo a un sitio de imágenes y pega aquí su dirección. Vacío lo quita."}
              />
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 text-[10px] text-zinc-400 sm:mt-6">
                {draft.logoUrl?.trim() && !logoBroken ? (
                  <img src={draft.logoUrl.trim()} alt="Vista previa del logo" className="h-full w-full object-cover" onError={() => setLogoBroken(true)} />
                ) : logoBroken ? (
                  <span className="px-1 text-center text-rose-500">No carga</span>
                ) : (
                  <span>Sin logo</span>
                )}
              </div>
            </div>
          </Section>

          <Section title="Agenda y cambios" description="La hora del negocio decide qué es “hoy” en la agenda y en la caja.">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-zinc-700">Zona horaria</span>
                <select
                  value={draft.timeZone}
                  onChange={(e) => patch({ timeZone: e.target.value }, "timeZone")}
                  className={cn(SELECT, errors.timeZone ? "border-rose-300" : "border-zinc-200")}
                >
                  {!zoneKnown ? <option value={draft.timeZone}>{draft.timeZone}</option> : null}
                  <optgroup label="México">
                    {MEXICO_ZONES.map((z) => <option key={z.value} value={z.value}>{z.label}</option>)}
                  </optgroup>
                  {zones.length > 0 ? (
                    <optgroup label="Otras">
                      {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
                    </optgroup>
                  ) : null}
                </select>
                {errors.timeZone ? <p className="mt-1.5 text-xs text-rose-600">{errors.timeZone}</p> : null}
                {draft.timeZone !== data.timeZone ? (
                  <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
                    Las citas ya agendadas no se mueven: se verán con la hora de la zona nueva. Revisa la agenda después de guardar.
                  </p>
                ) : null}
              </label>

              <div>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-zinc-700">El cliente puede cambiar su cita</span>
                  <select
                    value={noticePreset ? String(draft.changeNoticeMin) : "custom"}
                    onChange={(e) => {
                      if (e.target.value !== "custom") patch({ changeNoticeMin: Number(e.target.value) }, "changeNoticeMin");
                    }}
                    className={cn(SELECT, errors.changeNoticeMin ? "border-rose-300" : "border-zinc-200")}
                  >
                    {NOTICE_PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                    {!noticePreset ? <option value="custom">{noticeLabel(draft.changeNoticeMin)}</option> : null}
                  </select>
                </label>
                {errors.changeNoticeMin ? <p className="mt-1.5 text-xs text-rose-600">{errors.changeNoticeMin}</p> : null}
                <p className="mt-1.5 text-xs text-zinc-500">
                  Desde su enlace, el cliente confirma, cambia o cancela hasta {noticeLabel(draft.changeNoticeMin)}. Después, tiene que llamarte.
                </p>
              </div>
            </div>
          </Section>

          <Section title="Colores" description="Se aplican al menú, los botones y la página que abre tu cliente.">
            <div className="grid gap-4 sm:grid-cols-3">
              <ColorField label="Principal" hint="Botones y menú activo." value={draft.theme.primary} onChange={(primary) => patch({ theme: { ...draft.theme, primary } }, "theme")} />
              <ColorField label="Secundario" hint="Fondos suaves." value={draft.theme.secondary} onChange={(secondary) => patch({ theme: { ...draft.theme, secondary } }, "theme")} />
              <ColorField label="Acento" hint="Detalles y enlaces." value={draft.theme.accent} onChange={(accent) => patch({ theme: { ...draft.theme, accent } }, "theme")} />
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 p-3">
              <span className="text-xs text-zinc-500">Vista previa:</span>
              <span className="rounded-lg px-3 py-1.5 text-sm font-medium text-white" style={{ backgroundColor: draft.theme.primary }}>Agendar cita</span>
              <span className="rounded-lg px-3 py-1.5 text-sm text-zinc-800" style={{ backgroundColor: draft.theme.secondary }}>Fondo</span>
              <span className="text-sm font-medium underline" style={{ color: draft.theme.accent }}>Ver detalle</span>
              {canEdit ? (
                <button
                  type="button"
                  onClick={() => patch({ theme: { ...DEFAULT_THEME } }, "theme")}
                  className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Colores neutros
                </button>
              ) : null}
            </div>
            {lowContrast ? (
              <p className="flex items-start gap-1.5 text-xs text-amber-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                El texto blanco se lee mal sobre este color principal. Prueba uno más oscuro.
              </p>
            ) : null}
            {errors.theme ? <p className="text-xs text-rose-600">{errors.theme}</p> : null}
          </Section>

          <Section title="Palabras de tu negocio" description="Cómo se llaman las cosas en todo el sistema. Escríbelas en singular: el plural se arma solo.">
            <div className="grid gap-4 sm:grid-cols-2">
              {LABEL_ORDER.filter((key) => key !== "subject" || data.labels.subject !== undefined).map((key) => {
                const value = draft.labels[key] ?? "";
                return (
                  <Input
                    key={key}
                    label={LABEL_INFO[key].title}
                    value={value}
                    maxLength={40}
                    placeholder={LABEL_INFO[key].example}
                    onChange={(e) => setLabel(key, e.target.value)}
                    error={errors[`labels.${key}`] || undefined}
                    hint={errors[`labels.${key}`] ? undefined : value.trim() ? `Plural: ${pluralizeEs(value)}` : `Ejemplos: ${LABEL_INFO[key].example}`}
                  />
                );
              })}
            </div>
          </Section>

          <Section title="Módulos" description="Qué partes del sistema usa tu negocio. Los que exige tu giro no se pueden quitar.">
            <div className="grid gap-2 sm:grid-cols-2">
              {BUSINESS_MODULES.filter((m) => MODULE_INFO[m].hasScreen || data.requiredModules.includes(m) || data.modules.includes(m)).map((module) => {
                const required = data.requiredModules.includes(module);
                const checked = draft.modules.includes(module);
                const info = MODULE_INFO[module];
                return (
                  <label
                    key={module}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border px-3 py-2.5 text-sm transition",
                      checked ? "border-[color-mix(in_srgb,var(--tenant-primary)_30%,white)] bg-[var(--tenant-primary-soft)]/40" : "border-zinc-200",
                      required ? "cursor-default" : "cursor-pointer hover:bg-zinc-50",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-zinc-300"
                      checked={checked}
                      disabled={required}
                      onChange={() => toggleModule(module)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-zinc-900">{info.label}</span>
                        {required ? <Badge tone="neutral">Lo exige tu giro</Badge> : null}
                        {!info.hasScreen ? <Badge tone="info">Pantalla en camino</Badge> : null}
                      </span>
                      <span className="mt-0.5 block text-xs text-zinc-500">{info.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {draft.modules.includes("billing") !== data.modules.includes("billing") ? (
              <p className="text-xs text-zinc-600">
                {draft.modules.includes("billing")
                  ? "La Caja volverá a aparecer en el menú."
                  : "La Caja dejará de aparecer en el menú. Los cobros registrados no se borran."}
              </p>
            ) : null}
            {errors.modules ? <p role="alert" className="text-xs text-rose-600">{errors.modules}</p> : null}
          </Section>
        </fieldset>
      ) : null}

      {canEdit && draft && data ? (
        <div
          className={cn(
            "fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur transition lg:left-72",
            dirty || save.isPending ? "translate-y-0" : "pointer-events-none translate-y-full opacity-0",
          )}
        >
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <p className="text-sm text-zinc-600">Tienes cambios sin guardar.</p>
            <div className="flex gap-2">
              <Button variant="outline" disabled={save.isPending} onClick={() => { setDraft(toDraft(data)); setErrors({}); setLogoBroken(false); }}>
                Descartar
              </Button>
              <Button onClick={submit} isLoading={save.isPending}>Guardar cambios</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
