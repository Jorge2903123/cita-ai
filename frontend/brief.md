# Brief: el dashboard de Cita:AI

**Para quién:** el equipo de front y quien conecte este dashboard al backend FastAPI (`Backend/FastApi-Cita.AI`).
**Estado:** el dashboard funciona entero con datos simulados (mocks). El backend v1 está terminado: 13 specs y 90 operaciones `estable` en `docs/api/openapi.yaml`. Este documento explica qué intención tiene cada pantalla y qué hace falta para que hable con la API real.

> Lo inferido (no dicho de forma explícita en el código o los documentos) va marcado **[SUPUESTO]**.

---

## 1. Qué es y para quién es el dashboard

Cita:AI es un sistema de citas para micronegocios (barbería, salón, veterinaria, taller, consultorio). La idea central es que **una sola app se adapta al giro**: la misma pantalla de "Clientes" dice "Tutores" en una veterinaria y "Propietarios" en un taller.

| Actor | Cómo entra | Qué hace en el sistema |
|---|---|---|
| **Dueño / admin** | Correo y contraseña en `/login` | Usa el dashboard completo: agenda, clientes, catálogo, caja, equipo. Es una persona **sin conocimientos técnicos**, así que todo es simple, en español y pensado primero para el celular. |
| **Staff** (barbero, veterinario, mecánico) | Escanea un **QR** con un token propio, o entra con usuario si el admin le creó uno | Ve su disponibilidad y sus citas. Es una vista rápida, no administra el negocio. |
| **Cliente final** | **No tiene cuenta.** Recibe por WhatsApp un enlace `/c/:token` | Ve su cita y la confirma, cancela o reprograma. **Hecha (2026-12-09):** página pública `/c/:token`, sin login. |

El dashboard es la herramienta del **dueño** y, de forma reducida, del **staff**.

---

## 2. Cómo funciona el dashboard

### 2.1 Flujo de arranque

```
URL /t/:slug/...                      (src/utils/tenant.ts → resolveTenantId)
  └─ TenantProvider pide el bootstrap  (src/api/bootstrap.ts → GET /bootstrap/{slug})
       └─ recibe: nombre, giro, tema, módulos, etiquetas, permisos por rol
            ├─ aplica colores como variables CSS   (applyTenantTheme → --tenant-primary…)
            ├─ TenantGate: slug inexistente → "TenantNotFound"; error → reintentar
            └─ RequireAuth: sin sesión → /login?tenant=slug&redirect=…
                 └─ login → sesión en localStorage ("citaai.auth.session")
                      └─ ModuleIndexRedirect → primer módulo permitido
                           (el staff aterriza en "staff-availability")
```

Archivos clave:
- `src/App.tsx`
- `src/context/TenantContext.tsx`, `src/context/AuthContext.tsx`
- `src/router/AppRouter.tsx`, `src/router/guards.tsx`, `src/router/ModuleOutlet.tsx`

### 2.2 "Server-driven": el backend manda la forma de la app

El front **no tiene un menú fijo**. Con la respuesta del bootstrap decide:
- **qué módulos se ven** (`modules`), filtrados por rol (`role_permissions`) en `getAllowedModules`;
- **cómo se llaman las cosas** (`labels`, usado por `useDynamicLabel()`, con respaldo en `DEFAULT_LABELS`);
- **los colores y el logo** (`theme`, `logo_url`).

Si un módulo está apagado o el rol no lo tiene, `ModuleOutlet` muestra "Módulo desactivado" o "Sin permisos de acceso". Nunca muestra una pantalla rota.

### 2.3 Capa de API: mock o real

- `VITE_USE_MOCK_API=true` (valor de `.env.example`) usa `src/api/mock/*`.
- Cada recurso tiene un envoltorio en `src/api/<recurso>.ts` que hoy **siempre devuelve el mock**, aunque la variable esté en `false`. Lo marca un `TODO(Tarea 2/API real)` en `appointments.ts`, `customers.ts`, `services.ts`, `billing.ts` y `staffAvailability.ts`.
- **Solo `bootstrap.ts` y `auth.ts` tienen ya su rama HTTP.** Desde el 2026-12-09 están conectadas al contrato v1 (ver §5 y `docs/api/README.md`).
- `src/api/client.ts`: axios con `baseURL=VITE_API_URL` (por defecto `/api/v1`), `Authorization: Bearer`, y ante un 401 dispara el evento `citaai:unauthorized`, que hace logout.

