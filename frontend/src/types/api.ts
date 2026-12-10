// Tipos del contrato HTTP v1 del backend (fuente de verdad: Backend/FastApi-Cita.AI/docs/api/openapi.yaml).
// Solo los usa la capa src/api/: las vistas trabajan con los tipos internos de src/types/tenant.ts.

export type GiroV1 =
  | "barberia"
  | "salon"
  | "veterinaria"
  | "taller"
  | "consultorio"
  | "otro";

export type ModuloV1 =
  | "citas"
  | "clientes"
  | "servicios"
  | "profesionales"
  | "cobros"
  | "mascotas"
  | "vehiculos"
  | "ordenes";

export type RolV1 = "admin" | "staff";

/** `Tema`: todos los colores son opcionales (#RRGGBB). */
export interface TemaV1 {
  primario?: string;
  secundario?: string;
  acento?: string;
}

/** `GET /bootstrap/{slug}` (operationId `obtenerBootstrap`). Público, nunca trae sesión. */
export interface BootstrapV1 {
  slug: string;
  nombre: string;
  giro: GiroV1;
  zonaHoraria: string;
  logoUrl?: string | null;
  tema: TemaV1;
  modulos: ModuloV1[];
  /** Llaves: cliente, sujeto, profesional, cita, servicio, cobro (en singular). */
  etiquetas: Record<string, string>;
}

/** `POST /auth/login` (operationId `iniciarSesion`): body. */
export interface LoginSolicitudV1 {
  slug: string;
  email: string;
  password: string;
}

/** `UsuarioSesion`: lo devuelven el login y `GET /auth/me`. */
export interface UsuarioSesionV1 {
  id: number;
  nombre: string;
  correo: string;
  rol: RolV1;
  slug: string;
  profesionalId?: number | null;
}

/** `POST /auth/login`: respuesta 200. */
export interface LoginRespuestaV1 {
  accessToken: string;
  tokenType: "bearer";
  expiresIn: number;
  usuario: UsuarioSesionV1;
}

/** Lista paginada (`PaginaBase` + `data`). `perPage` máximo: 100. */
export interface PaginaV1<T> {
  data: T[];
  total: number;
  page: number;
  perPage: number;
  pages: number;
}

// ── citas (spec 004) ──

export type EstadoCitaV1 =
  | "pendiente"
  | "confirmada"
  | "en_curso"
  | "completada"
  | "cancelada"
  | "no_asistio";

export interface CitaV1 {
  id: number;
  clienteId: number;
  clienteNombre?: string;
  servicioId: number;
  servicioNombre?: string;
  profesionalId: number;
  profesionalNombre?: string;
  /** ISO 8601 con zona. */
  inicio: string;
  /** inicio + duración del servicio (lo calcula el backend). */
  fin: string;
  estado: EstadoCitaV1;
  /** Precio congelado al agendar (pesos enteros). */
  precioMxn: number;
  nota?: string | null;
  motivoCancelacion?: string | null;
}

/** `POST /citas` (operationId `crearCita`): body. */
export interface CitaEntradaV1 {
  clienteId: number;
  servicioId: number;
  profesionalId: number;
  inicio: string;
  nota?: string | null;
}

export interface WarningV1 {
  code: "FUERA_DE_HORARIO" | "DIA_NO_LABORAL" | "PROFESIONAL_NO_DISPONIBLE";
  message: string;
}

/** Respuesta de `crearCita` y `reprogramarCita`: la cita se guarda aunque haya avisos. */
export interface CitaConWarningsV1 {
  cita: CitaV1;
  warnings: WarningV1[];
}

/** `POST /citas/{id}/estado` (operationId `cambiarEstadoCita`). `motivo` es obligatorio para `cancelada`. */
export interface CambioEstadoCitaV1 {
  estado: EstadoCitaV1;
  motivo?: string | null;
}

/** `GET /citas/horarios-disponibles` (operationId `horariosDisponibles`): un inicio libre. */
export interface HorarioDisponibleV1 {
  profesionalId: number;
  profesionalNombre: string;
  inicio: string;
  fin: string;
}

// ── catálogo, equipo y clientes (lo que necesita el modal de nueva cita) ──

export interface ServicioV1 {
  id: number;
  nombre: string;
  categoria?: string | null;
  descripcion?: string | null;
  duracionMin: number;
  precioMxn: number;
  activo: boolean;
}

/**
 * Body de alta (`ServicioEntrada`) y de edición (`ServicioCambio`) de un servicio.
 * Se mandan todos los campos: categoría o descripción vacías van como `null` (se borran).
 */
