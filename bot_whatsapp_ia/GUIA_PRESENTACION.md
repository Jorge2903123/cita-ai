# Guía de presentación local — Cita:AI

Guía para iniciar la demo y explicar el flujo de alta por WhatsApp. No contiene teléfonos, contraseñas ni secretos: cada presentador debe configurarlos localmente y no compartir los archivos `.env`.

## 1. Elegir qué número será el bot

Se necesitan **dos cuentas/números distintos**:

| Variable | Qué cuenta representa | Quién la usa |
| --- | --- | --- |
| `WHATSAPP_PHONE_NUMBER` | La cuenta del bot, que recibe los mensajes y queda vinculada a WhatsApp Web con el QR 2. | Puede ser la cuenta de prueba del dueño o una cuenta de prueba del compañero. |
| `WHATSAPP_ALLOWED_CHAT` | El chat autorizado que el bot debe leer y contestar. | Es el número separado desde el que se enviará “hola”, el tipo de negocio y los demás datos. |

No pongas el mismo número en ambas variables: el bot no puede probarse escribiéndose desde su propia cuenta.

### Opción A: usar la cuenta de prueba del dueño como bot

1. El dueño debe autorizar el uso de esa cuenta y tener su teléfono disponible para vincular WhatsApp Web.
2. Pon esa cuenta en `WHATSAPP_PHONE_NUMBER`.
3. Pon el número del compañero (o de otro teléfono de prueba) en `WHATSAPP_ALLOWED_CHAT`.
4. El dueño escanea el QR 2 desde WhatsApp → **Dispositivos vinculados** → **Vincular dispositivo**.
5. Al terminar la presentación, cierra el bot y desvincula el dispositivo si ya no debe tener acceso.

### Opción B: usar la cuenta del compañero como bot

1. El compañero pone su propia cuenta de prueba en `WHATSAPP_PHONE_NUMBER`.
2. En `WHATSAPP_ALLOWED_CHAT` pone el número de otro teléfono que enviará los mensajes (por ejemplo, el del dueño).
3. El compañero escanea el QR 2 con su teléfono.

No copies ni compartas `.whatsapp_ia_session/`: contiene una sesión autenticada. No ejecutes dos bots a la vez con la misma sesión.

## 2. Preparar la configuración

### Frontend

En `frontend/.env.local` debe existir esta línea para la API de esta demo:

```env
VITE_API_PROXY_TARGET=http://127.0.0.1:8001
```

El archivo es local y está ignorado por Git. En otro equipo, crea o edita `frontend/.env.local`; conserva cualquier otra variable que ya tenga. Si el backend de la demo usa otro puerto, ajusta también el destino del proxy.

### Bot

Desde Git Bash, en `~/cita-ai/bot_whatsapp_ia`, crea `.env` desde `.env.example` si todavía no existe:

```bash
cp .env.example .env
```

Completa localmente estas variables en `bot_whatsapp_ia/.env`:

```env
CITA_AI_BASE_URL=http://127.0.0.1:5174
CITA_AI_API_URL=http://127.0.0.1:8001/api/v1
PLATFORM_ADMIN_USERNAME=superadmin
PLATFORM_ADMIN_PASSWORD=
WHATSAPP_PHONE_NUMBER=
WHATSAPP_ALLOWED_CHAT=
BOT_POLL_SECONDS=5
WHATSAPP_SESSION_DIR=.whatsapp_ia_session
BOT_HEADLESS=false
```

- `PLATFORM_ADMIN_PASSWORD` es la credencial de plataforma que permite crear negocios. El dueño debe cargarla de forma segura en el equipo de demo; no la incluyas en este documento, en capturas ni en Git.
- `WHATSAPP_PHONE_NUMBER` debe ser el número internacional de la cuenta que actuará como bot.
- `WHATSAPP_ALLOWED_CHAT` debe ser el número internacional separado desde el que se enviarán los mensajes. Se puede escribir con o sin separadores.
- Si la API está en otro puerto, usa ese mismo puerto en `CITA_AI_API_URL` y en `VITE_API_PROXY_TARGET`.

## 3. Iniciar los servicios

Usa una terminal independiente para cada servicio y déjalas abiertas.

### Terminal 1 — backend

Abre el repositorio del backend y sigue su README para iniciarlo. Para esta configuración debe estar disponible en `http://127.0.0.1:8001`. Si el backend indica otro puerto, actualiza las dos variables de API señaladas arriba antes de seguir.

### Terminal 2 — frontend

En Git Bash:

```bash
cd ~/cita-ai/frontend
npm run dev -- --host 0.0.0.0 --port 5174
```

