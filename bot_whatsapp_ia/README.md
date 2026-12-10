# Alta de negocios por WhatsApp — Cita:AI

Bot local en Python para la demo escolar. Se enlaza a WhatsApp Web mediante el QR de dispositivos vinculados, guía al usuario para elegir giro y registrar su negocio, y crea el tenant y su administrador con la API FastAPI existente.

La automatización de WhatsApp Web no es una integración oficial y puede dejar de funcionar si cambia WhatsApp Web. Úsala solo con el número dedicado de pruebas y no para mensajes masivos.

## Requisitos

- Python 3.10 o superior
- Google Chrome/Chromium
- API FastAPI en `http://127.0.0.1:8001`
- Frontend Cita:AI en `http://127.0.0.1:5174`

## Instalación

Desde `bot_whatsapp_ia/`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
playwright install chromium
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

## Configuración local

Edita `bot_whatsapp_ia/.env` en tu computadora. No compartas ni subas este archivo:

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

- `PLATFORM_ADMIN_PASSWORD`: contraseña del superadmin configurado en el backend. El bot la usa localmente para iniciar sesión en `/platform/auth/login`; nunca la manda por WhatsApp.
- `WHATSAPP_PHONE_NUMBER`: número del bot en formato internacional. Sirve para crear el QR que abre el chat.
- `WHATSAPP_ALLOWED_CHAT`: nombre o número del chat autorizado. Si usas un teléfono, puede llevar espacios o guiones; se comparan sus dígitos. El bot omite cualquier otro chat.
- `CITA_AI_BASE_URL`: URL que recibirá el usuario. `127.0.0.1` sirve solo en la computadora del bot. Para abrir el dashboard desde un celular en la misma red, configura `http://<IP-DE-TU-PC>:5174` y arranca Vite con `--host 0.0.0.0`; también puedes usar un túnel HTTPS.

## Flujo de prueba

1. Enciende el backend y el frontend.
2. Ejecuta `python main.py --chat-qr`. Se crea `whatsapp_chat_qr.svg`; al escanearlo desde otro teléfono se abre un chat con el mensaje inicial preparado.
3. Ejecuta `python main.py`. En el primer inicio se abrirá WhatsApp Web y aparecerá un **segundo QR**: escanéalo desde WhatsApp → Dispositivos vinculados → Vincular dispositivo.
4. Espera el mensaje `Chat autorizado listo para recibir mensajes` en la terminal y, después, desde ese chat escribe `hola` o `crear negocio`. El bot muestra las opciones Barbería, Veterinaria y Taller mecánico; luego solicita nombre del negocio, nombre y apellido del administrador y correo.
5. Revisa los datos y responde `SI`. El bot crea el tenant con `POST /api/v1/platform/negocios` y responde con el enlace, correo y contraseña inicial.

El bot pide los datos obligatorios que requiere el endpoint. La contraseña inicial se genera aleatoriamente, pero el backend actual no fuerza su cambio ni la hace expirar. Úsala solo para la demo y no la reutilices.

## Pruebas sin abrir WhatsApp

```powershell
python main.py --dry-run "hola"
python -m unittest discover -s tests -v
```

`--dry-run` solo muestra el primer mensaje del flujo; no inicia sesión, no llama al backend y no envía mensajes.

## Límites conocidos de la demo

- La sesión de plataforma usa el superadmin del backend y tiene privilegios amplios. Mantén su contraseña solo en el `.env` local del bot.
- El login de plataforma usa sesión única; cada alta puede invalidar una sesión de superadmin abierta en otra parte.
- El backend puede dejar un tenant inactivo si falla durante la provisión. Ante un error de servidor, revisa el backend antes de reintentar el mismo nombre.
- La conversación pendiente vive en memoria; si reinicias el bot, empieza de nuevo escribiendo `menu`.
- El bot consulta únicamente el chat autorizado, aunque WhatsApp Web ya lo marque como leído. Al iniciar por primera vez o migrar un estado anterior, toma el último mensaje entrante como referencia y responde a los siguientes; por eso, envía un mensaje nuevo después de que indique que el chat está listo.
- No ejecutes dos instancias con la misma sesión de WhatsApp.
- `.whatsapp_ia_session/` contiene la sesión vinculada y no debe compartirse ni subirse al repositorio.