export interface ServicioEntradaV1 {
  nombre: string;
  categoria: string | null;
  descripcion: string | null;
  duracionMin: number;
  precioMxn: number;
}

export type DisponibilidadV1 = "disponible" | "descanso" | "no_disponible";

/** `Horario`: `diaSemana` 0 = lunes … 6 = domingo. */
export interface HorarioV1 {
  diaSemana: number;
  inicio: string;
  fin: string;
}

export interface ProfesionalV1 {
  id: number;
  nombre: string;
  puesto?: string | null;
  usuarioId?: number | null;
  activo: boolean;
  disponibilidad: DisponibilidadV1;
  horarios: HorarioV1[];
}

/** Alta (`ProfesionalEntrada`) y edición de nombre y puesto (`ProfesionalCambio`). Puesto vacío → `null`. */
export interface ProfesionalEntradaV1 {
  nombre: string;
  puesto: string | null;
}

/** `EnlaceEmitido`: el token en claro solo llega aquí; el QR del profesional no vence (`expira = null`). */
export interface EnlaceEmitidoV1 {
  token: string;
  url: string;
  expira?: string | null;
}

/** `ProfesionalQr`: lo que ve el profesional al abrir su QR (sin citas ni clientes). */
export interface ProfesionalQrV1 {
  nombre: string;
  negocio: string;
  disponibilidad: DisponibilidadV1;
  horarios: HorarioV1[];
}

export interface ClienteV1 {
  id: number;
  nombre: string;
  /** E.164 (`+525512345678`). */
  telefono: string;
  correo?: string | null;
  notas?: string | null;
  aceptaWhatsapp: boolean;
  datos: Record<string, string>;
  activo: boolean;
}

/** `POST /clientes` (operationId `crearCliente`): body mínimo del alta rápida. */
export interface ClienteEntradaV1 {
  nombre: string;
  telefono: string;
  aceptaWhatsapp?: boolean;
}

/**
 * Body completo de `crearCliente` (`ClienteEntrada`) y de `actualizarCliente` (`ClienteCambio`, PATCH).
 * `telefono` se normaliza a E.164 en el servidor; `datos` (máx. 20 llaves) se reemplaza completo al editar.
 */
export interface ClienteEntradaV1Completa {
  nombre: string;
  telefono: string;
  correo: string | null;
  notas: string | null;
  aceptaWhatsapp: boolean;
  datos: Record<string, string>;
}

/** Cuerpo de error v1 (ADR-001): `{message, code, details?}`; en un 422, `details.campos`. */
export interface ErrorV1 {
  message: string;
  code: string;
  details?: {
    campos?: Record<string, string>;
    [key: string]: unknown;
  };
}

// ── cobros (spec 009) ──

export type EstadoCobroV1 = "pendiente" | "pagado" | "cancelado";
export type MetodoPagoV1 = "efectivo" | "tarjeta" | "transferencia";

/** `Cobro`: cuelga de una cita o de una orden de taller; no trae concepto ni cliente. */
export interface CobroV1 {
  id: number;
  citaId?: number | null;
  ordenId?: number | null;
  montoMxn: number;
  metodo: MetodoPagoV1;
  estado: EstadoCobroV1;
  motivoAnulacion?: string | null;
  pagadoEn?: string | null;
  creacion?: string;
  actualizacion?: string;
}

/** `CobroEntrada`: exactamente uno de `citaId` u `ordenId` (cita u orden de taller). */
export interface CobroEntradaV1 {
  citaId?: number;
  ordenId?: number;
  montoMxn: number;
  metodo: MetodoPagoV1;
  estado: "pendiente" | "pagado";
}

/** `Saldo` de una cita: `saldoMxn = total − pagado`; `disponibleMxn = total − pagado − pendiente`. */
export interface SaldoV1 {
  totalMxn: number;
  pagadoMxn: number;
  pendienteMxn: number;
  saldoMxn: number;
  disponibleMxn: number;
}

// ── detalle de cita (spec 004) y enlace del cliente (spec 005) ──

/** `Reprogramacion`: `inicio` con desfase; sin `profesionalId` conserva el profesional. */
export interface ReprogramacionV1 {
  inicio: string;
  profesionalId?: number | null;
  motivo?: string | null;
}

/** `EntradaHistorial`: del más antiguo al más reciente. Una reprogramación trae `datos.inicioAnterior`. */
export interface EntradaHistorialV1 {
  estadoAnterior?: string | null;
  estadoNuevo: string;
  motivo?: string | null;
  actorTipo: "usuario" | "cliente" | "profesional_qr" | "sistema";
  actorNombre?: string | null;
  datos?: Record<string, unknown> | null;
  creacion: string;
}

