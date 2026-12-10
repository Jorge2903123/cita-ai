"""Flujo conversacional para crear un negocio y su primer administrador."""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass

from .catalog import normalize
from .provisioning import (
    BUSINESS_TYPE_LABELS,
    CreatedBusiness,
    Provisioner,
    ProvisioningError,
    TenantExists,
)

LOGGER = logging.getLogger(__name__)

TYPE_KEYWORDS = {
    "barbershop": ("barberia", "barber", "peluqueria"),
    "veterinary": ("veterinaria", "veterinario", "mascota", "perro", "gato", "vet"),
    "auto_repair": ("taller", "mecanico", "mecanica", "automotriz", "carro", "vehiculo"),
}
TYPE_NUMBERS = {
    "1": "barbershop",
    "uno": "barbershop",
    "2": "veterinary",
    "dos": "veterinary",
    "3": "auto_repair",
    "tres": "auto_repair",
}
CANCEL_WORDS = {"cancelar", "cancel", "salir", "olvidalo"}
MENU_WORDS = {"menu", "menú", "opciones", "reiniciar"}
YES_WORDS = {"si", "sí", "confirmar", "confirmo", "adelante"}
NO_WORDS = {"no", "corregir", "editar"}
GREETINGS = {"hola", "buenas", "buenos dias", "buenas tardes", "buenas noches", "hey"}
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@dataclass(frozen=True)
class Pending:
    stage: str
    business_type: str | None = None
    business_name: str | None = None
    admin_nombres: str | None = None
    admin_apellidos: str | None = None
    admin_email: str | None = None


def detect_business_type(text: str) -> str | None:
    normalized = normalize(text)
    if normalized in TYPE_NUMBERS:
        return TYPE_NUMBERS[normalized]

    scores = {
        business_type: sum(
            1
            for keyword in keywords
            if re.search(rf"(?<![a-z0-9]){re.escape(keyword)}(?![a-z0-9])", normalized)
        )
        for business_type, keywords in TYPE_KEYWORDS.items()
    }
    matches = [(business_type, score) for business_type, score in scores.items() if score > 0]
    if not matches:
        return None

    best_score = max(score for _, score in matches)
    best_matches = [business_type for business_type, score in matches if score == best_score]
    return best_matches[0] if len(best_matches) == 1 else None


def is_signup_request(text: str) -> bool:
    normalized = normalize(text)
    phrases = (
        "crear negocio",
        "crear mi negocio",
        "quiero crear",
        "quiero un negocio",
        "quiero mi negocio",
        "negocio nuevo",
        "registrar negocio",
        "quiero una cuenta",
        "empezar",
        "comenzar",
    )
    return any(phrase in normalized for phrase in phrases)


def is_greeting(text: str) -> bool:
    normalized = normalize(text)
    return normalized in GREETINGS or normalized.split(" ", 1)[0] in GREETINGS


def clean_business_name(text: str) -> str | None:
    name = re.sub(
        r"^(?:se llama|mi negocio se llama|el negocio se llama|mi negocio es|el negocio es|es)\s+",
        "",
        text.strip().strip("\"'“”"),
        flags=re.IGNORECASE,
    ).strip(" .,;:!¿?¡\n\t")
    if len(name) < 2 or not any(character.isalpha() for character in name):
        return None
    return name[:120]


def split_person_name(text: str) -> tuple[str, str] | None:
    cleaned = re.sub(r"^(?:me llamo|soy|mi nombre es)\s+", "", text.strip(), flags=re.IGNORECASE)
    parts = cleaned.split()
    if len(parts) < 2 or any(not part.replace("-", "").replace("'", "").isalpha() for part in parts):
        return None
    return parts[0], " ".join(parts[1:])


def clean_email(text: str) -> str | None:
    email = text.strip().lower()
    if len(email) > 255 or not EMAIL_PATTERN.fullmatch(email):
        return None
    return email


def ask_type_reply() -> str:
    return (
        "¡Hola! Soy el asistente de Cita:AI. Te guío para crear el espacio de tu negocio.\n\n"
        "¿Qué tipo de negocio quieres crear?\n"
        "1) Barbería\n"
        "2) Veterinaria\n"
        "3) Taller mecánico\n\n"
        "Escribe el número o el tipo de negocio. En cualquier momento puedes escribir \"cancelar\"."
    )


def ask_business_name_reply(business_type: str) -> str:
    label = BUSINESS_TYPE_LABELS[business_type]
    article = "un" if business_type == "auto_repair" else "una"
    return f"Perfecto, {article} {label.lower()}. ¿Cómo se llama tu negocio?"


def confirmation_reply(pending: Pending) -> str:
    business_type = BUSINESS_TYPE_LABELS[pending.business_type or ""]
    full_name = f"{pending.admin_nombres} {pending.admin_apellidos}"
    return (
        "Revisa los datos antes de crear el espacio:\n\n"
        f"Tipo: {business_type}\n"
        f"Negocio: {pending.business_name}\n"
        f"Administrador: {full_name}\n"
        f"Correo de acceso: {pending.admin_email}\n\n"
        "Responde SI para confirmar o NO para cancelar."
    )


