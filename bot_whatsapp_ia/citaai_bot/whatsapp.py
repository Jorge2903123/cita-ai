"""Automatización de WhatsApp Web con Playwright."""

from __future__ import annotations

import hashlib
import logging
import re
import time
from dataclasses import dataclass
from datetime import datetime

from playwright.sync_api import BrowserContext, Locator, Page, TimeoutError as PlaywrightTimeoutError, sync_playwright

from .catalog import normalize
from .config import Settings
from .onboarding import OnboardingFlow
from .provisioning import Provisioner
from .state import ReplyState

LOGGER = logging.getLogger(__name__)
WHATSAPP_URL = "https://web.whatsapp.com"

CHAT_LIST_SELECTORS = (
    "#pane-side",
    '[data-testid="chat-list"]',
    'div[aria-label*="Lista de chats"]',
    'div[aria-label*="Chat list"]',
)
CHAT_ROW_SELECTORS = (
    '#pane-side [role="listitem"]',
    '#pane-side [role="row"]',
)
MESSAGE_REQUEST_HINTS = (
    "Solicitudes de mensajes",
    "Solicitud de mensaje",
    "Message requests",
    "Mensajes de desconocidos",
)
MESSAGE_BOX_SELECTORS = (
    '#main footer div[contenteditable="true"][data-testid="conversation-compose-box-input"]',
    '#main footer div[contenteditable="true"]',
    'div[contenteditable="true"][data-tab="10"]',
)
@dataclass(frozen=True)
class ChatSnapshot:
    title: str
    text: str
    fingerprint: str
    prefix: str
    message_id: str = ""
    legacy_fingerprint: str = ""


def _first_visible(page: Page, selectors: tuple[str, ...]) -> Locator | None:
    for selector in selectors:
        locator = page.locator(selector)
        try:
            if locator.count() > 0 and locator.first.is_visible():
                return locator.first
        except Exception:  # noqa: BLE001 - selectores que cambian según la versión de WhatsApp
            continue
    return None


def wait_for_login(page: Page, timeout_seconds: int = 240) -> None:
    LOGGER.info("Abriendo WhatsApp Web...")
    try:
        page.goto(WHATSAPP_URL, wait_until="domcontentloaded", timeout=60_000)
    except PlaywrightTimeoutError:
        LOGGER.warning("La carga inicial tardó; se continúa esperando la lista de chats.")

    deadline = time.time() + timeout_seconds
    last_hint = 0.0
    while time.time() < deadline:
        if _first_visible(page, CHAT_LIST_SELECTORS):
            LOGGER.info("WhatsApp Web listo.")
            return
        now = time.time()
        if now - last_hint > 10:
            qr = page.locator('canvas[aria-label*="Scan"], canvas[aria-label*="Escanea"], div[data-ref] canvas')
            try:
                if qr.count() > 0:
                    LOGGER.info("Escanea el código QR desde WhatsApp > Dispositivos vinculados.")
            except Exception:  # noqa: BLE001
                pass
            last_hint = now
        page.wait_for_timeout(2000)

    raise TimeoutError(
        "No se detectó la lista de chats. Escanea el QR o revisa que WhatsApp Web cargue correctamente."
    )


def _chat_rows(page: Page) -> list[Locator]:
    for selector in CHAT_ROW_SELECTORS:
        locator = page.locator(selector)
        try:
            count = locator.count()
        except Exception:  # noqa: BLE001
            continue
        if count > 0:
            return [locator.nth(index) for index in range(count)]
    return []


def _row_matches_chat(row: Locator, allowed_chat: str) -> bool:
    try:
        titles = row.locator("[title]")
        for index in range(titles.count()):
            title = titles.nth(index).get_attribute("title") or ""
            if _same_chat_identifier(title, allowed_chat):
                return True
    except Exception:  # noqa: BLE001
        pass

    try:
        lines = [line.strip() for line in row.inner_text().splitlines() if line.strip()]
        return bool(lines) and _same_chat_identifier(lines[0], allowed_chat)
    except Exception:  # noqa: BLE001
        return False


