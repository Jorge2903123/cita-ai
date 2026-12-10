# Guía de pruebas del dashboard con la API real

Esta guía sirve para comprobar, con datos reales en el backend, que el dashboard se comporta como se diseñó. Primero se crea un negocio de prueba, luego se recorre cada módulo con casos concretos. Cada caso dice qué hacer y qué **debe** pasar. Si pasa otra cosa, es un error: anótalo como se explica al final.

Contexto del diseño: [`brief.md`](brief.md). Operaciones conectadas y reglas del contrato: [`docs/api/README.md`](docs/api/README.md).

---

## 0. Antes de empezar

### Lo que tiene que estar corriendo

| Pieza | Cómo comprobarlo |
|---|---|
| PostgreSQL 15 y Redis 7 | `docker compose up -d` en el repo del backend. **Sin Redis el login responde 500.** |
| API (backend) | `python -m uvicorn main:app --port 8000` en el repo del backend. Aplica las migraciones al arrancar. |
| Front con la API real | Ver abajo. |

### Configura el front para la API real

Crea `frontend/.env.local` (no se sube al repo):

```bash
VITE_USE_MOCK_API=false
VITE_API_PROXY_TARGET=http://localhost:8000
VITE_DEFAULT_TENANT=barberia-prueba
```

Después corre `npm install` (hay una dependencia nueva, `qrcode`) y luego `npm run dev`. Abre http://localhost:5173.

Vite reenvía `/api` al backend, así que no hace falta configurar CORS.

### Un ajuste en el `.env` del backend

El QR del profesional apunta a `{PUBLIC_APP_URL}/p/{token}` y el enlace de la cita a `{PUBLIC_APP_URL}/c/{token}`. Para que abran el front de desarrollo:

```bash
PUBLIC_APP_URL=http://localhost:5173
```

Reinicia la API después de cambiarlo.

### Herramientas

Los comandos de esta guía son para **Git Bash** (viene con Git para Windows), macOS o Linux. Si usas PowerShell, escribe `curl.exe` en lugar de `curl` y cuida las comillas del JSON. Lo más fácil es usar Git Bash.

> **Ojo con la sesión única.** El backend deja **una sesión por usuario**: si inicias sesión con el mismo usuario en `curl` o en otro navegador, la sesión anterior se cierra en su siguiente acción. Es intencional (ver el caso 1.5). Haz los pasos con `curl` **antes** de entrar al navegador, o vuelve a iniciar sesión después.

---

## 1. Crear datos reales

El front no crea usuarios de plataforma ni negocios desde el dashboard del negocio. Los negocios se dan de alta desde la consola `/platform` (o con `curl`, como aquí); los accesos del equipo, desde el dashboard ("Disponibilidad → Accesos"). Todo lo demás se captura desde el dashboard, y eso ya es parte de la prueba.

### 1.1 Variables

```bash
API=http://localhost:8000/api/v1
# Contraseña del superadmin: PLATFORM_ADMIN_PASSWORD del .env del backend (pídesela a quien levanta la API).
PLATFORM_PASS='la-contraseña-del-superadmin'
token() { sed -E 's/.*"accessToken":"([^"]+)".*/\1/'; }
```

### 1.2 Entrar como superadmin

```bash
PT=$(curl -s -X POST $API/platform/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"usuario\":\"superadmin\",\"password\":\"$PLATFORM_PASS\"}" | token)
echo $PT   # debe imprimir un token largo (eyJ...)
```

Los mismos pasos 1.3 y 1.4 se pueden hacer desde la consola del front en http://localhost:5173/platform (login y "Dar de alta negocio"). El `curl` sigue sirviendo para preparar datos sin abrir el navegador.

### 1.3 Crear dos negocios

Una barbería (el negocio principal de la prueba) y una veterinaria (para probar el vocabulario por giro y el aislamiento entre negocios). Cada negocio nace con su primer admin.

```bash
curl -s -X POST $API/platform/negocios -H "Authorization: Bearer $PT" -H "Content-Type: application/json" -d '{
  "slug": "barberia-prueba", "nombre": "Barberia Prueba", "giro": "barberia", "zonaHoraria": "America/Mexico_City",
  "admin": { "nombres": "Ana", "apellidos": "Prueba", "correo": "admin@barberia-prueba.mx", "password": "Prueba.2026" }
}'

curl -s -X POST $API/platform/negocios -H "Authorization: Bearer $PT" -H "Content-Type: application/json" -d '{
  "slug": "vet-prueba", "nombre": "Vet Prueba", "giro": "veterinaria", "zonaHoraria": "America/Mexico_City",
  "admin": { "nombres": "Sofia", "apellidos": "Prueba", "correo": "admin@vet-prueba.mx", "password": "Prueba.2026" }
}'
```

Cada uno debe responder `201` con el negocio (`"activo": true`). Si el slug ya existe, responde `409 SLUG_DUPLICADO`: usa otro slug.

Giros válidos: `barberia`, `salon`, `veterinaria`, `taller`, `consultorio` y `otro`.

