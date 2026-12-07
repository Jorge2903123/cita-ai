# Contrato de Integración Backend — Cita:AI

Documento técnico de referencia basado en `frontend/src/api/contracts.ts` para implementar y validar los endpoints del backend contra el cliente React/TypeScript.

---

## 1. Configuración Base, Entorno y CORS

* **URL Base en Frontend:** Configurable mediante `VITE_API_URL` (ejemplo: `http://localhost:8000/api/v1`).
* **Modo de integración:** Al establecer `VITE_USE_MOCK_API=false`, el frontend desactiva los datos simulados y dirige todas las peticiones HTTP a `src/api/client.ts`.
* **Política CORS requerida:**
  * **Orígenes permitidos:** `http://localhost:5173` (desarrollo) y dominio de producción.
  * **Métodos permitidos:** `GET, POST, PUT, PATCH, DELETE, OPTIONS`.
  * **Cabeceras permitidas (`Access-Control-Allow-Headers`):** `Authorization, Content-Type, X-Tenant-Id, X-Tenant-Slug`.

---

## 2. Autenticación, Multi-Tenancy y Control de Roles

### Cabeceras en rutas protegidas
En toda petición autenticada, `apiClient` adjunta automáticamente:
* `Authorization: Bearer <token>`
* `X-Tenant-Id: <tenant_id>` (ej. `barberia-elite`, `veterinaria-petcare`, `taller-mecanico`)
* `X-Tenant-Slug: <tenant_slug>`

### Reglas de aislamiento y permisos (`UserRole`)
* Roles soportados: `"admin" | "staff"`.
* Todas las consultas y mutaciones deben filtrarse estrictamente por el `tenant_id` validado contra las membresías del usuario autenticado.
* **Restricción en Caja (`billing`):** Solo usuarios con rol `admin` pueden crear cobros o cambiar su estado (`paid` / `cancelled`). Si un usuario `staff` intenta ejecutar estas mutaciones, el backend debe responder `403 Forbidden`.
* **Excepción de rutas públicas:** Los endpoints de confirmación pública por token (`/confirm/:token`) **no** envían `Authorization` ni `X-Tenant-Id`; el backend debe resolver tanto el negocio como la cita únicamente a partir del `token`.

---

## 3. Convención de Datos, Envelopes y Errores

### Serialización (`snake_case` vs `camelCase`)
* **Respuestas del backend (DTOs):** Deben devolverse en **`snake_case`**. El frontend ya incluye adaptadores (`adapt*Dto`) en `src/api/contracts.ts` para convertirlos a `camelCase`.
* **Reglas de formato:**
  * Fechas: `YYYY-MM-DD` (ISO local).
  * Horas: `HH:mm` (formato 24 horas).
  * Montos monetarios (`price_mxn`, `amount_mxn`): enteros en MXN.
  * Textos operativos: el frontend normaliza nombres, conceptos y notas en `MAYÚSCULAS`.

### Estructura de respuesta exitosa (`ApiEnvelope<T>`)
```json
{
  "data": {},
  "message": "Operación realizada correctamente",
  "meta": {
    "page": 1,
    "per_page": 20,
    "total": 45,
    "total_pages": 3
  }
}
```
*(El objeto `meta` aplica únicamente en listados paginados).*

### Estructura de error estándar (`ApiErrorPayload`)
```json
{
  "code": "VALIDATION_ERROR",
  "message": "Mensaje legible que se mostrará directamente al usuario en la interfaz.",
  "details": {
    "campo": ["Detalle específico de validación"]
  }
}
```

---

## 4. Especificación por Módulo

### 4.1 Bootstrap del Workspace
Inicializa la aplicación cargando la configuración del negocio, tema visual, módulos habilitados, diccionario de etiquetas dinámicas por giro y sesión activa.
* **Parámetros de entrada (`BootstrapRequest`):** `tenantSlug` (requerido), `token` (opcional).
* **Respuesta (`BootstrapResponse`):** Incluye `tenant` (id, slug, nombre, tema/colores, `modules[]`, diccionario `labels`), `user` y `role`.

### 4.2 Autenticación y Membresías

| Operación | Payload de entrada | DTO de respuesta |
| :--- | :--- | :--- |
| **Login** | `{ "email": "string", "password": "string" }` | `AuthSession` (`token`, `user`, `tenant`, `role`) |
| **Perfil y membresías** | *Sin cuerpo (usa `Authorization`)* | `SessionMeResponse`: `{ "user": AuthUser, "memberships": TenantMembership[] }` |
| **Cambiar de negocio** | `{ "tenant_id": "string" }` | `AuthSession` actualizado para el nuevo tenant |

