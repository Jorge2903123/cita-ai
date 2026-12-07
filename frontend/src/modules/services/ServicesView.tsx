import { useEffect, useMemo, useState } from "react";
import {
  Clock3,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Scissors,
  Search,
  Sparkles,
  Stethoscope,
  Tag,
  Wrench,
} from "lucide-react";
import {
  createService,
  listServices,
  toggleServiceStatus,
  updateService,
} from "@/api/services";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SkeletonLoader } from "@/components/ui/SkeletonLoader";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { formatCurrency } from "@/utils/format";
import { toUpperText } from "@/utils/forms";
import type { ServiceItem } from "./types";

function emptyService(): ServiceItem {
  return {
    id: "",
    name: "",
    category: "",
    durationMin: 30,
    priceMxn: 0,
    active: true,
    description: "",
  };
}

type ServiceFormErrors = {
  name?: string;
  category?: string;
  durationMin?: string;
  priceMxn?: string;
};

function categoryIcon(category: string) {
  const c = category.toLowerCase();
  if (/(corte|barba|cabello|uñas|estética|belleza)/.test(c)) return Scissors;
  if (/(consulta|vacuna|salud|médic|dental|mascota)/.test(c)) return Stethoscope;
  if (/(motor|freno|aceite|auto|mecán|aline|diagn)/.test(c)) return Wrench;
  return Sparkles;
}

const CATEGORY_STYLES = [
  {
    chip: "bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)] border-[color-mix(in_srgb,var(--tenant-primary)_18%,white)]",
    bar: "bg-[var(--tenant-primary)]",
  },
  {
    chip: "bg-sky-50 text-sky-700 border-sky-100",
    bar: "bg-sky-400",
  },
  {
    chip: "bg-amber-50 text-amber-700 border-amber-100",
    bar: "bg-amber-400",
  },
  {
    chip: "bg-emerald-50 text-emerald-700 border-emerald-100",
    bar: "bg-emerald-400",
  },
  {
    chip: "bg-rose-50 text-rose-700 border-rose-100",
    bar: "bg-rose-400",
  },
  {
    chip: "bg-violet-50 text-violet-700 border-violet-100",
    bar: "bg-violet-400",
  },
];

const DEFAULT_CATEGORY_STYLE = CATEGORY_STYLES[0]!;

function styleForCategory(category: string, categories: string[]) {
  const idx = Math.max(0, categories.indexOf(category));
  return CATEGORY_STYLES[idx % CATEGORY_STYLES.length] ?? DEFAULT_CATEGORY_STYLE;
}

