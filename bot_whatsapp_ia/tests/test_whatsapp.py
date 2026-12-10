from __future__ import annotations

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import cast
from unittest.mock import patch

from citaai_bot.config import Settings
from citaai_bot.onboarding import OnboardingFlow
from citaai_bot.provisioning import Provisioner
from citaai_bot.state import ReplyState
from playwright.sync_api import Locator, Page
from citaai_bot.whatsapp import (
    ChatSnapshot,
    _chat_title,
    _chat_key,
    _row_matches_chat,
    _read_authorized_chat,
    prime_authorized_chat,
    process_authorized_chat,
    read_chat,
)


class FakeTitle:
    def __init__(self, title: str) -> None:
        self.title = title

    def get_attribute(self, name: str) -> str | None:
        return self.title if name == "title" else None


class FakeTitles:
    def __init__(self, titles: list[str]) -> None:
        self.titles = [FakeTitle(title) for title in titles]

    def count(self) -> int:
        return len(self.titles)

    def nth(self, index: int) -> FakeTitle:
        return self.titles[index]


class FakeRow:
    def __init__(self, titles: list[str], text: str) -> None:
        self.titles = titles
        self.text = text
        self.clicked = False
        self.timeouts: list[int] = []

    def locator(self, selector: str) -> FakeTitles:
        return FakeTitles(self.titles if selector == "[title]" else [])

    def inner_text(self) -> str:
        return self.text

    def is_visible(self) -> bool:
        return True

    def scroll_into_view_if_needed(self, timeout: int) -> None:
        self.timeouts.append(timeout)

    def click(self, timeout: int) -> None:
        self.clicked = True
        self.timeouts.append(timeout)


class FakeRows:
    def __init__(self, rows: list[FakeRow]) -> None:
        self.rows = rows

    def count(self) -> int:
        return len(self.rows)

    def nth(self, index: int) -> FakeRow:
        return self.rows[index]


class FakeHeaderElement:
    def __init__(self, title: str = "", aria_label: str = "", text: str = "") -> None:
        self.attributes = {"title": title, "aria-label": aria_label}
        self.text = text

    def get_attribute(self, name: str) -> str:
        return self.attributes.get(name, "")

    def inner_text(self) -> str:
        return self.text


class FakeHeaderElements:
    def __init__(self, elements: list[FakeHeaderElement]) -> None:
        self.elements = elements
        self.first = elements[0] if elements else FakeHeaderElement()

    def count(self) -> int:
        return len(self.elements)

    def nth(self, index: int) -> FakeHeaderElement:
        return self.elements[index]


class FakeHeaderPage:
    def locator(self, selector: str) -> FakeHeaderElements:
        if selector == "#main header [title]":
            return FakeHeaderElements(
                [
                    FakeHeaderElement(title="Videollamada"),
                    FakeHeaderElement(title="+1 (212) 555-0123"),
                ]
            )
        return FakeHeaderElements([])


class FakeTextElement:
    def __init__(self, text: str) -> None:
        self.text = text

    def inner_text(self) -> str:
        return self.text


class FakeTextElements:
    def __init__(self, elements: list[FakeTextElement]) -> None:
        self.elements = elements
        self.first = elements[0] if elements else FakeTextElement("")

    def count(self) -> int:
        return len(self.elements)

    def nth(self, index: int) -> FakeTextElement:
        return self.elements[index]


class FakeChatMessage:
    def __init__(
        self,
        prefix: str,
        text: str,
        message_id: str = "",
        dom_direction: str = "",
    ) -> None:
        self.prefix = prefix
        self.text = text
        self.message_id = message_id
        self.dom_direction = dom_direction
        self.last_expression = ""

    def get_attribute(self, name: str) -> str | None:
        if name == "data-pre-plain-text":
            return self.prefix
        if name == "data-id":
            return self.message_id or None
        return None

    def locator(self, selector: str) -> FakeTextElements:
        if selector == "span.selectable-text":
            return FakeTextElements([FakeTextElement(self.text)])
        return FakeTextElements([])

    def inner_text(self) -> str:
        return self.text

    def evaluate(self, expression: str) -> str:
        self.last_expression = expression
        return self.dom_direction


