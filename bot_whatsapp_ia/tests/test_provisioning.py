from __future__ import annotations

import io
import json
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

from citaai_bot.provisioning import Provisioner, ProvisioningError, TenantExists


class FakeResponse:
    def __init__(self, payload: dict[str, str]) -> None:
        self.body = json.dumps(payload).encode("utf-8")

    def __enter__(self) -> FakeResponse:
        return self

    def __exit__(self, *_: object) -> None:
        return None

    def read(self) -> bytes:
        return self.body


def make_settings() -> SimpleNamespace:
    return SimpleNamespace(
        api_base_url="http://127.0.0.1:8001/api/v1",
        platform_admin_username="superadmin",
        platform_admin_password="local-test-secret",
        base_url="http://127.0.0.1:5174",
    )


class ProvisionerTests(unittest.TestCase):
    @patch("citaai_bot.provisioning.urllib.request.urlopen")
    def test_uses_platform_login_and_current_business_contract(self, urlopen: MagicMock) -> None:
        urlopen.side_effect = [
            FakeResponse({"accessToken": "platform-token"}),
            FakeResponse({"slug": "clinica-luna"}),
        ]
        provisioner = Provisioner(make_settings())

        created = provisioner.create(
            name="Clínica Luna",
            business_type="veterinary",
            admin_nombres="Ana",
            admin_apellidos="Pérez",
            admin_email="ANA@example.com",
        )

        requests = [call.args[0] for call in urlopen.call_args_list]
        self.assertEqual(requests[0].full_url, "http://127.0.0.1:8001/api/v1/platform/auth/login")
        self.assertEqual(
            json.loads(requests[0].data.decode("utf-8")),
            {"usuario": "superadmin", "password": "local-test-secret"},
        )
        self.assertEqual(requests[1].full_url, "http://127.0.0.1:8001/api/v1/platform/negocios")
        self.assertEqual(requests[1].get_header("Authorization"), "Bearer platform-token")

        business_payload = json.loads(requests[1].data.decode("utf-8"))
        self.assertEqual(
            {key: value for key, value in business_payload.items() if key != "admin"},
            {"slug": "clinica-luna", "nombre": "Clínica Luna", "giro": "veterinaria"},
        )
        self.assertEqual(
            {key: value for key, value in business_payload["admin"].items() if key != "password"},
            {
                "nombres": "Ana",
                "apellidos": "Pérez",
                "correo": "ana@example.com",
            },
        )
        self.assertGreaterEqual(len(business_payload["admin"]["password"]), 8)
        self.assertEqual(created.slug, "clinica-luna")
        self.assertEqual(created.email, "ana@example.com")
        self.assertTrue(created.login_url.endswith("/login?tenant=clinica-luna"))

    @patch("citaai_bot.provisioning.urllib.request.urlopen")
    def test_maps_duplicate_slug_to_tenant_exists(self, urlopen: MagicMock) -> None:
        urlopen.side_effect = [
            FakeResponse({"accessToken": "platform-token"}),
            HTTPError(
                "http://127.0.0.1:8001/api/v1/platform/negocios",
                409,
                "Conflict",
                hdrs=None,
                fp=io.BytesIO(b""),
            ),
        ]
        provisioner = Provisioner(make_settings())

        with self.assertRaises(TenantExists):
            provisioner.create(
                name="Clínica Luna",
                business_type="veterinary",
                admin_nombres="Ana",
                admin_apellidos="Pérez",
                admin_email="ana@example.com",
            )

    @patch("citaai_bot.provisioning.urllib.request.urlopen")
    def test_maps_each_business_type_to_backend_giro(self, urlopen: MagicMock) -> None:
        business_types = {
            "barbershop": "barberia",
            "veterinary": "veterinaria",
            "auto_repair": "taller",
        }
        urlopen.side_effect = [
            response
            for _ in business_types
            for response in (
                FakeResponse({"accessToken": "platform-token"}),
                FakeResponse({"slug": "negocio-prueba"}),
            )
        ]
        provisioner = Provisioner(make_settings())

        for business_type in business_types:
            provisioner.create(
                name=f"Negocio {business_type}",
                business_type=business_type,
                admin_nombres="Ana",
                admin_apellidos="Pérez",
                admin_email="ana@example.com",
            )

        payloads = [
            json.loads(urlopen.call_args_list[index].args[0].data.decode("utf-8"))
            for index in range(1, len(urlopen.call_args_list), 2)
        ]
        self.assertEqual(
            [payload["giro"] for payload in payloads],
            list(business_types.values()),
        )

    @patch("citaai_bot.provisioning.urllib.request.urlopen")
    def test_requires_platform_credentials_before_network_request(self, urlopen: MagicMock) -> None:
        settings = make_settings()
        settings.platform_admin_password = ""
        provisioner = Provisioner(settings)

        with self.assertRaisesRegex(ProvisioningError, "PLATFORM_ADMIN_PASSWORD"):
            provisioner.create(
                name="Clínica Luna",
                business_type="veterinary",
                admin_nombres="Ana",
                admin_apellidos="Pérez",
                admin_email="ana@example.com",
            )

        urlopen.assert_not_called()


if __name__ == "__main__":
    unittest.main()