### 1.4 Capturar el catálogo y el equipo desde el dashboard

Entra a http://localhost:5173/t/barberia-prueba con `admin@barberia-prueba.mx` / `Prueba.2026` y captura lo siguiente. Los casos de la sección 2 explican qué revisar en cada pantalla.

**Servicios** (menú Servicios → "Nuevo servicio"):

| Nombre | Categoría | Duración | Precio |
|---|---|---|---|
| CORTE CLÁSICO | CORTE | 40 | 180 |
| CORTE + BARBA | COMBO | 60 | 280 |
| VALORACIÓN | *(vacía)* | 15 | 0 |
| TINTE | COLOR | 60 | 350 |

**Equipo** (menú Disponibilidad → "Agregar profesional"):

| Nombre | Puesto | Días | Horario |
|---|---|---|---|
| MARCO DÍAZ | BARBERO | LUN a SÁB | 09:00 a 18:00 |
| IVÁN LÓPEZ | BARBERO | LUN a VIE | 10:00 a 19:00 |

**Clientes** (menú Clientes → "Registrar cliente"):

| Nombre | Teléfono | WhatsApp |
|---|---|---|
| LUIS HERRERA | 55 1234 5678 | Sí |
| JORGE RAMÍREZ | 55 8765 4321 | No |
| PEDRO SÁNCHEZ | +1 415 555 0100 | Sí |

### 1.5 Crear un usuario staff y ligarlo a su profesional

Desde el dashboard, como admin: **Disponibilidad** → elige a MARCO DÍAZ → sección "Acceso al sistema" → **Dar acceso**.

| Campo | Valor |
|---|---|
| Nombre | MARCO |
| Apellidos | DÍAZ |
| Correo | marco@barberia-prueba.mx |
| Contraseña inicial | Marco.2026 |

Al guardar, la sección muestra a MARCO ligado. En la pestaña **Accesos** aparece como "Equipo" con "Profesional: MARCO DÍAZ".

<details>
<summary>Alternativa con curl</summary>

Este login cierra la sesión del admin en el navegador: después tendrás que volver a entrar.

```bash
AT=$(curl -s -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"slug":"barberia-prueba","email":"admin@barberia-prueba.mx","password":"Prueba.2026"}' | token)
curl -s -X POST $API/usuarios -H "Authorization: Bearer $AT" -H "Content-Type: application/json" \
  -d '{"nombres":"Marco","apellidos":"Diaz","correo":"marco@barberia-prueba.mx","password":"Marco.2026","rol":"staff"}'
curl -s $API/profesionales -H "Authorization: Bearer $AT"
# Cambia 1 (profesional) y 2 (usuario) por los ids reales:
curl -s -X PATCH $API/profesionales/1 -H "Authorization: Bearer $AT" -H "Content-Type: application/json" \
  -d '{"usuarioId": 2}'
```
</details>

**Sin este paso, el staff no puede usar la agenda:** el backend responde `409 PROFESIONAL_NO_LIGADO`.

---

## 2. Casos de prueba

Marca cada caso como ✅ o ❌. Los títulos de las pantallas cambian según el giro: en la veterinaria "Cliente" puede decir "Tutor" o "Paciente". Es intencional.

### 2.1 Arranque y login

| # | Haz esto | Debe pasar |
|---|---|---|
| 1.1 | Abre http://localhost:5173/t/barberia-prueba | Ves la pantalla de login con el nombre "Barberia Prueba" y los colores del negocio. |
| 1.2 | Abre http://localhost:5173/t/no-existe | Ves "No encontramos el negocio…", no un error técnico. |
| 1.3 | Entra con una contraseña equivocada | Ves un mensaje genérico (no dice si falló el correo o la contraseña). Te quedas en el login. |
| 1.4 | Equivócate muchas veces seguidas | En algún momento ves un aviso de demasiados intentos (429). Espera un minuto. |
| 1.5 | Entra bien como admin. Luego entra con el **mismo** usuario en otro navegador o en modo incógnito, y vuelve al primero y haz cualquier acción | El primer navegador regresa al login: sesión única. |
| 1.6 | Ya dentro, recarga la página | Sigues dentro (la sesión se revisa con `/auth/me`). |
| 1.7 | Clic en "Salir" | Vuelves al login. Si regresas con "Atrás", no entras sin iniciar sesión. |
| 1.8 | Con sesión en `barberia-prueba`, abre http://localhost:5173/t/vet-prueba | Te pide iniciar sesión **en la veterinaria**. No ves datos de la barbería con la dirección de la veterinaria. |

### 2.2 Servicios (como admin)