Espera el mensaje de Vite que confirma que está listo. Si cambiaste `.env.local`, reinicia Vite con `Ctrl+C` y vuelve a ejecutar el comando: Vite lee esas variables al arrancar.

### Terminal 3 — bot

Si es la primera vez en ese equipo, instala las dependencias desde `~/cita-ai/bot_whatsapp_ia`:

```bash
python -m venv .venv
source .venv/Scripts/activate
python -m pip install -r requirements.txt
python -m playwright install chromium
```

Antes de abrir WhatsApp, se puede comprobar el primer mensaje sin enviar nada:

```bash
python main.py --dry-run "hola"
```

Después inicia el bot:

```bash
python main.py --verbose
```

## 4. Vincular y enviar el primer mensaje

Hay dos QR distintos; no se deben confundir:

1. **QR 1 — abrir el chat del bot (opcional):** con el bot detenido, `python main.py --chat-qr` genera `whatsapp_chat_qr.svg`. Ábrelo y escanéalo desde el teléfono que corresponde a `WHATSAPP_ALLOWED_CHAT`; lleva al chat de la cuenta indicada en `WHATSAPP_PHONE_NUMBER`.
2. **QR 2 — vincular el bot a WhatsApp Web:** ejecuta `python main.py --verbose`. Si la sesión aún no está vinculada, aparecerá el QR en la ventana del navegador. Escanéalo desde el teléfono de `WHATSAPP_PHONE_NUMBER`: WhatsApp → **Dispositivos vinculados** → **Vincular dispositivo**.

Espera en la terminal:

```text
Chat autorizado listo para recibir mensajes.
```

Al arrancar, el bot toma los mensajes que ya estaban visibles como referencia para no contestarlos retroactivamente. Desde el teléfono autorizado (`WHATSAPP_ALLOWED_CHAT`), envía un mensaje nuevo, por ejemplo `hola`.

## 5. Flujo de presentación

1. Escribe `hola` o `crear negocio`.
2. Elige el giro: `1` Barbería, `2` Veterinaria o `3` Taller mecánico.
3. Proporciona un nombre nuevo para el negocio.
4. Proporciona el nombre y apellido del administrador.
5. Proporciona un correo de prueba.
6. Revisa el resumen. Solo responde `SI` si la intención es crear el negocio. Para detener el flujo, escribe `cancelar`.
7. El bot envía el enlace de acceso y las credenciales generadas. No las publiques en el repositorio, las diapositivas ni las capturas.
8. Abre el enlace en el mismo equipo del demo e inicia sesión con las credenciales que envió el bot.

Usa un nombre de negocio nuevo para no chocar con un slug ya existente. Si ya hay un negocio de demo creado y no se quiere crear otro, presenta ese acceso usando las credenciales que el dueño comparta directamente; no las añadas a este archivo.

`127.0.0.1` solo funciona en el mismo equipo donde corren los servicios. Si el enlace se abrirá desde un teléfono, el dueño debe configurar `CITA_AI_BASE_URL` con la IP local de su PC y permitir el acceso a través de la red/firewall antes de iniciar el bot.

## 6. Comprobaciones y solución rápida de problemas

- **El login muestra “No pudimos conectar con el servidor”:** confirma que el backend está activo en el puerto configurado y que `frontend/.env.local` apunta al mismo puerto. Reinicia Vite después de cambiarlo.
- **El bot no responde:** comprueba que escribiste desde `WHATSAPP_ALLOWED_CHAT`, que el chat está abierto y que el log dice `Chat autorizado listo para recibir mensajes`. Envía un mensaje nuevo después de ese aviso.
- **No aparece el QR 2:** confirma que la sesión no está ya vinculada. No borres la carpeta de sesión durante la presentación.
- **Aparece `propios=...` en el log:** son mensajes enviados por la cuenta del bot; no deben generar otra respuesta. Si empieza a responderse repetidamente, deténlo con `Ctrl+C` y no continúes hasta revisar el problema.
- **Se reinició el bot durante el flujo:** el paso de onboarding vive en memoria. Escribe `reiniciar` o `hola` para comenzar de nuevo.
- **No crees nada por accidente:** el negocio se crea al confirmar con `SI`; antes de esa confirmación se puede cancelar.

## 7. Seguridad antes y después de la demo

- No compartas `.env`, `frontend/.env.local`, contraseñas, QR de vinculación ni `.whatsapp_ia_session/`.
- Usa teléfonos y datos de prueba; no envíes mensajes masivos ni datos reales de clientes.
- Al terminar, detén el bot con `Ctrl+C`. Si el compañero usó una cuenta ajena, desvincula su dispositivo desde el teléfono propietario.
- La automatización usa WhatsApp Web y no es una integración oficial; puede dejar de funcionar si WhatsApp cambia su interfaz.
