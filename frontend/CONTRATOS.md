# Contratos: qué está conectado y qué falta

Estado al **2026-12-09**. Se compara el front (`src/api/*.ts`) con el contrato del backend (`Backend/FastApi-Cita.AI/docs/api/openapi.yaml`, API v1, base `/api/v1`). Las 90 operaciones del backend están en `x-estado: estable`.

## Resumen

| | Operaciones |
|---|---|
| Conectadas al front | **66** |
| Opcionales (el front no las necesita hoy) | 3 |
| Faltan: taller (spec 011) | 13 |
| Faltan: superadmin (spec 012) | 8 |
| **Total del contrato** | **90** |

- **Conectada** quiere decir que hay una llamada http en `src/api/*.ts`, su adaptador en `src/api/adapters/` y un mock con las mismas reglas en `src/api/mock/`.
- **Probada contra la API real:** solo sin sesión. Cada ruta responde 401, y `PATCH` sobre notas clínicas responde 405.
- **Falta probar con sesión.** Los flujos con sesión todavía no se han corrido; los casos están en `PRUEBAS.md` §2.
- **Detalle por operación** (qué pantalla la usa y qué errores maneja): `docs/api/README.md`.
- **Recorrido por pantalla:** `brief.md`.

---

## Conectado

| Área (spec) | Operaciones | Dónde se ve en el front |
|---|---|---|
| Plataforma (000) | `obtenerBootstrap`, `iniciarSesion`, `obtenerSesion`, `cerrarSesion` | Arranque `/t/:slug`, login y "Salir". |
| Profesionales (001) | `listarProfesionales`, `crearProfesional`, `actualizarProfesional`, `reemplazarHorarios`, `desactivarProfesional`, `activarProfesional` | Disponibilidad: equipo, estado, horario simple y alta y baja (solo admin). |
| Servicios (002) | `listarServicios`, `crearServicio`, `actualizarServicio`, `desactivarServicio`, `activarServicio` | Catálogo de servicios y modal de nueva cita. |
| Clientes (003) | `listarClientes`, `crearCliente`, `obtenerCliente`, `actualizarCliente`, `desactivarCliente`, `activarCliente` | Directorio, alta rápida en nueva cita y teléfono en el detalle de cita. |
| Citas (004) | `listarCitas`, `crearCita`, `horariosDisponibles`, `obtenerCita`, `cambiarEstadoCita`, `reprogramarCita`, `historialCita` | Agenda (lista y calendario), resumen de hoy y detalle de cita. |
| Enlace del cliente (005) | `emitirEnlaceCita`, `verCitaPublica`, `confirmarCitaPublica`, `cancelarCitaPublica`, `horariosDisponiblesPublico`, `reprogramarCitaPublica` | "Generar enlace" en el detalle y página pública `/c/:token`, sin sesión. |
| QR del profesional (006) | `emitirTokenQr`, `verProfesionalQr`, `actualizarDisponibilidadQr`, `actualizarHorariosQr` | QR en Disponibilidad y página pública `/p/:token`, sin sesión. |
| Configuración (007) | `obtenerConfiguracion`, `actualizarConfiguracion` | `/configuracion`, al final del menú (solo admin). |
| Usuarios (008) | `listarUsuarios`, `crearUsuario`, `obtenerUsuario`, `actualizarUsuario`, `cambiarRolUsuario`, `fijarPasswordUsuario`, `desactivarUsuario`, `activarUsuario` | Pestaña "Accesos" dentro de Disponibilidad (solo admin). Para ligar a un profesional se usa `actualizarProfesional` con `{usuarioId}`. |
| Cobros (009) | `listarCobros`, `registrarCobro` (solo con `citaId`), `marcarCobroPagado`, `anularCobro`, `saldoCita` | Caja (solo admin) y "Pagos" en el detalle de cita. |
| Veterinaria (010) | `listarMascotas`, `obtenerMascota`, `crearMascota`, `actualizarMascota`, `reemplazarTutores`, `desactivarMascota`, `activarMascota`, `listarVisitas`, `registrarVisita`, `listarVacunas`, `registrarVacuna`, `listarNotasClinicas`, `agregarNotaClinica` | Módulo **Mascotas** (`/pets`): ficha, tutores y expediente (visitas, vacunas y notas). Las mascotas de cada tutor también salen en el detalle del cliente. Es lo último que se conectó. |

### Opcionales (no se usan, y no es un error)

| Operación | Por qué no se usa |
|---|---|
| `obtenerServicio` | La lista ya trae todo lo que muestra el catálogo. |
| `obtenerProfesional` | `listarProfesionales` ya trae el horario de cada uno. |
| `obtenerCobro` | El historial ya trae cada cobro completo. |

---

## Falta

