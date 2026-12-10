"""Generación local del QR que abre el chat de WhatsApp."""

from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import urlencode

CHAT_START_MESSAGE = "Hola, quiero crear mi negocio en Cita:AI"


def build_chat_url(phone_number: str) -> str:
    digits = re.sub(r"\D", "", phone_number)
    if not 8 <= len(digits) <= 15:
        raise ValueError(
            "Configura WHATSAPP_PHONE_NUMBER en formato internacional, por ejemplo +521234567890."
        )
    return f"https://wa.me/{digits}?{urlencode({'text': CHAT_START_MESSAGE})}"


def generate_chat_qr(phone_number: str, output_path: Path) -> Path:
    try:
        import qrcode
        from qrcode.image.svg import SvgPathImage
    except ImportError as exc:
        raise ImportError("Instala las dependencias del bot para generar el QR.") from exc

    qr = qrcode.QRCode(
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=4,
    )
    qr.add_data(build_chat_url(phone_number))
    qr.make(fit=True)
    image = qr.make_image(image_factory=SvgPathImage)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    image.save(str(output_path))
    return output_path
