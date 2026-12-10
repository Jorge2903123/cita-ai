"""Punto de entrada del bot de WhatsApp de Cita:AI."""

from __future__ import annotations

import argparse
import dataclasses
import logging
import sys
from pathlib import Path

from citaai_bot.config import Settings, load_settings
from citaai_bot.onboarding import OnboardingFlow
from citaai_bot.provisioning import Provisioner
from citaai_bot.qr import generate_chat_qr


def _configure_output() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001 - consolas antiguas de Windows
        pass


def _dry_run(message: str, settings: Settings) -> int:
    flow = OnboardingFlow(Provisioner(settings))
    reply = flow.handle("dry-run", message)
    print("Respuesta que se enviaría:")
    print()
    print(reply)
    return 0


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Asistente de WhatsApp para crear negocios en Cita:AI.",
    )
    parser.add_argument(
        "--dry-run",
        metavar="MENSAJE",
        help="Muestra la respuesta inicial sin abrir WhatsApp ni llamar al backend.",
    )
    parser.add_argument(
        "--headless",
        action="store_true",
        help="Ejecuta el navegador sin ventana (requiere sesión ya iniciada).",
    )
    parser.add_argument(
        "--once",
        action="store_true",
        help="Procesa una pasada del chat autorizado y termina.",
    )
    parser.add_argument(
        "--poll",
        type=float,
        metavar="SEGUNDOS",
        help="Intervalo entre revisiones (por defecto BOT_POLL_SECONDS o 5).",
    )
    parser.add_argument("--session-dir", help="Ruta de la sesión persistente de WhatsApp Web.")
    parser.add_argument("--state-file", help="Ruta del JSON anti-duplicados.")
    parser.add_argument(
        "--chat-qr",
        action="store_true",
        help="Genera un QR para que una persona abra el chat de WhatsApp.",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Muestra logs detallados.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    _configure_output()
    parser = _build_parser()
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )
    logging.getLogger("playwright").setLevel(logging.WARNING)

    settings = load_settings()
    overrides: dict[str, object] = {}
    if args.headless:
        overrides["headless"] = True
    if args.poll is not None:
        overrides["poll_seconds"] = max(1.0, args.poll)
    if args.session_dir:
        overrides["session_dir"] = Path(args.session_dir).expanduser().resolve()
    if args.state_file:
        overrides["state_file"] = Path(args.state_file).expanduser().resolve()
    if overrides:
        settings = dataclasses.replace(settings, **overrides)  # type: ignore[arg-type]

    if args.dry_run is not None:
        return _dry_run(args.dry_run, settings)

    if args.chat_qr:
        output = Path(__file__).resolve().parent / "whatsapp_chat_qr.svg"
        try:
            generate_chat_qr(settings.whatsapp_phone_number, output)
        except (ImportError, ValueError) as exc:
            parser.error(str(exc))
        print(f"QR guardado en: {output}")
        return 0

    from citaai_bot.whatsapp import run_bot

    try:
        run_bot(settings, once=args.once)
    except KeyboardInterrupt:
        logging.getLogger(__name__).info("Bot detenido por el usuario.")
        return 130
    except ValueError as exc:
        logging.getLogger(__name__).error("%s", exc)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