class FakeChatMessages:
    def __init__(self, messages: list[FakeChatMessage]) -> None:
        self.messages = messages
        self.first = messages[0] if messages else FakeChatMessage("", "")

    def count(self) -> int:
        return len(self.messages)

    def nth(self, index: int) -> FakeChatMessage:
        return self.messages[index]


class FakeReadChatPage:
    def __init__(self, messages: list[FakeChatMessage]) -> None:
        self.messages = FakeChatMessages(messages)
        self.waited_for: tuple[str, int] | None = None
        self.waits: list[int] = []

    def wait_for_selector(self, selector: str, timeout: int) -> None:
        self.waited_for = (selector, timeout)
        return None

    def wait_for_timeout(self, milliseconds: int) -> None:
        self.waits.append(milliseconds)
        return None

    def locator(self, selector: str) -> FakeChatMessages | FakeHeaderElements:
        if selector == "#main [data-pre-plain-text]":
            return self.messages
        if selector == "#main header":
            return FakeHeaderElements(
                [FakeHeaderElement(text="Persona autorizada")]
            )
        return FakeChatMessages([])


class FakePage:
    def __init__(self, rows: list[FakeRow] | None = None) -> None:
        self.rows = rows or []
        self.waits: list[int] = []

    def locator(self, selector: str) -> FakeRows:
        if selector == '#pane-side [role="listitem"]':
            return FakeRows(self.rows)
        return FakeRows([])

    def wait_for_timeout(self, _milliseconds: int) -> None:
        self.waits.append(_milliseconds)


class EmptyMessages:
    def count(self) -> int:
        return 0


class EmptyMessagesPage:
    def __init__(self) -> None:
        self.waited_for: tuple[str, int] | None = None
        self.waits: list[int] = []
        self.last_selector = ""

    def wait_for_selector(self, _selector: str, timeout: int) -> None:
        self.waited_for = (_selector, timeout)

    def wait_for_timeout(self, _milliseconds: int) -> None:
        self.waits.append(_milliseconds)

    def locator(self, _selector: str) -> EmptyMessages:
        self.last_selector = _selector
        return EmptyMessages()


def make_settings(state_file: Path) -> Settings:
    return Settings(
        base_url="http://127.0.0.1:5174",
        api_base_url="http://127.0.0.1:8001/api/v1",
        platform_admin_username="superadmin",
        platform_admin_password="",
        whatsapp_phone_number="+521234567890",
        allowed_chat="Persona autorizada",
        gemini_api_key="",
        gemini_model="gemini-2.5-flash",
        poll_seconds=5,
        session_dir=state_file.parent / "session",
        state_file=state_file,
        headless=False,
        use_ai=False,
    )


