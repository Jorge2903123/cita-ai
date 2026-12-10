# Contrato de API que consume el frontend

**Fuente de verdad:** `Backend/FastApi-Cita.AI/docs/api/openapi.yaml` (API v1, base `/api/v1`). Este archivo no lo copia: solo lista qué operaciones usa ya el front y dónde se traducen.

## Operaciones conectadas

| Operación | `operationId` | Archivo del front | Notas |
|---|---|---|---|
| `GET /bootstrap/{slug}` | `obtenerBootstrap` | `src/api/bootstrap.ts` | Público. 404 o 422 → "negocio no encontrado". Nunca trae sesión. |
| `POST /auth/login` | `iniciarSesion` | `src/api/auth.ts` | Body `{slug, email, password}`. 401 con el mismo mensaje para cualquier fallo; 429 por intentos. Un login nuevo invalida el token anterior. |
| `GET /auth/me` | `obtenerSesion` | `src/api/auth.ts` | Se llama una vez al recargar con una sesión guardada. Un 401 cierra la sesión local. |
| `POST /auth/logout` | `cerrarSesion` | `src/api/auth.ts` | Lo llama "Salir". Si falla, la sesión local se cierra igual. |
| `GET /citas` | `listarCitas` | `src/api/appointments.ts` | Rango `[desde, hasta)` en la zona del negocio; recorre todas las páginas (`perPage=100`). El staff solo recibe las de su profesional. |
| `POST /citas` | `crearCita` | `src/api/appointments.ts` | Traslape → 409 `CITA_TRASLAPE`; fecha pasada → 422; fuera de horario → 201 con `warnings`. |
| `POST /citas/{id}/estado` | `cambiarEstadoCita` | `src/api/appointments.ts` | Transiciones en `APPOINTMENT_TRANSITIONS` (`src/modules/appointments/types.ts`). Cancelar exige `motivo`. |
| `GET /citas/horarios-disponibles` | `horariosDisponibles` | `src/api/appointments.ts` | Horas libres de los modales de nueva cita y de reprogramar, cada 15 min. |
| `POST /citas/{id}/reprogramar` | `reprogramarCita` | `src/api/appointments.ts` | Modal "Reprogramar" del detalle. Solo pendiente o confirmada; una confirmada vuelve a pendiente. Traslape → 409 `CITA_TRASLAPE`; fuera de horario → 200 con `warnings`. Revoca el enlace del cliente: hay que emitir otro. El staff no puede cambiar de profesional. |
| `GET /citas/{id}/historial` | `historialCita` | `src/api/appointments.ts` | Historial del detalle, del más antiguo al más reciente. Las reprogramaciones muestran la fecha anterior (`datos.inicioAnterior`). |
| `POST /citas/{id}/enlace` | `emitirEnlaceCita` | `src/api/appointments.ts` | "Generar enlace" en el detalle (admin y staff). Emitir otro revoca el anterior (se pide confirmar). El enlace solo llega aquí: se muestra mientras el detalle siga abierto. Estado final → 409. |
| `GET /public/citas/{token}` | `verCitaPublica` | `src/api/publicAppointment.ts` | Página `/c/:token`, sin sesión. 404 o 410 → "Este enlace ya no funciona". |
| `POST /public/citas/{token}/confirmar` | `confirmarCitaPublica` | `src/api/publicAppointment.ts` | Idempotente. Pasado el límite → 409 `FUERA_DE_ANTICIPACION`. |
| `POST /public/citas/{token}/cancelar` | `cancelarCitaPublica` | `src/api/publicAppointment.ts` | `{motivo}` de 3 a 500. Revoca el enlace: la página guarda la respuesta en caché y no vuelve a pedirla (daría 410). |
| `GET /public/citas/{token}/horarios-disponibles` | `horariosDisponiblesPublico` | `src/api/publicAppointment.ts` | Horas libres del mismo servicio y profesional; se mandan tal cual (ISO) al reprogramar. |
| `POST /public/citas/{token}/reprogramar` | `reprogramarCitaPublica` | `src/api/publicAppointment.ts` | Sin avisos: fuera de horario → 409 `HORARIO_NO_DISPONIBLE`. El enlace sigue sirviendo. |
| `GET /servicios?activo=true` | `listarServicios` | `src/api/appointments.ts` | Servicios que se pueden elegir en el modal de nueva cita. |
| `GET /servicios` | `listarServicios` | `src/api/services.ts` | Catálogo completo (activos e inactivos). Es un arreglo, sin paginación. |
| `POST /servicios` | `crearServicio` | `src/api/services.ts` | Solo admin. Nace activo. Categoría y descripción opcionales; precio entero desde $0. |
| `PATCH /servicios/{id}` | `actualizarServicio` | `src/api/services.ts` | Solo admin. Se mandan todos los campos; categoría o descripción vacías van como `null`. No cambia las citas ya agendadas. |
| `POST /servicios/{id}/desactivar` | `desactivarServicio` | `src/api/services.ts` | Baja lógica, solo admin. Deja de ofrecerse al agendar; nada se borra. |
| `POST /servicios/{id}/activar` | `activarServicio` | `src/api/services.ts` | Reactivación, solo admin. |
| `GET /profesionales?activo=true` | `listarProfesionales` | `src/api/appointments.ts` | Modal y avisos de disponibilidad. `diaSemana` (0 = lunes) se convierte a `Date.getDay` (0 = domingo). |
| `GET /profesionales` | `listarProfesionales` | `src/api/staffAvailability.ts` | Equipo completo (activos e inactivos) con su horario. Arreglo, sin paginación. El staff lo ve, sin desactivados. |
| `POST /profesionales` | `crearProfesional` | `src/api/staffAvailability.ts` | Solo admin. `{nombre, puesto}`; nace disponible y sin horario. No liga usuario (`usuarioId`). |
| `PATCH /profesionales/{id}` | `actualizarProfesional` | `src/api/staffAvailability.ts` | Solo admin. Dos usos: nombre y puesto (puesto vacío → `null`), o solo `{disponibilidad}` al tocar el estado. |
| `PUT /profesionales/{id}/horarios` | `reemplazarHorarios` | `src/api/staffAvailability.ts` | Solo admin. Reemplaza el horario completo; 422 con `details.campos` por posición (`0.fin`, `1.inicio`). |
| `POST /profesionales/{id}/desactivar` | `desactivarProfesional` | `src/api/staffAvailability.ts` | Solo admin. Con citas futuras activas → 409 `PROFESIONAL_CON_CITAS_ACTIVAS` (se muestra su mensaje). Su QR responde 410 mientras siga inactivo. |
| `POST /profesionales/{id}/activar` | `activarProfesional` | `src/api/staffAvailability.ts` | Solo admin. Su QR vuelve a funcionar. |
| `POST /profesionales/{id}/token-qr` | `emitirTokenQr` | `src/api/staffAvailability.ts` | Solo admin. Emite o rota el QR (el anterior → 410). El enlace solo llega aquí: el front lo guarda en memoria mientras la pantalla siga abierta. |
| `GET /public/profesionales/{token}` | `verProfesionalQr` | `src/api/publicStaff.ts` | Página `/p/:token`, sin sesión (`skipAuth`). 404 o 410 → "Este QR ya no funciona". |
| `PUT /public/profesionales/{token}/disponibilidad` | `actualizarDisponibilidadQr` | `src/api/publicStaff.ts` | Estado desde el QR. |
| `PUT /public/profesionales/{token}/horarios` | `actualizarHorariosQr` | `src/api/publicStaff.ts` | Horario desde el QR; mismas reglas que el admin. |
| `GET /usuarios` | `listarUsuarios` | `src/api/users.ts` | Pestaña "Accesos" de Disponibilidad (solo admin). Activos e inactivos, con `profesionalId`. Búsqueda (nombre, correo o profesional, sin acentos) y filtro "Con acceso / Sin acceso" en el front: la API solo filtra por `activo`. |
| `GET /usuarios/{id}` | `obtenerUsuario` | `src/api/users.ts` | Ficha de la persona (clic en su nombre): datos al día, rol, acceso, profesional ligado y fecha de alta. |
| `POST /usuarios` | `crearUsuario` | `src/api/users.ts` | Correo repetido (aunque esté dado de baja) → 409 `CORREO_DUPLICADO`. Desde la ficha del profesional se crea como `staff` y se liga en seguida. |
| `PATCH /usuarios/{id}` | `actualizarUsuario` | `src/api/users.ts` | Solo se mandan los campos que cambiaron; sin cambios no se llama. Si es uno mismo, la sesión se vuelve a leer con `GET /auth/me` (nombre y correo del menú). |
| `PUT /usuarios/{id}/rol` | `cambiarRolUsuario` | `src/api/users.ts` | Último admin → 409 `ULTIMO_ADMIN`. Si el admin se quita el rol a sí mismo, se pide confirmar y se cierra su sesión en el front. |
| `POST /usuarios/{id}/password` | `fijarPasswordUsuario` | `src/api/users.ts` | Cierra todas las sesiones de esa persona; si es uno mismo, el front cierra la sesión. |
| `POST /usuarios/{id}/desactivar` | `desactivarUsuario` | `src/api/users.ts` | "Quitar acceso". No se ofrece en la propia fila (la API daría 409). No desliga ni desactiva su profesional. |
| `POST /usuarios/{id}/activar` | `activarUsuario` | `src/api/users.ts` | "Devolver acceso". Debe entrar de nuevo. |
| `PATCH /profesionales/{id}` con `{usuarioId}` | `actualizarProfesional` | `src/api/users.ts` (`linkStaffUser`) | Ligar o desligar (`null`). Usuario inactivo → 422 en `usuarioId`; ya ligado a otro → 409 `USUARIO_YA_LIGADO`. Cambiar de profesional desde "Accesos" primero desliga el anterior. Ligarse o soltarse a uno mismo también refresca la sesión (`profesionalId`). |
| `GET /configuracion` | `obtenerConfiguracion` | `src/api/settings.ts` | Pantalla `/configuracion` (entrada fija del menú, solo admin; el staff la lee por la URL). Trae los módulos obligatorios del giro. |
| `PATCH /configuracion` | `actualizarConfiguracion` | `src/api/settings.ts` | Solo se manda lo que cambió (`tema` y `etiquetas` con las llaves cambiadas; `modulos` completo). Logo vacío → `logoUrl: null`. Quitar un obligatorio → 422 `MODULO_OBLIGATORIO`. Al guardar se vuelve a pedir el bootstrap (menú, tema, etiquetas, zona) y se invalidan agenda y caja. |
| `GET /cobros` | `listarCobros` | `src/api/billing.ts` | Historial (20 por página, `estado` opcional, "Cargar más"), más recientes primero. También alimenta las métricas (ver abajo). Con `citaId`: cobros de una cita en su detalle (`listAppointmentPayments`, una página de 100). |
| `POST /cobros` | `registrarCobro` | `src/api/billing.ts` | Exactamente uno de `citaId` u `ordenId`. Desde la caja (eligiendo la cita) o desde el detalle de la cita u orden (ya ligada). Rebasar el saldo → 409 `SALDO_EXCEDIDO`; cita u orden cancelada → 409 `CONFLICTO`. |
| `POST /cobros/{id}/pagar` | `marcarCobroPagado` | `src/api/billing.ts` | Solo desde pendiente; si no → 409 `TRANSICION_INVALIDA`. |
| `POST /cobros/{id}/anular` | `anularCobro` | `src/api/billing.ts` | `{motivo}` obligatorio (3 a 500). Desde pendiente o pagado; libera su monto. |
| `GET /citas/{id}/saldo` | `saldoCita` | `src/api/billing.ts` | Total, pagado, pendiente y lo que aún se puede registrar, en el modal de registrar cobro y en "Pagos" del detalle (solo admin). |
| `GET /citas/{id}` | `obtenerCita` | `src/api/appointments.ts` | Servicio, cliente y fecha de cada cobro del historial (una lectura por cita distinta, en caché 5 min). También refresca el detalle de la cita (mientras llega se ve la copia de la lista), así sigue al día aunque se reprograme fuera del rango de la agenda. |
| `GET /clientes/{id}` | `obtenerCliente` | `src/api/customers.ts` | Teléfono y consentimiento de WhatsApp en el detalle de la cita. |
| `GET /clientes` | `listarClientes` | `src/api/customers.ts` | Directorio (`q`, `activo`, `page`, `perPage=20`, "Cargar más") y buscador del modal de nueva cita. |
| `POST /clientes` | `crearCliente` | `src/api/customers.ts` | Alta completa (directorio) o rápida (modal de cita). Teléfono repetido → 409 `TELEFONO_DUPLICADO`. |
| `PATCH /clientes/{id}` | `actualizarCliente` | `src/api/customers.ts` | Se mandan todos los campos; `datos` se reemplaza completo (se conservan las llaves que la ficha no muestra). |
| `POST /clientes/{id}/desactivar` | `desactivarCliente` | `src/api/customers.ts` | Baja lógica, solo admin. Sale de búsquedas y no se le agendan citas; nada se borra. |
| `POST /clientes/{id}/activar` | `activarCliente` | `src/api/customers.ts` | Reactivación, solo admin. |
| `GET /mascotas` | `listarMascotas` | `src/api/pets.ts` | Pantalla "Mascotas" (`/pets`, etiqueta `sujeto` en plural). Arreglo con activas y dadas de baja, por nombre; el filtro "Activas / Dadas de baja / Todas" y la búsqueda (nombre, especie, raza o tutor, sin acentos) son del front. Con `?clienteId=`: las de un tutor (detalle del cliente y `?tutor=` en la URL). |
| `GET /mascotas/{id}` | `obtenerMascota` | `src/api/pets.ts` | Refresca la ficha al abrirla (mientras llega se ve la fila de la lista). |
| `POST /mascotas` | `crearMascota` | `src/api/pets.ts` | Admin y staff. Nombre, especie y, opcionales, raza y nacimiento (no futuro en la zona del negocio). Al menos un tutor, elegido con el buscador de clientes activos. Tutor que ya no existe → 404 (se pide quitarlo); desactivado → 422 en `tutorIds`. |
| `PATCH /mascotas/{id}` | `actualizarMascota` | `src/api/pets.ts` | Solo lo que cambió; sin cambios no se llama. Raza o nacimiento vacíos van como `null`. |
| `PUT /mascotas/{id}/tutores` | `reemplazarTutores` | `src/api/pets.ts` | "Cambiar tutores" en la ficha: lista completa, al menos uno. Un tutor desactivado que ya estaba se conserva (se marca); uno nuevo debe estar activo. |
| `POST /mascotas/{id}/desactivar` | `desactivarMascota` | `src/api/pets.ts` | "Dar de baja", solo admin, con confirmación. El expediente se sigue viendo. |
| `POST /mascotas/{id}/activar` | `activarMascota` | `src/api/pets.ts` | "Reactivar", solo admin. |
| `GET /mascotas/{id}/visitas` | `listarVisitas` | `src/api/pets.ts` | Pestaña "Visitas" (la más reciente arriba), con peso, autor y si está ligada a una cita. 403 → "No tienes permiso para ver el expediente". |
| `POST /mascotas/{id}/visitas` | `registrarVisita` | `src/api/pets.ts` | Motivo, peso opcional (kg, dos decimales) y cita opcional: se ofrecen las citas no canceladas de sus tutores de los últimos 14 días [SUPUESTO] que aún no tienen visita en esta mascota. Cita de otro cliente → 422 en `citaId`; cita con visita → 409 `VISITA_DUPLICADA` (se muestra en el campo). |
| `GET /mascotas/{id}/vacunas` | `listarVacunas` | `src/api/pets.ts` | Pestaña "Vacunas". La aplicación más reciente de cada vacuna marca "Vencida", "Próxima" (30 días o menos) o "Al día" según la próxima dosis y el "hoy" del negocio. |
| `POST /mascotas/{id}/vacunas` | `registrarVacuna` | `src/api/pets.ts` | Nombre, fecha de aplicación (hoy por defecto), próxima dosis opcional (posterior; si no → 422 en `proximaDosis`) y visita opcional de la misma mascota. |
| `GET /mascotas/{id}/notas` | `listarNotasClinicas` | `src/api/pets.ts` | Pestaña "Notas" (la más reciente arriba), con autor. Una nota corregida se ve atenuada con "Corregida"; la corrección dice qué nota corrige. |
| `POST /mascotas/{id}/notas` | `agregarNotaClinica` | `src/api/pets.ts` | Solo agregar: no hay edición ni borrado (la API responde 405 a `PATCH`). "Corregir" abre una nota nueva con el texto original y `corrigeNotaId`; la original no cambia. |
| `GET /vehiculos` | `listarVehiculos` | `src/api/vehicles.ts` | Pantalla "Vehículos" (`/vehicles`, etiqueta `sujeto`). Arreglo con activos y dados de baja, por marca y modelo; el filtro "Activos / Dados de baja / Todos" y la búsqueda (placas, modelo o propietario) son del front. Con `?clienteId=`: los de un propietario (detalle del cliente y `?cliente=` en la URL). |
| `GET /vehiculos/{id}` | `obtenerVehiculo` | `src/api/vehicles.ts` | Refresca la ficha al abrirla (mientras llega se ve la fila de la lista). |
| `POST /vehiculos` | `crearVehiculo` | `src/api/vehicles.ts` | Admin y staff. Propietario activo, marca, modelo, año (1900–2100), placas y kilometraje opcional. Las placas se normalizan en mayúsculas y sin espacios ni guiones; repetidas → 409 `PLACAS_DUPLICADAS`. |
| `PATCH /vehiculos/{id}` | `actualizarVehiculo` | `src/api/vehicles.ts` | Solo lo que cambió; sin cambios no se llama. `kilometraje: null` lo borra. |
| `POST /vehiculos/{id}/desactivar` | `desactivarVehiculo` | `src/api/vehicles.ts` | "Dar de baja", solo admin, con confirmación. Con una orden no final → 409 `CONFLICTO` (la API manda el mensaje). |
| `POST /vehiculos/{id}/activar` | `activarVehiculo` | `src/api/vehicles.ts` | "Reactivar", solo admin. |
| `GET /ordenes` | `listarOrdenes` | `src/api/orders.ts` | Pantalla "Órdenes de trabajo" (`/orders`). Arreglo más reciente primero; `estado` y `vehiculoId` filtran en la API (el front también busca por orden, placas o propietario). |
| `GET /ordenes/{id}` | `obtenerOrden` | `src/api/orders.ts` | Refresca el detalle (mientras llega se ve la fila de la lista). |
| `POST /ordenes` | `crearOrden` | `src/api/orders.ts` | Nace en `recibido`. Vehículo activo; cita opcional del mismo propietario; mecánico opcional activo. Vehículo dado de baja → 422. |
| `POST /ordenes/{id}/estado` | `cambiarEstadoOrden` | `src/api/orders.ts` | Una etapa a la vez (`recibido → diagnostico → cotizado → en_reparacion → listo → entregado`); si no → 409 `TRANSICION_INVALIDA`. `cancelado` desde cualquier etapa no final y con `motivo`. `listo → entregado` con saldo → 409 `ENTREGA_CON_SALDO` salvo autorización del admin (`autorizarEntregaConSaldo`) con `motivo` (permiso `ordenes:entregar_con_saldo`). Cancelar con cobros activos → 409 `ORDEN_CON_COBROS`. |
| `POST /ordenes/{id}/lineas` | `agregarLineaOrden` | `src/api/orders.ts` | Refacción o mano de obra. Solo entre `recibido` y `en_reparacion`; si no → 409 `COTIZACION_CONGELADA`. |
| `PATCH /ordenes/{id}/lineas/{lineaId}` | `actualizarLineaOrden` | `src/api/orders.ts` | Cambio parcial. `activo: false` la quita del total sin borrarla. Dejar el total por debajo de los cobros → 409 `SALDO_EXCEDIDO`. |
| `GET /ordenes/{id}/saldo` | `saldoOrden` | `src/api/billing.ts` | Total, pagado, pendiente y lo que aún se puede registrar, en el modal de cobro de la orden y en "Cobros" de su detalle (solo admin). |
| `GET /cobros` con `ordenId` | `listarCobros` | `src/api/billing.ts` | Cobros de una orden en su detalle (`listOrderPayments`, una página de 100). |
| `POST /platform/auth/login` | `loginPlataforma` | `src/api/platform.ts` | Consola `/platform`, con token propio (`bearerPlataforma`). 401 `CREDENCIALES_INVALIDAS` para cualquier fallo; 429 por intentos. No usa el login del negocio. |
| `POST /platform/auth/logout` | `logoutPlataforma` | `src/api/platform.ts` | "Salir" de la consola. Si falla, la sesión local de plataforma se cierra igual. |
| `GET /platform/negocios` | `listarNegocios` | `src/api/platform.ts` | Lista sin datos internos (P1). Acepta `activo`; la búsqueda por nombre, slug, giro o zona y el filtro de estado también corren en el front. Arreglo, sin paginación. |
| `POST /platform/negocios` | `crearNegocio` | `src/api/platform.ts` | Alta con su primer admin (`admin`). Slug normalizado a minúsculas antes de enviarlo; repetido → 409 `SLUG_DUPLICADO`. |
| `GET /platform/negocios/{slug}` | `obtenerNegocio` | `src/api/platform.ts` | Refresca la ficha (mientras llega se ve la fila de la lista). |
| `PATCH /platform/negocios/{slug}` | `actualizarNegocio` | `src/api/platform.ts` | Solo nombre, giro, zona horaria y anticipación. El slug no se edita (ADR-002); solo se manda lo que cambió. |
| `POST /platform/negocios/{slug}/desactivar` | `desactivarNegocio` | `src/api/platform.ts` | Baja lógica: el negocio, sus sesiones y sus enlaces dejan de funcionar de inmediato. No borra datos (P2). |
| `POST /platform/negocios/{slug}/activar` | `activarNegocio` | `src/api/platform.ts` | Reactivación; las sesiones cerradas por la baja no reviven. |