### 2.4 Lo que es solo de demo

- **Tres negocios de ejemplo:** `barberia-elite`, `veterinaria-petcare` y `taller-mecanico` (`src/api/mock/bootstrap.ts`), con datos fijos al **2026-12-06**.
- **Selector "Cambiar negocio demo" y badge "Demo"** en el navbar (`layouts/partials/Navbar.tsx`).
- **Selector de rol** en el login (`?role=admin|staff|customer`) y credenciales precargadas `demo@citaai.com / demo1234`.
- **Los cambios no se guardan:** viven en memoria y se pierden al recargar. La excepción es el equipo del mock, que se guarda en `localStorage` para que la página del QR, abierta en otra pestaña, vea lo mismo.
- ~~**El QR es un dibujo.**~~ **Resuelto (2026-12-09):** el admin emite el QR real (`emitirTokenQr`) y se dibuja con la librería `qrcode`.

---

## 3. Recorrido por pantalla

Las cinco pantallas están registradas en `src/router/ModuleRegistry.tsx` y se abren en `/t/:slug/<módulo>`.

### 3.1 Citas (`appointments`), "la agenda"

- **Propósito:** ver y operar el día. Es la pantalla principal del negocio.
- **Qué muestra:**
  - vista de **lista** y de **calendario**;
  - buscador y filtros por estado (Todas, Pendientes, Confirmadas, Completadas, Canceladas);
  - cada cita con hora, cliente, servicio, profesional, estado y nota.
- **Acciones:**
  - **Nueva cita** (modal): fecha, servicio, hora de inicio, hora de fin calculada por la duración del servicio, profesional y nota.
  - Botones **Confirmar**, **Completar** y **Cancelar** en cada cita.
- **Reglas que ya simula:**
  - No deja agendar en una fecha pasada.
  - Avisa si el profesional está "no disponible" o "en descanso", si el día está fuera de sus días activos o si la hora está fuera de su horario. Solo **avisa**; no bloquea.
- **Backend que le corresponde:**

  | Acción en pantalla | `operationId` | Permiso |
  |---|---|---|
  | Listar (por rango, profesional, cliente o estado) | `listarCitas` (`GET /citas`) | `citas:read` |
  | Crear | `crearCita` (`POST /citas`) | `citas:create` |
  | Sugerir horas libres | `horariosDisponibles` (`GET /citas/horarios-disponibles`) | `citas:read` |
  | Confirmar, iniciar, completar, cancelar, no asistió | `cambiarEstadoCita` (`POST /citas/{id}/estado`) | `citas:estado` |
  | Reprogramar | `reprogramarCita` | `citas:update` |
  | Historial de cambios | `historialCita` | `citas:read` |
  | Enviar enlace al cliente | `emitirEnlaceCita` | `citas:enlace` |
  | Saldo de la cita | `saldoCita` | `cobros:read` |

- **Diferencias importantes con el backend:**
  - El backend **bloquea** el traslape con otra cita del profesional (409 `CITA_TRASLAPE`) y la fecha u hora pasada (422). **Fuera de horario, día no laboral o profesional no disponible no bloquean**: la cita se guarda (201) y llegan `warnings`. *(Corregido el 2026-12-09; antes decía que bloqueaba.)*
  - **Transiciones:** el backend no permite pasar de `pendiente` o `confirmada` directo a `completada`; primero va `en_curso`.

    | Estado | Puede pasar a |
    |---|---|
    | `pendiente` | `confirmada`, `en_curso`, `cancelada`, `no_asistio` |
    | `confirmada` | `pendiente`, `en_curso`, `cancelada`, `no_asistio` |
    | `en_curso` | `completada` |
    | `completada`, `cancelada`, `no_asistio` | ninguno (son finales) |

    El botón "Completar" del mock necesita un paso intermedio "Iniciar".
  - **Cancelar exige motivo.** `no_asistio` solo se permite a partir de la hora de inicio.
  - **El staff solo ve sus propias citas:** el backend fuerza el filtro a su profesional. Si su usuario no está ligado a un profesional, responde 409 `PROFESIONAL_NO_LIGADO`.
  - La cita se crea con **IDs** (`clienteId`, `servicioId`, `profesionalId`) e `inicio` en ISO. El `fin` y el precio los calcula el backend. El mock captura el nombre del cliente y del profesional como texto libre.

### 3.2 Clientes (`customers`), "el directorio"

