"""Catálogo de negocios de demo, alias y utilidades de texto."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass


@dataclass(frozen=True)
class Business:
    slug: str
    name: str
    short_name: str
    business_type: str
    route: str
    aliases: tuple[str, ...]
    intro: str


BUSINESSES: tuple[Business, ...] = (
    Business(
        slug="barberia-elite",
        name="Barbería Elite",
        short_name="Barbería",
        business_type="barbershop",
        route="/t/barberia-elite/appointments",
        aliases=(
            "barberia elite",
            "barberia-elite",
            "barberia",
            "barber",
            "elite",
            "corte de pelo",
            "corte",
            "cortes",
            "barba",
            "barbas",
            "afeitado",
            "fade",
            "degradado",
            "cabello",
            "pelo",
            "peluqueria",
            "estilista",
            "haircut",
            "barber shop",
            "barbershop",
            "shave",
        ),
        intro="Para agendar tu cita en Barbería Elite, entra aquí:",
    ),
    Business(
        slug="veterinaria-petcare",
        name="Veterinaria PetCare",
        short_name="Veterinaria",
        business_type="veterinary",
        route="/t/veterinaria-petcare/customers",
        aliases=(
            "veterinaria petcare",
            "veterinaria-petcare",
            "petcare",
            "pet care",
            "veterinaria",
            "veterinario",
            "mascota",
            "mascotas",
            "perro",
            "perra",
            "perrito",
            "gato",
            "gata",
            "gatito",
            "vacuna",
            "vacunas",
            "consulta veterinaria",
            "consulta",
            "esterilizacion",
            "desparasitar",
            "pet",
            "dog",
            "cat",
            "vet",
            "vaccine",
        ),
        intro="Para la consulta de tu mascota en Veterinaria PetCare, entra aquí:",
    ),
    Business(
        slug="taller-mecanico",
        name="Taller MotorLab",
        short_name="Taller",
        business_type="auto_repair",
        route="/t/taller-mecanico/appointments",
        aliases=(
            "taller motorlab",
            "motorlab",
            "taller mecanico",
            "taller-mecanico",
            "taller",
            "mecanico",
            "mecanica",
            "carro",
            "coche",
            "auto",
            "vehiculo",
            "camioneta",
            "motor",
            "reparacion",
            "reparar",
            "servicio automotriz",
            "aceite",
            "frenos",
            "llantas",
            "orden de servicio",
            "car",
            "mechanic",
            "repair",
            "oil change",
        ),
        intro="Para tu vehículo en Taller MotorLab, entra aquí:",
    ),
)

BUSINESS_BY_SLUG: dict[str, Business] = {business.slug: business for business in BUSINESSES}
BUSINESS_BY_NAME: dict[str, Business] = {business.name.lower(): business for business in BUSINESSES}


def normalize(text: str) -> str:
    """Quita acentos, pasa a minúsculas y deja solo letras/números separados por espacios."""
    decomposed = unicodedata.normalize("NFKD", text)
    without_accents = "".join(char for char in decomposed if not unicodedata.combining(char))
    lowered = without_accents.lower()
    cleaned = re.sub(r"[^a-z0-9]+", " ", lowered)
    return re.sub(r"\s+", " ", cleaned).strip()


def build_link(base_url: str, business: Business) -> str:
    return f"{base_url.rstrip('/')}{business.route}"


def find_business(value: str | None) -> Business | None:
    if not value:
        return None
    slug = normalize(value).replace(" ", "-")
    return BUSINESS_BY_SLUG.get(slug)


def match_aliases(message: str) -> dict[str, int]:
    """Devuelve puntajes por slug según los alias presentes en el mensaje."""
    normalized = normalize(message)
    scores: dict[str, int] = {}
    for business in BUSINESSES:
        score = 0
        for alias in business.aliases:
            normalized_alias = normalize(alias)
            if not normalized_alias:
                continue
            pattern = rf"(?<![a-z0-9]){re.escape(normalized_alias)}(?![a-z0-9])"
            if re.search(pattern, normalized):
                # Los alias compuestos pesan más que una palabra suelta.
                score += 3 + len(normalized_alias.split())
        scores[business.slug] = score
    return scores


def ranked_businesses(scores: dict[str, int]) -> list[Business]:
    ordered = sorted(
        ((slug, score) for slug, score in scores.items() if score > 0),
        key=lambda item: item[1],
        reverse=True,
    )
    return [BUSINESS_BY_SLUG[slug] for slug, _ in ordered]
