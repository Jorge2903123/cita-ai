import { useMemo } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCustomer } from "@/api/customers";
import {
  createClinicalNote,
  createPet,
  createPetVaccine,
  createPetVisit,
  getPet,
  listClinicalNotes,
  listPetVaccines,
  listPetVisits,
  listPets,
  replacePetTutors,
  setPetActive,
  updatePet,
  type PetsContext,
} from "@/api/pets";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/hooks/useTenant";
import type { CustomerRecord } from "@/modules/customers/types";
import type { ApiError } from "@/utils/errors";
import type {
  ClinicalNote,
  ClinicalNoteInput,
  Pet,
  PetInput,
  PetUpdate,
  PetVaccine,
  PetVaccineInput,
  PetVisit,
  PetVisitInput,
} from "./types";

export function usePetsContext(): PetsContext {
  const { tenant, tenantId } = useTenant();
  const { user } = useAuth();
  const slug = tenantId ?? tenant?.tenant_id ?? "";
  const timeZone = tenant?.time_zone;
  const actorName = user?.name ?? null;
  return useMemo(() => ({ tenantId: slug, timeZone, actorName }), [slug, timeZone, actorName]);
}

const keys = {
  all: (t: string) => ["pets", t] as const,
  list: (t: string, customerId: string | null) => ["pets", t, "list", customerId ?? "all"] as const,
  detail: (t: string, id: string) => ["pets", t, "detail", id] as const,
  visits: (t: string, id: string) => ["pets", t, "visits", id] as const,
  vaccines: (t: string, id: string) => ["pets", t, "vaccines", id] as const,
  notes: (t: string, id: string) => ["pets", t, "notes", id] as const,
  // La misma llave que usa el detalle de cita: comparten caché.
  customer: (t: string, id: string) => ["customers", t, "detail", id] as const,
};

/** Todas las mascotas (o las de un tutor). Activas y dadas de baja: el filtro es de la vista. */
export function usePets(customerId: string | null = null, enabled = true) {
  const ctx = usePetsContext();
  return useQuery({
    queryKey: keys.list(ctx.tenantId, customerId),
    queryFn: () => listPets(ctx, customerId),
    enabled: enabled && Boolean(ctx.tenantId),
  });
}

/** Ficha al día; `fallback` (la fila de la lista) se muestra mientras llega. */
export function usePet(id: string | null, fallback: Pet | null) {
  const ctx = usePetsContext();
  return useQuery({
    queryKey: keys.detail(ctx.tenantId, id ?? ""),
    queryFn: () => getPet(ctx, id ?? ""),
    enabled: Boolean(ctx.tenantId && id),
    placeholderData: fallback ?? undefined,
  });
}

/**
 * Tutores por id (nombre y teléfono). La API de mascotas solo trae `tutorIds`; se piden uno a uno y quedan en caché.
 * [SUPUESTO] Con pocos tutores distintos por negocio, N peticiones pequeñas son aceptables.
 */
export function useTutors(ids: readonly string[]) {
  const ctx = usePetsContext();
  const unique = useMemo(() => [...new Set(ids)].sort(), [ids]);
  const results = useQueries({
    queries: unique.map((id) => ({
      queryKey: keys.customer(ctx.tenantId, id),
      queryFn: () => getCustomer(ctx.tenantId, id),
      enabled: Boolean(ctx.tenantId),
      staleTime: 5 * 60_000,
      retry: (count: number, error: Error) => (error as ApiError).status !== 404 && count < 2,
    })),
  });
  const byId = useMemo(() => {
    const map = new Map<string, CustomerRecord>();
    results.forEach((r) => { if (r.data) map.set(r.data.id, r.data); });
    return map;
    // `results` cambia de identidad en cada render; se recalcula con los datos.
  }, [results.map((r) => r.dataUpdatedAt).join()]);
  const missing = useMemo(
    () => new Set(unique.filter((_, i) => (results[i]?.error as ApiError | null)?.status === 404)),
    [unique, results.map((r) => r.errorUpdatedAt).join()],
  );
  return { byId, missing, isLoading: results.some((r) => r.isLoading) };
}

function useSetPet() {
  const ctx = usePetsContext();
  const queryClient = useQueryClient();
  return (pet: Pet) => {
    queryClient.setQueryData(keys.detail(ctx.tenantId, pet.id), pet);
    void queryClient.invalidateQueries({ queryKey: [...keys.all(ctx.tenantId), "list"] });
  };
}

export function useCreatePet() {
  const ctx = usePetsContext();
  const setPet = useSetPet();
  return useMutation<Pet, ApiError, PetInput>({
    mutationFn: (input) => createPet(ctx, input),
    onSuccess: setPet,
  });
}

export function useUpdatePet() {
  const ctx = usePetsContext();
  const setPet = useSetPet();
  return useMutation<Pet, ApiError, { current: Pet; input: PetUpdate }>({
    mutationFn: ({ current, input }) => updatePet(ctx, current, input),
    onSuccess: setPet,
  });
}

export function useReplacePetTutors() {
  const ctx = usePetsContext();
  const setPet = useSetPet();
  return useMutation<Pet, ApiError, { id: string; tutorIds: string[] }>({
    mutationFn: ({ id, tutorIds }) => replacePetTutors(ctx, id, tutorIds),
    onSuccess: setPet,
  });
}

export function useSetPetActive() {
  const ctx = usePetsContext();
  const setPet = useSetPet();
  return useMutation<Pet, ApiError, { id: string; active: boolean }>({
    mutationFn: ({ id, active }) => setPetActive(ctx, id, active),
    onSuccess: setPet,
  });
}

// ── expediente ──

export function usePetVisits(petId: string | null, enabled = true) {
  const ctx = usePetsContext();
  return useQuery({
    queryKey: keys.visits(ctx.tenantId, petId ?? ""),
    queryFn: () => listPetVisits(ctx, petId ?? ""),
    enabled: enabled && Boolean(ctx.tenantId && petId),
  });
}

export function usePetVaccines(petId: string | null, enabled = true) {
  const ctx = usePetsContext();
  return useQuery({
    queryKey: keys.vaccines(ctx.tenantId, petId ?? ""),
    queryFn: () => listPetVaccines(ctx, petId ?? ""),
    enabled: enabled && Boolean(ctx.tenantId && petId),
  });
}

export function useClinicalNotes(petId: string | null, enabled = true) {
  const ctx = usePetsContext();
  return useQuery({
    queryKey: keys.notes(ctx.tenantId, petId ?? ""),
    queryFn: () => listClinicalNotes(ctx, petId ?? ""),
    enabled: enabled && Boolean(ctx.tenantId && petId),
  });
}

export function useCreatePetVisit(petId: string) {
  const ctx = usePetsContext();
  const queryClient = useQueryClient();
  return useMutation<PetVisit, ApiError, PetVisitInput>({
    mutationFn: (input) => createPetVisit(ctx, petId, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.visits(ctx.tenantId, petId) }),
  });
}

export function useCreatePetVaccine(petId: string) {
  const ctx = usePetsContext();
  const queryClient = useQueryClient();
  return useMutation<PetVaccine, ApiError, PetVaccineInput>({
    mutationFn: (input) => createPetVaccine(ctx, petId, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.vaccines(ctx.tenantId, petId) }),
  });
}

export function useCreateClinicalNote(petId: string) {
  const ctx = usePetsContext();
  const queryClient = useQueryClient();
  return useMutation<ClinicalNote, ApiError, ClinicalNoteInput>({
    mutationFn: (input) => createClinicalNote(ctx, petId, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.notes(ctx.tenantId, petId) }),
  });
}