- **Propósito:** tener a la mano el teléfono y el contexto de cada cliente.
- **Qué muestra:** una tabla con buscador. Al abrir un registro aparece el detalle con teléfono, correo, última visita, notas y **campos propios del giro** (`METADATA_FIELDS` en `modules/customers/types.ts`):

  | Giro | Campos |
  |---|---|
  | Barbería | estilo habitual, barbero preferido, alergias |
  | Veterinaria | mascota, especie y raza, peso y vacunas |
  | Taller | vehículo, placas, kilometraje |

- **Acciones:** registrar y editar.
- **Backend:**

  | Acción | `operationId` | Permiso |
  |---|---|---|
  | Listar | `listarClientes` | `clientes:read` |
  | Crear | `crearCliente` | `clientes:create` |
  | Ver | `obtenerCliente` | `clientes:read` |
  | Editar | `actualizarCliente` | `clientes:update` |
  | Desactivar / activar | `desactivarCliente` / `activarCliente` | `clientes:delete` / `clientes:restore` |

- **Diferencias:**
  - El teléfono va en **formato E.164** (`+525512345678`).
  - Existe `aceptaWhatsapp`, que el mock no tiene.
  - Los campos libres van en `datos` (un objeto de textos).
  - **`lastVisit` no existe en el backend.** Se quitó de la ficha el 2026-12-09.
  - **En veterinaria y taller la mascota y el vehículo no son "metadata":** son entidades propias con su CRUD (ver §6). Los campos "Mascota" y "Vehículo" del mock son un atajo de demo.
  - En veterinaria, el detalle del cliente muestra además sus mascotas reales (`listarMascotas?clienteId=`) con un enlace a la pantalla "Mascotas" filtrada por ese tutor (2026-12-09).

### 3.2b Mascotas (`pets`), "el expediente" (veterinaria)

- **Propósito:** la ficha de cada mascota con sus tutores y su expediente clínico, para atender sin buscar en papeles.
- **Qué muestra:** una tabla (nombre, especie y raza, tutores, edad) con buscador y filtro "Activas / Dadas de baja / Todas". Al abrir una mascota, un modal con cuatro pestañas:
  - **Ficha:** datos, edad calculada y tutores (nombre y teléfono), con "Cambiar tutores";
  - **Visitas:** motivo, peso, quién la registró y si está ligada a una cita;
  - **Vacunas:** aplicación y próxima dosis, con "Vencida", "Próxima" (30 días o menos) o "Al día";
  - **Notas:** notas clínicas con autor. **Solo se agregan**: "Corregir" crea una nota nueva que apunta a la original, y las dos quedan a la vista.
- **Acciones:** registrar y editar la ficha, cambiar tutores, registrar visitas, vacunas y notas (admin y staff); dar de baja y reactivar (solo admin). Una mascota dada de baja se consulta, pero no se le agrega nada.
- **Backend:**

  | Acción | `operationId` | Permiso |
  |---|---|---|
  | Listar (todas o por tutor) | `listarMascotas` | `mascotas:read` |
  | Ver | `obtenerMascota` | `mascotas:read` |
  | Crear | `crearMascota` | `mascotas:create` |
  | Editar | `actualizarMascota` | `mascotas:update` |
  | Cambiar tutores | `reemplazarTutores` | `mascotas:update` |
  | Dar de baja / reactivar | `desactivarMascota` / `activarMascota` | `mascotas:delete` / `mascotas:restore` |
  | Visitas | `listarVisitas` / `registrarVisita` | `expediente:read` / `expediente:create` |
  | Vacunas | `listarVacunas` / `registrarVacuna` | `expediente:read` / `expediente:create` |
  | Notas clínicas | `listarNotasClinicas` / `agregarNotaClinica` | `expediente:read` / `expediente:create` |

- **Diferencias y supuestos:**
  - La API de mascotas solo trae `tutorIds`; los nombres se leen con `obtenerCliente` (uno por tutor, en caché).
  - **[SUPUESTO]** Al registrar una visita se ofrecen las citas de sus tutores de los últimos 14 días; una cita solo puede tener una visita (409 `VISITA_DUPLICADA`).
  - **[SUPUESTO]** Las notas clínicas se guardan tal como se escriben (no se pasan a mayúsculas).

### 3.3 Servicios (`services`), "el catálogo"

