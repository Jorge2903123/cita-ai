# Cita:AI — Backend núcleo

API REST multi-tenant en **Node.js + Express 5 + TypeScript + Prisma 7 + PostgreSQL**.
Este backend cubre el núcleo del producto: autenticación, citas, clientes, servicios,
cobros, disponibilidad del staff por token/QR y confirmación de citas sin cuenta.

## Requisitos

- Node.js 22+
- npm 10+
- PostgreSQL (o la base local de Prisma: `prisma dev`)

## Puesta en marcha

```bash
cd backend
npm install
cp .env.example .env      # ajusta DATABASE_URL, JWT_SECRET y PROVISIONING_KEY
npm run db:start          # levanta Prisma Postgres local (puerto TCP 51214)
npm run db:migrate        # crea la base y aplica migraciones
npm run db:seed           # datos demo de los 3 negocios
npm run dev               # API en http://localhost:3000/api/v1
```

Verificación rápida:

```bash
curl http://localhost:3000/api/v1/health
npm run smoke             # con el servidor corriendo en otra terminal
```

> `prisma dev` levanta un PostgreSQL local. La URL TCP está en `npm run db:status`
> (por defecto `postgres://postgres:postgres@localhost:51214/...`). No uses el puerto
> HTTP `51213` como `DATABASE_URL`: ese es el endpoint de Accelerate, no SQL.

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | API con recarga en caliente (`tsx watch`) |
| `npm run build` | Compila TypeScript a `dist/` |
| `npm run start` | Ejecuta el build (`dist/src/server.js`) |
| `npm run typecheck` | Verifica tipos sin emitir |
| `npm run db:start` / `db:stop` / `db:status` | Controla Prisma Postgres local |
| `npm run db:migrate` | Aplica migraciones en desarrollo |
| `npm run db:deploy` | Aplica migraciones en entornos desplegados |
| `npm run db:seed` | Siembra los 3 negocios demo |
| `npm run db:studio` | Abre Prisma Studio |
| `npm run smoke` | Pruebas de humo HTTP contra el servidor local |

## Credenciales demo (seed)

| Usuario | Contraseña | Acceso |
| --- | --- | --- |
| `admin@citaai.com` | `Admin1234!` | Admin en `barberia-elite`, `veterinaria-petcare`, `taller-mecanico` |
| `staff@citaai.com` | `Staff1234!` | Staff en los 3 negocios (sin acceso a cobros) |

Negocios sembrados: `barberia-elite`, `veterinaria-petcare`, `taller-mecanico`.

El seed imprime en consola un enlace de confirmación y un enlace/QR de staff por negocio
**la primera vez que se ejecuta**. Si necesitas un enlace nuevo:

- Confirmación: `POST /api/v1/appointments/:id/confirmation-token`
- Staff/QR: `POST /api/v1/staff/:id/access-token`

## Configuración (`.env`)

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión PostgreSQL (TCP) |
| `SHADOW_DATABASE_URL` | Shadow DB para `prisma migrate dev` (Prisma dev usa el puerto `51215`). No se usa en producción |
| `PORT` | Puerto de la API (default `3000`) |
| `JWT_SECRET` | Firma de los tokens de sesión. Cámbialo en producción |
| `JWT_EXPIRES_IN` | Vigencia del token (default `7d`) |
| `CORS_ORIGIN` | Orígenes permitidos, separados por coma |
| `FRONTEND_URL` | Base para armar enlaces de confirmación y QR |
| `PROVISIONING_KEY` | Llave para el endpoint de alta de negocios |
| `APP_TIMEZONE` | Zona horaria por defecto (`America/Mexico_City`) |
| `STAFF_TOKEN_TTL_DAYS` | Vigencia del enlace/QR de staff |
| `CONFIRMATION_TOKEN_TTL_DAYS` | Vigencia del enlace de confirmación |

## Estructura

```
backend/
  prisma/
    schema.prisma          Modelos multi-tenant
    migrations/            SQL reproducible + constraints de aislamiento
    seed.ts                Datos demo
  scripts/smoke.ts         Pruebas HTTP end-to-end
  src/
    config/env.ts          Variables de entorno validadas
    lib/                   Prisma, errores, tokens, teléfonos, fechas, serializers
    middleware/            Auth JWT + tenant, manejo de errores
    routes/                Endpoints por recurso
    app.ts / server.ts     Express y arranque
  API_CONTRACT.md          Contrato REST compartido con frontend
```

## Decisiones de diseño

- **Aislamiento multi-tenant**: todas las tablas operativas llevan `tenant_id`; las
  relaciones críticas usan llaves foráneas compuestas `(id, tenant_id)` para que la base
  impida referencias cruzadas. Además, la API valida tenant y membresía en cada endpoint.
- **Sin RLS por ahora**: el aislamiento se garantiza en aplicación + constraints. Se puede
  agregar RLS después sin cambiar el contrato.
- **Citas**: `timestamptz` en UTC, expuestas en la zona horaria del negocio. Una restricción
  `EXCLUDE USING gist` impide citas encimadas por profesional con estados activos
  (`pending`, `confirmed`, `in_progress`), además de la validación en la API.
- **Dinero**: `NUMERIC(10,2)` en MXN; se expone como número JSON.
- **Tokens de staff y confirmación**: aleatorios, revocables y guardados solo como hash
  SHA-256. El token de staff únicamente permite editar la disponibilidad de esa persona.
- **Contraseñas**: `bcrypt` (10 rondas). Los JWT se envían como `Authorization: Bearer`.

## Pendiente del lado frontend

El contrato ya está listo, pero el frontend todavía usa mocks incluso con
`VITE_USE_MOCK_API=false` en citas, clientes, servicios, cobros y disponibilidad.
Falta:

1. Reemplazar los `TODO` de `frontend/src/api/*` por llamadas HTTP reales.
2. Crear la ruta `/t/:slug/confirm/:token`.
3. Agregar los estados `in_progress` y `no_show` al tipo de cita.
4. Cambiar el QR simulado (`?staff=id`) por `?token=...`.
5. Quitar el selector de negocios demo y el rol `customer` del login.

Ver `API_CONTRACT.md` para el detalle de cada endpoint y los adaptadores necesarios.