def _phone_digits(value: str) -> str:
    stripped = value.strip()
    if not re.fullmatch(r"\+?[0-9\s().-]+", stripped):
        return ""
    digits = re.sub(r"[^0-9]", "", stripped)
    return digits if 7 <= len(digits) <= 15 else ""


def _same_chat_identifier(candidate: str, allowed_chat: str) -> bool:
    if normalize(candidate) == normalize(allowed_chat):
        return True

    candidate_digits = _phone_digits(candidate)
    allowed_digits = _phone_digits(allowed_chat)
    return bool(candidate_digits and candidate_digits == allowed_digits)


def _message_requests_visible(page: Page) -> bool:
    for hint in MESSAGE_REQUEST_HINTS:
        try:
            if page.get_by_text(hint, exact=False).count() > 0:
                return True
        except Exception:  # noqa: BLE001
            continue
    return False


def find_authorized_row(page: Page, allowed_chat: str) -> Locator | None:
    for row in _chat_rows(page):
        try:
            if row.is_visible() and _row_matches_chat(row, allowed_chat):
                return row
        except Exception:  # noqa: BLE001
            continue
    return None


def _chat_title(page: Page, expected_title: str | None = None) -> str:
    candidates: list[str] = []
    for selector in ("#main header [title]", "#main header [aria-label]"):
        locator = page.locator(selector)
        try:
            for index in range(locator.count()):
                element = locator.nth(index)
                value = (
                    element.get_attribute("title")
                    or element.get_attribute("aria-label")
                    or ""
                ).strip()
                if not value:
                    continue
                if expected_title and _same_chat_identifier(value, expected_title):
                    return value
                candidates.append(value)
        except Exception:  # noqa: BLE001
            continue

    try:
        header = page.locator("#main header").first
        if header.count() > 0:
            text = header.inner_text().splitlines()
            first_line = text[0].strip() if text else ""
            if expected_title:
                if _same_chat_identifier(first_line, expected_title):
                    return first_line
            elif first_line:
                return first_line
    except Exception:  # noqa: BLE001
        pass

    if expected_title:
        return ""
    return candidates[0] if candidates else ""


def _extract_text(message: Locator) -> str:
    try:
        spans = message.locator("span.selectable-text")
        count = spans.count()
        if count > 0:
            parts = [spans.nth(index).inner_text() for index in range(count)]
            text = "\n".join(part for part in parts if part)
            if text.strip():
                return text.strip()
    except Exception:  # noqa: BLE001
        pass
    try:
        return message.inner_text().strip()
    except Exception:  # noqa: BLE001
        return ""


def _message_sender(prefix: str) -> str:
    match = re.search(r"\]\s*(.*?)\s*:\s*$", prefix.strip())
    return normalize(match.group(1)) if match else ""


def _message_timestamp(prefix: str) -> datetime | None:
    match = re.search(
        r"\[(\d{1,2}):(\d{2})(.*?),\s*(\d{1,2})/(\d{1,2})/(\d{4})\]",
        prefix,
    )
    if not match:
        return None

    hour, minute, meridiem, day, month, year = match.groups()
    parsed_hour = int(hour)
    normalized_meridiem = normalize(meridiem)
    if "p m" in normalized_meridiem and parsed_hour < 12:
        parsed_hour += 12
    elif "a m" in normalized_meridiem and parsed_hour == 12:
        parsed_hour = 0

    try:
        return datetime(
            int(year),
            int(month),
            int(day),
            parsed_hour,
            int(minute),
        )
    except ValueError:
        return None


def _message_id(message: Locator) -> str:
    try:
        direct_id = message.get_attribute("data-id")
        if direct_id:
            return direct_id
    except Exception:  # noqa: BLE001
        pass

    try:
        ancestor = message.locator("xpath=ancestor-or-self::*[@data-id][1]").first
        if ancestor.count() > 0:
            return ancestor.get_attribute("data-id") or ""
    except Exception:  # noqa: BLE001
        pass
    return ""