**Estructura `TenantMembership`:**
```json
{
  "tenant_id": "barberia-elite",
  "tenant_slug": "barberia-elite",
  "tenant_name": "Barbería Elite",
  "role": "admin",
  "is_default": true
}
```

### 4.3 Citas / Agenda (`appointments`)
* **Filtros de listado (`ListAppointmentsRequest`):** `date?`, `from?`, `to?`, `status?`, `professionalName?`.
* **Estados válidos (`AppointmentStatus`):** `"pending" | "confirmed" | "completed" | "cancelled"`.
* **DTO de respuesta (`AppointmentDto`):**
```json
{
  "id": "apt-101",
  "date": "2026-12-06",
  "start": "10:00",
  "end": "10:45",
  "customer_name": "JORGE RAMÍREZ",
  "service_name": "CORTE + BARBA",
  "professional_name": "MARCO DÍAZ",
  "status": "confirmed",
  "note": "CLIENTE FRECUENTE"
}
```
* **Payloads de mutación:**
  * **Crear:** `date`, `start`, `end`, `customerName`, `serviceName`, `professionalName`, `status?` (default `"pending"`), `note?`.
  * **Editar:** Mismos campos opcionales.
  * **Cambiar estado:** `{ "status": AppointmentStatus, "note"?: "string" }`.

### 4.4 Clientes / Pacientes / Vehículos (`customers`)
* **Filtros de listado (`ListCustomersRequest`):** `search?`, `page?`, `perPage?`.
* **DTO de respuesta (`CustomerDto`):**
```json
{
  "id": "cust-201",
  "name": "CARLOS MENDOZA",
  "phone": "55 1234 5678",
  "email": "carlos@ejemplo.com",
  "last_visit": "2026-12-01",
  "notes": "PREFIERE HORARIO MATUTINO",
  "metadata": {
    "petName": "MAX",
    "breed": "LABRADOR"
  }
}
```
*(Nota: `metadata` es un objeto clave-valor `Record<string, string>` dinámico según el giro del negocio).*
* **Payloads de mutación:** `name`, `phone`, `email?`, `lastVisit?`, `notes?`, `metadata`.

### 4.5 Servicios (`services`)
* **Filtros de listado (`ListServicesRequest`):** `activeOnly?` (boolean), `category?`, `search?`.
* **DTO de respuesta (`ServiceDto`):**
```json
{
  "id": "srv-301",
  "name": "CORTE CLÁSICO",
  "category": "CORTE",
  "duration_min": 40,
  "price_mxn": 180,
  "active": true,
  "description": "INCLUYE LAVADO Y PEINADO"
}
```
* **Payloads de mutación:**
  * **Crear / Editar:** `name`, `category`, `durationMin`, `priceMxn`, `active?`, `description?`.
  * **Activar / Desactivar:** `{ "active": boolean }`.

### 4.6 Caja / Cobros (`billing`)
* **Filtros de listado (`ListPaymentsRequest`):** `date?`, `method?`, `status?`.
* **Enums válidos:**
  * `PaymentMethod`: `"cash" | "card" | "transfer"`
  * `PaymentStatus`: `"paid" | "pending" | "cancelled"`
* **DTO de respuesta (`PaymentDto`):**
```json
{
  "id": "pay-401",
  "date": "2026-12-06",
  "concept": "CORTE + BARBA",
  "customer_name": "JORGE RAMÍREZ",
  "method": "card",
  "status": "paid",
  "amount_mxn": 280
}
```
* **DTO de resumen diario opcional (`BillingSummaryDto`):**
```json
{
  "date": "2026-12-06",
  "total_paid_mxn": 1450,
  "paid_count": 5,
  "pending_count": 2,
  "by_method": {
    "cash": 650,
    "card": 520,
    "transfer": 280
  }
}
```
* **Payloads de mutación (solo rol `admin`):**
  * **Registrar cobro:** `date`, `concept`, `customerName`, `method`, `status?`, `amountMxn`.
  * **Actualizar estado:** `{ "status": PaymentStatus }`.