### 1. Taller: vehículos y órdenes de trabajo (spec 011), lo siguiente

| Operación | Permiso |
|---|---|
| `listarVehiculos`, `obtenerVehiculo` | `vehiculos:read` |
| `crearVehiculo` | `vehiculos:create` |
| `actualizarVehiculo` (incluye cambiar de propietario con `clienteId`) | `vehiculos:update` |
| `desactivarVehiculo` / `activarVehiculo` | `vehiculos:delete` / `vehiculos:restore` |
| `listarOrdenes`, `obtenerOrden` | `ordenes:read` |
| `crearOrden` (`vehiculoId`; `citaId` y `profesionalId` opcionales) | `ordenes:create` |
| `cambiarEstadoOrden` | `ordenes:estado` (entregar con saldo: además `ordenes:entregar_con_saldo`, solo admin) |
| `agregarLineaOrden` / `actualizarLineaOrden` (refacción o mano de obra, cantidad y precio unitario) | `ordenes:update` |
| `saldoOrden` | `cobros:read` |

Reglas que hay que respetar en la pantalla:
- **Estados:** `recibido → diagnostico → cotizado → en_reparacion → listo → entregado`, más `cancelado`. Se avanza o retrocede un paso a la vez. Un salto o un cambio desde un estado final da 409 `TRANSICION_INVALIDA`.
- **Entregar con saldo pendiente:** da 409 `ENTREGA_CON_SALDO` (con `details.saldoMxn`), salvo que el admin mande `autorizarEntregaConSaldo: true`.
- **Cancelar una orden con cobros:** da 409 `ORDEN_CON_COBROS`.
- **Cobrar una orden:** se usa `registrarCobro` con `ordenId` en lugar de `citaId`. El front hoy solo manda `citaId` (`src/api/billing.ts`). La caja tendría que poder elegir una orden.
- **Placas:** el backend las normaliza (mayúsculas, sin espacios ni guiones).

Para hacerlo, el camino más corto es copiar el patrón de veterinaria:

| Pieza | Archivo de veterinaria a copiar |
|---|---|
| Tipos del contrato | `src/types/api.ts` |
| Tipos internos | `src/modules/pets/types.ts` |
| Adaptador | `src/api/adapters/pets.ts` |
| Mock | `src/api/mock/pets.ts` |
| Capa API | `src/api/pets.ts` |
| Hooks | `src/modules/pets/hooks.ts` |
| Vistas | `src/modules/pets/` |

Después hay que dar de alta los módulos en estos lugares:
- `vehiculos` y `ordenes` en `MODULE_BY_MODULO` y en `MODULE_ORDER` (`src/api/adapters/platform.ts`);
- `MODULE_SLUGS` (`src/types/tenant.ts`) y `MODULE_REGISTRY` (`src/router/ModuleRegistry.tsx`);
- `MODULE_BY_SLUG` y `SLUG_BY_MODULE` (`src/api/mock/settings.ts`);
- `hasScreen: true` en `MODULE_INFO` (`src/modules/settings/types.ts`).

### 2. Consola de superadmin (spec 012)

`loginPlataforma`, `logoutPlataforma`, `listarNegocios`, `crearNegocio`, `obtenerNegocio`, `actualizarNegocio`, `desactivarNegocio`, `activarNegocio` (rutas `/platform/*`, con un token propio, distinto del de los negocios).

- Mientras no exista, los negocios se crean con `curl` (`PRUEBAS.md` §1).
- **[SUPUESTO]** Va como una sección o app aparte, no dentro del dashboard de un negocio. Falta decidir dónde vive.

---

## Decisiones pendientes (de producto, no de código)

1. **Campos de texto de mascota y vehículo en la ficha del cliente.** Se llaman `datos.pet_name`, `datos.vehicle_model`, etc. Hoy siguen ahí aunque ya existe la pantalla de Mascotas. Hay que elegir entre ocultarlos, migrarlos o dejarlos. Lo mismo pasará con los vehículos.
2. **Supuestos de veterinaria por confirmar:**
   - al registrar una visita se ofrecen las citas de los tutores de los últimos 14 días;
   - las notas clínicas no se pasan a mayúsculas.
3. **Permisos del menú.** El menú usa los permisos por defecto del staff. Si el admin cambia permisos, el menú no se entera y la API responde 403 (`src/api/adapters/platform.ts`).

Los demás supuestos están marcados con `[SUPUESTO]` en el código y en `docs/api/README.md`.

## Cómo verificar después de un cambio

```bash
npx tsc --noEmit -p .   # tipos
npm run build           # build de producción
```

Con la API levantada en `:8000`, Vite (`:5173`) la usa por el proxy `/api`. Con `VITE_USE_MOCK_API=true` todo corre contra el mock, sin backend.