def _message_direction(message: Locator, prefix: str) -> str:
    message_id = _message_id(message)
    if message_id.startswith("true_"):
        return "outgoing"
    if message_id.startswith("false_"):
        return "incoming"

    sender = _message_sender(prefix)
    if sender in {"tu", "you"}:
        return "outgoing"

    try:
        direction = message.evaluate(
            """element => {
                const main = document.querySelector("#main");
                let node = element;
                for (let depth = 0; node && depth < 8; depth += 1) {
                    const id = node.getAttribute("data-id") || "";
                    if (id.startsWith("true_")) return "outgoing";
                    if (id.startsWith("false_")) return "incoming";

                    const classes = typeof node.className === "string"
                        ? node.className.split(/\\s+/)
                        : [];
                    if (classes.includes("message-out")) return "outgoing";
                    if (classes.includes("message-in")) return "incoming";
                    if (node === main) break;
                    node = node.parentElement;
                }

                const mainRect = main?.getBoundingClientRect();
                if (!mainRect || mainRect.width === 0) return "unknown";
                node = element;
                for (let depth = 0; node && node !== main && depth < 8; depth += 1) {
                    const rect = node.getBoundingClientRect();
                    if (rect.width > 0 && rect.width < mainRect.width * 0.9) {
                        const center = rect.left + rect.width / 2;
                        const midpoint = mainRect.left + mainRect.width / 2;
                        if (center < midpoint - mainRect.width * 0.05) return "incoming";
                        if (center > midpoint + mainRect.width * 0.05) return "outgoing";
                    }
                    node = node.parentElement;
                }
                return "unknown";
            }"""
        )
        if direction in {"incoming", "outgoing"}:
            return direction
    except Exception as exc:  # noqa: BLE001
        LOGGER.debug("No se pudo inspeccionar la dirección visual del mensaje: %s", exc)
    return "unknown"


def read_chat(page: Page, expected_title: str | None = None) -> ChatSnapshot | None:
    page.wait_for_selector("#main", timeout=10_000)
    page.wait_for_timeout(500)

    messages = page.locator("#main div.message-in")
    try:
        count = messages.count()
    except Exception:  # noqa: BLE001
        count = 0
    uses_data_prefix = False
    if count == 0:
        messages = page.locator("#main [data-pre-plain-text]")
        try:
            count = messages.count()
        except Exception:  # noqa: BLE001
            count = 0

        if count > 0:
            incoming_messages: list[tuple[Locator, str, int, datetime | None]] = []
            outgoing_count = 0
            unknown_count = 0
            for index in range(count):
                message = messages.nth(index)
                try:
                    prefix = message.get_attribute("data-pre-plain-text") or ""
                except Exception:  # noqa: BLE001
                    prefix = ""
                direction = _message_direction(message, prefix)
                if direction == "unknown":
                    unknown_count += 1
                elif direction == "outgoing":
                    outgoing_count += 1
                else:
                    incoming_messages.append(
                        (message, prefix, index, _message_timestamp(prefix))
                    )

            if incoming_messages:
                if all(timestamp is not None for _, _, _, timestamp in incoming_messages):
                    last, prefix, _, _ = max(
                        incoming_messages,
                        key=lambda candidate: (
                            candidate[3] or datetime.min,
                            candidate[2],
                        ),
                    )
                else:
                    last, prefix, _, _ = incoming_messages[-1]
                uses_data_prefix = True
                LOGGER.debug(
                    "Mensajes clasificados por remitente: entrantes=%s, propios=%s, "
                    "sin remitente=%s, con hora reconocida=%s.",
                    len(incoming_messages),
                    outgoing_count,
                    unknown_count,
                    sum(timestamp is not None for _, _, _, timestamp in incoming_messages),
                )
            else:
                LOGGER.debug(
                    "No se identificaron mensajes entrantes: propios=%s, "
                    "sin remitente=%s.",
                    outgoing_count,
                    unknown_count,
                )
                return None
    if count == 0:
        selector_counts: dict[str, int] = {}
        for selector in (
            "#main [data-pre-plain-text]",
            "#main span.selectable-text",
            '#main [data-testid*="msg"]',
        ):
            try:
                selector_counts[selector] = page.locator(selector).count()
            except Exception:  # noqa: BLE001
                selector_counts[selector] = -1
        LOGGER.debug(
            "No se encontraron mensajes entrantes con el selector de WhatsApp Web; "
            "conteos alternativos: %s",
            selector_counts,
        )
        return None

    if not uses_data_prefix:
        last = messages.nth(count - 1)
    text = _extract_text(last)
    if not text:
        LOGGER.info("Mensaje sin texto (multimedia); se omite.")
        return None

    if not uses_data_prefix:
        prefix = ""
        pre = last.locator("[data-pre-plain-text]").first
        try:
            if pre.count() > 0:
                prefix = pre.get_attribute("data-pre-plain-text") or ""
        except Exception:  # noqa: BLE001
            prefix = ""

    title = _chat_title(page, expected_title) or _chat_title(page) or "chat-desconocido"
    legacy_fingerprint = hashlib.sha256(
        f"{title}|{prefix}|{text}".encode("utf-8")
    ).hexdigest()[:24]
    raw_message_id = _message_id(last)
    message_id = (
        hashlib.sha256(raw_message_id.encode("utf-8")).hexdigest()[:24]
        if raw_message_id
        else ""
    )
    fingerprint_source = f"{title}|{message_id}" if message_id else f"{title}|{prefix}|{text}"
    fingerprint = hashlib.sha256(fingerprint_source.encode("utf-8")).hexdigest()[:24]
    return ChatSnapshot(
        title=title,
        text=text,
        fingerprint=fingerprint,
        prefix=prefix,
        message_id=message_id,
        legacy_fingerprint=legacy_fingerprint,
    )