| # | Haz esto | Debe pasar |
|---|---|---|
| 2.1 | Captura los 4 servicios de la tabla 1.4 | Se guardan en MAYÚSCULAS. VALORACIÓN se acepta **sin categoría y en $0**. Aparecen los chips CORTE, COMBO y COLOR. |
| 2.2 | Intenta guardar uno sin nombre, con duración 0 o con duración 2000 | Error en el campo, sin cerrar el modal. |
| 2.3 | Edita CORTE CLÁSICO: precio 200 | La tarjeta muestra $200. El modal avisa que las citas ya agendadas conservan su precio. |
| 2.4 | Desactiva TINTE | Aviso verde. La tarjeta dice "Inactivo · No se ofrece". |
| 2.5 | Abre "Nueva cita" en la agenda | TINTE **no** aparece entre los servicios. |
| 2.6 | Reactiva TINTE y vuelve a abrir "Nueva cita" | TINTE sí aparece, sin recargar la página. |
| 2.7 | Recarga la página | Todo sigue como lo dejaste: está en la base de datos, no en el navegador. |

### 2.3 Disponibilidad y QR (como admin)

| # | Haz esto | Debe pasar |
|---|---|---|
| 3.1 | Agrega a MARCO e IVÁN (tabla 1.4) | Nacen "Disponible" y sin horario. El aviso pide marcar días y horas. |
| 3.2 | Marca días y horas y pulsa "Guardar horario" | Aviso verde. Al recargar, el horario sigue ahí. |
| 3.3 | Pon salida antes que entrada (18:00 a 09:00) | Error en "Hora de salida" y no se guarda. |
| 3.4 | Cambia a IVÁN a "No disponible" | Se guarda al tocar el botón. En "Nueva cita", IVÁN no ofrece horas libres. |
| 3.5 | Selecciona a MARCO y pulsa "Generar QR" | Aparece un QR real y su enlace `http://localhost:5173/p/…`. Hay un aviso de que no se vuelve a mostrar. |
| 3.6 | Abre el enlace en una ventana de incógnito. Para escanearlo con el celular, ver la nota debajo de la tabla | Ves la página del QR **sin login ni menú**: nombre, negocio, tres botones de estado y el horario. |
| 3.7 | En la página del QR, toca "Descansando" | Aviso "Listo…". En el dashboard (recarga), MARCO aparece "Descansando". |
| 3.8 | En la página del QR, cambia el horario y guárdalo | Se refleja en el dashboard y en las horas libres de "Nueva cita". |
| 3.9 | En el dashboard, pulsa "Generar uno nuevo" y confirma. Recarga el enlace **viejo** | El enlace viejo dice "Este QR ya no funciona". El nuevo sí funciona. |
| 3.10 | Desactiva a IVÁN (sin citas futuras) | Pide confirmación. Queda "Desactivado" y ya no aparece en "Nueva cita". |
| 3.11 | Agenda una cita futura con MARCO e intenta desactivarlo | El backend lo impide: ves un mensaje como "Marco tiene 1 cita próxima. Reasígnala o cancélala…". |
| 3.12 | Desactiva a un profesional que tenga QR y abre su enlace. Luego reactívalo y vuelve a abrirlo | Desactivado: "Este QR ya no funciona". Reactivado: el mismo QR vuelve a funcionar. |
| 3.13 | Desde la API, guarda a MARCO un horario con dos franjas el lunes (por ejemplo 09:00–14:00 y 15:00–19:00) y abre su ficha | La pantalla muestra el horario por día y avisa que es más complejo. Solo lo reemplaza si pulsas "Reemplazar horario". |

**Probar el QR desde el celular (opcional):** el celular debe estar en la misma red Wi-Fi. Levanta el front con `npm run dev -- --host`, pon en el `.env` del backend `PUBLIC_APP_URL=http://<IP-de-tu-PC>:5173`, reinicia la API y genera un QR nuevo. Si no carga, revisa el firewall de Windows para el puerto 5173.

Ejemplo para el caso 3.13 (requiere `$AT` vigente; cambia el id). En la API, `diaSemana` 0 = lunes:

```bash
curl -s -X PUT $API/profesionales/1/horarios -H "Authorization: Bearer $AT" -H "Content-Type: application/json" \
  -d '[{"diaSemana":0,"inicio":"09:00","fin":"14:00"},{"diaSemana":0,"inicio":"15:00","fin":"19:00"},{"diaSemana":1,"inicio":"09:00","fin":"18:00"}]'
```

### 2.3b Accesos (como admin)

Disponibilidad → pestaña **Accesos**.

