import type { BusinessType } from "@/types/tenant";

export interface CustomerRecord {
  id: string;
  name: string;
  /** E.164 (`+525512345678`): la llave para WhatsApp y para no duplicar clientes. */
  phone: string;
  email?: string;
  notes?: string;
  /** Consentimiento para recibir mensajes por WhatsApp (AGENTS.md §11). */
  acceptsWhatsapp: boolean;
  /** Campos por giro (`datos` en la API). Al guardar se reemplazan completos. */
  metadata: Record<string, string>;
  /** Baja lógica: un cliente inactivo no aparece en búsquedas ni se le agendan citas. Nunca se borra. */
  active: boolean;
}

/** Datos que captura el formulario (alta y edición). */
export interface CustomerInput {
  name: string;
  /** E.164 ya normalizado. */
  phone: string;
  email?: string;
  notes?: string;
  acceptsWhatsapp: boolean;
  metadata: Record<string, string>;
}

export interface CustomerListParams {
  /** Busca en el nombre y en los dígitos del teléfono. */
  query: string;
  /** `true`: activos; `false`: inactivos. */
  active: boolean;
  page: number;
}

export interface CustomerPage {
  items: CustomerRecord[];
  total: number;
  page: number;
  pages: number;
}

export type MetadataField = { key: string; label: string };

/**
 * Campos extra de la ficha según el giro (se guardan en `datos`).
 * [SUPUESTO, decisión 2026-12-09] Mascota y vehículo van como texto mientras no existan sus fichas propias
 * (módulos `mascotas` y `vehiculos` del backend); habrá que migrarlos cuando se conecten.
 */
export function getMetadataFields(businessType: BusinessType | undefined, professionalLabel: string): MetadataField[] {
  switch (businessType) {
    case "barbershop":
    case "beauty_salon":
      return [
        { key: "style", label: "Estilo habitual" },
        { key: "preferred_barber", label: `${professionalLabel} preferido` },
        { key: "allergies", label: "Alergias / notas" },
      ];
    case "veterinary":
      return [
        { key: "pet_name", label: "Mascota" },
        { key: "species_breed", label: "Especie / raza" },
        { key: "weight_vaccines", label: "Peso / vacunas" },
      ];
    case "auto_repair":
      return [
        { key: "vehicle_model", label: "Vehículo" },
        { key: "plate", label: "Placas" },
        { key: "mileage", label: "Kilometraje" },
      ];
    default:
      return [{ key: "detail", label: "Detalle" }];
  }
}
