"""Composición de respuestas para WhatsApp."""

from __future__ import annotations

from .catalog import Business, BUSINESSES, build_link
from .classifier import Classification


def _link_line(base_url: str, business: Business) -> str:
    return f"{business.name}: {build_link(base_url, business)}"


def build_reply(classification: Classification, base_url: str) -> str:
    if classification.business is not None:
        business = classification.business
        link = build_link(base_url, business)

        if classification.intent == "pricing":
            detail = "Ahí puedes ver los servicios y precios antes de agendar."
        elif classification.intent == "access":
            detail = "Ahí puedes entrar directo a tu espacio."
        else:
            detail = "Ahí eliges el servicio, la fecha y la hora."

        return (
            f"¡Claro! {business.intro}\n"
            f"{link}\n\n"
            f"{detail}\n"
            "Si tienes dudas, respóndeme por aquí."
        )

    candidates = classification.candidates or BUSINESSES
    if len(candidates) == 1:
        business = candidates[0]
        return (
            "Creo que te refieres a este negocio:\n"
            f"{_link_line(base_url, business)}\n\n"
            "Ábrelo y ahí continúas con tu cita."
        )

    lines = [
        "Con gusto te ayudo. Para darte el enlace correcto, ¿cuál de estos negocios te interesa?",
        "",
    ]
    for business in candidates:
        lines.append(f"• {_link_line(base_url, business)}")
    lines.extend(
        [
            "",
            "Responde con el nombre del negocio y te comparto el enlace exacto.",
        ]
    )
    return "\n".join(lines)
