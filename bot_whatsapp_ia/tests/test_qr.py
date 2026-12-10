from __future__ import annotations

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from citaai_bot.qr import build_chat_url, generate_chat_qr


class ChatQrTests(unittest.TestCase):
    def test_builds_prefilled_whatsapp_link(self) -> None:
        url = build_chat_url("+52 (123) 456-7890")

        self.assertEqual(
            url,
            "https://wa.me/521234567890?text=Hola%2C+quiero+crear+mi+negocio+en+Cita%3AAI",
        )

    def test_rejects_missing_or_invalid_phone_number(self) -> None:
        with self.assertRaises(ValueError):
            build_chat_url("")

    def test_generates_chat_qr_svg(self) -> None:
        with TemporaryDirectory() as directory:
            output = Path(directory) / "chat.svg"
            generate_chat_qr("+521234567890", output)

            self.assertTrue(output.is_file())
            self.assertIn("<svg", output.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