| # | Haz esto | Debe pasar |
|---|---|---|
| 3b.1 | Abre la pestaña | Lista de accesos: tú (marcado "(tú)", Administrador) y MARCO (Equipo, ligado a MARCO DÍAZ). |
| 3b.2 | "Nuevo acceso" con un correo que ya existe (marco@barberia-prueba.mx) | Error en el correo: "Ya hay alguien del equipo con ese correo." |
| 3b.3 | "Nuevo acceso": RECEPCIÓN PRUEBA, recepcion@barberia-prueba.mx, contraseña de 7 letras | Pide al menos 8 caracteres. Con 8 o más se crea como "Equipo", sin profesional. |
| 3b.4 | En RECEPCIÓN, "Profesional": elige IVÁN LÓPEZ | Queda ligado; en Disponibilidad, la ficha de IVÁN muestra su acceso. MARCO DÍAZ no aparece en la lista (ya tiene a alguien). |
| 3b.5 | En tu propia fila, busca "Quitar acceso" | No aparece: nadie se quita el acceso a sí mismo. |
| 3b.6 | Siendo el único admin, "Quitar administrador" en tu fila → confirmar | Error: el negocio necesita al menos un administrador. |
| 3b.7 | "Hacer administrador" a RECEPCIÓN | Pasa a Administrador. Al entrar con ese usuario ve Caja y Accesos. Regrésalo con "Quitar administrador". |
| 3b.8 | "Contraseña" en MARCO: pon una nueva | Si MARCO tenía sesión abierta en otro navegador, al hacer cualquier cosa lo saca al login. Entra con la nueva. |
| 3b.9 | "Quitar acceso" en RECEPCIÓN → confirmar | Queda "Sin acceso"; ya no puede entrar. Su profesional sigue activo y ligado. "Devolver acceso" lo regresa. |
| 3b.10 | Ficha de IVÁN → "Desligar" | Ya no tiene acceso ligado; el usuario sigue en Accesos sin profesional. |
| 3b.11 | Entra como staff (MARCO) | No ve la pestaña Accesos ni la sección "Acceso al sistema". |
| 3b.12 | Escribe "ivan" en el buscador | Sale quien está ligado a IVÁN LÓPEZ (busca sin acentos, también por correo y profesional). |
| 3b.13 | Filtro "Sin acceso" | Solo los que tienen el acceso quitado; cada botón muestra cuántos hay. |
| 3b.14 | Clic en el nombre de MARCO | Ficha con rol, "Puede entrar", profesional (al tocarlo abre su ficha en Disponibilidad) y fecha de alta. |
| 3b.15 | Edita **tu** nombre (por ejemplo agrega una letra) | El nombre del menú de arriba cambia sin volver a entrar. |

### 2.4 Clientes (como admin)

| # | Haz esto | Debe pasar |
|---|---|---|
| 4.1 | Registra a LUIS con `55 1234 5678` | Se guarda. En la lista el teléfono aparece formateado y en la API queda `+525512345678`. |
| 4.2 | Registra a otro cliente con el mismo teléfono | Error **en el campo teléfono**: "Ya tienes un cliente con ese teléfono." |
| 4.3 | Registra a PEDRO con `+1 415 555 0100` | Se acepta (formato internacional). |
| 4.4 | Escribe un teléfono de 7 dígitos | Error en el teléfono y no se guarda. |
| 4.5 | Busca "herr" y luego "5678" | En ambos casos aparece LUIS (busca por nombre y por dígitos del teléfono). |
| 4.6 | Llena los campos del giro (estilo, barbero preferido, alergias) y guarda | Se ven en el detalle del cliente. En la veterinaria, los campos son de mascota (nombre, especie y raza, peso y vacunas). |
| 4.7 | Desactiva a JORGE (dos pasos) | Desaparece de "Activos" y aparece en "Desactivados". En "Nueva cita" ya no sale al buscarlo. Se puede reactivar. |
| 4.8 | Con más de 20 clientes | Aparece "Cargar más". |

### 2.5 Agenda (como admin)

Usa horas **de hoy que todavía no pasen** (en la zona del negocio).

| # | Haz esto | Debe pasar |
|---|---|---|
| 5.1 | "Nueva cita": busca a LUIS, CORTE CLÁSICO, MARCO, hoy, elige una hora de la lista de horas libres | Se agenda y aparece en el calendario y en la lista. |
| 5.2 | En "Nueva cita", da de alta un cliente nuevo desde el buscador (alta rápida) | Se crea y queda elegido en la cita. |
| 5.3 | Agenda otra cita con MARCO que se encime con la anterior (hora manual) | Error de traslape (409); la cita no se guarda. |
| 5.4 | Agenda una cita con hora que ya pasó | Error: no se puede agendar en el pasado. |
| 5.5 | Agenda con MARCO un domingo (no trabaja) o fuera de su horario | **Se guarda**, y aparece "agendada, con avisos" explicando el problema. Es intencional: solo el traslape y el pasado bloquean. |
| 5.6 | Sobre una cita pendiente: Confirmar → Iniciar → Completar | Cada paso cambia el estado. Después de "Completar" ya no hay más acciones. |
| 5.7 | Cancela una cita pendiente | Pide motivo obligatorio. Queda "Cancelada" y se ve el motivo. |
| 5.8 | En una cita que todavía no empieza, busca "No asistió" | No está disponible antes de la hora de inicio. |
| 5.9 | Navega a otra semana y vuelve con "Hoy" | Ves las citas de ese rango (`Del … al …`). |

### 2.5a Resumen de hoy (arriba de la agenda)

