export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email?: string;
  lastVisit: string; // YYYY-MM-DD
  notes?: string;
  metadata: Record<string, string>;
}

export type MetadataField = { key: string; label: string };

export const METADATA_FIELDS: Record<string, MetadataField[]> = {
  "barberia-elite": [
    { key: "style", label: "Estilo habitual" },
    { key: "preferred_barber", label: "Barbero preferido" },
    { key: "allergies", label: "Alergias / notas" },
  ],
  "veterinaria-petcare": [
    { key: "pet_name", label: "Mascota" },
    { key: "species_breed", label: "Especie / raza" },
    { key: "weight_vaccines", label: "Peso / vacunas" },
  ],
  "taller-mecanico": [
    { key: "vehicle_model", label: "Vehículo" },
    { key: "plate", label: "Placas" },
    { key: "mileage", label: "Kilometraje" },
  ],
};
