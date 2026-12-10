export interface ServiceItem {
  id: string;
  name: string;
  /** Vacía si el servicio no tiene categoría. */
  category: string;
  durationMin: number;
  priceMxn: number;
  active: boolean;
  description?: string;
}

/** Datos del formulario de alta o edición. El estado activo se cambia aparte (activar / desactivar). */
export interface ServiceInput {
  name: string;
  category?: string;
  description?: string;
  durationMin: number;
  priceMxn: number;
}