- **Propósito:** definir qué vende el negocio, cuánto dura y cuánto cuesta. La duración alimenta la agenda.
- **Qué muestra:**
  - tarjetas o lista agrupadas por **categoría**, con buscador;
  - métricas: total, activos y precio promedio.
- **Acciones:** crear, editar y **activar o desactivar** (no se borra).
- **Backend:**

  | Acción | `operationId` | Permiso |
  |---|---|---|
  | Listar | `listarServicios` | `servicios:read` |
  | Crear | `crearServicio` | `servicios:create` |
  | Ver | `obtenerServicio` | `servicios:read` |
  | Editar | `actualizarServicio` | `servicios:update` |
  | Desactivar / activar | `desactivarServicio` / `activarServicio` | `servicios:delete` / `servicios:restore` |

  Los campos casi coinciden: `nombre`, `categoria`, `descripcion`, `duracionMin`, `precioMxn` (pesos enteros) y `activo`.
- En el taller demo este módulo está apagado. En el backend, `servicios` es **obligatorio** para todos los giros: el taller también lo tendrá.

### 3.4 Caja (`billing`), "cobros del día"

- **Propósito:** registrar lo que se cobró y lo que falta por cobrar. **Solo se registra; no procesa pagos** (no hay pasarela).
- **Qué muestra:**
  - tres métricas: cobrado hoy, pendiente por cobrar (todo) y ticket promedio de hoy;
  - el historial con filtro por estado y "Cargar más".
- **Acciones (solo admin):** **Registrar cobro**, **Marcar pagado** y **Anular** (con motivo). El staff no tiene permisos `cobros:*`: no la ve en su menú.
- **Backend:**

  | Acción | `operationId` | Permiso |
  |---|---|---|
  | Listar | `listarCobros` | `cobros:read` |
  | Registrar | `registrarCobro` | `cobros:create` |
  | Ver | `obtenerCobro` | `cobros:read` |
  | Marcar pagado | `marcarCobroPagado` | `cobros:pagar` |
  | Anular | `anularCobro` | `cobros:anular` |

- **Diferencias de fondo:**
  - En el backend **un cobro pertenece a una cita (`citaId`) o a una orden de taller (`ordenId`)**. No tiene `concepto` ni `clienteNombre`: esos datos salen de la cita o la orden. **Resuelto (2026-12-09):** el modal ahora pide elegir la cita del día, y el historial lee la cita de cada cobro para mostrar servicio y cliente.
  - **Anular exige motivo siempre**, y el cobro sigue existiendo (nada se borra). **Hecho:** "Cancelar" pasó a "Anular" con motivo, también para cobros ya pagados.
  - Las métricas del día no tienen endpoint propio. **[SUPUESTO]** Se calculan en el front a partir de `listarCobros` (ver `docs/api/README.md`).
  - Un cobro **pendiente** bloquea cancelar la orden de taller asociada (decisión de la spec 011).

### 3.5 Disponibilidad (`staff-availability`), "el equipo"

- **Propósito:** que cada profesional diga si está disponible, en descanso o fuera, y su horario. La agenda usa esa información. Es la pantalla de llegada del staff.
- **Qué muestra:**
  - la lista del equipo con su estado;
  - el detalle de la persona seleccionada: estado actual, hora de entrada y salida, días activos (DOM a SÁB);
  - un **enlace rápido** y un **QR** para que la persona abra su vista desde el celular.
- **Acciones:** cambiar estado, horario y días (se guarda solo), y copiar el enlace.
- **Backend:**

  | Acción | `operationId` | Permiso |
  |---|---|---|
  | Listar equipo | `listarProfesionales` | `profesionales:read` |
  | Ver | `obtenerProfesional` | `profesionales:read` |
  | Editar (incluye `disponibilidad`) | `actualizarProfesional` | `profesionales:update` |
  | Reemplazar horarios | `reemplazarHorarios` | `profesionales:update` |
  | Generar QR real | `emitirTokenQr` | `profesionales:qr` |
  | **Vista del QR (sin sesión)** | `verProfesionalQr`, `actualizarDisponibilidadQr`, `actualizarHorariosQr` (`/public/profesionales/{token}`) | ninguno: el token es la llave |

