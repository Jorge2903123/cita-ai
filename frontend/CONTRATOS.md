# Contratos: qué está conectado y qué falta

Estado al **2026-12-09**. Se compara el front (`src/api/*.ts`) con el contrato del backend (`Backend/FastApi-Cita.AI/docs/api/openapi.yaml`, API v1, base `/api/v1`). Las 90 operaciones del backend están en `x-estado: estable`.

## Resumen

| | Operaciones |
|---|---|
| Conectadas al front | **87** |
| Opcionales (el front no las necesita hoy) | 3 |
| Faltan | **0** |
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
| Cobros (009) | `listarCobros`, `registrarCobro` (con `citaId` u `ordenId`), `marcarCobroPagado`, `anularCobro`, `saldoCita`, `saldoOrden` | Caja (solo admin), "Pagos" en el detalle de cita y "Cobros" en el detalle de la orden. |
| Veterinaria (010) | `listarMascotas`, `obtenerMascota`, `crearMascota`, `actualizarMascota`, `reemplazarTutores`, `desactivarMascota`, `activarMascota`, `listarVisitas`, `registrarVisita`, `listarVacunas`, `registrarVacuna`, `listarNotasClinicas`, `agregarNotaClinica` | Módulo **Mascotas** (`/pets`): ficha, tutores y expediente (visitas, vacunas y notas). Las mascotas de cada tutor también salen en el detalle del cliente. |
| Taller (011) | `listarVehiculos`, `obtenerVehiculo`, `crearVehiculo`, `actualizarVehiculo`, `desactivarVehiculo`, `activarVehiculo`, `listarOrdenes`, `obtenerOrden`, `crearOrden`, `cambiarEstadoOrden`, `agregarLineaOrden`, `actualizarLineaOrden` | Módulos **Vehículos** (`/vehicles`) y **Órdenes de trabajo** (`/orders`): ficha del vehículo, etapas, refacciones/mano de obra, saldo y cobros. Los vehículos de cada propietario también salen en el detalle del cliente. |
| Superadmin (012) | `loginPlataforma`, `logoutPlataforma`, `listarNegocios`, `crearNegocio`, `obtenerNegocio`, `actualizarNegocio`, `desactivarNegocio`, `activarNegocio` | Consola **/platform** (login y sesión propios): alta con primer admin, edición, suspensión y reactivación. Sin datos internos de los negocios. |

### Opcionales (no se usan, y no es un error)

| Operación | Por qué no se usa |
|---|---|
| `obtenerServicio` | La lista ya trae todo lo que muestra el catálogo. |
| `obtenerProfesional` | `listarProfesionales` ya trae el horario de cada uno. |
| `obtenerCobro` | El historial ya trae cada cobro completo. |

---

## Falta

Ninguna operación del contrato: taller (spec 011) y superadmin (spec 012) ya están conectados (ver arriba).

### Pendiente de verificación (no de código)

- Correr los flujos con sesión contra la API real (`PRUEBAS.md` §2), incluida la consola `/platform` con el usuario de plataforma del backend.
- Comprobar en celular las pantallas nuevas: vehículos, órdenes, ficha de la orden y consola de negocios.

---

## Decisiones pendientes (de producto, no de código)

1. **Campos de texto de mascota y vehículo en la ficha del cliente.** Se llaman `datos.pet_name`, `datos.vehicle_model`, etc. Hoy siguen ahí aunque ya existen las pantallas de Mascotas y Vehículos. Hay que elegir entre ocultarlos, migrarlos o dejarlos.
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