/** `CitaPublica`: fechas en la zona del negocio, con desfase (`2026-12-09T10:00:00-06:00`). */
export interface CitaPublicaV1 {
  negocio: string;
  servicio: string;
  profesional: string;
  inicio: string;
  fin: string;
  estado: EstadoCitaV1;
  puedeModificar: boolean;
  limiteCambios: string;
}

// ── equipo: usuarios con sesión (spec 008) ──

/** `UsuarioEquipo`. `profesionalId` es el profesional ligado (se liga desde `PATCH /profesionales/{id}`). */
export interface UsuarioEquipoV1 {
  id: number;
  nombres: string;
  apellidos: string;
  correo: string;
  rol: RolV1;
  activo: boolean;
  profesionalId?: number | null;
  creacion?: string;
}

/** `UsuarioEquipoEntrada` (alta). Contraseña de 8 a 255. */
export interface UsuarioEquipoEntradaV1 {
  nombres: string;
  apellidos: string;
  correo: string;
  password: string;
  rol: RolV1;
}

/** `UsuarioEquipoCambio`: nombre, apellidos o correo (al menos uno). */
export interface UsuarioEquipoCambioV1 {
  nombres?: string;
  apellidos?: string;
  correo?: string;
}

// ── configuración del negocio (spec 007) ──

/** `Configuracion`: la configuración efectiva, con los módulos obligatorios del giro marcados. */
export interface ConfiguracionV1 {
  slug: string;
  nombre: string;
  giro: GiroV1;
  zonaHoraria: string;
  anticipacionCambiosMin: number;
  logoUrl?: string | null;
  tema: TemaV1;
  modulos: ModuloV1[];
  modulosObligatorios: ModuloV1[];
  etiquetas: Record<string, string>;
}

/** `ConfiguracionCambio`: parcial. `tema` y `etiquetas` se fusionan; `modulos` se reemplaza; `logoUrl: null` lo quita. */
export interface ConfiguracionCambioV1 {
  nombre?: string;
  zonaHoraria?: string;
  anticipacionCambiosMin?: number;
  logoUrl?: string | null;
  tema?: TemaV1;
  modulos?: ModuloV1[];
  etiquetas?: Partial<Record<"cliente" | "sujeto" | "profesional" | "cita" | "servicio" | "cobro", string>>;
}

// ── veterinaria (spec 010) ──

/** `Mascota`: ficha con sus tutores (clientes). Nunca se borra: `activo: false` es baja lógica. */
export interface MascotaV1 {
  id: number;
  nombre: string;
  especie: string;
  raza?: string | null;
  /** `YYYY-MM-DD`. */
  fechaNacimiento?: string | null;
  /** Al menos uno, en orden de id. */
  tutorIds: number[];
  activo: boolean;
  creacion?: string;
  actualizacion?: string;
}

/** `MascotaEntrada`. */
export interface MascotaEntradaV1 {
  nombre: string;
  especie: string;
  raza?: string | null;
  fechaNacimiento?: string | null;
  tutorIds: number[];
}

/** `MascotaCambio`: parcial (al menos un campo). `raza` y `fechaNacimiento` en `null` se borran. */
export interface MascotaCambioV1 {
  nombre?: string;
  especie?: string;
  raza?: string | null;
  fechaNacimiento?: string | null;
}

/** `TutoresCambio`: la lista completa, al menos uno y sin repetir. */
export interface TutoresCambioV1 {
  tutorIds: number[];
}

/** `Visita`: `fecha` con el desfase del negocio. */
export interface VisitaV1 {
  id: number;
  citaId?: number | null;
  motivo: string;
  pesoKg?: number | null;
  fecha: string;
  autor?: string | null;
}

export interface VisitaEntradaV1 {
  citaId?: number | null;
  motivo: string;
  pesoKg?: number | null;
}

/** `Vacuna`: fechas `YYYY-MM-DD`; `proximaDosis` siempre después de `aplicadaEn`. */
export interface VacunaV1 {
  id: number;
  nombre: string;
  aplicadaEn: string;
  proximaDosis?: string | null;
  visitaId?: number | null;
  creacion?: string;
}

export interface VacunaEntradaV1 {
  nombre: string;
  aplicadaEn: string;
  proximaDosis?: string | null;
  visitaId?: number | null;
}

/** `NotaClinica`: append-only (no hay PATCH ni DELETE). Una corrección es otra nota con `corrigeNotaId`. */
export interface NotaClinicaV1 {
  id: number;
  texto: string;
  visitaId?: number | null;
  corrigeNotaId?: number | null;
  creacion: string;
  autor?: string | null;
}

