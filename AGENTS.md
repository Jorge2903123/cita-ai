# AGENTS.md — Cita:AI (frontend)

Guía para agentes de código (opencode). Léela completa antes de tocar código. Si algo de aquí choca con una petición, avisa y pregunta antes de implementar.

## 1. Qué es el producto

Cita:AI es un SaaS multi-tenant de citas. Un negocio obtiene su espacio configurado, los clientes finales agendan y confirman citas por WhatsApp, y los empleados registran su disponibilidad de forma sencilla (acceso rápido por QR).

Prioridades de producto, en este orden:

1. Que un dueño de micro-negocio, **sin conocimientos técnicos**, pueda usarlo solo.
2. Que el empleado registre su disponibilidad en pocos pasos desde el celular (QR).
3. Que el cliente final confirme o cancele por WhatsApp sin crear cuenta.
4. Bajo costo y poca complejidad. No agregar dependencias pesadas sin necesidad.

## 2. Alcance de esta etapa

Estamos **cerrando el frontend** antes de integrar WhatsApp (Twilio) y el bot. El backend lo construye otra persona, así que el frontend debe quedar listo para conectarse a una API real.

**Dentro de alcance:** limpiar mocks, capa de API tipada, estados de carga/error/vacío, ficha de mascota (veterinaria), orden de servicio (taller), pantalla de confirmación por enlace, responsive en celular.

**Fuera de alcance (fase 2, no implementar):** integración de WhatsApp/Twilio, pasarela de pago (Stripe/Mercado Pago), recordatorios automáticos de vacunas, reportes, multi-sucursal, subdominios por negocio.

## 3. Stack y estructura

- React + TypeScript en `frontend/`. Una sola base de código para todos los giros.
- El comportamiento se adapta leyendo la configuración del **tenant** (color principal, vocabulario, módulos visibles, permisos) y el **rol** del usuario.
- No crear versiones separadas del frontend por giro. Se resuelve con configuración, no con copias de componentes.
- Tipos compartidos en un solo lugar (`frontend/src/types/`). No duplicar tipos dentro de componentes.

## 4. Tenants y rutas

- Cada negocio es un tenant y se accede por path: `/t/:tenantSlug/...` (ej. `/t/barberia-elite/appointments`).
- El fallback `?tenant=` existe solo para desarrollo. No debe usarse ni mostrarse en producción.
- **No** implementar subdominios por ahora.
- Cada negocio debe sentirse como su propio espacio: ninguna vista mezcla datos de varios negocios.
- Quitar de la interfaz el selector de negocios de prueba. Si se necesita cambiar de negocio durante el desarrollo, que sea solo con `?tenant=` o una variable de entorno, fuera del build de producción.

## 5. Usuarios, roles y membresías

**No guardar un `tenant_id` dentro del usuario.** Modelar así:

```
User:        id, email, name
Membership:  userId, tenantId, role   // role: 'admin' | 'staff'
```

- Un usuario puede tener varias membresías (admin en un negocio, staff en otro). En el MVP se muestra un solo negocio por URL, pero el modelo no debe impedir varios.
- El tenant activo siempre viene de la URL (`/t/:slug`). Si el usuario no tiene membresía en ese tenant, mostrar acceso denegado.
- Al iniciar sesión: si tiene una sola membresía, entrar directo; si tiene varias, mostrar selector (puede quedar como mejora simple).

Roles y acceso:

| Actor | Cómo entra | Notas |
| --- | --- | --- |
| Admin (dueño / jefe) | Correo y contraseña | Invitación por correo y recuperación de contraseña |
| Staff (empleado / mecánico / especialista) | Enlace o QR con token | Ver sección 6 |
| Cliente final | **Sin cuenta** | Enlace firmado enviado por WhatsApp; solo confirma, cancela o reprograma su cita |

El cliente final **no es un usuario con login**. Quitar el rol `customer` del flujo de inicio de sesión y del selector de roles demo, y reemplazarlo por la pantalla de confirmación por enlace (sección 7).

## 6. Disponibilidad del staff por QR

- La ruta actual `/t/:tenant/staff-availability?staff=...` es solo simulación. **No** debe identificar al trabajador solo por su id: cualquiera podría adivinarlo y cambiar su horario.
- El QR/enlace debe llevar un **token aleatorio**, revocable, y con alcance limitado a editar únicamente la disponibilidad de esa persona (no es una sesión completa).
- En el frontend: tratar el token como opaco, no decodificarlo ni guardarlo en `localStorage`; enviarlo al backend en cada petición y manejar los casos "token inválido o expirado".
- La pantalla debe funcionar bien en celular: botones grandes, pocos pasos (ver días, activar/desactivar, guardar).

## 7. Confirmación de cita por enlace (cliente)

- Crear la ruta `/t/:tenantSlug/confirm/:token`.
- Muestra el resumen de la cita (servicio, fecha, hora, negocio) y permite **confirmar**, **cancelar** o **reprogramar**.
- Maneja estados: cargando, token inválido, token expirado, cita ya confirmada/cancelada, error de red.
- Sin login, sin menú del panel. Pantalla simple, pensada para abrirse desde WhatsApp en el celular.

## 8. Capa de API y mocks

