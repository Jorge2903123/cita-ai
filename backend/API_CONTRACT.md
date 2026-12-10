# Contrato de API — Cita:AI

Base: `/api/v1` (ej. `http://localhost:3000/api/v1`).

Todas las respuestas son JSON. Los errores usan:

```json
{ "message": "Texto para mostrar al usuario.", "code": "CODIGO_OPCIONAL" }
```

El frontend lee `message`; no dependas de códigos internos.

## Autenticación y tenant

- Sesión: `Authorization: Bearer <access_token>`.
- Negocio activo: `X-Tenant-Slug: <slug>` (el frontend también envía `X-Tenant-Id` con el mismo valor).
- El slug de la URL (`/t/:tenantSlug/...`) es la autoridad para navegación. El backend valida
  la membresía del usuario contra ese slug en cada petición.
- En las respuestas de bootstrap, `tenant_id` es el **slug** del negocio para compatibilidad
  con el frontend actual.
- Roles internos: `ADMIN` y `STAFF`; se exponen como `admin` y `staff`.
- El cliente final **no** inicia sesión: usa enlaces con token.

## Salud

`GET /health` → `{ "status": "ok", "database": "up" }`

## Auth

### `POST /auth/login`

Headers: `X-Tenant-Slug`.

```json
{ "email": "admin@citaai.com", "password": "Admin1234!" }
```

Respuesta `200`:

```json
{
  "access_token": "jwt...",
  "user": {
    "id": "uuid",
    "name": "Ana Martínez",
    "email": "admin@citaai.com",
    "role": "admin",
    "tenant_id": "barberia-elite"
  }
}
```

Errores: `401` credenciales incorrectas, `404` negocio inexistente.

### `GET /auth/me`

Requiere auth + tenant. Devuelve `{ "user": { ... } }`.

### `GET /auth/memberships`

Requiere solo el Bearer token (sin tenant). Devuelve:

```json
{
  "memberships": [
    { "tenant_id": "barberia-elite", "tenant_name": "Barbería Elite", "role": "admin" }
  ]
}
```

## Bootstrap

### `GET /bootstrap/:slug`

Público. Opcionalmente acepta Bearer + `X-Tenant-Slug` para incluir sesión.

```json
{
  "tenant": {
    "tenant_id": "barberia-elite",
    "slug": "barberia-elite",
    "name": "Barbería Elite",
    "business_type": "barbershop",
    "theme": { "primary": "#1E3A5F", "secondary": "#0F172A", "accent": "#3B6A97" },
    "modules": ["appointments", "customers", "services", "billing", "staff-availability"],
    "labels": { "customer": "Cliente", "appointment": "Cita" },
    "role_permissions": {
      "admin": { "modules": ["..."], "actions": ["read", "create", "update", "delete", "manage"] },
      "staff": { "modules": ["..."], "actions": ["read", "create", "update"] }
    },
    "metadata_fields": [{ "key": "style", "label": "Estilo habitual" }]
  },
  "session": { "access_token": "jwt...", "user": { "..." } }
}
```

`session` solo aparece si hay un token válido con membresía. `business_type`:
`barbershop | veterinary | auto_repair | clinic | beauty_salon | other`.

`metadata_fields` es adicional al tipo actual del frontend; sirve para construir los campos
dinámicos de la ficha de cliente/mascota/vehículo.

## Citas

Estados: `pending | confirmed | in_progress | completed | cancelled | no_show`.
Transiciones válidas:

- `pending → confirmed | cancelled | no_show`
- `confirmed → in_progress | completed | cancelled | no_show`
- `in_progress → completed | cancelled | no_show`
- `completed`, `cancelled`, `no_show` son finales.

### `GET /appointments`

Query: `date=AAAA-MM-DD`, `from`, `to`, `status`, `staffId`.
Respuesta: arreglo de citas.

```json
[
  {
    "id": "uuid",
    "date": "2026-12-08",
    "start": "09:00",
    "end": "09:40",
    "customerName": "Luis Herrera",
    "serviceName": "Corte clásico",
    "professionalName": "Marco Díaz",
    "status": "completed",
    "note": "Fade medio",
    "customerId": "uuid",
    "serviceId": "uuid",
    "staffId": "uuid",
    "startsAt": "2026-12-08T15:00:00.000Z",
    "endsAt": "2026-12-08T15:40:00.000Z"
  }
]
```

### `POST /appointments`