Ya no queda ninguna vista en mock con la API real activa. `src/api/mock/*` solo se usa con `VITE_USE_MOCK_API=true`.

**Servicios y el modal de citas:** guardar, activar o desactivar un servicio invalida también la lista del modal de nueva cita (`["booking", tenant, "services"]`), así que el cambio se ve sin recargar.

**Horario simple (decisión del 2026-12-09):** la pantalla edita una entrada y una salida para los días marcados (`toSimpleSchedule` / `fromSimpleSchedule`, `src/modules/staff/types.ts`). Si el horario guardado tiene horas distintas por día o varias franjas, se muestra tal cual y se avisa antes de reemplazarlo. Cambiar estado u horario invalida también los profesionales del modal de nueva cita.

**QR del profesional:** el backend arma la URL con `PUBLIC_APP_URL` del `.env` del backend (`{PUBLIC_APP_URL}/p/{token}`). En desarrollo debe apuntar a Vite (`http://localhost:5173`); con el valor por defecto (`http://localhost:3000`) el QR abre un puerto equivocado. El mock arma la URL con el origen de la página.

**Enlace de la cita:** misma regla que el QR: el backend arma `{PUBLIC_APP_URL}/c/{token}`. "Enviar por WhatsApp" abre `wa.me/<teléfono>?text=…` con el enlace solo si el cliente aceptó WhatsApp y tiene teléfono; si no, solo se puede copiar. [SUPUESTO] No hay envío automático: el negocio lo manda desde su propio WhatsApp.