- **Diferencias:**
  - ~~El enlace del mock requiere sesión.~~ **Resuelto (2026-12-09):** el QR lleva un token opaco y abre la página pública `/p/:token`, fuera del dashboard y sin login.
  - ~~Horario por día vs horario único.~~ **Resuelto (2026-12-09):** la pantalla edita un horario simple y lo convierte en franjas por día (`src/api/adapters/staff.ts`); avisa si el guardado es más complejo.
  - **Días de la semana:** en el front `0 = domingo`; en el backend `0 = lunes … 6 = domingo` (`toWeekday` / `toDiaSemana`).
  - Alta, edición y baja de profesionales (`crearProfesional`, `desactivarProfesional`, `activarProfesional`) también viven en esta pantalla, solo para admin.

---

## 4. Vocabulario por giro

Las etiquetas del mock no siempre son las mismas que define el backend (`App/core/giros.py`, `docs/GLOSARIO.md`). **Manda el backend:** al conectar, el texto saldrá de `etiquetas` y el admin puede cambiarlo (spec 007).

| Giro | Llave | Mock (front) | Backend |
|---|---|---|---|
| Veterinaria | cliente | Tutor *(era "Paciente"; se igualó al backend el 2026-12-09 por la pantalla de mascotas)* | Tutor |
| Veterinaria | sujeto / item | Mascota | Mascota |
| Veterinaria | cita | Consulta | Consulta |
| Veterinaria | servicio | Tratamiento | Servicio |
| Taller | cliente | Cliente | **Propietario** |
| Taller | sujeto / item | Vehículo | Vehículo |
| Taller | cita | Reserva | **Ingreso** |
| Barbería | cobro / billing | Caja | Cobro |
| Todos | profesional | Barbero / Veterinario / Mecánico | igual |

Diferencias de nombre de llave:
- el front usa `customer`, `item`, `appointment`, `billing` y también plurales (`customers`, `appointments`);
- el backend usa `cliente`, `sujeto`, `cita`, `servicio`, `profesional` y `cobro`, **sin plurales**. **[SUPUESTO]** El plural se arma en el front.

---

## 5. Mapa front ↔ backend

### 5.1 Bootstrap (`GET /bootstrap/{slug}`, `obtenerBootstrap`)

| Front espera (`TenantConfig`) | Backend envía (`Bootstrap`) |
|---|---|
| `tenant_id`, `slug` | `slug` |
| `name` | `nombre` |
| `business_type`: `barbershop`, `veterinary`, `auto_repair`, `clinic`, `beauty_salon`, `other` | `giro`: `barberia`, `veterinaria`, `taller`, `consultorio`, `salon`, `otro` |
| `logo_url` | `logoUrl` |
| `theme.primary`, `theme.secondary`, `theme.accent` | `tema.primario`, `tema.secundario`, `tema.acento` |
| `modules`: `appointments`, `customers`, `pets`, `services`, `billing`, `staff-availability` | `modulos`: `citas`, `clientes`, `servicios`, `cobros`, `profesionales`, `mascotas`, `vehiculos`, `ordenes` |
| `labels` | `etiquetas` |
| `role_permissions` | **No existe.** Los permisos se aplican en el backend en cada operación (`x-permiso`). |
| (nada) | `zonaHoraria`: "ahora" y las franjas de la agenda se calculan en la zona del negocio, no en la del navegador |
| `session` dentro del bootstrap | **No.** El bootstrap es público y nunca trae sesión. |

`normalizeBootstrap` (`src/api/bootstrap.ts`) tiene que traducir de la columna derecha a la izquierda, o hay que cambiar los tipos.

### 5.2 Login (`POST /auth/login`, `iniciarSesion`)

- **Petición:** `{slug, email, password}`. El **slug va en el body**: el backend no lee el negocio de headers. Conectado el 2026-12-09.
- **Respuesta:** `{accessToken, tokenType, expiresIn, usuario: {id, nombre, correo, rol, slug, profesionalId}}`. El front espera `{access_token, user: {id, name, email, role, tenant_id}}`.
- **Sesión única:** un login nuevo invalida el token anterior.
- **Endpoints relacionados:**
  - `obtenerSesion` (`GET /auth/me`) sirve para validar la sesión guardada al recargar;
  - `cerrarSesion` (`POST /auth/logout`) se debe llamar en "Salir" (hoy solo borra `localStorage`).
- **Errores:** cualquier fallo responde el mismo 401 con el mismo mensaje. Demasiados intentos dan 429.

### 5.3 Roles

| Front | Backend |
|---|---|
| `admin` | `admin` |
| `staff` | `staff` |
| `customer` (es el rol por defecto sin sesión) | **No existe.** El cliente no tiene cuenta: entra por enlace público. |

