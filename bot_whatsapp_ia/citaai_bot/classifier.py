"""Clasificación de mensajes: Gemini si está disponible, reglas locales como respaldo."""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass

from .catalog import Business, BUSINESSES, find_business, normalize, ranked_businesses, match_aliases
from .config import Settings

LOGGER = logging.getLogger(__name__)

VALID_INTENTS = {"booking", "pricing", "access", "greeting", "question", "other"}


@dataclass(frozen=True)
class Classification:
    business: Business | None
    candidates: tuple[Business, ...]
    intent: str
    source: str
    confidence: float = 0.0
    reason: str = ""


def detect_intent(message: str) -> str:
    text = normalize(message)
    if not text:
        return "other"
    if re.search(r"\b(precio|cuesta|cuanto|tarifa|cobran|costo|coste)\b", text):
        return "pricing"
    if re.search(r"\b(cita|agendar|agenda|reservar|reserva|horario|turno|disponibilidad)\b", text):
        return "booking"
    if re.search(r"\b(link|enlace|acceso|entrar|pagina|url|app|aplicacion)\b", text):
        return "access"
    if re.search(r"\b(hola|buen dia|buenas|hey|saludos|que tal)\b", text):
        return "greeting"
    if re.search(r"\b(gracias|perfecto|ok|vale)\b", text):
        return "other"
    return "question"


def _keyword_classification(message: str) -> Classification:
    scores = match_aliases(message)
    ranked = ranked_businesses(scores)
    intent = detect_intent(message)

    if not ranked:
        return Classification(
            business=None,
            candidates=(),
            intent=intent,
            source="keywords",
            reason="sin coincidencias",
        )

    if len(ranked) == 1:
        return Classification(
            business=ranked[0],
            candidates=(ranked[0],),
            intent=intent,
            source="keywords",
            confidence=min(1.0, scores[ranked[0].slug] / 10),
            reason="coincidencia única",
        )

    top_score = scores[ranked[0].slug]
    second_score = scores[ranked[1].slug]
    if top_score > second_score:
        return Classification(
            business=ranked[0],
            candidates=(ranked[0], ranked[1]),
            intent=intent,
            source="keywords",
            confidence=min(1.0, (top_score - second_score + 3) / 10),
            reason="mejor puntaje",
        )

    return Classification(
        business=None,
        candidates=tuple(ranked[:3]),
        intent=intent,
        source="keywords",
        reason="empate entre negocios",
    )


def _strip_code_fence(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```[a-zA-Z]*\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _gemini_classification(message: str, settings: Settings) -> Classification | None:
    if not settings.gemini_api_key:
        return None

    try:
        from google import genai
        from google.genai import types
    except ImportError:
        LOGGER.warning("google-genai no está instalado; se usan reglas locales.")
        return None

    catalog_lines = []
    for business in BUSINESSES:
        catalog_lines.append(
            f"- {business.slug}: {business.name} ({business.business_type}). "
            f"Señales: {', '.join(business.aliases[:12])}."
        )

    prompt = (
        "Eres el clasificador de mensajes de Cita:AI, un SaaS de citas multi-negocio.\n"
        "Tu única tarea es identificar a qué negocio se refiere el usuario y su intención.\n\n"
        "Negocios disponibles:\n"
        + "\n".join(catalog_lines)
        + "\n\n"
        "Reglas:\n"
        "1. Si el mensaje menciona claramente un negocio, servicio o tipo de mascota/vehículo, elige ese negocio.\n"
        "2. Si saluda o pide una cita sin decir el negocio, responde \"unknown\".\n"
        "3. Si hay duda entre varios, responde \"unknown\".\n"
        "4. No inventes negocios fuera de la lista.\n"
        "5. Devuelve SOLO un objeto JSON válido, sin markdown ni explicaciones.\n\n"
        "Formato:\n"
        '{"business":"barberia-elite|veterinaria-petcare|taller-mecanico|unknown",'
        '"intent":"booking|pricing|access|greeting|question|other",'
        '"confidence":0.0,"reason":"texto breve"}\n\n'
        f"Mensaje del usuario:\n{message}"
    )

    try:
        client = genai.Client(api_key=settings.gemini_api_key)
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.0,
                response_mime_type="application/json",
            ),
        )
        raw = _strip_code_fence(response.text or "")
        data = json.loads(raw)
    except Exception as exc:  # noqa: BLE001 - cualquier fallo de red/cuota debe caer al respaldo
        LOGGER.warning("Gemini no disponible (%s); se usan reglas locales.", exc)
        return None

    raw_business = str(data.get("business", "unknown")).strip()
    business = find_business(raw_business)
    intent = str(data.get("intent", "other")).strip().lower()
    if intent not in VALID_INTENTS:
        intent = detect_intent(message)
    try:
        confidence = float(data.get("confidence", 0.0))
    except (TypeError, ValueError):
        confidence = 0.0

    if business is None:
        return Classification(
            business=None,
            candidates=(),
            intent=intent,
            source="gemini",
            confidence=max(0.0, min(1.0, confidence)),
            reason=str(data.get("reason", "desconocido")),
        )

    return Classification(
        business=business,
        candidates=(business,),
        intent=intent,
        source="gemini",
        confidence=max(0.0, min(1.0, confidence)),
        reason=str(data.get("reason", "")),
    )


def classify(message: str, settings: Settings) -> Classification:
    keyword = _keyword_classification(message)

    if not settings.use_ai or not settings.gemini_api_key:
        return keyword

    ai = _gemini_classification(message, settings)
    if ai is None:
        return keyword

    if ai.business is not None:
        # Si las reglas locales encuentran un negocio con puntaje alto y Gemini
        # devuelve otro, preferimos la evidencia textual explícita.
        keyword_scores = match_aliases(message)
        keyword_business = keyword.business
        if (
            keyword_business is not None
            and keyword_business.slug != ai.business.slug
            and keyword_scores.get(keyword_business.slug, 0) >= 9
        ):
            LOGGER.info(
                "Conflicto Gemini/reglas: Gemini=%s, reglas=%s. Se usan reglas.",
                ai.business.slug,
                keyword_business.slug,
            )
            return keyword
        return ai

    # Gemini no identificó negocio; si las reglas sí, usamos las reglas.
    if keyword.business is not None or keyword.candidates:
        return keyword
    return ai