**Caja (decisiones del 2026-12-09):** un cobro se registra eligiendo una cita del día (el modal propone lo que falta registrar). Los cobros de órdenes de taller se registran desde el detalle de la orden (mismo modal, con la orden fija) y el historial los muestra como "Orden #id".

**Métricas de la caja:** la API no filtra cobros por fecha. "Cobrado hoy" suma los cobros pagados hoy (por `pagadoEn` en la zona del negocio) entre los registrados en los últimos 30 días, leyendo hasta 5 páginas de 100. "Pendiente por cobrar" suma hasta 500 cobros con `estado=pendiente`. [SUPUESTO] Un cobro registrado hace más de 30 días y pagado hoy no entra en "Cobrado hoy". Si los negocios crecen, conviene un endpoint de resumen en el backend.

**Consola de superadmin:** vive en `/platform` (login en `/platform/login`) y tiene su propia sesión, separada de la del negocio. El token se guarda en `sessionStorage` (no en `localStorage`) y el cliente HTTP solo lo manda en llamadas marcadas con `usePlatformAuth` (`src/api/client.ts`). Un 401 en esas rutas dispara `citaai:platform-unauthorized` y cierra solo la sesión de plataforma. En `/platform` no se carga el bootstrap (`isPlatformRoute`, `src/utils/tenant.ts`).