| # | Haz esto | Debe pasar |
|---|---|---|
| 5a.1 | Entra a Citas como admin | Arriba sale "Hoy · <fecha>" con 4 cuadros: Citas de hoy, Siguiente, Equipo hoy y Caja de hoy. |
| 5a.2 | Compara "Citas de hoy" con la agenda en el día de hoy | El total no cuenta canceladas; el desglose (por confirmar, confirmadas, en curso, completadas) coincide. |
| 5a.3 | Deja una cita de hoy pendiente cuya hora ya pasó | Aparece el aviso "ya pasó su hora sin iniciarse"; al tocarlo se abre su detalle. |
| 5a.4 | Toca "Siguiente" | Se abre el detalle de la próxima cita pendiente o confirmada. |
| 5a.5 | Pon a IVÁN "En descanso" (desde Disponibilidad o su QR) y vuelve | "Equipo hoy" lo muestra en descanso y baja el número de disponibles. |
| 5a.6 | Registra un cobro pagado de una cita de hoy | "Caja de hoy" sube lo cobrado. "Esperado" es la suma de precios de las citas de hoy que siguen en pie. |
| 5a.7 | Cambia la agenda a otra semana | Aparece "Ver en la agenda"; al tocarlo regresa a hoy. El resumen siempre es de hoy. |
| 5a.8 | Como staff (MARCO) | Solo 3 cuadros (sin Caja) y solo cuenta sus citas. |

### 2.5b Detalle de la cita y enlace del cliente (como admin)

Usa una cita **de mañana o después** (pendiente): el cliente solo puede cambiarla hasta 2 horas antes de que empiece (`anticipacionCambiosMin`, 120 por defecto).

| # | Haz esto | Debe pasar |
|---|---|---|
| 5b.1 | En una cita, botón "Detalle" | Se abren datos, estado, acciones, "Enlace para el cliente", "Pagos" (saldo) e "Historial" con la alta. |
| 5b.2 | "Reprogramar": otro día, una hora libre, motivo "PRUEBA" | Aviso "movida al …". En el historial: "Reprogramada: antes …" con el motivo. Si estaba confirmada, vuelve a **Pendiente**. |
| 5b.3 | Reprograma encima de otra cita del mismo profesional | Error de traslape; la cita no se mueve. |
| 5b.4 | Reprograma a un domingo o fuera de horario | **Se mueve**, con avisos (igual que al agendar). |
| 5b.5 | "Generar enlace" → "Sí, generar" | Aparece la URL `http://localhost:5173/c/…`, la fecha hasta la que funciona y "Copiar". "Enviar por WhatsApp" sale solo si el cliente aceptó WhatsApp. |
| 5b.6 | Cierra el detalle y vuelve a abrirlo | El enlace ya no se muestra (solo se ve al generarlo). Generar otro pide confirmar porque **desactiva el anterior**. |
| 5b.7 | En una cita completada o cancelada | No aparece "Enlace para el cliente" ni "Reprogramar". |
| 5b.7a | En "Pagos" del detalle de una cita sin cobros: "Registrar cobro" | El modal ya trae la cita (sin elegir día) y propone el total. Registra $50 como Pendiente: aparece en la lista de cobros de la cita y "Pendiente" sube $50. |
| 5b.7b | "Marcar pagado" en ese cobro | Pasa a Pagado; "Pagado" sube $50. En Caja también se ve pagado. |
| 5b.7c | "Anular" ese cobro con motivo | Queda Anulado, tachado, con su motivo; "Falta registrar" vuelve a subir. |
| 5b.7d | Registra el total restante | "Registrar cobro" queda deshabilitado (no falta nada). |
| 5b.7e | En una cita cancelada | "Registrar cobro" deshabilitado y un aviso de que ya no se le registran cobros. |

**Como cliente** (pega el enlace en una ventana de incógnito, sin sesión):

| # | Haz esto | Debe pasar |
|---|---|---|
| 5b.8 | Abre el enlace | Página "Tu cita" con el negocio, fecha, hora, servicio y quién atiende. Sin menú ni login. Dice hasta cuándo puede hacer cambios. |
| 5b.9 | "Confirmar asistencia" | Pasa a Confirmada. En el dashboard (recarga la agenda) también, y el historial dice "Cliente (desde su enlace)". |
| 5b.10 | "Cambiar fecha u hora": elige otro día y una hora | La cita cambia y vuelve a Pendiente. El mismo enlace sigue sirviendo. Solo se ofrecen horas libres de ese profesional y al menos 2 h en el futuro. |
| 5b.11 | "Cancelar cita" con motivo "NO" | Pide un motivo de al menos 3 letras. |
| 5b.12 | Cancela con motivo "NO PUEDO IR" | "Tu cita quedó cancelada". Al recargar: "Este enlace ya no funciona". En el dashboard sale Cancelada con ese motivo. |
| 5b.13 | Abre un enlace viejo (de antes de 5b.6 o de antes de reprogramar desde el panel) | "Este enlace ya no funciona". |
| 5b.14 | Abre `http://localhost:5173/c/inventado` | "Este enlace ya no funciona". |
| 5b.15 | Genera enlace de una cita que empieza en menos de 2 h y ábrelo | Sin botones; dice que ya no es posible hacer cambios y que se comunique con el negocio. |