### 5.4 Estados y enums

| Concepto | Front (mock) | Backend |
|---|---|---|
| Cita | `pending`, `confirmed`, `completed`, `cancelled` | `pendiente`, `confirmada`, **`en_curso`**, `completada`, `cancelada`, **`no_asistio`** |
| Cobro: estado | `paid`, `pending`, `cancelled` | `pagado`, `pendiente`, `cancelado` |
| Cobro: método | `cash`, `card`, `transfer` | `efectivo`, `tarjeta`, `transferencia` |
| Disponibilidad | `available`, `break`, `off` | `disponible`, `descanso`, `no_disponible` |
| Orden de taller (`AGENTS.md`) | `received`, `diagnosis`, `quoted`, `in_repair`, `ready`, `delivered` | `recibido`, `diagnostico`, `cotizado`, `en_reparacion`, `listo`, `entregado` (+ `cancelado`) |

### 5.5 Campos de cita

| Front (`Appointment`) | Backend (`Cita`) |
|---|---|
| `id` (string) | `id` (entero) |
| `date` + `start` | `inicio` (ISO con zona) |
| `end` | `fin` (lo calcula el backend) |
| `customerName` | `clienteId` + `clienteNombre` |
| `serviceName` | `servicioId` + `servicioNombre` |
| `professionalName` | `profesionalId` + `profesionalNombre` |
| `status` | `estado` |
| `note` | `nota` |
| (nada) | `precioMxn` (congelado al agendar), `motivoCancelacion` |

### 5.6 Formato general de la API v1

- **JSON en camelCase** y nombres en español.
- **Listas paginadas:** `{data: [...], total, page, perPage, pages}`. Los envoltorios del front hoy esperan un arreglo plano.
- **Errores:** `{message, code, details?}`. En un 422, `details.campos` trae el mensaje por campo, listo para mostrar bajo cada input. `utils/errors.ts` ya lee `message`; falta leer `code` y `details.campos`.
- **Avisos no bloqueantes:** llegan en `warnings[]` dentro de una respuesta 2xx.
- **Los bodies rechazan campos desconocidos (422):** hay que mandar solo lo que pide el contrato.

---

## 6. Lo que el backend ya tiene y el dashboard aún no

| Funcionalidad | Endpoints | Pantalla que falta |
|---|---|---|
| ~~**Página pública del cliente**~~ | `verCitaPublica`, `confirmarCitaPublica`, `cancelarCitaPublica`, `horariosDisponiblesPublico`, `reprogramarCitaPublica` (`/public/citas/{token}`) | **Hecha (2026-12-09):** página `/c/:token` (el backend arma la URL así, no `/t/:slug/confirm/:token`). |
| ~~**Vista del staff por QR**~~ | `verProfesionalQr`, `actualizarDisponibilidadQr`, `actualizarHorariosQr` | **Hecha (2026-12-09):** página `/p/:token`. |
| ~~**Veterinaria: mascotas y expediente**~~ | `listarMascotas`, `obtenerMascota`, `crearMascota`, `actualizarMascota`, `reemplazarTutores`, `desactivarMascota`, `activarMascota`, `listarVisitas`, `registrarVisita`, `listarVacunas`, `registrarVacuna`, `listarNotasClinicas`, `agregarNotaClinica` | **Hecha (2026-12-09):** módulo "Mascotas" en el menú (ver §3.2b). Las notas son solo de agregar. |
| ~~**Taller: vehículos y órdenes**~~ | `listarVehiculos`, `crearVehiculo`, `listarOrdenes`, `crearOrden`, `cambiarEstadoOrden`, `agregarLineaOrden`, `actualizarLineaOrden`, `saldoOrden` | **Hecha (2026-12-09):** módulos "Vehículos" y "Órdenes de trabajo". Refacciones, mano de obra, anticipo y saldo. Entregar con saldo pendiente requiere el permiso `ordenes:entregar_con_saldo`. |
| ~~**Usuarios del negocio**~~ | `listarUsuarios`, `crearUsuario`, `actualizarUsuario`, `cambiarRolUsuario`, `fijarPasswordUsuario`, `desactivarUsuario`, `activarUsuario` | **Hecho (2026-12-09):** pestaña "Accesos" en Disponibilidad (solo admin) y "Acceso al sistema" en la ficha de cada profesional. |
| ~~**Alta de profesionales**~~ | `crearProfesional`, `desactivarProfesional` | **Hecha (2026-12-09)** en Disponibilidad, con ligar usuario (`usuarioId`). |
| ~~**Configuración del negocio**~~ | `obtenerConfiguracion`, `actualizarConfiguracion` | **Hecha (2026-12-09):** `/t/:slug/configuracion`, entrada fija al final del menú lateral (solo admin; el staff la puede leer por la URL). Nombre, logo (URL), zona horaria, anticipación de cambios del cliente, colores, vocabulario y módulos (los obligatorios del giro, bloqueados). |
| ~~**Detalle de cita**~~ | `reprogramarCita`, `historialCita`, `emitirEnlaceCita`, `saldoCita` | **Hecho (2026-12-09):** botón "Detalle" en la agenda, con reprogramar, enlace al cliente, pagos de la cita (admin: saldo, cobros, registrar, marcar pagado y anular) e historial. |
| ~~**Superadmin (plataforma)**~~ | `/platform/*` (`loginPlataforma`, `listarNegocios`, `crearNegocio`, …) | **Hecha (2026-12-09):** consola en `/platform` (login en `/platform/login`), con sesión propia separada del dashboard. Alta con su primer admin, edición, suspensión y reactivación. No ve datos internos de los negocios. |