### 4.7 Disponibilidad del Equipo y QR (`staff-availability`)
* **Filtros de listado (`ListStaffAvailabilityRequest`):** `status?`, `dayOfWeek?` (`0` = Domingo a `6` = Sábado).
* **Estados válidos (`StaffAvailabilityStatus`):** `"available" | "break" | "off"`.
* **DTO de respuesta (`StaffAvailabilityDto`):**
```json
{
  "id": "stf-501",
  "name": "MARCO DÍAZ",
  "role_label": "BARBERO SENIOR",
  "active_days": [1, 2, 3, 4, 5, 6],
  "start": "09:00",
  "end": "18:00",
  "status": "available"
}
```
* **Payload de guardado (`SaveStaffAvailabilityRequest`):** `{ "items": StaffAvailability[] }`.
* **DTO de QR público opcional (`PublicBookingQrDto`):**
```json
{
  "tenant_slug": "barberia-elite",
  "tenant_name": "Barbería Elite",
  "booking_url": "[https://app.citaai.com/t/barberia-elite/staff-availability?staff=stf-501](https://app.citaai.com/t/barberia-elite/staff-availability?staff=stf-501)",
  "qr_svg_data_url": "data:image/svg+xml;base64,...",
  "expires_at": "2026-12-31T23:59:59Z"
}
```

### 4.8 Confirmación de Cita por Enlace Público (Sin Sesión)
Rutas públicas consumidas por `/confirm/:token` sin cabeceras de autenticación.

* **Consulta por token (`GET`):** Recibe `token` y responde con `PublicAppointmentConfirmationDto`:
```json
{
  "token": "demo-confirm-token",
  "tenant_slug": "barberia-elite",
  "tenant_name": "Barbería Elite",
  "appointment_id": "apt-102",
  "date": "2026-12-06",
  "start": "11:00",
  "end": "11:30",
  "customer_name": "PEDRO SÁNCHEZ",
  "service_name": "AFEITADO TRADICIONAL",
  "professional_name": "IVÁN LÓPEZ",
  "status": "pending",
  "can_confirm": true,
  "can_cancel": true
}
```
* **Confirmar asistencia:**
  * **Payload:** `{ "token": "string", "customerNote"?: "string" }`
  * **Respuesta:** `PublicAppointmentConfirmationDto` actualizado (`status: "confirmed"`, `can_confirm: false`).
* **Cancelar cita:**
  * **Payload:** `{ "token": "string", "reason"?: "string" }`
  * **Respuesta:** `PublicAppointmentConfirmationDto` actualizado (`status: "cancelled"`, `can_confirm: false`, `can_cancel: false`).

---

## 5. Comportamiento del Frontend ante Códigos HTTP

| Código HTTP | Cuándo debe devolverlo el Backend | Reacción en la UI del Frontend |
| :--- | :--- | :--- |
| **`200` / `201`** | Operación exitosa | Actualiza estado local y cierra modales activos. |
| **`400` / `422`** | Error de validación o regla de negocio (ej. horario ocupado, token ya usado) | Muestra `message` en alerta roja dentro del formulario o vista sin perder datos capturados. |
| **`401`** | Token ausente, inválido o expirado | Dispara el evento `citaai:unauthorized`, limpia la sesión y redirige a `/login`. |
| **`403`** | Usuario autenticado sin permisos (ej. `staff` operando en Caja) | Bloquea la acción y muestra notificación de permisos insuficientes. |
| **`404`** | Recurso inexistente o token de confirmación inválido/expirado | Muestra `ErrorState` indicando que el recurso o enlace no está disponible. |
| **`500`** | Excepción no controlada en servidor | Renderiza `ErrorState` con botón **Reintentar** para volver a disparar la petición. |

---

## 6. Checklist QA de Integración (Frontend ↔ Backend)

1. **Bootstrap y multi-tenancy:** Iniciar sesión con un usuario que tenga múltiples membresías, alternar de negocio y comprobar que `X-Tenant-Id` cambie dinámicamente y cargue los datos, colores y etiquetas del tenant seleccionado.
2. **Permisos por rol (`admin` vs `staff`):** Iniciar sesión como `staff`, intentar crear o cancelar un cobro vía API y verificar respuesta `403`.
3. **Ciclo completo de cita y confirmación pública:** Crear una cita en agenda -> obtener su `token` -> abrir `/confirm/:token` en ventana de incógnito (sin token Bearer) -> confirmar asistencia -> recargar la agenda y verificar que la cita cambió a `confirmed`.
4. **Expiración de sesión (`401`):** Enviar un `Authorization` inválido o expirado y confirmar la limpieza de sesión y redirección automática a `/login`.
5. **Validaciones de negocio (`400`/`422`):** Intentar agendar en un horario no permitido o con datos inválidos y comprobar que el frontend muestre el `message` devuelto por el backend.