**Campos por giro del cliente (`datos`):** salen de `getMetadataFields` (`src/modules/customers/types.ts`) según el giro. Barbería y salón: `style`, `preferred_barber` y `allergies`. Veterinaria: `pet_name`, `species_breed` y `weight_vaccines`. Taller: `vehicle_model`, `plate` y `mileage`. Otros giros: `detail`. Mascota y vehículo ya tienen ficha propia (módulos `mascotas` y `vehiculos`); los campos de texto de `datos` se conservan por compatibilidad y conviene migrarlos.

**Mascotas (decisiones del 2026-12-09, [SUPUESTO] pendientes de confirmar):**
- Va como módulo propio del menú (`pets`, ícono de huella) entre Clientes y Servicios. Lo ven el admin y el staff (el staff tiene `mascotas:read|create|update` y `expediente:read|create` por defecto); dar de baja y reactivar son solo del admin.
- La ficha es un modal con cuatro pestañas: Ficha (datos y tutores), Visitas, Vacunas y Notas. Una mascota dada de baja se consulta completa, pero no se le agrega nada (la API respondería 422).
- La API de mascotas solo trae `tutorIds`: el nombre y teléfono de cada tutor se leen con `GET /clientes/{id}` (una lectura por tutor distinto, en caché 5 min; comparte caché con el detalle de cita).
- Nombre, especie, raza, motivo y vacuna se escriben en mayúsculas. Las notas clínicas se guardan tal cual (son texto largo).
- Los campos de texto "Mascota / Especie / Peso y vacunas" de `datos` del cliente se quedan como están. El detalle del cliente ahora muestra además sus mascotas reales (`GET /mascotas?clienteId=`) con un enlace a la pantalla. Falta decidir si se ocultan o se migran.

