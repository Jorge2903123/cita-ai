import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Eye, PawPrint, Plus, Search, X } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Input } from "@/components/ui/Input";
import { useDynamicLabel } from "@/hooks/useDynamicLabel";
import { useTenant } from "@/hooks/useTenant";
import { cn } from "@/utils/cn";
import { toApiError } from "@/utils/errors";
import { todayInZone } from "@/utils/timezone";
import { PetDetailModal } from "./components/PetDetailModal";
import { PetFormModal } from "./components/PetFormModal";
import { usePets, useTutors } from "./hooks";
import { petAge, type Pet } from "./types";

type Notice = { tone: "success" | "error"; text: string };
type StatusFilter = "active" | "inactive" | "all";

const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-MX");

/**
 * Mascotas del negocio (giro veterinaria, spec 010): ficha, tutores y expediente (visitas, vacunas y notas).
 * `?tutor=<clienteId>` filtra por tutor (lo usa el detalle del cliente).
 */
export default function PetsView() {
  const { tenant, role } = useTenant();
  const t = useDynamicLabel();
  const [params, setParams] = useSearchParams();
  const tutorFilter = params.get("tutor");
  // Dar de baja y reactivar: `mascotas:delete|restore`, solo admin por defecto.
  const canManageStatus = role === "admin";
  const timeZone = tenant?.time_zone;

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("active");
  const [selected, setSelected] = useState<Pet | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Pet | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const pets = usePets(tutorFilter);
  const allTutorIds = useMemo(
    () => [...(pets.data ?? []).flatMap((p) => p.tutorIds), ...(tutorFilter ? [tutorFilter] : [])],
    [pets.data, tutorFilter],
  );
  const tutors = useTutors(allTutorIds);

  const petLabel = t("item", "Mascota");
  const petsLabel = t("items", "Mascotas");
  const tutorLabel = t("customer", "Tutor");
  const tutorsLabel = t("customers", "Tutores");
  const labels = {
    pet: petLabel,
    tutor: tutorLabel,
    tutors: tutorsLabel,
    appointment: t("appointment", "Consulta"),
    appointments: t("appointments", "Consultas"),
  };
  const today = todayInZone(timeZone);
  const filterTutor = tutorFilter ? tutors.byId.get(tutorFilter) : undefined;

  const counts = useMemo(() => {
    const list = pets.data ?? [];
    const active = list.filter((p) => p.active).length;
    return { active, inactive: list.length - active, all: list.length };
  }, [pets.data]);

  const rows = useMemo(() => {
    const q = fold(query.trim());
    return (pets.data ?? [])
      .filter((p) => (status === "all" ? true : status === "active" ? p.active : !p.active))
      .filter((p) => {
        if (!q) return true;
        const tutorNames = p.tutorIds.map((id) => tutors.byId.get(id)?.name ?? "").join(" ");
        return fold(`${p.name} ${p.species} ${p.breed ?? ""} ${tutorNames}`).includes(q);
      });
  }, [pets.data, status, query, tutors.byId]);

  function clearTutorFilter() {
    const next = new URLSearchParams(params);
    next.delete("tutor");
    setParams(next, { replace: true });
  }

  function handleSaved(pet: Pet, created: boolean) {
    setFormOpen(false);
    setEditing(null);
    setNotice({ tone: "success", text: created ? `${pet.name} quedó registrada. Ya puedes llevar su expediente.` : `Cambios de ${pet.name} guardados.` });
    // Al guardar se vuelve a la ficha (en el alta, para seguir con su expediente).
    setSelected(pet);
  }

  const columns: DataTableColumn<Pet>[] = [
    {
      key: "name",
      header: petLabel,
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-500">
            <PawPrint className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate font-medium text-zinc-900">
              {row.name}
              {!row.active ? <Badge tone="neutral">Dada de baja</Badge> : null}
            </p>
            <p className="truncate text-xs text-zinc-500">{row.species}{row.breed ? ` · ${row.breed}` : ""}</p>
          </div>
        </div>
      ),
    },
    {
      key: "tutors",
      header: tutorsLabel,
      render: (row) => {
        const names = row.tutorIds.map((id) => tutors.byId.get(id)?.name ?? (tutors.missing.has(id) ? "—" : "…"));
        return (
          <p className="max-w-[16rem] truncate text-zinc-700" title={names.join(", ")}>
            {names.join(", ")}
          </p>
        );
      },
    },
    {
      key: "age",
      header: "Edad",
      render: (row) => <span className="text-zinc-600">{petAge(row.birthDate, today) ?? "—"}</span>,
    },
    {
      key: "actions",
      header: "Expediente",
      align: "right",
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelected(row)}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <Eye className="h-3.5 w-3.5" /> Abrir
        </button>
      ),
    },
  ];

  const petsText = petsLabel.toLowerCase();
  const emptyMessage = pets.isLoading
    ? `Cargando ${petsText}...`
    : query.trim()
      ? `No encontramos ${petsText} con "${query.trim()}".`
      : status === "inactive"
        ? `No hay ${petsText} dadas de baja.`
        : tutorFilter
          ? `Este ${tutorLabel.toLowerCase()} aún no tiene ${petsText}. Regístrale una.`
          : `Aún no tienes ${petsText}. Registra la primera.`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{tenant?.name ?? "Expedientes"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{petsLabel}</h1>
          <p className="mt-1 text-sm text-zinc-500">Ficha, {tutorsLabel.toLowerCase()} y expediente: visitas, vacunas y notas clínicas.</p>
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }} leftIcon={<Plus className="h-4 w-4" />} className="self-start">
          Registrar {petLabel.toLowerCase()}
        </Button>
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

      {tutorFilter ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-600">
          <span>{petsLabel} de</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white py-1 pl-3 pr-1 font-medium text-zinc-900">
            {filterTutor?.name ?? (tutors.missing.has(tutorFilter) ? `${tutorLabel} no encontrado` : "…")}
            <button type="button" onClick={clearTutorFilter} className="rounded-full p-1 text-zinc-500 hover:bg-zinc-100" aria-label="Quitar filtro">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
      ) : null}

      <Card className="border-zinc-200 shadow-none">
        <CardHeader className="gap-4 border-zinc-200">
          <div>
            <CardTitle className="text-zinc-900">{status === "inactive" ? "Dadas de baja" : status === "all" ? "Todas" : "Activas"}</CardTitle>
            <p className="mt-1 text-xs text-zinc-500">
              {pets.isLoading ? "…" : `${rows.length} de ${counts[status]} ${counts[status] === 1 ? "registro" : "registros"}`}
            </p>
          </div>
          <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex-1">
              <Input
                placeholder={`Buscar por nombre, especie o ${tutorLabel.toLowerCase()}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<Search className="h-4 w-4" />}
                aria-label={`Buscar ${petsText}`}
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StatusFilter)}
              aria-label="Mostrar"
              className="h-10 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none transition focus:border-[var(--tenant-primary)] focus:ring-2 focus:ring-[var(--tenant-primary-soft)]"
            >
              <option value="active">Activas ({counts.active})</option>
              <option value="inactive">Dadas de baja ({counts.inactive})</option>
              <option value="all">Todas ({counts.all})</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {pets.isError ? (
            <ErrorState
              title={`No pudimos cargar tus ${petsText}`}
              message={toApiError(pets.error).message}
              onRetry={() => void pets.refetch()}
            />
          ) : (
            <DataTable columns={columns} data={rows} getRowId={(row) => row.id} emptyMessage={emptyMessage} />
          )}
        </CardContent>
      </Card>

      {selected ? (
        <PetDetailModal
          pet={selected}
          labels={labels}
          timeZone={timeZone}
          canManageStatus={canManageStatus}
          onClose={() => setSelected(null)}
          onEdit={(pet) => { setSelected(null); setEditing(pet); setFormOpen(true); }}
          onStatusChanged={(text) => { setSelected(null); setNotice({ tone: "success", text }); }}
        />
      ) : null}

      <PetFormModal
        open={formOpen}
        pet={editing}
        initialTutorId={tutorFilter}
        petLabel={petLabel}
        tutorLabel={tutorLabel}
        tutorsLabel={tutorsLabel}
        onClose={() => {
          // Si venía de la ficha, se regresa a ella.
          if (editing) setSelected(editing);
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={handleSaved}
      />
    </div>
  );
}