- Toda comunicación con el backend pasa por `frontend/src/api/`. Los componentes **nunca** hacen `fetch` directo ni importan datos mock.
- Cada recurso tiene funciones tipadas (`getAppointments`, `createAppointment`, `getStaffAvailability`, etc.) con una **única interfaz** y dos implementaciones intercambiables: `mock` y `http`. Se elige con `VITE_USE_MOCK_API`.
- Cambiar de mock a real debe ser solo una variable de entorno, sin tocar componentes.
- Mantener un contrato de API escrito (OpenAPI o tipos compartidos) en el repo. Es lo que revisa el compañero de backend. Si cambias un endpoint o un tipo, **actualiza el contrato en el mismo cambio**.
- No asumir el stack del backend (lenguaje, base de datos). Solo el contrato REST.
- Todas las vistas con datos remotos deben manejar **tres estados**: cargando, error (con opción de reintentar) y vacío (con guía de qué hacer). Usar un patrón uniforme (hook o librería de consultas), no manejo ad hoc en cada vista.

## 9. Seguridad

- Los permisos en el frontend solo ocultan o muestran interfaz. **No son seguridad.** El servidor valida tenant y rol en cada endpoint. No escribir lógica del frontend que dependa de eso para proteger datos.
- Nunca confiar en un `tenantId` enviado desde el cliente como autoridad. El tenant se deriva de la URL para navegación y lo valida el backend con la sesión.
- No guardar contraseñas ni tokens sensibles en `localStorage` si se puede evitar; seguir lo que defina el backend (cookies httpOnly o equivalente).

## 10. Estados de una cita

Usar siempre este ciclo y estos nombres internos (la etiqueta visible cambia según el giro):

`pending` → `confirmed` → `in_progress` → `completed`
y las salidas: `cancelled`, `no_show`.

## 11. Reglas de captura (ya existentes, mantener)

- Normalizar a mayúsculas los campos de texto clave.
- Bloquear fechas pasadas al agendar.
- El servicio se elige de un catálogo.
- La hora de término se calcula con la duración promedio del servicio.
- Teléfonos: guardar en formato **E.164** (`+52...`). Validar y normalizar en el formulario. Es la llave para WhatsApp y evita duplicar clientes.
- Consentimiento: el registro de un cliente incluye un campo de opt-in para recibir mensajes por WhatsApp.

## 12. Vocabulario dinámico por giro

Los textos visibles salen de la configuración del tenant, no se escriben a mano en los componentes.

| Concepto interno | Veterinaria | Taller mecánico |
| --- | --- | --- |
| customer | Tutor / Dueño | Propietario |
| subject (lo que se atiende) | Mascota | Vehículo |
| appointment | Consulta | Ingreso / Reserva |
| staff | Veterinario / Especialista | Mecánico |
| billing | Cobro | Cobro |

## 13. Giro: veterinaria (`veterinaria-petcare`)

- **Ficha de mascota** (`Pet`): nombre, especie, raza, fecha de nacimiento y tutores.
- Una mascota puede tener **varios tutores** (relación muchos a muchos).
- La ficha tiene tres secciones: **visitas**, **vacunas/aplicaciones** y **notas clínicas básicas**.
- Cada vacuna/aplicación guarda fecha y **fecha de próxima dosis** (aunque los recordatorios automáticos sean fase 2).
- Desde una cita se abre la ficha de la mascota; al completar la cita se puede registrar la visita.
- Las notas clínicas son datos sensibles: mostrarlas solo a roles autorizados y nunca en la pantalla de confirmación del cliente.

## 14. Giro: taller mecánico (`taller-mecanico`)

Se asume un taller chico: dueño o jefe de taller (admin) y mecánicos (staff).

- **Vehículo** (`Vehicle`): placa, marca, modelo, año, kilometraje, propietario.
- **Orden de servicio** con estados: `received` → `diagnosis` → `quoted` → `in_repair` → `ready` → `delivered`.
- Líneas de la orden separadas en **refacciones** y **mano de obra**, con total.
- Cobro con **anticipo y saldo**. Solo se registra el pago (sin pasarela).
- Desde el ingreso del vehículo se crea la orden; el mecánico asignado actualiza el estado.

## 15. Cobros

Solo **registrar** pagos: estado, método, monto. Sin pasarela de pago en esta etapa.

## 16. UX para dueños sin conocimientos técnicos

- Estados vacíos con guía clara ("Aún no tienes servicios. Agrega el primero").
- Mensajes de error en lenguaje simple, sin códigos ni jerga técnica.
- Un negocio nuevo debe poder configurarse solo: alta de servicios y de trabajadores en pocos pasos.
- Diseñar y probar **primero en celular**. Revisar todas las vistas en ancho de teléfono.
- No dejar datos de prueba ni elementos de depuración visibles en pantalla.

## 17. Cómo trabajar

- Una tarea a la vez. Antes de cambios grandes, resume el plan en pocas líneas.
- Cambios pequeños y revisables. No refactorizar archivos que no tienen relación con la tarea.
- Si falta una decisión de producto, **pregunta**; no la inventes.
- Cuando termines una tarea, informa: qué cambió, qué archivos tocaste y qué quedó pendiente.

## 18. Definición de "listo" para el frontend

- [ ] Ningún componente importa mocks directamente; el cambio mock/real es una variable de entorno.
- [ ] Selector de negocios de prueba fuera del build de producción.
- [ ] Capa de API tipada, con contrato escrito y compartido con backend.
- [ ] Todas las vistas con datos remotos manejan carga, error y vacío.
- [ ] Veterinaria con ficha de mascota; taller con orden de servicio.
- [ ] Ruta de confirmación por enlace (`/t/:slug/confirm/:token`) funcionando.
- [ ] Acceso del staff por QR con token (no por id).
- [ ] Modelo de usuario con membresías, sin `tenant_id` dentro del usuario.
- [ ] Teléfonos en E.164 y campo de consentimiento.
- [ ] Revisado en celular.