---

## 7. Riesgos de integración ya detectados

1. ~~**Headers de tenant y CORS.**~~ **Resuelto (2026-12-09):** `src/api/client.ts` ya no manda `X-Tenant-Id` ni `X-Tenant-Slug`. El backend no los usa (el negocio sale del token, regla P1) y su CORS solo permite `Authorization` y `Content-Type`.
2. ~~**Proxy de Vite al puerto 3000.**~~ **Resuelto (2026-12-09):** el proxy apunta a `VITE_API_PROXY_TARGET`, por defecto `http://localhost:8000`.
3. **Mayúsculas.** Los formularios pasan los textos clave a MAYÚSCULAS (`toUpperText`). Es una regla de `AGENTS.md` §11 y se mantiene al guardar en la API. *(Corregido el 2026-12-09: antes se suponía estilo de demo.)*
4. ~~**Avisos que pasan a ser errores.**~~ **Resuelto (2026-12-09):** solo el traslape es error (409). Fuera de horario la API guarda la cita y devuelve `warnings`, que la agenda muestra tras guardar.
5. ~~**Cobro "suelto".**~~ **Resuelto (2026-12-09):** cada cobro se registra eligiendo una cita; ya no hay concepto ni cliente escritos a mano.
6. ~~**`staff-availability` con sesión vs QR público.**~~ **Resuelto (2026-12-09):** el staff con sesión solo consulta (tiene `profesionales:read`); cambia su estado y su horario con su QR en `/p/:token`.
7. **Fechas y zona horaria.** Resuelto en la agenda y en la caja (2026-12-09): `src/utils/timezone.ts` calcula "hoy" y convierte horas en la `zonaHoraria` del bootstrap. La página pública de la cita no tiene bootstrap: muestra las horas tal como llegan de la API (ya en la zona del negocio) y usa el "hoy" del navegador solo para el mínimo del calendario. [SUPUESTO] El cliente está en la misma zona que el negocio; si no, la API igual rechaza una hora pasada.
8. **Comentario de `VITE_DEMO`.** El `.env` de `cita-ai/` menciona `python scripts/sembrar_demo.py` del backend; ese script **no existe** hoy en el repo del backend.

---

## 8. Siguientes pasos sugeridos (orden MVP)

1. **Base: hecho (2026-12-09).**
   - Bootstrap y login traducidos (§5.1 y §5.2) en `src/api/adapters/platform.ts`.
   - Sin headers `X-Tenant-*`; proxy al puerto 8000.
   - Sesión validada con `/auth/me` al recargar; `/auth/logout` al salir.
   - Una sesión de otro negocio no abre el dashboard.
   - El detalle está en `docs/api/README.md`.
