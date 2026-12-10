from __future__ import annotations

import unittest

from citaai_bot.onboarding import OnboardingFlow
from citaai_bot.provisioning import CreatedBusiness, TenantExists


class FakeProvisioner:
    def __init__(self) -> None:
        self.calls: list[dict[str, str]] = []
        self.duplicate_once = False

    def create(self, **kwargs: str) -> CreatedBusiness:
        self.calls.append(kwargs)
        if self.duplicate_once:
            self.duplicate_once = False
            raise TenantExists("clinica-luna")
        return CreatedBusiness(
            slug="clinica-luna",
            name=kwargs["name"],
            business_type=kwargs["business_type"],
            login_url="http://localhost:5174/login?tenant=clinica-luna",
            email=kwargs["admin_email"],
            password="Cita-ABCD2345",
        )


class OnboardingFlowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.provisioner = FakeProvisioner()
        self.flow = OnboardingFlow(self.provisioner)

    def test_creates_only_after_confirmation_with_required_admin_data(self) -> None:
        chat = "test-chat"
        self.assertIn("1) Barbería", self.flow.handle(chat, "Hola"))
        name_prompt = self.flow.handle(chat, "2")
        self.assertIn("veterinaria", name_prompt)
        self.assertIn("negocio", name_prompt)
        self.assertIn("nombre y apellido", self.flow.handle(chat, "Clínica Luna"))
        self.assertIn("correo", self.flow.handle(chat, "Ana María Pérez"))
        confirmation = self.flow.handle(chat, "ANA@EXAMPLE.COM")
        self.assertIn("Responde SI", confirmation)
        self.assertEqual(self.provisioner.calls, [])

        reply = self.flow.handle(chat, "sí")

        self.assertIn("http://localhost:5174/login?tenant=clinica-luna", reply)
        self.assertIn("ana@example.com", reply)
        self.assertIn("Cita-ABCD2345", reply)
        self.assertEqual(
            self.provisioner.calls,
            [
                {
                    "name": "Clínica Luna",
                    "business_type": "veterinary",
                    "admin_nombres": "Ana",
                    "admin_apellidos": "María Pérez",
                    "admin_email": "ana@example.com",
                }
            ],
        )

    def test_rejects_invalid_email_without_advancing(self) -> None:
        chat = "test-chat"
        self.flow.handle(chat, "hola")
        self.flow.handle(chat, "1")
        self.flow.handle(chat, "Barbería Luna")
        self.flow.handle(chat, "Ana Pérez")

        reply = self.flow.handle(chat, "correo-invalido")

        self.assertIn("no parece válido", reply)
        self.assertEqual(self.provisioner.calls, [])

    def test_duplicate_slug_asks_for_another_business_name(self) -> None:
        chat = "test-chat"
        self.flow.handle(chat, "hola")
        self.flow.handle(chat, "3")
        self.flow.handle(chat, "Taller Luna")
        self.flow.handle(chat, "Ana Pérez")
        self.flow.handle(chat, "ana@example.com")
        self.provisioner.duplicate_once = True

        reply = self.flow.handle(chat, "si")

        self.assertIn("ya está ocupado", reply)
        self.assertIn("otro nombre", reply)
        self.assertEqual(len(self.provisioner.calls), 1)

    def test_cancel_clears_pending_flow(self) -> None:
        chat = "test-chat"
        self.flow.handle(chat, "hola")

        reply = self.flow.handle(chat, "cancelar")

        self.assertIn("No se creó", reply)
        self.assertIn("1) Barbería", self.flow.handle(chat, "hola"))


if __name__ == "__main__":
    unittest.main()
