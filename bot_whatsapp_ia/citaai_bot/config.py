"""Configuración del bot, cargada desde variables de entorno o .env."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BOT_DIR / ".env")
load_dotenv(BOT_DIR.parent / ".env")


def _flag(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "si", "sí", "on"}


@dataclass(frozen=True)
class Settings:
    base_url: str
    api_base_url: str
    platform_admin_username: str
    platform_admin_password: str
    whatsapp_phone_number: str
    allowed_chat: str
    gemini_api_key: str
    gemini_model: str
    poll_seconds: float
    session_dir: Path
    state_file: Path
    headless: bool
    use_ai: bool


def load_settings() -> Settings:
    base_url = os.getenv("CITA_AI_BASE_URL", "http://127.0.0.1:5174").strip().rstrip("/")
    if not base_url:
        base_url = "http://127.0.0.1:5174"

    api_base_url = os.getenv(
        "CITA_AI_API_URL",
        "http://127.0.0.1:8001/api/v1",
    ).strip().rstrip("/")
    if not api_base_url:
        api_base_url = "http://127.0.0.1:8001/api/v1"

    session_dir = Path(os.getenv("WHATSAPP_SESSION_DIR", str(BOT_DIR / ".whatsapp_ia_session")))
    if not session_dir.is_absolute():
        session_dir = (BOT_DIR / session_dir).resolve()

    state_file = Path(os.getenv("WHATSAPP_STATE_FILE", str(BOT_DIR / ".whatsapp_ia_state.json")))
    if not state_file.is_absolute():
        state_file = (BOT_DIR / state_file).resolve()

    try:
        poll_seconds = max(1.0, float(os.getenv("BOT_POLL_SECONDS", "5")))
    except ValueError:
        poll_seconds = 5.0

    return Settings(
        base_url=base_url,
        api_base_url=api_base_url,
        platform_admin_username=os.getenv("PLATFORM_ADMIN_USERNAME", "superadmin").strip(),
        platform_admin_password=os.getenv("PLATFORM_ADMIN_PASSWORD", ""),
        whatsapp_phone_number=os.getenv("WHATSAPP_PHONE_NUMBER", "").strip(),
        allowed_chat=os.getenv("WHATSAPP_ALLOWED_CHAT", "").strip(),
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        poll_seconds=poll_seconds,
        session_dir=session_dir,
        state_file=state_file,
        headless=_flag("BOT_HEADLESS", False),
        use_ai=_flag("BOT_USE_AI", True),
    )