def _chat_key(title: str) -> str:
    return hashlib.sha256(normalize(title).encode("utf-8")).hexdigest()[:24]


def _read_authorized_chat(page: Page, settings: Settings) -> ChatSnapshot | None:
    active_title = _chat_title(page, settings.allowed_chat)
    if not active_title:
        row = find_authorized_row(page, settings.allowed_chat)
        if row is None:
            LOGGER.debug("No se encontró el chat autorizado en la lista.")
            if _message_requests_visible(page):
                LOGGER.warning(
                    "WhatsApp muestra 'Solicitudes de mensajes'. "
                    "Guarda el número como contacto o acepta la solicitud para que el bot lo vea."
                )
            return None
        try:
            row.scroll_into_view_if_needed(timeout=3000)
            row.click(timeout=5000)
        except Exception as exc:  # noqa: BLE001
            LOGGER.warning("No se pudo abrir el chat autorizado: %s", exc)
            return None
        page.wait_for_timeout(700)
        if not _chat_title(page, settings.allowed_chat):
            LOGGER.warning("El chat autorizado no quedó abierto después del clic.")
            return None
        LOGGER.debug("Se abrió el chat autorizado desde la lista.")
    else:
        LOGGER.debug("El chat autorizado ya está abierto.")

    snapshot = read_chat(page, settings.allowed_chat)
    if snapshot is not None and not _same_chat_identifier(
        snapshot.title,
        settings.allowed_chat,
    ):
        LOGGER.warning("El chat abierto no coincide con el chat autorizado; se omite.")
        return None
    return snapshot


def prime_authorized_chat(page: Page, settings: Settings, state: ReplyState) -> None:
    snapshot = _read_authorized_chat(page, settings)
    if snapshot is None:
        return

    chat_key = _chat_key(snapshot.title)
    if not state.has_processed_incoming(chat_key):
        state.mark(chat_key, snapshot.fingerprint, snapshot.message_id)
        LOGGER.info(
            "Se guardó el mensaje actual como referencia inicial; se responderán los siguientes."
        )
    LOGGER.info("Chat autorizado listo para recibir mensajes.")


def _message_box(page: Page) -> Locator | None:
    for selector in MESSAGE_BOX_SELECTORS:
        locator = page.locator(selector).first
        try:
            if locator.count() > 0 and locator.is_visible():
                return locator
        except Exception:  # noqa: BLE001
            continue
    return None