### 2.6 Caja (como admin)

| # | Haz esto | Debe pasar |
|---|---|---|
| 6.1 | "Registrar cobro": elige hoy y la cita de LUIS (CORTE CLÁSICO, $200) | Se muestra Total $200, Pagado $0, Pendiente $0 y Falta registrar $200. El monto propuesto es 200. |
| 6.2 | Registra un **anticipo** de $50 como "Pendiente" | Aparece en el historial como Pendiente. "Pendiente por cobrar" sube $50. |
| 6.3 | Vuelve a registrar sobre la misma cita $200 | Error en el monto: el cobro supera lo que falta ($150). |
| 6.4 | Registra los $150 restantes como "Pagado" | "Cobrado hoy" sube $150. La cita ya aparece cubierta (Falta registrar $0, botón deshabilitado). |
| 6.5 | "Marcar pagado" en el anticipo de $50 | Pasa a Pagado. "Cobrado hoy" sube $50 y "Pendiente" baja $50. |
| 6.6 | "Anular" un cobro pagado | Pide motivo (al menos 3 letras). Queda "Anulado", tachado, con su motivo. **No desaparece.** |
| 6.7 | Revisa el historial | Cada cobro muestra servicio, cliente y "Cita del …" leídos de su cita, con los más recientes primero. |
| 6.8 | En el modal, elige el día de una cita cancelada | Las citas canceladas no aparecen para cobrar. |
| 6.9 | Filtra por "Anulados" | Solo salen los anulados. |

### 2.7 Lo que ve el staff

Entra en **otro navegador** (o en incógnito) a http://localhost:5173/t/barberia-prueba como `marco@barberia-prueba.mx` / `Marco.2026`.

| # | Haz esto | Debe pasar |
|---|---|---|
| 7.1 | Inicia sesión | Aterriza en **Disponibilidad**. Su perfil aparece marcado "(tú)". |
| 7.2 | Revisa el menú | **No** aparece Caja (el staff no tiene permisos de cobros). |
| 7.3 | En Disponibilidad | Solo consulta: no hay botones para agregar, editar, cambiar estado, horario ni QR. Un aviso dice que use su QR. |
| 7.4 | En Servicios | Ve el catálogo sin botones de alta, edición ni activar/desactivar. |
| 7.5 | En la agenda | Solo ve **sus** citas, no las de IVÁN. |
| 7.6 | "Nueva cita" | El profesional está fijo en MARCO. |
| 7.6b | "Detalle" → "Reprogramar" en una de sus citas | Puede mover la cita, pero el profesional está fijo. Puede generar el enlace del cliente. **No** ve "Pagos". |
| 7.7 | En Clientes | Puede registrar y editar, pero **no** desactivar. |

### 2.7b Configuración del negocio (como admin)

Menú lateral → **Configuración** (abajo, separado de los módulos).