export interface NotaClinicaEntradaV1 {
  texto: string;
  visitaId?: number | null;
  corrigeNotaId?: number | null;
}

// ── taller (spec 011) ──

/** `Vehiculo`: ficha del vehículo. Las placas vienen normalizadas (mayúsculas, sin espacios ni guiones). */
export interface VehiculoV1 {
  id: number;
  /** Cliente propietario. */
  clienteId: number;
  marca: string;
  modelo: string;
  anio: number;
  placas: string;
  kilometraje?: number | null;
  activo: boolean;
  creacion?: string;
  actualizacion?: string;
}

export interface VehiculoEntradaV1 {
  clienteId: number;
  marca: string;
  modelo: string;
  anio: number;
  placas: string;
  kilometraje?: number | null;
}

/** `VehiculoCambio`: parcial (al menos un campo); `kilometraje` en `null` se borra. */
export interface VehiculoCambioV1 {
  clienteId?: number;
  marca?: string;
  modelo?: string;
  anio?: number;
  placas?: string;
  kilometraje?: number | null;
}

/** `EstadoOrden`: un paso a la vez; `entregado` y `cancelado` son finales. */
export type EstadoOrdenV1 =
  | "recibido"
  | "diagnostico"
  | "cotizado"
  | "en_reparacion"
  | "listo"
  | "entregado"
  | "cancelado";

export type TipoLineaOrdenV1 = "refaccion" | "mano_de_obra";

/** `OrdenLinea`: `activo: false` la quita del total sin borrarla. */
export interface OrdenLineaV1 {
  id: number;
  tipo: TipoLineaOrdenV1;
  descripcion: string;
  cantidad: number;
  precioUnitarioMxn: number;
  activo: boolean;
}

/** `Orden`: líneas, total de las activas y saldo (`totalMxn − cobros pagados`). */
export interface OrdenV1 {
  id: number;
  vehiculoId: number;
  citaId?: number | null;
  profesionalId?: number | null;
  estado: EstadoOrdenV1;
  lineas: OrdenLineaV1[];
  totalMxn: number;
  saldoMxn: number;
  motivoCancelacion?: string | null;
  entregaConSaldoAutorizadaPor?: number | null;
  entregaConSaldoAutorizadaEn?: string | null;
  creacion?: string;
  actualizacion?: string;
}

export interface OrdenEntradaV1 {
  vehiculoId: number;
  citaId?: number | null;
  profesionalId?: number | null;
}

export interface OrdenLineaEntradaV1 {
  tipo: TipoLineaOrdenV1;
  descripcion: string;
  cantidad: number;
  precioUnitarioMxn: number;
}

/** `OrdenLineaCambio`: parcial (al menos un campo). */
export interface OrdenLineaCambioV1 {
  descripcion?: string;
  cantidad?: number;
  precioUnitarioMxn?: number;
  activo?: boolean;
}

export interface CambioEstadoOrdenV1 {
  estado: EstadoOrdenV1;
  motivo?: string | null;
  autorizarEntregaConSaldo?: boolean;
}

// ── superadmin (spec 012) ──

/** `POST /platform/auth/login` (operationId `loginPlataforma`): body. */
export interface PlataformaLoginV1 {
  usuario: string;
  password: string;
}

/** `SesionPlataforma`: el JWT de plataforma y su vencimiento. */
export interface PlataformaSesionV1 {
  accessToken: string;
  tokenType: "bearer";
  expiresIn: number;
}

/** `Negocio`: datos públicos de un negocio, sin datos internos (usuarios, clientes, citas, cobros). */
export interface NegocioV1 {
  slug: string;
  nombre: string;
  giro: GiroV1;
  zonaHoraria: string;
  anticipacionCambiosMin: number;
  activo: boolean;
  creacion?: string;
}

export interface NegocioAdminEntradaV1 {
  nombres: string;
  apellidos: string;
  correo: string;
  password: string;
}

/** `NegocioAlta`: `admin` es el primer administrador real del negocio. */
export interface NegocioAltaV1 {
  slug: string;
  nombre: string;
  giro: GiroV1;
  zonaHoraria?: string;
  anticipacionCambiosMin?: number;
  admin: NegocioAdminEntradaV1;
}

/** `NegocioCambio`: parcial (al menos un campo). El slug no se edita. */
export interface NegocioCambioV1 {
  nombre?: string;
  giro?: GiroV1;
  zonaHoraria?: string;
  anticipacionCambiosMin?: number;
}
