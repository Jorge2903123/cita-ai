"""Alta de negocios usando el contrato de plataforma de FastAPI Cita:AI."""

from __future__ import annotations

import json
import logging
import re
import secrets
import unicodedata
import urllib.error
import urllib.request
from dataclasses import dataclass

from .config import Settings

LOGGER = logging.getLogger(__name__)

BUSINESS_TYPE_LABELS = {
    "barbershop": "Barbería",
    "veterinary": "Veterinaria",
    "auto_repair": "Taller mecánico",
}

BUSINESS_TYPE_GIROS = {
    "barbershop": "barberia",
    "veterinary": "veterinaria",
    "auto_repair": "taller",
}

PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class ProvisioningError(Exception):
    """No se pudo crear el negocio (red, configuración o error del servidor)."""


class TenantExists(ProvisioningError):
    """Ya hay un negocio con ese slug."""

    def __init__(self, slug: str) -> None:
        super().__init__("Ese identificador de negocio ya está ocupado.")
        self.slug = slug


@dataclass(frozen=True)
class CreatedBusiness:
    slug: str
    name: str
    business_type: str
    login_url: str
    email: str
    password: str


def slugify(name: str) -> str:
    decomposed = unicodedata.normalize("NFKD", name)
    without_accents = "".join(char for char in decomposed if not unicodedata.combining(char))
    slug = re.sub(r"[^a-z0-9]+", "-", without_accents.lower()).strip("-")
    return slug[:60].strip("-")


def synthetic_password() -> str:
    body = "".join(secrets.choice(PASSWORD_ALPHABET) for _ in range(8))
    return f"Cita-{body}"


class Provisioner:
    """Cliente mínimo de `/platform/auth/login` y `POST /platform/negocios`."""

    def __init__(self, settings: Settings) -> None:
        self.api_base_url = settings.api_base_url.rstrip("/")
        self.platform_admin_username = settings.platform_admin_username
        self.platform_admin_password = settings.platform_admin_password
        self.frontend_url = settings.base_url.rstrip("/")

    def create(
        self,
        name: str,
        business_type: str,
        admin_nombres: str,
        admin_apellidos: str,
        admin_email: str,
    ) -> CreatedBusiness:
        slug = slugify(name)
        if len(slug) < 2:
            raise ProvisioningError("El nombre del negocio no es válido.")
        giro = BUSINESS_TYPE_GIROS.get(business_type)
        if giro is None:
            raise ProvisioningError("El tipo de negocio seleccionado no es válido.")
        if not self.platform_admin_username or not self.platform_admin_password:
            raise ProvisioningError(
                "Falta configurar PLATFORM_ADMIN_USERNAME y PLATFORM_ADMIN_PASSWORD en el .env del bot."
            )

        password = synthetic_password()
        token_data = self._post_json(
            f"{self.api_base_url}/platform/auth/login",
            {
                "usuario": self.platform_admin_username,
                "password": self.platform_admin_password,
            },
        )
        token = token_data.get("accessToken") or token_data.get("access_token")
        if not isinstance(token, str) or not token:
            raise ProvisioningError("El backend no devolvió una sesión de plataforma válida.")

        payload = {
            "slug": slug,
            "nombre": name.strip(),
            "giro": giro,
            "admin": {
                "nombres": admin_nombres.strip(),
                "apellidos": admin_apellidos.strip(),
                "correo": admin_email.strip().lower(),
                "password": password,
            },
        }
        data = self._post_json(
            f"{self.api_base_url}/platform/negocios",
            payload,
            headers={"Authorization": f"Bearer {token}"},
            duplicate_slug=slug,
        )
        created_slug = data.get("slug")
        if not isinstance(created_slug, str) or not created_slug:
            raise ProvisioningError("El backend respondió sin el identificador del negocio.")

        return CreatedBusiness(
            slug=created_slug,
            name=name,
            business_type=business_type,
            login_url=self.login_url(created_slug),
            email=admin_email.strip().lower(),
            password=password,
        )

    @staticmethod
    def _post_json(
        url: str,
        payload: dict[str, object],
        headers: dict[str, str] | None = None,
        duplicate_slug: str | None = None,
    ) -> dict[str, object]:
        request_headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        if headers:
            request_headers.update(headers)

        request = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers=request_headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                body = response.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as exc:
            if exc.code == 409 and duplicate_slug is not None:
                raise TenantExists(duplicate_slug) from exc
            if exc.code == 401:
                raise ProvisioningError(
                    "El backend rechazó el acceso de plataforma. Revisa la configuración del bot."
                ) from exc
            if exc.code == 422:
                raise ProvisioningError(
                    "El backend rechazó los datos del negocio o del administrador."
                ) from exc
            if exc.code >= 500:
                LOGGER.error(
                    "La API de Cita:AI devolvió HTTP %s durante la provisión.",
                    exc.code,
                )
                raise ProvisioningError(
                    "El backend falló durante el alta. Revisa si dejó un negocio inactivo antes de reintentar."
                ) from exc
            LOGGER.error("La API de Cita:AI devolvió HTTP %s.", exc.code)
            raise ProvisioningError("El backend no pudo completar la solicitud.") from exc
        except TimeoutError as exc:
            LOGGER.error("Se agotó el tiempo de espera al conectar con la API de Cita:AI.")
            raise ProvisioningError(
                "No se confirmó la respuesta del backend. Revisa si el negocio se creó antes de reintentar."
            ) from exc
        except urllib.error.URLError as exc:
            LOGGER.error("No se pudo conectar con la API de Cita:AI.")
            raise ProvisioningError(
                "No se pudo conectar con el backend. Revisa que esté encendido."
            ) from exc

        try:
            data = json.loads(body)
        except json.JSONDecodeError as exc:
            raise ProvisioningError("El backend devolvió una respuesta no válida.") from exc
        if not isinstance(data, dict):
            raise ProvisioningError("El backend devolvió una respuesta no válida.")
        return data

    def login_url(self, slug: str) -> str:
        return f"{self.frontend_url}/login?tenant={slug}"