| # | Haz esto | Debe pasar |
|---|---|---|
| 7b.1 | Abre Configuración | Secciones Negocio, Agenda y cambios, Colores, Palabras de tu negocio y Módulos. Giro y dirección salen con candado. |
| 7b.2 | Cambia el nombre a "Barbería Prueba Centro" | Aparece la barra "Tienes cambios sin guardar". Al guardar, el nombre del menú lateral cambia sin recargar. |
| 7b.3 | Cambia "Quién atiende" a "Estilista" y guarda | El menú, la agenda y Disponibilidad dicen "Estilista"; el plural ("Estilistas") se arma solo. |
| 7b.4 | Cambia el color principal a uno muy claro (#FFEEAA) | Aviso de que el texto blanco se lee mal. Al guardar, botones y menú activo toman el color. "Colores neutros" lo regresa. |
| 7b.5 | Desmarca "Caja" y guarda | Caja desaparece del menú. Los cobros no se borran: al volver a marcarla, regresan. |
| 7b.6 | En la vet, intenta desmarcar "Mascotas" | No se puede: dice "Lo exige tu giro". |
| 7b.7 | "El cliente puede cambiar su cita": 1 día antes | El texto explica el límite. Un enlace de cita de mañana ya no deja cambiarla (ver 5b.15). |
| 7b.8 | Cambia la zona horaria a Tijuana | Avisa que las citas no se mueven. Al guardar, la agenda muestra las horas en la nueva zona. Regrésala a Centro. |
| 7b.9 | Logo: pega una URL de imagen (https://…png) | Se ve la vista previa; al guardar sale en el menú. Con una URL rota dice "No carga". Vacío quita el logo. |
| 7b.10 | "Descartar" con cambios sin guardar | Todo vuelve a como estaba. |
| 7b.11 | Como staff, abre `/t/barberia-prueba/configuracion` | No hay entrada en su menú; por la URL ve todo en modo lectura, sin botones de guardar. |

### 2.8 Aislamiento entre negocios

| # | Haz esto | Debe pasar |
|---|---|---|
| 8.1 | Entra a `vet-prueba` como `admin@vet-prueba.mx` | Catálogo, equipo, clientes, citas y cobros **vacíos**: nada de la barbería. |
| 8.2 | En la vet, revisa las etiquetas y los campos del cliente | El vocabulario es de veterinaria y los campos del cliente son de mascota. |
| 8.3 | Abre en la vet el enlace QR de MARCO (de la barbería) | Abre la página de MARCO en la barbería: el QR no depende de la sesión ni del negocio de la URL. |
| 8.4 | En la barbería, revisa el menú | **No** aparece "Mascotas" (el módulo es de la veterinaria). |

### 2.9 Mascotas y expediente (en `vet-prueba`, como admin)

Antes: en **Tutores** registra a SOFÍA (`55 2222 3333`) y a DIEGO (`55 4444 5555`). Para 9.9 hace falta además una consulta de SOFÍA de hoy (con un servicio y un veterinario dados de alta en la vet).

| # | Haz esto | Debe pasar |
|---|---|---|
| 9.1 | Revisa el menú | Aparece **Mascotas** (ícono de huella) entre Tutores y Servicios. El nombre sale de la palabra "Lo que se atiende" de Configuración. |
| 9.2 | Abre Mascotas sin datos | "Aún no tienes mascotas. Registra la primera." |
| 9.3 | "Registrar mascota" sin nombre, especie ni tutor | Errores en los tres campos; no se guarda. |
| 9.4 | Pon nacimiento de mañana | Error "La fecha de nacimiento no puede ser futura." |
| 9.5 | Registra a LUNA, PERRO, LABRADOR, nacida hace 3 años, tutora SOFÍA | Se guarda y se abre su ficha: edad "3 años" y SOFÍA con su teléfono. En la lista sale con su tutora. |
| 9.6 | En Tutores, desactiva a DIEGO; luego registra otra mascota y búscalo como tutor | DIEGO no aparece en el buscador (solo salen tutores activos). Reactívalo. |
| 9.7 | Ficha de LUNA → "Cambiar tutores": agrega a DIEGO y guarda | "Tutores actualizados." Salen los dos. No se puede quitar al último tutor (la X está deshabilitada). |
| 9.8 | Editar: cambia la raza a vacío y guarda | La raza queda "—". Editar sin cambiar nada no da error. |
| 9.9 | Pestaña Visitas → "Registrar visita": motivo, peso `24.5`, liga la consulta de hoy de SOFÍA | Se guarda con fecha, peso, "Ligada a consulta" y tu nombre. Esa consulta ya no se ofrece para otra visita. |
| 9.10 | Registra otra visita con peso `24.555` o `abc` | Error en el peso; no se guarda. |
| 9.11 | Pestaña Vacunas: RABIA, aplicada hoy, próxima dosis hoy | Error: la próxima dosis debe ser posterior. |
| 9.12 | RABIA con próxima dosis en 2 semanas | Sale con "Próxima". Otra vacuna con próxima dosis ayer y aplicada hace un año sale "Vencida". |
| 9.13 | Pestaña Notas: agrega una nota | Sale arriba con fecha y tu nombre. No hay botón de editar ni borrar. |
| 9.14 | "Corregir" en esa nota, cambia el texto y guarda | Aparece una nota nueva "Corrección" que dice qué nota corrige; la original sigue igual, atenuada y marcada "Corregida". |
| 9.15 | "Dar de baja" (dos pasos) | Sale de "Activas" y aparece en "Dadas de baja". Su expediente se ve completo, pero sin botones para agregar; un aviso dice que se reactive. |
| 9.16 | "Reactivar" | Vuelve a "Activas" y se puede agregar al expediente. |
| 9.17 | Busca "labr", "sofia" (sin acento) y "perro" | En los tres casos aparece LUNA. |
| 9.18 | En Tutores, abre a SOFÍA | Abajo sale "Mascotas" con LUNA. "Abrir en Mascotas" lleva a la lista filtrada por ella; "Registrar mascota" ya la trae como tutora. |
| 9.19 | Como staff de la vet (si creaste uno en Accesos) | Ve Mascotas y puede registrar, editar, cambiar tutores y agregar al expediente, pero **no** dar de baja ni reactivar. |

### 2.10 Taller (en un negocio con giro `taller`, como admin)

Crea `taller-prueba` como en 1.3 (giro `taller`), entra a su dashboard y registra un propietario en Clientes antes de empezar.

| # | Haz esto | Debe pasar |
|---|---|---|
| 10.1 | Revisa el menú | Aparecen **Vehículos** y **Órdenes de trabajo** (no aparece "Mascotas"). |
| 10.2 | Vehículos sin datos → "Registrar vehículo" sin placas ni propietario | Errores en los campos obligatorios; no se guarda. |
| 10.3 | Placas `abc 123`, marca, modelo y año `2020` | Se guardan como `ABC123`. Repetir las mismas placas en otro vehículo → error de placas duplicadas. |
| 10.4 | Año `1800` o `2200` | Error de año fuera de rango. |
| 10.5 | Órdenes → "Nueva orden": elige el vehículo y guarda | Nace en **Recibido** con total $0. |
| 10.6 | En `Recibido`, agrega una refacción y una mano de obra | Se suman al total. |
| 10.7 | Avanza de una etapa a la vez hasta **En reparación**; intenta agregar otra línea | Cada paso avanza una sola etapa y, en `En reparación`, la cotización queda congelada (agregar línea → error). |
| 10.8 | Registra un anticipo desde "Cobros" de la orden y avanza hasta **Listo**; intenta entregar | En `Listo → Entregado` con saldo pide autorización (solo admin) y motivo; sin ella la API rechaza la entrega. |
| 10.9 | En otra orden, con un cobro activo, cancela | Error: primero hay que anular el cobro. Cancelar sin cobros pide motivo y deja la orden cancelada. |
| 10.10 | Como staff | Ve vehículos y órdenes y puede avanzar etapas, pero **no** dar de baja/reactivar vehículos ni autorizar una entrega con saldo. |

### 2.11 Consola de superadmin

| # | Haz esto | Debe pasar |
|---|---|---|
| 11.1 | Abre `/platform` sin sesión | Redirige a `/platform/login`; no pide la sesión de ningún negocio. |
| 11.2 | Entra con un usuario o contraseña incorrectos | "Usuario o contraseña incorrectos."; no entra. |
| 11.3 | Entra con el superadmin del backend | Se abre la lista de negocios con su giro, zona, anticipación y estado. |
| 11.4 | Recarga `/platform` | La sesión sigue (vive en `sessionStorage` de esa pestaña). En otra pestaña se pide login. |
| 11.5 | Busca por nombre, slug o giro; filtra Activos/Suspendidos | La lista y el contador cambian. Sin coincidencias muestra el mensaje de vacío. |
| 11.6 | "Dar de alta negocio" con un slug repetido | Error en el campo del slug ("Ya existe un negocio con esa dirección"). |
| 11.7 | Alta con slug `Vet-Luna` | Se guarda como `vet-luna`; el negocio aparece activo y su admin ya puede entrar en `/t/vet-luna`. |
| 11.8 | Edita el negocio | El slug está bloqueado; solo cambian nombre, giro, zona horaria y anticipación. |
| 11.9 | Desactiva el negocio y abre `/t/<slug>` en otra pestaña | El negocio y sus enlaces dejan de funcionar; sus datos siguen ahí. Al reactivarlo vuelve a abrir. |
| 11.10 | "Salir" y vuelve a `/platform` | Regresa al login de plataforma y la sesión de cualquier negocio no se toca. |

---

## 3. Lo que todavía **no** se prueba

Estas funciones quedan fuera de esta etapa. No son errores del front:

- Envío automático del enlace por WhatsApp: "Enviar por WhatsApp" solo abre WhatsApp con el mensaje listo; lo manda quien lo abre.
- Pasarela de pago: los cobros solo se registran.
- Recordatorios automáticos de vacunas, reportes y multi-sucursal (fase 2).

Las métricas de la caja son aproximadas: un cobro registrado hace más de 30 días y pagado hoy no cuenta en "Cobrado hoy". Ver `docs/api/README.md`.

---

## 4. Si algo falla

| Síntoma | Causa probable |
|---|---|
| El login responde 500 | Redis no está levantado, o se levantó después de la API. Levanta Redis y reinicia la API. |
| "No pudimos conectar con el servidor" | La API no está en el puerto 8000, o `VITE_API_PROXY_TARGET` apunta a otro lado. |
| En `/` sale "No encontramos el negocio" | `VITE_DEFAULT_TENANT` no coincide con tu slug. Usa `/t/barberia-prueba`. |
| Ves datos de ejemplo (Barbería Elite, MARCO DÍAZ ya existente) | El front está en modo mock: revisa `VITE_USE_MOCK_API=false` y reinicia `npm run dev`. |
| Te saca al login sin razón | Alguien inició sesión con el mismo usuario (sesión única), o el token venció. |
| El QR abre `localhost:3000` | Falta `PUBLIC_APP_URL=http://localhost:5173` en el `.env` del backend, o falta reiniciar la API. |
| El staff ve un error en la agenda | El usuario no está ligado a su profesional (paso 1.5). |
| 403 en alguna acción | El rol no tiene ese permiso. Si eres admin, avísame: es un error. |

### Cómo reportar un error

Para cada caso con ❌ anota:

1. El número del caso (por ejemplo, 6.3).
2. Qué hiciste y qué esperabas, según esta guía.
3. Qué pasó: el mensaje en pantalla o una captura.
4. De DevTools → Network: la petición a `/api/v1/…` que falló, con su código (409, 422, 500…) y el cuerpo de la respuesta (`message` y `code`).
5. El negocio (slug) y el usuario con el que estabas.