2. **Citas: hecho (2026-12-09).**
   - Listado por rango de 7 días.
   - Alta con IDs, buscador de clientes y alta rápida.
   - Horas libres (`horariosDisponibles`) además de la hora manual.
   - Estados reales: Iniciar, No asistió y Cancelar con motivo.
   - Avisos de la API mostrados tras guardar.
   - Resumen de hoy arriba de la agenda (2026-12-09): citas del día por estado, aviso de las que ya pasaron su hora sin iniciarse, siguiente cita, equipo disponible y, para el admin, caja del día. No hay endpoint de resumen: se arma con `listarCitas`, `listarProfesionales` y las métricas de la caja. [SUPUESTO] "Esperado" = precio de las citas de hoy que no se cancelaron ni faltaron.
   - Detalle de la cita (2026-12-09): datos al día (`obtenerCita`), reprogramar, historial y "Generar enlace" para el cliente, con copiar y "Enviar por WhatsApp" si aceptó mensajes. El admin ve "Pagos": saldo, cobros de la cita, "Registrar cobro" ya ligado a ella, "Marcar pagado" y "Anular".
3. **Clientes: hecho (2026-12-09).**
   - Directorio con búsqueda en el servidor y "Cargar más".
   - Alta y edición con teléfono E.164, consentimiento de WhatsApp y campos por giro en `datos`.
   - Desactivar y reactivar solo para admin.
   - Se quitó "Última visita": el backend no tiene ese dato.

   **Servicios: hecho (2026-12-09).**
   - Catálogo completo de la API, con tarjetas, lista, categorías y buscador.
   - Alta y edición; activar y desactivar con un botón aparte (ya no es una casilla del formulario).
   - Solo el admin ve las acciones: el staff tiene `servicios:read` y ve el catálogo sin botones.
   - Se alinearon las reglas con el backend: categoría opcional y precio desde $0.
4. **Equipo (Disponibilidad): hecho (2026-12-09).**
   - Equipo real con alta, edición de nombre y puesto, y desactivar o reactivar (solo admin).
   - Estado con tres botones que guardan al momento.
   - Horario simple: una entrada y una salida para los días marcados. Si el guardado es más complejo, se avisa antes de reemplazarlo.
   - QR real: el admin lo genera o rota; la página pública `/p/:token` deja al profesional cambiar estado y horario sin contraseña.
   - El staff con sesión solo consulta.
   - Accesos (2026-12-09): pestaña "Accesos" (solo admin, decisión del usuario: dentro de Disponibilidad y no en el menú, porque el backend no tiene módulo `usuarios`). Alta, edición, rol, contraseña, quitar y devolver acceso, y ligar a un profesional. En la ficha del profesional: "Dar acceso" crea el usuario staff y lo liga en un paso. Pulido: buscador, filtro con/sin acceso, ficha por persona (`obtenerUsuario`) y la sesión se refresca (`/auth/me`) al cambiar tus propios datos o tu profesional ligado.
   - Pendiente: un editor de varias franjas por día si hace falta.
5. **Caja: hecho (2026-12-09).**
   - Registrar cobro eligiendo una cita del día, con su saldo y el monto propuesto; anticipos permitidos.
   - Marcar pagado y anular con motivo (también un cobro pagado).
   - Historial paginado con filtro por estado; servicio y cliente leídos de la cita.
   - Se quitó el buscador libre: la API no busca cobros por texto.
   - Cobrar desde el detalle de la cita: hecho (2026-12-09).
   - Cobrar órdenes de taller: hecho (2026-12-09) desde el detalle de la orden.
6. **Página pública de la cita: hecha (2026-12-09).** `/c/:token`: confirmar, cambiar de día u hora con las horas libres y cancelar con motivo, hasta el límite de cambios del negocio. Enlace vencido o revocado → "Este enlace ya no funciona".
7. **Configuración del negocio: hecha (2026-12-09).** Al guardar se vuelve a pedir el bootstrap: menú, colores, nombres y zona horaria cambian sin recargar. [SUPUESTO] El nombre y el vocabulario no se pasan a mayúsculas (son textos que se muestran tal cual). El logo es una URL: el backend no recibe archivos.
8. **Mascotas: hecha (2026-12-09).** Ficha, tutores y expediente (visitas, vacunas y notas append-only) en el módulo `pets`. Pendiente de decidir: qué hacer con los campos de texto "Mascota / Especie / Peso" de la ficha del cliente.
9. **Pantallas nuevas: hechas (2026-12-09).** Vehículos, órdenes de trabajo (taller) y consola de superadmin (`/platform`).

Referencias del backend:
- `docs/api/openapi.yaml`: contrato, fuente de verdad.
- `docs/GLOSARIO.md`: vocabulario.
- `docs/PERMISOS.md`: permisos por rol.
- `docs/MODELO_DATOS.md`: estados y tablas.