## Dónde se traduce

- Tipos del contrato v1: `src/types/api.ts`.
- Traducción a los tipos internos: `src/api/adapters/platform.ts` (`TenantConfig`, `AuthSession`) y `src/api/adapters/appointments.ts` (citas, catálogo, equipo y clientes del modal), `src/api/adapters/customers.ts` (directorio), `src/api/adapters/services.ts` (catálogo), `src/api/adapters/staff.ts` (equipo, horarios y QR), `src/api/adapters/users.ts` (accesos), `src/api/adapters/settings.ts` (configuración), `src/api/adapters/pets.ts` (mascotas y expediente), `src/api/adapters/vehicles.ts` (vehículos), `src/api/adapters/orders.ts` (órdenes y líneas), `src/api/adapters/businesses.ts` (negocios de la consola) y `src/api/adapters/billing.ts` (cobros, saldos y métricas). Las vistas no conocen el contrato.
- Fechas: `src/utils/timezone.ts` convierte entre la hora del negocio (`zonaHoraria`) e ISO con desfase.
- Errores: `src/utils/errors.ts` lee `{message, code, details.campos}` y los deja en `ApiError` (`message`, `status`, `code`, `fields`).

## Reglas del contrato que afectan al front

- **El negocio sale del token**, no de un header. El cliente HTTP no manda headers de tenant; el CORS del backend solo permite `Authorization` y `Content-Type`.
- **Una sesión solo vale en su negocio.** Con la API real, una sesión de otro slug no abre el dashboard: pide iniciar sesión en el negocio de la URL (`sessionBelongsToTenant`, `src/utils/tenant.ts`).
- **Permisos del menú.** El backend no manda permisos en el bootstrap; los valida en cada operación. El menú usa los permisos por defecto del staff del backend (sin caja). [SUPUESTO] Si el admin cambia los permisos, el menú no se entera y la API responde 403.
- **Rutas públicas sin sesión.** `/p/:token` (QR del profesional) y `/c/:token` (enlace de la cita) no cargan bootstrap (`isPublicRoute`, `src/utils/tenant.ts`) y sus llamadas no mandan el token de sesión (`skipAuth` en `src/api/client.ts`): la credencial es el token de la URL.
- **Consola de superadmin.** `/platform/*` usa un JWT `tipo: "plataforma"` y no el token del negocio: un token de negocio da 401 en esas rutas y el de plataforma da 401 en las del negocio (R2). El token no se guarda en `localStorage` y no se mezcla con la sesión del dashboard.
- **Módulos con pantalla:** `appointments`, `customers`, `pets`, `vehicles`, `orders`, `services`, `billing` y `staff-availability` corresponden a `citas`, `clientes`, `mascotas`, `vehiculos`, `ordenes`, `servicios`, `cobros` y `profesionales` del bootstrap.

## Desarrollo local

```bash
# Backend (otra terminal): PostgreSQL + Redis levantados
python -m uvicorn main:app --port 8000

# Frontend
VITE_USE_MOCK_API=false npm run dev    # Vite reenvía /api a VITE_API_PROXY_TARGET (por defecto http://localhost:8000)
```