def send_reply(page: Page, text: str) -> None:
    box = _message_box(page)
    if box is None:
        raise RuntimeError("No se encontró el cuadro de texto del chat abierto.")

    box.click()
    page.wait_for_timeout(200)
    page.keyboard.press("Control+A")
    page.keyboard.press("Backspace")

    lines = text.split("\n")
    for index, line in enumerate(lines):
        if line:
            page.keyboard.type(line, delay=5)
        if index < len(lines) - 1:
            page.keyboard.press("Shift+Enter")

    page.keyboard.press("Enter")
    page.wait_for_timeout(900)
    page.keyboard.press("Escape")
    LOGGER.info("Respuesta enviada.")


def process_authorized_chat(
    page: Page,
    settings: Settings,
    state: ReplyState,
    flow: OnboardingFlow,
) -> int:
    snapshot = _read_authorized_chat(page, settings)
    if snapshot is None:
        return 0

    chat_key = _chat_key(snapshot.title)
    if not state.has_chat(chat_key):
        state.mark(chat_key, snapshot.fingerprint, snapshot.message_id)
        LOGGER.info(
            "Se guardó el mensaje actual como referencia inicial; se responderán los siguientes."
        )
        LOGGER.info("Chat autorizado listo para recibir mensajes.")
        return 0

    if state.seen(
        chat_key,
        snapshot.fingerprint,
        snapshot.message_id,
        snapshot.legacy_fingerprint,
    ):
        LOGGER.debug("No hay mensajes nuevos en el chat autorizado.")
        return 0

    reply = flow.handle(chat_key, snapshot.text)
    send_reply(page, reply)
    state.mark(chat_key, snapshot.fingerprint, snapshot.message_id)
    page.wait_for_timeout(500)
    return 1


def _run_session(
    settings: Settings,
    state: ReplyState,
    flow: OnboardingFlow,
    once: bool,
) -> int:
    total = 0
    with sync_playwright() as playwright:
        LOGGER.info("Sesión persistente: %s", settings.session_dir)
        context: BrowserContext = playwright.chromium.launch_persistent_context(
            user_data_dir=str(settings.session_dir),
            headless=settings.headless,
            viewport={"width": 1280, "height": 900},
            locale="es-MX",
        )
        try:
            page = context.pages[0] if context.pages else context.new_page()
            wait_for_login(page)
            prime_authorized_chat(page, settings, state)

            if once:
                return process_authorized_chat(page, settings, state, flow)

            while True:
                try:
                    total += process_authorized_chat(page, settings, state, flow)
                except KeyboardInterrupt:
                    raise
                except Exception as exc:  # noqa: BLE001
                    LOGGER.exception("Error en una pasada; se reintenta: %s", exc)
                page.wait_for_timeout(int(settings.poll_seconds * 1000))
        finally:
            try:
                context.close()
            except Exception:  # noqa: BLE001
                pass
    return total


def run_bot(settings: Settings, once: bool = False) -> None:
    if not settings.allowed_chat:
        raise ValueError(
            "Configura WHATSAPP_ALLOWED_CHAT con el nombre exacto de tu chat antes de iniciar el bot."
        )
    if not settings.platform_admin_username or not settings.platform_admin_password:
        raise ValueError(
            "Configura PLATFORM_ADMIN_USERNAME y PLATFORM_ADMIN_PASSWORD en el .env del bot antes de iniciar."
        )

    settings.session_dir.mkdir(parents=True, exist_ok=True)
    state = ReplyState(settings.state_file)
    flow = OnboardingFlow(Provisioner(settings))
    backoff = 3

    LOGGER.info("URL base de Cita:AI: %s", settings.base_url)

    while True:
        try:
            _run_session(settings, state, flow, once)
            if once:
                return
        except KeyboardInterrupt:
            LOGGER.info("Bot detenido por el usuario.")
            return
        except Exception as exc:  # noqa: BLE001
            LOGGER.exception("Fallo la sesión de WhatsApp: %s", exc)
            if once:
                raise
            LOGGER.info("Se reinicia en %s segundos...", backoff)
            time.sleep(backoff)
            backoff = min(backoff * 2, 60)
        else:
            backoff = 3