def creation_reply(created: CreatedBusiness) -> str:
    return (
        f"¡Listo! El espacio de \"{created.name}\" ya está creado.\n\n"
        f"Dashboard: {created.login_url}\n"
        f"Usuario: {created.email}\n"
        f"Contraseña inicial: {created.password}\n\n"
        "Guarda estos datos. Esta contraseña de demo no vence automáticamente; "
        "no la reutilices en otros servicios."
    )


def cancel_reply() -> str:
    return "No se creó ningún negocio. Cuando quieras empezar, escribe \"crear negocio\"."


def error_reply() -> str:
    return (
        "No pude completar el alta. El backend puede haber dejado un registro incompleto; "
        "no vuelvas a enviar el mismo nombre todavía. Revisa el servidor y luego inténtalo de nuevo."
    )


class OnboardingFlow:
    """Guarda el paso actual por chat y crea el negocio solo tras confirmación."""

    def __init__(self, provisioner: Provisioner) -> None:
        self.provisioner = provisioner
        self._pending: dict[str, Pending] = {}

    def reset(self, chat_key: str) -> None:
        self._pending.pop(chat_key, None)

    def handle(self, chat_key: str, text: str) -> str:
        normalized = normalize(text)
        if normalized in CANCEL_WORDS:
            self.reset(chat_key)
            return cancel_reply()
        if normalized in MENU_WORDS:
            self._pending[chat_key] = Pending(stage="awaiting_type")
            return ask_type_reply()

        pending = self._pending.get(chat_key)
        if pending is not None:
            return self._continue(chat_key, text, pending)

        business_type = detect_business_type(text)
        if business_type is not None:
            self._pending[chat_key] = Pending(
                stage="awaiting_business_name",
                business_type=business_type,
            )
            return ask_business_name_reply(business_type)

        if is_greeting(text) or is_signup_request(text):
            self._pending[chat_key] = Pending(stage="awaiting_type")
            return ask_type_reply()

        return 'Para crear tu espacio en Cita:AI, escribe "crear negocio".'

    def _continue(
        self,
        chat_key: str,
        text: str,
        pending: Pending,
    ) -> str:
        if pending.stage == "awaiting_type":
            business_type = detect_business_type(text)
            if business_type is None:
                return ask_type_reply()
            next_pending = Pending(
                stage="awaiting_business_name",
                business_type=business_type,
            )
            self._pending[chat_key] = next_pending
            return ask_business_name_reply(business_type)

        if pending.stage == "awaiting_business_name":
            business_name = clean_business_name(text)
            if business_name is None:
                return "No entendí el nombre. Escríbelo como quieres que aparezca en tu dashboard."
            self._pending[chat_key] = Pending(
                stage="awaiting_admin_name",
                business_type=pending.business_type,
                business_name=business_name,
            )
            return "¿Cuál es tu nombre y apellido para crear la cuenta de administrador?"

        if pending.stage == "awaiting_admin_name":
            person_name = split_person_name(text)
            if person_name is None:
                return "Escribe tu nombre y al menos un apellido, por ejemplo: Ana Pérez."
            self._pending[chat_key] = Pending(
                stage="awaiting_admin_email",
                business_type=pending.business_type,
                business_name=pending.business_name,
                admin_nombres=person_name[0],
                admin_apellidos=person_name[1],
            )
            return "¿Qué correo usarás para iniciar sesión en tu dashboard?"

        if pending.stage == "awaiting_admin_email":
            email = clean_email(text)
            if email is None:
                return "Ese correo no parece válido. Escríbelo de nuevo, por ejemplo: nombre@correo.com."
            next_pending = Pending(
                stage="awaiting_confirmation",
                business_type=pending.business_type,
                business_name=pending.business_name,
                admin_nombres=pending.admin_nombres,
                admin_apellidos=pending.admin_apellidos,
                admin_email=email,
            )
            self._pending[chat_key] = next_pending
            return confirmation_reply(next_pending)

        if pending.stage == "awaiting_confirmation":
            if normalize(text) in YES_WORDS:
                return self._create(chat_key, pending)
            if normalize(text) in NO_WORDS:
                self.reset(chat_key)
                return cancel_reply()
            return "Responde SI para crear el negocio o NO para cancelar."

        self.reset(chat_key)
        return ask_type_reply()

    def _create(self, chat_key: str, pending: Pending) -> str:
        if not (
            pending.business_type
            and pending.business_name
            and pending.admin_nombres
            and pending.admin_apellidos
            and pending.admin_email
        ):
            self.reset(chat_key)
            return ask_type_reply()

        try:
            created = self.provisioner.create(
                name=pending.business_name,
                business_type=pending.business_type,
                admin_nombres=pending.admin_nombres,
                admin_apellidos=pending.admin_apellidos,
                admin_email=pending.admin_email,
            )
        except TenantExists:
            self._pending[chat_key] = Pending(
                stage="awaiting_business_name",
                business_type=pending.business_type,
            )
            return "Ese nombre ya está ocupado. Elige otro nombre para el negocio."
        except ProvisioningError:
            LOGGER.warning("No se pudo completar el alta del negocio solicitado.")
            self.reset(chat_key)
            return error_reply()

        self.reset(chat_key)
        LOGGER.info(
            "Negocio creado desde WhatsApp: %s (%s)",
            created.slug,
            created.business_type,
        )
        return creation_reply(created)