export default function ServicesView() {
  const { tenant, tenantId } = useTenant();
  const t = useDynamicLabel();
  const effectiveTenantId = tenantId ?? "barberia-elite";

  const [items, setItems] = useState<ServiceItem[]>([]);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ServiceItem>(emptyService());
  const [errors, setErrors] = useState<ServiceFormErrors>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setLoadError(null);
    setActionError(null);
    setModalOpen(false);
    setForm(emptyService());
    setErrors({});

    void listServices(effectiveTenantId)
      .then((data) => {
        if (!active) return;
        setItems(data);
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
  }, [effectiveTenantId, reloadTick]);

  const serviceLabel = t("service", "Servicio");
  const servicesLabel = t("services", "Servicios");

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of items) {
      const c = item.category.trim();
      if (c && !seen.has(c)) {
        seen.add(c);
        list.push(c);
      }
    }
    return list;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((s) => {
      const matchesCategory =
        categoryFilter === "all" || s.category === categoryFilter;
      const matchesQuery =
        !q ||
        [s.name, s.category, s.description ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [items, query, categoryFilter]);

  const stats = useMemo(() => {
    const active = items.filter((s) => s.active).length;
    const avgPrice = items.length
      ? Math.round(
          items.reduce((sum, s) => sum + s.priceMxn, 0) / items.length,
        )
      : 0;
    return { total: items.length, active, avgPrice };
  }, [items]);

  function openCreate() {
    setForm(emptyService());
    setErrors({});
    setActionError(null);
    setModalOpen(true);
  }

  function openEdit(item: ServiceItem) {
    setForm({ ...item });
    setErrors({});
    setActionError(null);
    setModalOpen(true);
  }

  function validate(next: ServiceItem): ServiceFormErrors {
    const nextErrors: ServiceFormErrors = {};
    if (!next.name.trim()) nextErrors.name = "El nombre es obligatorio.";
    if (!next.category.trim())
      nextErrors.category = "La categoría es obligatoria.";
    if (!Number.isFinite(next.durationMin) || next.durationMin <= 0) {
      nextErrors.durationMin = "La duración debe ser mayor a 0 minutos.";
    }
    if (!Number.isFinite(next.priceMxn) || next.priceMxn <= 0) {
      nextErrors.priceMxn = "El precio debe ser mayor a $0 MXN.";
    }
    return nextErrors;
  }

  async function saveService() {
    const normalized: ServiceItem = {
      ...form,
      name: toUpperText(form.name.trim()),
      category: toUpperText(form.category.trim()),
      description: form.description ? toUpperText(form.description.trim()) : "",
      durationMin: Math.round(form.durationMin),
      priceMxn: Math.round(form.priceMxn),
    };
    const nextErrors = validate(normalized);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      if (form.id) {
        const updated = await updateService(effectiveTenantId, form.id, {
          name: normalized.name,
          category: normalized.category,
          durationMin: normalized.durationMin,
          priceMxn: normalized.priceMxn,
          active: normalized.active,
          description: normalized.description || undefined,
        });
        setItems((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p)),
        );
      } else {
        const created = await createService(effectiveTenantId, {
          name: normalized.name,
          category: normalized.category,
          durationMin: normalized.durationMin,
          priceMxn: normalized.priceMxn,
          active: normalized.active,
          description: normalized.description || undefined,
        });
        setItems((prev) => [created, ...prev]);
      }
      setModalOpen(false);
    } catch (caught) {
      setActionError(toApiError(caught).message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function toggleActive(item: ServiceItem) {
    setActionError(null);
    try {
      const updated = await toggleServiceStatus(effectiveTenantId, item.id, {
        active: !item.active,
      });
      setItems((prev) =>
        prev.map((s) => (s.id === item.id ? updated : s)),
      );
    } catch (caught) {
      setActionError(toApiError(caught).message);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
            {tenant?.name ?? "Catálogo"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
            {servicesLabel}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Catálogo de {servicesLabel.toLowerCase()} con duración, precio y
            disponibilidad por categoría.
          </p>
        </div>
        <Button
          onClick={openCreate}
          leftIcon={<Plus className="h-4 w-4" />}
          className="self-start shadow-sm"
          disabled={isLoading}
        >
          Nuevo {serviceLabel.toLowerCase()}
        </Button>
      </div>

      {actionError && !modalOpen ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-semibold underline"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <SkeletonLoader variant={viewMode === "grid" ? "cards" : "table"} />
      ) : loadError ? (
        <Card className="border-zinc-200/90 shadow-none">
          <ErrorState
            compact
            title={`No pudimos cargar ${servicesLabel.toLowerCase()}`}
            message={loadError}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <MetricCard
              label={`Total de ${servicesLabel.toLowerCase()}`}
              value={String(stats.total)}
              hint="En catálogo"
            />
            <MetricCard
              label="Activos"
              value={String(stats.active)}
              hint="Disponibles para agendar"
              accent
            />
            <MetricCard
              label="Precio promedio"
              value={formatCurrency(stats.avgPrice)}
              hint="Ticket base estimado"
            />
          </div>

          <Card className="overflow-hidden border-zinc-200/90 shadow-none transition-all hover:shadow-sm">
            <CardHeader className="gap-4 border-zinc-200/80 bg-gradient-to-r from-white to-[var(--tenant-primary-soft)]/40">
              <div>
                <CardTitle className="text-base font-semibold tracking-tight text-zinc-900">
                  Catálogo visual
                </CardTitle>
                <p className="mt-1 text-xs text-zinc-500">
                  <span className="tabular-nums font-medium text-zinc-700">
                    {filtered.length}
                  </span>{" "}
                  {filtered.length === 1 ? "resultado" : "resultados"}
                  {categoryFilter !== "all" ? (
                    <span>
                      {" "}
                      en{" "}
                      <span className="font-medium text-zinc-700">
                        {categoryFilter}
                      </span>
                    </span>
                  ) : null}
                </p>
              </div>
              <div className="flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <Input
                    placeholder={`Buscar ${serviceLabel.toLowerCase()} o categoría...`}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    leadingIcon={<Search className="h-4 w-4" />}
                    aria-label={`Buscar ${servicesLabel.toLowerCase()}`}
                  />
                </div>
                <div className="inline-flex self-start rounded-lg border border-zinc-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all",
                      viewMode === "grid"
                        ? "bg-zinc-900 text-white shadow-sm"
                        : "text-zinc-600 hover:text-zinc-900",
                    )}
                    aria-pressed={viewMode === "grid"}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" /> Tarjetas
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all",
                      viewMode === "list"
                        ? "bg-zinc-900 text-white shadow-sm"
                        : "text-zinc-600 hover:text-zinc-900",
                    )}
                    aria-pressed={viewMode === "list"}
                  >
                    <List className="h-3.5 w-3.5" /> Lista
                  </button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("all")}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                    categoryFilter === "all"
                      ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)] shadow-sm"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900",
                  )}
                >
                  Todas
                  <span
                    className={cn(
                      "tabular-nums",
                      categoryFilter === "all"
                        ? "text-[var(--tenant-primary)]/70"
                        : "text-zinc-400",
                    )}
                  >
                    {items.length}
                  </span>
                </button>
                {categories.map((cat) => {
                  const count = items.filter((i) => i.category === cat).length;
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                        active
                          ? "border-[var(--tenant-primary)] bg-[var(--tenant-primary-soft)] text-[var(--tenant-primary)] shadow-sm"
                          : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900",
                      )}
                    >
                      <span className="max-w-[180px] truncate">{cat}</span>
                      <span
                        className={cn(
                          "tabular-nums",
                          active
                            ? "text-[var(--tenant-primary)]/70"
                            : "text-zinc-400",
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/60 px-6 py-12 text-center">
                  <p className="text-sm font-medium text-zinc-700">
                    No hay {servicesLabel.toLowerCase()} para mostrar.
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Prueba con otra categoría o limpia la búsqueda.
                  </p>
                </div>
              ) : viewMode === "grid" ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((item) => {
                    const style = styleForCategory(item.category, categories);
                    const Icon = categoryIcon(item.category);
                    return (
                      <article
                        key={item.id}
                        className={cn(
                          "group relative overflow-hidden rounded-2xl border border-zinc-200/90 bg-white transition-all duration-200",
                          "hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md",
                          !item.active && "opacity-75",
                        )}
                      >
                        <div className={cn("h-1 w-full", style.bar)} />
                        <div className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-3">
                              <span
                                className={cn(
                                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                                  style.chip,
                                )}
                              >
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide",
                                    style.chip,
                                  )}
                                >
                                  {item.category}
                                </span>
                                <h3 className="mt-2 text-sm font-semibold leading-snug text-zinc-900">
                                  {item.name}
                                </h3>
                                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500">
                                  {item.description || "Sin descripción"}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-zinc-400 transition-all hover:border-zinc-200 hover:bg-zinc-50 hover:text-zinc-700"
                              aria-label={`Editar ${item.name}`}
                              title="Editar"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-4 flex items-end justify-between gap-3">
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                                Precio
                              </p>
                              <p className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums text-zinc-900">
                                {formatCurrency(item.priceMxn)}
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700">
                              <Clock3 className="h-3.5 w-3.5 text-zinc-400" />
                              <span className="tabular-nums">
                                {item.durationMin} min
                              </span>
                            </span>
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-3 border-t border-zinc-100 pt-3">
                            <button
                              type="button"
                              onClick={() => void toggleActive(item)}
                              className="inline-flex items-center gap-2 rounded-md text-left transition-opacity hover:opacity-80"
                              title={
                                item.active
                                  ? "Desactivar servicio"
                                  : "Activar servicio"
                              }
                            >
                              <Badge
                                tone={item.active ? "success" : "neutral"}
                                dot
                              >
                                {item.active ? "Activo" : "Inactivo"}
                              </Badge>
                              <span className="text-[11px] text-zinc-400">
                                {item.active ? "Visible" : "Oculto"}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-all hover:border-zinc-300 hover:bg-zinc-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-zinc-200/90">
                  <table className="w-full min-w-[760px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 bg-zinc-50/80 text-left">
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                          {serviceLabel}
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                          Categoría
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                          Duración
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                          Precio
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                          Estado
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-zinc-500">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((item) => (
                        <tr
                          key={item.id}
                          className="border-b border-zinc-100 bg-white last:border-0 transition-colors hover:bg-zinc-50/70"
                        >
                          <td className="px-4 py-3.5 align-top">
                            <p className="font-medium text-zinc-900">
                              {item.name}
                            </p>
                            {item.description ? (
                              <p className="mt-0.5 text-xs text-zinc-500">
                                {item.description}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <span className="inline-flex items-center gap-1.5 text-zinc-700">
                              <Tag className="h-3.5 w-3.5 text-zinc-400" />
                              {item.category}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <span className="inline-flex items-center gap-1.5 tabular-nums text-zinc-700">
                              <Clock3 className="h-3.5 w-3.5 text-zinc-400" />
                              {item.durationMin} min
                            </span>
                          </td>
                          <td className="px-4 py-3.5 align-top font-medium tabular-nums text-zinc-900">
                            {formatCurrency(item.priceMxn)}
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <button
                              type="button"
                              onClick={() => void toggleActive(item)}
                              className="inline-flex items-center"
                            >
                              <Badge
                                tone={item.active ? "success" : "neutral"}
                                dot
                              >
                                {item.active ? "Activo" : "Inactivo"}
                              </Badge>
                            </button>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => openEdit(item)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-all hover:border-zinc-300 hover:bg-zinc-50"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          form.id
            ? `Editar ${serviceLabel.toLowerCase()}`
            : `Nuevo ${serviceLabel.toLowerCase()}`
        }
        description="Configura el catálogo visible para la operación."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button onClick={() => void saveService()} isLoading={isSubmitting}>
              Guardar
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {actionError ? (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 sm:col-span-2"
            >
              {actionError}
            </p>
          ) : null}
          <div className="sm:col-span-2">
            <Input
              label={`Nombre del ${serviceLabel.toLowerCase()}`}
              value={form.name}
              onChange={(e) =>
                setForm((p) => ({ ...p, name: toUpperText(e.target.value) }))
              }
              error={errors.name}
              placeholder="EJ. CORTE CLÁSICO"
            />
          </div>
          <Input
            label="Categoría"
            value={form.category}
            onChange={(e) =>
              setForm((p) => ({ ...p, category: toUpperText(e.target.value) }))
            }
            error={errors.category}
            placeholder="EJ. CORTE"
          />
          <Input
            label="Duración (min)"
            type="number"
            min={1}
            step={5}
            value={String(form.durationMin)}
            onChange={(e) =>
              setForm((p) => ({ ...p, durationMin: Number(e.target.value) }))
            }
            error={errors.durationMin}
          />
          <Input
            label="Precio (MXN)"
            type="number"
            min={1}
            step={10}
            value={String(form.priceMxn)}
            onChange={(e) =>
              setForm((p) => ({ ...p, priceMxn: Number(e.target.value) }))
            }
            error={errors.priceMxn}
          />
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) =>
                setForm((p) => ({ ...p, active: e.target.checked }))
              }
              className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-300"
            />
            Activo en catálogo
          </label>
          <div className="sm:col-span-2">
            <Input
              label="Descripción (opcional)"
              value={form.description ?? ""}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  description: toUpperText(e.target.value),
                }))
              }
              placeholder="DETALLE OPERATIVO"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint: string;
  accent?: boolean;
}) {
  return (
    <Card className="group overflow-hidden border-zinc-200/90 shadow-none transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-sm">
      <div
        className={cn(
          "h-1 w-full",
          accent
            ? "bg-[var(--tenant-primary)]"
            : "bg-zinc-200 group-hover:bg-[var(--tenant-primary)]/50",
        )}
      />
      <CardContent className="py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
          {label}
        </p>
        <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-zinc-900">
          {value}
        </p>
        <p className="mt-1 text-xs text-zinc-500">{hint}</p>
      </CardContent>
    </Card>
  );
}