```json
{
  "date": "2026-12-09",
  "start": "12:00",
  "serviceId": "uuid",
  "staffId": "uuid",
  "customerId": "uuid",
  "note": "Opcional",
  "status": "pending"
}
```

Alternativa sin `customerId`: enviar `customerName` + `customerPhone` (se crea o reutiliza por
teléfono E.164). `status` solo admite `pending` o `confirmed` al crear.

Respuesta `201`: cita + `confirmation_token` + `confirmation_url`.

Errores:
- `409 APPOINTMENT_OVERLAP` si el profesional ya tiene una cita activa en ese horario.
- `422 PAST_DATE` / `PAST_TIME` si la fecha/hora ya pasó.
- `404` si servicio, profesional o cliente no pertenecen al tenant.

La hora de fin se calcula con `service.durationMin`.

### `GET /appointments/:id`

Devuelve una cita. `404` si no pertenece al tenant.

### `PATCH /appointments/:id`

Campos opcionales: `date`, `start`, `serviceId`, `staffId`, `customerId`, `note`, `status`.
Reprogramar vuelve a validar choques de horario. Cambiar de estado respeta las transiciones.

### `POST /appointments/:id/status`

```json
{ "status": "completed" }
```

Al pasar a `completed` se actualiza `lastVisit` del cliente.

### `DELETE /appointments/:id`

Cancela la cita (no borra el historial). `204`.

### `POST /appointments/:id/confirmation-token`

Genera un enlace nuevo de confirmación. `201`:

```json
{
  "confirmation_token": "opaco",
  "confirmation_url": "http://localhost:5173/t/barberia-elite/confirm/opaco",
  "expires_at": "2027-01-07T..."
}
```

## Clientes

Campos: `id`, `name`, `phone` (E.164), `email?`, `lastVisit` (`AAAA-MM-DD` o `null`),
`notes?`, `metadata` (`Record<string, string>`), `whatsappOptIn`, `createdAt`.

- `GET /customers?search=texto&limit=200`
- `GET /customers/:id`
- `POST /customers` → `201`
- `PATCH /customers/:id`
- `DELETE /customers/:id` → `204` (solo admin)

Crear:

```json
{
  "name": "Luis Herrera",
  "phone": "55 1020 3344",
  "email": "luis@mail.com",
  "notes": "Prefiere citas matutinas",
  "metadata": { "style": "Fade medio" },
  "whatsappOptIn": true
}
```

El teléfono se normaliza a E.164 (`+525510203344`). Si llegan 10 dígitos se asume `+52`.
El teléfono es único por tenant.

## Servicios

Campos: `id`, `name`, `category`, `durationMin`, `priceMxn` (número), `active`, `description?`.

- `GET /services?includeInactive=true|false`
- `POST /services` → `201`
- `PATCH /services/:id`
- `DELETE /services/:id` → `204` (solo admin; desactiva el servicio)

```json
{
  "name": "Corte clásico",
  "category": "Corte",
  "durationMin": 40,
  "priceMxn": 180,
  "active": true,
  "description": "Corte con tijera y máquina"
}
```

## Cobros (solo admin)

Campos: `id`, `date` (`AAAA-MM-DD`), `concept`, `customerName`, `method`
(`cash | card | transfer`), `status` (`paid | pending | cancelled`), `amountMxn`,
`customerId?`, `appointmentId?`.

- `GET /payments?date=...&from=...&to=...&status=...&method=...`
- `POST /payments` → `201`
- `PATCH /payments/:id`
- `DELETE /payments/:id` → `204` (marca `cancelled`)
- `GET /payments/summary?date=AAAA-MM-DD`

```json
{
  "date": "2026-12-08",
  "totalPaidMxn": 460,
  "totalPendingMxn": 430,
  "totalCancelledMxn": 0,
  "count": 4
}
```

- `GET /payments/methods?date=AAAA-MM-DD`

```json
{ "date": "2026-12-08", "cashMxn": 150, "cardMxn": 280, "transferMxn": 0, "totalMxn": 430 }
```

## Staff

Campos: `id`, `name`, `roleLabel`, `phone?`, `active`, `activeDays` (0=Dom…6=Sáb),
`start`, `end`, `status` (`available | break | off`).

- `GET /staff`
- `GET /staff/:id`
- `POST /staff` (solo admin) → `201`
- `PATCH /staff/:id` (solo admin)
- `POST /staff/:id/access-token` (solo admin) → `201`

```json
{
  "id": "uuid",
  "token": "opaco",
  "url": "http://localhost:5173/t/barberia-elite/staff-availability?token=opaco",
  "expires_at": "2027-01-07T..."
}
```