class WhatsAppProcessingTests(unittest.TestCase):
    def test_chat_title_uses_matching_header_value_not_first_button_title(self) -> None:
        page = cast(Page, FakeHeaderPage())

        title = _chat_title(page, "+12125550123")

        self.assertEqual(title, "+1 (212) 555-0123")

    def test_logs_when_whatsapp_has_no_detected_incoming_message(self) -> None:
        with self.assertLogs("citaai_bot.whatsapp", level="DEBUG") as captured:
            snapshot = read_chat(cast(Page, EmptyMessagesPage()))

        self.assertIsNone(snapshot)
        self.assertIn("No se encontraron mensajes entrantes", captured.output[0])

    def test_reads_latest_incoming_message_from_data_prefix_fallback(self) -> None:
        page = cast(
            Page,
            FakeReadChatPage(
                [
                    FakeChatMessage(
                        "[2:45 p. m., 10/12/2026] Persona autorizada: ",
                        "mensaje nuevo",
                        "false_message-new",
                    ),
                    FakeChatMessage(
                        "[2:44 p. m., 10/12/2026] Persona autorizada: ",
                        "mensaje anterior",
                        "false_message-old",
                    ),
                    FakeChatMessage(
                        "[2:46 p. m., 10/12/2026] Mi cuenta: ",
                        "respuesta enviada",
                        "true_message-out",
                    ),
                ]
            ),
        )

        with self.assertLogs("citaai_bot.whatsapp", level="DEBUG") as captured:
            snapshot = read_chat(page, "Persona autorizada")

        self.assertIsNotNone(snapshot)
        self.assertEqual(snapshot.text, "mensaje nuevo")
        self.assertIn("Persona autorizada", snapshot.prefix)
        self.assertEqual(len(snapshot.message_id), 24)
        self.assertNotEqual(snapshot.message_id, "false_message-new")
        self.assertIn("propios=1", captured.output[0])

    def test_classifies_messages_from_dom_when_message_id_is_unavailable(self) -> None:
        page = cast(
            Page,
            FakeReadChatPage(
                [
                    FakeChatMessage(
                        "[2:45 p. m., 10/12/2026] Contacto: ",
                        "mensaje nuevo",
                        dom_direction="incoming",
                    ),
                    FakeChatMessage(
                        "[2:46 p. m., 10/12/2026] Mi cuenta: ",
                        "respuesta enviada",
                        dom_direction="outgoing",
                    ),
                ]
            ),
        )

        with self.assertLogs("citaai_bot.whatsapp", level="DEBUG") as captured:
            snapshot = read_chat(page, "Persona autorizada")

        self.assertIsNotNone(snapshot)
        self.assertEqual(snapshot.text, "mensaje nuevo")
        self.assertIn("propios=1", captured.output[0])

    def test_matches_the_allowed_chat_title_without_relying_on_unread_status(self) -> None:
        row = cast(Locator, FakeRow(["Persona Autorizada"], "Persona Autorizada\nHola"))

        self.assertTrue(_row_matches_chat(row, "persona autorizada"))
        self.assertFalse(_row_matches_chat(row, "otro contacto"))

    def test_matches_phone_number_with_or_without_spacing(self) -> None:
        row = cast(
            Locator,
            FakeRow(["+52 1 56 6722 5052"], "+52 1 56 6722 5052\nHola"),
        )

        self.assertTrue(_row_matches_chat(row, "+5215667225052"))
        self.assertFalse(_row_matches_chat(row, "+5215667225053"))
        self.assertFalse(_row_matches_chat(row, "15667225052"))

    def test_opens_the_authorized_chat_even_without_an_unread_badge(self) -> None:
        row = FakeRow(["Persona Autorizada"], "Persona Autorizada\nHola")
        page = cast(Page, FakePage([row]))
        settings = make_settings(Path("state.json"))
        snapshot = ChatSnapshot(
            title="Persona autorizada",
            text="hola",
            fingerprint="message",
            prefix="",
        )

        with (
            patch(
                "citaai_bot.whatsapp._chat_title",
                side_effect=["", "Persona autorizada"],
            ),
            patch("citaai_bot.whatsapp.read_chat", return_value=snapshot),
        ):
            result = _read_authorized_chat(page, settings)

        self.assertEqual(result, snapshot)
        self.assertTrue(row.clicked)

    def test_startup_records_existing_message_without_replying_to_it(self) -> None:
        with TemporaryDirectory() as directory:
            settings = make_settings(Path(directory) / "state.json")
            state = ReplyState(settings.state_file)
            page = cast(Page, FakePage())
            flow = OnboardingFlow(Provisioner(settings))
            snapshot = ChatSnapshot(
                title="Persona autorizada",
                text="hola",
                fingerprint="existing-message",
                prefix="",
            )

            with patch("citaai_bot.whatsapp._read_authorized_chat", return_value=snapshot):
                prime_authorized_chat(page, settings, state)
                self.assertTrue(state.seen(_chat_key(snapshot.title), snapshot.fingerprint))
                self.assertTrue(state.has_processed_incoming(_chat_key(snapshot.title)))

                with patch("citaai_bot.whatsapp.send_reply") as send_reply:
                    processed = process_authorized_chat(page, settings, state, flow)

            self.assertEqual(processed, 0)
            send_reply.assert_not_called()

    def test_existing_state_fingerprint_migrates_to_message_identity(self) -> None:
        with TemporaryDirectory() as directory:
            settings = make_settings(Path(directory) / "state.json")
            state = ReplyState(settings.state_file)
            chat_key = _chat_key("Persona autorizada")
            state.mark(chat_key, "legacy-fingerprint")

            self.assertTrue(
                state.seen(
                    chat_key,
                    "identity-fingerprint",
                    "message-identity",
                    "legacy-fingerprint",
                )
            )

    def test_startup_rebaselines_legacy_state_without_direction(self) -> None:
        with TemporaryDirectory() as directory:
            state_path = Path(directory) / "state.json"
            settings = make_settings(state_path)
            chat_key = _chat_key("Persona autorizada")
            state_path.write_text(
                json.dumps(
                    {
                        chat_key: {
                            "fingerprint": "legacy-fingerprint",
                            "message_id": "legacy-message-id",
                            "updated_at": 1,
                        }
                    }
                ),
                encoding="utf-8",
            )
            state = ReplyState(state_path)
            snapshot = ChatSnapshot(
                title="Persona autorizada",
                text="mensaje actual",
                fingerprint="current-fingerprint",
                prefix="",
                message_id="current-message-id",
                legacy_fingerprint="current-legacy-fingerprint",
            )

            with patch("citaai_bot.whatsapp._read_authorized_chat", return_value=snapshot):
                prime_authorized_chat(cast(Page, FakePage()), settings, state)

            self.assertTrue(
                state.seen(
                    chat_key,
                    snapshot.fingerprint,
                    snapshot.message_id,
                    snapshot.legacy_fingerprint,
                )
            )
            self.assertTrue(state.has_processed_incoming(chat_key))

    def test_message_identity_distinguishes_same_text_fingerprint(self) -> None:
        with TemporaryDirectory() as directory:
            settings = make_settings(Path(directory) / "state.json")
            state = ReplyState(settings.state_file)
            chat_key = _chat_key("Persona autorizada")
            state.mark(chat_key, "same-fingerprint", "old-message")

            self.assertFalse(
                state.seen(
                    chat_key,
                    "same-fingerprint",
                    "new-message",
                    "same-fingerprint",
                )
            )

    def test_replies_to_a_new_message_in_the_authorized_chat(self) -> None:
        with TemporaryDirectory() as directory:
            settings = make_settings(Path(directory) / "state.json")
            state = ReplyState(settings.state_file)
            page = cast(Page, FakePage())
            flow = OnboardingFlow(Provisioner(settings))
            snapshot = ChatSnapshot(
                title="Persona autorizada",
                text="hola",
                fingerprint="new-message",
                prefix="",
            )
            state.mark(_chat_key(snapshot.title), "previous-message")

            with (
                patch("citaai_bot.whatsapp._read_authorized_chat", return_value=snapshot),
                patch("citaai_bot.whatsapp.send_reply") as send_reply,
            ):
                processed = process_authorized_chat(page, settings, state, flow)

            self.assertEqual(processed, 1)
            send_reply.assert_called_once()
            self.assertIn("1) Barbería", send_reply.call_args.args[1])
            self.assertTrue(state.seen(_chat_key(snapshot.title), snapshot.fingerprint))


if __name__ == "__main__":
    unittest.main()