- `GET /staff/:id/access-tokens` (solo admin): metadata, nunca el token en claro.
- `DELETE /staff/access-tokens/:tokenId` (solo admin): revoca el enlace. `204`.

## Disponibilidad pública del staff (sin login)

El token es opaco, revocable y solo permite editar la disponibilidad de esa persona.
No se debe guardar en `localStorage`.

### `GET /public/staff-availability/:token`

```json
{
  "tenant": { "tenant_id": "barberia-elite", "name": "Barbería Elite" },
  "staff": { "id": "uuid", "name": "Marco Díaz", "roleLabel": "Barbero", "activeDays": [1,2,3,4,5,6], "start": "09:00", "end": "18:00", "status": "available" },
  "expires_at": "2027-01-07T..."
}
```

### `PUT /public/staff-availability/:token`

```json
{ "activeDays": [1,2,3,4,5], "start": "10:00", "end": "17:00", "status": "break" }
```

Todos los campos son opcionales; al menos uno es obligatorio. Respuesta: staff actualizado.

Errores: `404` token inválido, `410 TOKEN_EXPIRED` / `TOKEN_REVOKED`.

## Confirmación pública de cita (sin login)

### `GET /public/appointments/:token`

```json
{
  "business": { "tenant_id": "barberia-elite", "name": "Barbería Elite", "timezone": "America/Mexico_City", "theme": { "..." } },
  "appointment": {
    "id": "uuid",
    "date": "2026-12-08",
    "start": "11:00",
    "end": "11:30",
    "customerName": "Pedro Sánchez",
    "serviceName": "Afeitado tradicional",
    "professionalName": "Iván López",
    "status": "pending",
    "note": null
  },
  "actions": { "canConfirm": true, "canCancel": true, "canReschedule": true }
}
```

### `POST /public/appointments/:token/confirm`

`200` con el resumen actualizado. Si ya estaba confirmada, agrega `"already": true`.
Si está cancelada/completada: `409`.

### `POST /public/appointments/:token/cancel`

`200` con el resumen actualizado. Idempotente si ya estaba cancelada.

### `POST /public/appointments/:token/reschedule`

```json
{ "date": "2026-12-10", "start": "16:00" }
```

Valida choques de horario y que la fecha sea futura. La cita vuelve a `pending`.
Respuesta: resumen + `"rescheduled": true`.

Errores de token: `404` inválido, `410 TOKEN_EXPIRED` / `TOKEN_REVOKED`.

## Provisioning de negocios

Requiere header `X-Provisioning-Key: <PROVISIONING_KEY>`.

### `POST /provisioning/tenants`

```json
{
  "slug": "mi-negocio",
  "name": "Mi Negocio",
  "businessType": "barbershop",
  "adminEmail": "dueno@minegocio.com",
  "adminName": "Dueño",
  "adminPassword": "ContraseñaSegura1!"
}
```

Crea tenant + admin + membresía + servicios base del giro. `201`.

### `GET /provisioning/tenants`

Lista los negocios (misma llave).

### `DELETE /provisioning/tenants/:slug`

Borra el negocio y todo su contenido en cascada. `204`. Úsalo solo en desarrollo/pruebas.

## Adaptadores necesarios en el frontend

| Función actual | Endpoint real |
| --- | --- |
| `fetchBootstrap` | `GET /bootstrap/:slug` |
| `loginWithPassword` | `POST /auth/login` |
| `listAppointments` | `GET /appointments` |
| crear/editar cita | `POST /appointments`, `PATCH /appointments/:id` |
| `listCustomers` | `GET /customers` |
| `listServices` | `GET /services` |
| `listPayments` | `GET /payments` |
| `listStaffAvailability` | `GET /staff` |
| `loadStaffAvailability` | `GET /public/staff-availability/:token` |
| `saveStaffAvailability` | `PUT /public/staff-availability/:token` |
| confirmación de cita | `GET/POST /public/appointments/:token/...` |
| alta de negocio | `POST /provisioning/tenants` |

Diferencias de tipos a resolver:

- El tipo `Appointment` del frontend debe aceptar `in_progress` y `no_show`.
- `CustomerRecord.lastVisit` hoy es `string`; la API puede devolver `null`.
- El frontend enviaba `?staff=<id>`; ahora debe usar `?token=<opaco>`.
- `tenant_id` sigue siendo el slug; no cambiar las rutas.
